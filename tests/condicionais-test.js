/* Teste das CONDICIONAIS (CQ_WHO em js/data.js): a fórmula [quem] [medida] [sinal] [valor] -> [efeito] vai do texto ao jogo e volta
   igual, e na partida só vale quando a condição vale. Rode com:  node tests/condicionais-test.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON };
vm.createContext(ctx);
const load = f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f });
load('js/data.js'); load('tests/test-cards.js'); load('js/cards-core.js'); load('js/skill-text.js');
vm.runInContext('var CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));', ctx);
load('js/engine.js');
const X = vm.runInContext('({ E, CARD, STATUS, STATUS_KEYS, FX_LIST, CQ_WHO, CQ_M, cqMs, cqChar, cqFix, cqSay, doFits, newFx, fxInfo, fxSay, pct, noFx, normalizeAbil, abilFx, fxsOf, setSkill, skillText, freeText, buildDeck, customToCard, normalizeDef, defaultLook, AXES, stName })', ctx);
const { E, CARD } = X; E.setCards(id => CARD[id]);
const fails = [], J = v => JSON.stringify(v);
const ok = (name, cond, info) => { if (!cond) fails.push(name + (info !== undefined ? ' ' + J(info) : '')); };
const blank = (o = {}) => ({ ...X.noFx(), name: 'x', lvl: 1, range: 'ranged', note: '', kind: 'attack', area: 'single', dmg: 0, mend: 0, fxs: [], ...o });
const read = (s, o, item = false) => { const a = blank(o), bad = X.setSkill(a, s, item); return { a, bad, t: X.freeText(a, item), ifs: a.fxs.filter(e => e.k === 'if') }; };

/* ---------------- do texto para a condição, e de volta ---------------- */
let n = 0;
const qs = [];
for (const a in X.CQ_WHO) {
  for (const m of X.cqMs(a)) for (const o of ['<', '>', '=']) for (const v of [0, 1, 7, ...(m === 'vida' ? ['50%', '30%'] : []), ...(m === 'dist' ? [] : ['outro'])]) qs.push({ a, m, o, v });
  if (X.cqChar(a)) for (const w of ['type:fogo', 'race:bestiais', 'cls:furtivos', 'st:neg', 'st:pos', ...X.STATUS_KEYS.map(k => 'st:' + k)]) qs.push({ a, o: 'vs', w });
}
for (const q of qs) { n++; const s = `Causa 6 de dano. S${X.cqSay(q).slice(1)}, +3 de dano.`, r = read(s);
  ok('ida e volta: ' + s, !r.bad.length && r.a.dmg === 6 && r.ifs.length === 1 && J(r.ifs[0].q) === J(X.cqFix(q)) && J(r.ifs[0].do) === '[{"k":"dmg","n":3}]' && r.t === s, r); }
// qualquer efeito pode vir depois da vírgula
for (const k of ['dmg', 'cura', ...X.FX_LIST]) for (const kind of ['attack', 'support']) { if (!X.doFits(k, kind, 'single', false)) continue; n++;
  const e = k === 'dmg' || k === 'cura' ? { k, n: 4 } : X.newFx(k), base = blank({ kind, dmg: 6, mend: 6 }), one = { k: 'if', q: { a: 'alvo', m: 'vida', o: '<', v: 10 }, do: [e] };
  const a = X.normalizeAbil({ ...base, dmg: kind === 'attack' ? 6 : 0, mend: kind === 'support' ? 6 : 0, fxs: [one] }), r = read(X.skillText(a, false), {}), f = x => J(X.abilFx(x).ifs);
  ok(`efeito ${k} (${kind})`, !r.bad.length && r.a.kind === kind && f(r.a) === f(a) && f(a), [X.skillText(a, false), r.bad, f(a), f(r.a)]); }
ok('o exemplo', X.cqSay({ a: 'alvo', m: 'vida', o: '<', v: 10 }) === 'se o Alvo tiver menos de 10 de Vida');
ok('porcentagem', X.cqSay({ a: 'alvo', m: 'vida', o: '<', v: '50%' }) === 'se o Alvo tiver menos de 50% da Vida');
{ const r = read('Causa 6 de dano. Se o Alvo tiver menos de 10 de Vida, +3 de dano, aplica Lento e aplica −4 de Vida por 1 turno. Se o Jogador tiver menos de 3 cartas na mão, compra 2 cartas.');
  ok('duas condicionais e vários efeitos', r.ifs.length === 2 && J(r.ifs[0].do.map(d => d.k)) === '["dmg","hit:congelado","hit:veneno"]' && r.ifs[1].do[0].k === 'act:comprar' && r.ifs[1].do[0].n === 2 && !r.bad.length, r); }
