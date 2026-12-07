-- =========================================================
-- Open TCG — catálogo (gerado por supabase/gen-catalog.js; não edite à mão)
-- Rode no SQL Editor depois do economy.sql, e de novo sempre que mudar missões ou cartas do código.
-- =========================================================
alter table public.cards add column if not exists def jsonb;   -- usada logo abaixo (o resto vem do cards.sql)
-- sem cartas no código: todas são criadas no Editor e publicadas pela Área do desenvolvedor (tabela cards)

insert into public.missions (id, stat, goal, gold, exp, period) values
  ('d_pack', 'packs', 1, 6, 0, 'day'),
  ('d_wonder', 'wonder', 1, 4, 0, 'day'),
  ('d_battle', 'battles', 2, 6, 0, 'day'),
  ('d_win', 'wins', 1, 8, 0, 'day'),
  ('w_pack', 'packs', 7, 25, 0, 'week'),
  ('w_battle', 'battles', 10, 25, 0, 'week'),
  ('w_win', 'wins', 5, 30, 0, 'week'),
  ('m_pack', 'packs', 25, 80, 0, 'month'),
  ('m_wonder', 'wonder', 15, 50, 0, 'month'),
  ('m_win', 'wins', 20, 100, 0, 'month'),
  ('r_pack3', 'packs', 3, 12, 0, 'once'),
  ('r_win1', 'wins', 1, 12, 0, 'once'),
  ('r_win3', 'wins', 3, 24, 0, 'once'),
  ('l_pack10', 'packs', 10, 30, 0, 'once'),
  ('l_col10', 'unique', 10, 12, 0, 'once'),
  ('l_col25', 'unique', 25, 30, 0, 'once')
on conflict (id) do update set stat = excluded.stat, goal = excluded.goal, gold = excluded.gold, exp = excluded.exp, period = excluded.period;
delete from public.missions where id not in ('d_pack', 'd_wonder', 'd_battle', 'd_win', 'w_pack', 'w_battle', 'w_win', 'm_pack', 'm_wonder', 'm_win', 'r_pack3', 'r_win1', 'r_win3', 'l_pack10', 'l_col10', 'l_col25');

insert into public.config (key, value) values ('starter_collection', '{}'::jsonb)
on conflict (key) do update set value = excluded.value;
