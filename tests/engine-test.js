/* Teste do motor da batalha (js/engine.js) fora do navegador.
   Rode com:  node tests/engine-test.js
   Joga várias partidas completas de robô contra robô e confere:
   - nenhuma jogada válida dá erro (as partidas daqui são no modo antigo, sem limite de turnos: algumas não acabam em 300 turnos,
     e isso não é falha; o fim das partidas do jogo, no Tático, é conferido em tests/tatico-test.js);
   - a mesma semente com as mesmas jogadas dá exatamente o mesmo resultado (o que o online precisa);
   - o estado da partida sobrevive a JSON (dá para mandar pela rede no meio do jogo). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON };
vm.createContext(ctx);
const load = f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), ctx, { filename: f });
load('data.js');
vm.runInContext(fs.readFileSync(path.join(__dirname, 'test-cards.js'), 'utf8'), ctx, { filename: 'test-cards.js' }); // o jogo começa sem cartas
vm.runInContext('var CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));', ctx);
load('engine.js');
const { E, buildDeck, ELEMENTS } = vm.runInContext('({ E, buildDeck, ELEMENTS })', ctx);

// robô simples: coloca personagens (dentro do limite), usa o ataque que mais causa dano enquanto puder e passa a vez
function bot(g, who, log) {
  const s = g[who], atks = vm.runInContext('atksOf', ctx);
  for (let i = s.hand.length - 1; i >= 0; i--) {
    if (E.isChar(s.hand[i]) && E.canPlaceMore(g, who)) { const r = E.place(g, who, i, s.field.indexOf(null)); log.push(['place', who, i, r.ok]); }
  }
  for (let guard = 0; guard < 20 && g.phase === 'main'; guard++) {
    let best = null;
    for (const idx of E.occupied(s)) atks(E.card(s.field[idx])).forEach((atk, ai) => {
      if (!E.canAttack(g, who, idx, ai)) return;
      const t = (E.clickTargets(g, who, idx, ai) || [null])[0], o = g[E.other(who)];
      const d = t == null ? (atk.support ? 0.5 : 1) : atk.support ? 0.5 : (o.field[t] ? E.calcDmg(g, who, s.field[idx], atk, o.field[t]) : 0);
      if (d > 0 && (!best || d > best.d)) best = { idx, ai, t, d };
    });
    if (!best) break;
    const r = E.attack(g, who, best.idx, best.ai, best.t);
    if (!r.ok) throw new Error('jogada válida recusada: ' + r.why);
    log.push(['attack', who, best.idx, best.ai, best.t]);
  }
  if (g.phase === 'main' && g.cur === who) { const r = E.endTurn(g, who); if (!r.ok) throw new Error(r.why); log.push(['end', who]); }
}
function game(seed, typeA, typeB) {
  const g = E.create({ seed, me: { name: 'A', type: typeA, ids: buildDeck(typeA) }, op: { name: 'B', type: typeB, ids: buildDeck(typeB) } });
  const log = [];
  let turns = 0;
  while (g.phase === 'main' && turns < 300) {
    bot(g, g.cur, log); turns++;
    if (turns === 5) { const copy = JSON.parse(JSON.stringify(g)); if (JSON.stringify(copy) !== JSON.stringify(g)) throw new Error('estado não sobrevive a JSON'); }
  }
  return { g, log, turns };
}

let fails = 0, total = 0, maxTurns = 0, ended = 0;
for (let n = 0; n < 60; n++) {
  const seed = 1000 + n * 7919, a = ELEMENTS[n % 7], b = ELEMENTS[(n * 3 + 1) % 7];
  try {
    const r1 = game(seed, a, b), r2 = game(seed, a, b);
    total++;
    if (JSON.stringify(r1.g) !== JSON.stringify(r2.g) || JSON.stringify(r1.log) !== JSON.stringify(r2.log)) { fails++; console.log('DIFERENTE com a mesma semente:', seed); }
    if (r1.g.phase === 'over') ended++;
    maxTurns = Math.max(maxTurns, r1.turns);
  } catch (e) { fails++; console.log('ERRO na semente', seed, a, b, '-', e.message); }
}
// sementes diferentes devem dar partidas diferentes
const d1 = game(1, 'fogo', 'agua').g, d2 = game(2, 'fogo', 'agua').g;
const differs = JSON.stringify(d1) !== JSON.stringify(d2);
// jogadas inválidas são recusadas sem mudar nada
const g = E.create({ seed: 5, me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } });
const before = JSON.stringify(g);
const bad = [E.attack(g, 'me', 0, 0, 0), E.endTurn(g, 'me'), E.place(g, 'me', 99, 0), E.useItem(g, 'op', 0, 0)];
const unchanged = JSON.stringify(g) === before && bad.every(r => !r.ok);

// sem preparação: a partida já começa no turno 1, com o campo vazio; não dá para passar a vez sem colocar 1 personagem
const mk = () => E.create({ seed: 77, me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } });
const put = (g2, w) => { const s2 = g2[w]; if (!E.occupied(s2).length) E.place(g2, w, s2.hand.findIndex(E.isChar), 1); };
const go = mk(), go2 = mk(), f0 = go.cur, emptyEnd = E.endTurn(go, f0);
const openOk = go.phase === 'main' && go.turn === 1 && go.first === f0 && !E.occupied(go.me).length && !E.occupied(go.op).length
  && JSON.stringify(go) === JSON.stringify(go2) && JSON.stringify(E.waitingFor(go)) === JSON.stringify([f0]) && !emptyEnd.ok
  // quem começa sai da semente (o servidor faz a mesma conta em supabase/pvp-no-setup.sql): par 'me', ímpar 'op'
  && [10, 11, 4294967294, 4294967295].map(sd => E.create({ seed: sd, me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } }).first).join() === 'me,op,me,op';
console.log(`começo sem preparação (turno 1, campo vazio, precisa colocar 1): ${openOk}`);
if (!openOk) process.exit(1);
// tempo esgotado: passa a vez; 3 seguidos perde; encerrar o turno a tempo zera a contagem
const gt = mk();
const first = gt.cur, second = E.other(first);
put(gt, first); E.endTurn(gt, first); put(gt, second); E.endTurn(gt, second);
const t1 = E.timeout(gt, first), wrongSide = E.timeout(gt, first);           // não é mais o turno dele
E.endTurn(gt, second); E.timeout(gt, first); E.endTurn(gt, second);           // 2 seguidos
E.endTurn(gt, first);                                                         // jogou a tempo: zera
E.endTurn(gt, second); E.timeout(gt, first); E.endTurn(gt, second); E.timeout(gt, first); E.endTurn(gt, second);
const t3 = E.timeout(gt, first);                                              // 3º seguido: perde
const timeoutOk = t1.ok && gt.cur !== undefined && !wrongSide.ok && t3.ok && gt.phase === 'over' && gt.winner === second
  && t3.events.some(e => e.t === 'over' && e.abandoned === first);
// tempo esgotado com o campo vazio: coloca 1 personagem da mão e passa a vez
const gs = E.create({ seed: 9, me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } }), sw = gs.cur;
const ts = E.timeout(gs, sw), emptyOk = ts.ok && E.occupied(gs[sw]).length === 1 && gs.cur === E.other(sw);
console.log(`tempo esgotado (passa a vez, 3 seguidos perde, zera ao jogar, campo vazio): ${timeoutOk && emptyOk}`);
if (!timeoutOk || !emptyOk) process.exit(1);
// limite de personagens em campo: o número do turno da partida (quem começa 1, 3, 5…; o outro 2, 4, 6…), até 6
const gl = E.create({ seed: 31, me: { ids: buildDeck('terra') }, op: { ids: buildDeck('vazio') } });
const charIdx = w => gl[w].hand.findIndex(E.isChar), f1 = gl.cur;
const p1 = E.place(gl, f1, charIdx(f1), 0), p2 = E.place(gl, f1, charIdx(f1), 1);
const limits = [];
for (let k = 0; k < 16 && gl.phase === 'main'; k++) { put(gl, gl.cur); limits.push(E.fieldLimit(gl, gl.cur)); E.endTurn(gl, gl.cur); }
const limitOk = p1.ok && !p2.ok && JSON.stringify(limits.slice(0, 7)) === '[1,2,3,4,5,6,6]';
console.log(`limite de personagens (1, 2, 3… até 6): ${limitOk} ${JSON.stringify(limits)}`);
if (!limitOk) process.exit(1);
// quem entra em campo espera um turno: ninguém age nos turnos 1 e 2; no turno 3 quem começou já age
const gw = E.create({ seed: 41, me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } });
const wf = gw.cur, wo = E.other(wf);
put(gw, wf); const w1 = !E.canAnyAttack(gw, wf, 1) && /Acabou de entrar/.test(E.whyNot(gw, wf, 1, 0));
E.endTurn(gw, wf); put(gw, wo); const w2 = !E.canAnyAttack(gw, wo, 1);
E.endTurn(gw, wo);
const ni = gw[wf].hand.findIndex(E.isChar), slot = gw[wf].field.indexOf(null);
const placed = ni >= 0 && E.place(gw, wf, ni, slot).ok;
const waitOk = w1 && w2 && E.canAnyAttack(gw, wf, 1) && placed && !E.canAnyAttack(gw, wf, slot);
console.log(`espera ao entrar (turnos 1 e 2 ninguém age; no 3 o antigo age e o novo espera): ${waitOk}`);
if (!waitOk) process.exit(1);
// efeitos com força, turnos e chance próprios de cada carta
const FXT = (() => {
  const { CARD, A, cr, STATUS, RULES } = vm.runInContext('({ CARD, A, cr, STATUS, RULES })', ctx);
  RULES.endTurnOnAct = false;   // aqui se testam os efeitos, vários golpes no mesmo turno (a troca de turno é testada no fim)
  // sem Raça e Classe (e 'neutro' fora do ciclo): a afinidade é 0, então o dano é só o da habilidade
  const mkC = (id, type, hit, dmg = 0, lvl = 1, passives) => { CARD[id] = cr(id, id, type + '//', 50, 'ranged', [A('x', lvl, dmg, 'single', hit ? { hit } : {})], 1, 'todos', passives); };
  mkC('t_ven', 'neutro', ['veneno', 2, 4]); mkC('t_fogo', 'neutro', ['queimado', 2, 3, 100]); mkC('t_fogo0', 'neutro', ['queimado', 2]);
  mkC('t_agua', 'neutro', ['molhado', 3, 5]); mkC('t_lama', 'neutro', ['enlameado', 2]); mkC('t_raio', 'eletricidade', null, 3); mkC('t_alvo', 'neutro', null, 1);
  mkC('t_amber', 'neutro', null, 2, 2); mkC('t_arm', 'neutro', null, 0, 1, [{ k: 'couraca', n: 2 }, { k: 'espinhos', n: 3 }, { k: 'vigor', n: 4 }]);
  mkC('t_lider', 'neutro', null, 0, 1, [{ k: 'lider', n: 5 }]);
  // atacantes em 'me', alvos em 'op' nos espaços pedidos; vez de 'me'
  const setup = (atk, slots) => {
    const x = E.create({ seed: 3, me: { ids: [...atk, ...Array(10).fill('t_alvo')] }, op: { ids: Array(16).fill('t_alvo') } });
    const take = (s, id) => { for (const l of [s.hand, s.deck]) { const i = l.findIndex(c => c.id === id); if (i >= 0) return l.splice(i, 1)[0]; } };
    atk.forEach((id, i) => { x.me.field[i] = take(x.me, id); }); slots.forEach(i => { x.op.field[i] = take(x.op, 't_alvo'); });
    x.phase = 'main'; x.cur = 'me'; return x;
  };
  // aqui o que se testa são os efeitos: cada golpe começa como se ninguém tivesse agido no turno
  const hit = (x, i, t) => { x.me.acts = 0; x.me.acted = null; const r = E.attack(x, 'me', i, 0, t); if (!r.ok) throw new Error(r.why); return r; };
  const round = x => { E.endTurn(x, 'me'); E.endTurn(x, 'op'); }, dmg = (x, i) => x.op.field[i].dmg, out = {};
  let x = setup(['t_ven'], [0]); hit(x, 0, 0); round(x); round(x); round(x);
  out.veneno = dmg(x, 0) === 8 && !E.hasSt(x.op.field[0], 'veneno');
  x = setup(['t_fogo'], [0, 1, 5]); hit(x, 0, 0); E.endTurn(x, 'me');
  out.fogoEspalha = dmg(x, 0) === 3 && dmg(x, 1) === 3 && dmg(x, 5) === 0;      // só passa para o vizinho, e 1 por vez
  E.endTurn(x, 'op'); round(x); round(x); round(x);
  out.fogoAcaba = [0, 1, 5].every(i => !E.hasSt(x.op.field[i], 'queimado'));
  x = setup(['t_fogo0'], [0, 1]); hit(x, 0, 0); const rng = x.rng; E.endTurn(x, 'me');
  out.fogoPadrao = dmg(x, 0) === STATUS.queimado.pow && dmg(x, 1) === 0 && x.rng === rng;   // sem chance: não espalha nem gasta sorteio
  // os estados não reagem entre si nem com o Elemento de quem ataca
  x = setup(['t_agua', 't_fogo', 't_raio', 't_alvo'], [0, 1]); hit(x, 1, 0); hit(x, 0, 0);
  out.aguaNaoApaga = E.hasSt(x.op.field[0], 'molhado') && E.hasSt(x.op.field[0], 'queimado');
  hit(x, 2, 0); const eletrico = dmg(x, 0); hit(x, 3, 0);
  out.aguaTodos = eletrico === 8 && dmg(x, 0) === 14;                             // Molhado (+5) vale para qualquer ataque: 3 + 5 e 1 + 5
  x = setup(['t_agua', 't_fogo'], [0]); hit(x, 0, 0); hit(x, 1, 0);
  out.aguaQueima = E.hasSt(x.op.field[0], 'queimado');
  // Enlameado (2 turnos): as habilidades não recarregam nos 2 turnos seguintes de quem sofre
  x = setup(['t_lama'], [0]); x.op.field[0].cd = { 0: 2 }; hit(x, 0, 0); E.endTurn(x, 'me'); const cd1 = E.cdOf(x.op.field[0], 0);
  E.endTurn(x, 'op'); E.endTurn(x, 'me'); const cd2 = E.cdOf(x.op.field[0], 0); E.endTurn(x, 'op'); E.endTurn(x, 'me');
  out.lama = cd1 === 2 && cd2 === 2 && E.cdOf(x.op.field[0], 0) === 1;
  // só 1 personagem age por turno, e 1 habilidade
  x = setup(['t_alvo', 't_alvo'], [0]); const a1 = E.attack(x, 'me', 0, 0, 0), a2 = E.attack(x, 'me', 1, 0, 0);
  out.umaAcao = a1.ok && !a2.ok && dmg(x, 0) === 1;
  // recarga: nível 2 volta 2 turnos depois
  x = setup(['t_amber'], [0]); E.attack(x, 'me', 0, 0, 0); round(x); const r1 = E.whyNot(x, 'me', 0, 0); round(x);
  out.recarga = /Recarregando/.test(r1) && E.whyNot(x, 'me', 0, 0) === '';
  // passivas: Couraça reduz, Espinhos devolve, Vigor cura no início do turno, Liderança soma no dano dos outros
  x = setup(['t_raio'], [0]); x.op.field[0] = E.create({ seed: 1, me: { ids: ['t_arm'] }, op: { ids: [] } }).me.hand[0];
  hit(x, 0, 0); const armDmg = dmg(x, 0), thorn = x.me.field[0].dmg; E.endTurn(x, 'me');
  out.passivas = armDmg === 1 && thorn === 3 && dmg(x, 0) === 0;
  x = setup(['t_lider', 't_alvo'], [0]); hit(x, 1, 0); out.lider = dmg(x, 0) === 6;
  // agir encerra o turno (e zera os tempos esgotados seguidos)
  RULES.endTurnOnAct = true;
  x = setup(['t_alvo'], [0]); x.strikes = { me: 2, op: 0 }; const pass = E.attack(x, 'me', 0, 0, 0);
  out.agirPassa = pass.ok && x.cur === 'op' && pass.events.some(e => e.t === 'turn') && x.strikes.me === 0;
  // cura/defesa (suporte) não passa a vez nem gasta o ataque: depois dela, outro personagem ainda ataca
  const { Sp } = vm.runInContext('({ Sp })', ctx);
  CARD.t_cura = cr('t_cura', 't_cura', 'neutro//', 50, 'ranged', [Sp('cura', 1, 'single', { mend: 5 })], 1, 'todos');
  x = setup(['t_cura', 't_alvo'], [0]); x.me.field[1].dmg = 8;
  const heal = E.attack(x, 'me', 0, 0, 1), still = x.cur === 'me' && !heal.events.some(e => e.t === 'turn') && x.me.field[1].dmg === 3;
  const then = E.attack(x, 'me', 1, 0, 0);
  out.suporteNaoPassa = heal.ok && still && then.ok && x.cur === 'op';
  return out;
})();
console.log('efeitos e regras:', JSON.stringify(FXT));
// itens: cada efeito novo
const ITT = (() => {
  const { CARD, A, cr, it, RULES } = vm.runInContext('({ CARD, A, cr, it, RULES })', ctx);
  const mkC = (id, dmg, attacks, rarity = 1) => { CARD[id] = cr(id, id, 'neutro//', 50, 'ranged', attacks || [A('x', 1, dmg, 'single')], rarity, 'todos'); };
  mkC('i_1', 1); mkC('i_10', 10); mkC('i_two', 0, [A('x', 1, 1, 'single'), A('y', 1, 1, 'single')]); mkC('i_ouro', 1, null, 3);
  let uid = 900;
  const inst = id => ({ uid: uid++, id, dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 });
  const item = (effect, n) => { const id = 'it_' + effect + '_' + n; CARD[id] = it(id, id, effect, n, 1); return id; };
  // me: personagens nos espaços dados; op: i_1 nos espaços dados; mão de 'me' = o item; vez de 'me'
  const setup = (mine, foes, effect, n) => {
    const x = E.create({ seed: 4, me: { ids: [] }, op: { ids: [] } });
    mine.forEach((id, i) => { if (id) x.me.field[i] = inst(id); }); foes.forEach(i => { x.op.field[i] = inst('i_1'); });
    x.me.hand = [inst(item(effect, n))]; x.me.deck = [inst('i_1'), inst('i_1')]; x.op.deck = [inst('i_1')];
    x.phase = 'main'; x.cur = 'me'; x.me.turns = 6; x.op.turns = 6; return x;
  };
  const use = (x, a, b) => { const r = E.useItem(x, 'me', 0, a, b); if (!r.ok) throw new Error(r.why); return r; };
  const hitWith = (x, i, t, ai = 0) => { const r = E.attack(x, 'me', i, ai, t); if (!r.ok) throw new Error(r.why); return r; };
  const out = {};
  RULES.endTurnOnAct = true;
  let x = setup(['i_1'], [0], 'espada', 7); use(x, 0); hitWith(x, 0, 0); out.espada = x.op.field[0].dmg === 8;
  x = setup(['i_1'], [0], 'machado', 14); use(x, 0); hitWith(x, 0, 0); out.machado = x.op.field[0].dmg === 15 && E.stPow(x.me.field[0], 'exposto') === 7;
  const armored = () => { const y = setup(['i_1'], [0], 'adaga', 7); Object.assign(y.op.field[0], { st: { escudo: 2 }, sv: { escudo: { n: 7, c: 0 } } }); return y; };
  x = armored(); use(x, 0); out.adaga = x.op.field[0].dmg === 0;
  x = armored(); x.me.hand = [inst(item('arco', 7))]; use(x, 0); out.arco = x.op.field[0].dmg === 7;
  x = setup(['i_1'], [0, 4], 'bomba', 7); use(x); out.bomba = x.op.field[0].dmg === 7 && x.op.field[4].dmg === 7;
  x = setup(['i_1'], [0], 'capacete', 7); use(x, 0); out.capacete = E.stPow(x.me.field[0], 'escudo') === 7 && x.me.field[0].st.escudo === 2;
  x = setup(['i_1'], [0], 'armadura', 7); use(x, 0); out.armadura = E.stPow(x.me.field[0], 'escudo') === 7;
  x = setup(['i_1', 'i_10'], [0], 'bota', 0); const moved = x.me.field[0].uid; use(x, 0, 4); out.bota = !x.me.field[0] && x.me.field[4].uid === moved;
  x = setup(['i_1', 'i_10'], [0], 'bota', 0); use(x, 0, 1); out.botaTroca = x.me.field[0].id === 'i_10' && x.me.field[1].id === 'i_1';
  x = setup(['i_10'], [0], 'escudo', 0); use(x, 0); E.endTurn(x, 'me'); x.cur = 'me'; x.op.field[0].st = { protegido: 1 }; x.me.acts = 0; x.me.acted = null; hitWith(x, 0, 0);
  out.escudo = x.op.field[0].dmg === 5;
  x = setup(['i_10'], [0, 1], 'manto', 0); x.op.field[0].st = { oculto: 1 };
  out.manto = JSON.stringify(E.clickTargets(x, 'me', 0, 0)) === '[1]' && !E.itemTargets(x, 'me', CARD[item('adaga', 7)]).includes(0);
  x = setup(['i_1'], [0], 'manto', 0); use(x, 0); out.mantoUsa = E.hidden(x.me.field[0]);
  x = setup(['i_1'], [0], 'heal', 21); x.me.field[0].dmg = 30; use(x, 0); out.pocao = x.me.field[0].dmg === 9;
  x = setup(['i_1'], [0], 'veneno', 7); use(x, 0); E.endTurn(x, 'me'); out.veneno = x.op.field[0].dmg === 7;
  x = setup(['i_two'], [0], 'energia', 0); use(x, 0); hitWith(x, 0, 0); const still = x.cur === 'me'; hitWith(x, 0, 0, 1); out.energia = still && x.cur === 'op';
  x = setup(['i_1'], [0], 'amuleto', 0); out.amuletoSo1 = !E.itemOk(x, 'me', CARD[item('amuleto', 0)]);
  x = setup(['i_1'], [0, 1], 'amuleto', 0); const am = x.op.field[0]; use(x, 0); out.amuleto = !x.op.field[0] && x.op.discard.includes(am);
  x = setup(['i_1'], [0], 'anel', 0); x.me.field[0].dmg = 40; x.op.field[0].dmg = 5; use(x, 0, 0); out.anel = E.hpLeft(x.me.field[0]) === 45 && E.hpLeft(x.op.field[0]) === 10;
  x = setup(['i_1'], [0], 'ampulheta', 0); x.me.field[0].st = { veneno: 2 }; x.op.field[0].st = { escudo: 2 }; use(x); out.ampulheta = !Object.keys(x.me.field[0].st).length && !Object.keys(x.op.field[0].st).length;
  x = setup(['i_1'], [0], 'efusao', 0); x.me.discard = [inst(item('heal', 21)), inst('i_1')]; use(x); out.efusao = x.me.discard.length === 2 && x.me.deck.some(c => CARD[c.id].effect === 'heal');
  x = setup(['i_1'], [0], 'reabastecer', 3); x.me.discard = [1, 2, 3, 4].map(() => inst('i_1')); x.me.deck = []; use(x);
  out.reabastecer = x.me.discard.length === 2 && x.me.deck.length === 2 && x.me.hand.length === 1;
  // dois Reabastecimentos não se devolvem um ao outro (era um laço sem fim com a Mochila): o outro fica no descarte
  x = setup(['i_1'], [0], 'reabastecer', 3); const saco2 = inst(x.me.hand[0].id); x.me.discard = [inst('i_1'), saco2, inst('i_1')]; x.me.deck = []; use(x);
  out.reabasteceSemLaco = x.me.discard.includes(saco2) && x.me.discard.length === 2 && x.me.hand.length === 1 && x.me.hand[0].id === 'i_1';
  x = setup(['i_1'], [0], 'reabastecer', 3); x.me.discard = [inst(x.me.hand[0].id)]; out.reabasteceSoSacos = !E.canPlay(x, 'me', 0);
  x = setup(['i_1'], [0, 1], 'retirada', 0); x.op.field[0].dmg = 9; use(x, 0); out.retirada = !x.op.field[0] && x.op.hand.some(c => c.dmg === 0 && c.id === 'i_1');
  x = setup(['i_1'], [0], 'isolamento', 0); use(x, 0); E.endTurn(x, 'me'); out.isolamento = E.whyNot(x, 'op', 0, 0) === 'Isolado';
  x = setup(['i_10'], [0], 'vampiro', 0); x.me.field[0].dmg = 20; use(x); hitWith(x, 0, 0); out.vampiro = x.me.field[0].dmg === 15;
  x = setup(['i_1'], [0], 'passe', 0); x.me.deck = [inst('i_1'), inst('i_ouro')]; use(x); out.passe = x.me.hand.some(c => c.id === 'i_ouro');
  // turnos editáveis: veneno de 3 turnos tira 3 vezes
  x = setup(['i_1'], [0], 'veneno', 4); CARD[x.me.hand[0].id] = it(x.me.hand[0].id, 'v3', 'veneno', 4, 1, 3); use(x, 0);
  for (let k = 0; k < 4; k++) { E.endTurn(x, 'me'); E.endTurn(x, 'op'); } out.venenoTurnos = x.op.field[0].dmg === 12 && !E.hasSt(x.op.field[0], 'veneno');
  x = setup(['i_1'], [0], 'bomba', 7); x.op.field[0].dmg = 45; use(x); out.bombaVence = x.phase === 'over' && x.winner === 'me';
  // mesma base de habilidades: item que queima e personagem que bane
  x = setup(['i_1'], [0], 'adaga', 7); CARD.it_fogo = { ...CARD[x.me.hand[0].id], id: 'it_fogo', effect: '', use: { support: false, area: 'single', dmg: 0, fx: { hit: ['queimado', 2] } } };
  x.me.hand = [inst('it_fogo')]; use(x, 0); out.itemQueima = E.hasSt(x.op.field[0], 'queimado') && x.op.field[0].dmg === 0;
  CARD.i_ban = { ...CARD.i_1, id: 'i_ban', attacks: [{ ...CARD.i_1.attacks[0], dmg: 1, fx: { act: ['banir'] } }] };
  x = setup(['i_ban'], [0, 1], 'adaga', 7); const ban = x.op.field[0]; hitWith(x, 0, 0); out.persBane = !x.op.field[0] && x.op.discard.includes(ban);
  // Provocando: os ataques de alvo único e os itens de alvo único só miram nele
  x = setup(['i_10'], [0, 1], 'adaga', 7); x.op.field[1].st = { provocando: 2 };
  out.provoca = JSON.stringify(E.clickTargets(x, 'me', 0, 0)) === '[1]' && JSON.stringify(E.itemTargets(x, 'me', CARD[x.me.hand[0].id])) === '[1]';
  // Drenar vida: quem ataca recupera metade do dano causado
  CARD.i_dreno = { ...CARD.i_1, id: 'i_dreno', attacks: [{ ...CARD.i_1.attacks[0], dmg: 8, fx: { act: ['drenar'] } }] };
  x = setup(['i_dreno'], [0], 'adaga', 7); x.me.field[0].dmg = 20; const dd = x.op.field[0]; hitWith(x, 0, 0);
  out.drena = x.me.field[0].dmg === 20 - Math.floor(dd.dmg / 2) && dd.dmg > 0;
  x = setup(['i_ban'], [0], 'adaga', 7); out.persBaneSo1 = !E.attack(x, 'me', 0, 0, 0).ok && !!x.op.field[0];
  // itens são lançados pelo jogador: funcionam sem personagem nenhum em campo e com quem acabou de entrar, e não gastam ação
  x = setup([], [0], 'adaga', 7); const semNinguem = E.useItem(x, 'me', 0, 0).ok && x.op.field[0].dmg === 7;
  x = setup(['i_1'], [0], 'heal', 21); x.me.field[0].played = x.turn; x.me.field[0].dmg = 10; const recemChegado = E.useItem(x, 'me', 0, 0).ok && x.me.field[0].dmg === 0;
  x = setup(['i_1'], [0], 'adaga', 7); E.useItem(x, 'me', 0, 0); const aindaAge = E.canAttack(x, 'me', 0, 0);
  out.itemDoJogador = semNinguem && recemChegado && aindaAge;
  return out;
})();
console.log('itens:', JSON.stringify(ITT));
if (!Object.values(ITT).every(Boolean)) process.exit(1);
// afinidade: não muda mais o dano (Raça, Classe e Elemento dão os Traços: tests/tracos-test.js)
const AF = vm.runInContext(`(() => { const m = (a, d) => matchup({ type: a[0], race: a[1], cls: a[2] }, { type: d[0], race: d[1], cls: d[2] }).total;
  return [m(['fogo', 'arcanos', 'vanguarda'], ['ar', 'abissais', 'furtivos']), m(['fogo', 'arcanos', 'vanguarda'], ['fogo', 'arcanos', 'vanguarda']),
    m(['fogo', 'arcanos', 'vanguarda'], ['vazio', 'terrenos', 'artifices'])]; })()`, ctx);
const afOk = AF.every(v => v === 0);
console.log(`afinidade sempre 0: ${afOk} ${JSON.stringify(AF)}`);
if (!afOk) process.exit(1);
if (!Object.values(FXT).every(Boolean)) process.exit(1);
console.log(`partidas: ${total} · terminaram: ${ended} · maior duração: ${maxTurns} turnos · falhas: ${fails}`);
console.log(`sementes diferentes dão partidas diferentes: ${differs} · jogadas inválidas recusadas sem mudar o estado: ${unchanged}`);
if (fails || !differs || !unchanged || !ended) process.exit(1);
console.log('OK');
