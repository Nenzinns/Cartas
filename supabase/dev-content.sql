-- =========================================================
-- Open TCG — Área do desenvolvedor: pacotes, progressão, missões e economia editáveis pelo jogo
-- Rode no SQL Editor depois do economy.sql, cards.sql, missions.sql e pvp-server.sql. Pode rodar de novo sem problema.
--
-- - Tudo fica na tabela `content` (uma linha por assunto): 'packs', 'opponents', 'missions', 'economy', 'arenas' (cenários), 'map' (fundo do mapa).
-- - Todo jogador logado lê; só contas de desenvolvedor (tabela `devs`) gravam, pela função save_content.
-- - Enquanto um assunto não foi publicado, valem os padrões (os mesmos de js/data.js).
-- - As funções do servidor (abrir pacote, presente, batalhas, missões) passam a usar esses valores.
-- =========================================================

create table if not exists public.content (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  author     uuid references auth.users (id) on delete set null
);
alter table public.content enable row level security;
drop policy if exists "content: logados leem" on public.content;
create policy "content: logados leem" on public.content for select to authenticated using (true);
revoke all on public.content from anon;
revoke insert, update, delete on public.content from authenticated;
grant select on public.content to authenticated;
grant select on public.content to service_role;

-- ---------- leitura (funções internas) ----------
create or replace function game.cfg(k text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select value from public.content where key = k;
$$;
-- número da economia (ou o padrão)
create or replace function game.econ(k text, d int) returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((game.cfg('economy')->>k)::int, d);
$$;
-- um item de uma lista (pacote ou oponente) pelo id
create or replace function game.item(k text, item_id text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select e from jsonb_array_elements(coalesce(game.cfg(k), '[]'::jsonb)) e where e->>'id' = item_id limit 1;
$$;
-- sorteia uma carta de uma raridade, primeiro entre as cartas escolhidas para o pacote (se houver)
create or replace function game.pick_in(rar int, pk text, pool text[]) returns text
language sql volatile security definer set search_path = public, pg_temp as $$
  select case when coalesce(array_length(pool, 1), 0) = 0 then game.pick(rar, pk) else coalesce(
    (select id from public.cards where active and rarity = rar and id = any(pool) order by random() limit 1),
    (select id from public.cards where active and id = any(pool) order by abs(rarity - rar), random() limit 1),
    game.pick(rar, pk)) end;
$$;

-- ---------- publicar (só desenvolvedor) ----------
create or replace function public.save_content(p_key text, p_value jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare t timestamptz := now();
begin
  if not public.is_dev() then raise exception 'sem_permissao'; end if;
  if p_key not in ('packs', 'opponents', 'missions', 'economy', 'arenas', 'map') then raise exception 'conteudo_invalido'; end if;
  if p_value is null or length(p_value::text) > 300000 then raise exception 'conteudo_grande_demais'; end if;
  if p_key in ('economy', 'map') and jsonb_typeof(p_value) <> 'object' then raise exception 'conteudo_invalido'; end if;
  if p_key not in ('economy', 'map') and jsonb_typeof(p_value) <> 'array' then raise exception 'conteudo_invalido'; end if;
  if p_key not in ('economy', 'map') and exists (select 1 from jsonb_array_elements(p_value) e where coalesce(e->>'id', '') !~ '^[a-z0-9_]{1,40}$') then
    raise exception 'conteudo_invalido';
  end if;
  if p_key = 'missions' then
    if exists (select 1 from jsonb_array_elements(p_value) e
               where e->>'tab' not in ('dia', 'semana', 'mes', 'conquista')
                  or e->>'stat' not in ('packs', 'wonder', 'battles', 'wins', 'unique')
                  or coalesce(e->>'goal', '') !~ '^[0-9]{1,6}$' or (e->>'goal')::int < 1) then
      raise exception 'missao_invalida';
    end if;
    -- a tabela de missões (que o resgate confere) acompanha a lista publicada
    insert into public.missions (id, stat, goal, gold, exp, period)
    select e->>'id', e->>'stat', (e->>'goal')::int,
           greatest(0, coalesce((e->'reward'->>'gold')::int, 0)), greatest(0, coalesce((e->'reward'->>'exp')::int, 0)),
           case e->>'tab' when 'dia' then 'day' when 'semana' then 'week' when 'mes' then 'month' else 'once' end
    from jsonb_array_elements(p_value) e
    on conflict (id) do update set stat = excluded.stat, goal = excluded.goal, gold = excluded.gold, exp = excluded.exp, period = excluded.period;
    delete from public.missions where id not in (select e->>'id' from jsonb_array_elements(p_value) e);
  end if;
  insert into public.content (key, value, updated_at, author) values (p_key, p_value, t, auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = t, author = excluded.author;
  return jsonb_build_object('key', p_key, 'updated_at', t);
end $$;
revoke all on function public.save_content(text, jsonb) from public, anon;
grant execute on function public.save_content(text, jsonb) to authenticated;

-- ---------- funções do jogo usando o conteúdo ----------

-- abrir pacote: usa 1 energia (ou o preço do pacote em essências) e sorteia 5 cartas
create or replace function public.open_pack(p_pack text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; ids text[] := '{}'; r float; rar int; cid text; msg text; pk jsonb; price int; pool text[];
begin
  p := game.load(auth.uid());
  pk := game.item('packs', p_pack);
  if game.cfg('packs') is not null and (pk is null or coalesce((pk->>'active')::boolean, true) = false) then
    raise exception 'pacote_indisponivel';
  end if;
  price := greatest(1, coalesce((pk->>'price')::int, game.econ('packGold', 12)));
  if p.stamina > 0 then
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

-- presente diário (essências definidas na Economia)
create or replace function public.claim_gift() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; d date := (now() at time zone 'utc')::date; g int := greatest(0, game.econ('giftGold', 6));
begin
  p := game.load(auth.uid());
  if p.gift_day = d then raise exception 'ja_resgatado'; end if;
  p.gift_day := d; p.gold := p.gold + g;
  perform game.save(p);
  return jsonb_build_object('gold', g, 'state', game.out(p));
end $$;

-- começo da batalha contra a IA: confere o nível mínimo do oponente
create or replace function public.battle_start(p_opp text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; o jsonb;
begin
  p := game.load(auth.uid());
  o := game.item('opponents', p_opp);
  if o is not null and p.level < coalesce((o->>'level')::int, 1) then raise exception 'nivel_baixo'; end if;
  p.battle_opp := p_opp; p.battle_started := now();
  perform game.save(p);
  return jsonb_build_object('ok', true);
end $$;

-- fim da batalha contra a IA: EXP do oponente (ou da Economia) e essências na 1ª vitória, se o oponente der
create or replace function public.battle_finish(p_opp text, p_win boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; xp int; gold int := 0; first boolean := false; o jsonb;
begin
  p := game.load(auth.uid());
  if p.battle_started is null or p.battle_opp is distinct from p_opp or now() - p.battle_started < interval '20 seconds' then
    p.battle_started := null; p.battle_opp := null; perform game.save(p);
    raise exception 'batalha_invalida';
  end if;
  o := game.item('opponents', p_opp);
  p.battle_started := null; p.battle_opp := null;
  p := game.stat(p, 'battles');
  if p_win then
    p := game.stat(p, 'wins');
    if p_opp <> 'rand' and not coalesce((p.progress->>p_opp)::boolean, false) then
      first := true; p.progress := p.progress || jsonb_build_object(p_opp, true);
      gold := greatest(0, coalesce((o->>'firstGold')::int, 0));
      p.gold := p.gold + gold;
    end if;
  end if;
  xp := greatest(0, case when p_win then coalesce((o->>'expWin')::int, game.econ('winExp', 25))
                         else coalesce((o->>'expLose')::int, game.econ('loseExp', 10)) end);
  p := game.add_exp(p, xp);
  perform game.save(p);
  return jsonb_build_object('exp', xp, 'gold', gold, 'first', first, 'state', game.out(p));
end $$;

-- EXP das partidas online (definida na Economia)
create or replace function public.pvp_reward(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.matches; w uuid; l uuid; p public.player; wx int := greatest(0, game.econ('pvpWinExp', 25)); lx int := greatest(0, game.econ('pvpLoseExp', 10));
begin
  select * into m from public.matches where id = p_match for update;
  if not found or m.status <> 'over' or m.rewarded or m.winner is null or m.p2 is null then
    return jsonb_build_object('ok', false);
  end if;
  w := case when m.winner = 'me' then m.p1 else m.p2 end;
  l := case when m.winner = 'me' then m.p2 else m.p1 end;
  p := game.load(w); p := game.add_exp(p, wx);
  p := game.stat(game.stat(p, 'battles'), 'wins'); perform game.save(p);
  p := game.load(l); p := game.add_exp(p, lx);
  p := game.stat(p, 'battles'); perform game.save(p);
  update public.matches set rewarded = true where id = p_match;
  return jsonb_build_object('ok', true, 'winner_exp', wx, 'loser_exp', lx);
end $$;
revoke all on function public.pvp_reward(uuid) from public, anon, authenticated;
grant execute on function public.pvp_reward(uuid) to service_role;

