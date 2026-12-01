-- =========================================================
-- Open TCG — Espaço Social: Amigos, Guilda e Troca de cartas
-- Rode no SQL Editor depois do ranking.sql e do dev-content.sql. Pode rodar de novo sem problema.
--
-- Amigos: adicionar pelo ID de Suporte (o número 123-456-789 do jogo); o outro aceita. Mostra quem está online
--   (o jogo avisa o servidor a cada minuto) e permite desafiar para uma partida (por convite, sem pontos de ranking).
-- Guilda: criar ou entrar (aberta, ou por pedido aprovado pelo líder), até 20 membros; Líder e Membros; mural de
--   recados; missão semanal coletiva (vitórias de todos os membros, Solo e online) que dá moedas a cada membro;
--   ranking de guildas (soma dos pontos dos membros).
-- Troca: entre amigos ou membros da mesma guilda; só cartas repetidas (cada um fica com pelo menos 1), da mesma
--   raridade, e até 3 trocas por dia por jogador. Quem troca as cartas é o servidor, de uma vez, conferindo tudo.
-- Valores ajustáveis na Área do desenvolvedor → Economia: guildGoal, guildGold, guildMax, tradePerDay.
-- Ninguém lê nem grava estas tabelas direto: tudo passa pelas funções abaixo.
-- =========================================================

alter table public.player  add column if not exists last_seen timestamptz;
alter table public.matches add column if not exists invited uuid references auth.users (id) on delete set null;   -- desafio de amigo

