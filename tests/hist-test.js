/* Teste das cartas de História (missão e recompensa) em js/engine.js.
   Rode com:  node tests/hist-test.js */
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
const ch = (id, type, race) => (CARD[id] = { id, kind: 'criatura', name: id, type, race: race || '', cls: '', hp: 60, passives: [], rarity: 1, attacks: [atk()] });
ch('__a', 'fogo'); ch('__d', 'agua'); ch('__p', 'planta', 'bestiais');
const hist = (id, mis, rew) => (CARD[id] = customToCard(normalizeDef({ id, kind: 'historia', hist: { mis, rew }, look: { cardTitle: id }, abil: [] })));
CARD.__ter = { id: '__ter', kind: 'terreno', name: 'Mapa', hp: 20, aura: null, text: '' };
CARD.__pot = customToCard(normalizeDef({ id: '__pot', kind: 'item', effect: 'heal', effN: 20, look: { cardTitle: 'Poção' }, abil: [] }));
CARD.__esp = customToCard(normalizeDef({ id: '__esp', kind: 'item', slot: 'arma', pass: [{ k: 'forca', n: 3 }], look: { cardTitle: 'Espada' }, abil: [] }));
function setup() {
  const g = E.create({ seed: 5, me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } });
  const put = (w, id, slot) => (g[w].field[slot] = { uid: g.uid++, id, dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 });
  g.me.field = Array(6).fill(null); g.op.field = Array(6).fill(null);
  const a = put('me', '__a', 1), d = put('op', '__d', 1); put('op', '__d', 4);
  g.cur = 'me'; g.phase = 'main'; g.turn = 5; g.me.acts = 0; g.me.acted = null;
  const hand = (w, id) => { g[w].hand.push({ uid: g.uid++, id }); return g[w].hand.length - 1; };
  const play = id => E.playHist(g, 'me', hand('me', id));
  return { g, a, d, put, hand, play };
}
const H = g => E.histOf(g.me);

// texto e faixa
hist('__h1', { k: 'derrotar', n: 1 }, [{ k: 'forca', n: 2 }]);
ok('texto', CARD.__h1.text.includes('Derrote 1 personagem') && CARD.__h1.studio.cardClass === 'História', [CARD.__h1.text, CARD.__h1.studio.cardClass]);
// derrotar 1: a recompensa (Força +2) vale para quem está em campo
{ const { g, a, d, play } = setup(); const r = play('__h1'); ok('jogar: ok', r.ok, r); ok('jogar: grátis (não passa a vez)', g.cur === 'me');
  d.dmg = 55; E.attack(g, 'me', 1, 0, 1); ok('derrotar: concluída', H(g).done, H(g));
  const d2 = g.op.field[4];
  g.cur = 'me'; g.me.acts = 0; a.cd = {}; a.fd = 0; a.used = []; E.attack(g, 'me', 1, 0, 4); ok('força +2 da recompensa', d2.dmg === 12, d2.dmg); }
// trocar de História: perde a recompensa
{ const { g, a, d, play } = setup(); play('__h1'); d.dmg = 55; E.attack(g, 'me', 1, 0, 1); g.cur = 'me';
  hist('__h2', { k: 'cura', n: 99 }, [{ k: 'vigor', n: 2 }]); play('__h2');
  ok('troca: antiga no descarte', g.me.discard.some(x => x.id === '__h1')); ok('troca: sem a força', !(a.hb && a.hb.length), a.hb); }
// perder: personagem seu Bestial derrotado
hist('__h3', { k: 'perder', n: 1, w: 'race:bestiais' }, [{ k: 'couraca', n: 2 }]);
{ const { g, put, play } = setup(); play('__h3'); const p = put('me', '__p', 2); p.dmg = 55; E.endTurn(g, 'me');
  g.cur = 'op'; g.op.acts = 0; E.attack(g, 'op', 1, 0, 2); ok('perder: concluída', H(g).done, H(g)); }
// dano com Fogo
hist('__h4', { k: 'dano', n: 10, w: 'type:fogo' }, [{ k: 'compra', n: 1 }]);
{ const { g, play } = setup(); play('__h4'); E.attack(g, 'me', 1, 0, 1); ok('dano fogo: concluída', H(g).done, H(g));
  const n = g.me.hand.length; E.endTurn(g, 'op' === g.cur ? 'op' : 'me'); g.cur === 'op' && E.endTurn(g, 'op'); ok('compra +1', g.me.hand.length === n + 2, [n, g.me.hand.length]); }
// cura
hist('__h5', { k: 'cura', n: 10 }, [{ k: 'vidaMax', n: 5 }]);
{ const { g, a, hand, play } = setup(); play('__h5'); a.dmg = 30; E.useItem(g, 'me', hand('me', '__pot'), 1);
  ok('cura: concluída', H(g).done, H(g)); ok('vida máxima +5', E.hpMax(a) === 65, E.hpMax(a)); }
