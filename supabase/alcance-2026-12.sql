-- Alcance em três níveis (cartas/regras-de-balanceamento.md, seção 4): corpo a corpo 0 · meia distância −6 · distância −9.
-- Antes a distância custava −6; agora custa −9. Cada personagem oficial à distância perde 3 de Vida (mínimo 1).
-- Corpo a corpo e meia distância não mudam. O que não é 'melee' nem 'mid' conta como distância (como no jogo).
-- Pode rodar de novo sem efeito (compara com o backup).
-- Para desfazer: update public.cards c set def = b.def, updated_at = now() from public.cards_backup_alcance_2026_12 b where b.id = c.id;
create table if not exists public.cards_backup_alcance_2026_12 as select * from public.cards;
alter table public.cards_backup_alcance_2026_12 enable row level security;
update public.cards
   set def = jsonb_set(def, '{look,hp}', to_jsonb(greatest(1, round((def->'look'->>'hp')::numeric)::int - 3))),
       updated_at = now()
 where def->>'kind' = 'criatura'
   and coalesce(def->>'range', '') not in ('melee', 'mid')
   and (def->'look'->>'hp') ~ '^\s*[0-9]+(\.[0-9]+)?\s*$'
   -- só uma vez: rodar de novo não tira mais 3
   and def->'look'->'hp' is not distinct from (select b.def->'look'->'hp' from public.cards_backup_alcance_2026_12 b where b.id = cards.id);
select c.id, (b.def->'look'->>'hp') as vida_antes, (c.def->'look'->>'hp') as vida_agora
  from public.cards c join public.cards_backup_alcance_2026_12 b using (id)
 where c.def->'look'->'hp' is distinct from b.def->'look'->'hp'
 order by c.id;
