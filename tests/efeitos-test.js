/* Teste da base única de efeitos (FX_LIST em js/data.js, joinFx em js/cards-core.js): cada efeito funciona num item e numa
   habilidade, as cartas antigas continuam iguais e as partes que se anulam são avisadas. Rode com:  node tests/efeitos-test.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON };
vm.createContext(ctx);
const load = f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f });
load('js/data.js'); load('tests/test-cards.js'); load('js/cards-core.js'); load('js/skill-text.js');
vm.runInContext('var CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));', ctx);
load('js/engine.js');
const X = vm.runInContext('({ E, CARD, STATUS, STATUS_OLD, STATUS_KEYS, FX_GONE, stText, terText, ACTIONS, TRACOS, ITEM_FX, FX_LIST, fxInfo, newFx, fxFits, joinRows, fxsOf, toFxs, abilFx, fxL, normalizeDef, normalizeAbil, customToCard, cardUse, normalizeUse, itemUse, itemUseOf, defaultLook, traitAbil, supFace, noFx, buildDeck, abilityLine, freeText, txtTemplate, txtMissing, remapTxt, rowText, cardTerms, skillText, readSkill, setSkill, AREAS })', ctx);
// os efeitos que ainda se escolhem no Editor (FX_GONE: saíram, ver js/data.js)
const LIVE = X.FX_LIST.filter(k => !X.FX_GONE.includes(k));
const { E, CARD, STATUS, ACTIONS, fxL } = X;
E.setCards(id => CARD[id]);
const fails = [], J = v => JSON.stringify(v);
const ok = (name, cond, info) => { if (!cond) fails.push(name + (info !== undefined ? ' ' + J(info) : '')); };

/* ---------------- uma mesa onde todo efeito tem o que fazer ---------------- */
const mk = (id, attacks, o = {}) => { CARD[id] = { id, kind: 'criatura', name: id, type: 'neutro', race: '', cls: '', hp: 60, passives: [], rarity: 3, attacks, ...o }; };
const atk = (o = {}) => ({ name: 'Golpe', lvl: 1, pa: 1, dmg: 10, area: 'single', fx: {}, support: false, range: 'ranged', ...o });
mk('__d', [atk()]);
const inst = (g, id) => ({ uid: g.uid++, id, dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 });
function table() {
  const g = E.create({ seed: 11, me: { ids: X.buildDeck('fogo') }, op: { ids: X.buildDeck('agua') } });
  const put = (w, id, slot) => (g[w].field[slot] = inst(g, id));
  g.me.field = Array(6).fill(null); g.op.field = Array(6).fill(null);
  const a = put('me', '__d', 0), b = put('me', '__d', 1), d = put('op', '__d', 1), e = put('op', '__d', 0);
  g.cur = 'me'; g.phase = 'main'; g.turn = 5; g.me.acts = 0; g.me.acted = null;
  return { g, a, b, d, e, put };
}
const give = (x, k, t = 3, n) => { x.st[k] = t; if (n) x.sv[k] = { n, c: 0 }; };
// machucados, com estados bons e ruins, recargas e um Oculto no adversário
function rich() {
  const T = table(), { g, a, b, d } = T;
  a.dmg = 30; b.dmg = 10; d.dmg = 35; give(a, 'veneno'); give(d, 'furia'); give(T.e, 'furia'); give(d, 'escudo', 3, 2); a.cd = { 0: 2 };
  give(T.put('op', '__d', 5), 'oculto');
  g.me.discard = [inst(g, '__d'), inst(g, '__cura')]; g.me.deck = [inst(g, '__d'), inst(g, '__d'), inst(g, '__d')];
  return T;
}
const item = (u, id = '__i') => { const d = X.normalizeDef({ id, kind: 'item', rarity: 1, look: { ...X.defaultLook(), cardTitle: 'Item' }, use: u }); return (CARD[id] = X.customToCard(d)); };
item({ kind: 'support', area: 'single', mend: 10, fxs: [] }, '__cura');
const use = (T, c, t, t2) => { const { g } = T; g.me.hand = [inst(g, c.id)]; const tt = E.itemTargets(g, 'me', c);
  const s1 = t ?? (tt ? tt[0] : null), l2 = tt && E.itemTargets2(g, 'me', c, s1); return E.useItem(g, 'me', 0, s1, t2 ?? (l2 ? l2[0] : undefined)); };

