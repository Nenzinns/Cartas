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
const hist = (id, mis, rew) => (CARD[id] = customToCard(normalizeDef({ id, kind: 'historia', hist: { sub: 'missao', mis, rew }, look: { cardTitle: id, hp: '20' }, abil: [] })));
const conto = (id, req, use) => (CARD[id] = customToCard(normalizeDef({ id, kind: 'historia', hist: { sub: 'conto', req }, use, look: { cardTitle: id }, abil: [] })));
CARD.__ter = { id: '__ter', kind: 'terreno', name: 'Mapa', hp: 20, aura: null, text: '' };
CARD.__pot = customToCard(normalizeDef({ id: '__pot', kind: 'item', effect: 'heal', effN: 20, look: { cardTitle: 'Poção' }, abil: [] }));
CARD.__esp = customToCard(normalizeDef({ id: '__esp', kind: 'item', slot: 'arma', pass: [{ k: 'forca', n: 3 }], look: { cardTitle: 'Espada' }, abil: [] }));
function setup() {
  const g = E.create({ seed: 5, me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } });
  const put = (w, id, slot) => (g[w].field[slot] = { uid: g.uid++, id, dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 });
  g.me.field = Array(6).fill(null); g.op.field = Array(6).fill(null);
  const a = put('me', '__a', 1), d = put('op', '__d', 1); put('op', '__d', 4);
  g.cur = 'me'; g.phase = 'main'; g.turn = 5; g.me.acts = 0; g.me.acted = null;
  const hand = (w, id) => { g[w].hand.push({ uid: g.uid++, id, dmg: 0, st: {}, sv: {} }); return g[w].hand.length - 1; };
  // a Missão entra num espaço vazio (o primeiro da fileira de trás)
  const play = (id, slot = 3) => { const r = E.place(g, 'me', hand('me', id), slot); return r; };
  return { g, a, d, put, hand, play };
}
const M = (g, slot = 3) => g.me.field[slot];
const done = (g, id) => g.me.discard.some(x => x.id === id) && !g.me.field.some(x => x && x.id === id);

// texto e faixa
hist('__h1', { k: 'derrotar', n: 1 }, [{ k: 'forca', n: 2 }]);
ok('missão: texto', CARD.__h1.text.includes('Derrote 1 personagem') && CARD.__h1.studio.cardClass === 'História • Missão' && CARD.__h1.hp === 20, [CARD.__h1.text, CARD.__h1.studio.cardClass, CARD.__h1.hp]);
// a Missão vai para o campo, não ataca e conclui: recompensa (Força +2) até o fim do jogo e sai do campo
{ const { g, a, d, play } = setup(); const r = play('__h1'); ok('missão: em campo', r.ok && E.isMis(M(g)), r.why);
  ok('missão: não ataca', !E.canAnyAttack(g, 'me', 3));
  d.dmg = 55; E.attack(g, 'me', 1, 0, 1); ok('derrotar: concluída e saiu do campo', done(g, '__h1'), g.me.field.map(x => x && x.id));
  const d2 = g.op.field[4];
  g.cur = 'me'; g.me.acts = 0; a.cd = {}; a.fd = 0; a.used = []; E.attack(g, 'me', 1, 0, 4); ok('força +2 da recompensa', d2.dmg === 12, d2.dmg); }
// a Missão cai antes de concluir: a missão se perde (sem recompensa)
{ const { g, a, play } = setup(); play('__h1'); M(g).dmg = 99; E.endTurn(g, 'me'); g.cur = 'op'; g.op.acts = 0;
  E.attack(g, 'op', 1, 0, 1); ok('caiu: fora do campo', !g.me.field.some(x => x && x.id === '__h1')); ok('caiu: sem recompensa', !(g.me.rew || []).length, g.me.rew); }
// perder: personagem seu Bestial derrotado (a própria Missão não conta)
hist('__h3', { k: 'perder', n: 1, w: 'race:bestiais' }, [{ k: 'couraca', n: 2 }]);
{ const { g, put, play } = setup(); play('__h3'); const p = put('me', '__p', 2); p.dmg = 55; E.endTurn(g, 'me');
  g.cur = 'op'; g.op.acts = 0; E.attack(g, 'op', 1, 0, 2); ok('perder: concluída', done(g, '__h3'), g.me.field.map(x => x && x.id)); }