for (const s of ['Causa 6 de dano. Se o Alvo tiver azar, +3 de dano.', 'Causa 6 de dano. Se o Alvo tiver menos de 10 de Vida, dança.', 'Causa 6 de dano. Se o Jogador tiver menos de 10 de Vida, +3 de dano.']) { const r = read(s); ok('avisa: ' + s, r.bad.length === 1 && !r.ifs.length && r.a.dmg === 6, r); }

/* ---------------- na partida ---------------- */
const mk = (id, attacks, o = {}) => { CARD[id] = { id, kind: 'criatura', name: id, type: 'neutro', race: '', cls: '', hp: 60, passives: [], rarity: 3, mov: 1, attacks, ...o }; };
const atk = (o = {}) => ({ name: 'Golpe', lvl: 1, pa: 1, dmg: 10, area: 'single', fx: {}, support: false, range: 'ranged', ...o });
mk('__d', [atk()]); mk('__f', [atk({ dmg: 6 })], { type: 'fogo', mov: 2 });
function hit(ifs, prep, o = {}) {
  const g = E.create({ seed: 11, me: { ids: X.buildDeck('fogo') }, op: { ids: X.buildDeck('agua') } });
  const inst = id => ({ uid: g.uid++, id, dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 });
  mk('__u', [atk({ fx: { ifs }, ...o })]);
  g.me.field = Array(6).fill(null); g.op.field = Array(6).fill(null);
  const a = g.me.field[0] = inst('__u'), b = g.me.field[1] = inst('__d'), d = g.op.field[1] = inst('__d'), e = g.op.field[0] = inst('__f');
  g.cur = 'me'; g.phase = 'main'; g.turn = 5; g.me.acts = 0; g.me.acted = null; const T = { g, a, b, d, e }; if (prep) prep(T);
  T.d0 = d.dmg; T.e0 = e.dmg; T.pv = E.calcDmg(g, 'me', a, CARD.__u.attacks[0], d); T.r = E.attack(g, 'me', 0, 0, 1); return T;
}
const got = (q, prep) => { const T = hit([[q, { dmg: 3 }]], prep); ok('a prévia é o dano dado ' + J(q), T.r.ok && T.d.dmg - T.d0 === T.pv, [T.r.why, T.pv, T.d.dmg - T.d0]); return T.pv === 13; };
const is = (name, want, q, prep) => { const v = got(q, prep); ok(name, v === want, [q, v]); };
const V = (a, m, o, v) => ({ a, m, o, v });
is('Vida menor: não', false, V('alvo', 'vida', '<', 10)); is('Vida menor: sim', true, V('alvo', 'vida', '<', 10), T => { T.d.dmg = 51; }); is('Vida igual ao limite: não', false, V('alvo', 'vida', '<', 10), T => { T.d.dmg = 50; });
is('Vida exata', true, V('alvo', 'vida', '=', 10), T => { T.d.dmg = 50; });
is('50%: no limite não', false, V('alvo', 'vida', '<', '50%'), T => { T.d.dmg = 30; }); is('50%: abaixo sim', true, V('alvo', 'vida', '<', '50%'), T => { T.d.dmg = 31; }); is('30% exato', true, V('alvo', 'vida', '=', '30%'), T => { T.d.dmg = 42; });
is('Carta com menos Vida que o Alvo', true, V('carta', 'vida', '<', 'outro'), T => { T.a.dmg = 1; }); is('Alvo com mais Vida: igual não vale', false, V('alvo', 'vida', '>', 'outro'));
is('dano do Alvo', true, V('alvo', 'dano', '=', 10)); is('dano com +dano', true, V('alvo', 'dano', '>', 10), T => { T.d.st.furia = 2; });
is('escudo', false, V('alvo', 'escudo', '=', 0), T => { T.d.st.escudo = 2; T.d.sv.escudo = { n: 3, c: 0 }; } );
is('movimento', true, V('alvo', 'mov', '=', 1)); is('distância', true, V('alvo', 'dist', '=', 1)); is('distância maior: não', false, V('alvo', 'dist', '>', 1));
is('cartas na mão', true, V('jogador', 'mao', '<', 3), T => { T.g.me.hand.length = 2; }); is('mão contra mão', true, V('adversario', 'mao', '>', 'outro'), T => { T.g.me.hand.length = 1; });
is('cartas em campo', true, V('jogador', 'campo', '=', 'outro')); is('no descarte', true, V('adversario', 'descarte', '>', 1), T => { T.g.op.discard = [T.d, T.d]; });
is('descartadas: nenhuma', true, V('jogador', 'descartou', '=', 0)); is('compradas neste turno', true, V('jogador', 'comprou', '>', 0), T => { T.g.me.drew = 1; });
is('VS grupo: não', false, { a: 'alvo', o: 'vs', w: 'type:fogo' }); is('VS efeito', true, { a: 'alvo', o: 'vs', w: 'st:neg' }, T => { T.d.st.congelado = 2; }); is('VS efeito certo', false, { a: 'alvo', o: 'vs', w: 'st:veneno' }, T => { T.d.st.congelado = 2; });
{ const T = hit([[{ a: 'alvo', o: 'vs', w: 'type:fogo' }, { dmg: 3, hit: [['congelado', 2, 0, 0, '']], heal: 0 }]], null, { area: 'all' }); ok('em área, alvo por alvo', T.d.dmg === 10 && T.e.dmg === 13 && !E.hasSt(T.d, 'congelado') && E.hasSt(T.e, 'congelado'), [T.r.why, T.d, T.e]); }
{ const go = hurt => hit([[V('alvo', 'vida', '<', 10), { self: [['furia', 1, 3, 0, '']], cura: 4, act: [['comprar', 0, 2]] }]], T => { T.a.dmg = 20; T.d.dmg = hurt; T.h = T.g.me.hand.length; }), y = go(51), z = go(0);
  ok('efeitos em si, cura e compra: quando vale', E.hasSt(y.a, 'furia') && y.a.dmg === 16 && y.g.me.hand.length === y.h + 2, [y.r.why, y.a, y.h, y.g.me.hand.length]); ok('e quando não vale', !E.hasSt(z.a, 'furia') && z.a.dmg === 20 && z.g.me.hand.length === z.h, z.a); }
{ const T = hit([[V('alvo', 'vida', '<', '50%'), { cura: 5, aid: [['escudo', 2, 3, 0, '']] }]], x => { x.a.dmg = 10; x.b.dmg = 40; }, { support: true, dmg: 0, area: 'all', fx: { mend: 3, ifs: [[V('alvo', 'vida', '<', '50%'), { cura: 5, aid: [['escudo', 2, 3, 0, '']] }]] } });
  ok('suporte: só em quem vale', T.a.dmg === 7 && T.b.dmg === 32 && !E.hasSt(T.a, 'escudo') && E.hasSt(T.b, 'escudo'), [T.r.why, T.a, T.b]); }
{ const T = hit([]), g = T.g, d0 = g.op.drew; E.endTurn(g, 'me'); ok('compradas: conta no turno e zera no próximo', g.op.drew >= 1, [d0, g.op.drew]); E.endTurn(g, 'op'); ok('zerou', !g.op.drew && !g.op.tossed && g.me.drew >= 1, [g.op.drew, g.me.drew]); }

/* ---------------- porcentagens ---------------- */
ok('frações de antes viram porcentagem', X.pct(2) === 50 && X.pct(4) === 25 && X.pct(30) === 30);
ok('nomes', X.stName('protegido') === 'Barreira' && X.stName('protegido', 25) === 'Barreira 25%' && X.stName('protegido', 4) === 'Barreira 25%');
for (const [s, k, v] of [['Causa 6 de dano e ganha Barreira 30%.', 'self:protegido', 30], ['Causa 6 de dano e ganha Refletir 50% por 3 turnos.', 'self:espinhos', 50]]) { const r = read(s); ok(s, r.a.fxs[0] && r.a.fxs[0].k === k && r.a.fxs[0].n === v && r.t === s && !r.bad.length, r); }
{ const r = read('Causa 6 de dano e ganha Barreira 1/4.'); ok('texto antigo ainda lido', r.a.fxs[0] && X.pct(r.a.fxs[0].n) === 25 && r.t.includes('Barreira 25%'), r); }

console.log(fails.length ? `FALHOU ${fails.length}:\n` + fails.slice(0, 25).join('\n') : `ok: condicionais (${n} combinações de texto e as partidas)`);
process.exit(fails.length ? 1 : 0);
