/* Teste dos bots da Fila (supabase/bot-ai.js): o servidor joga o turno do bot com o robô do jogo.
   Rode com:  node tests/bots-test.js
   Confere: o turno do bot sempre termina (não trava), as jogadas que ele devolve refazem a mesma partida
   (é assim que os aparelhos e o servidor chegam ao mesmo estado) e as dificuldades jogam diferente. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON };
vm.createContext(ctx);
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const load = f => vm.runInContext(rd(f), ctx, { filename: f });
load('js/data.js'); load('tests/test-cards.js'); load('js/cards-core.js');
vm.runInContext('var CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));', ctx);
load('js/engine.js');
vm.runInContext('E.setCards(id => CARD[id]);', ctx);
// o mesmo trecho que supabase/build-function.js põe na função
const part = (t, x, y) => t.slice(t.indexOf(x), t.indexOf(y));
vm.runInContext('const C = x => E.card(x);\n' + part(rd('js/battle.js'), 'function aiSlotFor', '// a IA joga pelo lado')
  + '\n' + part(rd('js/battle-tac.js'), '/* ---------------- robô do Tático: decisões', '// fim das decisões do robô'), ctx, { filename: 'robo.js' });
load('supabase/bot-ai.js');
const { E, buildDeck, botTurn, TAC_AI } = vm.runInContext('({ E, buildDeck, botTurn, TAC_AI })', ctx);
const fails = [], ok = (n, c, info) => { if (!c) fails.push(n + (info !== undefined ? ' ' + JSON.stringify(info) : '')); };
let seedR = 7; const rnd = () => (seedR = (seedR * 16807) % 2147483647) / 2147483647;
const TY = ['fogo', 'agua', 'planta', 'terra', 'ar'].filter(t => buildDeck(t).length);

function duel(seed, dMe, dOp, deckMe, deckOp) {
  const opt = { seed, mode: 'tatico', me: { ids: deckMe }, op: { ids: deckOp } }, g = E.create(opt), log = [];
  let stuck = 0;
  for (let t = 0; t < 300 && g.phase === 'main'; t++) {
    const w = g.cur, mv = botTurn(g, w, w === 'me' ? dMe : dOp, rnd);
    log.push(...mv);
    if (g.phase === 'main' && g.cur === w) { stuck++; break; }
  }
  const h = E.create(opt); let bad = 0;
  log.forEach(m => { if (!E[m.a](h, m.who, ...m.args).ok) bad++; });
  return { g, stuck, same: !bad && JSON.stringify(h) === JSON.stringify(g), moves: log.length };
}
let stuck = 0, diff = 0, wonX = 0, lostX = 0, draws = 0;
const N = 16;
for (let k = 0; k < N; k++) {
  const d = buildDeck(TY[k % TY.length]), x = k % 2 ? 'op' : 'me';   // o Especialista troca de lado
  const r = duel(1000 + k, x === 'me' ? 'Especialista' : 'Iniciante', x === 'op' ? 'Especialista' : 'Iniciante', d, d);
  stuck += r.stuck; if (!r.same) diff++;
  if (r.g.winner === x) wonX++; else if (r.g.winner) lostX++; else draws++;
}
ok('bots: o turno sempre termina', !stuck, stuck);
ok('bots: as jogadas devolvidas refazem a mesma partida', !diff, diff);
ok('bots: Especialista ganha do Iniciante na maioria', wonX > lostX * 2, { wonX, lostX, draws });
ok('bots: a dificuldade não muda o robô dos oponentes da Progressão', TAC_AI.threat === .45, TAC_AI.threat);
{ const g = E.create({ seed: 5, mode: 'tatico', me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } }), w = g.cur;
  const mv = botTurn(g, w, 'dificuldade-que-não-existe', rnd);
  ok('bots: dificuldade desconhecida joga como Intermediário (e passa a vez)', mv.length && mv[mv.length - 1].a === 'endTurn' && g.cur !== w, mv.map(m => m.a)); }

if (fails.length) { console.log('FALHOU:\n- ' + fails.join('\n- ')); process.exit(1); }
console.log(`Bots: tudo certo (Especialista contra Iniciante: ${wonX} vitórias, ${lostX} derrotas, ${draws} empates em ${N})`);
