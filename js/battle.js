/* =========================================================
   BATALHA — a tela e a IA. As regras ficam no motor (js/engine.js):
   aqui cada toque vira uma jogada E.xxx(g, …), e os acontecimentos que o motor devolve
   são animados em ordem (golpes, curas, nocautes, troca de turno…).
   B.st = { g: estado do motor, lk: o lado deste jogador no motor ('me' ou 'op'), opp, pvp,
            sel, fx, pops, ghosts, banner, busy, auto }
   Na tela, "me" é sempre quem está jogando neste aparelho (embaixo) e "op" o adversário (em cima).
   Contra a IA, este jogador é o lado 'me' do motor; numa partida online, quem entrou é o lado 'op'.
   ========================================================= */
const B = { st: null };
const C = x => E.card(x);
const G = () => B.st.g;
const myK = () => B.st.lk;                           // lado do motor deste jogador
const opK = () => E.other(B.st.lk);                // lado do motor do adversário
const eng = v => (v === 'me' ? myK() : opK());       // lado da tela -> lado do motor
const isPvp = () => !!(B.st && B.st.pvp);

/* ---------------- início ---------------- */
function startBattle(opp) {
  const g = E.create({ seed: E.newSeed(),
    me: { name: S.name, type: S.deck, ids: knownIds(deckIds()) },
    op: { name: 'Oponente', type: opp.type, ids: oppDeck(opp) } });
  openBattle({ g, lk: 'me', opp });
  aiPlace('op');
  if (online()) econ('battle_start', { p_opp: opp.id }).catch(() => {}); // o servidor marca o começo (recompensa só se durar 20 s)
  go('battleScr');
}
// abre a tela com um estado do motor (contra a IA ou numa partida online)
function openBattle({ g, lk, opp, pvp = null, turnT0 = Date.now() }) {
  B.st = { g, lk, opp, pvp, turnT0, sel: null, fx: {}, pops: null, ghosts: {}, banner: g.phase === 'setup' ? setupMsg() : null,
    bannerPersist: g.phase === 'setup', busy: false, auto: false, ended: false, q: Promise.resolve() };
  battleClock();
}
/* relógio da batalha (todas as partidas): encolhe a linha do meio. Contra a IA é este aparelho que encerra
   o seu turno quando o tempo acaba (online quem confere é o servidor, ver pvpClock em js/pvp.js). */
function battleClock() {
  clearInterval(B.tick);
  const st = B.st;
  B.tick = setInterval(() => {
    if (B.st !== st || current !== 'battleScr' || st.ended) { clearInterval(B.tick); return; }
    tickTimeBar();
    const g = st.g;
    if (isPvp() || st.busy || st.auto || turnLeft() > 0) return;
    if (g.phase === 'setup' && !(g.ready && g.ready[myK()])) {
      if (!(g.ready && g.ready[opK()])) E.ready(g, opK());
      clearSel(); closeModal(); doMove('timeout', []);
    } else if (g.phase === 'main' && g.cur === myK()) { clearSel(); closeModal(); doMove('timeout', []); }
  }, 200);
}
// "Pronto" na preparação. Contra a IA, ela fica pronta junto.
function finishSetup() {
  const g = G(); if (!E.occupied(g[myK()]).length) return;
  B.st.sel = null;
  if (!isPvp() && !(g.ready && g.ready[opK()])) E.ready(g, opK());
  doMove('ready', []);
}

/* ---------------- jogadas deste jogador ----------------
   Aplica no motor, anima e, numa partida online, manda para o outro aparelho. */
function doMove(a, args, opts) {
  const res = E[a](G(), myK(), ...args);
  if (res.ok && isPvp()) pvpSend({ who: myK(), a, args });
  return run(res, opts);
}
// jogada do adversário que chegou pela internet (fica na fila para animar em ordem)
function remoteMove(m) {
  const st = B.st;
  st.q = st.q.then(async () => {
    if (B.st !== st) return;
    const res = E[m.a](st.g, m.who, ...(m.args || []));
    if (!res.ok) { pvpResync(); return; }   // os dois aparelhos ficaram diferentes: refaz pelas jogadas do servidor
    await run(res);
  });
  return st.q;
}