/* ---------------- cada efeito, num item ---------------- */
let nItem = 0;
for (const k of LIVE) for (const kind of ['attack', 'support']) for (const area of ['single', 'line', 'front', 'all', 'none']) {
  if (!X.fxFits(k, kind, area, true) || (area === 'none' && kind === 'support')) continue;
  nItem++;
  const dmg = /^(cond|pierce|notaunt|act:drenar)/.test(k) ? 7 : 0;
  const c = item({ kind, area, dmg, fxs: [X.newFx(k)] }), n = `item ${k} ${kind} ${area}`;
  ok(n + ': texto', c.text && !/undefined|NaN|[Ee]ste personagem|Sem efeito/.test(c.text), c.text);
  ok(n + ': sem problema', !X.joinRows(X.normalizeUse({ kind, area, dmg, fxs: [X.newFx(k)] }), true).err.length);
  const T = rich(); if (k === 'act:terreno') { CARD.__terr = CARD.__terr || { id: '__terr', kind: 'terreno', name: 'Mapa', hp: 20, aura: null, text: '' }; T.g.me.deck.push(inst(T.g, '__terr')); }   // Trocar o terreno precisa de um terreno
  const before = J([T.g.me.field, T.g.op.field, T.g.me.buff, T.g.me.vamp, T.g.me.trap, T.g.me.extra, T.g.me.deck.length, T.g.me.discard.length]);
  let r; try { r = use(T, c); } catch (e) { ok(n + ': erro', false, e.message); continue; }
  ok(n + ': dá para usar', r.ok, r.why);
  T.g.me.discard.pop();   // o próprio item
  ok(n + ': muda a partida', before !== J([T.g.me.field, T.g.op.field, T.g.me.buff, T.g.me.vamp, T.g.me.trap, T.g.me.extra, T.g.me.deck.length, T.g.me.discard.length]));
}
// todo efeito de habilidade existe em item, menos os que falam de quem usa (no item, a versão do personagem escolhido)
{ const inItem = k => ['attack', 'support'].some(kd => ['single', 'none'].some(ar => X.fxFits(k, kd, ar, true)));
  const out = LIVE.filter(k => !inItem(k) && !k.startsWith('self:'));
  ok('só ficam fora de item os efeitos "deste personagem"', out.join() === 'act:fileira,act:recarregarSi,act:clonar,cond:vizinhos,cond:perdido,cond:estreia', out); }

/* ---------------- cada efeito, numa habilidade Livre ---------------- */
let nAb = 0;
for (const k of LIVE) for (const kind of ['attack', 'support']) for (const area of ['single', 'all']) {
  if (!X.fxFits(k, kind, area, false)) continue;
  nAb++;
  const a0 = X.normalizeAbil({ ...X.noFx(), name: 'H', lvl: 1, kind, area, range: 'ranged', dmg: kind === 'attack' ? 5 : 0, fxs: [X.newFx(k)] });
  const ln = X.abilityLine(a0); ok(`habilidade ${k}: texto`, !/undefined|NaN/.test(ln), ln);
  const c = X.customToCard(X.normalizeDef({ id: '__h', kind: 'criatura', look: { ...X.defaultLook(), hp: '60' }, abil: [a0] })); CARD.__h = { ...c, attacks: [c.attacks[0], atk()] };
  const T = rich(); T.a.id = '__h'; T.a.cd = { 1: 2 };
  const r = E.attack(T.g, 'me', 0, 0, kind === 'support' ? 1 : 1); ok(`habilidade ${k} ${kind} ${area}: usa`, r.ok, r.why);
}

