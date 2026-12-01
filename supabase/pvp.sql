-- =========================================================
-- Open TCG — partidas online entre dois jogadores (por código de convite, por turnos)
-- Rode no SQL Editor depois do economy.sql e do cards.sql. Pode rodar de novo sem problema.
--
-- Como funciona: a partida guarda a semente e os baralhos; cada jogada vai para `match_moves`
-- em ordem (n = 0, 1, 2…). Os dois aparelhos rodam o mesmo motor (js/engine.js) com a mesma
-- semente e as mesmas jogadas, e por isso chegam ao mesmo estado. O tempo real avisa o outro
-- aparelho a cada jogada. Lados no motor: quem cria = 'me', quem entra = 'op'.
-- (Passo 3: o servidor também vai rodar o motor para conferir cada jogada.)
-- =========================================================

create table if not exists public.matches (
  id         uuid primary key default gen_random_uuid(),
  code       text unique not null,
  status     text not null default 'waiting' check (status in ('waiting', 'playing', 'over', 'canceled')),
  seed       bigint not null,
  p1         uuid not null references auth.users (id) on delete cascade,
  p2         uuid references auth.users (id) on delete cascade,
  p1_name    text,
  p2_name    text,
  p1_deck    jsonb not null,
  p2_deck    jsonb,
  winner     text check (winner in ('me', 'op')),
  turn_started timestamptz,                         -- quando o turno atual (ou a preparação) começou: relógio do turno
  waiting_for  text[] not null default '{me,op}',   -- quem precisa agir agora (para o aviso de "sua vez")
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists matches_p1 on public.matches (p1, status);
create index if not exists matches_p2 on public.matches (p2, status);

create table if not exists public.match_moves (
  match_id   uuid not null references public.matches (id) on delete cascade,
  n          int  not null,
  by         uuid not null references auth.users (id) on delete cascade,
  move       jsonb not null,
  created_at timestamptz not null default now(),
  primary key (match_id, n)
);

-- só os dois jogadores veem a partida e as jogadas; ninguém grava direto (só pelas funções)
alter table public.matches     enable row level security;
alter table public.match_moves enable row level security;
drop policy if exists "matches: jogadores leem" on public.matches;
drop policy if exists "moves: jogadores leem"   on public.match_moves;
create policy "matches: jogadores leem" on public.matches for select to authenticated
  using ((select auth.uid()) in (p1, p2));
create policy "moves: jogadores leem" on public.match_moves for select to authenticated
  using (exists (select 1 from public.matches m where m.id = match_id and (select auth.uid()) in (m.p1, m.p2)));
revoke all on public.matches, public.match_moves from anon;
revoke insert, update, delete on public.matches, public.match_moves from authenticated;
grant select on public.matches, public.match_moves to authenticated;
grant select, insert, update, delete on public.matches, public.match_moves to service_role;   -- a função pvp-move

-- tempo real: avisa os aparelhos quando chega uma jogada ou a partida muda
do $$ begin
  alter publication supabase_realtime add table public.matches;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.match_moves;
exception when duplicate_object then null; end $$;

-- ---------- funções ----------

-- criar partida: devolve o código de convite
create or replace function public.pvp_create(p_name text, p_deck jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); c text; abc text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; m public.matches;
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  if jsonb_typeof(p_deck) <> 'array' or jsonb_array_length(p_deck) < 1 or jsonb_array_length(p_deck) > 40 then raise exception 'baralho_invalido'; end if;
  -- uma partida esperando por vez: cancela a anterior que ninguém entrou
  update public.matches set status = 'canceled', updated_at = now() where p1 = uid and status = 'waiting';
  loop
    c := '';
    for i in 1..6 loop c := c || substr(abc, 1 + floor(random() * length(abc))::int, 1); end loop;
    exit when not exists (select 1 from public.matches where code = c);
  end loop;
  insert into public.matches (code, seed, p1, p1_name, p1_deck)
  values (c, floor(random() * 4294967295)::bigint, uid, left(coalesce(p_name, ''), 20), p_deck)
  returning * into m;
  return jsonb_build_object('id', m.id, 'code', m.code);
end $$;

-- entrar numa partida pelo código
create or replace function public.pvp_join(p_code text, p_name text, p_deck jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); m public.matches;
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  if jsonb_typeof(p_deck) <> 'array' or jsonb_array_length(p_deck) < 1 or jsonb_array_length(p_deck) > 40 then raise exception 'baralho_invalido'; end if;
  select * into m from public.matches where code = upper(trim(p_code)) for update;
  if not found then raise exception 'codigo_nao_encontrado'; end if;
  if m.p1 = uid then raise exception 'propria_partida'; end if;
  if m.status <> 'waiting' then raise exception 'partida_indisponivel'; end if;
  update public.matches set p2 = uid, p2_name = left(coalesce(p_name, ''), 20), p2_deck = p_deck, status = 'playing', updated_at = now(),
    turn_started = now(), waiting_for = '{me,op}'   -- a preparação também tem relógio
  where id = m.id;
  return jsonb_build_object('id', m.id);
end $$;

-- registrar uma jogada (o servidor dá o número dela, em ordem)
create or replace function public.pvp_move(p_id uuid, p_move jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); m public.matches; side text; nn int;
begin
  select * into m from public.matches where id = p_id for update;
  if not found or (uid is distinct from m.p1 and uid is distinct from m.p2) then raise exception 'sem_partida'; end if;
  if m.status <> 'playing' then raise exception 'partida_encerrada'; end if;
  side := case when uid = m.p1 then 'me' else 'op' end;
  if p_move->>'who' is distinct from side then raise exception 'lado_errado'; end if;
  if length(p_move::text) > 2000 then raise exception 'jogada_invalida'; end if;
  select coalesce(max(n) + 1, 0) into nn from public.match_moves where match_id = p_id;
  insert into public.match_moves (match_id, n, by, move) values (p_id, nn, uid, p_move);
  update public.matches set updated_at = now() where id = p_id;
  return jsonb_build_object('n', nn);
end $$;

-- fim da partida (por enquanto quem joga informa o vencedor; o passo 3 vai conferir no servidor)
create or replace function public.pvp_finish(p_id uuid, p_winner text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); m public.matches;
begin
  select * into m from public.matches where id = p_id for update;
  if not found or (uid is distinct from m.p1 and uid is distinct from m.p2) then raise exception 'sem_partida'; end if;
  if p_winner not in ('me', 'op') then raise exception 'vencedor_invalido'; end if;
  if m.status = 'playing' then
    update public.matches set status = 'over', winner = p_winner, updated_at = now() where id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- cancelar uma partida que ainda está esperando o segundo jogador
create or replace function public.pvp_cancel(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.matches set status = 'canceled', updated_at = now()
  where id = p_id and p1 = auth.uid() and status = 'waiting';
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.pvp_create(text, jsonb), public.pvp_join(text, text, jsonb), public.pvp_move(uuid, jsonb),
  public.pvp_finish(uuid, text), public.pvp_cancel(uuid) from public, anon;
grant execute on function public.pvp_create(text, jsonb), public.pvp_join(text, text, jsonb), public.pvp_move(uuid, jsonb),
  public.pvp_finish(uuid, text), public.pvp_cancel(uuid) to authenticated;