/* ---------------- animar os acontecimentos do motor ---------------- */
// personagens nocauteados continuam desenhados até a animação do nocaute terminar
function ghostsFor(events) {
  const st = B.st;
  events.forEach(e => { if (e.t === 'ko') e.ghosts.forEach(([pos, inst]) => { (st.ghosts[e.side] = st.ghosts[e.side] || {})[pos] = inst; }); });
}
const oppName = () => (isPvp() ? G()[opK()].name || 'Adversário' : 'O oponente');
const setupMsg = () => 'Coloque 1 personagem e toque em Pronto';
// limite de personagens em campo deste jogador agora, como texto
const limitMsg = () => { const n = E.fieldLimit(G(), myK()); return `Limite de ${n} ${n === 1 ? 'personagem' : 'personagens'} em campo agora (sobe 1 a cada turno seu, até ${RULES.fieldMax}).`; };
async function play(events) {
  const st = B.st;
  for (const e of events) {
    if (B.st !== st || current !== 'battleScr') return;
    const mine = e.who === myK();
    switch (e.t) {
      case 'place': st.fx = { [e.uid]: 'evo' }; renderBattle(); break;
      case 'ready': if (mine && isPvp()) { st.banner = `Esperando ${oppName()} ficar pronto…`; st.bannerPersist = true; } renderBattle(); break;
      case 'first': st.turnT0 = Date.now(); st.bannerPersist = false; showBanner(mine ? 'Você joga primeiro.' : `${oppName()} joga primeiro.`, 1700); renderBattle(); await sleep(1800); break;
      case 'timeout':
        if (G().phase === 'setup' || e.n == null) showBanner(mine ? 'O tempo da preparação acabou: seus personagens foram colocados.' : `O tempo de ${oppName()} na preparação acabou.`, 1800);
        else showBanner(mine ? `Seu tempo acabou! (${e.n} de ${e.max})` : `O tempo de ${oppName()} acabou (${e.n} de ${e.max})`, 1800);
        st.sel = null; closeModal(); renderBattle(); await sleep(1200); break;
      case 'turn': { st.turnT0 = Date.now(); st.sel = null;
        const lim = E.fieldLimit(G(), myK()), grew = mine && lim > 1 && lim <= RULES.fieldMax && G()[myK()].turns <= RULES.fieldMax;
        showBanner(mine ? (grew ? `Seu turno · agora até ${lim} personagens em campo` : 'Seu turno') : (isPvp() ? `Vez de ${oppName()}` : 'Turno do oponente'), grew ? 1600 : 1100); renderBattle(); break; }
      case 'ticks': st.pops = e.pops; renderBattle(); await sleep(1000); st.pops = null; break;
      case 'item': showBanner(`${mine ? 'Você usou' : `${oppName()} usou`} ${e.name}`); st.pops = Object.keys(e.pops).length ? e.pops : null; renderBattle();
        if (st.pops) { await sleep(900); st.pops = null; } break;
      case 'coin': showBanner(e.land ? 'Moeda: CARA!' : 'Moeda: COROA…', 1000); renderBattle(); await sleep(1000); break;
      case 'use': showBanner(`${e.card} usou ${e.name}!`, 1300); st.fx = { [e.uid]: mine ? 'lunge-up' : 'lunge-down' }; renderBattle(); await sleep(380); break;
      case 'hits': st.fx = e.fx; st.pops = e.pops; renderBattle(); await sleep(1000); st.pops = null; st.fx = {}; break;
      case 'ko':
        st.fx = Object.fromEntries(e.uids.map(u => [u, 'ko'])); renderBattle(); await sleep(650);
        st.fx = {}; delete st.ghosts[e.side];
        showBanner(e.names.length > 1 ? `${e.names.length} personagens nocauteados!` : `${e.names[0]} foi nocauteado!`, 1300);
        renderBattle(); await sleep(1100); break;
      case 'empty': showBanner(`${e.side === myK() ? 'Você ficou' : `${oppName()} ficou`} sem cartas na mesa!`, 1500); renderBattle(); await sleep(1200); break;
      case 'over':
        if (e.conceded && e.conceded !== myK()) { showBanner(`${oppName()} desistiu.`, 1500); renderBattle(); await sleep(1300); }
        if (e.abandoned) { showBanner(e.abandoned === myK() ? `Você deixou o tempo acabar ${RULES.strikesToLose} vezes seguidas.` : `${oppName()} deixou o tempo acabar ${RULES.strikesToLose} vezes seguidas.`, 1800); renderBattle(); await sleep(1600); }
        finish(e.winner); return;
    }
  }
}
// aplica uma jogada do motor: mostra o motivo se não valeu; senão anima e segue o jogo
async function run(res, { chain = true } = {}) {
  const st = B.st;
  if (!res.ok) { toast(res.why); return false; }
  st.busy = true;
  ghostsFor(res.events);
  await play(res.events);
  if (B.st !== st) return true;
  st.busy = false; st.ghosts = {}; renderBattle();
  const g = st.g;
  if (g.phase === 'main' && chain && res.events.some(e => e.t === 'turn')) {
    if (!isPvp() && g.cur === opK()) { await sleep(900); aiTurn(opK()); }
    else if (st.auto && g.cur === myK()) { await sleep(900); aiTurn(myK()); }
  }
  autoEndCheck(st);
  return true;
}
// sem nada mais para fazer no turno: passa a vez sozinho (avisa antes e confere de novo)
async function autoEndCheck(st) {
  const g = st.g;
  if (st.ended || st.auto || st.autoEnding || g.phase !== 'main' || g.cur !== myK() || E.canDoAnything(g, myK())) return;
  st.autoEnding = true;
  await sleep(700);
  if (B.st === st && myMain() && !E.canDoAnything(st.g, myK())) {
    showBanner('Sem ações possíveis · passando o turno', 1200); clearSel();
    await sleep(1100);
    if (B.st === st && myMain() && !E.canDoAnything(st.g, myK())) doMove('endTurn', []);
  }
  st.autoEnding = false;
}
function finish(winnerSide) {
  const st = B.st; if (st.ended) return;
  st.ended = true; st.busy = false; st.sel = null;
  const win = winnerSide === myK();
  if (isPvp()) { // partida online: o servidor confere o fim e dá a EXP (vencer +25, perder +10; moedas só nas missões)
    pvpFinish();
    showBanner(win ? 'Vitória!' : 'Derrota…', 3000); renderBattle();
    const mid = st.pvp.id, side = myK(), ranked = !!PVP.ranked;
    setTimeout(() => go('result', { win, opp: { id: 'pvp', name: oppName() }, exp: win ? ECONOMY.pvpWinExp : ECONOMY.pvpLoseExp, first: false, pvp: true, mid, side, ranked }), 1900);
    return;
  }
  if (online()) { // com conta, quem dá a EXP é o servidor
    showBanner(win ? 'Vitória!' : 'Derrota…', 3000); renderBattle();
    const t0 = Date.now(), toResult = (exp, first, gold) => setTimeout(() => go('result', { win, opp: st.opp, exp, first, gold }), Math.max(0, 1900 - (Date.now() - t0)));
    econ('battle_finish', { p_opp: st.opp.id, p_win: win }).then(r => toResult(r.exp, r.first, r.gold)).catch(e => { toast(econErr(e)); toResult(0, false); });
    return;
  }
  bumpStat('battles'); if (win) bumpStat('wins');
  const first = win && st.opp.id !== 'rand' && !S.progress[st.opp.id];
  if (win && st.opp.id !== 'rand') S.progress[st.opp.id] = true;
  const o = st.opp || {}, exp = win ? (o.expWin ?? ECONOMY.winExp) : (o.expLose ?? ECONOMY.loseExp); gainExp(exp);
  const gold = first ? (o.firstGold || 0) : 0; S.gold += gold; save();   // EXP; moedas só se o oponente der na 1ª vitória
  showBanner(win ? 'Vitória!' : 'Derrota…', 3000); renderBattle();
  setTimeout(() => go('result', { win, opp: st.opp, exp, first, gold }), 1900);
}