/* ---------------- várias partes num item ---------------- */
{ const c = item({ kind: 'attack', area: 'single', dmg: 7, fxs: [X.newFx('hit:fraco'), X.newFx('act:ferir')] });
  ok('texto: o alvo é dito uma vez', c.text === 'Causa 7 de dano a um personagem do adversário, aplica −3 de dano por 2 turnos e −6 de Vida máxima.', c.text);
  const s = item({ kind: 'support', area: 'single', mend: 20, fxs: [X.newFx('act:limpar'), X.newFx('act:sacrificio')] });
  ok('texto: suporte', s.text === '+20 de Vida em um personagem seu, remove os estados negativos e perde 5 de Vida.', s.text); }
{ const c = item({ kind: 'attack', area: 'single', dmg: 7, fxs: [X.newFx('hit:queimado'), X.newFx('hit:exposto'), X.newFx('act:dissipar'), X.newFx('cond:debuff'), X.newFx('allies:furia')] });
  const T = table(); give(T.d, 'regen'); give(T.d, 'molhado', 1); delete T.d.st.molhado; give(T.d, 'fraco'); use(T, c, 1);
  ok('item com 5 efeitos', T.d.dmg === 13 && E.hasSt(T.d, 'veneno') && E.hasSt(T.d, 'exposto') && !E.hasSt(T.d, 'regen') && E.hasSt(T.a, 'furia') && E.hasSt(T.b, 'furia'), [T.d, c.text]); }
{ const c = item({ kind: 'attack', area: 'none', fxs: [X.newFx('act:comprar'), X.newFx('allies:regen')] }), T = table(); const n = T.g.me.deck.length;
  use(T, c); ok('item sem alvo: compra e todos ganham Vida', E.hasSt(T.a, 'regen') && E.hasSt(T.b, 'regen') && T.g.me.deck.length === n - 2, c.text); }
{ const c = item({ kind: 'support', area: 'single', mend: 10, fxs: [X.newFx('act:comprar')] }), T = table(); ok('cura + comprar: vale mesmo sem feridos', E.itemTargets(T.g, 'me', c).length === 2); }
// ações a dois
{ const c = item({ kind: 'attack', area: 'single', dmg: 5, fxs: [X.newFx('act:transferir')] }), T = table(); give(T.b, 'veneno');
  ok('transferir: só quem tem estado negativo', J(E.itemTargets(T.g, 'me', c)) === '[1]' && E.itemTwo(c) === 'op'); use(T, c, 1, 0);
  ok('transferir: passa e causa dano', E.hasSt(T.e, 'veneno') && !E.hasSt(T.b, 'veneno') && T.e.dmg === 5 && !T.d.dmg); }
{ const c = item({ kind: 'support', area: 'single', fxs: [X.newFx('act:igualar')] }), T = table(); T.a.dmg = 40; use(T, c, 0, 1); ok('igualar: 40 e 40', E.hpLeft(T.a) === 40 && E.hpLeft(T.b) === 40); }
{ const c = item({ kind: 'support', area: 'single', fxs: [X.newFx('act:absorver')] }), T = table(); give(T.a, 'fraco'); use(T, c, 0, 1); ok('absorver: passa ao outro', !E.hasSt(T.a, 'fraco') && E.hasSt(T.b, 'fraco')); }
{ const c = item({ kind: 'support', area: 'single', mend: 20, fxs: [X.newFx('act:sacrificio')] }), T = table(); T.a.dmg = 30; use(T, c, 0); ok('sacrifício: o escolhido perde PV', T.a.dmg === 15, T.a.dmg); }
// efeitos que saíram do Editor viram o mais parecido (FX_CONV) ou somem (FX_DROP)
{ const f = l => X.normalizeDef({ id: 'z', v: 5, kind: 'criatura', look: X.defaultLook(), abil: [{ ...X.noFx(), name: 'x', lvl: 1, kind: 'attack', area: 'single', dmg: 9, txt: 'Causa {dano} de dano, {efeito 1} e {efeito 2}.', fxs: l }] }).abil[0];
  ok('drenar antigo vira Vampirismo', f([{ k: 'act:drenar' }, { k: 'hit:veneno' }]).fxs[0].k === 'self:vampirismo');
  const a = f([{ k: 'act:armadilha', n: 9 }, { k: 'hit:veneno', n: 5, t: 2 }]); ok('armadilha sai da carta e do texto', a.fxs.length === 1 && a.txt === 'Causa {dano} de dano e {efeito 1}.', [a.fxs, a.txt]); }
{ const c = item({ kind: 'attack', area: 'single', dmg: 5, fxs: [X.newFx('act:trocar')] }), T = table(); T.a.dmg = 50; T.d.dmg = 0; use(T, c, 0, 1); ok('trocar a vida com dano junto', E.hpLeft(T.a) === 55 && E.hpLeft(T.d) === 10, [E.hpLeft(T.a), E.hpLeft(T.d)]); }
{ const c = item({ kind: 'support', area: 'single', fxs: [X.newFx('act:mover')] }), T = table(); give(T.a, 'firme'); ok('mover: Firme não sai do lugar', J(E.itemTargets(T.g, 'me', c)) === '[1]' && !E.itemTargets2(T.g, 'me', c, 1).includes(0)); }
{ const c = item({ kind: 'attack', area: 'single', dmg: 5, fxs: [X.newFx('notaunt')] }), T = table(); give(T.d, 'provocando'); ok('item ignora Provocando', E.itemTargets(T.g, 'me', c).length === 2); }

/* ---------------- moeda, Ampliado e Banir ---------------- */
{ const c = item({ kind: 'support', area: 'single', coin: true, mend: 5, fxs: [X.newFx('allies:furia'), X.newFx('healAll')] }); let t = 0, h = 0;
  for (let i = 0; i < 20; i++) { const T = table(); T.g.rng = i * 7919; T.a.dmg = 20; T.b.dmg = 20; const r = use(T, c, 0), land = r.events.find(e => e.t === 'coin').land; if (land) h++; else { t++; ok('coroa: Suporte não faz efeito', T.a.dmg === 20 && T.b.dmg === 20 && !E.hasSt(T.b, 'furia')); } }
  ok('moeda cai dos dois lados', t > 2 && h > 2); }
{ mk('__amp', [atk()]); const T = table(); T.a.id = '__amp'; give(T.a, 'ampliado'); CARD.__t = { id: '__t', kind: 'terreno', name: 'T', hp: 30, aura: { st: 'furia', n: 1, who: 'opp', el: '' } };
  T.g.ter = { ...inst(T.g, '__t'), own: 'me' }; E.attack(T.g, 'me', 0, 0, E.TER); ok('Ampliado: golpe no terreno acerta o terreno', T.g.ter.dmg === 10 && !T.e.dmg && E.hasSt(T.a, 'ampliado')); }
{ mk('__ban', [atk({ dmg: 0, fx: { act: [['banir']] } })]); const T = table(); T.a.id = '__ban'; T.g.op.field[0] = null; const z = T.put('op', '__d', 4); give(T.a, 'ampliado'); E.attack(T.g, 'me', 0, 0, 1);
  ok('Ampliado: Banir só tira o alvo', !T.g.op.field[1] && T.g.op.field[4] === z); }

