-- Trocar e desafiar qualquer jogador (dezembro de 2026): antes, só amigos ou membros da mesma guilda.
-- São as mesmas funções do social.sql, sem a exigência. As outras regras continuam: mesma raridade, só repetidas, até 5 ofertas
-- esperando, e os controles dos pais (trocas e partidas só com amigos).
-- Rode uma vez no SQL Editor do Supabase. Pode rodar de novo.

create or replace function public.friend_challenge(p_other uuid, p_name text, p_deck jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  if auth.uid() is null then raise exception 'precisa_entrar'; end if;
  if p_other = auth.uid() then raise exception 'voce_mesmo'; end if;
  if not exists (select 1 from public.player where user_id = p_other) then raise exception 'jogador_nao_encontrado'; end if;
  r := public.pvp_create(p_name, p_deck);
  update public.matches set invited = p_other where id = (r->>'id')::uuid;
  return r;
end $$;

create or replace function public.trade_cards(p_other uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  if p_other = uid then raise exception 'voce_mesmo'; end if;
  if not exists (select 1 from public.player where user_id = p_other) then raise exception 'jogador_nao_encontrado'; end if;
  return jsonb_build_object('mine', game.dupes(uid), 'theirs', game.dupes(p_other));
end $$;

create or replace function public.trade_offer(p_to uuid, p_give text, p_want text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); rg int; rw int; tid uuid;
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  if p_to = uid then raise exception 'voce_mesmo'; end if;
  if not exists (select 1 from public.player where user_id = p_to) then raise exception 'jogador_nao_encontrado'; end if;
  if p_give = p_want then raise exception 'mesma_carta'; end if;
  select rarity into rg from public.cards where id = p_give;
  select rarity into rw from public.cards where id = p_want;
  if rg is null or rw is null then raise exception 'carta_invalida'; end if;
  if rg <> rw then raise exception 'raridade_diferente'; end if;
  if coalesce((select (collection->>p_give)::int from public.player where user_id = uid), 0) < 2 then raise exception 'sem_repetida'; end if;
  if coalesce((select (collection->>p_want)::int from public.player where user_id = p_to), 0) < 2 then raise exception 'amigo_sem_repetida'; end if;
  if (select count(*) from public.trades where from_id = uid and status = 'pending') >= 5 then raise exception 'muitas_ofertas'; end if;
  insert into public.trades (from_id, to_id, give, want) values (uid, p_to, p_give, p_want) returning trades.id into tid;
  return jsonb_build_object('id', tid);
end $$;

create or replace function public.trade_respond(p_id uuid, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); t public.trades; a public.player; b public.player;
begin
  select * into t from public.trades where id = p_id and to_id = uid and status = 'pending' for update;
  if not found then raise exception 'troca_indisponivel'; end if;
  if not p_accept then
    update public.trades set status = 'declined', done_at = now() where id = p_id;
    return jsonb_build_object('ok', true);
  end if;
  -- trava as duas contas na mesma ordem (evita impasse) e confere de novo as cartas
  if t.from_id < uid then a := game.load(t.from_id); b := game.load(uid); else b := game.load(uid); a := game.load(t.from_id); end if;
  if coalesce((a.collection->>t.give)::int, 0) < 2 then update public.trades set status = 'canceled', done_at = now() where id = p_id; raise exception 'amigo_sem_repetida'; end if;
  if coalesce((b.collection->>t.want)::int, 0) < 2 then raise exception 'sem_repetida'; end if;
  a.collection := game.add_card(game.rm_card(a.collection, t.give), t.want);
  b.collection := game.add_card(game.rm_card(b.collection, t.want), t.give);
  perform game.save(a); perform game.save(b);
  update public.trades set status = 'done', done_at = now() where id = p_id;
  return jsonb_build_object('ok', true, 'got', t.give, 'gave', t.want, 'state', game.out(b));
end $$;
