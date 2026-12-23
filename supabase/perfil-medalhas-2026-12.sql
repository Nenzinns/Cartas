-- Medalhas de temporada no perfil e perfil de quem está no Ranking (dezembro de 2026).
-- - A medalha vem do que o fim da temporada já guarda (rank_awards: faixa e posição final), sem tabela nova.
-- - player_profile: + medals (da mais nova para a mais antiga); também responde pelos bots (só o que o Ranking já mostra).
-- - ranking() e ranking_tab(): cada linha traz o id, para o toque abrir o perfil.
-- - Corrige season_close(): a variável tinha o mesmo nome da coluna (ends), dava erro e a temporada nunca fechava.
-- Rode uma vez no SQL Editor do Supabase, depois de ranking-faixas-2026-12.sql e ranking-premios-abrir-2026-12.sql. Pode rodar de novo.

-- fim da temporada: igual ao de ranking-premios-abrir-2026-12.sql, com a variável chamada fim
create or replace function game.season_close() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s jsonb := game.cfg('economy')->'season'; fim date; sid bigint; n bigint; r record; t text; k text; pr jsonb; g jsonb;
begin
  begin fim := nullif(s->>'end', '')::date; exception when others then return; end;
  if fim is null or (now() at time zone 'utc')::date <= fim then return; end if;
  perform pg_advisory_xact_lock(hashtext('rank_season'));
  insert into public.rank_seasons (ends) values (fim) on conflict (ends) do nothing returning id into sid;
  if sid is null then return; end if;
  n := game.rank_n();
  for r in select o.user_id, o.gpos, o.rating from game.rank_all() o where not o.bot and o.w + o.l > 0 loop
    if r.gpos = 1 then t := 'Colorido'; k := 'c';
    elsif r.gpos <= greatest(1, ceil(n * 0.2)) then t := 'Ouro'; k := 'o';
    elsif r.gpos <= greatest(1, ceil(n * 0.5)) then t := 'Prata'; k := 'p';
    else t := 'Bronze'; k := 'b'; end if;
    pr := coalesce(s->k, '{}'::jsonb);
    g := game.give_open(r.user_id, coalesce((pr->>'gold')::int, 0), nullif(pr->>'pack', ''), coalesce((pr->>'n')::int, 0));
    insert into public.rank_awards (season_id, user_id, tier, pos, rating, gold, pack, n, cards)
    values (sid, r.user_id, t, r.gpos, r.rating, (g->>'gold')::int, g->>'pack', (g->>'n')::int, g->'ids');
  end loop;
  update public.player set rating = 0, rank_w = 0, rank_l = 0 where rating <> 0 or rank_w <> 0 or rank_l <> 0;
  update public.bots set rating = 0, rank_w = 0, rank_l = 0 where rating <> 0 or rank_w <> 0 or rank_l <> 0;
end $$;
revoke all on function game.season_close() from public, anon, authenticated;

create or replace function game.medals(u uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('tier', a.tier, 'pos', a.pos, 'ends', s.ends) order by s.ends desc), '[]'::jsonb)
  from public.rank_awards a join public.rank_seasons s on s.id = a.season_id where a.user_id = u;
$$;
revoke all on function game.medals(uuid) from public, anon, authenticated;

