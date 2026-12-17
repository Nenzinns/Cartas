-- Faixas do ranking pela posição (dezembro de 2026; os bots contam como contas): 1º Colorido · do 2º até 2/10 de todas as contas Ouro · os 3/10 seguintes
-- Prata · os 5/10 restantes Bronze. Contam todas as contas; quem nunca jogou na Fila fica no fim.
-- Atualiza ranking() e ranking_tab(): cada linha traz gpos (a posição entre todas as contas) e a resposta traz n (total de contas).
-- Rode uma vez no SQL Editor do Supabase.

-- a ordem de todas as contas, jogadores e bots juntos: quem jogou na Fila primeiro (pontos, vitórias), depois quem nunca jogou
create or replace function game.rank_all() returns table (user_id uuid, gpos bigint, name text, rating int, w int, l int, avatar text, bot boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  with r as (
    select p.user_id as id, coalesce(nullif(p.pname, ''), 'Jogador') as name, p.rating, p.rank_w, p.rank_l, p.pavatar_s::text as avatar, false as bot from public.player p
    union all
    select b.id, b.name, b.rating, b.rank_w, b.rank_l, b.avatar, true from public.bots b)
  select id, row_number() over (order by (rank_w + rank_l > 0) desc, rating desc, rank_w desc, id), name, rating, rank_w, rank_l, avatar, bot from r
$$;
revoke all on function game.rank_all() from public, anon, authenticated;
create or replace function game.rank_order() returns table (user_id uuid, gpos bigint)
language sql stable security definer set search_path = public, pg_temp as $$ select user_id, gpos from game.rank_all() $$;
revoke all on function game.rank_order() from public, anon, authenticated;
create or replace function game.rank_n() returns bigint
language sql stable security definer set search_path = public, pg_temp as $$ select (select count(*) from public.player) + (select count(*) from public.bots) $$;

create or replace function public.ranking() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); top jsonb; me jsonb; n bigint := game.rank_n();
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.pos), '[]'::jsonb) into top from (
    select o.gpos as pos, o.gpos, o.name, o.rating, o.w, o.l, o.user_id = uid as me, o.avatar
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
    select row_number() over (order by o.gpos) as pos, o.gpos, coalesce(nullif(p.pname, ''), 'Jogador') as name,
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

-- o que o jogo mostra de outro jogador: + gpos e n (a faixa dele no ranking)
create or replace function game.person(u uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', p.user_id, 'name', coalesce(nullif(p.pname, ''), 'Jogador'), 'level', p.level, 'avatar', p.pavatar_s,
    'rating', p.rating, 'ranked', p.rank_w + p.rank_l > 0, 'code', game.fcode(p.user_id),
    'gpos', (select o.gpos from game.rank_order() o where o.user_id = p.user_id), 'n', game.rank_n(),
    'online', coalesce(p.last_seen > now() - interval '2 minutes', false), 'seen', p.last_seen,
    'guild', (select g.name from public.guild_members gm join public.guilds g on g.id = gm.guild_id where gm.user_id = p.user_id))
  from public.player p where p.user_id = u;
$$;
