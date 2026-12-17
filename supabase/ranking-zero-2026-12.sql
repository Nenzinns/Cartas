-- Ranking começa em 0 (dezembro de 2026). Rode uma vez no SQL Editor do Supabase.
-- · Conta nova e bot novo começam com 0 pontos (antes 1000). Quem perde com poucos pontos fica em 0, nunca negativo
--   (pvp_reward já usa greatest(0, …)).
-- · Os pontos de hoje descem 1000 para todos, jogadores e bots, mantendo a diferença entre eles; quem estava abaixo de 1000 fica com 0.
alter table public.player alter column rating set default 0;
alter table public.bots   alter column rating set default 0;
update public.player set rating = greatest(0, rating - 1000);
update public.bots   set rating = greatest(0, rating - 1000);
alter table public.player add constraint player_rating_min check (rating >= 0) not valid;
alter table public.bots   add constraint bots_rating_min   check (rating >= 0) not valid;

-- "Zerar pontos" do bot (Área do desenvolvedor): volta para 0, sem partidas
create or replace function public.bot_reset(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_dev() then raise exception 'sem_permissao'; end if;
  update public.bots set rating = 0, rank_w = 0, rank_l = 0 where id = p_id;
end $$;

-- ---------- Fila: ninguém apareceu, entra um bot ----------
create or replace function public.pvp_queue_bot(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); m public.matches; b public.bots; r int;
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  select * into m from public.matches where id = p_id and p1 = uid and status = 'waiting' and public_queue for update;
  if not found then return jsonb_build_object('matched', false); end if;
  if now() - m.created_at < interval '15 seconds' then return jsonb_build_object('matched', false, 'early', true); end if;
  select rating into r from public.player where user_id = uid;
  -- o mais perto da pontuação do jogador (com um pouco de sorte, para não ser sempre o mesmo)
  select * into b from public.bots where active and jsonb_array_length(deck) > 0
  order by abs(rating - coalesce(r, 0)) + random() * 150 limit 1;
  if not found then return jsonb_build_object('matched', false, 'nobots', true); end if;
  update public.matches set p2_name = left(b.name, 20), p2_deck = b.deck, bot = b.id, bot_diff = b.diff, status = 'playing',
    updated_at = now(), turn_started = now(), waiting_for = case when m.seed % 2 = 0 then '{me}'::text[] else '{op}'::text[] end
  where id = m.id;
  return jsonb_build_object('id', m.id, 'matched', true, 'bot_turn', m.seed % 2 <> 0);
end $$;
revoke all on function public.pvp_queue_bot(uuid) from public, anon;
grant execute on function public.pvp_queue_bot(uuid) to authenticated;
