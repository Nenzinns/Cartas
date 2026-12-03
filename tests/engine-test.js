/* Teste do motor da batalha (js/engine.js) fora do navegador.
   Rode com:  node tests/engine-test.js
   Joga várias partidas completas de robô contra robô e confere:
   - nenhuma jogada válida dá erro e toda partida termina;
   - a mesma semente com as mesmas jogadas dá exatamente o mesmo resultado (o que o online precisa);
   - o estado da partida sobrevive a JSON (dá para mandar pela rede no meio do jogo). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON };
vm.createContext(ctx);
const load = f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), ctx, { filename: f });
load('data.js');
vm.runInContext('var CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));', ctx);
load('engine.js');
const { E, buildDeck, ELEMENTS } = vm.runInContext('({ E, buildDeck, ELEMENTS })', ctx);

// robô simples: coloca personagens (dentro do limite), usa o ataque que mais causa dano enquanto puder e passa a vez
function bot(g, who, log) {
  const s = g[who], atks = vm.runInContext('atksOf', ctx);
  for (let i = s.hand.length - 1; i >= 0; i--) {
    if (E.isChar(s.hand[i]) && E.canPlaceMore(g, who)) { const r = E.place(g, who, i, s.field.indexOf(null)); log.push(['place', who, i, r.ok]); }
  }
  for (let guard = 0; guard < 20 && g.phase === 'main'; guard++) {
    let best = null;
    for (const idx of E.occupied(s)) atks(E.card(s.field[idx])).forEach((atk, ai) => {
      if (!E.canAttack(g, who, idx, ai)) return;
      const t = (E.clickTargets(g, who, idx, ai) || [null])[0], o = g[E.other(who)];
      const d = t == null ? (atk.support ? 0.5 : 1) : atk.support ? 0.5 : (o.field[t] ? E.calcDmg(g, who, s.field[idx], atk, o.field[t]) : 0);
      if (d > 0 && (!best || d > best.d)) best = { idx, ai, t, d };
    });
    if (!best) break;
    const r = E.attack(g, who, best.idx, best.ai, best.t);
    if (!r.ok) throw new Error('jogada válida recusada: ' + r.why);
    log.push(['attack', who, best.idx, best.ai, best.t]);
  }
  if (g.phase === 'main') { const r = E.endTurn(g, who); if (!r.ok) throw new Error(r.why); log.push(['end', who]); }
}
function game(seed, typeA, typeB) {
  const g = E.create({ seed, me: { name: 'A', type: typeA, ids: buildDeck(typeA) }, op: { name: 'B', type: typeB, ids: buildDeck(typeB) } });
  const log = [];
  for (const w of ['me', 'op']) { const s = g[w]; for (let i = s.hand.length - 1; i >= 0; i--) if (E.isChar(s.hand[i]) && E.canPlaceMore(g, w)) E.place(g, w, i, s.field.indexOf(null)); }
  const st = E.start(g); if (!st.ok) throw new Error(st.why);
  let turns = 0;
  while (g.phase === 'main' && turns < 300) {
    bot(g, g.cur, log); turns++;
    if (turns === 5) { const copy = JSON.parse(JSON.stringify(g)); if (JSON.stringify(copy) !== JSON.stringify(g)) throw new Error('estado não sobrevive a JSON'); }
  }
  return { g, log, turns };
}

let fails = 0, total = 0, maxTurns = 0, ended = 0;
for (let n = 0; n < 60; n++) {
  const seed = 1000 + n * 7919, a = ELEMENTS[n % 7], b = ELEMENTS[(n * 3 + 1) % 7];
  try {
    const r1 = game(seed, a, b), r2 = game(seed, a, b);
    total++;
    if (JSON.stringify(r1.g) !== JSON.stringify(r2.g) || JSON.stringify(r1.log) !== JSON.stringify(r2.log)) { fails++; console.log('DIFERENTE com a mesma semente:', seed); }
    if (r1.g.phase === 'over') ended++;
    maxTurns = Math.max(maxTurns, r1.turns);
  } catch (e) { fails++; console.log('ERRO na semente', seed, a, b, '-', e.message); }
}
// sementes diferentes devem dar partidas diferentes
const d1 = game(1, 'fogo', 'agua').g, d2 = game(2, 'fogo', 'agua').g;
const differs = JSON.stringify(d1) !== JSON.stringify(d2);
// jogadas inválidas são recusadas sem mudar nada
const g = E.create({ seed: 5, me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } });
const before = JSON.stringify(g);
const bad = [E.attack(g, 'me', 0, 0, 0), E.endTurn(g, 'me'), E.place(g, 'me', 99, 0), E.useItem(g, 'op', 0, 0)];
const unchanged = JSON.stringify(g) === before && bad.every(r => !r.ok);

// "Pronto" dos dois jogadores, em qualquer ordem, dá a mesma partida
const mk = () => { const g2 = E.create({ seed: 77, me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } });
  for (const w of ['me', 'op']) { const s2 = g2[w]; const i = s2.hand.findIndex(E.isChar); E.place(g2, w, i, 1); } return g2; };
const ga = mk(), gb = mk();
const r1a = E.ready(ga, 'me'), r1b = E.ready(ga, 'op'), r2a = E.ready(gb, 'op'), r2b = E.ready(gb, 'me');
// depois do "Pronto", não dá mais para mexer no campo
const gc = mk(); E.ready(gc, 'me'); const ci = gc.me.hand.findIndex(E.isChar);
const lockedOk = (ci < 0 || !E.place(gc, 'me', ci, 2).ok) && !E.unplace(gc, 'me', 1).ok;
const readyOk = r1a.ok && r1b.ok && r2a.ok && r2b.ok && ga.phase === 'main' && JSON.stringify(ga) === JSON.stringify(gb) && lockedOk;
console.log(`"Pronto" dos dois em qualquer ordem dá a mesma partida: ${readyOk}`);
if (!readyOk) process.exit(1);
// tempo esgotado: passa a vez; 3 seguidos perde; encerrar o turno a tempo zera a contagem
const gt = mk(); E.ready(gt, 'me'); E.ready(gt, 'op');
const first = gt.cur, second = E.other(first);
const t1 = E.timeout(gt, first), wrongSide = E.timeout(gt, first);           // não é mais o turno dele
E.endTurn(gt, second); E.timeout(gt, first); E.endTurn(gt, second);           // 2 seguidos
E.endTurn(gt, first);                                                         // jogou a tempo: zera
E.endTurn(gt, second); E.timeout(gt, first); E.endTurn(gt, second); E.timeout(gt, first); E.endTurn(gt, second);
const t3 = E.timeout(gt, first);                                              // 3º seguido: perde
const timeoutOk = t1.ok && gt.cur !== undefined && !wrongSide.ok && t3.ok && gt.phase === 'over' && gt.winner === second
  && t3.events.some(e => e.t === 'over' && e.abandoned === first);
// na preparação: coloca os personagens e fica pronto
const gs = E.create({ seed: 9, me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } });
const ts = E.timeout(gs, 'me'), setupOk = ts.ok && gs.ready.me && E.occupied(gs.me).length > 0 && JSON.stringify(E.waitingFor(gs)) === '["op"]';
console.log(`tempo esgotado (passa a vez, 3 seguidos perde, zera ao jogar, preparação): ${timeoutOk && setupOk}`);
if (!timeoutOk || !setupOk) process.exit(1);
// limite de personagens em campo: 1 na preparação e no 1º turno, +1 a cada turno do jogador, até 6
const gl = E.create({ seed: 31, me: { ids: buildDeck('terra') }, op: { ids: buildDeck('vazio') } });
const charIdx = w => gl[w].hand.findIndex(E.isChar);
const lim0 = E.fieldLimit(gl, 'me'), p1 = E.place(gl, 'me', charIdx('me'), 0), p2 = E.place(gl, 'me', charIdx('me'), 1);
E.place(gl, 'op', charIdx('op'), 0); E.ready(gl, 'me'); E.ready(gl, 'op');
const limits = [];
for (let k = 0; k < 16 && gl.phase === 'main'; k++) { limits.push(E.fieldLimit(gl, gl.cur)); E.endTurn(gl, gl.cur); }
const limitOk = lim0 === 1 && p1.ok && !p2.ok && limits.slice(0, 2).every(n => n === 1) && limits[2] === 2 && Math.max(...limits) === 6;
console.log(`limite de personagens (1, 1, 2… até 6): ${limitOk} ${JSON.stringify(limits)}`);
if (!limitOk) process.exit(1);
// efeitos com força, turnos e chance próprios de cada carta
const FXT = (() => {
  const { CARD, A, cr } = vm.runInContext('({ CARD, A, cr })', ctx);
  const mkC = (id, type, hit, dmg = 0) => { const c = cr(id, id, type + '/fauna/vanguarda', 50, 'ranged', [A('x', 1, dmg, 'single', hit ? { hit } : {})], 1, 'todos'); c.act = 0; c.react = 0; CARD[id] = c; };
  mkC('t_ven', 'neutro', ['veneno', 2, 4]); mkC('t_fogo', 'neutro', ['queimado', 2, 3, 100]); mkC('t_fogo0', 'neutro', ['queimado', 2]);
  mkC('t_agua', 'neutro', ['molhado', 3, 5]); mkC('t_lama', 'neutro', ['enlameado', 2, 2]); mkC('t_raio', 'eletricidade', null, 3); mkC('t_alvo', 'neutro', null, 1);
  // atacantes em 'me', alvos em 'op' nos espaços pedidos; vez de 'me' com PA de sobra
  const setup = (atk, slots) => {
    const x = E.create({ seed: 3, me: { ids: [...atk, ...Array(10).fill('t_alvo')] }, op: { ids: Array(16).fill('t_alvo') } });
    const take = (s, id) => { for (const l of [s.hand, s.deck]) { const i = l.findIndex(c => c.id === id); if (i >= 0) return l.splice(i, 1)[0]; } };
    atk.forEach((id, i) => { x.me.field[i] = take(x.me, id); }); slots.forEach(i => { x.op.field[i] = take(x.op, 't_alvo'); });
    x.phase = 'main'; x.cur = 'me'; x.me.pa = 9; return x;
  };
  const hit = (x, i, t) => { const r = E.attack(x, 'me', i, 0, t); if (!r.ok) throw new Error(r.why); return r; };
  const round = x => { E.endTurn(x, 'me'); E.endTurn(x, 'op'); }, dmg = (x, i) => x.op.field[i].dmg, out = {};
  let x = setup(['t_ven'], [0]); hit(x, 0, 0); round(x); round(x); round(x);
  out.veneno = dmg(x, 0) === 8 && !E.hasSt(x.op.field[0], 'veneno');
  x = setup(['t_fogo'], [0, 1, 5]); hit(x, 0, 0); E.endTurn(x, 'me');
  out.fogoEspalha = dmg(x, 0) === 3 && dmg(x, 1) === 3 && dmg(x, 5) === 0;      // só passa para o vizinho, e 1 por vez
  E.endTurn(x, 'op'); round(x); round(x); round(x);
  out.fogoAcaba = [0, 1, 5].every(i => !E.hasSt(x.op.field[i], 'queimado'));
  x = setup(['t_fogo0'], [0, 1]); hit(x, 0, 0); const rng = x.rng; E.endTurn(x, 'me');
  out.fogoPadrao = dmg(x, 0) === 2 && dmg(x, 1) === 0 && x.rng === rng;           // sem chance: não espalha nem gasta sorteio
  x = setup(['t_agua', 't_fogo', 't_raio', 't_alvo'], [0, 1]); hit(x, 1, 0); hit(x, 0, 0);
  out.aguaApaga = E.hasSt(x.op.field[0], 'molhado') && !E.hasSt(x.op.field[0], 'queimado');
  hit(x, 2, 0); const eletrico = dmg(x, 0); hit(x, 3, 0);
  out.aguaRaio = eletrico === 8 && dmg(x, 0) === 9;                               // 3 + 5 de Eletricidade; os outros, normal
  x = setup(['t_agua', 't_fogo'], [0]); hit(x, 0, 0); hit(x, 1, 0);
  out.aguaImune = !E.hasSt(x.op.field[0], 'queimado');
  x = setup(['t_lama'], [0, 1, 2]); hit(x, 0, 0); E.endTurn(x, 'me'); const pa1 = x.op.pa; E.endTurn(x, 'op'); E.endTurn(x, 'me'); E.endTurn(x, 'op'); E.endTurn(x, 'me');
  out.lama = pa1 === 1 && x.op.pa === 3;
  x = setup(['t_lama'], [0]); hit(x, 0, 0); E.endTurn(x, 'me'); out.lamaZero = x.op.pa === 0;
  return out;
})();
console.log('efeitos:', JSON.stringify(FXT));
if (!Object.values(FXT).every(Boolean)) process.exit(1);
console.log(`partidas: ${total} · terminaram: ${ended} · maior duração: ${maxTurns} turnos · falhas: ${fails}`);
console.log(`sementes diferentes dão partidas diferentes: ${differs} · jogadas inválidas recusadas sem mudar o estado: ${unchanged}`);
if (fails || !differs || !unchanged || ended < total) process.exit(1);
console.log('OK');
