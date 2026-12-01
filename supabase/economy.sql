-- =========================================================
-- Open TCG — economia no servidor
-- Rode no SQL Editor (depois do schema.sql). Depois rode o catalog.sql.
-- Pode rodar de novo sem problema.
--
-- O que fica aqui é decidido pelo servidor: moedas de ouro, EXP/nível, energia de pacote,
-- Escolha Misteriosa, coleção, estatísticas, missões, presente diário e recompensas de batalha.
-- O jogo só LÊ a tabela `player`; para mudar qualquer coisa ele chama as funções abaixo.
-- =========================================================

-- ---------- catálogo (preenchido pelo catalog.sql) ----------
create table if not exists public.cards (
  id     text primary key,
  rarity int  not null check (rarity between 1 and 4),
  pack   text not null default 'todos',
  kind   text not null
);
create table if not exists public.missions (
  id     text primary key,
  stat   text not null,
  goal   int  not null,
  gold   int  not null default 0,
  exp    int  not null default 0,
  period text not null default 'once'      -- 'day' | 'week' | 'month' (renovam) ou 'once' (conquista)
);
alter table public.missions add column if not exists period text not null default 'once';
create table if not exists public.config (
  key   text primary key,
  value jsonb not null
);
alter table public.cards    enable row level security;
alter table public.missions enable row level security;
alter table public.config   enable row level security;
drop policy if exists "cards: todos leem"    on public.cards;
drop policy if exists "missions: todos leem" on public.missions;
create policy "cards: todos leem"    on public.cards    for select using (true);
grant select on public.cards to service_role;   -- a função pvp-move lê as cartas publicadas
create policy "missions: todos leem" on public.missions for select using (true);
-- config não tem política: só as funções do servidor leem

-- ---------- estado de cada jogador ----------
create table if not exists public.player (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  gold           int  not null default 24,
  exp            int  not null default 0,
  level          int  not null default 1,
  stamina        int  not null default 2,
  stamina_ts     timestamptz not null default now(),
  wonder         int  not null default 5,
  wonder_ids     jsonb,                                   -- as 5 cartas da Escolha Misteriosa em andamento
  stats          jsonb not null default '{"packs":0,"wins":0,"battles":0,"wonder":0}',
  claimed        jsonb not null default '{}',             -- missões já resgatadas
  progress       jsonb not null default '{}',             -- oponentes da Batalha Solo já vencidos
  gift_day       date,
  collection     jsonb not null default '{}',             -- { id_da_carta: cópias }
  pstats         jsonb not null default '{}',             -- progresso do dia/semana/mês: { day: { k: '2026-12-01', packs: 1… }, week…, month… }
  battle_opp     text,
  battle_started timestamptz,
  updated_at     timestamptz not null default now()
);
alter table public.player add column if not exists pstats jsonb not null default '{}';
alter table public.player enable row level security;
drop policy if exists "player: ler o próprio" on public.player;
create policy "player: ler o próprio" on public.player
  for select to authenticated using ((select auth.uid()) = user_id);
-- sem políticas de insert/update/delete: o jogo não consegue alterar direto
revoke all on public.player from anon;
revoke insert, update, delete on public.player from authenticated;
grant select on public.player to authenticated;

-- ---------- funções internas ----------
create schema if not exists game;
revoke all on schema game from public, anon, authenticated;

-- linha do jogador (cria na primeira vez) com a energia de pacote recarregada
create or replace function game.load(uid uuid) returns public.player
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; prev jsonb; cd interval := interval '12 hours';
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  select * into p from public.player where user_id = uid for update;
  if not found then
    -- primeira vez: aproveita o progresso que já estava no save da nuvem, senão começa do zero
    select data into prev from public.saves where user_id = uid;
    insert into public.player (user_id, gold, exp, level, stamina, wonder, stats, claimed, progress, collection)
    values (uid,
      greatest(0, coalesce((prev->>'gold')::int, (prev->>'hourglass')::int, 24)),
      greatest(0, coalesce((prev->>'exp')::int, 0)),
      greatest(1, coalesce((prev->>'level')::int, 1)),
      least(2, greatest(0, coalesce((prev->>'stamina')::int, 2))),
      least(5, greatest(0, coalesce((prev->>'wonder')::int, 5))),
      coalesce(prev->'stats', '{"packs":0,"wins":0,"battles":0,"wonder":0}'::jsonb),
      coalesce(prev->'claimed', '{}'::jsonb),
      coalesce(prev->'progress', '{}'::jsonb),
      -- só cartas que existem no catálogo
      coalesce((select jsonb_object_agg(k, least(99, greatest(0, v::int))) from jsonb_each_text(prev->'collection') as e(k, v)
                where exists (select 1 from public.cards c where c.id = k)),
               (select value from public.config where key = 'starter_collection'), '{}'::jsonb))
    returning * into p;
  end if;
  -- recarrega 1 energia a cada 12 horas (máximo 2)
  while p.stamina < 2 and now() - p.stamina_ts >= cd loop
    p.stamina := p.stamina + 1; p.stamina_ts := p.stamina_ts + cd;
  end loop;
  return p;