/* ---------------- 1 turno vale 1 turno ---------------- */
for (const [k, f, exp] of [['Fúria em si', { self: ['furia', 1] }, 13], ['Fúria nos aliados', { allies: ['furia', 1] }, 13], ['Exposto no alvo', { hit: ['exposto', 1] }, 13]]) {
  mk('__l', [atk({ fx: f })]); const T = table(); T.a.id = '__l'; const hit = () => { const b = T.d.dmg; T.a.cd = {}; E.attack(T.g, 'me', 0, 0, 1); return T.d.dmg - b; };
  const h1 = hit(); T.g.op.hand = []; E.endTurn(T.g, 'op'); const h2 = hit(); ok(`${k} (1 turno) vale no ataque seguinte`, h1 === 10 && h2 === exp, [h1, h2]); }
{ const T = table(); item({ kind: 'support', area: 'single', fxs: [{ k: 'aid:furia', t: 1 }] }); use(T, CARD.__i, 0); ok('Fúria de item (1 turno) continua só neste turno', T.a.st.furia === 1); }
{ const T = table(); CARD.__t.aura = { st: 'furia', n: 1, who: 'own', el: '' }; T.g.me.hand = [inst(T.g, '__t')]; E.playTerrain(T.g, 'me', 0); use(T, item({ kind: 'support', area: 'single', fxs: [{ k: 'aid:furia', t: 3 }] }), 0);
  T.g.ter.dmg = 29; mk('__x', [atk()]); T.b.id = '__x'; E.attack(T.g, 'me', 1, 0, E.TER); ok('estado dado por carta não sai com o terreno', !T.g.ter && E.hasSt(T.a, 'furia') && !E.hasSt(T.b, 'furia')); }

/* ---------------- cartas antigas iguais ---------------- */
// estados com nome antigo contam como o que ficou (mesma força); repetidos somam os turnos e ficam com a maior força
const same = l => l.reduce((r, [k, t, n, c]) => { const o = X.STATUS_OLD[k]; if (o) { k = o[0]; n = n || o[1]; } const p = STATUS[k] && STATUS[k].pow; n = p ? n || p : n;
  const x = p && r.find(e => e[0] === k); if (x) { x[1] += t; x[2] = Math.max(x[2], n); x[3] = Math.max(x[3] || 0, c || 0); } else r.push([k, t, n, c]); return r; }, []);
const norm = fx => { const o = {}; Object.keys(fx).sort().forEach(k => { o[k] = ['hit', 'self', 'allies', 'aid', 'bane', 'act'].includes(k) ? (k === 'act' ? fxL(fx[k]) : same(fxL(fx[k]))).map(e => { const s = STATUS[e[0]]; return s && s.pow ? [e[0], e[1], e[2] || s.pow, e[3] || 0] : [e[0], ...e.slice(1).filter(Boolean)]; }) : fx[k]; }); return J(o); };
Object.keys(X.ITEM_FX).filter(e => !['passe', 'buff', 'vampiro'].includes(e)).forEach(e => { const u = X.itemUse(e, X.ITEM_FX[e].def || 0, 0), v = X.cardUse(X.itemUseOf({ effect: e, effN: X.ITEM_FX[e].def || 0 }));
  ok(`item antigo ${e} igual na base nova`, u.support === v.support && u.area === v.area && u.dmg === v.dmg && norm(u.fx) === norm(v.fx), [u, v]); });
{ const a = X.normalizeAbil({ ...X.noFx(), name: 'V', kind: 'attack', lvl: 1, area: 'single', dmg: 9, hit: 'queimado', hitT: 3, hitC: 30, act: 'dissipar', self: 'furia', pierce: true }), fx = X.abilFx(a), keep = J(a);
  ok('carta publicada não muda sozinha', J(X.normalizeAbil(JSON.parse(keep))) === keep);
  ok('campos antigos -> lista: igual', norm(X.abilFx(X.toFxs(a))) === norm(fx), [fx, a.fxs]); }

/* ---------------- o efeito é o que ele faz, sem nome ---------------- */
{ const d = X.normalizeDef({ id: 'o', v: 5, kind: 'criatura', look: X.defaultLook(), abil: ['queimado', 'eletrocutado', 'molhado'].map(hit => ({ ...X.noFx(), name: hit, kind: 'attack', lvl: 1, area: 'single', dmg: 9, hit, hitT: 2, hitN: 0 })) });
  ok('nomes antigos viram o efeito igual, com a mesma força', J(d.abil.map(a => [a.hit, a.hitN])) === '[["veneno",5],["veneno",4],["exposto",6]]', d.abil.map(a => [a.hit, a.hitN]));
  ok('texto diz a ação', X.customToCard(d).attacks[0].text === 'Causa 9 de dano e aplica −5 de Vida por 2 turnos.', X.customToCard(d).attacks[0].text);
  const t = X.normalizeDef({ id: 't', v: 5, kind: 'terreno', look: X.defaultLook(), ter: { st: 'molhado', n: 0, who: 'opp' } }).ter; ok('terreno antigo', t.st === 'exposto' && t.n === 6, t);
  ok('Editor sem nomes antigos', !X.FX_LIST.some(k => X.STATUS_OLD[k.split(':')[1]]) && X.STATUS_KEYS.every(k => STATUS[k].say(3) && !/undefined/.test(X.stText([k, 1])))); }
{ const names = X.STATUS_KEYS.map(k => X.stText([k, 1])); ok('cada efeito faz uma coisa diferente', new Set(names).size === names.length); }

{ const c = pass => X.customToCard(X.normalizeDef({ id: 'p', v: 5, kind: 'criatura', look: X.defaultLook(), abil: [], pass })), ln = pass => X.normalizeDef({ id: 'p', v: 5, kind: 'criatura', look: X.defaultLook(), abil: [], pass }).look.rulesText;
  ok('passiva sem nome: diz só a ação', ln([{ k: 'couraca', n: 2 }]) === '[{passiva}Passiva] +2 de escudo.', ln([{ k: 'couraca', n: 2 }]));
  ok('passiva com nome livre', ln([{ k: 'vigor', n: 3, name: 'Seiva' }]) === '[{passiva}Seiva] +3 de Vida por turno.' && c([{ k: 'vigor', n: 3, name: 'Seiva' }]).passives[0].name === 'Seiva'); }

