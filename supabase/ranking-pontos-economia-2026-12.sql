-- Pontos do Ranking = os valores da aba Economia (dezembro de 2026). Rode uma vez no SQL Editor do Supabase.
-- · Vitória na Fila: + "Ranking: pontos por vitória" (rankWinPts, 25). Derrota: − "Ranking: pontos perdidos" (rankLosePts, 10),
--   separados do EXP do nível (pvpWinExp/pvpLoseExp continuam valendo só para o EXP),
--   sem ficar abaixo de 0. Vale também contra bots. Antes era Elo (4 a 28 pontos conforme a diferença).
-- · Os pontos de todos (jogadores e bots) são recalculados pelas partidas da Fila já jogadas, na ordem em que aconteceram.

create or replace function public.pvp_reward(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.matches; w uuid; l uuid; p public.player; rw int; rl int; d int; dl int; won boolean;
  wx int := greatest(0, game.econ('pvpWinExp', 25)); lx int := greatest(0, game.econ('pvpLoseExp', 10));
  pw int := greatest(0, game.econ('rankWinPts', 25)); pl int := greatest(0, game.econ('rankLosePts', 10));   -- pontos do Ranking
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
    -- pontos do Ranking = os valores da aba Economia: quem vence ganha wx, quem perde perde lx (sem ficar abaixo de 0)
    d := pw;
    if won then select least(pl, rating) into dl from public.bots where id = m.bot;
    else select least(pl, rating) into dl from public.player where user_id = m.p1; end if;
    dl := coalesce(dl, 0);
    update public.player set rating = greatest(0, rating + case when won then d else -dl end),
      rank_w = rank_w + case when won then 1 else 0 end, rank_l = rank_l + case when won then 0 else 1 end,
      pname = left(m.p1_name, 20) where user_id = m.p1;
    update public.bots set rating = greatest(0, rating + case when won then -dl else d end),
      rank_w = rank_w + case when won then 0 else 1 end, rank_l = rank_l + case when won then 1 else 0 end where id = m.bot;
    update public.matches set p1_delta = case when won then d else -dl end, p2_delta = case when won then -dl else d end, rewarded = true where id = p_match;
    return jsonb_build_object('ok', true, 'points', d);
  end if;
  w := case when m.winner = 'me' then m.p1 else m.p2 end;
  l := case when m.winner = 'me' then m.p2 else m.p1 end;
  p := game.load(w); p := game.add_exp(p, wx);
  p := game.stat(game.stat(p, 'battles'), 'wins'); perform game.save(p);
  p := game.load(l); p := game.add_exp(p, lx);
  p := game.stat(p, 'battles'); perform game.save(p);
  if m.public_queue then
    d := pw; select least(pl, rating) into dl from public.player where user_id = l; dl := coalesce(dl, 0);
    update public.player set rating = rating + d, rank_w = rank_w + 1,
      pname = left(case when m.winner = 'me' then m.p1_name else m.p2_name end, 20) where user_id = w;
    update public.player set rating = greatest(0, rating - dl), rank_l = rank_l + 1,
      pname = left(case when m.winner = 'me' then m.p2_name else m.p1_name end, 20) where user_id = l;
    update public.matches set p1_delta = case when m.winner = 'me' then d else -dl end,
                              p2_delta = case when m.winner = 'op' then d else -dl end where id = p_match;
  end if;
  update public.matches set rewarded = true where id = p_match;
  return jsonb_build_object('ok', true, 'winner_exp', wx, 'loser_exp', lx, 'points', d);
end $$;
revoke all on function public.pvp_reward(uuid) from public, anon, authenticated;
grant execute on function public.pvp_reward(uuid) to service_role;

-- recálculo: pontos, vitórias e derrotas de todos saem das partidas da Fila, na ordem em que aconteceram.
-- Partida contra bot cujo bot foi apagado e criado de novo (bot vazio) acha o bot pelo nome.
do $$
declare m record; wx int := greatest(0, game.econ('rankWinPts', 25)); lx int := greatest(0, game.econ('rankLosePts', 10));
  won boolean; w uuid; l uuid; dl int; b uuid;
begin
  update public.player set rating = 0, rank_w = 0, rank_l = 0;
  update public.bots set rating = 0, rank_w = 0, rank_l = 0;
  for m in select * from public.matches where public_queue and rewarded and status = 'over' and winner in ('me', 'op')
             and (p2 is not null or bot is not null or bot_diff is not null) order by updated_at, created_at loop
    won := m.winner = 'me';
    if m.p2 is null then
      b := coalesce(m.bot, (select id from public.bots where name = m.p2_name order by created_at limit 1));
      if b is null then continue; end if;
      if won then select least(lx, rating) into dl from public.bots where id = b; else select least(lx, rating) into dl from public.player where user_id = m.p1; end if;
      dl := coalesce(dl, 0);
      update public.player set rating = rating + case when won then wx else -dl end,
        rank_w = rank_w + case when won then 1 else 0 end, rank_l = rank_l + case when won then 0 else 1 end where user_id = m.p1;
      update public.bots set rating = rating + case when won then -dl else wx end,
        rank_w = rank_w + case when won then 0 else 1 end, rank_l = rank_l + case when won then 1 else 0 end where id = b;
    else
      w := case when won then m.p1 else m.p2 end; l := case when won then m.p2 else m.p1 end;
      select least(lx, rating) into dl from public.player where user_id = l; dl := coalesce(dl, 0);
      update public.player set rating = rating + wx, rank_w = rank_w + 1 where user_id = w;
      update public.player set rating = rating - dl, rank_l = rank_l + 1 where user_id = l;
    end if;
    update public.matches set p1_delta = case when won then wx else -dl end, p2_delta = case when won then -dl else wx end where id = m.id;
  end loop;
end $$;
