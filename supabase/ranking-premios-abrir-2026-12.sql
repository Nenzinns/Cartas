-- Prêmios do Ranking: o pacote de prêmio abre na hora (dezembro de 2026). Rode depois do ranking-premios-2026-12.sql.
-- Os pacotes do prêmio (por partida da Fila e no fim da temporada) já são abertos no servidor quando o prêmio é dado:
-- as cartas entram na coleção e o jogo mostra quais saíram (na tela de resultado da partida e no aviso da temporada).
-- Nada fica guardado para abrir depois (player.free_packs deixa de ser usado).

alter table public.matches add column if not exists p1_prize jsonb;   -- { gold, pack, n, ids } do prêmio de cada lado
alter table public.matches add column if not exists p2_prize jsonb;
alter table public.rank_awards add column if not exists cards jsonb not null default '[]'::jsonb;

-- sorteia as 5 cartas de um pacote (as mesmas chances de open_pack)
create or replace function game.roll_pack(pk_id text) returns text[]
language plpgsql security definer set search_path = public, pg_temp as $$
declare pk jsonb := game.item('packs', pk_id); pool text[]; ids text[] := '{}'; r float; rar int;
begin
  select coalesce(array_agg(x), '{}') into pool from jsonb_array_elements_text(coalesce(pk->'cards', '[]'::jsonb)) x;
  for i in 0..4 loop
    r := random() * 100;
    rar := case when i < 3 then 1
                when i = 3 then (case when r < 70 then 1 when r < 92 then 2 else 3 end)
                else (case when r < 55 then 2 when r < 86 then 3 else 4 end) end;
    ids := ids || game.pick_in(rar, pk_id, pool);
  end loop;
  return ids;
end $$;
-- dá moedas e abre na hora os pacotes do prêmio: devolve { gold, pack, n, ids } (pacote que não existe mais é ignorado)
create or replace function game.give_open(u uuid, g int, pk text, n int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; ids text[] := '{}'; c text; k int := 0;
begin
  if u is null then return null; end if;
  g := greatest(0, coalesce(g, 0)); n := least(20, greatest(0, coalesce(n, 0)));
  if pk is null or game.item('packs', pk) is null then pk := null; n := 0; end if;
  p := game.load(u);
  p.gold := p.gold + g;
  while k < n loop
    foreach c in array game.roll_pack(pk) loop ids := ids || c; p.collection := game.add_card(p.collection, c); end loop;
    p := game.stat(p, 'packs'); k := k + 1;
  end loop;
  perform game.save(p);
  return jsonb_build_object('gold', g, 'pack', pk, 'n', n, 'ids', to_jsonb(ids));
end $$;
revoke all on function game.roll_pack(text), game.give_open(uuid, int, text, int) from public, anon, authenticated;

-- prêmio de uma partida da Fila (vitória ou derrota), conforme a Economia; nada a dar = null
drop function if exists game.rank_prize(uuid, boolean);
create or replace function game.rank_prize(u uuid, won boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare g int; pk text; n int;
begin
  if u is null then return null; end if;
  if won then g := game.econ('rankWinGold', 0); pk := game.econ_txt('rankWinPack'); n := game.econ('rankWinPackN', 0);
  else g := game.econ('rankLoseGold', 0); pk := game.econ_txt('rankLosePack'); n := game.econ('rankLosePackN', 0); end if;
  if coalesce(g, 0) <= 0 and (pk is null or coalesce(n, 0) <= 0) then return null; end if;
  return game.give_open(u, g, pk, n);
end $$;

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
    d := pw; select least(pl, rating) into dl from public.player where user_id = l; dl := coalesce(dl, 0);
    update public.player set rating = rating + d, rank_w = rank_w + 1,
      pname = left(case when m.winner = 'me' then m.p1_name else m.p2_name end, 20) where user_id = w;
    update public.player set rating = greatest(0, rating - dl), rank_l = rank_l + 1,
      pname = left(case when m.winner = 'me' then m.p2_name else m.p1_name end, 20) where user_id = l;
    update public.matches set p1_delta = case when m.winner = 'me' then d else -dl end,
                              p2_delta = case when m.winner = 'op' then d else -dl end where id = p_match;
    update public.matches set p1_prize = game.rank_prize(m.p1, m.winner = 'me'), p2_prize = game.rank_prize(m.p2, m.winner = 'op') where id = p_match;
  end if;
  update public.matches set rewarded = true where id = p_match;
  return jsonb_build_object('ok', true, 'winner_exp', wx, 'loser_exp', lx, 'points', d);
end $$;
revoke all on function public.pvp_reward(uuid) from public, anon, authenticated;
grant execute on function public.pvp_reward(uuid) to service_role;

-- fecha a temporada se o dia do fim já passou (uma vez por data de fim)
create or replace function game.season_close() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s jsonb := game.cfg('economy')->'season'; ends date; sid bigint; n bigint; r record; t text; k text; pr jsonb; g jsonb;
begin
  begin ends := nullif(s->>'end', '')::date; exception when others then return; end;
  if ends is null or (now() at time zone 'utc')::date <= ends then return; end if;
  perform pg_advisory_xact_lock(hashtext('rank_season'));
  insert into public.rank_seasons (ends) values (ends) on conflict (ends) do nothing returning id into sid;
  if sid is null then return; end if;
  n := game.rank_n();
  for r in select o.user_id, o.gpos, o.rating from game.rank_all() o where not o.bot and o.w + o.l > 0 loop
    if r.gpos = 1 then t := 'Colorido'; k := 'c';
    elsif r.gpos <= greatest(1, ceil(n * 0.2)) then t := 'Ouro'; k := 'o';
    elsif r.gpos <= greatest(1, ceil(n * 0.5)) then t := 'Prata'; k := 'p';
    else t := 'Bronze'; k := 'b'; end if;
    pr := coalesce(s->k, '{}'::jsonb);
    g := game.give_open(r.user_id, coalesce((pr->>'gold')::int, 0), nullif(pr->>'pack', ''), coalesce((pr->>'n')::int, 0));
    insert into public.rank_awards (season_id, user_id, tier, pos, rating, gold, pack, n, cards)
    values (sid, r.user_id, t, r.gpos, r.rating, (g->>'gold')::int, g->>'pack', (g->>'n')::int, g->'ids');
  end loop;
  update public.player set rating = 0, rank_w = 0, rank_l = 0 where rating <> 0 or rank_w <> 0 or rank_l <> 0;
  update public.bots set rating = 0, rank_w = 0, rank_l = 0 where rating <> 0 or rank_w <> 0 or rank_l <> 0;
end $$;
revoke all on function game.season_close() from public, anon, authenticated;

-- o jogo chama ao entrar: fecha a temporada se for a hora e devolve os prêmios que o jogador ainda não viu
create or replace function public.season_check() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); aw jsonb;
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  perform game.season_close();
  select coalesce(jsonb_agg(jsonb_build_object('tier', a.tier, 'pos', a.pos, 'rating', a.rating, 'gold', a.gold, 'pack', a.pack, 'n', a.n,
           'cards', a.cards, 'ends', s.ends) order by s.ends), '[]'::jsonb)
    into aw from public.rank_awards a join public.rank_seasons s on s.id = a.season_id where a.user_id = uid and not a.seen;
  update public.rank_awards set seen = true where user_id = uid and not seen;
  return jsonb_build_object('awards', aw, 'state', game.out(game.load(uid)));
end $$;
revoke all on function public.season_check() from public, anon;
grant execute on function public.season_check() to authenticated;
