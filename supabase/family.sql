-- =========================================================
-- Open TCG — Contas: login (nome de usuário) e Família (controle parental)
-- Rode no SQL Editor depois do social.sql. Pode rodar de novo sem problema.
--
-- Login: toda conta tem um login único (3 a 20 letras, números, ponto, hífen ou _). Entra-se com o e-mail OU o login.
-- Conta principal: criada com e-mail, login, senha e a confirmação de que a pessoa tem 18 anos ou mais.
-- Família: a conta principal cria logins (login + senha, sem e-mail) para os filhos, até 20.
--   Esses logins são contas de verdade (coleção, baralhos, partidas), ligadas à conta principal (parent).
--   Quem cria, troca a senha, apaga e emancipa é a função account (supabase/functions/account), com a chave de serviço.
-- Controle parental: o que cada login da família pode fazer (PvP, amigos, guilda, trocas, nome e foto, tempo por dia
--   e horário), mudado pela conta principal e conferido pelo servidor (seção no fim do arquivo).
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
    'controls', case when me.parent is not null then to_jsonb(game.kid_rules(uid)) - 'user_id' - 'updated_at' end,
    'today', case when me.parent is not null then game.kid_today(uid) end, 'block', game.kid_block(uid),
    'kids', coalesce((select jsonb_agg(jsonb_build_object('id', k.user_id, 'login', k.login, 'name', p.pname, 'level', p.level,
                        'seen', p.last_seen, 'created', k.created_at, 'today', game.kid_today(k.user_id),
                        'controls', to_jsonb(game.kid_rules(k.user_id)) - 'user_id' - 'updated_at') order by k.created_at)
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

-- =========================================================
-- Controle parental: o que cada login da família pode fazer. Quem muda é só a conta principal (family_controls_set).
-- As regras valem no servidor (gatilhos nas tabelas), não só na tela: um login bloqueado não consegue nem chamando
-- as funções direto. Contas sem conta principal (adultos, emancipados) não têm restrição nenhuma.
--   pvp:     'all' (liberado) · 'friends' (só desafios entre amigos) · 'off' (sem partidas online)
--   friends: adicionar e aceitar amigos · guild: entrar em guilda e escrever no mural · trade: trocas e Comunidade
--   rename:  mudar o nome e a foto do perfil
--   minutes: tempo de jogo por dia (0 = sem limite) · hour_from/hour_to: horário permitido (horas cheias, de Brasília;
--            nulo = qualquer horário). Fora do tempo, o servidor recusa ganhar essências, cartas, EXP e partidas online.
-- =========================================================
create table if not exists public.kid_controls (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  pvp        text not null default 'friends' check (pvp in ('all', 'friends', 'off')),
  friends    boolean not null default true,
  guild      boolean not null default true,
  trade      boolean not null default true,
  rename     boolean not null default true,
  minutes    int not null default 0 check (minutes between 0 and 1440),
  hour_from  int check (hour_from between 0 and 23),
  hour_to    int check (hour_to between 0 and 24),
  updated_at timestamptz not null default now()
);
alter table public.kid_controls enable row level security;
revoke all on public.kid_controls from anon, authenticated;
-- tempo jogado por dia (contado pelo aviso de "estou jogando" que o jogo manda a cada minuto)
create table if not exists public.kid_play (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null,
  secs    int not null default 0,
  primary key (user_id, day)
);
alter table public.kid_play enable row level security;
revoke all on public.kid_play from anon, authenticated;

create or replace function game.kid_now() returns timestamp language sql stable as $$ select now() at time zone 'America/Sao_Paulo' $$;
-- regras de um login da família (nulo = não é login da família)
create or replace function game.kid_rules(u uuid) returns public.kid_controls language plpgsql stable security definer set search_path = public as $$
declare c public.kid_controls;
begin
  if u is null or not exists (select 1 from public.accounts where user_id = u and parent is not null) then return null; end if;
  select * into c from public.kid_controls where user_id = u;
  if not found then c := row(u, 'friends', true, true, true, true, 0, null, null, now())::public.kid_controls; end if;
  return c;
end $$;
-- minutos jogados hoje
create or replace function game.kid_today(u uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce((select secs / 60 from public.kid_play where user_id = u and day = game.kid_now()::date), 0)
$$;
-- está bloqueado agora? 'tempo' (acabou o tempo do dia), 'horario' (fora do horário) ou nulo
create or replace function game.kid_block(u uuid) returns text language plpgsql stable security definer set search_path = public as $$
declare c public.kid_controls := game.kid_rules(u); h int := extract(hour from game.kid_now());
begin
  if c is null then return null; end if;
  if c.hour_from is not null and c.hour_to is not null and c.hour_from <> c.hour_to then
    if (c.hour_from < c.hour_to and not (h >= c.hour_from and h < c.hour_to))
       or (c.hour_from > c.hour_to and not (h >= c.hour_from or h < c.hour_to)) then return 'horario'; end if;
  end if;
  if c.minutes > 0 and game.kid_today(u) >= c.minutes then return 'tempo'; end if;
  return null;
end $$;
-- pode? levanta 'controle_pais_<o quê>' (ou 'tempo_esgotado') se o controle dos pais não deixa
create or replace function game.kid_check(u uuid, what text) returns void language plpgsql stable security definer set search_path = public as $$
declare c public.kid_controls := game.kid_rules(u);
begin
  if c is null then return; end if;
  if what in ('pvp', 'pvp_queue', 'play') and game.kid_block(u) is not null then raise exception 'tempo_esgotado'; end if;
  if (what = 'friends' and not c.friends) or (what = 'guild' and not c.guild) or (what = 'trade' and not c.trade)
     or (what = 'pvp' and c.pvp = 'off') or (what = 'pvp_queue' and c.pvp <> 'all') then
    raise exception 'controle_pais_%', what;
  end if;
end $$;

-- a conta principal muda os controles de um dos seus logins
create or replace function public.family_controls_set(p_kid uuid, p_c jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); hf int := nullif(p_c ->> 'hour_from', '')::int; ht int := nullif(p_c ->> 'hour_to', '')::int;
begin
  if uid is null then raise exception 'precisa_entrar'; end if;
  if not public.family_owner(uid, p_kid) then raise exception 'sem_permissao'; end if;
  if hf is null or ht is null then hf := null; ht := null; end if;
  insert into public.kid_controls (user_id, pvp, friends, guild, trade, rename, minutes, hour_from, hour_to, updated_at)
  values (p_kid, coalesce(p_c ->> 'pvp', 'friends'), coalesce((p_c ->> 'friends')::boolean, true), coalesce((p_c ->> 'guild')::boolean, true),
          coalesce((p_c ->> 'trade')::boolean, true), coalesce((p_c ->> 'rename')::boolean, true),
          least(1440, greatest(0, coalesce((p_c ->> 'minutes')::int, 0))), hf, ht, now())
  on conflict (user_id) do update set pvp = excluded.pvp, friends = excluded.friends, guild = excluded.guild, trade = excluded.trade,
    rename = excluded.rename, minutes = excluded.minutes, hour_from = excluded.hour_from, hour_to = excluded.hour_to, updated_at = now();
  return public.account_me();
end $$;

-- ---------- as regras nas tabelas ----------
-- amigos: pedir, receber e aceitar (os dois lados)
create or replace function game.kid_friends() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    perform game.kid_check(new.a, 'friends'); perform game.kid_check(new.b, 'friends');
  end if;
  return new;
end $$;
drop trigger if exists kid_friends on public.friends;
create trigger kid_friends before insert or update on public.friends for each row execute function game.kid_friends();
-- guilda: entrar, pedir para entrar e escrever no mural
create or replace function game.kid_guild() returns trigger language plpgsql security definer set search_path = public as $$
begin perform game.kid_check(new.user_id, 'guild'); return new; end $$;
drop trigger if exists kid_guild on public.guild_members;
create trigger kid_guild before insert on public.guild_members for each row execute function game.kid_guild();
drop trigger if exists kid_guild on public.guild_requests;
create trigger kid_guild before insert on public.guild_requests for each row execute function game.kid_guild();
drop trigger if exists kid_guild on public.guild_posts;
create trigger kid_guild before insert on public.guild_posts for each row execute function game.kid_guild();
-- trocas entre amigos e Comunidade (anunciar e comprar)
create or replace function game.kid_trade() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'trades' then
    if tg_op = 'INSERT' then perform game.kid_check(new.from_id, 'trade'); perform game.kid_check(new.to_id, 'trade');
    elsif new.status = 'done' and old.status <> 'done' then perform game.kid_check(new.to_id, 'trade'); end if;
  else
    if tg_op = 'INSERT' then perform game.kid_check(new.seller, 'trade');
    elsif new.buyer is not null and new.buyer is distinct from old.buyer then perform game.kid_check(new.buyer, 'trade'); end if;
  end if;
  return new;
end $$;
drop trigger if exists kid_trade on public.trades;
create trigger kid_trade before insert or update on public.trades for each row execute function game.kid_trade();
drop trigger if exists kid_trade on public.market;
create trigger kid_trade before insert or update on public.market for each row execute function game.kid_trade();
-- partidas online: criar (código, fila, desafio) e entrar. 'friends' só joga com amigos; a fila é só para 'all'
create or replace function game.kid_match() returns trigger language plpgsql security definer set search_path = public as $$
declare c public.kid_controls;
begin
  if tg_op = 'INSERT' then
    perform game.kid_check(new.p1, case when coalesce(new.public_queue, false) then 'pvp_queue' else 'pvp' end);
  elsif new.p2 is not null and old.p2 is null then
    perform game.kid_check(new.p2, case when coalesce(new.public_queue, false) then 'pvp_queue' else 'pvp' end);
    foreach c in array array[game.kid_rules(new.p1), game.kid_rules(new.p2)] loop
      if c.user_id is not null and c.pvp = 'friends' and not game.are_friends(new.p1, new.p2) then raise exception 'controle_pais_amigos'; end if;
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists kid_match on public.matches;
create trigger kid_match before insert or update on public.matches for each row execute function game.kid_match();
-- perfil e tempo: nome e foto ficam como estavam (sem erro, para não atrapalhar o aviso de "estou jogando");
-- conta o tempo jogado; fora do tempo, não ganha essências, cartas, EXP nem começa batalha
create or replace function game.kid_player() returns trigger language plpgsql security definer set search_path = public as $$
declare c public.kid_controls := game.kid_rules(new.user_id); d numeric;
begin
  if c is null then return new; end if;
  if not c.rename then
    if old.pname is not null then new.pname := old.pname; end if;
    if old.pavatar is not null or old.pavatar_s is not null then new.pavatar := old.pavatar; new.pavatar_s := old.pavatar_s; end if;
  end if;
  if new.last_seen is distinct from old.last_seen and old.last_seen is not null and new.last_seen > old.last_seen then
    d := least(extract(epoch from new.last_seen - old.last_seen), 120);   -- mais de 2 min sem aviso = não estava jogando
    if d >= 20 then
      insert into public.kid_play as k (user_id, day, secs) values (new.user_id, game.kid_now()::date, d::int)
      on conflict (user_id, day) do update set secs = k.secs + excluded.secs;
    end if;
  end if;
  if (new.gold, new.exp, new.level, new.collection, new.claimed, new.progress, new.battle_opp)
     is distinct from (old.gold, old.exp, old.level, old.collection, old.claimed, old.progress, old.battle_opp)
     and game.kid_block(new.user_id) is not null then
    raise exception 'tempo_esgotado';
  end if;
  return new;
end $$;
drop trigger if exists kid_player on public.player;
create trigger kid_player before update on public.player for each row execute function game.kid_player();

-- ---------- quem pode chamar ----------
revoke all on function public.login_free(text) from public;
revoke all on function public.login_email(text, text) from public;
grant execute on function public.login_free(text) to anon, authenticated;
grant execute on function public.login_email(text, text) to anon, authenticated;
revoke all on function public.account_me() from public, anon;
revoke all on function public.account_set_login(text, boolean) from public, anon;
grant execute on function public.account_me() to authenticated;
grant execute on function public.account_set_login(text, boolean) to authenticated;
revoke all on function public.family_controls_set(uuid, jsonb) from public, anon;
grant execute on function public.family_controls_set(uuid, jsonb) to authenticated;
do $$ declare f text; begin
  foreach f in array array['family_can_add(uuid, text)', 'family_owner(uuid, uuid)', 'family_free(uuid, uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
