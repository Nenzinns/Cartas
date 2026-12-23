-- Ranking: essências e pacotes por partida da Fila, temporada com prêmio por faixa e EXP por nível (dezembro de 2026).
-- Rode uma vez no SQL Editor do Supabase (pode rodar de novo: não repete prêmios).
-- Na aba Economia (conteúdo 'economy'):
--   rankWinGold / rankLoseGold ............ essências por vitória / derrota na Fila
--   rankWinPack + rankWinPackN ............ pacote (id) e quantos por vitória; rankLosePack + rankLosePackN na derrota
--   season = { end: 'AAAA-MM-DD', c|o|p|b: { gold, pack, n } } . fim da temporada e prêmio de cada faixa
--                                            (c Colorido · o Ouro · p Prata · b Bronze)
--   levelExp .............................. EXP para subir de nível (padrão 100)
-- Pacote de prêmio fica guardado em player.free_packs ({id: quantos}) e é usado primeiro ao abrir aquele pacote.
-- Temporada: depois do dia do fim, a primeira chamada de season_check (o jogo chama ao entrar) fecha a temporada:
-- quem jogou na Fila nela recebe o prêmio da faixa (essências e pacotes já entram na conta), e os pontos, vitórias e
-- derrotas de todos (jogadores e bots) voltam a 0. O jogador vê um aviso com o prêmio na primeira vez que entra.

alter table public.player add column if not exists free_packs jsonb not null default '{}'::jsonb;

create table if not exists public.rank_seasons (
  id        bigserial primary key,
  ends      date not null unique,          -- o último dia da temporada (de economy.season.end)
  closed_at timestamptz not null default now()
);
create table if not exists public.rank_awards (
  id        bigserial primary key,
  season_id bigint not null references public.rank_seasons (id) on delete cascade,
  user_id   uuid not null references auth.users (id) on delete cascade,
  tier      text not null,                 -- Colorido, Ouro, Prata, Bronze
  pos       int not null,
  rating    int not null,
  gold      int not null default 0,
  pack      text,
  n         int not null default 0,
  seen      boolean not null default false,
  unique (season_id, user_id)
);
alter table public.rank_seasons enable row level security;
alter table public.rank_awards enable row level security;
revoke all on public.rank_seasons, public.rank_awards from public, anon, authenticated;

-- texto da economia (id de pacote, data)
create or replace function game.econ_txt(k text) returns text
language sql stable security definer set search_path = public, pg_temp as $$ select nullif(trim(game.cfg('economy')->>k), '') $$;

-- salvar e devolver o jogador: + free_packs (pacotes de prêmio)
create or replace function game.save(p public.player) returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.player set gold = p.gold, exp = p.exp, level = p.level, stamina = p.stamina, stamina_ts = p.stamina_ts,
    wonder = p.wonder, wonder_ts = p.wonder_ts, wonder_ids = p.wonder_ids, stats = p.stats, claimed = p.claimed, progress = p.progress,
    gift_day = p.gift_day, collection = p.collection, pstats = p.pstats, battle_opp = p.battle_opp, battle_started = p.battle_started,
    free_packs = p.free_packs, updated_at = now()
  where user_id = p.user_id;
$$;
create or replace function game.out(p public.player) returns jsonb
language sql stable as $$
  select jsonb_build_object('gold', p.gold, 'exp', p.exp, 'level', p.level, 'stamina', p.stamina,
    'staminaTs', (extract(epoch from p.stamina_ts) * 1000)::bigint, 'wonder', p.wonder,
    'wonderTs', (extract(epoch from p.wonder_ts) * 1000)::bigint, 'wonderOpen', p.wonder_ids is not null, 'stats', p.stats,
    'claimed', p.claimed, 'progress', p.progress, 'giftDay', coalesce(p.gift_day::text, ''), 'collection', p.collection, 'pstats', p.pstats,
    'freePacks', p.free_packs);
