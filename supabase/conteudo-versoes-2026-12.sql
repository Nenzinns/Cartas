-- Versões publicadas do conteúdo da Área do desenvolvedor (dezembro de 2026). Rode depois do missions-more.sql.
-- Pode rodar de novo sem problema.
-- Cada vez que uma aba (packs, opponents, map, arenas, missions, economy) é publicada, a versão que estava no ar vai para
-- public.content_history (as últimas 30 de cada aba). A aba "🕘 Versões" lista e põe uma versão antiga no rascunho;
-- ela só volta a valer para os jogadores quando o desenvolvedor publica de novo (save_content, sem mudança aqui).

create table if not exists public.content_history (
  id       bigserial primary key,
  key      text not null,
  value    jsonb not null,
  saved_at timestamptz not null,   -- quando esta versão foi publicada
  author   uuid references auth.users (id) on delete set null
);
create index if not exists content_history_key on public.content_history (key, saved_at desc);
alter table public.content_history enable row level security;   -- sem políticas: só pelas funções abaixo

-- antes de trocar o conteúdo, guarda a versão que estava no ar (e apaga as mais velhas que as últimas 30)
create or replace function game.content_keep() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if old.value is distinct from new.value then
    insert into public.content_history (key, value, saved_at, author) values (old.key, old.value, old.updated_at, old.author);
    delete from public.content_history where key = old.key and id not in
      (select id from public.content_history where key = old.key order by saved_at desc, id desc limit 30);
  end if;
  return new;
end $$;
drop trigger if exists content_keep on public.content;
create trigger content_keep before update on public.content for each row execute function game.content_keep();

-- nome de quem publicou (o do Ranking ou o do perfil)
create or replace function game.dev_name(u uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select nullif(pname, '') from public.player where user_id = u), (select nullif(data->>'name', '') from public.saves where user_id = u), '');
$$;

-- a versão no ar e as guardadas de uma aba: { cur: { at, by }, list: [{ id, at, by }] } (mais nova primeiro)
create or replace function public.content_versions(p_key text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_dev() then raise exception 'sem_permissao'; end if;
  return jsonb_build_object(
    'cur', (select jsonb_build_object('at', c.updated_at, 'by', game.dev_name(c.author)) from public.content c where c.key = p_key),
    'list', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'at', h.saved_at, 'by', game.dev_name(h.author)) order by h.saved_at desc, h.id desc)
                      from public.content_history h where h.key = p_key), '[]'::jsonb));
end $$;

-- o conteúdo de uma versão guardada: { key, value }
create or replace function public.content_version(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_dev() then raise exception 'sem_permissao'; end if;
  return (select jsonb_build_object('key', key, 'value', value) from public.content_history where id = p_id);
end $$;

revoke all on function game.content_keep(), game.dev_name(uuid) from public, anon, authenticated;
revoke all on function public.content_versions(text), public.content_version(bigint) from public, anon;
grant execute on function public.content_versions(text), public.content_version(bigint) to authenticated;
