-- Perfil do bot igual ao de um jogador (dezembro de 2026). Rode uma vez no SQL Editor do Supabase. Pode rodar de novo.
-- - O perfil traz os mesmos campos (nível, vitórias, pacotes, cartas e destaques). Adicionar e Trocar, ele recusa (no aparelho).
-- - Desafiar: ele aceita na hora. É amistoso: dá EXP como entre amigos, mas não mexe no Ranking nem conta como Ranqueada.
begin;
create or replace function public.player_profile(p_user uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); p public.player; rel text; robo jsonb;
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  select * into p from public.player where user_id = p_user;
  if not found then
    -- bot da Fila: os mesmos campos do perfil de um jogador, tirados do Ranking e do baralho dele
    select jsonb_build_object('id', o.user_id, 'name', o.name, 'avatar', o.avatar, 'avatar_full', o.avatar, 'rating', o.rating,
             'ranked', o.w + o.l > 0, 'gpos', o.gpos, 'n', game.rank_n(), 'w', o.w, 'l', o.l, 'rel', 'bot',
             'wins', o.w, 'battles', o.w + o.l, 'level', 1 + (o.w + o.l) / 3, 'exp', ((o.w + o.l) % 3) * 33, 'online', true, 'medals', '[]'::jsonb,
             'unique', c.n, 'packs', (c.n + 4) / 5 + o.w, 'highlights', c.top)
      into robo from game.rank_all() o join public.bots b on b.id = o.user_id
        cross join lateral (select count(*)::int as n, 
            coalesce(to_jsonb((array_agg(k.id order by k.rarity desc, k.star desc, k.id))[1:3]), '[]'::jsonb) as top
          from (select k.id, k.rarity, coalesce((k.def->>'star')::int, 1) as star from public.cards k where k.id in (select jsonb_array_elements_text(b.deck))) k) c
      where o.user_id = p_user and o.bot;
    if robo is null then raise exception 'jogador_nao_encontrado'; end if;
    return robo;
  end if;
  rel := case when p_user = uid then 'me'
    when game.are_friends(uid, p_user) then 'friend'
    when exists (select 1 from public.friends where a = uid and b = p_user) then 'outgoing'
    when exists (select 1 from public.friends where a = p_user and b = uid) then 'incoming'
    else 'none' end;
  return game.person(p_user) || jsonb_build_object(
    'avatar_full', coalesce(p.pavatar, p.pavatar_s), 'exp', p.exp,
    'wins', coalesce((p.stats->>'wins')::int, 0), 'battles', coalesce((p.stats->>'battles')::int, 0), 'packs', coalesce((p.stats->>'packs')::int, 0),
    'unique', game.unique_n(p.collection),
    'highlights', coalesce((select jsonb_agg(x.id order by x.r desc, x.n desc, x.id) from (
        select c.id, c.rarity as r, e.value::int as n from jsonb_each_text(p.collection) e join public.cards c on c.id = e.key
        where e.value::int > 0 order by c.rarity desc, e.value::int desc, c.id limit 3) x), '[]'::jsonb),
    'medals', game.medals(p_user),
    'rel', rel, 'close', game.close(uid, p_user),
    'role', (select role from public.guild_members where user_id = p_user and guild_id = game.my_guild(uid)));
end $$;