$$;

-- EXP por nível vem da Economia (levelExp, padrão 100)
create or replace function game.add_exp(p public.player, n int) returns public.player
language plpgsql as $$
declare per int := greatest(1, game.econ('levelExp', 100));
begin
  p.exp := p.exp + n;
  while p.exp >= per loop p.exp := p.exp - per; p.level := p.level + 1; end loop;
  return p;
end $$;

-- dá essências e pacotes de prêmio (pacote que não existe mais é ignorado)
create or replace function game.give(p public.player, g int, pk text, n int) returns public.player
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  p.gold := p.gold + greatest(0, coalesce(g, 0));
  if pk is not null and coalesce(n, 0) > 0 and game.item('packs', pk) is not null then
    p.free_packs := coalesce(p.free_packs, '{}'::jsonb) || jsonb_build_object(pk, coalesce((p.free_packs->>pk)::int, 0) + n);
  end if;
  return p;
end $$;
-- prêmio de uma partida da Fila para o jogador u (vitória ou derrota), conforme a Economia
create or replace function game.rank_prize(u uuid, won boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player;
begin
  if u is null then return; end if;
  p := game.load(u);
  if won then p := game.give(p, game.econ('rankWinGold', 0), game.econ_txt('rankWinPack'), game.econ('rankWinPackN', 0));
  else p := game.give(p, game.econ('rankLoseGold', 0), game.econ_txt('rankLosePack'), game.econ('rankLosePackN', 0)); end if;
  perform game.save(p);
end $$;

-- abrir pacote: usa primeiro um pacote de prêmio daquele pacote, depois a energia, depois as essências
create or replace function public.open_pack(p_pack text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; ids text[] := '{}'; r float; rar int; cid text; msg text; pk jsonb; price int; pool text[]; fp int;
begin
  p := game.load(auth.uid());
  pk := game.item('packs', p_pack);
  if game.cfg('packs') is not null and (pk is null or coalesce((pk->>'active')::boolean, true) = false) then
    raise exception 'pacote_indisponivel';
  end if;
  price := greatest(1, coalesce((pk->>'price')::int, game.econ('packGold', 12)));
  fp := coalesce((p.free_packs->>p_pack)::int, 0);
  if fp > 0 then
    p.free_packs := case when fp > 1 then p.free_packs || jsonb_build_object(p_pack, fp - 1) else p.free_packs - p_pack end;
    msg := 'Pacote de prêmio usado';
  elsif p.stamina > 0 then
    if p.stamina = 2 then p.stamina_ts := now(); end if;
    p.stamina := p.stamina - 1; msg := 'Energia de pacote usada';
  elsif p.gold >= price then
    p.gold := p.gold - price; msg := price || ' essências usadas';
  else
    raise exception 'sem_energia';
  end if;
  select coalesce(array_agg(x), '{}') into pool from jsonb_array_elements_text(coalesce(pk->'cards', '[]'::jsonb)) x;
  for i in 0..4 loop
    r := random() * 100;
    rar := case when i < 3 then 1
                when i = 3 then (case when r < 70 then 1 when r < 92 then 2 else 3 end)
                else (case when r < 55 then 2 when r < 86 then 3 else 4 end) end;
    cid := game.pick_in(rar, p_pack, pool);
    ids := ids || cid;
    p.collection := game.add_card(p.collection, cid);
  end loop;
  p := game.stat(p, 'packs');
  perform game.save(p);
  return jsonb_build_object('ids', to_jsonb(ids), 'msg', msg, 'state', game.out(p));
end $$;
create or replace function public.open_packs(p_pack text, p_n int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; pk jsonb; price int; n int := least(10, greatest(1, coalesce(p_n, 1))); ids jsonb := '[]'::jsonb; r jsonb;
  nf int := 0; ne int := 0; ng int := 0;
begin
  p := game.load(auth.uid());
  pk := game.item('packs', p_pack);
  price := greatest(1, coalesce((pk->>'price')::int, game.econ('packGold', 12)));
  if coalesce((p.free_packs->>p_pack)::int, 0) + p.stamina + p.gold / price < n then raise exception 'sem_energia'; end if;
  perform game.save(p);
  for i in 1..n loop
    r := public.open_pack(p_pack);
    ids := ids || (r->'ids');
    if r->>'msg' like 'Pacote de prêmio%' then nf := nf + 1; elsif r->>'msg' like 'Energia%' then ne := ne + 1; else ng := ng + price; end if;
  end loop;
  return jsonb_build_object('ids', ids, 'state', r->'state', 'msg',
    n || ' pacotes abertos' || case when nf > 0 then ' · ' || nf || ' de prêmio' else '' end
      || case when ne > 0 then ' · ' || ne || ' energia' || case when ne > 1 then 's' else '' end else '' end
      || case when ng > 0 then ' · ' || ng || ' essências' else '' end);
end $$;
revoke all on function public.open_packs(text, int) from public, anon;
grant execute on function public.open_packs(text, int) to authenticated;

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
    perform game.rank_prize(m.p1, won);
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
    perform game.rank_prize(w, true); perform game.rank_prize(l, false);
  end if;
  update public.matches set rewarded = true where id = p_match;
  return jsonb_build_object('ok', true, 'winner_exp', wx, 'loser_exp', lx, 'points', d);
end $$;
revoke all on function public.pvp_reward(uuid) from public, anon, authenticated;
grant execute on function public.pvp_reward(uuid) to service_role;

-- fecha a temporada se o dia do fim já passou (uma vez por data de fim)
create or replace function game.season_close() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s jsonb := game.cfg('economy')->'season'; fim date; sid bigint; n bigint; r record; t text; k text; pr jsonb; p public.player;
begin
  begin fim := nullif(s->>'end', '')::date; exception when others then return; end;
  if fim is null or (now() at time zone 'utc')::date <= fim then return; end if;
  perform pg_advisory_xact_lock(hashtext('rank_season'));
  insert into public.rank_seasons (ends) values (fim) on conflict (ends) do nothing returning id into sid;
  if sid is null then return; end if;
  n := game.rank_n();
  for r in select o.user_id, o.gpos, o.rating from game.rank_all() o where not o.bot and o.w + o.l > 0 loop
    if r.gpos = 1 then t := 'Colorido'; k := 'c';
    elsif r.gpos <= greatest(1, ceil(n * 0.2)) then t := 'Ouro'; k := 'o';
    elsif r.gpos <= greatest(1, ceil(n * 0.5)) then t := 'Prata'; k := 'p';
    else t := 'Bronze'; k := 'b'; end if;
    pr := coalesce(s->k, '{}'::jsonb);
    p := game.load(r.user_id);
    p := game.give(p, coalesce((pr->>'gold')::int, 0), nullif(pr->>'pack', ''), coalesce((pr->>'n')::int, 0));
    perform game.save(p);
    insert into public.rank_awards (season_id, user_id, tier, pos, rating, gold, pack, n)
    values (sid, r.user_id, t, r.gpos, r.rating, greatest(0, coalesce((pr->>'gold')::int, 0)),
            case when game.item('packs', nullif(pr->>'pack', '')) is not null then pr->>'pack' end, greatest(0, coalesce((pr->>'n')::int, 0)));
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
           'ends', s.ends) order by s.ends), '[]'::jsonb)
    into aw from public.rank_awards a join public.rank_seasons s on s.id = a.season_id where a.user_id = uid and not a.seen;
  update public.rank_awards set seen = true where user_id = uid and not seen;
  return jsonb_build_object('awards', aw, 'state', game.out(game.load(uid)));
end $$;
revoke all on function public.season_check() from public, anon;
grant execute on function public.season_check() to authenticated;