/* ---------------- IA ---------------- */
function aiSlotFor(s, inst) {
  const pref = C(inst).range === 'melee' ? [1, 0, 2, 4, 3, 5] : [4, 3, 5, 1, 0, 2];
  // a linha de frente nunca fica vazia se der para evitar
  if (![0, 1, 2].some(i => s.field[i])) return pref.find(i => i < 3 && !s.field[i]);
  return pref.find(i => !s.field[i]);
}
function aiPlace(who) {
  const g = G(), s = g[who];
  for (let i = s.hand.length - 1; i >= 0; i--) {
    if (!E.isChar(s.hand[i]) || !E.canPlaceMore(g, who)) continue;
    E.place(g, who, i, aiSlotFor(s, s.hand[i]));
  }
}
// quanto vale usar esta habilidade neste alvo (só estimativa, não muda o estado)
function scoreAttack(g, who, idx, ai, t) {
  const s = g[who], o = g[E.other(who)], a = s.field[idx], atk = E.atkOf(a, ai);
  let v = 0;
  const p = atk.fx.coin ? .5 : 1;
  if (atk.support) {
    E.hitsFor(atk, s, t).forEach(i => { const x = s.field[i]; if (!x) return;
      if (atk.fx.mend) v += Math.min(x.dmg, atk.fx.mend) * p;
      if (atk.fx.aid && !E.hasSt(x, atk.fx.aid[0])) v += 1.5 * p; });
    return v;
  }
  const hits = atk.area === 'none' ? [] : E.hitsFor(atk, o, t);
  hits.forEach(i => {
    const d = o.field[i]; if (!d) return;
    const dmg = E.calcDmg(g, who, a, atk, d), left = E.hpLeft(d);
    v += Math.min(dmg, left) * p;
    if (dmg >= left) v += 5 * p;
    if (atk.fx.hit && !E.hasSt(d, atk.fx.hit[0]) && !E.immune(d, atk.fx.hit[0])) v += 1.5;
  });
  if (atk.fx.self && !E.hasSt(a, atk.fx.self[0])) v += 1.5;
  if (atk.fx.allies) s.field.forEach(x => { if (x && !E.hasSt(x, atk.fx.allies[0])) v += 1; });
  if (atk.fx.heal) v += Math.min(a.dmg, atk.fx.heal);
  if (atk.fx.healAll) s.field.forEach(x => { if (x) v += Math.min(x.dmg, atk.fx.healAll); });
  return v;
}
// IA: em quem usar o item ([alvo, segundo alvo]) ou null para guardar a carta
function aiItem(g, who, c) {
  const s = g[who], o = g[E.other(who)], tt = E.itemTargets(g, who, c), n = +c.n || 0;
  const left = x => E.hpLeft(x), lost = x => x.dmg;
  const by = (arr, f, side) => arr.slice().sort((a, b) => f(side.field[b]) - f(side.field[a]))[0];
  const m = bestMove(g, who), negs = x => E.negOf(x).length;
  switch (c.effect) {
    case 'heal': { const i = by(tt, lost, s); return s.field[i].dmg >= Math.max(2, Math.min(4, n - 1)) ? [i, null] : null; }
    case 'cleanse': case 'ready': return [tt[0], null];
    case 'buff': case 'vampiro': return m ? [null, null] : null;
    case 'espada': case 'machado': case 'energia': return m && tt.includes(m.idx) ? [m.idx, null] : null;
    case 'capacete': case 'armadura': case 'escudo': case 'manto': { const i = by(tt, x => -left(x), s); return left(s.field[i]) < C(s.field[i]).hp * .7 ? [i, null] : null; }
    case 'adaga': case 'arco': case 'veneno': return [by(tt, x => -left(x), o), null];
    case 'isolamento': case 'amuleto': case 'retirada': return [by(tt, left, o), null];
    case 'anel': {
      const a = by(tt, x => -left(x), s), d = by(E.itemTargets2(g, who, c, a), left, o);
      return Math.min(left(o.field[d]), C(s.field[a]).hp) - left(s.field[a]) >= 10 ? [a, d] : null;
    }
    case 'ampulheta': {
      const cnt = (sd, neg) => E.occupied(sd).reduce((v, i) => v + Object.keys(sd.field[i].st).filter(k => !!STATUS[k].neg === neg).length, 0);
      return cnt(s, true) + cnt(o, false) > cnt(s, false) + cnt(o, true) ? [null, null] : null;
    }
    case 'seek': case 'passe': return E.canPlaceMore(g, who) ? [null, null] : null;
    case 'bota': return null;
  }
  return tt ? [tt[0], null] : [null, null];
}
function bestMove(g, who) {
  const s = g[who];
  let best = null;
  E.occupied(s).forEach(idx => {
    atksOf(C(s.field[idx])).forEach((atk, ai) => {
      if (!E.canAttack(g, who, idx, ai)) return;
      (E.clickTargets(g, who, idx, ai) || [null]).forEach(t => {
        const v = scoreAttack(g, who, idx, ai, t);
        const key = v / (1 + .3 * (E.lvlOf(atk) - 1)) + v * .01;   // recarga longa pesa um pouco
        if (v > 0 && (!best || key > best.key)) best = { idx, ai, t, key };
      });
    });
  });
  return best;
}
// a IA joga pelo lado `who` (o adversário contra a IA, ou este jogador com o "Auto" ligado)
async function aiTurn(who) {
  const st = B.st, g = st.g; if (g.phase !== 'main' || g.cur !== who) return;
  const s = g[who], mine = who === myK();
  // com o "Auto" deste jogador numa partida online, as jogadas também vão para o outro aparelho
  const act = (a, args, opts) => (mine ? doMove(a, args, opts) : run(E[a](g, who, ...args), opts));
  const placeAll = () => {
    for (let i = s.hand.length - 1; i >= 0; i--) {
      if (!E.isChar(s.hand[i]) || !E.canPlaceMore(g, who)) continue;
      const slot = aiSlotFor(s, s.hand[i]);
      if (mine) { const r = E.place(g, who, i, slot); if (r.ok && isPvp()) pvpSend({ who, a: 'place', args: [i, slot] }); } else E.place(g, who, i, slot);
    }
  };
  st.busy = true;
  const step = async () => { renderBattle(); await sleep(550); };
  const stillAuto = () => B.st === st && g.phase === 'main' && g.cur === who && (!mine || st.auto);
  // 1. Personagens
  if (stillAuto() && s.hand.some(E.isChar) && E.canPlaceMore(g, who)) { placeAll(); await step(); }
  // 2. Itens
  for (let i = s.hand.length - 1; i >= 0 && stillAuto(); i--) {
    const h = s.hand[i]; if (!h || E.isChar(h) || !E.canPlay(g, who, i)) continue;
    const pick = aiItem(g, who, C(h)); if (!pick) continue;
    await act('useItem', [i, ...pick], { chain: false }); st.busy = true; await sleep(300);
    if (g.phase !== 'main' || g.cur !== who) return;
    i = s.hand.length;
  }
  if (stillAuto() && s.hand.some(E.isChar) && E.canPlaceMore(g, who)) { placeAll(); await step(); }
  // 3. Por último, a ação do turno (só 1 personagem age, e agir passa a vez)
  for (let guard = 0; guard < 12 && stillAuto(); guard++) {
    const m = bestMove(g, who); if (!m) break;
    await act('attack', [m.idx, m.ai, m.t], { chain: !RULES.endTurnOnAct });
    if (g.phase !== 'main' || g.cur !== who) return;
    st.busy = true; await sleep(250);
  }
  if (B.st !== st || g.phase !== 'main' || g.cur !== who) return;
  if (mine && !st.auto) { st.busy = false; renderBattle(); return; }
  await sleep(400);
  await act('endTurn', []);
}

