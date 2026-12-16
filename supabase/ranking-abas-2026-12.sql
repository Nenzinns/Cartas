-- Ranking por aba (Geral · Amigos · Guilda). Rodar depois de ranking.sql e social.sql.
-- 'friends': você e os seus amigos aceitos · 'guild': os membros da sua guilda. Nos dois entram todos, mesmo quem ainda
-- não jogou pela Fila (aparece com os pontos de início); a posição é dentro do grupo. 'all' (ou outro valor) = ranking().
create or replace function public.ranking_tab(p_tab text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); g uuid; ids uuid[]; top jsonb; me jsonb; gname text;
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  if p_tab = 'friends' then
    select array_agg(distinct x) into ids from (
      select uid as x union all
      select case when a = uid then b else a end from public.friends where status = 'accepted' and uid in (a, b)) f;
  elsif p_tab = 'guild' then
    g := game.my_guild(uid);
    if g is null then return jsonb_build_object('top', '[]'::jsonb, 'me', null, 'noguild', true); end if;
    select name into gname from public.guilds where id = g;
    select array_agg(user_id) into ids from public.guild_members where guild_id = g;
  else
    return public.ranking();
  end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.pos), '[]'::jsonb) into top from (
    select row_number() over (order by rating desc, rank_w desc, user_id) as pos, coalesce(nullif(pname, ''), 'Jogador') as name,
           rating, rank_w as w, rank_l as l, user_id = uid as me, pavatar_s as avatar
    from public.player where user_id = any(ids)
    order by rating desc, rank_w desc, user_id limit 100) x;
  select jsonb_build_object('rating', p.rating, 'w', p.rank_w, 'l', p.rank_l,
           'pos', (select count(*) + 1 from public.player q where q.user_id = any(ids) and q.rating > p.rating),
           'total', cardinality(ids))
    into me from public.player p where user_id = uid;
  return jsonb_build_object('top', top, 'me', me, 'guild', gname);
end $$;
revoke all on function public.ranking_tab(text) from public, anon;
grant execute on function public.ranking_tab(text) to authenticated;
