/* Os Traços saíram do Editor: aqui fica o teste de que uma carta feita com eles continua abrindo e jogando igual
   (TRACOS em js/data.js, traitAbil e dropTraits em js/cards-core.js), das regras de combinação C1 a C7, da regra de
   Vida (hpRule em js/forge.js) e das mecânicas novas do motor (js/engine.js). Rode com:  node tests/tracos-test.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON };
vm.createContext(ctx);
const load = f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f });
load('js/data.js'); load('tests/test-cards.js'); load('js/cards-core.js');
vm.runInContext("var REACH_NAMES = { melee: 'Corpo a corpo', mid: 'Meia distância', ranged: 'Distância', item: 'Item' };", ctx);
vm.runInContext('var CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));', ctx);
load('js/engine.js');
// só a parte da regra de Vida do js/forge.js (o resto precisa da página)
const fg = fs.readFileSync(path.join(__dirname, '..', 'js/forge.js'), 'utf8');
vm.runInContext(fg.slice(fg.indexOf('/* Regra da Vida'), fg.indexOf('function ruleHTML(c)')), ctx, { filename: 'js/forge.js' });
const X = vm.runInContext('({ starFits, normalizeAbil, normalizeDef, customToCard, defaultLook, hpRule, grauOf, dmgBase, FX_LIST, fxFits, newFx, traitAbil, TRACOS, E, CARD, buildDeck, fxL, supFace, supOk, abilityLine })', ctx);
const { E, CARD } = X;
E.setCards(id => CARD[id]);
const fails = [];
const ok = (name, cond, info) => { if (!cond) fails.push(name + (info !== undefined ? ' ' + JSON.stringify(info) : '')); };

/* ---------------- montar habilidades com Traços ---------------- */
// tr = [Raça, Classe, Elemento] contando de 1 (como na Matriz de Traços)
const ab = (tr, o = {}) => ({ name: 'Golpe', lvl: 1, range: 'melee', dmg: 15, mend: 9, tr: tr.map(n => n - 1), ...o });
const def = (cls, abil, rarity = 1) => X.normalizeDef({ id: 'u_' + Math.random(), kind: 'criatura', rarity,
  look: { ...X.defaultLook(), cardTitle: 't', hp: '40', cardClass: cls }, abil });
