-- =========================================================
-- Open TCG — tempo por turno nas partidas online
-- Rode no SQL Editor ANTES de publicar de novo a função pvp-move. Pode rodar de novo sem problema.
-- - Cada turno (e a preparação) tem RULES.turnSeconds segundos (60, em js/data.js).
-- - Quando o tempo acaba, qualquer um dos dois aparelhos avisa a função pvp-move, que confere o relógio e
--   registra "tempo esgotado": passa a vez. Quem deixar o tempo acabar 3 vezes seguidas perde.
-- - waiting_for guarda quem precisa agir (para o aviso de "sua vez" na tela inicial).
-- (O pvp.sql já tem isto para um banco novo; este arquivo aplica só o que mudou.)
-- =========================================================
alter table public.matches add column if not exists turn_started timestamptz;
alter table public.matches add column if not exists waiting_for text[] not null default '{me,op}';
update public.matches set turn_started = coalesce(turn_started, updated_at) where status = 'playing';

-- entrar numa partida pelo código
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