/* ---------------- Traços: todas as combinações ---------------- */
let combos = 0; const bad = {};
for (const race in X.TRACOS.race) for (const cls in X.TRACOS.cls) for (const type in X.TRACOS.type)
  X.TRACOS.race[race].forEach((_, r) => X.TRACOS.cls[cls].forEach((_2, c) => X.TRACOS.type[type].forEach((_3, e) => {
    const a = X.traitAbil({ ...X.noFx(), name: 'x', lvl: 3, area: 'single', range: 'ranged', dmg: 15, mend: 9, tr: [r, c, e], trT: [1, 1, 1], trN: [0, 0, 0] }, { race, cls, type }); if (a._err.length) return; combos++;
    const f = a._fx, K = n => fxL(f[n]).map(x => x[0]), h = K('hit'), mine = [...K('self'), ...K('aid'), ...K('allies')], no = (k, v) => { if (v) (bad[k] = bad[k] || []).push(`${race} ${r + 1} + ${cls} ${c + 1} + ${type} ${e + 1}`); };
    no('ação de alvo único em área', a.area !== 'single' && K('act').some(x => ACTIONS[x].one || ACTIONS[x].min2)); no('estados que se anulam', h.some(x => h.includes(STATUS[x].blocks)) || (mine.includes('oculto') && mine.includes('provocando')));
    no('estado repetido', new Set(mine).size < mine.length); no('Livre diferente', !(f.heal || f.healAll || K('act').some(x => ['drenar', 'passe', 'buff', 'energiaSi', 'armadilha', 'limparSi'].includes(x)) || mine.some(x => ['afiado', 'ampliado', 'absorcao', 'espinhos'].includes(x)) || h.includes('sangrando')) && norm(X.abilFx({ kind: a.kind, area: a.area, dmg: a.dmg, mend: f.mend || 0, fxs: X.fxsOf(f) })) !== norm(f));
  })));
Object.entries(bad).forEach(([k, l]) => ok(`Traços: ${k} sem aviso`, false, [l.length, ...l.slice(0, 3)]));
{ const a = X.traitAbil({ ...X.noFx(), name: 'x', lvl: 1, area: 'single', range: 'ranged', dmg: 9, tr: [0, 7, 1], trT: [1, 1, 1], trN: [0, 0, 0] }, { race: 'arcanos', cls: 'conjuradores', type: 'fogo' });
  ok('Queimado repetido: soma turnos e fica com a chance de espalhar', J(a._fx.hit) === '[["queimado",2,5,30]]', a._fx.hit); }
{ const a = X.traitAbil({ ...X.noFx(), name: 'x', lvl: 1, area: 'single', range: 'melee', dmg: 0, tr: [1, 3, 0], trT: [1, 1, 1], trN: [0, 0, 0] }, { race: 'arcanos', cls: 'vanguarda', type: 'fogo' }); ok('Ignora defesa sem dano: avisa', a._err.some(e => /com dano/.test(e)), a._err); }
// no Suporte, as faces de uma mesma lista não se repetem
for (const ax of ['race', 'type']) for (const g in X.TRACOS[ax]) { const s = new Set(X.TRACOS[ax][g].map(t => { const p = X.supFace(t).p; return J([p.aid || p.self, p.allies, p.act, !!(p.heal || p.power), p.healAll, p.area]); })); ok(`faces de Suporte diferentes: ${g}`, s.size === X.TRACOS[ax][g].length); }

