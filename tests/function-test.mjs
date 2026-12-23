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
  match_moves: [], cards: [], rewards: 0, solo_battles: [], solo: [],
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
  rpc: async (fn, a) => { if (fn === 'battle_done') { db.solo.push(a); return { data: { win: a.p_win, exp: 1 }, error: null }; } if (fn === 'pvp_reward') { const m = db.matches.find(x => x.id === a.p_match); if (m.status === 'over' && !m.rewarded) { m.rewarded = true; db.rewards++; } } return { data: null, error: null }; },
});
globalThis.Deno = { env: { get: () => 'x' }, serve: fn => { globalThis.__handler = fn; } };

// ---------- carrega a função gerada ----------
const src = fs.readFileSync(path.join(root, 'supabase/functions/pvp-move/index.ts'), 'utf8')
  .replace(/^import \{ createClient \} from .*$/m, 'const createClient = globalThis.__createClient;')
  // o jogo começa sem cartas: a função de teste recebe as cartas de teste logo depois do data.js
  .replace('// ===== js/cards-core.js =====', fs.readFileSync(path.join(root, 'tests/test-cards.js'), 'utf8') + '\n// ===== js/cards-core.js =====');
const tmp = path.join(os.tmpdir(), 'pvp-move-test-' + Date.now() + '.mjs');
fs.writeFileSync(tmp, src);
await import(pathToFileURL(tmp).href);
fs.unlinkSync(tmp);
const call = async (tok, body) => { const r = await globalThis.__handler(new Request('http://x/', { method: 'POST', headers: { Authorization: 'Bearer ' + tok }, body: JSON.stringify(body) })); return { status: r.status, body: await r.json() }; };

