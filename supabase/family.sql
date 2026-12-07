-- =========================================================
-- Open TCG — Contas: login (nome de usuário) e Família (controle parental)
-- Rode no SQL Editor depois do social.sql. Pode rodar de novo sem problema.
--
-- Login: toda conta tem um login único (3 a 20 letras, números, ponto, hífen ou _). Entra-se com o e-mail OU o login.
-- Conta principal: criada com e-mail, login, senha e a confirmação de que a pessoa tem 18 anos ou mais.
-- Família: a conta principal cria logins (login + senha, sem e-mail) para os filhos, até 20.
--   Esses logins são contas de verdade (coleção, baralhos, partidas), ligadas à conta principal (parent).
--   Quem cria, troca a senha, apaga e emancipa é a função account (supabase/functions/account), com a chave de serviço.
-- Emancipar: só a conta principal faz. O login vinculado ganha e-mail e senha próprios (e a confirmação de 18 anos)
--   e deixa de ser ligado à conta principal.
-- Ninguém lê nem grava estas tabelas direto: tudo passa pelas funções abaixo.
-- =========================================================

create table if not exists public.accounts (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  login      text not null,
  parent     uuid references auth.users (id) on delete set null,   -- conta principal (só nos logins da família)
  adult_at   timestamptz,                                            -- quando confirmou ter 18 anos ou mais
  created_at timestamptz not null default now(),
  check (parent is null or parent <> user_id)
);
create unique index if not exists accounts_login on public.accounts (lower(login));
create index if not exists accounts_parent on public.accounts (parent);
alter table public.accounts enable row level security;
revoke all on public.accounts from anon, authenticated;

-- tentativas erradas de entrar pelo login (depois de 8 erros, espera 10 minutos)
create table if not exists public.login_fails (
  key text primary key,
  n   int not null default 0,
  at  timestamptz not null default now()
);
alter table public.login_fails enable row level security;
revoke all on public.login_fails from anon, authenticated;

-- limite de logins por família
create or replace function game.family_max() returns int language sql immutable as $$ select 20 $$;

-- login válido? 3 a 20 caracteres: letras sem acento, números, ponto, hífen e _ (sem @, para não confundir com e-mail)
create or replace function game.login_ok(p text) returns boolean language sql immutable as $$
  select coalesce(p ~ '^[A-Za-z0-9._-]{3,20}$', false)
$$;

-- conta nova (cadastro do jogo ou login da família): guarda o login que veio junto.
-- parent só pode vir de app_metadata (que só o servidor grava); a confirmação de 18 anos vem do cadastro.
create or replace function game.account_new() returns trigger language plpgsql security definer set search_path = public as $$
declare
  l   text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'login', '')), '');
  par uuid := nullif(coalesce(new.raw_app_meta_data ->> 'parent', ''), '')::uuid;
begin
  if l is null then return new; end if;
  if not game.login_ok(l) then raise exception 'login_invalido'; end if;
  if exists (select 1 from public.accounts where lower(login) = lower(l)) then raise exception 'login_em_uso'; end if;
  insert into public.accounts (user_id, login, parent, adult_at)
  values (new.id, l, par, case when par is null and (new.raw_user_meta_data ->> 'adult') = 'true' then now() end);
  return new;
end $$;
drop trigger if exists account_new on auth.users;
create trigger account_new after insert on auth.users for each row execute function game.account_new();
-- o Supabase grava o app_metadata (com o parent) logo depois de criar a conta: liga o login à conta principal nessa hora
create or replace function game.account_parent() returns trigger language plpgsql security definer set search_path = public as $$
declare par uuid := nullif(coalesce(new.raw_app_meta_data ->> 'parent', ''), '')::uuid;
begin
  if par is not null and par is distinct from nullif(coalesce(old.raw_app_meta_data ->> 'parent', ''), '')::uuid then
    update public.accounts set parent = par where user_id = new.id and parent is null and user_id <> par;
  end if;
  return new;
end $$;
drop trigger if exists account_parent on auth.users;
create trigger account_parent after update of raw_app_meta_data on auth.users for each row execute function game.account_parent();

-- o login está livre? 'ok', 'invalido' ou 'em_uso' (a tela de cadastro confere antes de criar)
create or replace function public.login_free(p_login text) returns text language sql stable security definer set search_path = public as $$
  select case when not game.login_ok(trim(p_login)) then 'invalido'
              when exists (select 1 from public.accounts where lower(login) = lower(trim(p_login))) then 'em_uso'
              else 'ok' end
$$;

