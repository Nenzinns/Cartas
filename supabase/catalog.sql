-- =========================================================
-- Open TCG — catálogo (gerado por supabase/gen-catalog.js a partir de js/data.js; não edite à mão)
-- Rode no SQL Editor depois do economy.sql, e de novo sempre que mudar cartas, pacotes ou missões.
-- =========================================================
insert into public.cards (id, rarity, pack, kind) values
  ('brasinho', 1, 'dragao', 'criatura'),
  ('salamandra', 2, 'dragao', 'criatura'),
  ('dragao_rubro', 3, 'dragao', 'criatura'),
  ('fenix', 4, 'dragao', 'criatura'),
  ('recruta', 1, 'dragao', 'criatura'),
  ('gladiador', 2, 'dragao', 'criatura'),
  ('golem', 2, 'dragao', 'criatura'),
  ('ladino', 1, 'pacto', 'criatura'),
  ('assassino', 2, 'pacto', 'criatura'),
  ('morcego', 1, 'pacto', 'criatura'),
  ('lich', 4, 'pacto', 'criatura'),
  ('vidente', 1, 'pacto', 'criatura'),
  ('oraculo', 2, 'pacto', 'criatura'),
  ('arquimaga', 3, 'pacto', 'criatura'),
  ('espectro', 4, 'pacto', 'criatura'),
  ('faisca', 1, 'tempestade', 'criatura'),
  ('lobo_tempestade', 2, 'tempestade', 'criatura'),
  ('grifo', 4, 'tempestade', 'criatura'),
  ('gota', 1, 'tempestade', 'criatura'),
  ('serpe', 2, 'tempestade', 'criatura'),
  ('leviata', 3, 'tempestade', 'criatura'),
  ('broto', 1, 'tempestade', 'criatura'),
  ('ent', 2, 'tempestade', 'criatura'),
  ('guardiao', 3, 'tempestade', 'criatura'),
  ('corvo', 1, 'todos', 'criatura'),
  ('javali', 1, 'todos', 'criatura'),
  ('mimico', 2, 'todos', 'criatura'),
  ('estrategista', 2, 'todos', 'item'),
  ('curandeira', 2, 'todos', 'item'),
  ('mestre_armas', 2, 'todos', 'item'),
  ('batedora', 2, 'todos', 'item'),
  ('pocao', 1, 'todos', 'item'),
  ('antidoto', 1, 'todos', 'item'),
  ('pergaminho', 1, 'todos', 'item')
on conflict (id) do update set rarity = excluded.rarity, pack = excluded.pack, kind = excluded.kind;

insert into public.missions (id, stat, goal, gold, exp) values
  ('d_pack', 'packs', 1, 6, 0),
  ('d_wonder', 'wonder', 1, 3, 0),
  ('d_battle', 'battles', 1, 0, 20),
  ('r_pack3', 'packs', 3, 12, 0),
  ('r_win1', 'wins', 1, 12, 0),
  ('r_win3', 'wins', 3, 24, 0),
  ('l_col10', 'unique', 10, 12, 0),
  ('l_col25', 'unique', 25, 30, 0),
  ('l_pack10', 'packs', 10, 30, 0)
on conflict (id) do update set stat = excluded.stat, goal = excluded.goal, gold = excluded.gold, exp = excluded.exp;

insert into public.config (key, value) values ('starter_collection', '{"vidente":2,"oraculo":2,"arquimaga":2,"espectro":2,"corvo":2,"estrategista":2,"pergaminho":2,"pocao":2,"curandeira":2,"javali":2}'::jsonb)
on conflict (key) do update set value = excluded.value;
