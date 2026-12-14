/* Laboratório de balanceamento: confere a regra de Vida (hpRule em js/forge.js) jogando milhares de partidas de robô
   entre cartas sorteadas. Rode com:  node tools/lab-balanceamento.js [partidas por núcleo = 3000]
   Cada baralho tem 4 personagens sorteados (3 cópias) e 8 itens simples; cada um recebe a Vida da regra com um desvio de
   até ±12. Uma regressão logística diz quanto cada parte vale, em Vida, ALÉM do que a regra cobra: positivo = está barata,
   negativo = está cara. Como cada efeito a mais também sobe o grau, um efeito neutro fica perto de −6 (e o grau, perto de +7).
   O robô não sabe usar bem Devolver, Energia, Trocar de lugar, Limpar…: para esses o número não serve. */
const fs = require('fs'), path = require('path'), vm = require('vm'), os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const rd = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8').replace(/\r\n/g, '\n');
const run = (s, n) => vm.runInThisContext(s, { filename: n });

if (!isMainThread) {
  const { seed, games } = workerData;
  run(rd('data.js'), 'data.js'); run(rd('cards-core.js'), 'cards-core.js'); run('var CARD = {}; var REACH_NAMES = { melee: "", mid: "", ranged: "" };', 'lab'); run(rd('engine.js'), 'engine.js');
  const b = rd('battle.js'), f = rd('forge.js'), part = (s, a, z) => s.slice(s.indexOf(a), s.indexOf(z));
  run('const C = x => E.card(x);\n' + part(b, 'function aiSlotFor', '// a IA joga pelo lado'), 'battle.js');
  run(part(f, '/* Regra da Vida', 'function ruleHTML(c)'), 'forge.js'); run(part(f, 'function simTurn', 'function simulate()'), 'forge.js');
  // o robô dá a cada estado o peso do custo dele (em pontos de dano), em vez do mesmo peso para todos
  run(`{ const base = scoreAttack; scoreAttack = function (g, who, idx, ai, t) {
    let v = base(g, who, idx, ai, t); const s = g[who], o = g[E.other(who)], a = s.field[idx], atk = E.atkOf(a, ai), f = atk.fx, reach = E.inReach(g, who, idx, atk);
    const add = (l, x, pl, old, k) => E.fitFx(l, x).forEach(e => { if (!E.hasSt(x, e[0]) && !(pl === 'hit' && E.immune(x, e[0]))) v += Math.min(20, hpFx([e], pl === 'allies' ? 'self' : pl, 1) / 2.6) * k - old; });
    if (atk.support) E.hitsFor(atk, s, t, reach).forEach(i => { if (s.field[i]) add(f.aid, s.field[i], 'aid', 1.5, 1); });
    else E.hitsFor(atk, o, t, reach).forEach(i => { const d = o.field[i]; if (!d) return; const dm = E.calcDmg(g, who, a, atk, d), l = E.hpLeft(d); add(f.hit, d, 'hit', 1.5, dm >= l ? 0 : Math.min(1, (l - dm) / 12)); });
    if (f.self) add(f.self, a, 'self', 1.5, 1);
    if (f.allies) s.field.forEach(x => { if (x) add(f.allies, x, 'allies', 1, 1); });
    return v; }; }`, 'lab');
  const X = run('({ E, CARD, STATUS, FX_LIST, fxFits, fxInfo, customToCard, normalizeDef, normalizeAbil, defaultLook, joinRows, simTurn, PASSIVES, hpRule, grauOf, DMG_MIN, RACES, CLASSES, ELEMENTS, TYPES })', 'lab'), { E } = X;
  E.setCards(id => X.CARD[id]);
  let r = seed * 7919 + 13; const rnd = () => { r = (r + 0x6D2B79F5) >>> 0; let t = Math.imul(r ^ (r >>> 15), r | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = l => l[Math.floor(rnd() * l.length)], KEYS = X.FX_LIST.filter(k => !/^bane:|act:sacrificio/.test(k) && ['attack', 'support'].some(m => X.fxFits(k, m, 'single', false)));
  function ability() {
    for (;;) {
      const kind = rnd() < .2 ? 'support' : 'attack', area = pick(['single', 'single', 'single', 'line', 'front', 'all']), range = pick(['melee', 'mid', 'ranged']), nf = pick([1, 2, 2, 3, 3]);
      const main = rnd() < (kind === 'attack' ? .9 : .5), n = 3 * Math.ceil(rnd() * { single: 8, line: 6, front: 5, all: 4 }[area]), fxs = [], pool = KEYS.filter(k => X.fxFits(k, kind, area, false));
      for (let i = main ? 1 : 0; i < nf; i++) { const k = pick(pool), I = X.fxInfo(k); if (fxs.some(e => e.k === k)) break;
        fxs.push({ k, t: I.t ? pick([1, 2, 2, 3]) : 1, n: I.num ? Math.max(1, Math.round(I.num[1] * pick([.5, 1, 1, 1.5]))) : 0, ...(I.group ? { w: 'type:' + pick(X.ELEMENTS) } : {}) }); }
      if (fxs.length + (main ? 1 : 0) !== nf) continue;
      const a = { name: 'H', kind, lvl: 1, area, range, dmg: main && kind === 'attack' ? n : 0, mend: main && kind === 'support' ? n : 0, fxs }, N = X.normalizeAbil(JSON.parse(JSON.stringify(a)));
      if (X.joinRows(N, false).err.length) continue;
      const g0 = X.grauOf(N); a.lvl = Math.min(3, g0 + pick([0, 0, 0, 1, 1, 2]));   // recarga maior que a dos efeitos, para medir quanto vale ser lento
      a.g0 = g0;
      return { a, second: kind === 'support' || fxs.some(e => /Si$/.test(e.k)) || rnd() < .35 };
    }
  }
  let uid = 0;
  const make = (id, o) => X.customToCard(X.normalizeDef({ id, rarity: 1, look: { ...X.defaultLook(), cardTitle: id, hp: '50', ...o.look }, ...o }));
  Object.entries({ i1: { kind: 'attack', area: 'single', dmg: 9, fxs: [] }, i2: { kind: 'support', area: 'single', mend: 12, fxs: [] }, i3: { kind: 'attack', area: 'none', fxs: [{ k: 'act:comprar', t: 1, n: 2 }] } })
    .forEach(([id, use]) => { X.CARD[id] = { ...make(id, { kind: 'item', use }), id }; });
  function card() {
    const { a, second } = ability(), id = 'c' + uid++, abil = [a]; if (second) abil.push({ name: 'B', kind: 'attack', lvl: pick([1, 1, 2, 3]), area: 'single', range: a.range, dmg: 9, mend: 0, fxs: [] });
    const pk = rnd() < .4 && pick(Object.keys(X.PASSIVES)), pass = pk ? [{ k: pk, n: X.PASSIVES[pk].def, name: '' }] : [];
    const race = rnd() < .25 ? X.RACES.titanicos : pick(Object.values(X.RACES)), titan = race === X.RACES.titanicos;
    if (titan) abil.forEach(x => { if (x.kind === 'attack') x.lvl = 3; });   // Titânicos: todo ataque a cada 3 turnos
    const fast = Math.min(...abil.filter(x => x.kind === 'attack').map(x => x.lvl), 9);
    const look = { ...X.defaultLook(), cardTitle: id, hp: '50', cardClass: [race, pick(Object.values(X.CLASSES)), X.TYPES[pick(X.ELEMENTS)].n].join(' • ') };
    const c = X.customToCard(X.normalizeDef({ id, kind: 'criatura', rarity: 1, look, abil, pass })), q = X.hpRule(c).hp;
    if (q < 8) return card();
    c.hp = Math.round(Math.max(12, q) + (rnd() - .5) * 24); c.id = id; X.CARD[id] = c;
    const o = [['Vida', c.hp - q], [second && a.kind === 'support' ? 'Suporte com ataque' : 'Segunda habilidade', second ? 1 : 0]];
    if (a.kind === 'attack' && !(a.area === 'single' && a.range === 'melee')) o.push([`Ataque ${a.area} ${a.range}`, 1]);
    if (a.kind === 'support' && a.area !== 'single') o.push([`Suporte ${a.area}`, 1]);
    if (a.g0 > 1) o.push([`Grau ${a.g0} (${a.kind === 'attack' ? 'ataque' : 'suporte'})`, 1]);
    if (titan && fast < 9) o.push(['Titânico', 1]);
    else if (a.lvl > a.g0) o.push([`Recarga a mais (${a.kind === 'attack' ? 'ataque' : 'suporte'}), por turno`, a.lvl - a.g0]);
    if (!titan && fast > 1 && fast < 9) o.push([`Ataque mais rápido a cada ${fast} turnos`, 1]);
    if (a.dmg) o.push([`Dano ${a.area} (cada 3)`, a.dmg / 3]); if (a.mend) o.push([`Cura ${a.area} (cada 3)`, a.mend / 3]);
    if (pk) o.push([`passiva ${pk} (${X.PASSIVES[pk].def})`, 1]);
    a.fxs.forEach(e => o.push([e.k, 1]));
    return { id, o };
  }
  const out = [];
  for (let i = 0; i < games; i++) {
    const D = [0, 1].map(() => [0, 1, 2, 3].map(card)), ids = d => [...d.flatMap(c => [c.id, c.id, c.id]), 'i1', 'i1', 'i1', 'i2', 'i2', 'i2', 'i3', 'i3'];
    const g = E.create({ seed: (seed * 1000003 + i) >>> 0, me: { name: 'A', ids: ids(D[0]) }, op: { name: 'B', ids: ids(D[1]) } });
    for (let t = 0; g.phase === 'main' && t < 160; t++) X.simTurn(g, g.cur);
    out.push([g.phase === 'over' ? +(g.winner === 'me') : .5, +(g.first === 'me'), D.map(d => d.flatMap(c => c.o))]);
    D.flat().forEach(c => delete X.CARD[c.id]);
  }
  parentPort.postMessage(out);
} else {
  const games = +process.argv[2] || 3000, n = Math.max(1, os.cpus().length - 2), t0 = Date.now();
  console.log(`${n} núcleos × ${games} partidas…`);
  Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, no) => new Worker(__filename, { workerData: { seed: (Date.now() % 1e6) + k, games } }).on('message', ok).on('error', no)))).then(all => {
    const F = new Map(), id = s => { if (!F.has(s)) F.set(s, F.size); return F.get(s); }, rows = [], Y = []; id('Vida'); id('Quem começa');
    all.flat().forEach(([r, first, D]) => { const m = new Map([[1, first]]); D.forEach((o, s) => o.forEach(([k, v]) => { const j = id(k); m.set(j, (m.get(j) || 0) + (s ? -v : v)); })); rows.push([...m].filter(x => x[1])); Y.push(r); });
    const p = F.size + 1, b = new Float64Array(p); let inv; rows.forEach(r => r.push([p - 1, 1]));
    for (let it = 0; it < 7; it++) {   // Newton
      const G = new Float64Array(p), A = Array.from({ length: p }, (_, i) => { const r = new Float64Array(2 * p); r[p + i] = 1; return r; });
      rows.forEach((r, i) => { let z = 0; for (const [j, v] of r) z += b[j] * v; const q = 1 / (1 + Math.exp(-z)), w = q * (1 - q); for (const [j, v] of r) { G[j] += (Y[i] - q) * v; for (const [k, u] of r) A[j][k] += w * u * v; } });
      for (let j = 0; j < p; j++) { A[j][j] += 1e-3; G[j] -= 1e-3 * b[j]; }
      for (let c = 0; c < p; c++) { let m = c; for (let i = c; i < p; i++) if (Math.abs(A[i][c]) > Math.abs(A[m][c])) m = i; [A[c], A[m]] = [A[m], A[c]]; const d = A[c][c]; for (let k = c; k < 2 * p; k++) A[c][k] /= d;
        for (let i = 0; i < p; i++) if (i !== c && A[i][c]) { const x = A[i][c]; for (let k = c; k < 2 * p; k++) A[i][k] -= x * A[c][k]; } }
      inv = A; for (let i = 0; i < p; i++) for (let j = 0; j < p; j++) b[i] += A[i][p + j] * G[j];
    }
    console.log(`${rows.length} partidas em ${Math.round((Date.now() - t0) / 1000)} s. Diferença entre o valor medido e o custo na regra, em Vida:`);
    [...F].filter(([k]) => k !== 'Vida').map(([k, j]) => [k, b[j] / b[0], Math.sqrt(inv[j][p + j]) / b[0]]).sort((x, y) => (x[0] < y[0] ? -1 : 1)).forEach(([k, v, e]) => console.log(`${k.padEnd(30)} ${v.toFixed(1).padStart(6)} ± ${e.toFixed(1)}`));
  });
}