// equipar e consumir
hist('__h6', { k: 'equipar', n: 1 }, [{ k: 'forca', n: 1 }]);
{ const { g, hand, play } = setup(); play('__h6'); E.useItem(g, 'me', hand('me', '__esp'), 1); ok('equipar: concluída', H(g).done, H(g)); }
// campo, elementos
hist('__h7', { k: 'elementos', n: 2 }, [{ k: 'campo', n: 1 }]);
{ const { g, put, play } = setup(); play('__h7'); ok('elementos: falta', !H(g).done); put('me', '__p', 3); E.endTurn(g, 'me'); ok('elementos: concluída', H(g).done, H(g)); }
// formação do falcão
hist('__h8', { k: 'frente', n: 1 }, [{ k: 'espinhos', n: 2 }]);
{ const { g, put, play } = setup(); play('__h8'); put('me', '__a', 0); put('me', '__a', 2); E.endTurn(g, 'me'); ok('frente: concluída', H(g).done, H(g)); }
// levar ao mapa e turnos no mapa
hist('__h9', { k: 'levar', n: 1, w: 'type:fogo', ter: '__ter', tn: 'Mapa' }, [{ k: 'forca', n: 1 }]);
{ const { g, hand, play } = setup(); play('__h9'); ok('levar: sem mapa', !H(g).done); E.playTerrain(g, 'me', hand('me', '__ter')); ok('levar: concluída', H(g).done, H(g)); }
hist('__h10', { k: 'mapa', n: 2, ter: '__ter', tn: 'Mapa' }, [{ k: 'forca', n: 1 }]);
{ const { g, hand, play } = setup(); play('__h10'); E.playTerrain(g, 'me', hand('me', '__ter'));
  E.endTurn(g, 'me'); E.endTurn(g, 'op'); ok('mapa: 1 de 2', H(g).p === 1 && !H(g).done, H(g)); E.endTurn(g, 'me'); ok('mapa: concluída', H(g).done, H(g)); }
// sem perder: zera quando cai alguém
hist('__h11', { k: 'semPerder', n: 2 }, [{ k: 'forca', n: 1 }]);
{ const { g, play } = setup(); play('__h11'); E.endTurn(g, 'me'); E.endTurn(g, 'op'); ok('sem perder: 1', H(g).p === 1, H(g)); E.endTurn(g, 'me'); ok('sem perder: concluída', H(g).done, H(g)); }
// as cartas oficiais
{ const list = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'cartas', 'historias-1.json'), 'utf8')).cards.map(x => customToCard(normalizeDef(JSON.parse(JSON.stringify(x)))));
  ok('historias-1: 12', list.length === 12 && list.every(c => c.kind === 'historia' && c.mis && c.rew.length), list.map(c => c.name)); }

// robô contra robô com as 12 Histórias no baralho: as partidas terminam, missões são concluídas e o estado sobrevive a JSON
{ const list = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'cartas', 'historias-1.json'), 'utf8')).cards.map(x => customToCard(normalizeDef(JSON.parse(JSON.stringify(x)))));
  list.forEach(c => (CARD[c.id] = c)); const hids = list.map(c => c.id);
  let done = 0, won = 0, bad = 0;
  for (let k = 0; k < 30; k++) {
    const g = E.create({ seed: 400 + k, me: { ids: [...buildDeck('fogo'), ...hids.slice(0, 6)] }, op: { ids: [...buildDeck('agua'), ...hids.slice(6)] } });
    for (let t = 0; t < 400 && g.phase === 'main'; t++) {
      const w = g.cur, s = g[w];
      for (let i = s.hand.length - 1; i >= 0; i--) if (E.isChar(s.hand[i]) && E.canPlaceMore(g, w)) E.place(g, w, i, s.field.indexOf(null));
      const hi = s.hand.findIndex(E.isHist); if (hi >= 0 && !(E.histOf(s) && E.histOf(s).done)) { if (!E.playHist(g, w, hi).ok) bad++; }
      for (let guard = 0; guard < 10 && g.phase === 'main' && g.cur === w; guard++) {
        let mv = null;
        E.occupied(s).forEach(idx => (E.card(s.field[idx]).attacks || []).forEach((atk, ai) => {
          if (mv || !E.canAttack(g, w, idx, ai)) return;
          const ct = E.clickTargets(g, w, idx, ai); mv = [idx, ai, ct ? ct[(k + t) % ct.length] : null];
        }));
        if (!mv) break;
        if (!E.attack(g, w, ...mv).ok) { bad++; break; }
      }
      if (g.phase === 'main' && g.cur === w && !E.endTurn(g, w).ok) { const ci = s.hand.findIndex(E.isChar); if (ci >= 0) E.place(g, w, ci, s.field.indexOf(null)); E.endTurn(g, w); }
      ['me', 'op'].forEach(x => { const h = E.histOf(g[x]); if (h && h.done) h.seen = 1; });
    }
    JSON.parse(JSON.stringify(g));
    if (g.phase === 'over') done++;
    if (['me', 'op'].some(x => g[x].discard.some(c => E.isHist(c)) || (E.histOf(g[x]) && E.histOf(g[x]).done))) won++;
  }
  ok('robô: partidas terminam', done >= 25, done); ok('robô: jogadas válidas', !bad, bad); ok('robô: Histórias em jogo', won >= 10, won); }

if (fails.length) { console.log('FALHOU:\n- ' + fails.join('\n- ')); process.exit(1); }
console.log('Histórias: tudo certo');
