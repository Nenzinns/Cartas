/* Gera supabase/catalog.sql (cartas do código, missões e coleção inicial) a partir de js/data.js,
   e tests/test-catalog.sql (o mesmo com as cartas de teste de tests/test-cards.js, para o tests/sql-test.mjs).
   Rode com:  node supabase/gen-catalog.js
   e depois cole o catalog.sql no SQL Editor do Supabase sempre que mudar missões ou cartas do código.
   O jogo não tem cartas no código: todas são criadas no Editor e publicadas pela Área do desenvolvedor. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const q = v => `'${String(v).replace(/'/g, "''")}'`;
const PERIOD = { dia: 'day', semana: 'week', mes: 'month' };

function gen(test) {
  const ctx = {}; vm.createContext(ctx);
  vm.runInContext(read('js/data.js') + '\n' + (test ? read('tests/test-cards.js') : '') + '\n;this.__ = { CARDS, MISSIONS, buildDeck };', ctx);
  const { CARDS, MISSIONS, buildDeck } = ctx.__;
  const cards = CARDS.map(c => `  (${q(c.id)}, ${c.rarity}, ${q(c.pack || 'todos')}, ${q(c.kind)})`).join(',\n');
  const missions = MISSIONS.map(m => `  (${q(m.id)}, ${q(m.stat)}, ${m.goal}, ${m.reward.gold || 0}, ${m.reward.exp || 0}, ${q(PERIOD[m.tab] || 'once')})`).join(',\n');
  // coleção inicial: as cartas do primeiro baralho (até 2 cópias de cada); sem cartas no código, começa vazia
  const start = {}; buildDeck('ar').forEach(id => { start[id] = Math.min(2, (start[id] || 0) + 1); });
  const out = `-- =========================================================
-- Open TCG — ${test ? 'catálogo de TESTE (com as cartas de tests/test-cards.js)' : 'catálogo'} (gerado por supabase/gen-catalog.js; não edite à mão)
-- Rode no SQL Editor depois do economy.sql, e de novo sempre que mudar missões ou cartas do código.
-- =========================================================
alter table public.cards add column if not exists def jsonb;   -- usada logo abaixo (o resto vem do cards.sql)
${CARDS.length ? `insert into public.cards (id, rarity, pack, kind) values
${cards}
on conflict (id) do update set rarity = excluded.rarity, pack = excluded.pack, kind = excluded.kind
  where cards.def is null;   -- cartas editadas e publicadas pelo Editor ficam como estão`
  : '-- sem cartas no código: todas são criadas no Editor e publicadas pela Área do desenvolvedor (tabela cards)'}

insert into public.missions (id, stat, goal, gold, exp, period) values
${missions}
on conflict (id) do update set stat = excluded.stat, goal = excluded.goal, gold = excluded.gold, exp = excluded.exp, period = excluded.period;
delete from public.missions where id not in (${MISSIONS.map(m => q(m.id)).join(', ')});

insert into public.config (key, value) values ('starter_collection', ${q(JSON.stringify(start))}::jsonb)
on conflict (key) do update set value = excluded.value;
`;
  return { out, n: CARDS.length, m: MISSIONS.length };
}
const game = gen(false), test = gen(true);
fs.writeFileSync(path.join(__dirname, 'catalog.sql'), game.out);
fs.writeFileSync(path.join(__dirname, '..', 'tests', 'test-catalog.sql'), test.out);
console.log(`catalog.sql: ${game.n} cartas, ${game.m} missões · tests/test-catalog.sql: ${test.n} cartas`);
