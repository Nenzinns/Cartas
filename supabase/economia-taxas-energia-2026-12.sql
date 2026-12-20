-- Economia: chances dos pacotes e da Escolha do dia, energia máxima e recarga editáveis (dezembro de 2026).
-- Rode depois do ranking-premios-abrir-2026-12.sql. Pode rodar de novo sem problema.
-- Os números que eram fixos nas funções passam a vir da aba Economia da Área do desenvolvedor (content 'economy'):
--   rateLow / rate4 / rate5 = chances das cartas 1–3, da carta 4 e da carta 5 do pacote: [Bronze, Prata, Ouro, Colorido]
--   rateWonder = chances de cada uma das 5 cartas da Escolha do dia
--   packEnergy = energia de pacote máxima · wonderMax = Escolhas do dia guardadas · energyHours = horas para recarregar 1 de cada
-- Sem esses valores na Economia, vale o de antes: [100,0,0,0] · [70,22,8,0] · [0,55,31,14] · [45,30,17,8] · 2 · 5 · 12 h.
-- Funções refeitas a partir das versões no ar: game.load (wonder.sql), public.open_pack (ranking-premios-2026-12.sql),
-- game.roll_pack (ranking-premios-abrir-2026-12.sql) e public.wonder_start (wonder.sql).

-- número da Economia dentro de um limite (ou o padrão)
create or replace function game.econ_in(k text, d int, lo int, hi int) returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select least(hi, greatest(lo, coalesce(game.econ(k, d), d)));
$$;

-- sorteia uma raridade (1 a 4) pelas chances da Economia em k: uma lista de 4 números; lista inválida ou zerada = o padrão d
create or replace function game.roll_rar(k text, d int[]) returns int
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare w jsonb := game.cfg('economy')->k; a int[] := d; t int; r float; last int := 1;
begin
  if jsonb_typeof(w) = 'array' and jsonb_array_length(w) = 4
     and not exists (select 1 from jsonb_array_elements(w) x where jsonb_typeof(x) <> 'number') then
    select array_agg(least(100, greatest(0, round((x)::numeric)::int)) order by n) into a
      from jsonb_array_elements_text(w) with ordinality as e(x, n);
  end if;
  t := a[1] + a[2] + a[3] + a[4];
  if t <= 0 then a := d; t := d[1] + d[2] + d[3] + d[4]; end if;
  r := random() * t;
  for i in 1..4 loop
    if a[i] > 0 then
      if r < a[i] then return i; end if;
      r := r - a[i]; last := i;
    end if;
  end loop;
  return last;
end $$;
revoke all on function game.econ_in(text, int, int, int), game.roll_rar(text, int[]) from public, anon, authenticated;

create or replace function game.load(uid uuid) returns public.player
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; prev jsonb;
  cd interval := make_interval(hours => game.econ_in('energyHours', 12, 1, 168));
  smax int := game.econ_in('packEnergy', 2, 1, 10); wmax int := game.econ_in('wonderMax', 5, 1, 20);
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
      least(smax, greatest(0, coalesce((prev->>'stamina')::int, smax))),
      least(wmax, greatest(0, coalesce((prev->>'wonder')::int, wmax))),
      coalesce(prev->'stats', '{"packs":0,"wins":0,"battles":0,"wonder":0}'::jsonb),
      coalesce(prev->'claimed', '{}'::jsonb),
      coalesce(prev->'progress', '{}'::jsonb),
      -- só cartas que existem no catálogo
      coalesce((select jsonb_object_agg(k, least(99, greatest(0, v::int))) from jsonb_each_text(prev->'collection') as e(k, v)
                where exists (select 1 from public.cards c where c.id = k)),
               (select value from public.config where key = 'starter_collection'), '{}'::jsonb))
    returning * into p;
  end if;
  -- recarrega 1 energia de pacote a cada energyHours (até packEnergy)
  while p.stamina < smax and now() - p.stamina_ts >= cd loop
    p.stamina := p.stamina + 1; p.stamina_ts := p.stamina_ts + cd;
  end loop;
  -- e 1 Escolha do dia no mesmo ritmo (até wonderMax)
  while p.wonder < wmax and now() - p.wonder_ts >= cd loop
    p.wonder := p.wonder + 1; p.wonder_ts := p.wonder_ts + cd;
  end loop;
  return p;
