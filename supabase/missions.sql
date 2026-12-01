-- =========================================================
-- Open TCG — missões diárias, semanais e mensais (aplicar num banco que já tem o economy.sql e o pvp-server.sql)
-- Rode no SQL Editor. Pode rodar de novo sem problema.
-- - Missões diárias/semanais/mensais se renovam sozinhas (UTC; semana começa na segunda) e dão moedas de ouro.
-- - Conquistas valem uma vez. Presente diário: +6 moedas. Batalhas (Solo e online): só EXP.
-- (economy.sql, pvp-server.sql e catalog.sql já estão atualizados; este arquivo aplica só o que mudou.)
-- =========================================================

alter table public.missions add column if not exists period text not null default 'once';

alter table public.player add column if not exists pstats jsonb not null default '{}';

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

insert into public.missions (id, stat, goal, gold, exp, period) values
  ('d_pack', 'packs', 1, 6, 0, 'day'),
  ('d_wonder', 'wonder', 1, 4, 0, 'day'),
  ('d_battle', 'battles', 2, 6, 0, 'day'),
  ('d_win', 'wins', 1, 8, 0, 'day'),
  ('w_pack', 'packs', 7, 25, 0, 'week'),
  ('w_battle', 'battles', 10, 25, 0, 'week'),
  ('w_win', 'wins', 5, 30, 0, 'week'),
  ('m_pack', 'packs', 25, 80, 0, 'month'),
  ('m_wonder', 'wonder', 15, 50, 0, 'month'),
  ('m_win', 'wins', 20, 100, 0, 'month'),
  ('r_pack3', 'packs', 3, 12, 0, 'once'),
  ('r_win1', 'wins', 1, 12, 0, 'once'),
  ('r_win3', 'wins', 3, 24, 0, 'once'),
  ('l_pack10', 'packs', 10, 30, 0, 'once'),
  ('l_col10', 'unique', 10, 12, 0, 'once'),
  ('l_col25', 'unique', 25, 30, 0, 'once')
on conflict (id) do update set stat = excluded.stat, goal = excluded.goal, gold = excluded.gold, exp = excluded.exp, period = excluded.period;
delete from public.missions where id not in ('d_pack', 'd_wonder', 'd_battle', 'd_win', 'w_pack', 'w_battle', 'w_win', 'm_pack', 'm_wonder', 'm_win', 'r_pack3', 'r_win1', 'r_win3', 'l_pack10', 'l_col10', 'l_col25');
