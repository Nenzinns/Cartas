-- =========================================================
-- TCG Novos Mundos — banco de dados (Supabase)
-- Rode tudo isto uma vez em: Supabase → SQL Editor → New query → Run.
-- Pode rodar de novo sem problema (não apaga nada).
-- =========================================================

-- Save de cada jogador: o progresso inteiro (coleção, moedas, baralhos, foto, missões…) num JSON.
create table if not exists public.saves (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb       not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Segurança: cada jogador só vê e altera o próprio save. Ninguém lê o save dos outros.
alter table public.saves enable row level security;

drop policy if exists "saves: ler o próprio"      on public.saves;
drop policy if exists "saves: criar o próprio"    on public.saves;
drop policy if exists "saves: alterar o próprio"  on public.saves;

create policy "saves: ler o próprio" on public.saves
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "saves: criar o próprio" on public.saves
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "saves: alterar o próprio" on public.saves
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Visitantes sem conta não acessam nada.
revoke all on public.saves from anon;
grant select, insert, update on public.saves to authenticated;
