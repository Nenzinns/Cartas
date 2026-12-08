-- =========================================================
-- Open TCG — mais tipos de missão (Área do desenvolvedor → Missões → "O que conta")
-- Rode no SQL Editor depois do social.sql (e do wonder.sql). Pode rodar de novo sem problema.
-- Se rodar o dev-content.sql de novo, rode este depois (ele refaz o save_content e o battle_finish).
--
-- Novas contagens (no total e no dia/semana/mês, como as outras, em player.stats e player.pstats):
--   friends        amigos adicionados (quando a amizade é aceita, conta para os dois)
--   guild_join     entrar numa guilda (criar, entrar numa aberta ou ter o pedido aceito)
--   friend_battles partidas online com amigos (por convite/código, entre amigos)   friend_wins  vitórias nelas
--   ranked         partidas da Ranqueada (Fila)                                      ranked_wins  vitórias nelas
--   rank_pos       melhor posição na Ranqueada (menor é melhor). A missão pede "chegar ao top N":
--                  completa quando a melhor posição do período for N ou melhor. Temporada = o mês (aba Mensal).
--   prog_battles   batalhas na Progressão                                            prog_wins    vitórias nela
--   pw:<id>        vitórias contra um oponente da Progressão (missão prog_wins com um oponente escolhido)
-- =========================================================

-- menor valor (para a melhor posição): no total e no dia/semana/mês
create or replace function game.stat_min(p public.player, k text, v int) returns public.player
language plpgsql as $$
declare per text; cur jsonb;
begin
  if v is null or v < 1 then return p; end if;
  if coalesce((p.stats->>k)::int, 0) = 0 or v < (p.stats->>k)::int then p.stats := p.stats || jsonb_build_object(k, v); end if;
  foreach per in array array['day', 'week', 'month'] loop
    cur := p.pstats->per;
    if cur is null or cur->>'k' is distinct from game.pkey(per) then cur := jsonb_build_object('k', game.pkey(per)); end if;
    if coalesce((cur->>k)::int, 0) = 0 or v < (cur->>k)::int then cur := cur || jsonb_build_object(k, v); end if;
    p.pstats := p.pstats || jsonb_build_object(per, cur);
  end loop;
  return p;
end $$;

-- soma uma contagem para um jogador (abre, soma e grava)
create or replace function game.stat_user(u uuid, k text, n int default 1) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player;
begin
  if u is null then return; end if;
  p := game.load(u); p := game.stat(p, k, n); perform game.save(p);
end $$;

-- posição atual na Ranqueada (só quem já jogou alguma)
create or replace function game.rank_pos(u uuid) returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select (select count(*) + 1 from public.player q where q.rank_w + q.rank_l > 0 and q.rating > p.rating)::int
  from public.player p where p.user_id = u and p.rank_w + p.rank_l > 0;
$$;

-- ---------- amigos: amizade aceita conta para os dois ----------
create or replace function game.mis_friends() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status = 'accepted' and (tg_op = 'INSERT' or old.status is distinct from 'accepted') then
    perform game.stat_user(new.a, 'friends');
    perform game.stat_user(new.b, 'friends');
  end if;
  return null;
end $$;
drop trigger if exists mis_friends on public.friends;
create trigger mis_friends after insert or update on public.friends for each row execute function game.mis_friends();

-- ---------- guilda: entrar (criar, entrar numa aberta, pedido aceito) ----------
create or replace function game.mis_guild() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform game.stat_user(new.user_id, 'guild_join');
  return null;
end $$;
drop trigger if exists mis_guild on public.guild_members;
create trigger mis_guild after insert on public.guild_members for each row execute function game.mis_guild();

