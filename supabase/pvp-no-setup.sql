-- =========================================================
-- Open TCG — partidas online sem preparação
-- Rode no SQL Editor depois do pvp-timer.sql e do matchmaking.sql. Pode rodar de novo sem problema.
--
-- A partida começa direto no turno 1. Quem começa sai da semente (par: quem criou a partida, 'me'; ímpar: quem
-- entrou, 'op'), a mesma conta de js/engine.js (create). Assim a lista de partidas já mostra "sua vez" só para quem começa.
-- =========================================================

create or replace function public.pvp_join(p_code text, p_name text, p_deck jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); m public.matches;
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  if jsonb_typeof(p_deck) <> 'array' or jsonb_array_length(p_deck) < 1 or jsonb_array_length(p_deck) > 40 then raise exception 'baralho_invalido'; end if;
  select * into m from public.matches where code = upper(trim(p_code)) for update;
  if not found then raise exception 'codigo_nao_encontrado'; end if;
  if m.p1 = uid then raise exception 'propria_partida'; end if;
  if m.status <> 'waiting' then raise exception 'partida_indisponivel'; end if;
  update public.matches set p2 = uid, p2_name = left(coalesce(p_name, ''), 20), p2_deck = p_deck, status = 'playing', updated_at = now(),
    turn_started = now(), waiting_for = case when m.seed % 2 = 0 then '{me}'::text[] else '{op}'::text[] end   -- quem começa: a mesma conta do motor (js/engine.js, create)
  where id = m.id;
  return jsonb_build_object('id', m.id);
end $$;

create or replace function public.pvp_queue(p_name text, p_deck jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); m public.matches; c text; abc text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  if jsonb_typeof(p_deck) <> 'array' or jsonb_array_length(p_deck) < 1 or jsonb_array_length(p_deck) > 40 then raise exception 'baralho_invalido'; end if;
  -- só uma espera por vez
  update public.matches set status = 'canceled', updated_at = now() where p1 = uid and status = 'waiting';
  -- alguém procurando agora? (o mais antigo primeiro; "skip locked" evita dois entrarem na mesma partida)
  select * into m from public.matches
  where public_queue and status = 'waiting' and p1 <> uid and updated_at > now() - interval '45 seconds'
  order by created_at limit 1 for update skip locked;
  if found then
    update public.matches set p2 = uid, p2_name = left(coalesce(p_name, ''), 20), p2_deck = p_deck, status = 'playing',
      updated_at = now(), turn_started = now(), waiting_for = case when m.seed % 2 = 0 then '{me}'::text[] else '{op}'::text[] end   -- quem começa: a mesma conta do motor (js/engine.js, create)
    where id = m.id;
    return jsonb_build_object('id', m.id, 'matched', true);
  end if;
  -- ninguém: entra na fila
  loop
    c := '';
    for i in 1..6 loop c := c || substr(abc, 1 + floor(random() * length(abc))::int, 1); end loop;
    exit when not exists (select 1 from public.matches where code = c);
  end loop;
  insert into public.matches (code, seed, p1, p1_name, p1_deck, public_queue)
  values (c, floor(random() * 4294967295)::bigint, uid, left(coalesce(p_name, ''), 20), p_deck, true)
  returning * into m;
  return jsonb_build_object('id', m.id, 'matched', false);
end $$;

-- partidas que já começaram sem nenhuma jogada: só quem começa está devendo
update public.matches m set waiting_for = case when m.seed % 2 = 0 then '{me}'::text[] else '{op}'::text[] end
where m.status = 'playing' and not exists (select 1 from public.match_moves x where x.match_id = m.id);
