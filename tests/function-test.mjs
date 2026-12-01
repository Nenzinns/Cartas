/* Teste da função do servidor (supabase/functions/pvp-move/index.ts) fora do Supabase.
   Rode com:  node supabase/build-function.js && node tests/function-test.mjs
   Carrega o arquivo gerado com um banco simulado e joga uma partida inteira entre dois jogadores
   mandando as jogadas para a função; tenta também jogadas trapaceadas, que precisam ser recusadas. */
import fs from 'fs'; import path from 'path'; import os from 'os'; import vm from 'vm'; import { fileURLToPath, pathToFileURL } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..');

// ---------- banco simulado ----------
const db = {
  matches: [{ id: 'M1', code: 'ABC234', status: 'playing', seed: 123456, p1: 'U1', p2: 'U2', p1_name: 'Ana', p2_name: 'Beto',
    p1_deck: null, p2_deck: null, winner: null, rewarded: false }],
  match_moves: [], cards: [], rewards: 0,
};
const users = { 'tok-ana': 'U1', 'tok-beto': 'U2' };
function table(name) {
  const f = []; let ord = null, one = false, upd = null, ins = null, sel = '*';
  const q = {
    select(c) { sel = c; return q; }, eq(k, v) { f.push(r => r[k] === v); return q; }, in(k, vs) { f.push(r => vs.includes(r[k])); return q; },
    not() { f.push(r => r.def != null); return q; }, order(k) { ord = k; return q; }, maybeSingle() { one = true; return q; }, single() { one = true; return q; },
    update(v) { upd = v; return q; }, insert(v) { ins = v; return q; },
    then(res, rej) {
      let out;
      if (ins) {
        const dup = name === 'match_moves' && db.match_moves.some(r => r.match_id === ins.match_id && r.n === ins.n);
        out = dup ? { data: null, error: { message: 'duplicate key' } } : (db[name].push(JSON.parse(JSON.stringify(ins))), { data: null, error: null });
      } else {
        let rows = db[name].filter(r => f.every(fn => fn(r)));
        if (upd) { rows.forEach(r => Object.assign(r, upd)); out = { data: null, error: null }; }
        else {
          if (ord) rows = [...rows].sort((a, b) => a[ord] - b[ord]);
          rows = JSON.parse(JSON.stringify(rows));
          out = { data: one ? rows[0] || null : rows, error: null };
        }
      }
      return Promise.resolve(out).then(res, rej);
    },
  };
  return q;
}
globalThis.__createClient = () => ({
  auth: { getUser: async jwt => (users[jwt] ? { data: { user: { id: users[jwt] } }, error: null } : { data: null, error: { message: 'jwt' } }) },
  from: table,
  rpc: async (fn, a) => { if (fn === 'pvp_reward') { const m = db.matches.find(x => x.id === a.p_match); if (m.status === 'over' && !m.rewarded) { m.rewarded = true; db.rewards++; } } return { data: null, error: null }; },
});
globalThis.Deno = { env: { get: () => 'x' }, serve: fn => { globalThis.__handler = fn; } };

// ---------- carrega a função gerada ----------
const src = fs.readFileSync(path.join(root, 'supabase/functions/pvp-move/index.ts'), 'utf8')
  .replace(/^import \{ createClient \} from .*$/m, 'const createClient = globalThis.__createClient;');
const tmp = path.join(os.tmpdir(), 'pvp-move-test-' + Date.now() + '.mjs');
fs.writeFileSync(tmp, src);
await import(pathToFileURL(tmp).href);
fs.unlinkSync(tmp);
const call = async (tok, body) => { const r = await globalThis.__handler(new Request('http://x/', { method: 'POST', headers: { Authorization: 'Bearer ' + tok }, body: JSON.stringify(body) })); return { status: r.status, body: await r.json() }; };

