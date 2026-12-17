-- Nomes de perfil únicos (dezembro de 2026). Rode uma vez no SQL Editor do Supabase.
-- · Conta nova (sem nome) ganha o nome tirado do e-mail (o que vem antes do @);
--   login da Família (sem e-mail de verdade) usa o login. Se o nome já existe, ganha um número no fim (Ana, Ana2, Ana3…).
-- · Dois jogadores nunca têm o mesmo nome ao mesmo tempo (sem diferenciar maiúsculas): trocar para um nome em uso é recusado.
-- · As contas que hoje têm nome padrão ou repetido são renomeadas pelo e-mail (no fim do arquivo).

-- nome-base a partir do e-mail (ou do login): só letras, números e _, primeira letra maiúscula, até 14 letras
create or replace function game.name_base(u uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(nullif(initcap(left(regexp_replace(
    case when coalesce(au.email, '') = '' or au.email like '%@familia.opentcg.invalid' then coalesce(a.login, '')
         else split_part(split_part(au.email, '@', 1), '+', 1) end, '[^[:alnum:]_]', '', 'g'), 14)), ''), 'Jogador')
  from auth.users au left join public.accounts a on a.user_id = au.id where au.id = u
$$;
-- o nome está em uso por outro jogador (ou bot)?
create or replace function game.name_taken(p_name text, u uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.player where lower(pname) = lower(p_name) and user_id <> u)
      or exists (select 1 from public.bots where lower(name) = lower(p_name))
$$;
-- o primeiro nome livre a partir de base: base, base2, base3…
create or replace function game.name_free(base text, u uuid) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare i int := 1; c text := left(base, 16);
begin
  while game.name_taken(c, u) loop i := i + 1; c := left(base, 16 - length(i::text)) || i; end loop;
  return c;
end $$;
-- conta ainda sem nome (vazio). "Aventureiro" e "Jogador" valem como qualquer outro nome (um jogador só por vez);
-- a arrumação do fim do arquivo, rodada antes desta mudança, já trocou os "Aventureiro" de antes pelo nome do e-mail
create or replace function game.name_default(n text) returns boolean
language sql immutable as $$ select coalesce(trim(n), '') = '' $$;

-- trava: ninguém troca para um nome que outro já usa (o pedido é ignorado e o nome continua o de antes).
-- Assim social_touch e o fim das partidas (que gravam o nome mandado pelo jogo) não criam repetidos.
create or replace function game.player_name() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.pname is distinct from old.pname and new.pname is not null
     and (game.name_default(new.pname) or game.name_taken(new.pname, new.user_id)) then
    new.pname := old.pname;
  end if;
  return new;
end $$;
drop trigger if exists player_name on public.player;
create trigger player_name before update of pname on public.player for each row execute function game.player_name();

-- o jogo chama ao entrar: devolve o nome do jogador, dando um (pelo e-mail) a quem ainda tem o padrão
create or replace function public.name_mine() returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); n text;
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  if not exists (select 1 from public.player where user_id = uid) then perform game.save(game.load(uid)); end if;
  select pname into n from public.player where user_id = uid;
  if game.name_default(n) then
    n := game.name_free(game.name_base(uid), uid);
    update public.player set pname = n where user_id = uid;
    select pname into n from public.player where user_id = uid;
  end if;
  return n;
end $$;
revoke all on function public.name_mine() from public, anon;
grant execute on function public.name_mine() to authenticated;

-- trocar de nome no Perfil: {ok:true,name} ou {ok:false,why:'em_uso'|'invalido'}
create or replace function public.name_set(p_name text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); n text := left(trim(coalesce(p_name, '')), 16);
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  if game.name_default(n) then return jsonb_build_object('ok', false, 'why', 'invalido'); end if;
  if game.name_taken(n, uid) then return jsonb_build_object('ok', false, 'why', 'em_uso'); end if;
  update public.player set pname = n where user_id = uid;
  return jsonb_build_object('ok', true, 'name', (select pname from public.player where user_id = uid));
end $$;
revoke all on function public.name_set(text) from public, anon;
grant execute on function public.name_set(text) to authenticated;

-- arruma as contas de hoje: quem tem nome padrão ou repetido (fica com o nome quem o usou primeiro) ganha o nome pelo e-mail
do $$
declare r record; seen text[] := '{}';
begin
  set local session_replication_role = replica;   -- sem as travas (nome e controle dos pais) só nesta arrumação
  for r in select p.user_id, p.pname from public.player p left join auth.users au on au.id = p.user_id order by au.created_at nulls last, p.user_id loop
    if game.name_default(r.pname) or lower(r.pname) = any(seen) or exists (select 1 from public.bots b where lower(b.name) = lower(r.pname)) then
      update public.player set pname = null where user_id = r.user_id;
      update public.player set pname = game.name_free(game.name_base(r.user_id), r.user_id) where user_id = r.user_id returning pname into r.pname;
    end if;
    seen := seen || lower(r.pname);
  end loop;
end $$;
create unique index if not exists player_pname on public.player (lower(pname));
