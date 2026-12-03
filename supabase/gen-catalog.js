/* Gera supabase/catalog.sql (cartas de teste e missões) a partir de js/data.js.
   Rode com:  node supabase/gen-catalog.js
   e depois cole o catalog.sql no SQL Editor do Supabase sempre que mudar cartas/missões/pacotes. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'data.js'), 'utf8');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(src + '\n;this.__ = { CARDS, MISSIONS, buildDeck };', ctx);
const { CARDS, MISSIONS, buildDeck } = ctx.__;
const q = v => `'${String(v).replace(/'/g, "''")}'`;
const cards = CARDS.map(c => `  (${q(c.id)}, ${c.rarity}, ${q(c.pack || 'todos')}, ${q(c.kind)})`).join(',\n');
const PERIOD = { dia: 'day', semana: 'week', mes: 'month' };
const missions = MISSIONS.map(m => `  (${q(m.id)}, ${q(m.stat)}, ${m.goal}, ${m.reward.gold || 0}, ${m.reward.exp || 0}, ${q(PERIOD[m.tab] || 'once')})`).join(',\n');
// coleção inicial: as cartas do primeiro baralho (até 2 cópias de cada)
const start = {}; buildDeck('ar').forEach(id => { start[id] = Math.min(2, (start[id] || 0) + 1); });
const out = `-- =========================================================
-- Open TCG — catálogo (gerado por supabase/gen-catalog.js a partir de js/data.js; não edite à mão)
-- Rode no SQL Editor depois do economy.sql, e de novo sempre que mudar cartas, pacotes ou missões.
-- =========================================================
alter table public.cards add column if not exists def jsonb;   -- usada logo abaixo (o resto vem do cards.sql)
insert into public.cards (id, rarity, pack, kind) values
${cards}
on conflict (id) do update set rarity = excluded.rarity, pack = excluded.pack, kind = excluded.kind
  where cards.def is null;   -- cartas editadas e publicadas pelo Editor ficam como estão

insert into public.missions (id, stat, goal, gold, exp, period) values
${missions}
on conflict (id) do update set stat = excluded.stat, goal = excluded.goal, gold = excluded.gold, exp = excluded.exp, period = excluded.period;
delete from public.missions where id not in (${MISSIONS.map(m => q(m.id)).join(', ')});

insert into public.config (key, value) values ('starter_collection', ${q(JSON.stringify(start))}::jsonb)
on conflict (key) do update set value = excluded.value;
`;
fs.writeFileSync(path.join(__dirname, 'catalog.sql'), out);
console.log(`catalog.sql: ${CARDS.length} cartas, ${MISSIONS.length} missões`);