end $$;

-- abrir pacote: usa primeiro um pacote de prêmio daquele pacote, depois a energia, depois as moedas
create or replace function public.open_pack(p_pack text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; ids text[] := '{}'; rar int; cid text; msg text; pk jsonb; price int; pool text[]; fp int;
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
    if p.stamina >= game.econ_in('packEnergy', 2, 1, 10) then p.stamina_ts := now(); end if;
    p.stamina := p.stamina - 1; msg := 'Energia de pacote usada';
  elsif p.gold >= price then
    p.gold := p.gold - price; msg := price || ' moedas de ouro usadas';
  else
    raise exception 'sem_energia';
  end if;
  select coalesce(array_agg(x), '{}') into pool from jsonb_array_elements_text(coalesce(pk->'cards', '[]'::jsonb)) x;
  for i in 0..4 loop
    rar := case when i < 3 then game.roll_rar('rateLow', '{100,0,0,0}')
                when i = 3 then game.roll_rar('rate4', '{70,22,8,0}')
                else game.roll_rar('rate5', '{0,55,31,14}') end;
    cid := game.pick_in(rar, p_pack, pool);
    ids := ids || cid;
    p.collection := game.add_card(p.collection, cid);
  end loop;
  p := game.stat(p, 'packs');
  perform game.save(p);
  return jsonb_build_object('ids', to_jsonb(ids), 'msg', msg, 'state', game.out(p));
end $$;

-- sorteia as 5 cartas de um pacote (as mesmas chances de open_pack)
create or replace function game.roll_pack(pk_id text) returns text[]
language plpgsql security definer set search_path = public, pg_temp as $$
declare pk jsonb := game.item('packs', pk_id); pool text[]; ids text[] := '{}'; rar int;
begin
  select coalesce(array_agg(x), '{}') into pool from jsonb_array_elements_text(coalesce(pk->'cards', '[]'::jsonb)) x;
  for i in 0..4 loop
    rar := case when i < 3 then game.roll_rar('rateLow', '{100,0,0,0}')
                when i = 3 then game.roll_rar('rate4', '{70,22,8,0}')
                else game.roll_rar('rate5', '{0,55,31,14}') end;
    ids := ids || game.pick_in(rar, pk_id, pool);
  end loop;
  return ids;
end $$;
revoke all on function game.roll_pack(text) from public, anon, authenticated;

-- Escolha do dia: gasta 1 energia e sorteia 5 cartas (o jogador escolhe 1 depois, em wonder_pick)
create or replace function public.wonder_start() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; ids text[] := '{}'; rar int;
begin
  p := game.load(auth.uid());
  -- saiu ou caiu a conexão antes de escolher: continua a mesma, sem gastar outra energia
  if p.wonder_ids is not null then
    perform game.save(p);
    return jsonb_build_object('ids', p.wonder_ids, 'resumed', true, 'state', game.out(p));
  end if;
  if p.wonder <= 0 then raise exception 'sem_escolha_energia'; end if;
  if p.wonder >= game.econ_in('wonderMax', 5, 1, 20) then p.wonder_ts := now(); end if;
  p.wonder := p.wonder - 1;
  for i in 1..5 loop
    rar := game.roll_rar('rateWonder', '{45,30,17,8}');
    ids := ids || game.pick(rar, 'todos');
  end loop;
  p.wonder_ids := to_jsonb(ids);
  perform game.save(p);
  return jsonb_build_object('ids', to_jsonb(ids), 'state', game.out(p));
end $$;
revoke all on function public.wonder_start() from public, anon;
grant execute on function public.wonder_start() to authenticated;
