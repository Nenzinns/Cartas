-- Vida base e alcance novos (cartas/regras-de-balanceamento.md, seções 3 e 4):
--   Vida base: Bronze 50 → 55 · Prata 60 → 60 · Ouro 70 → 65 · Colorido 80 → 70
--   Alcance: meia distância −6 → −3 · distância −9 → −6 (corpo a corpo continua 0)
-- Cada personagem oficial recebe a diferença: +5 / 0 / −5 / −10 pela raridade, e +3 se a habilidade cobrada
-- (a mais cara) não for corpo a corpo. Hoje as habilidades de cada carta têm o mesmo alcance, então basta ver se
-- elas são todas corpo a corpo ou todas de longe; uma carta com alcances misturados não muda e aparece no fim
-- (ajuste no Editor, que mostra a Vida pela regra). O que não é 'melee' nem 'mid' conta como distância (como no jogo).
-- Pode rodar de novo sem efeito (compara com o backup). Vida mínima 1.
-- Para desfazer: update public.cards c set def = b.def, updated_at = now() from public.cards_backup_vida_base_2026_12 b where b.id = c.id;
create table if not exists public.cards_backup_vida_base_2026_12 as select * from public.cards;
alter table public.cards_backup_vida_base_2026_12 enable row level security;
with alc as (
  select c.id,
         case coalesce(nullif(c.def->>'rarity', '')::int, 1) when 1 then 5 when 2 then 0 when 3 then -5 else -10 end as d_rar,
         bool_and(coalesce(a->>'range', '') = 'melee') as todas_perto,
         bool_and(coalesce(a->>'range', '') <> 'melee') as todas_longe
    from public.cards c
    left join lateral jsonb_array_elements(case when jsonb_typeof(c.def->'abil') = 'array' then c.def->'abil' else '[]'::jsonb end) a on true
   where c.def->>'kind' = 'criatura'
   group by c.id
)
update public.cards c
   set def = jsonb_set(c.def, '{look,hp}', to_jsonb(greatest(1, round((c.def->'look'->>'hp')::numeric)::int
                                                         + x.d_rar + case when x.todas_longe then 3 else 0 end)::text)),
       updated_at = now()
  from alc x
 where x.id = c.id
   and (x.todas_perto or x.todas_longe)
   and (c.def->'look'->>'hp') ~ '^\s*[0-9]+(\.[0-9]+)?\s*$'
   -- só uma vez: rodar de novo não soma outra vez
   and c.def->'look'->'hp' is not distinct from (select b.def->'look'->'hp' from public.cards_backup_vida_base_2026_12 b where b.id = c.id);
-- conferência: o que mudou, e as cartas com alcances misturados (não mudaram)
select c.id, c.def->>'rarity' as raridade, (b.def->'look'->>'hp') as vida_antes, (c.def->'look'->>'hp') as vida_agora,
       (select string_agg(coalesce(a->>'range', '—'), ',') from jsonb_array_elements(case when jsonb_typeof(c.def->'abil') = 'array' then c.def->'abil' else '[]'::jsonb end) a) as alcances
  from public.cards c join public.cards_backup_vida_base_2026_12 b using (id)
 where c.def->>'kind' = 'criatura'
 order by (c.def->'look'->'hp' is not distinct from b.def->'look'->'hp'), c.id;
