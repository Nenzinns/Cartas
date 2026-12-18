-- =========================================================
-- Open TCG — itens: os Equipamentos saem e entram as Runas (dez/2026). Gerado à mão a partir de cartas/runas-1.json.
-- Rode uma vez no SQL Editor (de novo não estraga: as cópias de segurança só são criadas na primeira vez).
-- - Apaga 11 itens: os 8 Equipamentos (Adaga, Arco, Espada, Machado, Capacete, Armadura, Escudo, Botas),
--   a Efusão de Cura, o Passe de Batalha e o Amuleto do Exílio; tira esses códigos das coleções e dos baralhos dos bots.
-- - Manto das Sombras: vira Runa de Sombra (mantém a arte e o resto da carta).
-- - Publica as 4 Runas novas: Ataque, Defesa, Vida e Cura.
-- Para desfazer: insert into public.cards select * from public.cards_backup_runas_2026_12 b where b.id not in (select id from public.cards);
--   update public.cards c set def = b.def from public.cards_backup_runas_2026_12 b where b.id = c.id and c.id = 'u_mantodassombras';
--   update public.player p set collection = b.collection from public.player_backup_runas_2026_12 b where b.user_id = p.user_id;
--   update public.bots t set deck = b.deck from public.bots_backup_runas_2026_12 b where b.id = t.id;
-- =========================================================
create table if not exists public.cards_backup_runas_2026_12 as select * from public.cards;
create table if not exists public.player_backup_runas_2026_12 as select user_id, collection from public.player;
create table if not exists public.bots_backup_runas_2026_12 as select id, deck from public.bots;
alter table public.cards_backup_runas_2026_12 enable row level security;
alter table public.player_backup_runas_2026_12 enable row level security;
alter table public.bots_backup_runas_2026_12 enable row level security;