create or replace function public.player_profile(p_user uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); p public.player; rel text; robo jsonb;
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  select * into p from public.player where user_id = p_user;
  if not found then
    -- bot da Fila: só o que o Ranking já mostra dele
    select jsonb_build_object('id', o.user_id, 'name', o.name, 'avatar', o.avatar, 'avatar_full', o.avatar, 'rating', o.rating,
             'ranked', o.w + o.l > 0, 'gpos', o.gpos, 'n', game.rank_n(), 'w', o.w, 'l', o.l, 'rel', 'bot')
      into robo from game.rank_all() o where o.user_id = p_user and o.bot;
    if robo is null then raise exception 'jogador_nao_encontrado'; end if;
    return robo;
  end if;
  rel := case when p_user = uid then 'me'
    when game.are_friends(uid, p_user) then 'friend'
    when exists (select 1 from public.friends where a = uid and b = p_user) then 'outgoing'
    when exists (select 1 from public.friends where a = p_user and b = uid) then 'incoming'
    else 'none' end;
  return game.person(p_user) || jsonb_build_object(
    'avatar_full', coalesce(p.pavatar, p.pavatar_s), 'exp', p.exp,
    'wins', coalesce((p.stats->>'wins')::int, 0), 'battles', coalesce((p.stats->>'battles')::int, 0), 'packs', coalesce((p.stats->>'packs')::int, 0),
    'unique', (select count(*) from jsonb_each_text(p.collection) e where e.value::int > 0),
    'highlights', coalesce((select jsonb_agg(x.id order by x.r desc, x.n desc, x.id) from (
        select c.id, c.rarity as r, e.value::int as n from jsonb_each_text(p.collection) e join public.cards c on c.id = e.key
        where e.value::int > 0 order by c.rarity desc, e.value::int desc, c.id limit 3) x), '[]'::jsonb),
    'medals', game.medals(p_user),
    'rel', rel, 'close', game.close(uid, p_user),
    'role', (select role from public.guild_members where user_id = p_user and guild_id = game.my_guild(uid)));
end $$;
revoke all on function public.player_profile(uuid) from public, anon;
grant execute on function public.player_profile(uuid) to authenticated;

create or replace function public.ranking() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); top jsonb; me jsonb; n bigint := game.rank_n();
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.pos), '[]'::jsonb) into top from (
    select o.user_id as id, o.gpos as pos, o.gpos, o.name, o.rating, o.w, o.l, o.user_id = uid as me, o.avatar
    from game.rank_all() o order by o.gpos limit 50) x;
  select jsonb_build_object('rating', o.rating, 'w', o.w, 'l', o.l, 'pos', o.gpos, 'gpos', o.gpos, 'total', n)
    into me from game.rank_all() o where o.user_id = uid;
  return jsonb_build_object('top', top, 'me', me, 'n', n);
end $$;
revoke all on function public.ranking() from public, anon;
grant execute on function public.ranking() to authenticated;

create or replace function public.ranking_tab(p_tab text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); g uuid; ids uuid[]; top jsonb; me jsonb; gname text; n bigint;
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  if p_tab = 'friends' then
    select array_agg(distinct x) into ids from (
      select uid as x union all
      select case when a = uid then b else a end from public.friends where status = 'accepted' and uid in (a, b)) f;
  elsif p_tab = 'guild' then
    g := game.my_guild(uid);
    if g is null then return jsonb_build_object('top', '[]'::jsonb, 'me', null, 'noguild', true); end if;
    select name into gname from public.guilds where id = g;
    select array_agg(user_id) into ids from public.guild_members where guild_id = g;
  else
    return public.ranking();
  end if;
  n := game.rank_n();
  -- pos = a posição na aba; gpos = entre todas as contas (é ela que dá a faixa)
  select coalesce(jsonb_agg(to_jsonb(x) order by x.pos), '[]'::jsonb) into top from (
    select p.user_id as id, row_number() over (order by o.gpos) as pos, o.gpos, coalesce(nullif(p.pname, ''), 'Jogador') as name,
           p.rating, p.rank_w as w, p.rank_l as l, p.user_id = uid as me, p.pavatar_s as avatar
    from game.rank_order() o join public.player p using (user_id) where p.user_id = any(ids)
    order by o.gpos limit 100) x;
  select jsonb_build_object('rating', p.rating, 'w', p.rank_w, 'l', p.rank_l,
           'pos', (select count(*) + 1 from game.rank_order() q where q.user_id = any(ids) and q.gpos < o.gpos), 'gpos', o.gpos, 'total', cardinality(ids))
    into me from public.player p join game.rank_order() o using (user_id) where p.user_id = uid;
  return jsonb_build_object('top', top, 'me', me, 'guild', gname, 'n', n);
end $$;
revoke all on function public.ranking_tab(text) from public, anon;
grant execute on function public.ranking_tab(text) to authenticated;
