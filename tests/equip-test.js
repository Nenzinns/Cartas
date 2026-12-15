/* Teste dos Equipamentos (itens que ficam no personagem e dão passivas) em js/engine.js.
   Rode com:  node tests/equip-test.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON };
vm.createContext(ctx);
const load = f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f });
load('js/data.js'); load('tests/test-cards.js'); load('js/cards-core.js');
vm.runInContext('var CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));', ctx);
load('js/engine.js');
const { E, CARD, buildDeck, normalizeDef, customToCard } = vm.runInContext('({ E, CARD, buildDeck, normalizeDef, customToCard })', ctx);
E.setCards(id => CARD[id]);
const fails = [];
const ok = (name, cond, info) => { if (!cond) fails.push(name + (info !== undefined ? ' ' + JSON.stringify(info) : '')); };

const atk = (o = {}) => ({ name: 'Golpe', lvl: 1, pa: 1, dmg: 10, area: 'single', fx: {}, support: false, range: 'ranged', ...o });
CARD.__a = { id: '__a', kind: 'criatura', name: 'Atacante', type: 'neutro', race: '', cls: '', hp: 60, passives: [], rarity: 1, attacks: [atk()] };
CARD.__d = { id: '__d', kind: 'criatura', name: 'Alvo', type: 'neutro', race: '', cls: '', hp: 60, passives: [], rarity: 1, attacks: [atk()] };
// os equipamentos saem do Editor (def) como as cartas oficiais
const eq = (id, slot, pass) => (CARD[id] = customToCard(normalizeDef({ id, kind: 'item', slot, pass, look: { cardTitle: id }, abil: [] })));
eq('__espada', 'arma', [{ k: 'forca', n: 3 }]);
eq('__machado', 'arma', [{ k: 'forca', n: 5 }, { k: 'fragil', n: 2 }]);
eq('__armadura', 'corpo', [{ k: 'couraca', n: 4 }]);
eq('__botas', 'pes', [{ k: 'vigor', n: 2 }]);
function setup() {
  const g = E.create({ seed: 5, me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } });
  const put = (w, id, slot) => (g[w].field[slot] = { uid: g.uid++, id, dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 });
  g.me.field = Array(6).fill(null); g.op.field = Array(6).fill(null);
  const a = put('me', '__a', 1), b = put('me', '__d', 0), d = put('op', '__d', 1), d2 = put('op', '__d', 2);
  g.cur = 'me'; g.phase = 'main'; g.turn = 5; g.me.acts = 0; g.me.acted = null;
  const hand = (w, id) => { g[w].hand.push({ uid: g.uid++, id }); return g[w].hand.length - 1; };
  return { g, a, b, d, d2, hand };
}

ok('cartas: texto e faixa', CARD.__espada.text.includes('Causa +3 de dano') && CARD.__espada.studio.cardClass === 'Equipamento • Arma', [CARD.__espada.text, CARD.__espada.studio.cardClass]);
// equipar: fica no personagem, não vai para o descarte
{ const { g, a, hand } = setup(); const n = g.me.discard.length, r = E.useItem(g, 'me', hand('me', '__espada'), 1);
  ok('equipar: ok', r.ok, r); ok('equipar: no personagem', a.eq && a.eq.arma && a.eq.arma.id === '__espada', a.eq); ok('equipar: sem descarte', g.me.discard.length === n); }
// Força: +3 no dano
{ const { g, d, hand } = setup(); E.useItem(g, 'me', hand('me', '__espada'), 1); E.attack(g, 'me', 1, 0, 1); ok('força: 13 de dano', d.dmg === 13, d.dmg); }
// Armadura no alvo: −4
{ const { g, d, hand } = setup(); g.cur = 'op'; E.useItem(g, 'op', hand('op', '__armadura'), 1); g.cur = 'me'; E.attack(g, 'me', 1, 0, 1); ok('armadura: 6 de dano', d.dmg === 6, d.dmg); }
// Machado: Força 5 e Frágil 2 (recebe +2)
{ const { g, a, d, hand } = setup(); E.useItem(g, 'me', hand('me', '__machado'), 1); E.attack(g, 'me', 1, 0, 1); ok('machado: 15 de dano', d.dmg === 15, d.dmg);
  E.attack(g, 'op', 1, 0, 1); ok('machado: recebe 12', a.dmg === 12, a.dmg); }
// mesma parte: o novo troca o antigo, que vai para o descarte; outra parte soma
{ const { g, a, hand } = setup(); E.useItem(g, 'me', hand('me', '__espada'), 1); const n = g.me.discard.length;
  E.useItem(g, 'me', hand('me', '__machado'), 1); ok('troca: machado na arma', a.eq.arma.id === '__machado'); ok('troca: espada no descarte', g.me.discard.length === n + 1 && g.me.discard[n].id === '__espada');
  E.useItem(g, 'me', hand('me', '__armadura'), 1); ok('outra parte: soma', a.eq.arma && a.eq.corpo, a.eq); }
// Vigor das botas: recupera no começo do turno
{ const { g, a, hand } = setup(); E.useItem(g, 'me', hand('me', '__botas'), 1); a.dmg = 10; E.endTurn(g, 'me'); E.endTurn(g, 'op'); ok('botas: vigor 2', a.dmg === 8, a.dmg); }
// personagem cai: equipamentos para o descarte
{ const { g, d, hand } = setup(); g.cur = 'op'; E.useItem(g, 'op', hand('op', '__armadura'), 1); g.cur = 'me'; d.dmg = 55; const n = g.op.discard.length;
  E.attack(g, 'me', 1, 0, 1); ok('caiu: sai do campo', g.op.field[1] === null); ok('caiu: armadura e personagem no descarte', g.op.discard.length === n + 2 && g.op.discard.some(x => x.id === '__armadura'), g.op.discard.map(x => x.id)); }
// só nos seus personagens
{ const { g, hand } = setup(); const r = E.useItem(g, 'me', hand('me', '__espada'), 7); ok('alvo: só os seus', !r.ok); ok('lado: me', E.itemSide(CARD.__espada) === 'me'); }
// Silenciado (sem passivas) também desliga o equipamento
{ const { g, a, d, hand } = setup(); E.useItem(g, 'me', hand('me', '__espada'), 1); const k = Object.keys(STATUS_ = vm.runInContext('STATUS', ctx)).find(k => STATUS_[k].nopas);
  if (k) { a.st[k] = 2; E.attack(g, 'me', 1, 0, 1); ok('sem passivas: sem força', d.dmg !== 13, d.dmg); } }
// as cartas oficiais: os 8 equipamentos
{ const list = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'cartas', 'itens-1.json'), 'utf8')).cards.map(x => customToCard(normalizeDef(JSON.parse(JSON.stringify(x)))));
  ok('itens-1: 8 equipamentos', list.filter(c => c.equip).length === 8, list.filter(c => c.equip).map(c => c.name)); }

if (fails.length) { console.log('FALHOU:\n- ' + fails.join('\n- ')); process.exit(1); }
console.log('Equipamentos: tudo certo');
