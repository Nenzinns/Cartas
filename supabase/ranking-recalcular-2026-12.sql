-- Recalcula os pontos do Ranking (23 de dezembro de 2026). Rode no SQL Editor do Supabase, depois de ranking-pontos-sinal-2026-12.sql.
-- Refaz pontos, vitórias e derrotas de jogadores e bots com todas as partidas da Fila já jogadas, na ordem em que aconteceram,
-- usando os valores atuais da aba Economia (rankWinPts e rankLosePts, com sinal; ninguém fica abaixo de 0).
-- Não mexe em EXP, essências nem prêmios. Pode ser rodado de novo quando os valores mudarem, na mesma temporada:
-- depois que uma temporada fecha, ele não roda (somaria as partidas das temporadas antigas).
do $$
declare m record; pw int := game.econ('rankWinPts', 25); pl int := game.econ('rankLosePts', -10);
  won boolean; w uuid; l uuid; b uuid; rw int; rl int; d int; dl int;
begin
  if exists (select 1 from public.rank_seasons) then raise exception 'ja_houve_temporada_fechada'; end if;
  lock table public.matches in share row exclusive mode;   -- nenhuma partida termina no meio do recálculo
  update public.player set rating = 0, rank_w = 0, rank_l = 0 where rating <> 0 or rank_w <> 0 or rank_l <> 0;
  update public.bots set rating = 0, rank_w = 0, rank_l = 0 where rating <> 0 or rank_w <> 0 or rank_l <> 0;
  for m in select * from public.matches where public_queue and rewarded and status = 'over' and winner in ('me', 'op')
             and (p2 is not null or bot is not null or bot_diff is not null) order by updated_at, created_at loop
    won := m.winner = 'me';
    if m.p2 is null then
      -- bot apagado e criado de novo: acha pelo nome
      b := coalesce((select id from public.bots where id = m.bot), (select id from public.bots where name = m.p2_name order by created_at limit 1));
      select rating into rw from public.player where user_id = m.p1; select rating into rl from public.bots where id = b;
      if not won then select rl, rw into rw, rl; end if;
      d := greatest(pw, -coalesce(rw, 0)); dl := greatest(pl, -coalesce(rl, 0));
      update public.player set rating = rating + case when won then d else dl end,
        rank_w = rank_w + case when won then 1 else 0 end, rank_l = rank_l + case when won then 0 else 1 end where user_id = m.p1;
      update public.bots set rating = rating + case when won then dl else d end,
        rank_w = rank_w + case when won then 0 else 1 end, rank_l = rank_l + case when won then 1 else 0 end where id = b;
    else
      w := case when won then m.p1 else m.p2 end; l := case when won then m.p2 else m.p1 end;
      select rating into rw from public.player where user_id = w; select rating into rl from public.player where user_id = l;
      d := greatest(pw, -coalesce(rw, 0)); dl := greatest(pl, -coalesce(rl, 0));
      update public.player set rating = rating + d, rank_w = rank_w + 1 where user_id = w;
      update public.player set rating = rating + dl, rank_l = rank_l + 1 where user_id = l;
    end if;
    update public.matches set p1_delta = case when won then d else dl end, p2_delta = case when won then dl else d end where id = m.id;
  end loop;
end $$;