/* ---------------- "só para": Raça, Classe e Elemento ---------------- */
{ const use = (fx, o = {}, who = 'me') => { const { g, a, b, d, e } = table(); mk('__b', [atk()], { race: 'bestiais', cls: 'furtivos', type: 'fogo' });
    mk('__u', [atk({ fx, ...o })]); a.id = '__u'; b.id = '__b'; d.id = '__b'; [a, b, d, e].forEach(x => { x.dmg = 20; }); const r = E.attack(g, 'me', 0, 0, o.t == null ? 1 : o.t); return { g, a, b, d, e, r }; };
  const toFx = (k, w, n, area = 'all', kind = 'attack') => X.abilFx(X.normalizeAbil({ ...X.noFx(), name: 'x', lvl: 1, kind, area, range: 'ranged', dmg: 10, fxs: [{ k, t: 2, n: n || 0, w }] }));
  for (const w of ['race:bestiais', 'cls:furtivos', 'type:fogo']) {
    const h = use(toFx('hit:fraco', w), { area: 'all' }); ok('hit só para ' + w, E.hasSt(h.d, 'fraco') && !E.hasSt(h.e, 'fraco'), [h.r, h.d.st, h.e.st]);
    const c = use(toFx('cond:alvoDe', w, 6, 'all'), { area: 'all' }); ok('+dano contra ' + w, c.d.dmg === 36 && c.e.dmg === 30, [c.d.dmg, c.e.dmg]);
    const l = use(toFx('allies:furia', w), { area: 'all' }); ok('aliados só para ' + w, E.hasSt(l.b, 'furia') && !E.hasSt(l.a, 'furia'), [l.a.st, l.b.st]);
  }
  const s = use(toFx('aid:escudo', 'race:bestiais', 0, 'all', 'support'), { area: 'all', support: true, dmg: 0 }); ok('suporte só para', E.hasSt(s.b, 'escudo') && !E.hasSt(s.a, 'escudo'), [s.a.st, s.b.st]);
  const q = use(toFx('allies:regen', 'race:bestiais', 5), { area: 'single' }); ok('Vida a mais só para', E.hasSt(q.b, 'regen') && !E.hasSt(q.a, 'regen'), [q.a.st, q.b.st]);
  const p = use(toFx('act:dissipar', 'race:bestiais'), { area: 'all' }); ok('ação só para', p.r.ok !== false);
  // "só para" e "para todos" convivem na mesma habilidade, e nada se perde ao ir e voltar do Editor
  const two = X.abilFx(X.normalizeAbil({ ...X.noFx(), name: 'x', lvl: 1, area: 'all', dmg: 9, fxs: [{ k: 'allies:furia', t: 1 }, { k: 'allies:furia', t: 1, n: 9, w: 'race:bestiais' }, { k: 'act:dissipar', w: 'cls:furtivos' }, { k: 'cond:aliados', n: 4, w: 'type:agua' }, { k: 'allies:regen', t: 1, n: 3, w: 'type:agua' }] }));
  ok('dois grupos', two.allies.length === 3 && two.cond[2] === 'type:agua' && two.act[0][3] === 'cls:furtivos', two);
  ok('vai e volta', J(X.fxsOf(two).map(x => x.w || '')) === '["","race:bestiais","type:agua","cls:furtivos","type:agua"]', X.fxsOf(two));
  ok('elemento que não existe é ignorado', !X.normalizeAbil({ ...X.noFx(), fxs: [{ k: 'hit:fraco', w: 'type:xyz' }] }).fxs[0].w);
  // Raça e Classe novas (criadas no Editor) valem mesmo antes de o jogo ler a carta que as tem
  ok('raça nova fica', X.normalizeAbil({ ...X.noFx(), fxs: [{ k: 'hit:fraco', w: 'race:dragoes' }] }).fxs[0].w === 'race:dragoes');
  // textos
  const A1 = (o, f) => X.normalizeAbil({ name: 'x', lvl: 1, kind: 'attack', area: 'single', range: 'melee', dmg: 15, fxs: [f], ...o });
  ok('texto automático', X.abilityLine(A1({}, { k: 'cond:alvoDe', n: 6, w: 'race:bestiais' })).endsWith('Causa 15 de dano e +6 de dano VS Bestiais.') && X.abilityLine(A1({}, { k: 'allies:furia', t: 1, n: 3, w: 'cls:furtivos' })).endsWith('Causa 15 de dano e todos ganham +3 de dano por 1 turno (só Furtivos).'));
  ok('avisa do efeito que o texto não cita', X.txtMissing(A1({ txt: 'Causa {dano} de dano. Todos ganham Fúria.' }, { k: 'allies:furia', t: 1, n: 6, w: 'race:bestiais' })).length === 1);
  // passiva de líder só para um grupo
  { const { g, a, b, d } = table(); const P = X.customToCard(X.normalizeDef({ id: 'p', v: 5, kind: 'criatura', look: X.defaultLook(), abil: [], pass: [{ k: 'lider', n: 3, w: 'race:bestiais' }] })); CARD.__l = { ...CARD.__d, id: '__l', passives: P.passives };
    a.id = '__l'; b.id = '__b'; const D = id => { b.id = id; return E.calcDmg(g, 'me', b, atk(), d); }; ok('líder só para', D('__b') === 13 && D('__d') === 10 && /Seus outros personagens \(só Bestiais\): \+3 de dano/.test(P.studio.rulesText), [D('__b'), D('__d'), P.studio.rulesText]); } }