create table if not exists public.friends (
  a          uuid not null references auth.users (id) on delete cascade,   -- quem pediu
  b          uuid not null references auth.users (id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (a, b),
  check (a <> b)
);
create index if not exists friends_b on public.friends (b);

create table if not exists public.guilds (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  type       text not null default 'fogo',
  color      text not null default '#4fd0c1',
  open       boolean not null default true,
  week_k     text,
  week_wins  int not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists guilds_name on public.guilds (lower(name));
create table if not exists public.guild_members (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  guild_id  uuid not null references public.guilds (id) on delete cascade,
  role      text not null default 'member' check (role in ('leader', 'member')),
  joined_at timestamptz not null default now()
);
create index if not exists guild_members_g on public.guild_members (guild_id);
create table if not exists public.guild_requests (
  guild_id   uuid not null references public.guilds (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (guild_id, user_id)
);
create table if not exists public.guild_posts (
  id         bigserial primary key,
  guild_id   uuid not null references public.guilds (id) on delete cascade,
  user_id    uuid references auth.users (id) on delete set null,
  name       text,
  body       text not null,
  created_at timestamptz not null default now()
);
create index if not exists guild_posts_g on public.guild_posts (guild_id, id desc);

create table if not exists public.trades (
  id         uuid primary key default gen_random_uuid(),
  from_id    uuid not null references auth.users (id) on delete cascade,
  to_id      uuid not null references auth.users (id) on delete cascade,
  give       text not null,      -- carta que quem ofereceu dá
  want       text not null,      -- carta que quem ofereceu pede
  status     text not null default 'pending' check (status in ('pending', 'done', 'declined', 'canceled')),
  created_at timestamptz not null default now(),
  done_at    timestamptz
);
create index if not exists trades_to on public.trades (to_id, status);
create index if not exists trades_from on public.trades (from_id, status);

do $$ declare t text; begin
  foreach t in array array['friends', 'guilds', 'guild_members', 'guild_requests', 'guild_posts', 'trades'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------- ajudantes ----------
-- ID de Suporte (igual ao que o jogo mostra): 9 dígitos tirados do id da conta
create or replace function game.fcode(u uuid) returns text
language sql immutable as $$
  select lpad(((('x' || substr(replace(u::text, '-', ''), 1, 12))::bit(48)::bigint) % 1000000000)::text, 9, '0');
$$;
create or replace function game.my_guild(u uuid) returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select guild_id from public.guild_members where user_id = u;
$$;
create or replace function game.are_friends(x uuid, y uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.friends where status = 'accepted' and ((a = x and b = y) or (a = y and b = x)));
$$;
-- amigos ou da mesma guilda (quem pode desafiar e trocar)
create or replace function game.close(x uuid, y uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select game.are_friends(x, y) or (game.my_guild(x) is not null and game.my_guild(x) = game.my_guild(y));
$$;
-- o que o jogo mostra de outro jogador
create or replace function game.person(u uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', p.user_id, 'name', coalesce(nullif(p.pname, ''), 'Jogador'), 'level', p.level,
    'rating', p.rating, 'ranked', p.rank_w + p.rank_l > 0, 'code', game.fcode(p.user_id),
    'online', coalesce(p.last_seen > now() - interval '2 minutes', false), 'seen', p.last_seen,
    'guild', (select g.name from public.guild_members gm join public.guilds g on g.id = gm.guild_id where gm.user_id = p.user_id))
  from public.player p where p.user_id = u;
$$;
create or replace function game.rm_card(col jsonb, cid text) returns jsonb
language sql immutable as $$ select col || jsonb_build_object(cid, greatest(0, coalesce((col->>cid)::int, 0) - 1)) $$;

-- vitórias contam para a missão semanal da guilda
create or replace function game.guild_win(u uuid, n int) returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.guilds set week_wins = case when week_k = game.pkey('week') then week_wins + n else n end, week_k = game.pkey('week')
  where id = game.my_guild(u);
$$;
create or replace function game.stat(p public.player, k text, n int default 1) returns public.player
language plpgsql as $$
declare per text; cur jsonb;
begin
  p.stats := game.bump(p.stats, k, n);
  foreach per in array array['day', 'week', 'month'] loop
    cur := p.pstats->per;
    if cur is null or cur->>'k' is distinct from game.pkey(per) then cur := jsonb_build_object('k', game.pkey(per)); end if;
    p.pstats := p.pstats || jsonb_build_object(per, game.bump(cur, k, n));
  end loop;
  if k = 'wins' then perform game.guild_win(p.user_id, n); end if;
  return p;
end $$;

-- ---------- presença ----------
-- o jogo chama ao abrir e a cada minuto: marca "online" e guarda o nome mostrado aos outros
create or replace function public.social_touch(p_name text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  if not exists (select 1 from public.player where user_id = uid) then perform game.save(game.load(uid)); end if;
  update public.player set last_seen = now(), pname = coalesce(nullif(left(trim(coalesce(p_name, '')), 20), ''), pname)
  where user_id = uid;
  return jsonb_build_object('code', game.fcode(uid));
end $$;

-- ---------- amigos ----------
create or replace function public.friend_request(p_code text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); o uuid; c text := regexp_replace(coalesce(p_code, ''), '\D', '', 'g');
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  if length(c) <> 9 then raise exception 'jogador_nao_encontrado'; end if;
  select user_id into o from public.player where game.fcode(user_id) = c limit 1;
  if o is null then raise exception 'jogador_nao_encontrado'; end if;
  if o = uid then raise exception 'voce_mesmo'; end if;
  if game.are_friends(uid, o) then raise exception 'ja_amigos'; end if;
  if (select count(*) from public.friends where status = 'accepted' and uid in (a, b)) >= 100 then raise exception 'limite_amigos'; end if;
  -- a outra pessoa já tinha pedido: vira amizade
  if exists (select 1 from public.friends where a = o and b = uid) then
    update public.friends set status = 'accepted' where a = o and b = uid;
    return jsonb_build_object('accepted', true, 'friend', game.person(o));
  end if;
  insert into public.friends (a, b) values (uid, o) on conflict do nothing;
  return jsonb_build_object('requested', true, 'friend', game.person(o));
end $$;

create or replace function public.friend_respond(p_from uuid, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid();
begin
  if not exists (select 1 from public.friends where a = p_from and b = uid and status = 'pending') then raise exception 'sem_pedido'; end if;
  if p_accept then update public.friends set status = 'accepted' where a = p_from and b = uid;
  else delete from public.friends where a = p_from and b = uid; end if;
  return jsonb_build_object('ok', true);
end $$;

-- desfazer amizade ou cancelar um pedido enviado
create or replace function public.friend_remove(p_other uuid) returns jsonb
language sql security definer set search_path = public, pg_temp as $$
  delete from public.friends where (a = auth.uid() and b = p_other) or (a = p_other and b = auth.uid());
  select jsonb_build_object('ok', true);
$$;

create or replace function public.friends_list() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  return jsonb_build_object(
    'code', game.fcode(uid),
    'friends', coalesce((select jsonb_agg(x.p order by (x.p->>'online')::boolean desc, x.p->>'name')
       from (select game.person(case when a = uid then b else a end) p from public.friends where status = 'accepted' and uid in (a, b)) x
       where x.p is not null), '[]'::jsonb),
    'incoming', coalesce((select jsonb_agg(game.person(a)) from public.friends where b = uid and status = 'pending'), '[]'::jsonb),
    'outgoing', coalesce((select jsonb_agg(game.person(b)) from public.friends where a = uid and status = 'pending'), '[]'::jsonb),
    'challenges', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'code', m.code, 'from', game.person(m.p1)) order by m.created_at desc)
       from public.matches m where m.invited = uid and m.status = 'waiting' and m.created_at > now() - interval '1 day'), '[]'::jsonb));
end $$;

-- desafiar um amigo (ou membro da guilda): cria a partida por convite e avisa a pessoa
create or replace function public.friend_challenge(p_other uuid, p_name text, p_deck jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  if not game.close(auth.uid(), p_other) then raise exception 'nao_e_amigo'; end if;
  r := public.pvp_create(p_name, p_deck);
  update public.matches set invited = p_other where id = (r->>'id')::uuid;
  return r;
end $$;
create or replace function public.challenge_decline(p_id uuid) returns jsonb
language sql security definer set search_path = public, pg_temp as $$
  update public.matches set status = 'canceled', updated_at = now() where id = p_id and invited = auth.uid() and status = 'waiting';
  select jsonb_build_object('ok', true);
$$;

-- ---------- guilda ----------
create or replace function game.guild_out(gid uuid, uid uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', g.id, 'name', g.name, 'type', g.type, 'color', g.color, 'open', g.open,
    'max', game.econ('guildMax', 20),
    'role', (select role from public.guild_members where user_id = uid and guild_id = g.id),
    'members', coalesce((select jsonb_agg(game.person(m.user_id) || jsonb_build_object('role', m.role) order by m.role = 'leader' desc, m.joined_at)
       from public.guild_members m where m.guild_id = g.id), '[]'::jsonb),
    'requests', case when exists (select 1 from public.guild_members where user_id = uid and guild_id = g.id and role = 'leader')
       then coalesce((select jsonb_agg(game.person(r.user_id) order by r.created_at) from public.guild_requests r where r.guild_id = g.id), '[]'::jsonb)
       else '[]'::jsonb end,
    'posts', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'body', x.body, 'at', x.created_at, 'mine', x.user_id = uid) order by x.id desc)
       from (select * from public.guild_posts where guild_id = g.id order by id desc limit 30) x), '[]'::jsonb),
    'mission', jsonb_build_object('goal', game.econ('guildGoal', 50), 'gold', game.econ('guildGold', 20),
       'wins', case when g.week_k = game.pkey('week') then g.week_wins else 0 end,
       'claimed', coalesce((select (p.claimed->>('guild@' || game.pkey('week')))::boolean from public.player p where p.user_id = uid), false)))
  from public.guilds g where g.id = gid;
