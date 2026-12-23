-- Pontos do Ranking com sinal (23 de dezembro de 2026). Rode uma vez no SQL Editor do Supabase, depois de ranking-premios-abrir-2026-12.sql.
-- "Pontos da vitória" (rankWinPts) e "Pontos da derrota" (rankLosePts), na aba Economia, valem com o sinal que têm:
-- 3 dá 3 pontos, -3 tira 3. Ninguém fica abaixo de 0. Antes o valor da derrota era sempre descontado.
-- As partidas já jogadas não mudam.
create or replace function public.pvp_reward(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.matches; w uuid; l uuid; p public.player; d int; dl int; rw int; rl int; won boolean;
  wx int := greatest(0, game.econ('pvpWinExp', 25)); lx int := greatest(0, game.econ('pvpLoseExp', 10));
  pw int := game.econ('rankWinPts', 25); pl int := game.econ('rankLosePts', -10);   -- pontos do Ranking, com sinal: positivo dá, negativo tira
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
    -- d = o que quem venceu recebe, dl = o que quem perdeu recebe (negativo tira, sem ninguém ficar abaixo de 0)
    select rating into rw from public.player where user_id = m.p1; select rating into rl from public.bots where id = m.bot;
    if not won then select rl, rw into rw, rl; end if;   -- rw / rl = os pontos de quem venceu / de quem perdeu
    d := greatest(pw, -coalesce(rw, 0)); dl := greatest(pl, -coalesce(rl, 0));
    update public.player set rating = greatest(0, rating + case when won then d else dl end),
      rank_w = rank_w + case when won then 1 else 0 end, rank_l = rank_l + case when won then 0 else 1 end,
      pname = left(m.p1_name, 20) where user_id = m.p1;
    update public.bots set rating = greatest(0, rating + case when won then dl else d end),
      rank_w = rank_w + case when won then 0 else 1 end, rank_l = rank_l + case when won then 1 else 0 end where id = m.bot;
    update public.matches set p1_delta = case when won then d else dl end, p2_delta = case when won then dl else d end, rewarded = true where id = p_match;
    update public.matches set p1_prize = game.rank_prize(m.p1, won) where id = p_match;
    return jsonb_build_object('ok', true, 'points', d);
  end if;
  w := case when m.winner = 'me' then m.p1 else m.p2 end;
  l := case when m.winner = 'me' then m.p2 else m.p1 end;
  p := game.load(w); p := game.add_exp(p, wx);
  p := game.stat(game.stat(p, 'battles'), 'wins'); perform game.save(p);
  p := game.load(l); p := game.add_exp(p, lx);
  p := game.stat(p, 'battles'); perform game.save(p);
  if m.public_queue then
    select rating into rw from public.player where user_id = w; select rating into rl from public.player where user_id = l;
    d := greatest(pw, -coalesce(rw, 0)); dl := greatest(pl, -coalesce(rl, 0));
    update public.player set rating = greatest(0, rating + d), rank_w = rank_w + 1,
      pname = left(case when m.winner = 'me' then m.p1_name else m.p2_name end, 20) where user_id = w;
    update public.player set rating = greatest(0, rating + dl), rank_l = rank_l + 1,
      pname = left(case when m.winner = 'me' then m.p2_name else m.p1_name end, 20) where user_id = l;
    update public.matches set p1_delta = case when m.winner = 'me' then d else dl end,
                              p2_delta = case when m.winner = 'op' then d else dl end where id = p_match;
    update public.matches set p1_prize = game.rank_prize(m.p1, m.winner = 'me'), p2_prize = game.rank_prize(m.p2, m.winner = 'op') where id = p_match;
  end if;
  update public.matches set rewarded = true where id = p_match;
  return jsonb_build_object('ok', true, 'winner_exp', wx, 'loser_exp', lx, 'points', d);
end $$;
revoke all on function public.pvp_reward(uuid) from public, anon, authenticated;
grant execute on function public.pvp_reward(uuid) to service_role;