/* ---------------- texto livre das habilidades e dos itens ---------------- */
{ const mkA = (o = {}) => X.normalizeAbil({ name: 'Picada', lvl: 1, kind: 'attack', area: 'single', range: 'melee', dmg: 15, fxs: [{ k: 'hit:veneno', t: 2, n: 3 }], ...o });
  const a = mkA({ txt: 'Morde: causa {dano} de dano e {efeito 1}.' }), T = 'Morde: causa 15 de dano e aplica −3 de Vida por 2 turnos.';
  ok('texto livre', X.abilityLine(a) === '[{alvo emerald 1}Picada] ' + T, X.abilityLine(a));
  ok('texto livre: nada faltando', !X.txtMissing(a).length, X.txtMissing(a));
  ok('texto livre: escrito à mão também vale', !X.txtMissing(mkA({ txt: T })).length);
  ok('texto livre: avisa o que falta', J(X.txtMissing(mkA({ txt: 'Morde.' }))) === '["15 de dano","aplica −3 de Vida por 2 turnos"]', X.txtMissing(mkA({ txt: 'Morde.' })));
  ok('texto vazio = automático', X.abilityLine(mkA()) === '[{alvo emerald 1}Picada] Causa 15 de dano e aplica −3 de Vida por 2 turnos.', X.abilityLine(mkA()));
  ok('sem marcas quebradas', X.freeText(mkA({ txt: 'A {efeito 9} [b]\nc {x}' })) === 'A (b) c x', X.freeText(mkA({ txt: 'A {efeito 9} [b]\nc {x}' })));
  const b = { txt: '{efeito 1}, {efeito 2} e {efeito 3}' }; X.remapTxt(b, [0, -1, 1]); ok('remover efeito acerta as marcas', b.txt === '{efeito 1},  e {efeito 2}', b.txt);
  const d = X.normalizeDef({ id: 't', v: 5, kind: 'criatura', look: X.defaultLook(), abil: [a], pass: [] }); ok('na carta e na batalha', d.look.rulesText.endsWith(T) && X.customToCard(d).attacks[0].text === T && d.abil[0].txt === a.txt);
  const u = X.normalizeDef({ id: 'i', v: 5, kind: 'item', look: X.defaultLook(), abil: [], use: { area: 'single', kind: 'support', mend: 9, fxs: [{ k: 'act:limpar' }], txt: 'Bebida quente. Cura {cura}. {efeito 1}.' } });
  ok('item', X.customToCard(u).text === 'Bebida quente. +9 de Vida. Remove os estados negativos.', X.customToCard(u).text);
  // cada efeito tem um texto que cabe no meio da frase, e o ponto de partida cita todos
  for (const k of LIVE) for (const kind of ['attack', 'support']) for (const item of [false, true]) { if (!X.fxFits(k, kind, 'single', item)) continue;
    const c = { ...X.noFx(), kind, area: 'single', dmg: 9, mend: 9, fxs: [X.newFx(k)] }; c.txt = X.txtTemplate(c, item); const t = X.freeText(c, item);
    ok(`texto ${k} ${kind}`, !/undefined|NaN|[{}]|\.\./.test(t) && X.rowText(c.fxs[0], c, item) && !X.txtMissing(c, item).length, t); } }

