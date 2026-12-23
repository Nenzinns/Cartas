-- Correções da vistoria (dezembro de 2026). Rode por último, uma vez, no SQL Editor do Supabase. Pode rodar de novo.
-- - Jogo sem cartas: abrir pacote e Escolha do dia recusam (sem_cartas) sem gastar energia; prêmios do Ranking dão só as essências.
-- - Escolha do dia aberta com cartas que saíram do jogo: sorteia outra, sem gastar energia.
-- - Cartas diferentes (perfil e missões) contam só as que existem no jogo.
-- - Fila: o bot entra só se o baralho ainda tem personagem, e só com as cartas que existem.
-- - Ofertas e anúncios que não valem mais saem da lista. Antes, a troca recusada desfazia o próprio cancelamento e a oferta
--   ficava presa, ocupando uma das 5 vagas.

create or replace function game.unique_n(col jsonb) returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int from jsonb_each_text(coalesce(col, '{}'::jsonb)) e join public.cards c on c.id = e.key where e.value::int > 0;
$$;
revoke all on function game.unique_n(jsonb) from public, anon, authenticated;

create or replace function game.pick(rar int, pk text) returns text
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare cid text;
begin
  select coalesce(
    (select id from public.cards where active and rarity = rar and (pack = pk or pack = 'todos') order by random() limit 1),
    (select id from public.cards where active and rarity = rar order by random() limit 1),
    (select id from public.cards where active order by random() limit 1)) into cid;
  if cid is null then raise exception 'sem_cartas'; end if;
  return cid;
end $$;

