-- =========================================================
-- Open TCG — partidas online conferidas pelo servidor (passo 3)
-- Rode no SQL Editor DEPOIS de publicar a função pvp-move (Edge Functions).
-- Pode rodar de novo sem problema.
--
-- A partir daqui, toda jogada passa pela função pvp-move, que refaz a partida com o motor do jogo
-- e só grava jogadas válidas. O jogo não consegue mais gravar jogadas nem declarar o vencedor direto.
-- Recompensa das partidas online: só EXP (vencer +25, perder +10). Moedas de ouro ficam para as missões.
-- =========================================================

alter table public.matches add column if not exists rewarded boolean not null default false;

-- EXP dos dois jogadores no fim da partida (chamada só pela função do servidor, uma vez por partida)
create or replace function public.pvp_reward(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.matches; w uuid; l uuid; p public.player;
begin
  select * into m from public.matches where id = p_match for update;
  if not found or m.status <> 'over' or m.rewarded or m.winner is null or m.p2 is null then
    return jsonb_build_object('ok', false);
  end if;
  w := case when m.winner = 'me' then m.p1 else m.p2 end;
  l := case when m.winner = 'me' then m.p2 else m.p1 end;
  p := game.load(w); p := game.add_exp(p, 25);
  p := game.stat(game.stat(p, 'battles'), 'wins'); perform game.save(p);
  p := game.load(l); p := game.add_exp(p, 10);
  p := game.stat(p, 'battles'); perform game.save(p);
  update public.matches set rewarded = true where id = p_match;
  return jsonb_build_object('ok', true, 'winner_exp', 25, 'loser_exp', 10);
end $$;
revoke all on function public.pvp_reward(uuid) from public, anon, authenticated;
grant execute on function public.pvp_reward(uuid) to service_role;

-- o jogo não grava mais jogadas nem o vencedor direto: só pela função pvp-move
revoke execute on function public.pvp_move(uuid, jsonb), public.pvp_finish(uuid, text) from authenticated;
grant execute on function public.pvp_move(uuid, jsonb), public.pvp_finish(uuid, text) to service_role;