/* ---------------- o texto do Editor (js/skill-text.js): escrever é montar a habilidade ---------------- */
let nTxt = 0;
{ const blank = (o = {}) => ({ ...X.noFx(), name: 'x', lvl: 1, range: 'melee', note: '', kind: 'attack', area: 'single', dmg: 0, mend: 0, fxs: [], ...o });
  const read = (s, o, item = false) => { const a = blank(o), bad = X.setSkill(a, s, item); return { a, bad, t: X.freeText(a, item), fx: a.fxs.map(e => [e.k, e.t, e.n, e.c, e.w || ''].join()) }; };
  const t1 = (n, txt, fx, o, item) => { const r = read(txt, o, item); ok(n, J(r.fx) === J(fx) && !r.bad.length, r); return r; };
  ok('o exemplo', t1('o exemplo', 'Causa 15 de dano e aplica Silenciado.', ['hit:atordoado,2,0,0,']).t === 'Causa 15 de dano e aplica Silenciado.');
  ok('dano lido', read('Causa 15 de dano e aplica Silenciado.').a.dmg === 15);
  t1('força e turnos', 'Causa 15 de dano e aplica envenenado -6 por 3 turnos.', ['hit:veneno,3,6,0,']);
  t1('um turno', 'aplica Silenciado por 1 turno', ['hit:atordoado,1,0,0,']);
  t1('entre parênteses', 'Morde (aplica Envenenado (6, 3 turnos, 30% de espalhar, só Bestiais)).', ['hit:veneno,3,6,30,race:bestiais']);
  const two = t1('dois estados com um verbo', '12 de dano, aplica Silenciado, Lento e Exposto +8 e compra 2 cartas.', ['hit:atordoado,2,0,0,', 'hit:congelado,2,0,0,', 'hit:exposto,2,8,0,', 'act:comprar,1,2,0,']); ok('e continua igual', two.t === '12 de dano, aplica Silenciado, Lento e −8 de escudo por 2 turnos e compra 2 cartas.', two.t);
  const s = t1('cura', 'Cura 9 e concede Fúria. Em troca, aplica Exposto.', ['aid:furia,2,3,0,', 'bane:exposto,2,3,0,']); ok('cura vira suporte', s.a.kind === 'support' && s.a.mend === 9, s);
  t1('todos e em si', 'Causa 9 de dano, ganha Escudo e todos ganham Fúria (só Bestiais).', ['self:escudo,2,3,0,', 'allies:furia,2,3,0,race:bestiais']);
  const c = t1('parêntese comum é só texto', 'Causa 15 de dano (um uivo distante).', []); ok('e fica no texto', c.t === 'Causa 15 de dano (um uivo distante).', c);
  t1('contra um grupo', 'Causa 15 de dano, +8 de dano VS Fogo e ganha Ganho de Vida +4 por 1 turno.', ['cond:alvoDe,1,8,0,type:fogo', 'self:regen,1,4,0,']);
  ok('avisa do que não vale', ['Deixa o alvo Silenciado.', 'Aplica Fúria.', 'Ganha Exposto.', 'aplica Silenciado (9 vezes)', 'Cura 9 e aplica Silenciado.'].every(x => read(x).bad.length === 1) && read('Cura 9.', { area: 'none' }, true).bad.length === 1, ['Deixa o alvo Silenciado.', 'Aplica Fúria.', 'Ganha Exposto.', 'aplica Silenciado (9 vezes)', 'Cura 9 e aplica Silenciado.'].map(x => read(x).bad));
  t1('simples: vários, com hífen', 'Causa 6 de dano, aplica -3 de Vida por 1 turno, Lento e -5 de escudo por 3 turnos.', ['hit:veneno,1,3,0,', 'hit:congelado,2,0,0,', 'hit:exposto,3,5,0,']);
  { const r = t1('simples: cura na hora e escudo', '+3 de Vida e concede +5 de escudo por 2 turnos.', ['aid:escudo,2,5,0,']); ok('+3 de Vida é a cura', r.a.mend === 3 && r.a.kind === 'support' && r.t === '+3 de Vida e concede +5 de escudo por 2 turnos.', r); }
  { const r = read('+3 de Vida por 2 turnos.'); ok('estado simples sem verbo: avisa, não vira cura', r.a.mend === 0 && r.bad.length === 1, r); }
  { const T5 = 'Causa 6 de dano e aplica incendiado −5 de Vida por 2 turnos.', r = t1('palavra livre antes do número', T5, ['hit:veneno,2,5,0,']); ok('a palavra fica no texto', r.t === T5 && X.skillText(X.normalizeAbil(JSON.parse(J(r.a)))) === T5 && J(X.abilFx(r.a).hit).includes('"veneno",2,5'), [r.t, X.abilFx(r.a)]); }
  ok('sinal que não combina com o verbo: avisa', read('Aplica +3 de escudo por 1 turno.').bad.length === 1 && read('Ganha −3 de dano por 1 turno.').bad.length === 1);
  t1('−6 de Vida máxima não é um estado', 'Causa 6 de dano e −6 de Vida máxima.', ['act:ferir,1,6,0,']); t1('frase antiga de ferir', 'Causa 6 de dano e reduz 6 da Vida máxima.', ['act:ferir,1,6,0,']);
  ok('texto guardado com Cura', X.freeText(X.normalizeAbil({ ...X.noFx(), kind: 'support', mend: 4, fxs: [], txt: 'Canta. Cura {cura}.' })) === 'Canta. +4 de Vida.');
  ok('moeda', read('Jogue uma moeda. Causa 15 de dano.').a.coin === true && !read('15 de dano (a moeda da sorte).').a.coin);
  ok('legenda', J(X.cardTerms({ attacks: [{ fx: { hit: [['veneno', 2, 7]], self: ['furia', 1] } }] }).map(x => x.n + ': ' + x.d)) === '["−7 de Vida: perde 7 de Vida no começo de cada turno","+3 de dano: causa +3 de dano"]');
  // cada efeito vai e volta pelo texto sem mudar
  for (const item of [false, true]) for (const k of LIVE) for (const kind of ['attack', 'support']) for (const area of Object.keys(X.AREAS)) { if (!X.fxFits(k, kind, area, item) || (area === 'none' && !item)) continue;
    const i = X.fxInfo(k), a = blank({ kind, area, dmg: kind === 'attack' && area !== 'none' ? 12 : 0, mend: kind === 'support' && area !== 'none' ? 9 : 0 }); nTxt++;
    const f = X.newFx(k); if (i.only && !i.group) f.w = 'type:fogo'; if (i.sp) f.c = 30; a.fxs = [f];
    const b = JSON.parse(J(a)), t = X.skillText(a, item), bad = X.setSkill(b, t, item);
    ok(`ida e volta ${k} ${kind} ${area} ${item}`, !bad.length && J([b.dmg, b.mend, b.fxs.map(y => [y.k, i.t ? y.t : 0, i.num ? y.n : 0, y.c, y.w || ''])]) === J([a.dmg, a.mend, [[k, i.t ? f.t : 0, i.num ? f.n : 0, f.c, f.w || '']]]) && X.skillText(b, item) === t, [t, b.fxs, bad]); }
  // as cartas que já existem: abrir e salvar pelo texto não muda o que elas fazem
  const defs = Object.values(CARD).filter(c2 => !c2.id.startsWith('__') && c2.kind !== 'terreno');
  for (const c2 of defs) for (const [a0, item] of c2.kind === 'criatura' ? (c2.attacks || []).map(a => [X.normalizeAbil({ name: a.name, kind: a.support ? 'support' : 'attack', lvl: a.lvl, area: a.area, range: a.range, dmg: a.dmg, mend: (a.fx || {}).mend || 0, coin: !!(a.fx || {}).coin, fxs: X.fxsOf(a.fx || {}), note: '' }), false]) : [[X.itemUseOf(c2), true]]) {
    if (!a0) continue; a0.kind = a0.kind || 'attack'; const a = X.toFxs(JSON.parse(J(a0)), item), F = x => J([x.kind, +x.dmg || 0, +x.mend || 0, !!x.coin, x.fxs.map(y => { const i = X.fxInfo(y.k); return [y.k, i.t ? y.t : 0, i.num ? y.n || i.num[1] : 0, y.c || 0, y.w || '']; })]), was = F(a), t = X.skillText(a, item), bad = X.setSkill(a, t, item); nTxt++;
    ok(`carta ${c2.id}`, F(a) === was && !bad.length, [t, was, F(a), bad]); } }

if (fails.length) { console.log(`FALHAS (${fails.length}):\n` + fails.slice(0, 40).join('\n')); process.exitCode = 1; }
else console.log(`efeitos: tudo certo (${X.FX_LIST.length} efeitos, ${nItem} usos em item, ${nAb} em habilidade, ${combos} combinações de Traços, ${nTxt} textos lidos)`);
