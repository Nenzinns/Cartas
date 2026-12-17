/* Teste das cartas de terreno (js/engine.js e js/cards-core.js) fora do navegador.
   Rode com:  node tests/terrain-test.js
   Confere: carta do Editor vira terreno; só um terreno na mesa; o efeito vale para quem a carta diz e sai junto
   com o terreno; atacar o terreno (alvo único de qualquer alcance e área "todos"); terreno destruído vai para o
   descarte de quem jogou; item e área "fila" não acertam o terreno; robô contra robô com terrenos termina. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON };
vm.createContext(ctx);
const load = f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f });
load('js/data.js');
load('tests/test-cards.js');
load('js/cards-core.js');
vm.runInContext('var CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));', ctx);
load('js/engine.js');
const { E, CARD, buildDeck, normalizeDef, customToCard, defaultLook } = vm.runInContext('({ E, CARD, buildDeck, normalizeDef, customToCard, defaultLook })', ctx);
E.setCards(id => CARD[id]);

const fails = [];
const ok = (name, cond, info) => { if (!cond) fails.push(name + (info !== undefined ? ' ' + JSON.stringify(info) : '')); };

// carta do Editor -> carta do jogo
const def = n => normalizeDef({ id: 'u_' + n, kind: 'terreno', look: { ...defaultLook(), cardTitle: n, hp: '20' }, rarity: 1,
  ter: { st: 'furia', n: 4, who: 'own', el: '' } });
const d0 = def('vulcao'), c0 = customToCard(d0);
ok('carta: tipo', c0.kind === 'terreno', c0.kind);
ok('carta: vida', c0.hp === 20, c0.hp);
ok('carta: efeito', c0.aura.st === 'furia' && c0.aura.n === 4 && c0.aura.who === 'own', c0.aura);
ok('carta: sem cenário', !('scene' in c0) && !('scene' in d0.ter) && d0.look.cardClass === 'Terreno', [d0.ter, d0.look.cardClass]);
ok('carta: texto', /seus personagens nas casas vizinhas a ele recebem Mais dano \+4\./.test(d0.look.rulesText), d0.look.rulesText);
ok('carta: efeito que trava a partida não entra', normalizeDef({ kind: 'terreno', look: defaultLook(), ter: { st: 'atordoado' } }).ter.st === 'furia');

const addTer = (id, aura, hp = 20) => { CARD[id] = { id, kind: 'terreno', name: id, hp, rarity: 1, aura }; };
addTer('t_furia', { st: 'furia', n: 4, who: 'own', el: '' });
addTer('t_veneno', { st: 'veneno', n: 3, who: 'opp', el: '' });
addTer('t_fogo', { st: 'escudo', n: 5, who: 'all', el: 'fogo' }, 12);

// partida pronta: cada lado com personagens em campo e o terreno na mão de 'me'
function setup(terId) {
  const g = E.create({ seed: 11, me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } });
  const put = (w, id, slot) => { const x = { uid: g.uid++, id, dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 }; g[w].field[slot] = x; return x; };
  g.me.field = Array(6).fill(null); g.op.field = Array(6).fill(null);
  const a = put('me', 'recruta', 1), b = put('me', 'brasinho', 4), x = put('op', 'gota', 1), y = put('op', 'serpe', 4);
  g.me.hand.unshift({ uid: g.uid++, id: terId, dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 });
  g.cur = 'me'; g.phase = 'main'; g.turn = 5; g.me.acts = 0; g.me.acted = null;
  return { g, a, b, x, y };
}

// jogar: só no seu turno, um por vez, efeito em quem a carta diz
{
  const { g, a, b, x } = setup('t_furia');
  ok('jogar: pode', E.canPlay(g, 'me', 0));
  const r = E.playTerrain(g, 'me', 0);
  ok('jogar: aceito', r.ok && g.ter && g.ter.own === 'me', r.why);
  ok('jogar: não passa a vez', g.cur === 'me');
  ok('efeito: nos seus', E.hasSt(a, 'furia') && E.hasSt(b, 'furia') && E.stPow(a, 'furia') === 4);
  ok('efeito: não no adversário', !E.hasSt(x, 'furia'));
  g.me.hand.unshift({ uid: g.uid++, id: 't_veneno', dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 });
  ok('um por vez: não pode jogar outro', !E.canPlay(g, 'me', 0) && !E.playTerrain(g, 'me', 0).ok);
  ok('terreno não é item', !E.useItem(g, 'me', 0, null, null).ok);
  // o efeito continua turno após turno
  E.endTurn(g, 'me'); E.endTurn(g, 'op');
  ok('efeito: renovado nos turnos', E.hasSt(a, 'furia'), a.st);
}
// efeito ruim no adversário (veneno) causa dano a cada turno dele
{
  const { g, x } = setup('t_veneno');
  E.playTerrain(g, 'me', 0);
  ok('veneno: no adversário', E.hasSt(x, 'veneno'));
  const before = x.dmg; E.endTurn(g, 'me');
  ok('veneno: tira vida no turno dele', x.dmg === before + 3, [before, x.dmg]);
  E.endTurn(g, 'op');
  ok('veneno: continua', E.hasSt(x, 'veneno'), x.st);
}
// só um Elemento, dos dois lados
{
  const { g, a, b, x } = setup('t_fogo');
  E.playTerrain(g, 'me', 0);
  ok('elemento: só os de Fogo', E.hasSt(b, 'escudo') && !E.hasSt(a, 'escudo') && !E.hasSt(x, 'escudo'));
}
// atacar o terreno: alvo único de qualquer alcance; destruído vai para o descarte de quem jogou e o efeito sai
{
  const { g, a, b } = setup('t_fogo');
  E.playTerrain(g, 'me', 0);
  E.endTurn(g, 'me');
  const op = g.op, gi = op.field.indexOf(op.field.find(z => z && z.id === 'gota'));
  op.field[gi].played = 0;
  const ct = E.clickTargets(g, 'op', gi, 0);
  ok('ataque: terreno é alvo', ct && ct.includes(E.TER), ct);
  const hp0 = E.hpLeft(g.ter), r = E.attack(g, 'op', gi, 0, E.TER);
  ok('ataque: aceito', r.ok, r.why);
  ok('ataque: tirou vida do terreno', g.ter && E.hpLeft(g.ter) < hp0, g.ter && E.hpLeft(g.ter));
  // termina o serviço
  let guard = 0;
  while (g.ter && guard++ < 20) { g.cur = 'op'; g.op.acts = 0; g.op.acted = null; op.field[gi].used = []; op.field[gi].cd = {}; E.attack(g, 'op', gi, 0, E.TER); }
  ok('destruído: sai da mesa', !g.ter);
  ok('destruído: descarte de quem jogou', g.me.discard.some(z => z.id === 't_fogo'));
  ok('destruído: efeito sai', !E.hasSt(b, 'escudo'), b.st);
  g.cur = 'me'; g.me.hand.unshift({ uid: g.uid++, id: 't_furia', dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 });
  ok('destruído: dá para jogar outro', E.playTerrain(g, 'me', 0).ok);
}
// sem personagens do adversário, só o terreno: ainda dá para atacar
{
  const { g } = setup('t_furia');
  E.playTerrain(g, 'me', 0); E.endTurn(g, 'me');
  g.me.field = Array(6).fill(null); g.me.field[0] = null;
  const gi = g.op.field.findIndex(z => z && z.id === 'gota'); g.op.field[gi].played = 0;
  // o adversário (me) sem ninguém já teria perdido; aqui só confere que o alvo existe
  ok('só terreno: alvo', (E.clickTargets(g, 'op', gi, 0) || []).includes(E.TER));
}
// área "todos" atinge o terreno; "fila" não
{
  const { g } = setup('t_furia');
  E.playTerrain(g, 'me', 0); E.endTurn(g, 'me');
  CARD.__all = { id: '__all', kind: 'criatura', name: 'Todos', type: 'neutro', race: '', cls: '', hp: 40, passives: [], rarity: 1,
    attacks: [{ name: 'Onda', lvl: 1, pa: 1, dmg: 5, area: 'all', fx: {}, support: false, range: 'ranged' }, { name: 'Fila', lvl: 1, pa: 1, dmg: 5, area: 'line', fx: {}, support: false, range: 'ranged' }] };
  g.op.field[0] = { uid: g.uid++, id: '__all', dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 };
  ok('fila: terreno não é alvo', !(E.clickTargets(g, 'op', 0, 1) || []).includes(E.TER));
  const hp0 = E.hpLeft(g.ter); E.attack(g, 'op', 0, 0, null);
  ok('todos: atinge o terreno', g.ter && E.hpLeft(g.ter) === hp0 - 5, g.ter && E.hpLeft(g.ter));
  delete CARD.__all;
}
// robô contra robô com terrenos no baralho: as partidas terminam e o estado sobrevive a JSON
{
  let done = 0;
  for (let k = 0; k < 30; k++) {
    const ids = t => [...buildDeck(t), 't_furia', 't_veneno', 't_fogo'];
    const g = E.create({ seed: 900 + k, me: { ids: ids('fogo') }, op: { ids: ids('agua') } });
    for (let t = 0; t < 400 && g.phase === 'main'; t++) {
      const w = g.cur, s = g[w];
      for (let i = s.hand.length - 1; i >= 0; i--) if (E.isChar(s.hand[i]) && E.canPlaceMore(g, w)) E.place(g, w, i, s.field.indexOf(null));
      const ti = s.hand.findIndex(E.isTer); if (ti >= 0 && E.canPlay(g, w, ti)) E.playTerrain(g, w, ti);
      for (let guard = 0; guard < 10 && g.phase === 'main' && g.cur === w; guard++) {
        let mv = null;
        E.occupied(s).forEach(idx => (E.card(s.field[idx]).attacks || []).forEach((atk, ai) => {
          if (mv || !E.canAttack(g, w, idx, ai)) return;
          const ct = E.clickTargets(g, w, idx, ai); mv = [idx, ai, ct ? ct[(k + t) % ct.length] : null];
        }));
        if (!mv) break;
        const r = E.attack(g, w, ...mv); if (!r.ok) { fails.push('robô: jogada válida recusada ' + r.why); break; }
      }
      if (g.phase === 'main' && g.cur === w && !E.endTurn(g, w).ok) {
        const hi = s.hand.findIndex(E.isChar); if (hi >= 0) E.place(g, w, hi, s.field.indexOf(null)); E.endTurn(g, w);
      }
    }
    JSON.parse(JSON.stringify(g));
    if (g.phase === 'over') done++;
  }
  ok('robô: partidas terminam', done >= 25, done);
}

if (fails.length) { console.log('FALHOU:\n' + fails.join('\n')); process.exit(1); }
console.log('terrenos: tudo certo');