/* ---------------- interação do jogador ---------------- */
const myMain = () => { const st = B.st; return st && st.g.cur === myK() && st.g.phase === 'main' && !st.busy && !st.auto; };
let bannerTimer;
function showBanner(msg, ms = 1500) {
  const st = B.st; st.banner = msg; st.bannerPersist = false;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { if (B.st === st && !st.bannerPersist) { st.banner = null; renderBattle(); } }, ms);
}
function setSel(sel, msg) { const st = B.st; st.sel = sel; st.banner = msg; st.bannerPersist = true; renderBattle(); }
function clearSel() {
  const st = B.st, g = st.g, waiting = g.phase === 'setup' && g.ready && g.ready[myK()];
  st.sel = null;
  st.banner = g.phase === 'setup' ? (waiting ? `Esperando ${oppName()} ficar pronto…` : setupMsg()) : null;
  st.bannerPersist = g.phase === 'setup';
}

function onBattle(el) {
  const st = B.st; if (!st) return;
  const g = st.g, k = el.dataset.b;
  if (k === 'menu') return battleMenu();
  if (k === 'close') return closeModal();
  if (k === 'quit') { closeModal(); if (g.phase !== 'over') doMove('concede', []); return; }
  if (g.phase === 'over') return;
  if (k === 'auto') {
    st.auto = !st.auto; clearSel(); renderBattle();
    if (st.auto && g.cur === myK() && g.phase === 'main' && !st.busy) aiTurn(myK());
    return;
  }
  if (k === 'cancel') { clearSel(); renderBattle(); return; }
  if (k === 'unplace') { closeModal(); doMove('unplace', [+el.dataset.pos], { chain: false }); return; }
  if (k === 'ready') return finishSetup();
  if (k === 'hand') return onHand(+el.dataset.i);
  if (k === 'slot') return onSlot(el.dataset.side, +el.dataset.pos);
  if (k === 'end') { if (myMain()) { clearSel(); doMove('endTurn', []); } return; }
  if (k === 'atk') {
    closeModal(); if (!myMain()) return;
    const idx = +el.dataset.idx, ai = +el.dataset.ai, atk = E.atkOf(g[myK()].field[idx], ai);
    const ct = E.clickTargets(g, myK(), idx, ai);
    // com um alvo só, ataca direto; se há inimigos fora do alcance, o jogador confirma e vê por quê
    if (ct && (ct.length > 1 || outOfReach({ kind: 'attack', idx, ai }).length)) return setSel({ kind: 'attack', idx, ai }, atk.support ? (atk.area === 'line' ? 'Escolha a fila (toque num aliado)' : 'Escolha o aliado')
      : atk.area === 'line' ? 'Escolha a fila (toque num alvo)' : 'Escolha o alvo');
    doMove('attack', [idx, ai, ct ? ct[0] : null]); return;
  }
  if (k === 'play') {
    closeModal(); if (!myMain() && g.phase !== 'setup') return;
    const hi = +el.dataset.i, h = g[myK()].hand[hi], c = C(h);
    if (c.kind === 'criatura') return setSel({ kind: 'place', hi }, 'Escolha um espaço vazio');
    const tt = E.itemTargets(g, myK(), c), two = (ITEM_FX[c.effect] || {}).two;
    if (tt) {
      if (tt.length === 1 && !two) { doMove('useItem', [hi, tt[0]], { chain: false }); return; }
      return setSel({ kind: 'item', hi }, E.itemSide(c) === 'op' ? `Escolha o alvo de ${c.name}` : `Escolha quem recebe ${c.name}`);
    }
    doMove('useItem', [hi, null], { chain: false }); return;
  }
}
function onHand(i) {
  const g = G(), me = g[myK()], h = me.hand[i]; if (!h) return;
  const c = C(h);
  if (g.phase === 'setup') {
    if (g.ready && g.ready[myK()]) { toast('Você já está pronto'); return; }
    if (!E.isChar(h)) { toast('Na preparação, coloque apenas personagens'); return; }
    if (!E.canPlaceMore(g, myK())) { toast(limitMsg()); return; }
    return setSel({ kind: 'place', hi: i }, 'Escolha um espaço vazio');
  }
  const ok = myMain() && E.canPlay(g, myK(), i);
  const label = c.kind === 'criatura' ? 'Colocar em campo' : 'Usar';
  let why = '';
  if (myMain() && !ok) why = c.kind === 'criatura' ? (me.field.includes(null) ? limitMsg() : 'Todos os espaços estão ocupados.') : 'Não há efeito para usar agora.';
  modal(`<div style="width:78%;margin:0 auto">${cardHTML(c)}</div>
    ${why ? `<div class="prev-stat">${why}</div>` : ''}
    <div class="prev-act"><button class="pill" data-b="close">Fechar</button>${ok ? `<button class="btn-main" data-b="play" data-i="${i}">${label}</button>` : ''}</div>`, 'clear');
}
// alvos possíveis para a seleção atual, por lado da tela
function selTargets() {
  const st = B.st, g = st.g, sel = st.sel, me = g[myK()]; if (!sel) return { me: [], op: [] };
  if (sel.kind === 'place') return { me: E.canPlaceMore(g, myK()) ? [0, 1, 2, 3, 4, 5].filter(i => !me.field[i]) : [], op: [] };
  if (sel.kind === 'item') { const c = C(me.hand[sel.hi]), first = sel.first != null;
    const t = (first ? E.itemTargets2(g, myK(), c, sel.first) : E.itemTargets(g, myK(), c)) || [], side = first ? ITEM_FX[c.effect].two : E.itemSide(c);
    return side === 'op' ? { me: [], op: t } : { me: t, op: [] }; }
  if (sel.kind === 'attack') { const atk = E.atkOf(me.field[sel.idx], sel.ai), t = E.clickTargets(g, myK(), sel.idx, sel.ai) || [];
    return atk.support ? { me: t, op: [] } : { me: [], op: t }; }
  return { me: [], op: [] };
}
// personagens do oponente que a habilidade escolhida não consegue atingir de jeito nenhum
function outOfReach(sel) {
  if (!sel || sel.kind !== 'attack') return [];
  const g = G(), a = g[myK()].field[sel.idx], atk = a && E.atkOf(a, sel.ai), op = g[opK()];
  if (!atk || atk.support) return [];
  const hit = new Set((E.clickTargets(g, myK(), sel.idx, sel.ai) || [null]).flatMap(t => E.hitsFor(atk, op, t)));
  return E.occupied(op).filter(i => !hit.has(i));
}
function onSlot(view, pos) {
  const st = B.st, g = st.g, s = g[eng(view)], inst = s.field[pos];
  if (st.sel) {
    const sel = st.sel, okT = selTargets()[view].includes(pos);
    if (!okT) {
      if (sel.kind === 'attack' && view === 'op' && inst) toast(outOfReach(sel).includes(pos) ? 'Fora de alcance: corpo a corpo só acerta a linha de frente' : 'Toque em quem está na frente desta fila');
      return;
    }
    clearSel();
    if (sel.kind === 'place') { doMove('place', [sel.hi, pos], { chain: false }); return; }
    if (sel.kind === 'item') {
      const c = C(g[myK()].hand[sel.hi]), two = (ITEM_FX[c.effect] || {}).two;
      if (two && sel.first == null) return setSel({ ...sel, first: pos }, c.effect === 'bota' ? 'Escolha para onde ele vai' : 'Escolha o personagem do adversário');
      doMove('useItem', sel.first != null ? [sel.hi, sel.first, pos] : [sel.hi, pos], { chain: false }); return;
    }
    if (sel.kind === 'attack') { doMove('attack', [sel.idx, sel.ai, pos]); return; }
    renderBattle(); return;
  }
  if (g.phase === 'setup' && view === 'me' && inst) { // na preparação: ver a carta e, se quiser, devolver à mão
    const locked = g.ready && g.ready[myK()];
    modal(`<div style="width:78%;margin:0 auto">${cardHTML(C(inst))}</div>${statusLine(inst)}
      <div class="prev-act"><button class="pill" data-b="close">Fechar</button>${locked ? '' : `<button class="btn-main" data-b="unplace" data-pos="${pos}">Devolver à mão</button>`}</div>`, 'clear');
    return;
  }
  if (!inst) return;
  if (view === 'me' && myMain()) return attackMenu(pos);
  modal(`<div style="width:78%;margin:0 auto">${cardHTML(C(inst))}</div>${statusLine(inst)}
    <div class="prev-act"><button class="pill" data-b="close">Fechar</button></div>`, 'clear');
}
function statusLine(x) {
  const sts = Object.keys(x.st).map(k => `${STATUS[k].ic} ${stText([k, x.st[k], E.stPow(x, k), x.sv[k] && x.sv[k].c])}`).join(' · ');
  const cds = atksOf(C(x)).map((a, ai) => [a, E.cdOf(x, ai)]).filter(([, n]) => n > 0).map(([a, n]) => `${esc(a.name)} volta em ${n === 1 ? '1 turno' : n + ' turnos'}`).join(' · ');
  return `<div class="prev-stat">PV ${Math.max(0, E.hpLeft(x))}/${C(x).hp}${cds ? ' · ' + cds : ''}${sts ? ' · ' + sts : ''}</div>`;
}
function attackMenu(idx) {
  const g = G(), me = g[myK()], a = me.field[idx], c = C(a);
  const bonus = me.buff + E.modOf(a, 'out');
  const all = atksOf(c);
  // símbolo do alcance, sem caixa, depois das habilidades
  const reach = `<div class="atk-fists"><span class="atk-rg">${reachHTML(c)}</span></div>`;
  const atks = all.map((x, ai) => {
    const why = E.whyNot(g, myK(), idx, ai);
    const dmg = x.support ? (x.fx.mend ? '+' + x.fx.mend : '') : x.dmg ? Math.max(0, x.dmg + bonus) : '';
    return `<button class="atk-btn" data-b="atk" data-idx="${idx}" data-ai="${ai}" ${why ? 'disabled' : ''}>${paHTML(E.lvlOf(x), E.lvlOf(x))}<b>${esc(x.name)}</b>${areaHTML(x.area, x.lvl)}<span class="d">${dmg}</span><small>${x.support ? 'Suporte · ' : ''}${AREAS[x.area].n}${x.text ? ' · ' + esc(x.text) : ''}${why ? ` <em>(${why})</em>` : ''}</small></button>`;
  }).join('');
  modal(`<div class="atk-menu">${cardHTML(c)}<div class="atk-list">${atks}${reach}</div></div>`, 'clear');
}
function battleMenu() {
  modal(`<div class="mod"><h3>Menu da batalha</h3>
    <div class="list" style="padding:0">
      <div class="li" data-b="close">${icon('back')}<div class="grow"><b>Continuar</b></div></div>
      <div class="li" data-act="rules">${icon('help')}<div class="grow"><b>Regras</b></div></div>
      ${isPvp() ? `<div class="li" data-act="pvpLeave">${icon('back')}<div class="grow"><b>Sair por enquanto</b><small>A partida continua; volte por Batalha → Contra ou Fila</small></div></div>` : ''}
      <div class="li" data-b="quit">${icon('close')}<div class="grow"><b>Desistir</b><small>Conta como derrota</small></div></div>
    </div></div>`);
}

