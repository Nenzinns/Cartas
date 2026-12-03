-- =========================================================
-- Open TCG — Escolha Misteriosa com energia de verdade (sem a recarga infinita do protótipo)
-- Rode no SQL Editor por último (depois do open-packs.sql). Pode rodar de novo sem problema.
-- Se rodar o economy.sql ou o missions.sql de novo, rode este depois (ele completa as funções game.* deles).
-- - Até 5 escolhas guardadas; recupera 1 a cada 12 horas, como a energia de pacote.
-- - Sem escolhas, wonder_start recusa. Uma escolha que ficou aberta continua sem gastar outra.
-- =========================================================
alter table public.player add column if not exists wonder_ts timestamptz not null default now();

create or replace function game.load(uid uuid) returns public.player
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; prev jsonb; cd interval := interval '12 hours';
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  select * into p from public.player where user_id = uid for update;
  if not found then
    -- primeira vez: aproveita o progresso que já estava no save da nuvem, senão começa do zero
    select data into prev from public.saves where user_id = uid;
    insert into public.player (user_id, gold, exp, level, stamina, wonder, stats, claimed, progress, collection)
    values (uid,
      greatest(0, coalesce((prev->>'gold')::int, (prev->>'hourglass')::int, 24)),
      greatest(0, coalesce((prev->>'exp')::int, 0)),
      greatest(1, coalesce((prev->>'level')::int, 1)),
      least(2, greatest(0, coalesce((prev->>'stamina')::int, 2))),
      least(5, greatest(0, coalesce((prev->>'wonder')::int, 5))),
      coalesce(prev->'stats', '{"packs":0,"wins":0,"battles":0,"wonder":0}'::jsonb),
      coalesce(prev->'claimed', '{}'::jsonb),
      coalesce(prev->'progress', '{}'::jsonb),
      -- só cartas que existem no catálogo
      coalesce((select jsonb_object_agg(k, least(99, greatest(0, v::int))) from jsonb_each_text(prev->'collection') as e(k, v)
                where exists (select 1 from public.cards c where c.id = k)),
               (select value from public.config where key = 'starter_collection'), '{}'::jsonb))
    returning * into p;
  end if;
  -- recarrega 1 energia a cada 12 horas (máximo 2)
  while p.stamina < 2 and now() - p.stamina_ts >= cd loop
    p.stamina := p.stamina + 1; p.stamina_ts := p.stamina_ts + cd;
  end loop;
  -- e 1 Escolha Misteriosa a cada 12 horas (máximo 5)
  while p.wonder < 5 and now() - p.wonder_ts >= cd loop
    p.wonder := p.wonder + 1; p.wonder_ts := p.wonder_ts + cd;
  end loop;
  return p;
end $$;

create or replace function game.save(p public.player) returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.player set gold = p.gold, exp = p.exp, level = p.level, stamina = p.stamina, stamina_ts = p.stamina_ts,
    wonder = p.wonder, wonder_ts = p.wonder_ts, wonder_ids = p.wonder_ids, stats = p.stats, claimed = p.claimed, progress = p.progress,
    gift_day = p.gift_day, collection = p.collection, pstats = p.pstats, battle_opp = p.battle_opp, battle_started = p.battle_started,
    updated_at = now()
  where user_id = p.user_id;
$$;

create or replace function game.out(p public.player) returns jsonb
language sql stable as $$
  select jsonb_build_object('gold', p.gold, 'exp', p.exp, 'level', p.level, 'stamina', p.stamina,
    'staminaTs', (extract(epoch from p.stamina_ts) * 1000)::bigint, 'wonder', p.wonder,
    'wonderTs', (extract(epoch from p.wonder_ts) * 1000)::bigint, 'wonderOpen', p.wonder_ids is not null, 'stats', p.stats,
    'claimed', p.claimed, 'progress', p.progress, 'giftDay', coalesce(p.gift_day::text, ''), 'collection', p.collection, 'pstats', p.pstats);
$$;

-- Escolha Misteriosa: gasta 1 energia e sorteia 5 cartas (o jogador escolhe 1 depois, em wonder_pick)
create or replace function public.wonder_start() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; ids text[] := '{}'; r float; rar int;
begin
  p := game.load(auth.uid());
  -- saiu ou caiu a conexão antes de escolher: continua a mesma, sem gastar outra energia
  if p.wonder_ids is not null then
    perform game.save(p);
    return jsonb_build_object('ids', p.wonder_ids, 'resumed', true, 'state', game.out(p));
  end if;
  if p.wonder <= 0 then raise exception 'sem_escolha_energia'; end if;
  if p.wonder >= 5 then p.wonder_ts := now(); end if;
  p.wonder := p.wonder - 1;
  for i in 1..5 loop
    r := random() * 100;
    rar := case when r < 45 then 1 when r < 75 then 2 when r < 92 then 3 else 4 end;
    ids := ids || game.pick(rar, 'todos');
  end loop;
  p.wonder_ids := to_jsonb(ids);
  perform game.save(p);
  return jsonb_build_object('ids', to_jsonb(ids), 'state', game.out(p));
end $$;
revoke all on function public.wonder_start() from public, anon;
grant execute on function public.wonder_start() to authenticated;