-- entrar pelo login: confere a senha e devolve o e-mail da conta, para o jogo entrar com e-mail + senha.
-- Só quem sabe a senha descobre o e-mail. Errou: devolve null (e conta a tentativa).
create or replace function public.login_email(p_login text, p_pass text) returns text language plpgsql security definer
set search_path = public, extensions as $$
declare k text := lower(trim(coalesce(p_login, ''))); f record; u record;
begin
  if not game.login_ok(k) or coalesce(p_pass, '') = '' then return null; end if;
  select * into f from public.login_fails where key = k;
  if found and f.n >= 8 and f.at > now() - interval '10 minutes' then raise exception 'muitas_tentativas'; end if;
  select x.email, x.encrypted_password into u from public.accounts a join auth.users x on x.id = a.user_id where lower(a.login) = k;
  if found and u.encrypted_password is not null and crypt(p_pass, u.encrypted_password) = u.encrypted_password then
    delete from public.login_fails where key = k;
    return u.email;
  end if;
  insert into public.login_fails as l (key, n, at) values (k, 1, now())
  on conflict (key) do update set n = case when l.at < now() - interval '10 minutes' then 1 else l.n + 1 end, at = now();
  return null;
end $$;

-- a minha conta: login, se é login da família (e de quem), se confirmou 18 anos e os logins que criei
create or replace function public.account_me() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); me public.accounts; pl text;
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  select * into me from public.accounts where user_id = uid;
  if me.parent is not null then select login into pl from public.accounts where user_id = me.parent; end if;
  return jsonb_build_object(
    'login', me.login, 'kid', me.parent is not null, 'parent_login', pl, 'adult', me.adult_at is not null, 'max', game.family_max(),
    'kids', coalesce((select jsonb_agg(jsonb_build_object('id', k.user_id, 'login', k.login, 'name', p.pname, 'level', p.level,
                        'seen', p.last_seen, 'created', k.created_at) order by k.created_at)
                      from public.accounts k left join public.player p on p.user_id = k.user_id where k.parent = uid), '[]'::jsonb));
end $$;

-- contas antigas (sem login): escolher o login e confirmar os 18 anos (para poder criar logins da família)
create or replace function public.account_set_login(p_login text, p_adult boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); me public.accounts; l text := trim(coalesce(p_login, ''));
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  select * into me from public.accounts where user_id = uid;
  if not found then
    if not game.login_ok(l) then raise exception 'login_invalido'; end if;
    if exists (select 1 from public.accounts where lower(login) = lower(l)) then raise exception 'login_em_uso'; end if;
    insert into public.accounts (user_id, login, adult_at) values (uid, l, case when p_adult then now() end);
  elsif me.parent is null and p_adult and me.adult_at is null then
    update public.accounts set adult_at = now() where user_id = uid;
  end if;
  return public.account_me();
end $$;

-- ---------- só a função account (chave de serviço) ----------
-- pode criar mais um login da família?
create or replace function public.family_can_add(p_parent uuid, p_login text) returns void language plpgsql security definer set search_path = public as $$
declare me public.accounts;
begin
  select * into me from public.accounts where user_id = p_parent;
  if not found then raise exception 'sem_login'; end if;
  if me.parent is not null then raise exception 'conta_vinculada'; end if;
  if me.adult_at is null then raise exception 'nao_adulto'; end if;
  if (select count(*) from public.accounts where parent = p_parent) >= game.family_max() then raise exception 'limite_familia'; end if;
  if not game.login_ok(trim(p_login)) then raise exception 'login_invalido'; end if;
  if exists (select 1 from public.accounts where lower(login) = lower(trim(p_login))) then raise exception 'login_em_uso'; end if;
end $$;

-- quem pede é o responsável por este login?
create or replace function public.family_owner(p_parent uuid, p_kid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.accounts where user_id = p_kid and parent = p_parent)
$$;

-- emancipar: só o responsável (a conta principal) pode. Desliga da conta principal.
create or replace function public.family_free(p_caller uuid, p_kid uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare k public.accounts;
begin
  select * into k from public.accounts where user_id = p_kid;
  if not found or k.parent is null then raise exception 'nao_vinculada'; end if;
  if p_caller <> k.parent then raise exception 'sem_permissao'; end if;
  update public.accounts set parent = null, adult_at = now() where user_id = p_kid;
  return jsonb_build_object('ok', true, 'login', k.login);
end $$;

-- ---------- quem pode chamar ----------
revoke all on function public.login_free(text) from public;
revoke all on function public.login_email(text, text) from public;
grant execute on function public.login_free(text) to anon, authenticated;
grant execute on function public.login_email(text, text) to anon, authenticated;
revoke all on function public.account_me() from public, anon;
revoke all on function public.account_set_login(text, boolean) from public, anon;
grant execute on function public.account_me() to authenticated;
grant execute on function public.account_set_login(text, boolean) to authenticated;
do $$ declare f text; begin
  foreach f in array array['family_can_add(uuid, text)', 'family_owner(uuid, uuid)', 'family_free(uuid, uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