delete from public.cards where id = any(array['u_adagaenferrujada', 'u_arcoelfico', 'u_espadacurta', 'u_machadodeguerra', 'u_capacetedeferro', 'u_armaduradeplacas', 'u_escudodetorre', 'u_botasligeiras', 'u_efusaodecura', 'u_passedebatalha', 'u_amuletodoexilio']::text[]);
update public.player set collection = collection - array['u_adagaenferrujada', 'u_arcoelfico', 'u_espadacurta', 'u_machadodeguerra', 'u_capacetedeferro', 'u_armaduradeplacas', 'u_escudodetorre', 'u_botasligeiras', 'u_efusaodecura', 'u_passedebatalha', 'u_amuletodoexilio']::text[] where collection ?| array['u_adagaenferrujada', 'u_arcoelfico', 'u_espadacurta', 'u_machadodeguerra', 'u_capacetedeferro', 'u_armaduradeplacas', 'u_escudodetorre', 'u_botasligeiras', 'u_efusaodecura', 'u_passedebatalha', 'u_amuletodoexilio']::text[];
update public.bots set deck = (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(deck) x where not ((x #>> '{}') = any(array['u_adagaenferrujada', 'u_arcoelfico', 'u_espadacurta', 'u_machadodeguerra', 'u_capacetedeferro', 'u_armaduradeplacas', 'u_escudodetorre', 'u_botasligeiras', 'u_efusaodecura', 'u_passedebatalha', 'u_amuletodoexilio']::text[])))
  where exists (select 1 from jsonb_array_elements(deck) x where (x #>> '{}') = any(array['u_adagaenferrujada', 'u_arcoelfico', 'u_espadacurta', 'u_machadodeguerra', 'u_capacetedeferro', 'u_armaduradeplacas', 'u_escudodetorre', 'u_botasligeiras', 'u_efusaodecura', 'u_passedebatalha', 'u_amuletodoexilio']::text[]));

update public.cards set def = (def - 'effect' - 'effN' - 'effT' - 'use') || jsonb_build_object('slot', 'runa', 'pass', '[{"q":"calmo","k":"self","qn":2,"s":"oculto"}]'::jsonb)
    || jsonb_build_object('look', (def->'look') || jsonb_build_object('rulesText', 'Após 2 turnos sem atacar: ganha Invisibilidade até voltar a atacar.', 'cardSubtitle', 'Runa')),
  updated_at = now()
  where id = 'u_mantodassombras';

insert into public.cards (id, rarity, pack, kind, def, active, updated_at)
values
  ('u_runadeataque', 1, 'todos', 'item', '{"id":"u_runadeataque","kind":"item","collection":"Coleção Principal","num":0,"rarity":1,"pack":"todos","updatedAt":"2026-12-18T01:05:49.391Z","abil":[],"slot":"runa","pass":[{"q":"sempre","k":"forca","n":3}],"look":{"activeInks":["ruby"],"borderStyle":"default","cardTitle":"Runa de Ataque","cardSubtitle":"Runa","cardClass":"","char":false,"hp":"50","rulesText":"Causa +3 de dano.","flavorText":"","artistName":"","setInfo":"","rarityType":"triangle-bronze","artSrc":"","artZoom":100,"artX":0,"artY":0,"chkSubtitle":true,"chkFlavor":false,"chkArtist":false,"chkArt":true},"effect":"draw","effN":2,"v":5}'::jsonb, true, now()),
  ('u_runadedefesa', 1, 'todos', 'item', '{"id":"u_runadedefesa","kind":"item","collection":"Coleção Principal","num":0,"rarity":1,"pack":"todos","updatedAt":"2026-12-18T01:05:49.391Z","abil":[],"slot":"runa","pass":[{"q":"sempre","k":"couraca","n":3}],"look":{"activeInks":["steel"],"borderStyle":"default","cardTitle":"Runa de Defesa","cardSubtitle":"Runa","cardClass":"","char":false,"hp":"50","rulesText":"Recebe −3 de dano.","flavorText":"","artistName":"","setInfo":"","rarityType":"triangle-bronze","artSrc":"","artZoom":100,"artX":0,"artY":0,"chkSubtitle":true,"chkFlavor":false,"chkArtist":false,"chkArt":true},"effect":"draw","effN":2,"v":5}'::jsonb, true, now()),
  ('u_runadevida', 1, 'todos', 'item', '{"id":"u_runadevida","kind":"item","collection":"Coleção Principal","num":0,"rarity":1,"pack":"todos","updatedAt":"2026-12-18T01:05:49.391Z","abil":[],"slot":"runa","pass":[{"q":"sempre","k":"vidaMax","n":10}],"look":{"activeInks":["emerald"],"borderStyle":"default","cardTitle":"Runa de Vida","cardSubtitle":"Runa","cardClass":"","char":false,"hp":"50","rulesText":"Ganha +10 de Vida máxima.","flavorText":"","artistName":"","setInfo":"","rarityType":"triangle-bronze","artSrc":"","artZoom":100,"artX":0,"artY":0,"chkSubtitle":true,"chkFlavor":false,"chkArtist":false,"chkArt":true},"effect":"draw","effN":2,"v":5}'::jsonb, true, now()),
  ('u_runadecura', 1, 'todos', 'item', '{"id":"u_runadecura","kind":"item","collection":"Coleção Principal","num":0,"rarity":1,"pack":"todos","updatedAt":"2026-12-18T01:05:49.391Z","abil":[],"slot":"runa","pass":[{"q":"sempre","k":"vigor","n":4}],"look":{"activeInks":["amber"],"borderStyle":"default","cardTitle":"Runa de Cura","cardSubtitle":"Runa","cardClass":"","char":false,"hp":"50","rulesText":"Recupera 4 de Vida por turno.","flavorText":"","artistName":"","setInfo":"","rarityType":"triangle-bronze","artSrc":"","artZoom":100,"artX":0,"artY":0,"chkSubtitle":true,"chkFlavor":false,"chkArtist":false,"chkArt":true},"effect":"draw","effN":2,"v":5}'::jsonb, true, now())
on conflict (id) do update set rarity = excluded.rarity, pack = excluded.pack, kind = excluded.kind, def = excluded.def, updated_at = excluded.updated_at;

select count(*) filter (where kind = 'item') as itens, count(*) filter (where def->>'slot' = 'runa') as runas from public.cards;