end $$;

create or replace function game.save(p public.player) returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.player set gold = p.gold, exp = p.exp, level = p.level, stamina = p.stamina, stamina_ts = p.stamina_ts,
    wonder = p.wonder, wonder_ids = p.wonder_ids, stats = p.stats, claimed = p.claimed, progress = p.progress,
    gift_day = p.gift_day, collection = p.collection, pstats = p.pstats, battle_opp = p.battle_opp, battle_started = p.battle_started,
    updated_at = now()
  where user_id = p.user_id;
$$;

-- o que o jogo recebe de volta
create or replace function game.out(p public.player) returns jsonb
language sql stable as $$
  select jsonb_build_object('gold', p.gold, 'exp', p.exp, 'level', p.level, 'stamina', p.stamina,
    'staminaTs', (extract(epoch from p.stamina_ts) * 1000)::bigint, 'wonder', p.wonder, 'stats', p.stats,
    'claimed', p.claimed, 'progress', p.progress, 'giftDay', coalesce(p.gift_day::text, ''), 'collection', p.collection, 'pstats', p.pstats);
$$;

create or replace function game.add_card(col jsonb, cid text) returns jsonb
language sql immutable as $$ select col || jsonb_build_object(cid, coalesce((col->>cid)::int, 0) + 1) $$;

create or replace function game.add_exp(p public.player, n int) returns public.player
language plpgsql as $$
begin
  p.exp := p.exp + n;
  while p.exp >= 100 loop p.exp := p.exp - 100; p.level := p.level + 1; end loop;
  return p;
end $$;

create or replace function game.bump(stats jsonb, k text, n int default 1) returns jsonb
language sql immutable as $$ select stats || jsonb_build_object(k, coalesce((stats->>k)::int, 0) + n) $$;

-- chave do período atual (em UTC, igual ao jogo): dia '2026-12-01', semana = segunda-feira '2026-11-30', mês '2026-12'
create or replace function game.pkey(per text) returns text
language sql stable as $$
  select case per
    when 'day'   then to_char(now() at time zone 'utc', 'YYYY-MM-DD')
    when 'week'  then to_char(date_trunc('week', now() at time zone 'utc'), 'YYYY-MM-DD')
    when 'month' then to_char(now() at time zone 'utc', 'YYYY-MM')
  end;
$$;
-- soma uma estatística no total e no progresso do dia, da semana e do mês (zera quando o período vira)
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
  return p;
end $$;

-- sorteia 1 carta de uma raridade (do pacote ou "todos"; se não houver, de qualquer pacote)
create or replace function game.pick(rar int, pk text) returns text
language sql volatile security definer set search_path = public, pg_temp as $$
  select coalesce(
    (select id from public.cards where rarity = rar and (pack = pk or pack = 'todos') order by random() limit 1),
    (select id from public.cards where rarity = rar order by random() limit 1),
    (select id from public.cards order by random() limit 1));
$$;

-- ---------- funções que o jogo chama ----------

-- estado atual (e cria o jogador na primeira vez)
create or replace function public.game_state() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player;
begin
  p := game.load(auth.uid()); perform game.save(p);
  return game.out(p);
end $$;