/* ---------------- tempo do turno (todas as partidas) ----------------
   Cada turno (e a preparação) tem RULES.turnSeconds. No lugar de um relógio, a linha do meio do campo encolhe
   até sumir. Online quem confere é o servidor; contra a IA, battleClock. */
const turnMs = () => (RULES.turnSeconds || 20) * 1000 - (Date.now() - (B.st.turnT0 || Date.now()));
const turnLeft = () => Math.max(0, Math.ceil(turnMs() / 1000));
const turnFrac = () => Math.min(1, Math.max(0, turnMs() / ((RULES.turnSeconds || 20) * 1000)));
// a parte da linha do meio que mostra o tempo
function timeBarHTML() {
  const g = G(); if (g.phase !== 'main' && g.phase !== 'setup') return '';
  const mine = g.phase === 'setup' ? !(g.ready && g.ready[myK()]) : g.cur === myK(), f = turnFrac();
  return `<i id="bttime" class="${mine ? 'mine' : ''} ${f <= .3 ? 'low' : ''}" style="transform:scaleX(${f})"></i>`;
}
// chamado a cada instante pelo relógio de js/pvp.js
function tickTimeBar() {
  const el = $('#bttime'); if (!el) return;
  const f = turnFrac(); el.style.transform = `scaleX(${f})`; el.classList.toggle('low', f <= .3);
}