-- ---------- partidas online: Ranqueada e com amigos (quando o servidor dá a recompensa) ----------
create or replace function game.mis_match() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare w uuid; l uuid; p public.player; friendly boolean;
begin
  if not (new.rewarded and not coalesce(old.rewarded, false)) or new.winner is null or new.p2 is null then return null; end if;
  w := case when new.winner = 'me' then new.p1 else new.p2 end;
  l := case when new.winner = 'me' then new.p2 else new.p1 end;
  friendly := not coalesce(new.public_queue, false) and (new.invited is not null or game.are_friends(new.p1, new.p2));
  if coalesce(new.public_queue, false) then
    -- os pontos já foram atualizados pelo pvp_reward: a posição é a de agora
    p := game.load(w); p := game.stat(game.stat(p, 'ranked'), 'ranked_wins'); p := game.stat_min(p, 'rank_pos', game.rank_pos(w)); perform game.save(p);
    p := game.load(l); p := game.stat(p, 'ranked'); p := game.stat_min(p, 'rank_pos', game.rank_pos(l)); perform game.save(p);
  elsif friendly then
    p := game.load(w); p := game.stat(game.stat(p, 'friend_battles'), 'friend_wins'); perform game.save(p);
    p := game.load(l); p := game.stat(p, 'friend_battles'); perform game.save(p);
  end if;
  return null;
end $$;
drop trigger if exists mis_match on public.matches;
create trigger mis_match after update of rewarded on public.matches for each row execute function game.mis_match();

-- ---------- Progressão: batalhas, vitórias e vitórias contra cada oponente ----------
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
  if p_opp <> 'rand' then p := game.stat(p, 'prog_battles'); end if;
  if p_win then
    p := game.stat(p, 'wins');
    if p_opp <> 'rand' then
      p := game.stat(game.stat(p, 'prog_wins'), 'pw:' || p_opp);
      if not coalesce((p.progress->>p_opp)::boolean, false) then
        first := true; p.progress := p.progress || jsonb_build_object(p_opp, true);
        gold := greatest(0, coalesce((o->>'firstGold')::int, 0));
        p.gold := p.gold + gold;
      end if;
    end if;
  end if;
  xp := greatest(0, case when p_win then coalesce((o->>'expWin')::int, game.econ('winExp', 25))
                         else coalesce((o->>'expLose')::int, game.econ('loseExp', 10)) end);
  p := game.add_exp(p, xp);
  perform game.save(p);
  return jsonb_build_object('exp', xp, 'gold', gold, 'first', first, 'state', game.out(p));
end $$;

-- ---------- resgatar: "chegar ao top N" completa com a melhor posição N ou melhor ----------
create or replace function public.claim_mission(p_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; m public.missions; v int; ck text; ok boolean;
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
  ok := case when m.stat = 'rank_pos' then v > 0 and v <= m.goal else v >= m.goal end;
  if not ok then raise exception 'missao_incompleta'; end if;
  select coalesce(jsonb_object_agg(k, val), '{}'::jsonb) into p.claimed from jsonb_each(p.claimed) e(k, val)
    where position('@' in k) = 0 or split_part(k, '@', 2) in (game.pkey('day'), game.pkey('week'), game.pkey('month'));
  p.claimed := p.claimed || jsonb_build_object(ck, true);
  p.gold := p.gold + m.gold;
  p := game.add_exp(p, m.exp);
  perform game.save(p);
  return jsonb_build_object('gold', m.gold, 'exp', m.exp, 'state', game.out(p));
end $$;

-- ---------- publicar missões: aceita os tipos novos ----------
-- missão "vitórias na Progressão" com oponente escolhido (campo opp) conta a estatística 'pw:<id do oponente>'
create or replace function game.mission_key(e jsonb) returns text
language sql immutable as $$
  select case when e->>'stat' = 'prog_wins' and coalesce(e->>'opp', '') <> '' then 'pw:' || (e->>'opp') else e->>'stat' end;
$$;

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
                  or e->>'stat' not in ('packs', 'wonder', 'battles', 'wins', 'unique', 'friends', 'guild_join',
                                        'friend_battles', 'friend_wins', 'ranked', 'ranked_wins', 'rank_pos', 'prog_battles', 'prog_wins')
                  or coalesce(e->>'opp', '') !~ '^[a-z0-9_]{0,40}$'
                  or coalesce(e->>'goal', '') !~ '^[0-9]{1,6}$' or (e->>'goal')::int < 1) then
      raise exception 'missao_invalida';
    end if;
    -- a tabela de missões (que o resgate confere) acompanha a lista publicada
    insert into public.missions (id, stat, goal, gold, exp, period)
    select e->>'id', game.mission_key(e), (e->>'goal')::int,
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
