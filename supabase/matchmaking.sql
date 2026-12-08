-- =========================================================
-- Open TCG — fila "Contra": achar um adversário qualquer (sem código de convite)
-- Rode no SQL Editor depois do pvp.sql e do pvp-timer.sql. Pode rodar de novo sem problema.
--
-- Como funciona: "Procurar adversário" chama pvp_queue. Se alguém já está procurando, entra na partida dessa
-- pessoa e a partida começa; senão, cria uma partida "na fila" e espera. Enquanto espera, o aparelho avisa a cada
-- 15 segundos que continua ali (pvp_queue_ping); quem parou de avisar há mais de 45 segundos não é escolhido,
-- assim ninguém cai numa partida com alguém que já fechou o jogo.
-- =========================================================

alter table public.matches add column if not exists public_queue boolean not null default false;
create index if not exists matches_queue on public.matches (public_queue, status, updated_at);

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

-- "continuo procurando" (a cada 15 s); devolve a situação da partida
create or replace function public.pvp_queue_ping(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare st text;
begin
  update public.matches set updated_at = now()
  where id = p_id and p1 = auth.uid() and status = 'waiting' and public_queue;
  select status into st from public.matches where id = p_id and auth.uid() in (p1, p2);
  return jsonb_build_object('status', st);
end $$;

revoke all on function public.pvp_queue(text, jsonb), public.pvp_queue_ping(uuid) from public, anon;
grant execute on function public.pvp_queue(text, jsonb), public.pvp_queue_ping(uuid) to authenticated;
