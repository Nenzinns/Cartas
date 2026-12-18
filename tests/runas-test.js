/* Teste das Runas (cartas de item que ficam no personagem e dão um bônus) em js/engine.js.
   Rode com:  node tests/runas-test.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON };
vm.createContext(ctx);
const load = f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f });
load('js/data.js'); load('tests/test-cards.js'); load('js/cards-core.js');
vm.runInContext('var CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));', ctx);
load('js/engine.js');
const { E, CARD, buildDeck, normalizeDef, customToCard, runeName } = vm.runInContext('({ E, CARD, buildDeck, normalizeDef, customToCard, runeName })', ctx);
E.setCards(id => CARD[id]);
const fails = [];
const ok = (name, cond, info) => { if (!cond) fails.push(name + (info !== undefined ? ' ' + JSON.stringify(info) : '')); };

const atk = (o = {}) => ({ name: 'Golpe', lvl: 1, pa: 1, dmg: 10, area: 'single', fx: {}, support: false, range: 'ranged', ...o });
CARD.__a = { id: '__a', kind: 'criatura', name: 'Atacante', type: 'neutro', race: '', cls: '', hp: 60, passives: [], rarity: 1, attacks: [atk()] };
CARD.__d = { id: '__d', kind: 'criatura', name: 'Alvo', type: 'neutro', race: '', cls: '', hp: 60, passives: [], rarity: 1, attacks: [atk()] };
// as Runas saem do Editor (def) como as cartas oficiais
const rune = (id, k, n, slot = 'runa') => (CARD[id] = customToCard(normalizeDef({ id, kind: 'item', slot, pass: [{ k, n }], look: { cardTitle: id }, abil: [] })));
rune('__atq', 'forca', 3); rune('__atq5', 'forca', 5); rune('__def', 'couraca', 4); rune('__vida', 'vidaMax', 10); rune('__cura', 'vigor', 2);
rune('__velha', 'forca', 2, 'arma');   // Equipamento antigo: vira Runa
function setup() {
  const g = E.create({ seed: 5, me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } });
  const put = (w, id, slot) => (g[w].field[slot] = { uid: g.uid++, id, dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 });
  g.me.field = Array(6).fill(null); g.op.field = Array(6).fill(null);
  const a = put('me', '__a', 1), b = put('me', '__d', 0), d = put('op', '__d', 1), d2 = put('op', '__d', 2);
  g.cur = 'me'; g.phase = 'main'; g.turn = 5; g.me.acts = 0; g.me.acted = null;
  const hand = (w, id) => { g[w].hand.push({ uid: g.uid++, id }); return g[w].hand.length - 1; };
  return { g, a, b, d, d2, hand };
}


ok('cartas: texto e faixa', CARD.__atq.text === 'Causa +3 de dano.' && CARD.__atq.studio.cardClass === 'Runa • Ataque', [CARD.__atq.text, CARD.__atq.studio.cardClass]);
ok('cartas: Vida', CARD.__vida.text.includes('+10 de Vida máxima') && CARD.__vida.studio.cardClass === 'Runa • Vida', [CARD.__vida.text, CARD.__vida.studio.cardClass]);
{ const c = customToCard(normalizeDef({ id: '__pocao', kind: 'item', effect: 'heal', effN: 20, look: { cardTitle: 'Poção' }, abil: [] }));
  ok('consumível continua', !c.equip && c.use && c.studio.cardClass === 'Consumível', c.studio.cardClass); }
ok('cartas: equipamento antigo vira Runa', CARD.__velha.equip.slot === 'runa' && CARD.__velha.equip.pass.length === 1, CARD.__velha.equip);
// equipar: fica no personagem, não vai para o descarte
{ const { g, a, hand } = setup(); const n = g.me.discard.length, r = E.useItem(g, 'me', hand('me', '__atq'), 1);
  ok('equipar: ok', r.ok, r); ok('equipar: no personagem', E.eqOf(a).length === 1 && E.eqOf(a)[0].id === '__atq', a.eq); ok('equipar: sem descarte', g.me.discard.length === n); }
// Ataque: +3 no dano
{ const { g, d, hand } = setup(); E.useItem(g, 'me', hand('me', '__atq'), 1); E.attack(g, 'me', 1, 0, 1); ok('ataque: 13 de dano', d.dmg === 13, d.dmg); }
// Defesa no alvo: −4
{ const { g, d, hand } = setup(); g.cur = 'op'; E.useItem(g, 'op', hand('op', '__def'), 1); g.cur = 'me'; E.attack(g, 'me', 1, 0, 1); ok('defesa: 6 de dano', d.dmg === 6, d.dmg); }
// Vida: +10 de Vida máxima (e de Vida atual)
{ const { g, a, hand } = setup(); a.dmg = 5; E.useItem(g, 'me', hand('me', '__vida'), 1);
  ok('vida: máxima 70', E.hpMax(a) === 70, E.hpMax(a)); ok('vida: atual 65', E.hpLeft(a) === 65, E.hpLeft(a)); }
// Cura: recupera no começo do turno
{ const { g, a, hand } = setup(); E.useItem(g, 'me', hand('me', '__cura'), 1); a.dmg = 10; E.endTurn(g, 'me'); E.endTurn(g, 'op'); ok('cura: 2 por turno', a.dmg === 8, a.dmg); }
// uma Runa por personagem: a nova troca a antiga, que vai para o descarte
{ const { g, a, d, hand } = setup(); E.useItem(g, 'me', hand('me', '__atq'), 1); const n = g.me.discard.length;
  E.useItem(g, 'me', hand('me', '__def'), 1); ok('troca: só a nova', E.eqOf(a).length === 1 && E.eqOf(a)[0].id === '__def', a.eq);
  ok('troca: antiga no descarte', g.me.discard.length === n + 1 && g.me.discard[n].id === '__atq');
  E.attack(g, 'me', 1, 0, 1); ok('troca: sem o ataque antigo', d.dmg === 10, d.dmg); }
// trocar a Runa de Vida não derruba ninguém
{ const { g, a, hand } = setup(); E.useItem(g, 'me', hand('me', '__vida'), 1); a.dmg = 65; E.useItem(g, 'me', hand('me', '__atq'), 1);
  ok('troca de Vida: fica com 1', E.hpLeft(a) === 1, E.hpLeft(a)); }
// personagem cai: a Runa vai para o descarte
{ const { g, d, hand } = setup(); g.cur = 'op'; E.useItem(g, 'op', hand('op', '__def'), 1); g.cur = 'me'; d.dmg = 55; const n = g.op.discard.length;
  E.attack(g, 'me', 1, 0, 1); ok('caiu: sai do campo', g.op.field[1] === null); ok('caiu: Runa e personagem no descarte', g.op.discard.length === n + 2 && g.op.discard.some(x => x.id === '__def'), g.op.discard.map(x => x.id)); }
// só nos seus personagens
{ const { g, hand } = setup(); const r = E.useItem(g, 'me', hand('me', '__atq'), 7); ok('alvo: só os seus', !r.ok); ok('lado: me', E.itemSide(CARD.__atq) === 'me'); }
// sem passivas: perde o Ataque, mas não a Vida a mais
{ const { g, a, d, hand } = setup(); const S = vm.runInContext('STATUS', ctx), k = Object.keys(S).find(k => S[k].nopas);
  E.useItem(g, 'me', hand('me', '__atq'), 1); a.st[k] = 2; E.attack(g, 'op', 1, 0, 1); a.st = {};
  const { g: g2, a: a2, hand: h2 } = setup(); E.useItem(g2, 'me', h2('me', '__vida'), 1); a2.st[k] = 2; ok('sem passivas: Vida fica', E.hpMax(a2) === 70, E.hpMax(a2));
  a2.st = {}; const { g: g3, a: a3, d: d3, hand: h3 } = setup(); E.useItem(g3, 'me', h3('me', '__atq'), 1); a3.st[k] = 2; g3.me.acts = 0;
  const r = E.attack(g3, 'me', 1, 0, 1); ok('sem passivas: sem ataque', !r.ok || d3.dmg !== 13, d3.dmg); }
// Sombra: Invisibilidade no fim do 2º turno seguido sem atacar; some no turno dele; atacar zera a contagem
rune('__sombra', 'sombra', 2);
{ const { g, a, hand } = setup(); E.useItem(g, 'me', hand('me', '__sombra'), 1);
  const round = () => { E.endTurn(g, 'me'); const inv = E.hasSt(a, 'oculto'); E.endTurn(g, 'op'); return inv; };
  ok('sombra: 1 turno, visível', !round()); ok('sombra: 2 turnos, invisível', round()); ok('sombra: some no turno dele', !E.hasSt(a, 'oculto'));
  ok('sombra: continua sem atacar', round());
  g.me.acts = 0; g.me.acted = null; const r = E.attack(g, 'me', 1, 0, 1); ok('sombra: ataque ok', r.ok, r);
  ok('sombra: atacou, visível', !round()); ok('sombra: 1 turno depois, visível', !round()); ok('sombra: 2 turnos depois, invisível', round()); }
ok('sombra: texto', CARD.__sombra.text === 'Após 2 turnos sem atacar: ganha Invisibilidade até voltar a atacar.', CARD.__sombra.text);
// etiquetas: Quando + Efeito
const tagRune = (id, tags) => (CARD[id] = customToCard(normalizeDef({ id, kind: 'item', slot: 'runa', pass: tags, look: { cardTitle: id }, abil: [] })));
tagRune('__veneno', [{ q: 'atacar', k: 'hit', s: 'veneno', n: 4, t: 2 }]);
tagRune('__espinho', [{ q: 'atacado', k: 'dano', n: 5 }, { q: 'atacado', k: 'hit', s: 'fraco', t: 1 }]);
tagRune('__guarda', [{ q: 'inicio', k: 'self', s: 'protegido', t: 1 }]);
tagRune('__legado', [{ q: 'cair', k: 'compra', n: 2 }]);
tagRune('__tres', [{ q: 'sempre', k: 'forca', n: 1 }, { q: 'sempre', k: 'couraca', n: 1 }, { q: 'sempre', k: 'vigor', n: 1 }]);
tagRune('__errada', [{ q: 'sempre', k: 'hit', s: 'veneno' }]);
ok('etiquetas: texto', CARD.__veneno.text === 'Ao atacar: aplica Perda de Vida por 2 turnos no alvo.', CARD.__veneno.text);
ok('etiquetas: no máximo 2', CARD.__tres.equip.pass.length === 2, CARD.__tres.equip.pass);
ok('etiquetas: efeito que não combina com o Quando vira o primeiro que combina', CARD.__errada.equip.pass[0].k === 'forca', CARD.__errada.equip.pass);
{ const { g, d, hand } = setup(); E.useItem(g, 'me', hand('me', '__veneno'), 1); E.attack(g, 'me', 1, 0, 1); ok('ao atacar: veneno no alvo', E.hasSt(d, 'veneno'), d.st); }
{ const { g, a, d, hand } = setup(); g.cur = 'op'; E.useItem(g, 'op', hand('op', '__espinho'), 1); g.cur = 'me'; E.attack(g, 'me', 1, 0, 1);
  ok('ao ser atacado: dano de volta', a.dmg === 5, a.dmg); ok('ao ser atacado: estado em quem atacou', E.hasSt(a, 'fraco'), a.st); }
{ const { g, a, hand } = setup(); E.useItem(g, 'me', hand('me', '__guarda'), 1); E.endTurn(g, 'me'); E.endTurn(g, 'op');
  ok('no início do turno: Barreira', E.hasSt(a, 'protegido'), a.st); }
{ const { g, d, hand } = setup(); g.cur = 'op'; E.useItem(g, 'op', hand('op', '__legado'), 1); g.cur = 'me'; d.dmg = 55; const n = g.op.hand.length;
  E.attack(g, 'me', 1, 0, 1); ok('ao cair: compra 2 (+1 do turno dele)', g.op.hand.length === n + 3, [n, g.op.hand.length]); }
// o texto da Runa (Editor): toda etiqueta possível é lida de volta igual; frases erradas ficam em bad
{ const X = vm.runInContext('({ parseRune, runeText, normalizeTag, RUNE_Q, RUNE_FX, STATUS_KEYS, STATUS })', ctx); let n = 0, bad = [];
  for (const q in X.RUNE_Q) for (const k of X.RUNE_Q[q].fx) (X.RUNE_FX[k].st ? X.STATUS_KEYS.filter(s => !X.STATUS[s].neg === (X.RUNE_FX[k].st === 'pos')) : [null]).forEach(st => {
    const tg = X.normalizeTag({ q, k, s: st, n: 7, t: 2, qn: 3 }), r = X.parseRune(X.runeText(tg)); n++;
    if (r.bad.length || JSON.stringify(r.tags[0]) !== JSON.stringify(tg)) bad.push(X.runeText(tg)); });
  ok(`texto: ${n} etiquetas lidas de volta`, !bad.length, bad.slice(0, 3));
  const r = X.parseRune('Ao cair: causa +2 de dano. Ao atacar: ganha Silenciado. Blá blá.');
  ok('texto: erros', r.tags.length === 0 && r.bad.length === 3, r.bad.map(b => b.why)); }
// as cartas oficiais: as Runas
{ const list = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'cartas', 'runas-1.json'), 'utf8')).cards.map(x => customToCard(normalizeDef(JSON.parse(JSON.stringify(x)))));
  ok('runas-1: 5 Runas', list.length === 5 && list.every(c => c.equip && c.equip.slot === 'runa'), list.map(c => c.name));
  ok('runas-1: um de cada modelo', ['Ataque', 'Defesa', 'Vida', 'Cura', 'Sombra'].every(n => list.some(c => runeName(c.equip.pass) === n)), list.map(c => runeName(c.equip.pass)));
  ok('runas-1: Manto das Sombras', list.some(c => c.id === 'u_mantodassombras' && c.equip.pass[0].q === 'calmo' && c.rarity === 3)); }

{ const list = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'cartas', 'itens-1.json'), 'utf8')).cards.map(x => customToCard(normalizeDef(JSON.parse(JSON.stringify(x)))));
  ok('itens-1: 14 Consumíveis, sem Equipamento', list.length === 14 && list.every(c => !c.equip && c.use), list.filter(c => c.equip).map(c => c.name)); }

if (fails.length) { console.log('FALHOU:\n- ' + fails.join('\n- ')); process.exit(1); }
console.log('Runas: tudo certo');
