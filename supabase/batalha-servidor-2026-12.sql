-- Partidas contra o computador: o servidor refaz a partida antes de pagar. Rode por último, uma vez, no SQL Editor do
-- Supabase, e publique a função pvp-move no mesmo momento. Pode rodar de novo. Precisa do baralho-servidor-2026-12.sql.
-- - battle_start(oponente, baralho): confere nível e baralho, sorteia a semente e guarda os dois baralhos.
-- - No fim, o jogo manda só as jogadas do jogador para a função pvp-move ({ solo, moves }). Ela refaz a partida com o mesmo
--   motor, joga pelo oponente e chama battle_done com o resultado que ela mesma encontrou.
-- - battle_finish, que aceitava "ganhei" do aparelho, deixa de existir.

create table if not exists public.solo_battles (
  user_id    uuid primary key references auth.users(id) on delete cascade,   -- uma partida por jogador: começar outra troca a linha
  id         uuid not null default gen_random_uuid(),
  opp        text not null,
  seed       bigint not null,
  deck       jsonb not null,
  op_deck    jsonb not null,
  started_at timestamptz not null default now(),
  result     jsonb                                   -- já paga: guarda o que foi dado (se a resposta se perder, o jogo pergunta de novo)
);
alter table public.solo_battles enable row level security;
revoke all on public.solo_battles from public, anon, authenticated;
grant select on public.solo_battles to service_role;

drop function if exists public.battle_start(text);
create or replace function public.battle_start(p_opp text, p_deck jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; o jsonb; od jsonb; b public.solo_battles;
begin
  p := game.load(auth.uid());
  o := game.item('opponents', p_opp);
  if o is null then raise exception 'oponente_desconhecido'; end if;
  if p.level < coalesce((o->>'level')::int, 1) then raise exception 'nivel_baixo'; end if;
  perform game.check_deck(p.user_id, p_deck);
  select jsonb_agg(x.id order by x.n) into od from jsonb_array_elements_text(coalesce(o->'deck', '[]'::jsonb)) with ordinality x(id, n)
    join public.cards c on c.id = x.id;
  if od is null then raise exception 'oponente_sem_cartas'; end if;
  p.battle_opp := p_opp; p.battle_started := now();
  perform game.save(p);
  insert into public.solo_battles as s (user_id, opp, seed, deck, op_deck) values (p.user_id, p_opp, floor(random() * 4294967295)::bigint, p_deck, od)
    on conflict (user_id) do update set id = gen_random_uuid(), opp = excluded.opp, seed = excluded.seed, deck = excluded.deck,
      op_deck = excluded.op_deck, started_at = now(), result = null
    returning * into b;
  return jsonb_build_object('id', b.id, 'seed', b.seed, 'deck', b.deck, 'op_deck', b.op_deck);
end $$;

-- só a função pvp-move chama, depois de refazer a partida: EXP do oponente (ou da Economia) e essências na 1ª vitória
drop function if exists public.battle_finish(text, boolean);
create or replace function public.battle_done(p_user uuid, p_id uuid, p_win boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; b public.solo_battles; xp int; gold int := 0; first boolean := false; o jsonb; r jsonb;
begin
  select * into b from public.solo_battles where user_id = p_user and id = p_id for update;
  if not found then raise exception 'batalha_trocada'; end if;
  p := game.load(p_user);
  if b.result is not null then return b.result || jsonb_build_object('state', game.out(p)); end if;
  if now() - b.started_at < interval '20 seconds' then raise exception 'batalha_invalida'; end if;
  o := game.item('opponents', b.opp);
  p.battle_started := null; p.battle_opp := null;
  p := game.stat(game.stat(p, 'battles'), 'prog_battles');
  if p_win then
    p := game.stat(game.stat(game.stat(p, 'wins'), 'prog_wins'), 'pw:' || b.opp);
    if not coalesce((p.progress->>b.opp)::boolean, false) then
      first := true; p.progress := p.progress || jsonb_build_object(b.opp, true);
      gold := greatest(0, coalesce((o->>'firstGold')::int, 0));
      p.gold := p.gold + gold;
    end if;
  end if;
  xp := greatest(0, case when p_win then coalesce((o->>'expWin')::int, game.econ('winExp', 25))
                         else coalesce((o->>'expLose')::int, game.econ('loseExp', 10)) end);
  p := game.add_exp(p, xp);
  perform game.save(p);
  r := jsonb_build_object('win', p_win, 'exp', xp, 'gold', gold, 'first', first);
  update public.solo_battles set result = r where user_id = p_user;
  return r || jsonb_build_object('state', game.out(p));
end $$;

revoke all on function public.battle_start(text, jsonb), public.battle_done(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.battle_start(text, jsonb) to authenticated;
grant execute on function public.battle_done(uuid, uuid, boolean) to service_role;
