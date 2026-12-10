-- Vida pela regra (cartas/regras-de-balanceamento.md), calculada pelo Editor (hpRule em js/forge.js) para cada carta
-- oficial que ainda estava fora dela depois do supabase/vida-base-2026-12.sql (que só somou a diferença à Vida que
-- cada carta tinha, e algumas já estavam fora da regra antiga) ou que foi publicada de novo com a Vida antiga.
-- Só muda a carta se a Vida ainda for a que foi medida ("de"): uma carta mexida no Editor depois disso fica como está.
-- Para desfazer: update public.cards c set def = b.def, updated_at = now() from public.cards_backup_vida_regra_2026_12 b where b.id = c.id;
create table if not exists public.cards_backup_vida_regra_2026_12 as select * from public.cards;
alter table public.cards_backup_vida_regra_2026_12 enable row level security;
update public.cards c
   set def = jsonb_set(c.def, '{look,hp}', to_jsonb(x.para::text)), updated_at = now()
  from jsonb_to_recordset($v$[{"id":"u_bardo","de":"47","para":50},{"id":"u_feiticeiradovazio","de":"39","para":42},{"id":"u_gigante","de":"60","para":55},{"id":"u_leao","de":"53","para":47},{"id":"u_lobo","de":"41","para":46},{"id":"u_mxgs560gjlbe","de":"35","para":43},{"id":"u_sacerdotesombrio","de":"32","para":49},{"id":"u_sucubo","de":"42","para":45}]$v$::jsonb) as x(id text, de text, para int)
 where c.id = x.id and c.def->'look'->>'hp' = x.de;
select x.id, x.de as vida_antes, c.def->'look'->>'hp' as vida_agora, x.para as regra
  from jsonb_to_recordset($v$[{"id":"u_bardo","de":"47","para":50},{"id":"u_feiticeiradovazio","de":"39","para":42},{"id":"u_gigante","de":"60","para":55},{"id":"u_leao","de":"53","para":47},{"id":"u_lobo","de":"41","para":46},{"id":"u_mxgs560gjlbe","de":"35","para":43},{"id":"u_sacerdotesombrio","de":"32","para":49},{"id":"u_sucubo","de":"42","para":45}]$v$::jsonb) as x(id text, de text, para int) join public.cards c using (id)
 order by x.id;