// ---------- réplica do jogo (como o aparelho do jogador) para escolher jogadas ----------
const ctx = { console, Math, JSON }; vm.createContext(ctx);
for (const f of ['js/data.js', 'tests/test-cards.js', 'js/cards-core.js', 'js/engine.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
vm.runInContext('var CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));', ctx);
const { E, buildDeck, atksOf } = vm.runInContext('({ E, buildDeck, atksOf })', ctx);
db.matches[0].p1_deck = buildDeck('fogo'); db.matches[0].p2_deck = buildDeck('terra');
const m = db.matches[0];
const replica = () => { const g = E.create({ seed: m.seed, mode: 'tatico', me: { ids: m.p1_deck }, op: { ids: m.p2_deck } });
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
await send('me', 'attack', [0, 0, 0], 422);                                                   // atacar com o campo vazio
await call('tok-ana', { match_id: 'M1', move: { who: 'op', a: 'endTurn', args: [] } }).then(r => { if (r.status === 403) rejectedCheats++; else problems.push('jogar pelo outro lado não foi recusado'); });
await call('tok-x', { match_id: 'M1', move: { who: 'me', a: 'endTurn', args: [] } }).then(r => { if (r.status === 401) rejectedCheats++; else problems.push('sem login não foi recusado'); });
await send('me', 'hack', [], 400);                                                            // jogada que não existe

// partida (sem preparação: começa no turno 1 com o campo vazio): cada um joga na sua vez; de vez em quando tenta trapacear
let overLimit = false;
for (let turn = 0; turn < 400; turn++) {
  let g = replica(); if (g.phase !== 'main') break;
  const w = g.cur, other = E.other(w);
  // coloca personagens até o limite (o número do turno); uma vez, tenta passar do limite
  for (let k = 0; k < 6; k++) { g = replica(); const s = g[w], hi = s.hand.findIndex(E.isChar), q = E.homeSq(w).find(i => E.freeSq(g, i)); if (hi < 0 || q == null) break;
    if (!E.canPlaceMore(g, w)) { if (!overLimit) { overLimit = true; await send(w, 'place', [hi, q], 422); } break; }
    await send(w, 'place', [hi, q]); }
  g = replica();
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

// ---------- relógio: tempo esgotado ----------
db.matches.push({ id: 'M2', code: 'XYZ789', status: 'playing', seed: 777, p1: 'U1', p2: 'U2', p1_name: 'Ana', p2_name: 'Beto',
  p1_deck: buildDeck('agua'), p2_deck: buildDeck('planta'), winner: null, rewarded: false, turn_started: new Date().toISOString(), waiting_for: ['me', 'op'] });
const m2 = db.matches[1], ago = s => new Date(Date.now() - s * 1000).toISOString();
const claim = tk => call(tk, { match_id: 'M2', timeout: true });
const early = await claim('tok-ana');                                            // cedo demais: recusado
m2.turn_started = ago(61);
const setupTo = await claim('tok-beto');                                         // turno 1 com o campo vazio: coloca 1 personagem e passa a vez
const moves2 = () => db.match_moves.filter(r => r.match_id === 'M2');
const rep2 = () => { const g = E.create({ seed: m2.seed, mode: 'tatico', me: { ids: m2.p1_deck }, op: { ids: m2.p2_deck } }); moves2().forEach(r => E[r.move.a](g, r.move.who, ...(r.move.args || []))); return g; };
let g2 = rep2(); const loser = g2.cur, winner = E.other(loser), tokOf = { me: 'tok-ana', op: 'tok-beto' };
const clockOk = [early.status === 409 && early.body.error === 'cedo', setupTo.status === 200 && g2.phase === 'main'];
for (let k = 1; k <= 3; k++) {
  m2.turn_started = ago(61);
  const r = await claim(tokOf[winner]);                                            // o adversário avisa que o tempo de quem joga acabou
  clockOk.push(r.status === 200);
  const again = await claim(tokOf[winner]);                                        // logo depois: o turno recomeçou, é cedo
  clockOk.push(k === 3 ? again.status === 409 : again.status === 409 && again.body.error === 'cedo');
  g2 = rep2();
  if (k < 3) { clockOk.push(g2.cur === winner && g2.strikes[loser] === k); await send2(winner); }
}
async function send2(w) { const r = await call(tokOf[w], { match_id: 'M2', move: { who: w, a: 'endTurn', args: [] } }); clockOk.push(r.status === 200); }
console.log(`relógio: ${clockOk.every(Boolean) ? 'ok' : JSON.stringify(clockOk)} · partida 2: ${m2.status}, vencedor ${m2.winner} (esperado ${winner}) · quem precisa jogar agora: ${JSON.stringify(m2.waiting_for)}`);
if (!clockOk.every(Boolean) || m2.status !== 'over' || m2.winner !== winner) { console.log('relógio errado'); process.exit(1); }
// ---------- partida antiga (começou com outras regras): só dá para desistir ----------
db.matches.push({ id: 'M3', code: 'OLD111', status: 'playing', seed: 999, p1: 'U1', p2: 'U2', p1_name: 'Ana', p2_name: 'Beto',
  p1_deck: buildDeck('fogo'), p2_deck: buildDeck('ar'), winner: null, rewarded: false, turn_started: new Date().toISOString(), waiting_for: ['me', 'op'] });
db.match_moves.push({ match_id: 'M3', n: 0, by: 'U1', move: { who: 'me', a: 'attack', args: [0, 0, 0] } });   // jogada que as regras de agora recusam
const m3 = db.matches[2], rw0 = db.rewards;
const old1 = await call('tok-beto', { match_id: 'M3', move: { who: 'op', a: 'endTurn', args: [] } });
const old2 = await call('tok-beto', { match_id: 'M3', move: { who: 'op', a: 'concede', args: [] } });
const oldOk = old1.status === 409 && /regras antigas/.test(old1.body.why) && old2.status === 200 && m3.status === 'over' && m3.winner === 'me' && db.rewards === rw0 + 1;
console.log(`partida antiga: jogada recusada com aviso e desistência aceita: ${oldOk}`);
if (!oldOk) { console.log(JSON.stringify({ old1, old2, m3 })); process.exit(1); }
// ---------- carta original editada e publicada: o servidor usa a versão nova ----------
db.cards.push({ id: 'brasinho', def: { kind: 'criatura', rarity: 1, pack: 'todos', range: 'ranged', abil: [], look: { cardTitle: 'Brasinho 2', cardClass: 'Elementares • Elementais • Fogo', hp: '20', acts: 1, act: '2', react: '1' } } });
db.matches.push({ ...db.matches[0], id: 'M4', status: 'playing', winner: null, p1_deck: Array(20).fill('brasinho'), p2_deck: Array(20).fill('brasinho'), turn_started: new Date().toISOString(), waiting_for: ['me', 'op'] });
const inM4 = (tk, who, a, args) => call(tk, { match_id: 'M4', move: { who, a, args } });
const m4 = db.matches[3], tk4 = { me: 'tok-ana', op: 'tok-beto' };
const f4 = E.create({ seed: Number(m4.seed), mode: 'tatico', me: { ids: m4.p1_deck }, op: { ids: m4.p2_deck } }).cur, o4 = E.other(f4);
for (const w of [f4, o4]) { await inM4(tk4[w], w, 'place', [0, E.homeSq(w)[0]]); await inM4(tk4[w], w, 'endTurn', []); }
// Brasinho de fábrica tem 2 ataques (Ação e Brasa); o editado só a Ação: usar a Brasa tem que ser recusado
const g4r = await inM4(tk4[f4], f4, 'attack', [E.homeSq(f4)[0], 1, E.homeSq(o4)[0]]), g4 = [g4r.status, g4r.body.why];
const editOk = g4r.status === 422 && /inexistente/.test(g4r.body.why);   // no turno 3 já poderia agir: o motivo é a Brasa não existir mais
console.log('carta original editada vale no servidor: ' + editOk + ' ' + JSON.stringify(g4));
if (!editOk) process.exit(1);
// ---------- partida no tabuleiro (modo Tático): andar, atacar e trapaças do tabuleiro ----------
db.matches.push({ id: 'M5', code: 'TAC555', status: 'playing', seed: 4242, p1: 'U1', p2: 'U2', p1_name: 'Ana', p2_name: 'Beto',
  p1_deck: buildDeck('agua'),   // sem o Brasinho, que o teste acima editou no servidor
  p2_deck: buildDeck('terra'), winner: null, rewarded: false, turn_started: new Date().toISOString(), waiting_for: ['me', 'op'] });
const m5 = db.matches[db.matches.length - 1], tk5 = { me: 'tok-ana', op: 'tok-beto' }, prob5 = [];
const rep5 = () => { const g = E.create({ seed: m5.seed, mode: 'tatico', me: { ids: m5.p1_deck }, op: { ids: m5.p2_deck } });
  db.match_moves.filter(r => r.match_id === 'M5').forEach(r => E[r.move.a](g, r.move.who, ...(r.move.args || []))); return g; };
const in5 = async (who, a, args, expect = 200) => { const r = await call(tk5[who], { match_id: 'M5', move: { who, a, args } });
  if (r.status !== expect) prob5.push(`${a} ${JSON.stringify(args)} por ${who}: esperado ${expect}, veio ${r.status} ${JSON.stringify(r.body)}`); return r; };
let moved5 = 0, cheat5 = 0;
for (let turn = 0; turn < 600 && m5.status === 'playing'; turn++) {
  let g = rep5(); if (g.phase !== 'main') break;
  const w = g.cur;
  for (let k = 0; k < 6; k++) { g = rep5(); const hi = g[w].hand.findIndex(E.isChar), q = E.homeSq(w).find(i => E.freeSq(g, i));
    if (hi < 0 || q == null || !E.canPlaceMore(g, w)) break; await in5(w, 'place', [hi, q]); }
  g = rep5();
  // trapaças: colocar fora da primeira fila, andar 2 casas, andar com carta de costas
  if (turn === 4) { const hi = g[w].hand.findIndex(E.isChar); if (hi >= 0) { await in5(w, 'place', [hi, 9], 422); cheat5++; } }
  const down = E.occupied(g[w]).find(i => g[w].field[i].down); if (down != null && cheat5 < 3) { await in5(w, 'move', [down, down - 4 * (w === 'me' ? 1 : -1)], 422); cheat5++; }
  const up = E.occupied(g[w]).find(i => E.moveTargets(g, w, i).length);
  if (up != null && turn === 6) { await in5(w, 'move', [up, up + (w === 'me' ? -8 : 8)], 422); cheat5++; }
  for (let ap = 0; ap < 3 && m5.status === 'playing'; ap++) {
    g = rep5(); if (g.cur !== w) break;
    let mv = null;
    for (const idx of E.occupied(g[w])) { const at = atksOf(E.card(g[w].field[idx]));
      for (let ai = 0; ai < at.length && !mv; ai++) if (E.canAttack(g, w, idx, ai)) mv = ['attack', [idx, ai, (E.clickTargets(g, w, idx, ai) || [null])[0]]];
      if (mv) break; }
    if (!mv) { const foes = E.occupied(g[E.other(w)]);
      for (const idx of E.occupied(g[w])) { const mt = E.moveTargets(g, w, idx); if (!mt.length || !foes.length) continue;
        const d = q => Math.min(...foes.map(f => E.sqDist(q, f))), best = mt.sort((p, q) => d(p) - d(q))[0];
        if (d(best) < d(idx)) { mv = ['move', [idx, best]]; break; } } }
    if (!mv) break;
    await in5(w, ...mv); if (mv[0] === 'move') moved5++;
  }
  g = rep5(); if (g.phase === 'main' && g.cur === w) await in5(w, 'endTurn', []);
}
const fin5 = rep5(), tacOk = !prob5.length && m5.status === 'over' && m5.winner === fin5.winner && moved5 > 0 && cheat5 >= 3;
console.log(`tabuleiro: partida ${m5.status}, vencedor ${m5.winner} (réplica: ${fin5.winner}) · ${moved5} passos aceitos · ${cheat5} trapaças recusadas`);
if (!tacOk) { console.log('PROBLEMAS no tabuleiro:\n' + prob5.slice(0, 10).join('\n')); process.exit(1); }
console.log(`jogadas aceitas: ${ok} · trapaças recusadas: ${rejectedCheats} · partida: ${m.status}, vencedor ${m.winner} (réplica: ${fin.winner}) · EXP dada: ${db.rewards}x`);
await send('me', 'endTurn', [], 409);                                                         // jogar depois do fim
if (problems.length) { console.log('PROBLEMAS:\n' + problems.slice(0, 10).join('\n')); process.exit(1); }
if (m.status !== 'over' || m.winner !== fin.winner || db.rewards !== 4) { console.log('fim da partida errado'); process.exit(1); }
// ---------- partida contra bot (supabase/bot-ai.js): o servidor joga o turno do bot ----------
db.matches.push({ id: 'M6', code: 'BOT666', status: 'playing', seed: 4243, p1: 'U1', p2: null, p1_name: 'Ana', p2_name: 'Kaique', bot_diff: 'Avançado',
  p1_deck: buildDeck('agua'), p2_deck: buildDeck('terra'), winner: null, rewarded: false, public_queue: true, turn_started: new Date().toISOString(), waiting_for: ['op'] });
const m6 = db.matches.find(x => x.id === 'M6'), mv6 = () => db.match_moves.filter(r => r.match_id === 'M6');
const rep6 = () => { const g = E.create({ seed: m6.seed, mode: 'tatico', me: { ids: m6.p1_deck }, op: { ids: m6.p2_deck } }); mv6().forEach(r => E[r.move.a](g, r.move.who, ...r.move.args)); return g; };
const prob6 = [];
const notBot = await call('tok-ana', { match_id: 'M5', bot: true }); if (notBot.status < 400) prob6.push('bot:true numa partida sem bot: ' + notBot.status);
const intr = await call('tok-beto', { match_id: 'M6', bot: true }); if (intr.status !== 403) prob6.push('quem não está na partida cutucou o bot: ' + intr.status);
const first6 = await call('tok-ana', { match_id: 'M6', bot: true });   // o bot começa: a função joga o turno dele
if (first6.status !== 200 || !mv6().length || mv6().some(r => r.move.who !== 'op') || rep6().cur !== 'me') prob6.push('o bot não jogou o 1º turno: ' + JSON.stringify(first6));
const again6 = await call('tok-ana', { match_id: 'M6', bot: true }); if (again6.status !== 200 || mv6().filter(r => r.move.who === 'me').length) prob6.push('cutucar na vez do jogador mudou algo');
const botMv = await call('tok-ana', { match_id: 'M6', move: { who: 'op', a: 'endTurn', args: [] } }); if (botMv.status !== 403) prob6.push('jogador jogou pelo bot: ' + botMv.status);
for (let t = 0; t < 200 && m6.status === 'playing'; t++) {
  const g = rep6(); if (g.cur !== 'me') { prob6.push('não voltou para o jogador'); break; }
  const s = g.me, ci = s.hand.findIndex(h => E.isChar(h) && !E.isMis(h)), q = E.homeSq('me').find(x => E.freeSq(g, x));
  if (ci >= 0 && q != null && E.canPlaceMore(g, 'me')) await call('tok-ana', { match_id: 'M6', move: { who: 'me', a: 'place', args: [ci, q] } });
  const r = await call('tok-ana', { match_id: 'M6', move: { who: 'me', a: 'endTurn', args: [] } });
  if (r.status !== 200) { prob6.push('fim de turno recusado: ' + JSON.stringify(r.body)); break; }
}
const fin6 = rep6();
if (m6.status !== 'over' || m6.winner !== fin6.winner || !m6.rewarded) prob6.push(`fim errado: ${m6.status} ${m6.winner} / réplica ${fin6.winner}`);
console.log(`contra bot (turno ${fin6.turn}, mesa ${E.occupied(fin6.me).length}×${E.occupied(fin6.op).length}, mão/baralho do jogador ${fin6.me.hand.length}/${fin6.me.deck.length}): partida ${m6.status}, vencedor ${m6.winner} (réplica: ${fin6.winner}) · ${mv6().filter(r => r.move.who === 'op').length} jogadas do bot`);
{ const c = {}; mv6().filter(r => r.move.who === 'op').forEach(r => { c[r.move.a] = (c[r.move.a] || 0) + 1; }); console.log('jogadas do bot:', JSON.stringify(c)); }
if (prob6.length) { console.log('PROBLEMAS contra bot:\n' + prob6.join('\n')); process.exit(1); }

// ---------- partida contra o computador: o servidor refaz e joga pelo oponente ----------
{
  const prob7 = [], bt = fs.readFileSync(path.join(root, 'js/battle.js'), 'utf8'), tc = fs.readFileSync(path.join(root, 'js/battle-tac.js'), 'utf8');
  const cut = (t, x, y) => t.slice(t.indexOf(x), t.indexOf(y));
  vm.runInContext('const C = x => E.card(x);' + cut(bt, 'function aiSlotFor', '// a IA joga pelo lado') + cut(tc, '/* ---------------- robô do Tático: decisões', '// fim das decisões do robô')
    + ';globalThis.tacTurnT = tacTurn;', ctx);
  // o aparelho: o jogador joga com o robô (às vezes deixa o tempo acabar) e anota só as jogadas dele
  const local = b => { const X = ctx.E || E, g = X.create({ seed: b.seed, mode: 'tatico', me: { name: 'Ana', type: 'fogo', ids: b.deck }, op: { name: 'Oponente', type: 'agua', ids: b.op_deck } }), log = [];
    for (let n = 0; g.phase !== 'over' && n < 400; n++) {
      if (g.cur === 'me' && n % 9 === 8) { if (X.timeout(g, 'me').ok) log.push({ a: 'timeout', args: [] }); continue; }
      const who = g.cur; for (const m of ctx.tacTurnT(g, who)) if (X[m.a](g, who, ...m.args).ok && who === 'me') log.push(m); }
    return { g, log: JSON.parse(JSON.stringify(log)) }; };
  const ID = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, send = (n, moves, tok = 'tok-ana') => call(tok, { solo: ID(n), moves });
  const DA = buildDeck('agua'), DB = buildDeck('terra'), wins = []; let last = null, won = null;
  for (let n = 1; n <= 12; n++) {
    const b = { id: ID(n), user_id: 'U1', seed: 1000 + n * 37, deck: n % 3 ? DA : DA.slice(0, 5), op_deck: n % 3 === 1 ? DB.slice(0, 5) : DB, result: null }; db.solo_battles.push(b);
    const { g, log } = local(b), r = await send(n, log), w = g.winner === 'me'; wins.push(w);
    if (g.phase !== 'over' || r.status !== 200 || r.body.win !== w) prob7.push(`partida ${n}: aparelho ${g.winner}, servidor ${r.status} ${JSON.stringify(r.body)}`);
    last = { n, log }; if (w) won = { n, log };
  }
  if (!wins.includes(true) || !wins.includes(false)) prob7.push('faltou vitória ou derrota no teste: ' + wins);
  const paid = db.solo.length, refuse = async (name, r, st) => { r = await r; if (r.status !== st) prob7.push(`${name}: ${r.status} ${JSON.stringify(r.body)}`); };
  await refuse('sem jogadas', send(1, []), 422);
  await refuse('partida pela metade', send(won.n, won.log.slice(0, -1)), 422);
  await refuse('jogadas de outra partida', send(won.n === 1 ? 2 : 1, won.log), 422);
  await refuse('jogar depois do fim', send(won.n, [...won.log, { a: 'endTurn', args: [] }]), 422);
  await refuse('jogar pelo oponente', send(won.n, [{ a: 'win', args: [] }]), 400);
  await refuse('jogada malformada', send(won.n, [null]), 400);
  await refuse('sem lista', send(won.n, 'ganhei'), 400);
  await refuse('partida de outro jogador', send(won.n, won.log, 'tok-beto'), 409);
  await refuse('sem login', send(won.n, won.log, 'nada'), 401);
  if (db.solo.length !== paid) prob7.push('trapaça paga');
  const q = await send(won.n, [...won.log.slice(0, 3), { a: 'concede', args: [] }]); if (q.status !== 200 || q.body.win !== false) prob7.push('desistir: ' + JSON.stringify(q));
  // duas ao mesmo tempo
  const two = await Promise.all([send(won.n, won.log), send(last.n, last.log)]); if (two.some(r => r.status !== 200) || !two[0].body.win) prob7.push('ao mesmo tempo: ' + JSON.stringify(two));
  console.log(`contra o computador: 12 partidas refeitas (${wins.filter(Boolean).length} vitórias), 9 trapaças recusadas`);
  if (prob7.length) { console.log('PROBLEMAS contra o computador:\n' + prob7.join('\n')); process.exit(1); }
}
console.log('OK');
