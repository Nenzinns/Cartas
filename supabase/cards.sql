-- =========================================================
-- Open TCG — cartas oficiais (publicadas pelo Editor de Cartas)
-- Rode no SQL Editor depois do economy.sql. Pode rodar de novo sem problema.
--
-- - Só contas de desenvolvedor (tabela `devs`) publicam cartas e enviam artes.
-- - Toda conta logada lê as cartas publicadas; elas entram nos pacotes do servidor.
-- - "Tirar dos pacotes" (active = false) não apaga as cópias de quem já tem.
-- =========================================================

-- ---------- quem é desenvolvedor ----------
create table if not exists public.devs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.devs enable row level security;   -- sem políticas: ninguém lê nem altera pelo jogo
revoke all on public.devs from anon, authenticated;

create or replace function public.is_dev() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.devs where user_id = auth.uid());
$$;

-- ---------- cartas publicadas ----------
alter table public.cards add column if not exists def        jsonb;          -- a carta do Editor (desenho + habilidades)
alter table public.cards add column if not exists active     boolean not null default true;   -- sai nos pacotes?
alter table public.cards add column if not exists updated_at timestamptz not null default now();
alter table public.cards add column if not exists author     uuid references auth.users (id) on delete set null;

drop policy if exists "cards: todos leem" on public.cards;
drop policy if exists "cards: logados leem" on public.cards;
create policy "cards: logados leem" on public.cards for select to authenticated using (true);
revoke all on public.cards from anon;
revoke insert, update, delete on public.cards from authenticated;
grant select on public.cards to authenticated;

-- os pacotes e a Escolha Misteriosa só sorteiam cartas ativas
create or replace function game.pick(rar int, pk text) returns text
language sql volatile security definer set search_path = public, pg_temp as $$
  select coalesce(
    (select id from public.cards where active and rarity = rar and (pack = pk or pack = 'todos') order by random() limit 1),
    (select id from public.cards where active and rarity = rar order by random() limit 1),
    (select id from public.cards where active order by random() limit 1));
$$;

-- publicar (ou atualizar) uma carta do Editor
create or replace function public.publish_card(p_id text, p_kind text, p_rarity int, p_pack text, p_def jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare t timestamptz := now();
begin
  if not public.is_dev() then raise exception 'sem_permissao'; end if;
  -- carta criada no Editor (u_…) ou uma que já existe no catálogo (as originais também podem ser editadas)
  if p_id is null or (p_id !~ '^u_[a-z0-9]{4,40}$' and not exists (select 1 from public.cards where id = p_id)) then raise exception 'id_invalido'; end if;
  if p_kind not in ('criatura', 'item', 'terreno', 'historia') or p_rarity not between 1 and 4 then raise exception 'carta_invalida'; end if;
  if p_def is null or length(p_def::text) > 200000 then raise exception 'carta_grande_demais'; end if;
  insert into public.cards (id, rarity, pack, kind, def, active, updated_at, author)
  values (p_id, p_rarity, coalesce(nullif(p_pack, ''), 'todos'), p_kind, p_def, true, t, auth.uid())
  on conflict (id) do update set rarity = excluded.rarity, pack = excluded.pack, kind = excluded.kind,
    def = excluded.def, updated_at = t, author = excluded.author;
  return jsonb_build_object('id', p_id, 'updated_at', t);
end $$;

-- tirar dos pacotes / voltar aos pacotes
create or replace function public.set_card_active(p_id text, p_active boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_dev() then raise exception 'sem_permissao'; end if;
  update public.cards set active = p_active, updated_at = now() where id = p_id and def is not null;
  if not found then raise exception 'carta_nao_publicada'; end if;
  return jsonb_build_object('id', p_id, 'active', p_active);
end $$;

revoke all on function public.is_dev(), public.publish_card(text, text, int, text, jsonb), public.set_card_active(text, boolean) from public, anon;
grant execute on function public.is_dev(), public.publish_card(text, text, int, text, jsonb), public.set_card_active(text, boolean) to authenticated;

-- ---------- artes das cartas (Storage) ----------
-- pasta pública: qualquer um vê as imagens; só desenvolvedores enviam, trocam ou apagam
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('card-art', 'card-art', true, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "card-art: devs enviam"  on storage.objects;
drop policy if exists "card-art: devs trocam"  on storage.objects;
drop policy if exists "card-art: devs apagam"  on storage.objects;
create policy "card-art: devs enviam" on storage.objects for insert to authenticated
  with check (bucket_id = 'card-art' and public.is_dev());
create policy "card-art: devs trocam" on storage.objects for update to authenticated
  using (bucket_id = 'card-art' and public.is_dev());
create policy "card-art: devs apagam" on storage.objects for delete to authenticated
  using (bucket_id = 'card-art' and public.is_dev());