create or replace function public.wonder_start() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; ids text[] := '{}'; rar int; livre boolean := false;
begin
  p := game.load(auth.uid());
  -- escolha aberta com carta que saiu do jogo (ou vazia): sorteia outra, sem gastar energia
  if p.wonder_ids is not null and exists (select 1 from jsonb_array_elements(p.wonder_ids) x where not exists (select 1 from public.cards c where c.id = x #>> '{}')) then
    p.wonder_ids := null; livre := true;
  end if;
  -- saiu ou caiu a conexão antes de escolher: continua a mesma, sem gastar outra energia
  if p.wonder_ids is not null then
    perform game.save(p);
    return jsonb_build_object('ids', p.wonder_ids, 'resumed', true, 'state', game.out(p));
  end if;
  if not livre then
    if p.wonder <= 0 then raise exception 'sem_escolha_energia'; end if;
    if p.wonder >= game.econ_in('wonderMax', 5, 1, 20) then p.wonder_ts := now(); end if;
    p.wonder := p.wonder - 1;
  end if;
  for i in 1..5 loop
    rar := game.roll_rar('rateWonder', '{45,30,17,8}');
    ids := ids || game.pick(rar, 'todos');
  end loop;
  p.wonder_ids := to_jsonb(ids);
  perform game.save(p);
  return jsonb_build_object('ids', to_jsonb(ids), 'state', game.out(p));
end $$;

create or replace function public.wonder_pick(p_index int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; cid text;
begin
  p := game.load(auth.uid());
  if p.wonder_ids is null or p_index < 0 or p_index >= jsonb_array_length(p.wonder_ids) then raise exception 'sem_escolha'; end if;
  cid := p.wonder_ids->>p_index;
  if not exists (select 1 from public.cards where id = cid) then raise exception 'sem_escolha'; end if;
  p.collection := game.add_card(p.collection, cid);
  p.wonder_ids := null;
  p := game.stat(p, 'wonder');
  perform game.save(p);
  return jsonb_build_object('id', cid, 'state', game.out(p));
end $$;

create or replace function game.give_open(u uuid, g int, pk text, n int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; ids text[] := '{}'; c text; k int := 0;
begin
  if u is null then return null; end if;
  g := greatest(0, coalesce(g, 0)); n := least(20, greatest(0, coalesce(n, 0)));
  if pk is null or game.item('packs', pk) is null then pk := null; n := 0; end if;
  if not exists (select 1 from public.cards where active) then pk := null; n := 0; end if;   -- jogo sem cartas: só as essências
  p := game.load(u);
  p.gold := p.gold + g;
  while k < n loop
    foreach c in array game.roll_pack(pk) loop ids := ids || c; p.collection := game.add_card(p.collection, c); end loop;
    p := game.stat(p, 'packs'); k := k + 1;
  end loop;
  perform game.save(p);
  return jsonb_build_object('gold', g, 'pack', pk, 'n', n, 'ids', to_jsonb(ids));
end $$;

create or replace function public.claim_mission(p_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; m public.missions; v int; ck text; ok boolean;
begin
  p := game.load(auth.uid());
  select * into m from public.missions where id = p_id;
  if not found then raise exception 'missao_desconhecida'; end if;
  ck := case when m.period = 'once' then p_id else p_id || '@' || game.pkey(m.period) end;
  if (p.claimed->>ck)::boolean then raise exception 'ja_resgatada'; end if;
  if m.stat = 'unique' then
    v := game.unique_n(p.collection);
  elsif m.period = 'once' then
    v := coalesce((p.stats->>m.stat)::int, 0);
  elsif p.pstats->m.period->>'k' = game.pkey(m.period) then
    v := coalesce((p.pstats->m.period->>m.stat)::int, 0);
  else
    v := 0;
  end if;
  ok := case when m.stat = 'rank_pos' then v > 0 and v <= m.goal else v >= m.goal end;
  if not ok then raise exception 'missao_incompleta'; end if;
  select coalesce(jsonb_object_agg(k, val), '{}'::jsonb) into p.claimed from jsonb_each(p.claimed) e(k, val)
    where position('@' in k) = 0 or split_part(k, '@', 2) in (game.pkey('day'), game.pkey('week'), game.pkey('month'));
  p.claimed := p.claimed || jsonb_build_object(ck, true);
  p.gold := p.gold + m.gold;
  p := game.add_exp(p, m.exp);
  perform game.save(p);
  return jsonb_build_object('gold', m.gold, 'exp', m.exp, 'state', game.out(p));
end $$;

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
    'unique', game.unique_n(p.collection),
    'highlights', coalesce((select jsonb_agg(x.id order by x.r desc, x.n desc, x.id) from (
        select c.id, c.rarity as r, e.value::int as n from jsonb_each_text(p.collection) e join public.cards c on c.id = e.key
        where e.value::int > 0 order by c.rarity desc, e.value::int desc, c.id limit 3) x), '[]'::jsonb),
    'medals', game.medals(p_user),
    'rel', rel, 'close', game.close(uid, p_user),
    'role', (select role from public.guild_members where user_id = p_user and guild_id = game.my_guild(uid)));
end $$;

create or replace function public.pvp_queue_bot(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); m public.matches; b public.bots; r int; d jsonb;
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  select * into m from public.matches where id = p_id and p1 = uid and status = 'waiting' and public_queue for update;
  if not found then return jsonb_build_object('matched', false); end if;
  if now() - m.created_at < interval '15 seconds' then return jsonb_build_object('matched', false, 'early', true); end if;
  select rating into r from public.player where user_id = uid;
  -- o mais perto da pontuação do jogador (com um pouco de sorte, para não ser sempre o mesmo)
  select * into b from public.bots where active and exists (select 1 from jsonb_array_elements_text(deck) x join public.cards c on c.id = x and c.kind = 'criatura')
  order by abs(rating - coalesce(r, 0)) + random() * 150 limit 1;
  if not found then return jsonb_build_object('matched', false, 'nobots', true); end if;
  -- só as cartas que ainda existem
  select jsonb_agg(x.v order by x.o) into d from jsonb_array_elements_text(b.deck) with ordinality x(v, o) join public.cards c on c.id = x.v;
  update public.matches set p2_name = left(b.name, 20), p2_deck = d, bot = b.id, bot_diff = b.diff, status = 'playing',
    updated_at = now(), turn_started = now(), waiting_for = case when m.seed % 2 = 0 then '{me}'::text[] else '{op}'::text[] end
  where id = m.id;
  return jsonb_build_object('id', m.id, 'matched', true, 'bot_turn', m.seed % 2 <> 0);
end $$;

create or replace function public.trade_list() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  -- ofertas que não valem mais: a carta saiu do jogo ou quem ofereceu não tem mais a repetida
  update public.trades t set status = 'canceled', done_at = now() where t.status = 'pending' and uid in (t.from_id, t.to_id)
    and ((select count(*) from public.cards c where c.id in (t.give, t.want)) < 2
      or coalesce((select (p.collection->>t.give)::int from public.player p where p.user_id = t.from_id), 0) < 2);
  return jsonb_build_object(
    'incoming', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'who', game.person(t.from_id), 'give', t.give, 'want', t.want, 'at', t.created_at) order by t.created_at desc)
       from public.trades t where t.to_id = uid and t.status = 'pending'), '[]'::jsonb),
    'outgoing', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'who', game.person(t.to_id), 'give', t.give, 'want', t.want, 'at', t.created_at) order by t.created_at desc)
       from public.trades t where t.from_id = uid and t.status = 'pending'), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(x.j order by x.at desc) from (
       select jsonb_build_object('id', t.id, 'who', game.person(case when t.from_id = uid then t.to_id else t.from_id end),
         'got', case when t.from_id = uid then t.want else t.give end, 'gave', case when t.from_id = uid then t.give else t.want end,
         'status', t.status, 'at', coalesce(t.done_at, t.created_at)) as j, coalesce(t.done_at, t.created_at) as at
       from public.trades t where uid in (t.from_id, t.to_id) and t.status <> 'pending'
       order by coalesce(t.done_at, t.created_at) desc limit 10) x), '[]'::jsonb));
end $$;

create or replace function public.market_list() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  -- anúncios que não valem mais: a carta saiu do jogo ou o vendedor não tem mais a repetida
  update public.market m set status = 'canceled', done_at = now() where m.status = 'open'
    and (not exists (select 1 from public.cards c where c.id = m.card) or (m.want is not null and not exists (select 1 from public.cards c where c.id = m.want))
      or coalesce((select (p.collection->>m.card)::int from public.player p where p.user_id = m.seller), 0) < 2);
  return jsonb_build_object(
    'open', coalesce((select jsonb_agg(game.market_json(m, uid) order by m.created_at desc) from (
        select * from public.market where status = 'open' and seller <> uid and created_at > now() - interval '7 days'
        order by created_at desc limit 200) m), '[]'::jsonb),
    'mine', coalesce((select jsonb_agg(game.market_json(m, uid) order by m.created_at desc) from public.market m
        where m.seller = uid and m.status = 'open' and m.created_at > now() - interval '7 days'), '[]'::jsonb),
    'sold', coalesce((select jsonb_agg(game.market_json(m, uid) order by m.done_at desc) from (
        select * from public.market where status = 'sold' and uid in (seller, buyer) order by done_at desc limit 10) m), '[]'::jsonb));
end $$;