$$;

create or replace function public.guild_info() returns jsonb
language sql security definer set search_path = public, pg_temp as $$
  select coalesce(game.guild_out(game.my_guild(auth.uid()), auth.uid()), 'null'::jsonb);
$$;

create or replace function public.guild_create(p_name text, p_type text, p_color text, p_open boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); n text := trim(coalesce(p_name, '')); gid uuid;
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  if game.my_guild(uid) is not null then raise exception 'ja_tem_guilda'; end if;
  if length(n) < 3 or length(n) > 20 then raise exception 'nome_invalido'; end if;
  if exists (select 1 from public.guilds where lower(name) = lower(n)) then raise exception 'nome_em_uso'; end if;
  if coalesce(p_color, '') !~ '^#[0-9a-fA-F]{6}$' then p_color := '#4fd0c1'; end if;
  insert into public.guilds (name, type, color, open, week_k) values (n, coalesce(nullif(p_type, ''), 'fogo'), p_color, coalesce(p_open, true), game.pkey('week'))
  returning id into gid;
  insert into public.guild_members (user_id, guild_id, role) values (uid, gid, 'leader');
  delete from public.guild_requests where user_id = uid;
  return game.guild_out(gid, uid);
end $$;

create or replace function public.guild_search(p_q text) returns jsonb
language sql security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(x order by x.members desc, x.name), '[]'::jsonb) from (
    select g.id, g.name, g.type, g.color, g.open,
      (select count(*) from public.guild_members m where m.guild_id = g.id) as members,
      game.econ('guildMax', 20) as max,
      exists (select 1 from public.guild_requests r where r.guild_id = g.id and r.user_id = auth.uid()) as requested
    from public.guilds g
    where coalesce(p_q, '') = '' or g.name ilike '%' || replace(replace(p_q, '%', ''), '_', '') || '%'
    order by g.created_at desc limit 30) x;