-- abrir pacote: usa 1 energia (ou 12 moedas de ouro) e sorteia 5 cartas
create or replace function public.open_pack(p_pack text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; ids text[] := '{}'; r float; rar int; cid text; msg text;
begin
  p := game.load(auth.uid());
  if p.stamina > 0 then
    if p.stamina = 2 then p.stamina_ts := now(); end if;
    p.stamina := p.stamina - 1; msg := 'Energia de pacote usada';
  elsif p.gold >= 12 then
    p.gold := p.gold - 12; msg := '12 moedas de ouro usadas';
  else
    raise exception 'sem_energia';
  end if;
  for i in 0..4 loop
    r := random() * 100;
    rar := case when i < 3 then 1
                when i = 3 then (case when r < 70 then 1 when r < 92 then 2 else 3 end)
                else (case when r < 55 then 2 when r < 86 then 3 else 4 end) end;
    cid := game.pick(rar, p_pack);
    ids := ids || cid;
    p.collection := game.add_card(p.collection, cid);
  end loop;
  p := game.stat(p, 'packs');
  perform game.save(p);
  return jsonb_build_object('ids', to_jsonb(ids), 'msg', msg, 'state', game.out(p));
end $$;

-- Escolha Misteriosa: sorteia 5 cartas (o jogador escolhe 1 depois)
create or replace function public.wonder_start() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; ids text[] := '{}'; r float; rar int; refill boolean := false;
begin
  p := game.load(auth.uid());
  if p.wonder <= 0 then p.wonder := 5; refill := true; end if;   -- protótipo: recarrega quando acaba
  p.wonder := p.wonder - 1;
  for i in 1..5 loop
    r := random() * 100;
    rar := case when r < 45 then 1 when r < 75 then 2 when r < 92 then 3 else 4 end;
    ids := ids || game.pick(rar, 'todos');
  end loop;
  p.wonder_ids := to_jsonb(ids);
  perform game.save(p);
  return jsonb_build_object('ids', to_jsonb(ids), 'refill', refill, 'state', game.out(p));
end $$;

create or replace function public.wonder_pick(p_index int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; cid text;
begin
  p := game.load(auth.uid());
  if p.wonder_ids is null or p_index < 0 or p_index >= jsonb_array_length(p.wonder_ids) then raise exception 'sem_escolha'; end if;
  cid := p.wonder_ids->>p_index;
  p.collection := game.add_card(p.collection, cid);
  p.wonder_ids := null;
  p := game.stat(p, 'wonder');
  perform game.save(p);
  return jsonb_build_object('id', cid, 'state', game.out(p));
end $$;

-- resgatar missão. Diárias/semanais/mensais contam só o progresso do período atual e podem ser
-- resgatadas de novo no próximo período (a marca fica como "id@período"); conquistas, uma vez só.
create or replace function public.claim_mission(p_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; m public.missions; v int; ck text;
begin
  p := game.load(auth.uid());
  select * into m from public.missions where id = p_id;
  if not found then raise exception 'missao_desconhecida'; end if;
  ck := case when m.period = 'once' then p_id else p_id || '@' || game.pkey(m.period) end;
  if (p.claimed->>ck)::boolean then raise exception 'ja_resgatada'; end if;
  if m.stat = 'unique' then
    select count(*) into v from jsonb_each_text(p.collection) e where e.value::int > 0;
  elsif m.period = 'once' then
    v := coalesce((p.stats->>m.stat)::int, 0);
  elsif p.pstats->m.period->>'k' = game.pkey(m.period) then
    v := coalesce((p.pstats->m.period->>m.stat)::int, 0);
  else
    v := 0;
  end if;
  if v < m.goal then raise exception 'missao_incompleta'; end if;
  -- limpa marcas de períodos que já passaram
  select coalesce(jsonb_object_agg(k, val), '{}'::jsonb) into p.claimed from jsonb_each(p.claimed) e(k, val)
    where position('@' in k) = 0 or split_part(k, '@', 2) in (game.pkey('day'), game.pkey('week'), game.pkey('month'));
  p.claimed := p.claimed || jsonb_build_object(ck, true);
  p.gold := p.gold + m.gold;
  p := game.add_exp(p, m.exp);
  perform game.save(p);
  return jsonb_build_object('gold', m.gold, 'exp', m.exp, 'state', game.out(p));
end $$;

-- presente diário: +6 moedas de ouro por dia (dia em UTC, igual ao jogo)
create or replace function public.claim_gift() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; d date := (now() at time zone 'utc')::date;
begin
  p := game.load(auth.uid());
  if p.gift_day = d then raise exception 'ja_resgatado'; end if;
  p.gift_day := d; p.gold := p.gold + 6;
  perform game.save(p);
  return jsonb_build_object('gold', 6, 'state', game.out(p));
end $$;

-- batalha contra a IA: começo e fim (a recompensa só vale se a batalha durou pelo menos 20 segundos)
create or replace function public.battle_start(p_opp text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player;
begin
  p := game.load(auth.uid());
  p.battle_opp := p_opp; p.battle_started := now();
  perform game.save(p);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.battle_finish(p_opp text, p_win boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; xp int; first boolean := false;
begin
  p := game.load(auth.uid());
  if p.battle_started is null or p.battle_opp is distinct from p_opp or now() - p.battle_started < interval '20 seconds' then
    p.battle_started := null; p.battle_opp := null; perform game.save(p);
    raise exception 'batalha_invalida';
  end if;
  p.battle_started := null; p.battle_opp := null;
  p := game.stat(p, 'battles');
  if p_win then
    p := game.stat(p, 'wins');
    if p_opp <> 'rand' and not coalesce((p.progress->>p_opp)::boolean, false) then
      first := true; p.progress := p.progress || jsonb_build_object(p_opp, true);   -- batalhas dão só EXP; moedas vêm das missões
    end if;
  end if;
  xp := case when p_win then 25 else 10 end;
  p := game.add_exp(p, xp);
  perform game.save(p);
  return jsonb_build_object('exp', xp, 'first', first, 'state', game.out(p));
end $$;

-- só jogadores com conta podem chamar
revoke all on function public.game_state(), public.open_pack(text), public.wonder_start(), public.wonder_pick(int),
  public.claim_mission(text), public.claim_gift(), public.battle_start(text), public.battle_finish(text, boolean) from public, anon;
grant execute on function public.game_state(), public.open_pack(text), public.wonder_start(), public.wonder_pick(int),
  public.claim_mission(text), public.claim_gift(), public.battle_start(text), public.battle_finish(text, boolean) to authenticated;
