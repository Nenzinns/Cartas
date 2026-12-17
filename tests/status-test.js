/* Teste dos efeitos Eletrocutado, Sangrando, Amaldiçoado, Congelado, Espinhos, Abençoado e Vampirismo (js/engine.js).
   Rode com:  node tests/status-test.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON };
vm.createContext(ctx);
const load = f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f });
load('js/data.js'); load('tests/test-cards.js'); load('js/cards-core.js');
vm.runInContext('var CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));', ctx);
load('js/engine.js');
const { E, CARD, buildDeck } = vm.runInContext('({ E, CARD, buildDeck })', ctx);
E.setCards(id => CARD[id]);
const fails = [];
const ok = (name, cond, info) => { if (!cond) fails.push(name + (info !== undefined ? ' ' + JSON.stringify(info) : '')); };

const atk = (o = {}) => ({ name: 'Golpe', lvl: 1, pa: 1, dmg: 10, area: 'single', fx: {}, support: false, range: 'ranged', ...o });
CARD.__a = { id: '__a', kind: 'criatura', name: 'Atacante', type: 'neutro', race: '', cls: '', hp: 60, passives: [], rarity: 1, attacks: [atk(), atk({ name: 'Cura', dmg: 0, support: true, fx: { mend: 10 } })] };
CARD.__f = { id: '__f', kind: 'criatura', name: 'Fogo', type: 'fogo', race: '', cls: '', hp: 60, passives: [], rarity: 1, attacks: [atk()] };
CARD.__d = { id: '__d', kind: 'criatura', name: 'Alvo', type: 'neutro', race: '', cls: '', hp: 60, passives: [], rarity: 1, attacks: [atk()] };
function setup(aId = '__a') {
  const g = E.create({ seed: 5, me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } });
  const put = (w, id, slot) => (g[w].field[slot] = { uid: g.uid++, id, dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 });
  g.me.field = Array(6).fill(null); g.op.field = Array(6).fill(null);
  const a = put('me', aId, 1), b = put('me', '__d', 0), d = put('op', '__d', 1);
  g.cur = 'me'; g.phase = 'main'; g.turn = 5; g.me.acts = 0; g.me.acted = null;
  return { g, a, b, d };
}
const give = (x, k, t = 3, n) => { x.st[k] = t; if (n || E.stPow({ st: { [k]: 1 }, sv: {} }, k)) x.sv[k] = { n: n || 0, c: 0 }; if (!n) delete x.sv[k]; };

// Eletrocutado: perde PV no turno dele, com ou sem Molhado
{ const { g, d } = setup(); give(d, 'eletrocutado'); E.endTurn(g, 'me'); ok('eletrocutado: -4', d.dmg === 4, d.dmg); }
{ const { g, d } = setup(); give(d, 'eletrocutado'); give(d, 'molhado'); E.endTurn(g, 'me'); ok('eletrocutado molhado: -4', d.dmg === 4, d.dmg); }
// Sangrando: perde PV ao usar habilidade (ataque ou suporte)
// (dezembro de 2026: Sangrando saiu; nas partidas antigas vale como Perda de Vida, no começo do turno)
{ const { g, a } = setup(); give(a, 'sangrando'); E.attack(g, 'me', 1, 0, 1); ok('sangrando antigo: não perde ao atacar', a.dmg === 0, a.dmg); }
{ const { g, d } = setup(); give(d, 'sangrando'); E.endTurn(g, 'me'); ok('sangrando antigo: perde 4 no turno', d.dmg === 4, d.dmg); }
// Amaldiçoado: não é curado (cura, Regeneração)
{ const { g, b } = setup(); give(b, 'amaldicoado'); b.dmg = 20; E.attack(g, 'me', 1, 1, 0); ok('amaldiçoado: sem cura', b.dmg === 20, b.dmg); }
{ const { g, d } = setup(); give(d, 'amaldicoado'); give(d, 'regen'); d.dmg = 20; E.endTurn(g, 'me'); ok('amaldiçoado: sem regeneração', d.dmg === 20, d.dmg); }
// Congelado: recarga +1; Fogo e Queimado não tiram o estado
{ const { g, a } = setup(); give(a, 'congelado'); E.attack(g, 'me', 1, 0, 1); ok('congelado: recarga 2', a.cd[0] === 2, a.cd); }
{ const { g, d } = setup('__f'); give(d, 'congelado'); E.attack(g, 'me', 1, 0, 1); ok('congelado: fogo não derrete', E.hasSt(d, 'congelado'), d.st); }
{ const { g, d } = setup(); give(d, 'congelado'); g.me.field[1].id = '__a'; CARD.__a.attacks[2] = atk({ name: 'Brasa', fx: { hit: ['queimado', 2, 5, 0] } });
  E.attack(g, 'me', 1, 2, 1); ok('congelado: queimado não derrete', E.hasSt(d, 'congelado') && E.hasSt(d, 'queimado'), d.st); CARD.__a.attacks.length = 2; }
// Espinhos: quem acerta recebe dano
{ const { g, a, d } = setup(); give(d, 'espinhos'); E.attack(g, 'me', 1, 0, 1); ok('espinhos: -3 no atacante', a.dmg === 3, a.dmg); }
// Refletir 1/n: o alvo leva o resto e quem acertou leva 1/n
{ const { g, a, d } = setup(); give(d, 'espinhos', 3, 2); E.attack(g, 'me', 1, 0, 1); ok('refletir 1/2: 5 e 5', a.dmg === 5 && d.dmg === 5, [a.dmg, d.dmg]); }
// Barreira 1/n: recebe só 1/n do dano
{ const { g, d } = setup(); give(d, 'protegido', 3, 3); E.attack(g, 'me', 1, 0, 1); ok('barreira 1/3: 4 de 10', d.dmg === 4, d.dmg); }
// Provocação: só o próximo ataque
{ const { g, d } = setup(); give(d, 'provocando'); E.attack(g, 'me', 1, 0, 1); ok('provocação: acaba no ataque', !E.hasSt(d, 'provocando'), d.st); }
// Missão de sacrifício: escolhe um personagem seu, que vai para o descarte; não leva o último
{ const { g, a, b } = setup(); CARD.__m = { id: '__m', kind: 'historia', sub: 'missao', name: 'Pacto', hp: 10, mis: { k: 'sacrificar', n: 1 }, rew: [{ k: 'forca', n: 2 }], attacks: [], passives: [] };
  g.me.field[4] = { uid: g.uid++, id: '__m', dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 };
  ok('sacrifício: alvos', JSON.stringify(E.sacTargets(g, 'me', 4)) === '[0,1]', E.sacTargets(g, 'me', 4));
  const r = E.sacrifice(g, 'me', 4, 0);
  ok('sacrifício: conclui a Missão', r.ok && !g.me.field[0] && !g.me.field[4] && g.me.discard.includes(b) && (g.me.rew || []).length === 1, [r.ok, g.me.field.map(x => x && x.id)]);
  ok('sacrifício: sem Missão, nada', !E.sacrifice(g, 'me', 4, 1).ok); }
// Missões não contam no limite de personagens em campo
{ const { g } = setup(); g.turn = 2; const m = { uid: g.uid++, id: '__m', dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 };
  ok('missão fora do limite', E.canPlaceMore(g, 'me', m) && !E.canPlaceMore(g, 'me', { uid: 0, id: '__d' }), E.fieldLimit(g, 'me')); }
// Abençoado: não pega efeito negativo novo, mas pega positivo
{ const { g, d } = setup(); give(d, 'abencoado'); CARD.__a.attacks[2] = atk({ name: 'Veneno', fx: { hit: ['veneno', 2, 4, 0] } });
  E.attack(g, 'me', 1, 2, 1); ok('abençoado: sem veneno', !E.hasSt(d, 'veneno') && d.dmg > 0, [d.st, d.dmg]); CARD.__a.attacks.length = 2; }
// Vampirismo: recupera PV a cada ataque que acerta
{ const { g, a } = setup(); give(a, 'vampirismo'); a.dmg = 10; E.attack(g, 'me', 1, 0, 1); ok('vampirismo: +4', a.dmg === 6, a.dmg); }
// todos os efeitos novos têm nome, ícone e descrição; os com número têm rótulo e texto
['eletrocutado', 'sangrando', 'amaldicoado', 'congelado', 'espinhos', 'abencoado', 'vampirismo'].forEach(k => {
  const s = vm.runInContext(`STATUS.${k}`, ctx); ok('dados: ' + k, s && s.n && s.ic && s.d && (!s.pow || (s.lbl && s.say(3))));
});

if (fails.length) { console.log('FALHOU:\n' + fails.join('\n')); process.exit(1); }
console.log('efeitos novos: tudo certo');