// dano com Fogo · compra a mais
hist('__h4', { k: 'dano', n: 10, w: 'type:fogo' }, [{ k: 'compra', n: 1 }]);
{ const { g, play } = setup(); play('__h4'); E.attack(g, 'me', 1, 0, 1); ok('dano fogo: concluída', done(g, '__h4'));
  const n = g.me.hand.length; if (g.cur === 'op') E.endTurn(g, 'op'); ok('compra +1', g.me.hand.length === n + 2, [n, g.me.hand.length]); }
// cura · Vida máxima
hist('__h5', { k: 'cura', n: 10 }, [{ k: 'vidaMax', n: 5 }]);
{ const { g, a, hand, play } = setup(); play('__h5'); a.dmg = 30; E.useItem(g, 'me', hand('me', '__pot'), 1);
  ok('cura: concluída', done(g, '__h5')); ok('vida máxima +5', E.hpMax(a) === 65, E.hpMax(a)); }
// equipar
hist('__h6', { k: 'equipar', n: 1 }, [{ k: 'forca', n: 1 }]);
{ const { g, hand, play } = setup(); play('__h6'); E.useItem(g, 'me', hand('me', '__esp'), 1); ok('equipar: concluída', done(g, '__h6')); }
// elementos (a Missão não conta como elemento)
hist('__h7', { k: 'elementos', n: 2 }, [{ k: 'campo', n: 1 }]);
{ const { g, put, play } = setup(); play('__h7'); ok('elementos: falta', !done(g, '__h7')); put('me', '__p', 2); E.endTurn(g, 'me'); ok('elementos: concluída', done(g, '__h7')); }
// formação do falcão: a Missão na fileira de trás não atrapalha
hist('__h8', { k: 'frente', n: 1 }, [{ k: 'espinhos', n: 2 }]);
{ const { g, put, play } = setup(); play('__h8'); put('me', '__a', 0); put('me', '__a', 2); E.endTurn(g, 'me'); ok('frente: concluída', done(g, '__h8')); }
// levar ao mapa e turnos no mapa
hist('__h9', { k: 'levar', n: 1, w: 'type:fogo', ter: '__ter', tn: 'Mapa' }, [{ k: 'forca', n: 1 }]);
{ const { g, hand, play } = setup(); play('__h9'); ok('levar: sem mapa', !done(g, '__h9')); E.playTerrain(g, 'me', hand('me', '__ter')); ok('levar: concluída', done(g, '__h9')); }
hist('__h10', { k: 'mapa', n: 2, ter: '__ter', tn: 'Mapa' }, [{ k: 'forca', n: 1 }]);
{ const { g, hand, play } = setup(); play('__h10'); E.playTerrain(g, 'me', hand('me', '__ter'));
  E.endTurn(g, 'me'); E.endTurn(g, 'op'); ok('mapa: 1 de 2', M(g).mp === 1, M(g)); E.endTurn(g, 'me'); ok('mapa: concluída', done(g, '__h10')); }
// sem perder
hist('__h11', { k: 'semPerder', n: 2 }, [{ k: 'forca', n: 1 }]);
{ const { g, play } = setup(); play('__h11'); E.endTurn(g, 'me'); E.endTurn(g, 'op'); ok('sem perder: 1', M(g).mp === 1, M(g)); E.endTurn(g, 'me'); ok('sem perder: concluída', done(g, '__h11')); }
// duas Missões ao mesmo tempo
{ const { g, d, play } = setup(); play('__h1', 3); play('__h4', 5); d.dmg = 55; E.attack(g, 'me', 1, 0, 1); ok('duas missões: as duas concluídas', done(g, '__h1') && done(g, '__h4')); }

/* ---------------- Contos ---------------- */
const F = k => ({ k, t: 1, n: 0, c: 0 });
conto('__c1', { k: 'meus', n: 2 }, { kind: 'support', area: 'none', fxs: [F('act:fileiras')] });
ok('conto: texto e faixa', CARD.__c1.text.startsWith('Requer: Ter 2') && CARD.__c1.studio.cardClass === 'História • Conto', [CARD.__c1.text, CARD.__c1.studio.cardClass]);
{ const { g, a, put, hand } = setup(); const i = hand('me', '__c1');
  ok('conto: sem o pré-requisito não joga', !E.canPlay(g, 'me', i) && !E.useItem(g, 'me', i, null).ok);
  const b = put('me', '__p', 3); ok('conto: com o pré-requisito joga', E.canPlay(g, 'me', i));
  const r = E.useItem(g, 'me', i, null); ok('fileiras: ok', r.ok, r.why); ok('fileiras: trocou', g.me.field[4] === a && g.me.field[0] === b, g.me.field.map(x => x && x.id));
  ok('conto: no descarte', g.me.discard.some(x => x.id === '__c1')); }