/* ---------------- render ---------------- */
function slotHTML(view, pos, tg) {
  const st = B.st, g = st.g, k = eng(view), inst = g[k].field[pos] || (st.ghosts[k] || {})[pos];
  const can = view === 'me' && inst && myMain() && !st.sel && E.canAnyAttack(g, myK(), pos);
  const done = k === g.cur && inst && g.phase === 'main' && !!g[k].acted && !E.canAnyAttack(g, k, pos);
  const out = view === 'op' && inst && outOfReach(st.sel).includes(pos);
  const cls = `sl ${tg.includes(pos) ? 'tgt' : ''} ${can ? 'can' : ''} ${done ? 'done' : ''} ${out ? 'out' : ''} ${inst && st.fx[inst.uid] ? st.fx[inst.uid] : ''}`;
  if (!inst) return `<div class="${cls}" data-b="slot" data-side="${view}" data-pos="${pos}"><div class="ph"></div></div>`;
  const c = C(inst), hp = Math.max(0, E.hpLeft(inst)), pct = hp / c.hp * 100, pop = st.pops && st.pops[inst.uid];
  return `<div class="${cls}" data-b="slot" data-side="${view}" data-pos="${pos}">
    <div class="hp">${hp}<span class="bar ${pct <= 25 ? 'low' : pct <= 50 ? 'mid' : ''}"><i style="width:${pct}%"></i></span></div>
    ${cardHTML(c)}
    <div class="sts">${Object.keys(inst.st).map(k2 => `<i class="${STATUS[k2].neg ? 'neg' : 'pos'}" title="${stText([k2, inst.st[k2], E.stPow(inst, k2), inst.sv[k2] && inst.sv[k2].c])}">${STATUS[k2].ic}<b>${inst.st[k2]}</b></i>`).join('')}</div>
    ${pop ? `<div class="pop" ${pop.heal ? 'style="color:#2fd08a"' : ''}>${pop.txt}</div>` : ''}
    ${out ? '' : muBadge(st, view, inst)}
  </div>`;
}
// durante a escolha do alvo: quanto o atacante ganha contra este personagem (verde = muito, cinza = pouco)
function muBadge(st, view, inst) {
  const sel = st.sel; if (!sel || sel.kind !== 'attack' || view !== 'op') return '';
  const a = st.g[myK()].field[sel.idx]; if (!a) return '';
  const m = matchup(C(a), C(inst)), wet = E.weakMod(C(a), inst);
  if (wet) { m.parts.push({ n: 'Molhado', v: wet }); m.total += wet; }
  if (!m.total) return '';
  return `<div class="mu ${m.total >= 15 ? 'up' : m.total <= 8 ? 'low' : 'mid'}" title="${m.parts.map(p => `${p.n} ${p.v > 0 ? '+' : ''}${p.v}`).join(' · ')}">${m.total > 0 ? '+' : ''}${m.total}</div>`;
}
/* cenário: as cores e a imagem do cenário (ARENAS em js/data.js) viram variáveis do CSS da arena (.bt) */
const hexOk = (v, d) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : d);
const rgbOf = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(','); };
function arenaStyle(a) {
  a = a || {};
  const L = rgbOf(hexOk(a.light, '#ffaa46')), img = /^(https:\/\/|blob:)/.test(a.img || '') ? `url("${String(a.img).replace(/["\\\s()]/g, encodeURIComponent)}")` : 'none';
  return [['--floor', hexOk(a.floor, '#b38d5a')], ['--floor2', hexOk(a.floor2, '#5b4227')], ['--wall', hexOk(a.wall, '#2e241b')], ['--rim-op', hexOk(a.rimOp, '#7d3a2a')],
    ['--rim-me', hexOk(a.rimMe, '#2c4f7c')], ['--rim-side', hexOk(a.rimSide, '#5d5346')], ['--torch', `rgba(${L},${a.torches === false ? 0 : .38})`], ['--glow', `rgba(${L},.22)`],
    ['--ln', a.lines === false ? 0 : 1], ['--img', img]].map(([k, v]) => `${k}:${v}`).join(';');
}
// cenário da batalha atual: o do oponente da Progressão; online e aleatório, o primeiro
const battleArena = st => arenaOf(st && !st.pvp && st.opp && st.opp.arena);
function renderBattle() {
  const st = B.st, root = $('#bt'); if (!st || !root) return;
  root.setAttribute('style', arenaStyle(battleArena(st)));
  const g = st.g, me = g[myK()], op = g[opK()], tg = selTargets();
  const n = me.hand.length, ov = n <= 5 ? -4 : -Math.min(30, 4 + (n - 5) * 5);
  const iAmReady = g.phase === 'setup' && g.ready && g.ready[myK()];
  let mid = '';
  if (g.phase === 'setup') mid = `<button class="endbtn" data-b="ready" ${E.occupied(me).length && !iAmReady ? '' : 'disabled'}>${iAmReady ? 'Esperando…' : 'Pronto'}</button>`;
  const row = (view, ids) => `<div class="frow">${ids.map(i => slotHTML(view, i, tg[view])).join('')}</div>`;
  root.innerHTML = `
    <div class="bt-ring"></div><div class="bt-line timed">${timeBarHTML()}</div>
    <div class="bt-oppbar"><span>${esc(isPvp() ? op.name || 'Adversário' : 'Oponente')}</span></div>
    <div class="bt-ohand">${op.hand.map((_, i) => `<div class="cback" style="--r:${(i - (op.hand.length - 1) / 2) * 7}deg"></div>`).join('')}</div>
    <div class="pile o"><div class="cback"></div><span>${op.deck.length}</span></div>
    <div class="bt-field">
      <div class="fside op">${row('op', [3, 4, 5])}${row('op', [0, 1, 2])}</div>
      <div class="fside me">${row('me', [0, 1, 2])}${row('me', [3, 4, 5])}</div>
    </div>
    ${mid}
    ${g.phase !== 'setup' ? `<div class="auto" data-b="auto"><span class="sw ${st.auto ? 'on' : ''}"></span>Auto</div>` : ''}
    <button class="bt-menu" data-b="menu">${icon('menu')}</button>
    <div class="pile m"><div class="cback"></div><span>${me.deck.length}</span></div>
    <div class="bt-hand" style="--ov:${ov}px">${me.hand.map((h, i) => {
      const off = i - (n - 1) / 2, playable = g.phase === 'setup' ? E.canPlay(g, myK(), i) : (myMain() && E.canPlay(g, myK(), i));
      const picked = st.sel && st.sel.hi === i && st.sel.kind !== 'attack';
      return `<div class="hc ${playable ? 'playable' : ''} ${picked ? 'picked' : ''}" data-b="hand" data-i="${i}" style="--r:${off * 3}deg;--y:${Math.abs(off) * 3}px">${cardHTML(C(h))}</div>`; }).join('')}</div>
    <div class="bt-mybar"><span>${esc(S.name)}</span></div>
    ${g.cur && g.phase === 'main' ? `<div class="turnflag ${g.cur === myK() ? 'me' : 'op'}">${g.cur === myK() ? 'Seu turno' : (isPvp() ? esc(op.name || 'Adversário') : 'Oponente')}</div>` : ''}
    ${st.banner ? `<div class="bt-banner ${st.bannerPersist ? 'persist' : ''}">${esc(st.banner)}${st.sel ? '<button data-b="cancel">✕</button>' : ''}</div>` : ''}`;
}
