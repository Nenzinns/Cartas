-- =========================================================
-- Open TCG — Ranking das partidas online
-- Rode no SQL Editor depois do matchmaking.sql e do dev-content.sql. Pode rodar de novo sem problema.
--
-- - Só as partidas da fila ("Procurar adversário") valem pontos; partidas por código de convite (com amigos) não,
--   para ninguém combinar vitórias.
-- - Todo mundo começa com 1000 pontos. Quem vence ganha e quem perde perde a mesma quantidade (sistema Elo):
--   vencer alguém com mais pontos dá mais; vencer alguém com bem menos dá pouco (entre 4 e 28 pontos).
-- - Faixas: Bronze, Prata (1100), Ouro (1250), Diamante (1400), Mestre (1600) — mostradas pelo jogo.
-- =========================================================

alter table public.player add column if not exists rating int not null default 1000;
alter table public.player add column if not exists rank_w int not null default 0;
alter table public.player add column if not exists rank_l int not null default 0;
alter table public.player add column if not exists pname  text;             -- nome mostrado no ranking
alter table public.matches add column if not exists p1_delta int;           -- pontos que cada um ganhou/perdeu
alter table public.matches add column if not exists p2_delta int;
create index if not exists player_rating on public.player (rating desc) where rank_w + rank_l > 0;

-- fim da partida online: EXP (da Economia) e, se veio da fila, os pontos do ranking
create or replace function public.pvp_reward(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.matches; w uuid; l uuid; p public.player; rw int; rl int; d int;
  wx int := greatest(0, game.econ('pvpWinExp', 25)); lx int := greatest(0, game.econ('pvpLoseExp', 10));
begin
  select * into m from public.matches where id = p_match for update;
  if not found or m.status <> 'over' or m.rewarded or m.winner is null or m.p2 is null then
    return jsonb_build_object('ok', false);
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

-- os 50 primeiros e a posição de quem pergunta
create or replace function public.ranking() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); top jsonb; me jsonb;
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.pos), '[]'::jsonb) into top from (
    select row_number() over (order by rating desc, rank_w desc, user_id) as pos, coalesce(nullif(pname, ''), 'Jogador') as name,
           rating, rank_w as w, rank_l as l, user_id = uid as me, pavatar_s as avatar
    from public.player where rank_w + rank_l > 0
    order by rating desc, rank_w desc, user_id limit 50) x;
  select jsonb_build_object('rating', p.rating, 'w', p.rank_w, 'l', p.rank_l,
           'pos', case when p.rank_w + p.rank_l > 0 then (select count(*) + 1 from public.player q where q.rank_w + q.rank_l > 0 and q.rating > p.rating) end,
           'total', (select count(*) from public.player where rank_w + rank_l > 0))
    into me from public.player p where user_id = uid;
  return jsonb_build_object('top', top, 'me', me);
end $$;
revoke all on function public.ranking() from public, anon;
grant execute on function public.ranking() to authenticated;