create or replace function public.friend_challenge(p_other uuid, p_name text, p_deck jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb; b public.bots; m public.matches; d jsonb;
begin
  if auth.uid() is null then raise exception 'precisa_entrar'; end if;
  if p_other = auth.uid() then raise exception 'voce_mesmo'; end if;
  -- bot da Fila: aceita na hora e a partida começa (amistosa: sem pontos do Ranking)
  select * into b from public.bots where id = p_other;
  if found then
    select jsonb_agg(x.v order by x.o) into d from jsonb_array_elements_text(b.deck) with ordinality x(v, o) join public.cards c on c.id = x.v;
    if not exists (select 1 from jsonb_array_elements_text(d) x join public.cards c on c.id = x and c.kind = 'criatura') then raise exception 'bot_sem_baralho'; end if;
    r := public.pvp_create(p_name, p_deck);
    select * into m from public.matches where id = (r->>'id')::uuid for update;
    update public.matches set p2_name = left(b.name, 20), p2_deck = d, bot = b.id, bot_diff = b.diff, status = 'playing', updated_at = now(), turn_started = now(),
      waiting_for = case when m.seed % 2 = 0 then '{me}'::text[] else '{op}'::text[] end where id = m.id;
    return r || jsonb_build_object('matched', true);
  end if;
  if not exists (select 1 from public.player where user_id = p_other) then raise exception 'jogador_nao_encontrado'; end if;
  r := public.pvp_create(p_name, p_deck);
  update public.matches set invited = p_other where id = (r->>'id')::uuid;
  return r;
end $$;

create or replace function public.pvp_reward(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.matches; w uuid; l uuid; p public.player; d int; dl int; rw int; rl int; won boolean;
  wx int := greatest(0, game.econ('pvpWinExp', 25)); lx int := greatest(0, game.econ('pvpLoseExp', 10));
  pw int := game.econ('rankWinPts', 25); pl int := game.econ('rankLosePts', -10);   -- pontos do Ranking, com sinal: positivo dá, negativo tira
begin
  select * into m from public.matches where id = p_match for update;
  if not found or m.status <> 'over' or m.rewarded or m.winner is null or (m.p2 is null and m.bot_diff is null) then
    return jsonb_build_object('ok', false);
  end if;
  if m.bot_diff is not null then
    won := m.winner = 'me';
    p := game.load(m.p1); p := game.add_exp(p, case when won then wx else lx end); p := game.stat(p, 'battles');
    if won then p := game.stat(p, 'wins'); end if;
    perform game.save(p);
    -- desafio pelo perfil do bot: amistoso, vale só a EXP (como entre amigos), sem mexer no Ranking de ninguém
    if not coalesce(m.public_queue, false) then
      update public.matches set rewarded = true where id = p_match;
      return jsonb_build_object('ok', true, 'winner_exp', wx, 'loser_exp', lx);
    end if;
    -- d = o que quem venceu recebe, dl = o que quem perdeu recebe (negativo tira, sem ninguém ficar abaixo de 0)
    select rating into rw from public.player where user_id = m.p1; select rating into rl from public.bots where id = m.bot;
    if not won then select rl, rw into rw, rl; end if;   -- rw / rl = os pontos de quem venceu / de quem perdeu
    d := greatest(pw, -coalesce(rw, 0)); dl := greatest(pl, -coalesce(rl, 0));
    update public.player set rating = greatest(0, rating + case when won then d else dl end),
      rank_w = rank_w + case when won then 1 else 0 end, rank_l = rank_l + case when won then 0 else 1 end,
      pname = left(m.p1_name, 20) where user_id = m.p1;
    update public.bots set rating = greatest(0, rating + case when won then dl else d end),
      rank_w = rank_w + case when won then 0 else 1 end, rank_l = rank_l + case when won then 1 else 0 end where id = m.bot;
    update public.matches set p1_delta = case when won then d else dl end, p2_delta = case when won then dl else d end, rewarded = true where id = p_match;
    update public.matches set p1_prize = game.rank_prize(m.p1, won) where id = p_match;
    return jsonb_build_object('ok', true, 'points', d);
  end if;
  w := case when m.winner = 'me' then m.p1 else m.p2 end;
  l := case when m.winner = 'me' then m.p2 else m.p1 end;
  p := game.load(w); p := game.add_exp(p, wx);
  p := game.stat(game.stat(p, 'battles'), 'wins'); perform game.save(p);
  p := game.load(l); p := game.add_exp(p, lx);
  p := game.stat(p, 'battles'); perform game.save(p);
  if m.public_queue then
    select rating into rw from public.player where user_id = w; select rating into rl from public.player where user_id = l;
    d := greatest(pw, -coalesce(rw, 0)); dl := greatest(pl, -coalesce(rl, 0));
    update public.player set rating = greatest(0, rating + d), rank_w = rank_w + 1,
      pname = left(case when m.winner = 'me' then m.p1_name else m.p2_name end, 20) where user_id = w;
    update public.player set rating = greatest(0, rating + dl), rank_l = rank_l + 1,
      pname = left(case when m.winner = 'me' then m.p2_name else m.p1_name end, 20) where user_id = l;
    update public.matches set p1_delta = case when m.winner = 'me' then d else dl end,
                              p2_delta = case when m.winner = 'op' then d else dl end where id = p_match;
    update public.matches set p1_prize = game.rank_prize(m.p1, m.winner = 'me'), p2_prize = game.rank_prize(m.p2, m.winner = 'op') where id = p_match;
  end if;
  update public.matches set rewarded = true where id = p_match;
  return jsonb_build_object('ok', true, 'winner_exp', wx, 'loser_exp', lx, 'points', d);
end $$;

create or replace function game.mis_match() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare w uuid; l uuid; p public.player; friendly boolean;
begin
  if not (new.rewarded and not coalesce(old.rewarded, false)) or new.winner is null then return null; end if;
  if new.bot_diff is not null then
    if not coalesce(new.public_queue, false) then return null; end if;   -- desafio amistoso contra bot: não conta como Ranqueada
    p := game.load(new.p1); p := game.stat(p, 'ranked');
    if new.winner = 'me' then p := game.stat(p, 'ranked_wins'); end if;
    p := game.stat_min(p, 'rank_pos', game.rank_pos(new.p1)); perform game.save(p);
    return null;
  end if;
  if new.p2 is null then return null; end if;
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

revoke all on function public.pvp_reward(uuid) from public, anon, authenticated;
grant execute on function public.pvp_reward(uuid) to service_role;
revoke all on function public.player_profile(uuid), public.friend_challenge(uuid, text, jsonb) from public, anon;
grant execute on function public.player_profile(uuid), public.friend_challenge(uuid, text, jsonb) to authenticated;
commit;