$$;

create or replace function public.guild_join(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); g public.guilds;
begin
  if game.my_guild(uid) is not null then raise exception 'ja_tem_guilda'; end if;
  select * into g from public.guilds where id = p_id for update;
  if not found then raise exception 'guilda_nao_encontrada'; end if;
  if (select count(*) from public.guild_members where guild_id = p_id) >= game.econ('guildMax', 20) then raise exception 'guilda_cheia'; end if;
  if g.open then
    insert into public.guild_members (user_id, guild_id) values (uid, p_id);
    delete from public.guild_requests where user_id = uid;
    return jsonb_build_object('joined', true, 'guild', game.guild_out(p_id, uid));
  end if;
  insert into public.guild_requests (guild_id, user_id) values (p_id, uid) on conflict do nothing;
  return jsonb_build_object('requested', true);
end $$;

create or replace function public.guild_cancel_request(p_id uuid) returns jsonb
language sql security definer set search_path = public, pg_temp as $$
  delete from public.guild_requests where guild_id = p_id and user_id = auth.uid();
  select jsonb_build_object('ok', true);
$$;

-- líder: aceitar/recusar pedido, remover membro, passar a liderança, mudar a guilda
create or replace function game.leader_guild(u uuid) returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select guild_id from public.guild_members where user_id = u and role = 'leader';
$$;
create or replace function public.guild_respond(p_user uuid, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare gid uuid := game.leader_guild(auth.uid());
begin
  if gid is null then raise exception 'so_o_lider'; end if;
  if not exists (select 1 from public.guild_requests where guild_id = gid and user_id = p_user) then raise exception 'sem_pedido'; end if;
  if p_accept then
    if game.my_guild(p_user) is not null then delete from public.guild_requests where user_id = p_user and guild_id = gid; raise exception 'ja_tem_guilda'; end if;
    if (select count(*) from public.guild_members where guild_id = gid) >= game.econ('guildMax', 20) then raise exception 'guilda_cheia'; end if;
    insert into public.guild_members (user_id, guild_id) values (p_user, gid);
    delete from public.guild_requests where user_id = p_user;
  else
    delete from public.guild_requests where guild_id = gid and user_id = p_user;
  end if;
  return game.guild_out(gid, auth.uid());
end $$;
create or replace function public.guild_kick(p_user uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare gid uuid := game.leader_guild(auth.uid());
begin
  if gid is null then raise exception 'so_o_lider'; end if;
  if p_user = auth.uid() then raise exception 'use_sair'; end if;
  delete from public.guild_members where user_id = p_user and guild_id = gid;
  return game.guild_out(gid, auth.uid());
end $$;
create or replace function public.guild_transfer(p_user uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare gid uuid := game.leader_guild(auth.uid());
begin
  if gid is null then raise exception 'so_o_lider'; end if;
  if not exists (select 1 from public.guild_members where user_id = p_user and guild_id = gid) or p_user = auth.uid() then raise exception 'nao_e_membro'; end if;
  update public.guild_members set role = 'member' where user_id = auth.uid();
  update public.guild_members set role = 'leader' where user_id = p_user;
  return game.guild_out(gid, auth.uid());
end $$;
create or replace function public.guild_settings(p_open boolean, p_type text, p_color text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare gid uuid := game.leader_guild(auth.uid());
begin
  if gid is null then raise exception 'so_o_lider'; end if;
  update public.guilds set open = coalesce(p_open, open), type = coalesce(nullif(p_type, ''), type),
    color = case when coalesce(p_color, '') ~ '^#[0-9a-fA-F]{6}$' then p_color else color end
  where id = gid;
  return game.guild_out(gid, auth.uid());
end $$;
-- sair: o líder passa a liderança para o membro mais antigo; se era o último, a guilda acaba
create or replace function public.guild_leave() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); gid uuid := game.my_guild(auth.uid()); nxt uuid;
begin
  if gid is null then raise exception 'sem_guilda'; end if;
  if game.leader_guild(uid) is not null then
    select user_id into nxt from public.guild_members where guild_id = gid and user_id <> uid order by joined_at limit 1;
    if nxt is null then delete from public.guilds where id = gid; return jsonb_build_object('ok', true, 'closed', true); end if;
    update public.guild_members set role = 'leader' where user_id = nxt;
  end if;
  delete from public.guild_members where user_id = uid;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.guild_post(p_body text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); gid uuid := game.my_guild(auth.uid()); b text := trim(coalesce(p_body, ''));
begin
  if gid is null then raise exception 'sem_guilda'; end if;
  if length(b) < 1 or length(b) > 200 then raise exception 'recado_invalido'; end if;
  if (select count(*) from public.guild_posts where user_id = uid and created_at > now() - interval '1 minute') >= 5 then raise exception 'devagar'; end if;
  insert into public.guild_posts (guild_id, user_id, name, body)
  values (gid, uid, (select coalesce(nullif(pname, ''), 'Jogador') from public.player where user_id = uid), b);
  delete from public.guild_posts where guild_id = gid and id not in (select id from public.guild_posts where guild_id = gid order by id desc limit 100);
  return game.guild_out(gid, uid);
end $$;

-- missão semanal da guilda: cada membro resgata uma vez por semana quando a meta é batida
create or replace function public.guild_claim() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); gid uuid := game.my_guild(auth.uid()); g public.guilds; p public.player; k text := 'guild@' || game.pkey('week'); gold int;
begin
  if gid is null then raise exception 'sem_guilda'; end if;
  select * into g from public.guilds where id = gid;
  if g.week_k is distinct from game.pkey('week') or g.week_wins < game.econ('guildGoal', 50) then raise exception 'missao_incompleta'; end if;
  p := game.load(uid);
  if (p.claimed->>k)::boolean then raise exception 'ja_resgatada'; end if;
  gold := greatest(0, game.econ('guildGold', 20));
  p.claimed := p.claimed || jsonb_build_object(k, true); p.gold := p.gold + gold;
  perform game.save(p);
  return jsonb_build_object('gold', gold, 'state', game.out(p), 'guild', game.guild_out(gid, uid));
end $$;

create or replace function public.guild_ranking() returns jsonb
language sql security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(x order by x.power desc, x.members desc), '[]'::jsonb) from (
    select g.id, g.name, g.type, g.color, count(m.user_id) as members, coalesce(sum(p.rating), 0) as power,
      case when g.week_k = game.pkey('week') then g.week_wins else 0 end as wins, g.id = game.my_guild(auth.uid()) as mine
    from public.guilds g join public.guild_members m on m.guild_id = g.id join public.player p on p.user_id = m.user_id
    group by g.id order by power desc limit 30) x;
$$;

-- ---------- troca de cartas ----------
create or replace function game.trades_today(u uuid) returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int from public.trades where status = 'done' and u in (from_id, to_id)
    and (done_at at time zone 'utc')::date = (now() at time zone 'utc')::date;
$$;
create or replace function game.dupes(u uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.key, 'n', e.value::int, 'rarity', c.rarity) order by c.rarity desc, e.key), '[]'::jsonb)
  from public.player p cross join lateral jsonb_each_text(p.collection) e join public.cards c on c.id = e.key
  where p.user_id = u and e.value::int >= 2;