conto('__c2', { k: 'meus', n: 1 }, { kind: 'support', area: 'none', fxs: [F('act:invocar')] });
{ const { g, hand } = setup(); const n = g.me.deck.length, r = E.useItem(g, 'me', hand('me', '__c2'), null);
  ok('invocar: entrou', r.ok && g.me.field.filter(Boolean).length === 2 && g.me.deck.length === n - 1, r.why); }
conto('__c3', { k: 'descarte', n: 1 }, { kind: 'support', area: 'none', fxs: [F('act:reviver')] });
{ const { g, hand } = setup(); g.me.discard.push({ uid: g.uid++, id: '__p', dmg: 0, st: {}, sv: {} }); const r = E.useItem(g, 'me', hand('me', '__c3'), null);
  const y = g.me.field.find(x => x && x.id === '__p'); ok('reviver: metade da Vida', r.ok && y && E.hpLeft(y) === 30, [r.why, y && E.hpLeft(y)]); }
conto('__c4', { k: 'terreno', n: 1 }, { kind: 'support', area: 'none', fxs: [F('act:terreno')] });
{ const { g, hand } = setup(); const i = hand('me', '__c4'); ok('terreno: sem terreno não joga', !E.canPlay(g, 'me', i));
  E.playTerrain(g, 'me', hand('me', '__ter')); g.me.deck.push({ uid: g.uid++, id: '__ter', dmg: 0, st: {}, sv: {} }); const old = g.ter;
  const r = E.useItem(g, 'me', g.me.hand.findIndex(x => x.id === '__c4'), null); ok('terreno: trocou', r.ok && g.ter && g.ter !== old && g.me.discard.includes(old), r.why); }
conto('__c5', { k: 'deles', n: 2 }, { kind: 'attack', area: 'all', dmg: 0, fxs: [F('act:empurrar')] });
{ const { g, hand } = setup(); const r = E.useItem(g, 'me', hand('me', '__c5'), null); ok('vendaval: empurrou', r.ok && g.op.field[4] && g.op.field[1], [r.why, g.op.field.map(x => x && x.id)]); }

// as cartas oficiais
{ const list = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'cartas', 'historias-1.json'), 'utf8')).cards.map(x => customToCard(normalizeDef(JSON.parse(JSON.stringify(x)))));
  ok('historias-1: 12 Missões e 8 Contos', list.filter(c => c.sub === 'missao' && c.mis && c.rew.length && c.hp).length === 12 && list.filter(c => c.sub === 'conto' && c.req && c.use).length === 8, list.map(c => c.name)); }

// robô contra robô com as 12 Histórias no baralho: as partidas terminam, missões são concluídas e o estado sobrevive a JSON
{ const list = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'cartas', 'historias-1.json'), 'utf8')).cards.map(x => customToCard(normalizeDef(JSON.parse(JSON.stringify(x)))));
  list.forEach(c => (CARD[c.id] = c)); const hids = list.map(c => c.id);
  let done = 0, won = 0, bad = 0;
  for (let k = 0; k < 30; k++) {
    const g = E.create({ seed: 400 + k, me: { ids: [...buildDeck('fogo'), ...hids.slice(0, 6)] }, op: { ids: [...buildDeck('agua'), ...hids.slice(6)] } });
    for (let t = 0; t < 400 && g.phase === 'main'; t++) {
      const w = g.cur, s = g[w];
      for (let i = s.hand.length - 1; i >= 0; i--) if (E.isChar(s.hand[i]) && E.canPlaceMore(g, w)) E.place(g, w, i, s.field.indexOf(null));
      for (let i = s.hand.length - 1; i >= 0; i--) if (E.isConto(s.hand[i]) && E.canPlay(g, w, i)) { const c = E.card(s.hand[i]), tt = E.itemTargets(g, w, c); if (!E.useItem(g, w, i, tt ? tt[0] : null).ok) bad++; }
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
    }
    JSON.parse(JSON.stringify(g));
    if (g.phase === 'over') done++;
    if (['me', 'op'].some(x => (g[x].rew || []).length)) won++;
  }
  ok('robô: partidas terminam', done >= 25, done); ok('robô: jogadas válidas', !bad, bad); ok('robô: Missões concluídas', won >= 5, won); }

if (fails.length) { console.log('FALHOU:\n- ' + fails.join('\n- ')); process.exit(1); }
console.log('Histórias: tudo certo');
