-- =========================================================
-- Open TCG — apaga TODAS as cartas publicadas e TODOS os pacotes (23/12/2026)
-- Antes, guarda uma cópia no próprio banco (tabelas …_backup_apagar_2026_12_23; de novo não estraga: só na primeira vez).
-- Ficam: contas, progresso, essências, ranking, oponentes, bots, missões e as artes (Storage → card-art).
-- As coleções e os baralhos guardam só os códigos: sem as cartas, nada aparece; se as cartas voltarem, voltam a aparecer.
-- Para desfazer:
--   insert into public.cards select * from public.cards_backup_apagar_2026_12_23 on conflict (id) do nothing;
--   update public.content c set value = b.value, updated_at = now() from public.packs_backup_apagar_2026_12_23 b where c.key = b.key;
-- =========================================================
begin;
create table if not exists public.cards_backup_apagar_2026_12_23 as select * from public.cards;
create table if not exists public.packs_backup_apagar_2026_12_23 as select * from public.content where key = 'packs';
create table if not exists public.player_backup_apagar_2026_12_23 as select user_id, collection from public.player;
alter table public.cards_backup_apagar_2026_12_23 enable row level security;
alter table public.packs_backup_apagar_2026_12_23 enable row level security;
alter table public.player_backup_apagar_2026_12_23 enable row level security;

-- só apaga se a cópia tiver todas as cartas e os pacotes
do $$ begin
  if exists (select 1 from public.cards c where not exists (select 1 from public.cards_backup_apagar_2026_12_23 b where b.id = c.id))
    or (exists (select 1 from public.content where key = 'packs') and not exists (select 1 from public.packs_backup_apagar_2026_12_23))
  then raise exception 'copia_incompleta'; end if;
end $$;

delete from public.cards;
update public.content set value = '[]'::jsonb, updated_at = now() where key = 'packs';
commit;

select (select count(*) from public.cards) as cartas, (select value from public.content where key = 'packs') as pacotes,
  (select count(*) from public.cards_backup_apagar_2026_12_23) as cartas_na_copia,
  (select jsonb_array_length(value) from public.packs_backup_apagar_2026_12_23) as pacotes_na_copia;