const card = (cls, abil, rarity) => X.customToCard(def(cls, abil, rarity));
const I = (cls) => { const [race, c, type] = cls.split(' • ').map(t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')); return { race, cls: c, type }; };
const T = (cls, a) => X.traitAbil(X.normalizeAbil({ ...a }), I(cls));
{ const d = def('Bestiais • Furtivos • Fogo', [ab([1, 2, 1])]).abil[0]; ok('carta com Traços vira lista de efeitos', !d.tr && d.fxs.map(e => e.k).join() === 'hit:veneno,self:furia,pierce', d); }

ok('175 Traços', ['race', 'cls', 'type'].reduce((v, ax) => v + Object.values(X.TRACOS[ax]).reduce((w, l) => w + l.length, 0), 0) === 182);   // 70 de Raça, 70 de Classe e 42 de Elemento (6 cada, com o Poder do elemento)

// C1: um de cada; os efeitos se somam
{ const a = T('Bestiais • Furtivos • Fogo', ab([1, 2, 1]));
  ok('C1: três Traços sem erro', !a._err.length, a._err);
  ok('C1: Fúria em si, Perfurar e Queimado', a._fx.self[0][0] === 'furia' && a._fx.pierce && a._fx.hit[0][0] === 'queimado', a._fx);
  const c = card('Bestiais • Furtivos • Fogo', [ab([1, 2, 1])]);
  ok('C1: texto da carta', /ignora defesa/i.test(c.attacks[0].text) && /aplica Perda de Vida/.test(c.attacks[0].text) && /ganha Mais dano/.test(c.attacks[0].text), c.attacks[0].text); }
{ const a = T('Abissais • Furtivos • Fogo', ab([2, 10, 1]));   // Exposto (Raça) + Exposto (Classe) + Queimado
  ok('C1: dois efeitos no alvo', a._fx.hit.length === 2 && /aplica Menos escudo.* Perda de Vida −5/.test(card('Abissais • Furtivos • Fogo', [ab([2, 10, 1])]).attacks[0].text), a._fx.hit); }
{ const a = T('Arcanos • Furtivos • Fogo', ab([1, 1, 1]));
  ok('C1: falta Traço', T('Arcanos • Furtivos • Fogo', ab([1, 0, 1]))._err.some(e => /Classe/.test(e)) && !a._err.length); }
// C2: a área é da Classe; Raça/Elemento só aumentam alvo único
{ ok('C2: aumenta alvo único', T('Arcanos • Furtivos • Fogo', ab([8, 1, 1])).area === 'front');
  ok('C2: não muda área da Classe', T('Arcanos • Conjuradores • Fogo', ab([8, 1, 1]))._err.some(e => /área/.test(e)));
  ok('C2: um modificador só', T('Arcanos • Furtivos • Ar', ab([8, 1, 3]))._err.some(e => /área/.test(e)));
  ok('C2: Classe com alcance', T('Arcanos • Furtivos • Fogo', ab([1, 4, 1])).range === 'ranged'); }
// C3: mesmo efeito vira um só com os turnos somados; ação repetida não combina
{ const a = T('Abissais • Furtivos • Eletricidade', ab([2, 10, 3], { trT: [1, 2, 1] }));
  ok('C3: Exposto 1 + 2 + 1 = 4 turnos', a._fx.hit.length === 1 && a._fx.hit[0][1] === 4, a._fx.hit);
  ok('C3: ação repetida', T('Arcanos • Furtivos • Fogo', ab([2, 2, 1]))._err.some(e => /repete/.test(e)));
  ok('C3: Tirar efeitos positivos repetido', T('Arcanos • Furtivos • Vazio', ab([7, 8, 2]))._err.some(e => /repete/.test(e))); }
// C4: no Suporte, cada Traço usa a face de Suporte (bom para o aliado)
{ const a = T('Terrenos • Suporte • Terra', ab([1, 1, 2]));
  ok('C4: Regeneração e Escudo no aliado', !a._err.length && a.kind === 'support' && a._fx.aid.map(e => e[0]).join() === 'regen,escudo' && a._fx.mend === 9, [a._err, a._fx]);
  const n = T('Abissais • Suporte • Terra', ab([2, 1, 2]));   // Deixa Exposto -> Protegido no aliado
  ok('C4: face de Suporte (Exposto vira Protegido)', !n._err.length && n._fx.aid.some(e => e[0] === 'protegido') && !n._fx.hit, [n._err, n._fx]);
  const v = T('Abissais • Suporte • Vazio', ab([9, 1, 1], { lvl: 3 }));   // puxa os negativos + Cura + Abrigado (Bane do campo; o Oculto já é o Vazio 5)
  ok('C4: Abissal Suporte Vazio', !v._err.length && v._fx.act[0][0] === 'absorver' && v._fx.aid[0][0] === 'abrigado' && v._fx.mend === 9, [v._err, v._fx]);
  const w = T('Arcanos • Suporte • Fogo', ab([8, 1, 1]));   // área maior também no Suporte
  ok('C2: área maior no Suporte', !w._err.length && w.area === 'front', [w._err, w.area]);
  ok('C4: todo Traço serve no Suporte', ['race', 'type'].every(ax => Object.values(X.TRACOS[ax]).every(L => L.every(t => X.supOk(X.supFace(t).p))))); 
  const b = T('Elementares • Suporte • Agua', ab([4, 1, 2]));   // Purifica (em si -> no aliado) + cura + cura e purifica
  ok('C4: Limpar vira no aliado e curas somam', b._err.some(e => /repete/.test(e)) && b._fx.mend === 14, [b._err, b._fx]); }
// C5: Ataque pode ser só de efeitos
{ const a = T('Abissais • Conjuradores • Eletricidade', ab([5, 2, 3], { dmg: 0 }));
  ok('C5: só efeitos', !a._err.length && a._fx.hit.length === 3, a._err);
  ok('C5: Traço só de dano precisa de dano', T('Abissais • Conjuradores • Eletricidade', ab([5, 10, 3], { dmg: 0 }))._err.some(e => /só dano/.test(e))); }
// C7: no máximo um controle; o mesmo controle de dois Traços vira um só
{ ok('C7: Atordoado + Isolado', T('Terrenos • Conjuradores • Vazio', ab([4, 7, 1]))._err.some(e => /controle/.test(e)));
  const a = T('Terrenos • Furtivos • Terra', ab([4, 1, 3]));
  ok('C7: Atordoado + Atordoado = 2 turnos', !a._err.length && a._fx.hit[0][0] === 'atordoado' && a._fx.hit[0][1] === 2, [a._err, a._fx]);
  ok('Banir só em alvo único', T('Arcanos • Furtivos • Vazio', ab([8, 1, 1]))._err.some(e => /alvo único/.test(e))); }

// Poder do elemento: +dano do elemento da carta no Ataque, +cura no Suporte
{ const c = card('Bestiais • Furtivos • Fogo', [ab([1, 2, 6])]);
  const ln = X.abilityLine(T('Bestiais • Furtivos • Fogo', ab([1, 2, 6])));
  ok('poder: 18 de dano de Fogo', c.attacks[0].dmg === 18 && /18 de dano de Fogo/.test(ln), [c.attacks[0].dmg, ln]);
  ok('poder: Vida cobra o dano a mais', X.hpRule(c).hp < X.hpRule(card('Bestiais • Furtivos • Fogo', [ab([1, 2, 6], { dmg: 12 })])).hp, X.hpRule(c).hp);
  const s = T('Terrenos • Suporte • Terra', ab([1, 1, 6], { trN: [0, 0, 4] }));
  ok('poder: cura +4 no Suporte', s._fx.mend === 13 && !s._err.length, [s._fx, s._err]);
}

/* ---------------- regra de Vida e grau (dezembro de 2026, cartas/regras.md) ----------------
   Vida base pelas estrelas 40 / 45 / 50 (a raridade não muda a Vida); pé −3 por casa acima de 1;
   alcance corpo a corpo 0, meia distância −6, distância −9; dano −1 a cada 3, cura −1 por ponto, bônus −1 a cada 3.
   Grau escolhido no Editor (lvl); dano base pelo grau 6 / 9 / 12, e o dano a mais do grau não custa Vida.
   Área: fila e linha de frente −6, todos −9, em qualquer grau. Só a habilidade mais cara conta. */
const G1 = (o = {}) => ({ name: 'G', kind: 'attack', area: 'single', range: 'melee', dmg: 15, fxs: [], ...o });
const grau = o => X.grauOf(X.normalizeAbil(G1(o)));
const R = (o, rar, more = [], mov) => { const a = G1(o), d = def('Fauna • Artífices • Fogo', [{ ...a, lvl: X.grauOf(X.normalizeAbil(G1(o))) }, ...more], rar); if (mov) d.mov = mov;
  return X.hpRule(X.customToCard(d)).hp; };
const V = (name, got, want) => ok('vida: ' + name, got === want, got);
V('grau: sem escolher é 1', grau(), 1);
V('grau: a área não muda o grau', grau({ area: 'all' }), 1);
V('grau: o escolhido vale', grau({ area: 'line', lvl: 3 }), 3);
V('grau: Silenciado sozinho exige 2', grau({ dmg: 0, fxs: [{ k: 'hit:atordoado', t: 1 }] }), 2);
V('grau: Banir exige 3', grau({ fxs: [{ k: 'act:banir' }] }), 3);
V('15 de dano corpo a corpo: 40 − 5', R(), 35);
V('a raridade não muda a Vida', R({}, 4), 35);
const RS = (star, mov) => { const d = def('Fauna • Artífices • Fogo', [{ ...G1(), lvl: 1 }]); d.star = star; if (mov) d.mov = mov; return X.hpRule(X.customToCard(d)).hp; };
V('2 estrelas: 45 − 5', RS(2), 40);
V('3 estrelas: 50 − 5', RS(3), 45);
V('pé 3: 40 − 5 − 6', RS(1, 3), 29);
V('pé 1 não custa', RS(1, 1), 35);
// habilidades pelas estrelas
{ const B = { ...G1(), dmg: 6 }, Ef = { ...G1(), dmg: 6, fxs: [{ k: 'hit:veneno', t: 2 }] }, L2 = { ...G1(), area: 'line', dmg: 6, lvl: 2 }, L2e = { ...L2, fxs: [{ k: 'hit:veneno', t: 2 }] }, A3 = { ...G1(), area: 'all', dmg: 6, lvl: 3 };
  const F = (star, abil) => { const d = def('Fauna • Artífices • Fogo', abil); d.star = star; return X.starFits(X.normalizeDef(d)); };
  ok('estrelas: 1 = básico de grau 1', F(1, [B]) && !F(1, [Ef]) && !F(1, [L2]) && !F(1, [B, B]));
  ok('estrelas: 2 = grau 1 com efeito', F(2, [Ef]) && !F(2, [B]));
  ok('estrelas: 2 = básico + grau 2', F(2, [L2, B]) && F(2, [B, L2e]) && !F(2, [Ef, L2]));
  ok('estrelas: 3 = grau 1 e grau 2 com efeito', F(3, [L2e, Ef]) && !F(3, [Ef, L2]));
  ok('estrelas: 3 = grau 1 com efeito, grau 2 e grau 3', F(3, [Ef, L2, A3]) && !F(3, [B, L2, A3])); }
V('6 de dano à distância em todos, grau 1: 40 − 9 − 2 − 9', R({ area: 'all', range: 'ranged', dmg: 6 }), 20);
V('12 de dano à distância em todos, grau 3: 40 − 9 − 2 − 9', R({ area: 'all', range: 'ranged', dmg: 12, lvl: 3 }), 20);
V('área igual em todo grau: fila −6, linha de frente −6, todos −9', ['line', 'front', 'all'].map(ar => [1, 2, 3].map(l => R({ area: ar, dmg: 3 + 3 * l, lvl: l })).join()).join(' '), '32,32,32 32,32,32 29,29,29');
V('dano base do grau não custa: 6 no grau 1, 9 no grau 2, 12 no grau 3', [1, 2, 3].map(l => R({ dmg: 3 + 3 * l, lvl: l })).join(), '38,38,38');
V('dano acima da base do grau custa: 15 no grau 2', R({ dmg: 15, lvl: 2 }), 36);
V('6 de dano a meia distância: 40 − 6 − 2', R({ range: 'mid', dmg: 6 }), 32);
V('cura 3: 40 − 3', R({ kind: 'support', dmg: 0, mend: 3 }), 37);
V('cura 3 em todos, grau 3: 40 − 3 − 9', R({ kind: 'support', area: 'all', dmg: 0, mend: 3, lvl: 3 }), 28);
V('Fúria +3 em si: 40 − 2 − 1', R({ dmg: 6, fxs: [{ k: 'self:furia', t: 2 }] }), 37);
V('Fúria +6 em si: 40 − 2 − 2', R({ dmg: 6, fxs: [{ k: 'self:furia', t: 2, n: 6 }] }), 36);
V('um Movimento antigo na carta não desconta Vida', R({ dmg: 6 }, 1, [], 'realeza'), 38);
V('a segunda habilidade não custa nada', R({ dmg: 18 }, 2, [G1({ name: 'B', dmg: 6, lvl: 1 })]), R({ dmg: 18 }, 2));
{ const c = card('Fauna • Artífices • Fogo', [G1({ lvl: 1 })]); c.passives = [{ k: 'lider', n: 3 }]; V('Liderança 3: tabela antiga × 0,4 (36 → 14,4)', X.hpRule(c).hp, 21); }
V('Envenenado 2 turnos: tabela antiga × 0,4 (12 → 4,8)', R({ dmg: 6, fxs: [{ k: 'hit:veneno', t: 2 }] }), 33);
ok('ataque base 6 / 9 / 12 pelo grau, em qualquer área e alcance', ['single', 'line', 'front', 'all'].every(ar => [1, 2, 3].every(l => ['melee', 'mid', 'ranged'].every(r => X.dmgBase(ar, l, r) === 3 + 3 * l))));
ok('todo efeito tem um custo finito', X.FX_LIST.every(k => ['attack', 'support'].every(kind => !X.fxFits(k, kind, 'single', false) || Number.isFinite(R({ kind, dmg: kind === 'attack' ? 15 : 0, fxs: [X.newFx(k)] })))));

/* ---------------- mecânicas novas no motor ---------------- */
const atk = (o = {}) => ({ name: 'Golpe', lvl: 1, pa: 1, dmg: 10, area: 'single', fx: {}, support: false, range: 'melee', ...o });
const mk = (id, attacks, hp = 60) => { CARD[id] = { id, kind: 'criatura', name: id, type: 'neutro', race: '', cls: '', hp, passives: [], rarity: 1, attacks }; };
mk('__d', [atk()]);
function setup(attacks) {
  mk('__a', attacks);
  const g = E.create({ seed: 7, me: { ids: X.buildDeck('fogo') }, op: { ids: X.buildDeck('agua') } });
  const put = (w, id, slot) => (g[w].field[slot] = { uid: g.uid++, id, dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 });
  g.me.field = Array(6).fill(null); g.op.field = Array(6).fill(null);
  const a = put('me', '__a', 1), b = put('me', '__d', 0), d = put('op', '__d', 1);
  g.cur = 'me'; g.phase = 'main'; g.turn = 5; g.me.acts = 0; g.me.acted = null;
  return { g, a, b, d, put };
}
const give = (x, k, t = 3, n) => { x.st[k] = t; if (n) x.sv[k] = { n, c: 0 }; };

{ const { g, d } = setup([atk()]); give(d, 'esquivo'); E.attack(g, 'me', 1, 0, 1); ok('esquivo: erra e acaba', d.dmg === 0 && !E.hasSt(d, 'esquivo'), [d.dmg, d.st]); }
{ const { g, d } = setup([atk()]); give(d, 'inabalavel'); d.dmg = 55; E.attack(g, 'me', 1, 0, 1); ok('inabalável: fica com 1 PV', E.hpLeft(d) === 1 && g.op.field[1] === d, E.hpLeft(d)); }
{ const { g, d } = setup([atk()]); give(d, 'absorcao', 3, 4); E.attack(g, 'me', 1, 0, 1); ok('absorção: 10 − 4', d.dmg === 6, d.dmg); }
{ const { g, d } = setup([atk({ dmg: 6 })]); give(d, 'escudo', 3, 6); const { a } = { a: g.me.field[1] }; give(a, 'afiado'); E.attack(g, 'me', 1, 0, 1); ok('afiado: ignora Escudo', d.dmg === 6, d.dmg); }
{ const { g, a, d, put } = setup([atk({ range: 'ranged' })]); const e = put('op', '__d', 4); give(a, 'ampliado'); E.attack(g, 'me', 1, 0, 1);
  ok('ampliado: atinge a fila e acaba', d.dmg === 10 && e.dmg === 10 && !E.hasSt(a, 'ampliado'), [d.dmg, e.dmg]); }
{ const { g, d } = setup([atk({ range: 'ranged' }), atk()]); give(d, 'abrigado');
  ok('abrigado: à distância não mira', !(E.clickTargets(g, 'me', 1, 0) || []).includes(1) && E.clickTargets(g, 'me', 1, 1).includes(1)); }
{ const { d } = setup([atk()]); give(d, 'rastreado'); ok('rastreado: não fica Oculto', !E.immune(d, 'veneno') && E.immune(d, 'oculto')); }
{ let miss = 0; for (let i = 0; i < 30; i++) { const { g, a, d } = setup([atk()]); g.rng = i * 7919; give(a, 'desorientado'); E.attack(g, 'me', 1, 0, 1); if (!d.dmg) miss++; }
  ok('desorientado: às vezes erra', miss > 3 && miss < 27, miss); }
{ const { g, d } = setup([atk({ fx: { act: ['empurrar'] } })]); E.attack(g, 'me', 1, 0, 1); ok('empurrar: vai para trás', g.op.field[4] === d && !g.op.field[1]); }
{ const { g, d } = setup([atk({ fx: { act: ['empurrar'] } })]); give(d, 'firme'); E.attack(g, 'me', 1, 0, 1); ok('firme: não sai', g.op.field[1] === d); }
{ const { g, a } = setup([atk({ fx: { act: ['fileira'] } })]); E.attack(g, 'me', 1, 0, 1); ok('fileira: vai para trás', g.me.field[4] === a && !g.me.field[1]); }
{ const { g, a, put } = setup([atk({ fx: { act: ['fileira'] } })]); const y = put('me', '__d', 4); E.attack(g, 'me', 1, 0, 1); ok('fileira: troca com o aliado', g.me.field[4] === a && g.me.field[1] === y); }
{ const { g, d } = setup([atk({ dmg: 0, fx: { act: ['ferir', 6] } })]); E.attack(g, 'me', 1, 0, 1); ok('ferir: Vida máxima 54', E.hpMax(d) === 54 && E.hpLeft(d) === 54, [E.hpMax(d), E.hpLeft(d)]); }
{ const { g, d } = setup([atk({ dmg: 0, fx: { act: ['ferir', 6] } })]); d.dmg = 20; E.attack(g, 'me', 1, 0, 1); ok('ferir: ferido mantém a Vida', E.hpLeft(d) === 40 && E.hpMax(d) === 54, E.hpLeft(d)); }
{ const { g, a, d } = setup([atk({ fx: { act: ['transferir'] } })]); give(a, 'veneno', 2); E.attack(g, 'me', 1, 0, 1); ok('transferir: veneno passa', E.hasSt(d, 'veneno') && !E.hasSt(a, 'veneno')); }
{ const { g, a, b } = setup([atk({ dmg: 0, support: true, fx: { act: ['igualar'] } })]); b.dmg = 40; E.attack(g, 'me', 1, 0, 0); ok('igualar: 40 e 40', E.hpLeft(a) === 40 && E.hpLeft(b) === 40, [E.hpLeft(a), E.hpLeft(b)]); }
{ const { g, d, put } = setup([atk({ fx: { act: ['revelar'] } })]); const h = put('op', '__d', 2); give(h, 'oculto'); E.attack(g, 'me', 1, 0, 1); ok('revelar: tira Oculto', !E.hasSt(h, 'oculto')); }
{ const { g, b } = setup([atk({ dmg: 0, support: true, fx: { act: ['armadilha', 9] } })]); E.attack(g, 'me', 1, 0, 0);
  g.cur = 'op'; g.turn = 6; const inst = { uid: g.uid++, id: '__d', dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 }; g.op.hand = [inst];
  const r = E.place(g, 'op', 0, 0); ok('armadilha: quem entra recebe 9', r.ok && inst.dmg === 9 && !g.me.trap, [r.why, inst.dmg]); }
{ const { g, a, b } = setup([atk({ dmg: 0, support: true, fx: { act: ['absorver'] } })]); b.st.veneno = 2; E.attack(g, 'me', 1, 0, 0); ok('absorver: puxa o Veneno do aliado', E.hasSt(a, 'veneno') && !E.hasSt(b, 'veneno')); }
{ const { g, a } = setup([atk({ fx: { act: ['recarregarSi'] } }), atk()]); a.cd = { 1: 2 }; E.attack(g, 'me', 1, 0, 1); ok('recarregar em si: só as outras', !a.cd[1] && a.cd[0] === 1, a.cd); }
{ const { g } = setup([atk({ fx: { act: ['energiaSi'] } }), atk()]); E.attack(g, 'me', 1, 0, 1); ok('mais uma habilidade em si: não passa a vez', g.cur === 'me' && E.canAttack(g, 'me', 1, 1)); }
{ const { g, a, b } = setup([atk({ dmg: 0, support: true, fx: { mend: 9, act: ['sacrificio', 5] } })]); b.dmg = 20; E.attack(g, 'me', 1, 0, 0); ok('sacrifício: perde 5', a.dmg === 5 && b.dmg === 11, [a.dmg, b.dmg]); }
{ const { g, d } = setup([atk({ fx: { cond: ['ferido', 6] } })]); d.dmg = 40; E.attack(g, 'me', 1, 0, 1); ok('condição ferido: +6', d.dmg === 56, d.dmg); }
{ const { g, d } = setup([atk({ fx: { cond: ['ferido', 6] } })]); E.attack(g, 'me', 1, 0, 1); ok('condição ferido: inteiro sem bônus', d.dmg === 10, d.dmg); }
{ const { g, a, d } = setup([atk({ fx: { cond: ['estreia', 6] } })]); E.attack(g, 'me', 1, 0, 1); const first = d.dmg; a.cd = {}; a.used = []; g.cur = 'me'; g.phase = 'main'; g.me.acts = 0; g.me.acted = null;
  E.attack(g, 'me', 1, 0, 1); ok('condição estreia: só na primeira', first === 16 && d.dmg === 26, [first, d.dmg]); }
{ const { g, d, put } = setup([atk({ fx: { notaunt: true } }), atk()]); const tz = put('op', '__d', 0); give(tz, 'provocando');
  ok('ignora Provocando', E.clickTargets(g, 'me', 1, 0).includes(1) && !E.clickTargets(g, 'me', 1, 1).includes(1)); }
{ const { g, d } = setup([atk({ fx: { hit: [['exposto', 1], ['queimado', 1]] } })]); E.attack(g, 'me', 1, 0, 1); ok('lista: dois efeitos no alvo', E.hasSt(d, 'exposto') && E.hasSt(d, 'queimado')); }
{ const { g, d } = setup([atk({ fx: { act: [['dissipar'], ['empurrar']] } })]); give(d, 'furia', 2); E.attack(g, 'me', 1, 0, 1); ok('lista: duas ações', !E.hasSt(d, 'furia') && g.op.field[4] === d); }

if (fails.length) { console.log('FALHAS:\n' + fails.join('\n')); process.exitCode = 1; } else console.log('traços: tudo certo');
