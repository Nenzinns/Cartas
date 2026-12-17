-- =========================================================
-- Open TCG — Bots da Fila
-- Rode no SQL Editor depois de ranking.sql, ranking-fotos-2026-12.sql e missions-more.sql. Pode rodar de novo sem problema.
--
-- - Os bots são criados e editados na Área do desenvolvedor (aba Bots): nome, foto, dificuldade e baralho.
-- - Na Fila, se ninguém aparece em 20 segundos, o aparelho chama pvp_queue_bot e entra um bot ativo com a pontuação
--   perto da do jogador. O bot é sempre o lado 'op' (p2) da partida; quem joga por ele é a função pvp-move
--   (supabase/bot-ai.js), com a dificuldade guardada em matches.bot_diff.
-- - A partida vale pontos como qualquer partida da Fila. O bot começa com 1000 pontos, como todo jogador,
--   e aparece no Ranking Geral (não em Amigos nem em Guilda).
-- =========================================================

-- colunas do Ranking (de ranking.sql; aqui de novo para não depender da ordem)
alter table public.player add column if not exists rating int not null default 1000;
alter table public.player add column if not exists rank_w int not null default 0;
alter table public.player add column if not exists rank_l int not null default 0;
alter table public.player add column if not exists pname  text;
alter table public.matches add column if not exists p1_delta int;
alter table public.matches add column if not exists p2_delta int;