$$;

-- cartas repetidas minhas e da outra pessoa (para montar a troca)
create or replace function public.trade_cards(p_other uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid();
begin
  if not game.close(uid, p_other) then raise exception 'nao_e_amigo'; end if;
  return jsonb_build_object('mine', game.dupes(uid), 'theirs', game.dupes(p_other),
    'left', greatest(0, game.econ('tradePerDay', 3) - game.trades_today(uid)));
end $$;

create or replace function public.trade_offer(p_to uuid, p_give text, p_want text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); rg int; rw int; tid uuid;
begin
  if not game.close(uid, p_to) then raise exception 'nao_e_amigo'; end if;
  if p_give = p_want then raise exception 'mesma_carta'; end if;
  select rarity into rg from public.cards where id = p_give;
  select rarity into rw from public.cards where id = p_want;
  if rg is null or rw is null then raise exception 'carta_invalida'; end if;
  if rg <> rw then raise exception 'raridade_diferente'; end if;
  if coalesce((select (collection->>p_give)::int from public.player where user_id = uid), 0) < 2 then raise exception 'sem_repetida'; end if;
  if coalesce((select (collection->>p_want)::int from public.player where user_id = p_to), 0) < 2 then raise exception 'amigo_sem_repetida'; end if;
  if game.trades_today(uid) >= game.econ('tradePerDay', 3) then raise exception 'limite_trocas'; end if;
  if (select count(*) from public.trades where from_id = uid and status = 'pending') >= 5 then raise exception 'muitas_ofertas'; end if;
  insert into public.trades (from_id, to_id, give, want) values (uid, p_to, p_give, p_want) returning trades.id into tid;
  return jsonb_build_object('id', tid);
end $$;

create or replace function public.trade_respond(p_id uuid, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); t public.trades; a public.player; b public.player; lim int := game.econ('tradePerDay', 3);
begin
  select * into t from public.trades where id = p_id and to_id = uid and status = 'pending' for update;
  if not found then raise exception 'troca_indisponivel'; end if;
  if not p_accept then
    update public.trades set status = 'declined', done_at = now() where id = p_id;
    return jsonb_build_object('ok', true);
  end if;
  if not game.close(t.from_id, uid) then raise exception 'nao_e_amigo'; end if;
  if game.trades_today(uid) >= lim then raise exception 'limite_trocas'; end if;
  if game.trades_today(t.from_id) >= lim then raise exception 'limite_trocas_amigo'; end if;
  -- trava as duas contas na mesma ordem (evita impasse) e confere de novo as cartas
  if t.from_id < uid then a := game.load(t.from_id); b := game.load(uid); else b := game.load(uid); a := game.load(t.from_id); end if;
  if coalesce((a.collection->>t.give)::int, 0) < 2 then update public.trades set status = 'canceled', done_at = now() where id = p_id; raise exception 'amigo_sem_repetida'; end if;
  if coalesce((b.collection->>t.want)::int, 0) < 2 then raise exception 'sem_repetida'; end if;
  a.collection := game.add_card(game.rm_card(a.collection, t.give), t.want);
  b.collection := game.add_card(game.rm_card(b.collection, t.want), t.give);
  perform game.save(a); perform game.save(b);
  update public.trades set status = 'done', done_at = now() where id = p_id;
  return jsonb_build_object('ok', true, 'got', t.give, 'gave', t.want, 'state', game.out(b));
end $$;

create or replace function public.trade_cancel(p_id uuid) returns jsonb
language sql security definer set search_path = public, pg_temp as $$
  update public.trades set status = 'canceled', done_at = now() where id = p_id and from_id = auth.uid() and status = 'pending';
  select jsonb_build_object('ok', true);
$$;

create or replace function public.trade_list() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  return jsonb_build_object(
    'left', greatest(0, game.econ('tradePerDay', 3) - game.trades_today(uid)),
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

-- ---------- quem pode chamar ----------
do $$ declare f text; begin
  foreach f in array array['social_touch(text)', 'friend_request(text)', 'friend_respond(uuid, boolean)', 'friend_remove(uuid)', 'friends_list()',
    'friend_challenge(uuid, text, jsonb)', 'challenge_decline(uuid)', 'guild_info()', 'guild_create(text, text, text, boolean)', 'guild_search(text)',
    'guild_join(uuid)', 'guild_cancel_request(uuid)', 'guild_respond(uuid, boolean)', 'guild_kick(uuid)', 'guild_transfer(uuid)',
    'guild_settings(boolean, text, text)', 'guild_leave()', 'guild_post(text)', 'guild_claim()', 'guild_ranking()',
    'trade_cards(uuid)', 'trade_offer(uuid, text, text)', 'trade_respond(uuid, boolean)', 'trade_cancel(uuid)', 'trade_list()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