// ---------- réplica do jogo (como o aparelho do jogador) para escolher jogadas ----------
const ctx = { console, Math, JSON }; vm.createContext(ctx);
for (const f of ['data.js', 'cards-core.js', 'engine.js']) vm.runInContext(fs.readFileSync(path.join(root, 'js', f), 'utf8'), ctx, { filename: f });
vm.runInContext('var CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));', ctx);
const { E, buildDeck, atksOf } = vm.runInContext('({ E, buildDeck, atksOf })', ctx);
db.matches[0].p1_deck = buildDeck('fogo'); db.matches[0].p2_deck = buildDeck('terra');
const m = db.matches[0];
const replica = () => { const g = E.create({ seed: m.seed, me: { ids: m.p1_deck }, op: { ids: m.p2_deck } });
  db.match_moves.forEach(r => E[r.move.a](g, r.move.who, ...(r.move.args || []))); return g; };
const tok = { me: 'tok-ana', op: 'tok-beto' };
let ok = 0, rejectedCheats = 0, problems = [];
const send = async (who, a, args, expect = 200) => {
  const r = await call(tok[who], { match_id: 'M1', move: { who, a, args } });
  if (r.status !== expect) problems.push(`${a} ${JSON.stringify(args)} por ${who}: esperado ${expect}, veio ${r.status} ${JSON.stringify(r.body)}`);
  if (r.status === 200) ok++; else if (expect !== 200) rejectedCheats++;
  return r;
};

// trapaças antes de começar
await send('me', 'attack', [0, 0, 0], 422);                                                   // atacar na preparação
await call('tok-ana', { match_id: 'M1', move: { who: 'op', a: 'ready', args: [] } }).then(r => { if (r.status === 403) rejectedCheats++; else problems.push('jogar pelo outro lado não foi recusado'); });
await call('tok-x', { match_id: 'M1', move: { who: 'me', a: 'ready', args: [] } }).then(r => { if (r.status === 401) rejectedCheats++; else problems.push('sem login não foi recusado'); });
await send('me', 'hack', [], 400);                                                            // jogada que não existe

// preparação: cada um coloca personagens e fica pronto
for (const w of ['me', 'op']) {
  for (let k = 0; k < 6; k++) { const g = replica(), s = g[w], hi = s.hand.findIndex(E.isChar); if (hi < 0 || !s.field.includes(null)) break; await send(w, 'place', [hi, s.field.indexOf(null)]); }
  await send(w, 'ready', []);
}
// partida: cada um joga na sua vez; de vez em quando tenta trapacear
for (let turn = 0; turn < 400; turn++) {
  const g = replica(); if (g.phase !== 'main') break;
  const w = g.cur, other = E.other(w);
  if (turn % 7 === 3) await send(other, 'endTurn', [], 422);                                    // jogar fora da vez
  if (turn % 11 === 5) await send(w, 'attack', [0, 9, 0], 422);                                 // habilidade que não existe
  let acted = false;
  for (const idx of E.occupied(g[w])) {
    for (let ai = 0; ai < atksOf(E.card(g[w].field[idx])).length && !acted; ai++) {
      if (!E.canAttack(g, w, idx, ai)) continue;
      const t = (E.clickTargets(g, w, idx, ai) || [null])[0];
      await send(w, 'attack', [idx, ai, t]); acted = true;
    }
    if (acted) break;
  }
  if (!acted) await send(w, 'endTurn', []);
}
const fin = replica();
console.log(`jogadas aceitas: ${ok} · trapaças recusadas: ${rejectedCheats} · partida: ${m.status}, vencedor ${m.winner} (réplica: ${fin.winner}) · EXP dada: ${db.rewards}x`);
await send('me', 'endTurn', [], 409);                                                         // jogar depois do fim
if (problems.length) { console.log('PROBLEMAS:\n' + problems.slice(0, 10).join('\n')); process.exit(1); }
if (m.status !== 'over' || m.winner !== fin.winner || db.rewards !== 1) { console.log('fim da partida errado'); process.exit(1); }
console.log('OK');