create table if not exists public.bots (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  diff       text not null default 'Intermediário',
  avatar     text not null default '0',              -- como a foto dos jogadores: número da figura (AVATAR_LOOKS)
  deck       jsonb not null default '[]'::jsonb,
  active     boolean not null default true,           -- false = pausado (não entra na Fila)
  rating     int not null default 1000,
  rank_w     int not null default 0,
  rank_l     int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.bots enable row level security;   -- ninguém lê direto: só pelas funções abaixo
revoke all on public.bots from public, anon, authenticated;
grant select, insert, update, delete on public.bots to service_role;

alter table public.matches add column if not exists bot uuid references public.bots (id) on delete set null;
alter table public.matches add column if not exists bot_diff text;   -- partida contra bot: a dificuldade dele (fica mesmo se o bot for excluído)

-- ---------- Área do desenvolvedor ----------
create or replace function public.bot_list() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_dev() then raise exception 'sem_permissao'; end if;
  return coalesce((select jsonb_agg(to_jsonb(b) - 'created_at' order by b.created_at) from public.bots b), '[]'::jsonb);
end $$;

-- cria (sem id) ou atualiza um bot; devolve o bot salvo
create or replace function public.bot_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare b public.bots; nm text := left(btrim(coalesce(p->>'name', '')), 20); d jsonb := coalesce(p->'deck', '[]'::jsonb);
begin
  if not public.is_dev() then raise exception 'sem_permissao'; end if;
  if nm = '' then raise exception 'bot_sem_nome'; end if;
  if jsonb_typeof(d) <> 'array' or jsonb_array_length(d) < 1 or jsonb_array_length(d) > 40 then raise exception 'baralho_invalido'; end if;
  if coalesce(p->>'diff', '') not in ('Iniciante', 'Intermediário', 'Avançado', 'Especialista') then raise exception 'dificuldade_invalida'; end if;
  if nullif(p->>'id', '') is null then
    insert into public.bots (name, diff, avatar, deck, active)
    values (nm, p->>'diff', left(coalesce(p->>'avatar', '0'), 4), d, coalesce((p->>'active')::boolean, true)) returning * into b;
  else
    update public.bots set name = nm, diff = p->>'diff', avatar = left(coalesce(p->>'avatar', '0'), 4), deck = d,
      active = coalesce((p->>'active')::boolean, true)
    where id = (p->>'id')::uuid returning * into b;
    if not found then raise exception 'bot_nao_encontrado'; end if;
  end if;
  return to_jsonb(b) - 'created_at';
end $$;

create or replace function public.bot_delete(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_dev() then raise exception 'sem_permissao'; end if;
  delete from public.bots where id = p_id;
end $$;

-- volta aos pontos de início (1000, sem partidas)
create or replace function public.bot_reset(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_dev() then raise exception 'sem_permissao'; end if;
  update public.bots set rating = 1000, rank_w = 0, rank_l = 0 where id = p_id;
end $$;

-- ---------- Fila: ninguém apareceu, entra um bot ----------
create or replace function public.pvp_queue_bot(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); m public.matches; b public.bots; r int;
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  select * into m from public.matches where id = p_id and p1 = uid and status = 'waiting' and public_queue for update;
  if not found then return jsonb_build_object('matched', false); end if;
  if now() - m.created_at < interval '15 seconds' then return jsonb_build_object('matched', false, 'early', true); end if;
  select rating into r from public.player where user_id = uid;
  -- o mais perto da pontuação do jogador (com um pouco de sorte, para não ser sempre o mesmo)
  select * into b from public.bots where active and jsonb_array_length(deck) > 0
  order by abs(rating - coalesce(r, 1000)) + random() * 150 limit 1;
  if not found then return jsonb_build_object('matched', false, 'nobots', true); end if;
  update public.matches set p2_name = left(b.name, 20), p2_deck = b.deck, bot = b.id, bot_diff = b.diff, status = 'playing',
    updated_at = now(), turn_started = now(), waiting_for = case when m.seed % 2 = 0 then '{me}'::text[] else '{op}'::text[] end
  where id = m.id;
  return jsonb_build_object('id', m.id, 'matched', true, 'bot_turn', m.seed % 2 <> 0);
end $$;
revoke all on function public.pvp_queue_bot(uuid) from public, anon;
grant execute on function public.pvp_queue_bot(uuid) to authenticated;
revoke all on function public.bot_list(), public.bot_save(jsonb), public.bot_delete(uuid), public.bot_reset(uuid) from public, anon;
grant execute on function public.bot_list(), public.bot_save(jsonb), public.bot_delete(uuid), public.bot_reset(uuid) to authenticated;

-- ---------- fim da partida: EXP e pontos (partida contra bot: só o jogador ganha EXP; os pontos são entre ele e o bot) ----------
create or replace function public.pvp_reward(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.matches; w uuid; l uuid; p public.player; rw int; rl int; d int; won boolean;
  wx int := greatest(0, game.econ('pvpWinExp', 25)); lx int := greatest(0, game.econ('pvpLoseExp', 10));
begin
  select * into m from public.matches where id = p_match for update;
  if not found or m.status <> 'over' or m.rewarded or m.winner is null or (m.p2 is null and m.bot_diff is null) then
    return jsonb_build_object('ok', false);
  end if;
  if m.bot_diff is not null then
    won := m.winner = 'me';
    p := game.load(m.p1); p := game.add_exp(p, case when won then wx else lx end); p := game.stat(p, 'battles');
    if won then p := game.stat(p, 'wins'); end if;
    perform game.save(p);
    select rating into rw from public.player where user_id = m.p1;
    select coalesce((select rating from public.bots where id = m.bot), 1000) into rl;
    if not won then select rw, rl into rl, rw; end if;   -- rw = de quem venceu, rl = de quem perdeu
    d := least(28, greatest(4, round(32 * (1 - 1 / (1 + power(10, (rl - rw) / 400.0))))::int));
    update public.player set rating = greatest(0, rating + case when won then d else -d end),
      rank_w = rank_w + case when won then 1 else 0 end, rank_l = rank_l + case when won then 0 else 1 end,
      pname = left(m.p1_name, 20) where user_id = m.p1;
    update public.bots set rating = greatest(0, rating + case when won then -d else d end),
      rank_w = rank_w + case when won then 0 else 1 end, rank_l = rank_l + case when won then 1 else 0 end where id = m.bot;
    update public.matches set p1_delta = case when won then d else -d end, p2_delta = case when won then -d else d end, rewarded = true where id = p_match;
    return jsonb_build_object('ok', true, 'points', d);
  end if;
  w := case when m.winner = 'me' then m.p1 else m.p2 end;
  l := case when m.winner = 'me' then m.p2 else m.p1 end;
  p := game.load(w); p := game.add_exp(p, wx);
  p := game.stat(game.stat(p, 'battles'), 'wins'); perform game.save(p);
  p := game.load(l); p := game.add_exp(p, lx);
  p := game.stat(p, 'battles'); perform game.save(p);
  if m.public_queue then
    select rating into rw from public.player where user_id = w;
    select rating into rl from public.player where user_id = l;
    d := least(28, greatest(4, round(32 * (1 - 1 / (1 + power(10, (rl - rw) / 400.0))))::int));
    update public.player set rating = rating + d, rank_w = rank_w + 1,
      pname = left(case when m.winner = 'me' then m.p1_name else m.p2_name end, 20) where user_id = w;
    update public.player set rating = greatest(0, rating - d), rank_l = rank_l + 1,
      pname = left(case when m.winner = 'me' then m.p2_name else m.p1_name end, 20) where user_id = l;
    update public.matches set p1_delta = case when m.winner = 'me' then d else -d end,
                              p2_delta = case when m.winner = 'op' then d else -d end where id = p_match;
  end if;
  update public.matches set rewarded = true where id = p_match;
  return jsonb_build_object('ok', true, 'winner_exp', wx, 'loser_exp', lx, 'points', d);
end $$;
revoke all on function public.pvp_reward(uuid) from public, anon, authenticated;
grant execute on function public.pvp_reward(uuid) to service_role;

-- ---------- missões: a partida contra bot conta como Ranqueada (só para o jogador) ----------
create or replace function game.rank_pos(u uuid) returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select ((select count(*) from public.player q where q.rank_w + q.rank_l > 0 and q.rating > p.rating)
        + (select count(*) from public.bots b where b.rank_w + b.rank_l > 0 and b.rating > p.rating) + 1)::int
  from public.player p where p.user_id = u and p.rank_w + p.rank_l > 0;
$$;

create or replace function game.mis_match() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare w uuid; l uuid; p public.player; friendly boolean;
begin
  if not (new.rewarded and not coalesce(old.rewarded, false)) or new.winner is null then return null; end if;
  if new.bot_diff is not null then
    p := game.load(new.p1); p := game.stat(p, 'ranked');
    if new.winner = 'me' then p := game.stat(p, 'ranked_wins'); end if;
    p := game.stat_min(p, 'rank_pos', game.rank_pos(new.p1)); perform game.save(p);
    return null;
  end if;
  if new.p2 is null then return null; end if;
  w := case when new.winner = 'me' then new.p1 else new.p2 end;
  l := case when new.winner = 'me' then new.p2 else new.p1 end;
  friendly := not coalesce(new.public_queue, false) and (new.invited is not null or game.are_friends(new.p1, new.p2));
  if coalesce(new.public_queue, false) then
    -- os pontos já foram atualizados pelo pvp_reward: a posição é a de agora
    p := game.load(w); p := game.stat(game.stat(p, 'ranked'), 'ranked_wins'); p := game.stat_min(p, 'rank_pos', game.rank_pos(w)); perform game.save(p);
    p := game.load(l); p := game.stat(p, 'ranked'); p := game.stat_min(p, 'rank_pos', game.rank_pos(l)); perform game.save(p);
  elsif friendly then
    p := game.load(w); p := game.stat(game.stat(p, 'friend_battles'), 'friend_wins'); perform game.save(p);
    p := game.load(l); p := game.stat(p, 'friend_battles'); perform game.save(p);
  end if;
  return null;
end $$;

-- ---------- Ranking Geral: jogadores e bots juntos ----------
create or replace function public.ranking() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); top jsonb; me jsonb;
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  with r as (
    select user_id as id, coalesce(nullif(pname, ''), 'Jogador') as name, rating, rank_w, rank_l, pavatar_s as avatar
    from public.player where rank_w + rank_l > 0
    union all
    select id, name, rating, rank_w, rank_l, avatar from public.bots where rank_w + rank_l > 0)
  select coalesce(jsonb_agg(to_jsonb(x) order by x.pos), '[]'::jsonb) into top from (
    select row_number() over (order by rating desc, rank_w desc, id) as pos, name, rating, rank_w as w, rank_l as l, id = uid as me, avatar
    from r order by rating desc, rank_w desc, id limit 50) x;
  select jsonb_build_object('rating', p.rating, 'w', p.rank_w, 'l', p.rank_l,
           'pos', case when p.rank_w + p.rank_l > 0 then game.rank_pos(uid) end,
           'total', (select count(*) from public.player where rank_w + rank_l > 0) + (select count(*) from public.bots where rank_w + rank_l > 0))
    into me from public.player p where user_id = uid;
  return jsonb_build_object('top', top, 'me', me);
end $$;
revoke all on function public.ranking() from public, anon;
grant execute on function public.ranking() to authenticated;
