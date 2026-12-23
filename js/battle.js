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
let battleWait = false;
async function startBattle(opp) {
  if (battleWait) return;   // toque duplo em Batalhar
  const ids = knownIds(deckIds());
  let solo = null;
  if (online()) {
    // com conta: o servidor confere o baralho, sorteia a semente e, no fim, refaz a partida para dar a recompensa
    if (ids.some(localOnly)) toast('Baralho com rascunho do Editor: esta batalha não vale recompensa.');
    else {
      battleWait = true;
      try { solo = await econ('battle_start', { p_opp: opp.id, p_deck: ids }); }
      catch (e) {
        if (/baralho_|nivel_baixo|oponente_|tempo_esgotado/.test(String(e && e.message))) { toast(econErr(e)); return; }
        toast('Sem resposta do servidor: esta batalha não vale recompensa.');
      } finally { battleWait = false; }
      if (solo && [...solo.deck, ...solo.op_deck].some(id => !CARD[id])) { toast('As cartas do jogo mudaram. Recarregue a página.'); return; }
    }
  }
  const g = E.create({ seed: solo ? Number(solo.seed) : E.newSeed(), mode: 'tatico',   // toda batalha é no tabuleiro (as online também, ver js/pvp.js)
    me: { name: S.name, type: S.deck, ids: solo ? solo.deck : ids },
    op: { name: 'Oponente', type: opp.type, ids: solo ? solo.op_deck : oppDeck(opp) } });
  openBattle({ g, lk: 'me', opp });
  B.st.solo = solo && solo.id; B.st.log = [];   // as jogadas deste jogador, para o servidor refazer a partida
  go('battleScr');
  battleOpening();
}
// começo da partida (não há preparação: o turno 1 já está aberto): avisa quem começa e, se for a IA, ela joga
function battleOpening() {
  const g = G(); if (g.phase !== 'main' || g.turn !== 1) return;
  run({ ok: true, events: [{ t: 'first', who: g.cur }, { t: 'turn', who: g.cur }] });
}
// abre a tela com um estado do motor (contra a IA ou numa partida online)
function openBattle({ g, lk, opp, pvp = null, turnT0 = Date.now() }) {
  B.st = { g, lk, opp, pvp, turnT0, sel: null, fx: {}, pops: null, ghosts: {}, banner: null,
    bannerPersist: false, busy: false, auto: false, ended: false, q: Promise.resolve() };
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
    if (isPvp() || st.busy || turnLeft() > 0) return;
    if (g.phase === 'main' && g.cur === myK()) { clearSel(); closeModal(); doMove('timeout', []); }
  }, 200);
}
/* ---------------- jogadas deste jogador ----------------
   Aplica no motor, anima e, numa partida online, manda para o outro aparelho. */
function doMove(a, args, opts) {
  const res = E[a](G(), myK(), ...args);
  if (res.ok) noteMove(a, args);
  return run(res, opts);
}
// jogada que valeu: online vai para o servidor na hora; contra o computador fica anotada até o fim
function noteMove(a, args) {
  if (isPvp()) pvpSend({ who: myK(), a, args }); else if (B.st.log) B.st.log.push({ a, args });
}
/* fim da partida contra o computador: a função pvp-move refaz tudo e devolve a recompensa. Pode repetir o pedido: paga uma vez só. */
async function soloFinish(st) {
  for (let t = 0; ; t++) {
    const { data, error } = await withTimeout(SB.functions.invoke('pvp-move', { body: { solo: st.solo, moves: st.log } }), 15000).catch(error => ({ error }));
    if (!error) { if (data.state) applyEcon(data.state, true); return data; }
    let body = null; try { body = await error.context.json(); } catch (e) {}
    if (body && body.error && body.error !== 'servidor') throw new Error(body.error);
    if (t >= 2) throw new Error(body && body.why ? body.why : error.message);
    await sleep(1500);
  }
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
  events.forEach(e => { if (e.t === 'terko') st.terGhost = e.ghost; if (e.t === 'ko') e.ghosts.forEach(([pos, inst]) => { (st.ghosts[e.side] = st.ghosts[e.side] || {})[pos] = inst; }); });
}
const oppName = () => (isPvp() ? G()[opK()].name || 'Adversário' : 'O oponente');
// limite de personagens em campo deste jogador agora, como texto
const limitMsg = () => { const n = E.fieldLimit(G(), myK()); return `Limite de ${n} ${n === 1 ? 'personagem' : 'personagens'} em campo agora (é o número do turno da partida, até ${RULES.fieldMax}).`; };
async function play(events) {
  const st = B.st;
  for (const e of events) {
    if (B.st !== st || current !== 'battleScr') return;
    const mine = e.who === myK();
    switch (e.t) {
      case 'place': st.fx = { [e.uid]: 'evo' }; if (e.evo) showBanner(`${e.from} evoluiu para ${e.name}!`, 1300); renderBattle(); if (e.evo) { await sleep(900); st.fx = {}; } break;
      case 'move': await tacMoveAnim(e); break;
      case 'terrain': st.fx = { [e.uid]: 'evo' }; showBanner(`${mine ? 'Você jogou' : `${oppName()} jogou`} ${e.name}`, 1300); renderBattle(); await sleep(900); st.fx = {}; break;
      case 'hist': showBanner(`${mine ? 'Missão concluída' : `${oppName()} concluiu a missão`}: ${e.name}! A recompensa vale até o fim do jogo.`, 1800); renderBattle(); await sleep(1300); break;
      case 'terko':
        st.fx = { [e.uid]: 'ko' }; renderBattle(); await sleep(650);
        st.fx = {}; st.terGhost = null; showBanner(`O terreno ${e.name} foi destruído!`, 1300); renderBattle(); await sleep(1000); break;
      case 'first': st.turnT0 = Date.now(); st.bannerPersist = false; showBanner(mine ? 'Você começa: coloque 1 personagem.' : `${oppName()} começa.`, 1700); renderBattle(); await sleep(1800); break;
      case 'timeout':
        showBanner(mine ? `Seu tempo acabou! (${e.n} de ${e.max})` : `O tempo de ${oppName()} acabou (${e.n} de ${e.max})`, 1800);
        st.sel = null; closeModal(); renderBattle(); await sleep(1200); break;
      case 'turn': { st.turnT0 = Date.now(); st.sel = null;
        const lim = E.fieldLimit(G(), myK()), grew = mine && G().turn <= RULES.fieldMax;
        showBanner(mine ? (grew ? `Turno ${G().turn} · até ${lim} ${lim === 1 ? 'personagem' : 'personagens'} em campo` : `Seu turno · turno ${G().turn}`) : (isPvp() ? `Vez de ${oppName()}` : 'Turno do oponente'), grew ? 1600 : 1100); renderBattle(); break; }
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
  st.busy = false; st.ghosts = {}; st.terGhost = null; renderBattle();
  const g = st.g;
  if (g.phase === 'main' && chain && res.events.some(e => e.t === 'turn')) {
    if (!isPvp() && g.cur === opK()) { await sleep(900); aiTurn(opK()); }
    else if (st.auto && g.cur === myK()) { await sleep(900); aiTurn(myK()); }
  } else if (g.phase === 'main' && st.auto && g.cur === myK() && !st.aiOn && !st.busy) aiTurn(myK());   // Auto ligado no meio de uma animação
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
  const win = winnerSide === myK(), draw = winnerSide == null;   // modo Tático: no turno 99 é empate
  if (isPvp()) { // partida online: o servidor confere o fim e dá a EXP (vencer +25, perder +10; essências só nas missões)
    pvpFinish();
    showBanner(win ? 'Vitória!' : draw ? 'Empate' : 'Derrota…', 3000); renderBattle();
    const mid = st.pvp.id, side = myK(), ranked = !!PVP.ranked;   // empate (turno 99): o servidor não dá EXP nem mexe no ranking
    setTimeout(() => go('result', { win, draw, opp: { id: 'pvp', oid: B.st.opp.oid, name: oppName() }, exp: win ? ECONOMY.pvpWinExp : draw ? 0 : ECONOMY.pvpLoseExp, first: false, pvp: true, mid, side, ranked }), 1900);
    return;
  }
  if (online()) { // com conta, quem dá a EXP é o servidor
    showBanner(win ? 'Vitória!' : draw ? 'Empate' : 'Derrota…', 3000); renderBattle();
    const t0 = Date.now(), toResult = (exp, first, gold) => setTimeout(() => go('result', { win, draw, opp: st.opp, exp, first, gold }), Math.max(0, 1900 - (Date.now() - t0)));
    if (!st.solo) { toResult(0, false, 0); return; }   // começou sem o servidor: sem recompensa (o aviso saiu no começo)
    soloFinish(st).then(r => toResult(r.exp, r.first, r.gold)).catch(e => { toast(econErr(e)); toResult(0, false); });
    return;
  }
  bumpStat('battles'); if (win) bumpStat('wins');
  if (st.opp.id !== 'rand') { bumpStat('prog_battles'); if (win) { bumpStat('prog_wins'); bumpStat('pw:' + st.opp.id); } }   // missões da Progressão
  const first = win && st.opp.id !== 'rand' && !S.progress[st.opp.id];
  if (win && st.opp.id !== 'rand') S.progress[st.opp.id] = true;
  const o = st.opp || {}, exp = win ? (o.expWin ?? ECONOMY.winExp) : (o.expLose ?? ECONOMY.loseExp); gainExp(exp);
  const gold = first ? (o.firstGold || 0) : 0; S.gold += gold; save();   // EXP; essências só se o oponente der na 1ª vitória
  showBanner(win ? 'Vitória!' : draw ? 'Empate' : 'Derrota…', 3000); renderBattle();
  setTimeout(() => go('result', { win, draw, opp: st.opp, exp, first, gold }), 1900);
}

/* ---------------- IA ---------------- */
function aiSlotFor(s, inst) {
  // 2 ou 3 estrelas: entra no lugar da carta que ela evolui
  if (E.evolves(inst)) { const j = s.field.findIndex(x => x && !x.down && x.id === C(inst).evo); return j >= 0 ? j : null; }
  if (E.isMis(inst)) return [4, 3, 5, 1, 0, 2].find(i => !s.field[i]);   // a Missão fica atrás, protegida
  // quem tem algum ataque corpo a corpo vai para a frente (de trás ele não alcança ninguém)
  const pref = atksOf(C(inst)).some(a => !a.support && a.range === 'melee') ? [1, 0, 2, 4, 3, 5] : [4, 3, 5, 1, 0, 2];
  // a linha de frente nunca fica vazia se der para evitar
  if (![0, 1, 2].some(i => s.field[i])) return pref.find(i => i < 3 && !s.field[i]);
  return pref.find(i => !s.field[i]);
}
/* terreno: quanto o efeito do terreno c (jogado por own) ajuda `who` agora: +1 por personagem dele com efeito bom
   ou do adversário com efeito ruim; −1 no contrário */
function terGain(g, who, c, own) {
  const A = c && c.aura; if (!A || !STATUS[A.st]) return 0;
  const good = STATUS[A.st].neg ? -1 : 1;
  let v = 0;
  ['me', 'op'].forEach(w => g[w].field.forEach(x => {
    if (!x || !E.isChar(x) || (A.who === 'own' && w !== own) || (A.who === 'opp' && w === own) || (A.el && C(x).type !== A.el)) return;
    v += w === who ? good : -good;
  }));
  return v;
}
// vale jogar este terreno? (efeito bom nos seus ou ruim nos do adversário; sem ninguém em campo ainda, pelo que ele diz)
const aiTerrainOk = (g, who, c) => { const A = c.aura; if (A.st === 'base') return true;   // Posto avançado: abre casas para colocar
  const neg = STATUS[A.st].neg, v = terGain(g, who, c, who);
  return v > 0 || (v === 0 && A.who !== 'all' && (A.who === 'own') === !neg); };
// quanto vale acertar o terreno em jogo: destruir um terreno que atrapalha (ou abrir lugar para o seu)
function terScore(g, who, dmg) {
  const x = g.ter, left = E.hpLeft(x), harm = -terGain(g, who, C(x), x.own) + (x.own !== who && g[who].hand.some(E.isTer) ? 1 : 0);
  if (harm <= 0) return -Math.min(dmg, left) * .5;
  return Math.min(dmg, left) * .6 + (dmg >= left ? 3 + 2 * harm : 0);
}
// quanto vale usar esta habilidade neste alvo (só estimativa, não muda o estado)
function scoreAttack(g, who, idx, ai, t) {
  const s = g[who], o = g[E.other(who)], a = s.field[idx], atk = E.atkOf(a, ai), reach = E.inReach(g, who, idx, atk);
  let v = 0;
  const p = atk.fx.coin ? .5 : 1;
  const acts = E.actsOf(atk).map(x => x[0]), has = k => acts.includes(k), newSt = (x, l) => E.fitFx(l, x).filter(e => !E.hasSt(x, e[0])).length;
  if (atk.support) {
    E.hitsFor(atk, s, t, reach, idx).forEach(i => { const x = s.field[i]; if (!x) return;
      if (atk.fx.mend) v += Math.min(x.dmg, atk.fx.mend) * p;
      v += newSt(x, atk.fx.aid) * 1.5 * p;
      if (has('limpar')) v += E.negOf(x).length * 1.5 * p;
      if (has('recarregar')) v += Object.values(x.cd || {}).filter(n => n > 0).length * 1.5 * p; });
    if (acts.some(k => !ACTIONS[k].on)) v += 1;
    if (atk.fx.allies) s.field.forEach(x => { if (x) v += newSt(x, atk.fx.allies) * p; });
    if (atk.fx.healAll) s.field.forEach(x => { if (x && E.fits(x, atk.fx.healAllW)) v += Math.min(x.dmg, atk.fx.healAll) * p; });
    return v;
  }
  const hits = atk.area === 'none' ? [] : E.hitsFor(atk, o, t, reach, idx);
  hits.forEach(i => {
    const d = o.field[i]; if (!d) return;
    const dmg = E.calcDmg(g, who, a, atk, d), left = E.hpLeft(d);
    v += Math.min(dmg, left) * p;
    if (dmg >= left) v += 5 * p;
    v += E.fitFx(atk.fx.hit, d).filter(e => !E.hasSt(d, e[0]) && !E.immune(d, e[0])).length * 1.5;
    if ((has('banir') || has('devolver')) && dmg < left) v += Math.min(12, left / 4) * p;   // tirar do campo vale mais em quem tem muita vida
    if (has('drenar')) v += Math.min(Math.floor(Math.min(dmg, left) / 2), a.dmg) * p;
    if (has('dissipar')) v += Object.keys(d.st).filter(k => !STATUS[k].neg).length * 1.5 * p;
    if (has('trocar') && i === hits[0]) v += Math.max(0, Math.min(left, E.hpMax(a)) - E.hpLeft(a)) / 2 * p;
    if (has('ferir') || has('empurrar')) v += 1 * p;
  });
  if (g.ter && ((atk.area === 'single' && t === E.TER) || atk.area === 'all')) v += terScore(g, who, E.calcDmg(g, who, a, atk, g.ter));
  if (acts.some(k => !ACTIONS[k].on)) v += 1;
  v += newSt(a, atk.fx.self) * 1.5;
  if (atk.fx.allies) s.field.forEach(x => { if (x) v += newSt(x, atk.fx.allies); });
  if (atk.fx.heal) v += Math.min(a.dmg, atk.fx.heal);
  if (atk.fx.healAll) s.field.forEach(x => { if (x && E.fits(x, atk.fx.healAllW)) v += Math.min(x.dmg, atk.fx.healAll); });
  return v;
}
/* IA: em quem pôr a Runa. Só em quem ainda não usa Runa; Ataque em quem causa mais dano,
   Cura em quem perdeu mais Vida, Defesa e Vida em quem tem mais Vida (vai durar mais). */
function aiEquip(g, who, c) {
  const s = g[who], free = (E.itemTargets(g, who, c) || []).filter(i => !E.eqOf(s.field[i]).length);
  if (!free.length) return null;
  const has = p => c.equip.pass.some(x => x.k === p), hit = x => Math.max(0, ...atksOf(C(x)).map(a => +a.dmg || 0));
  const score = x => has('forca') ? hit(x) * 100 + E.hpLeft(x) : has('vigor') ? x.dmg : E.hpLeft(x);
  return [free.slice().sort((a, b) => score(s.field[b]) - score(s.field[a]))[0], null];
}
// IA: em quem usar o item ([alvo, segundo alvo]) ou null para guardar a carta. O item tem as peças de uma habilidade (c.use).
function aiItem(g, who, c) {
  if (E.isEquip(c)) return aiEquip(g, who, c);
  const s = g[who], o = g[E.other(who)], tt = E.itemTargets(g, who, c), u = E.useOf(c), f = u.fx, acts = E.actsOf(u).map(x => x[0]), has = (...k) => k.some(x => acts.includes(x));
  const left = x => E.hpLeft(x), lost = x => x.dmg;
  const by = (arr, fn, side) => arr.slice().sort((a, b) => fn(side.field[b]) - fn(side.field[a]))[0];
  const m = bestMove(g, who);
  const two = E.itemTwo(c);
  if (two === 'me') return null;   // mudar de lugar e ações entre dois personagens seus: a IA não usa
  if (two === 'op' && !tt.length) return null;
  if (two === 'op' && E.twoOf(u) === 'transferir') {   // estados negativos: do seu que tem mais para o inimigo mais inteiro
    const a = by(tt, x => E.negOf(x).length, s); return [a, by(E.itemTargets2(g, who, c, a), left, o)];
  }
  if (two === 'op') {               // trocar a vida: o seu mais ferido com o inimigo mais inteiro
    const a = by(tt, x => -left(x), s), d = by(E.itemTargets2(g, who, c, a), left, o);
    return Math.min(left(o.field[d]), C(s.field[a]).hp) - left(s.field[a]) >= 10 ? [a, d] : null;
  }
  if (u.area === 'none') {
    const inc = e => STATUS[e[0]].out > 0 || STATUS[e[0]].leech || STATUS[e[0]].sharp;
    if (f.healAll && !acts.length && !f.allies) return s.field.reduce((v, x) => v + (x ? Math.min(x.dmg, f.healAll) : 0), 0) >= f.healAll ? [null, null] : null;
    if (f.allies && !acts.length && fxL(f.allies).every(inc)) return m ? [null, null] : null;   // mais ataque: só se alguém vai atacar
    if (has('buff', 'vampiro')) return m ? [null, null] : null;
    if (has('limparTudo')) {
      const cnt = (sd, neg) => E.occupied(sd).reduce((v, i) => v + Object.keys(sd.field[i].st).filter(k => !!STATUS[k].neg === neg).length, 0);
      return cnt(s, true) + cnt(o, false) > cnt(s, false) + cnt(o, true) ? [null, null] : null;
    }
    if (has('buscar', 'passe')) return E.canPlaceMore(g, who) ? [null, null] : null;
    return [null, null];
  }
  if (!tt) return [null, null];     // linha de frente ou todos: sem escolher alvo
  if (u.support) {
    if (has('sacrificio')) tt.splice(0, tt.length, ...tt.filter(i => left(s.field[i]) > 10));   // não derruba o próprio personagem
    if (!tt.length) return null;
    if (f.mend && !f.aid && !acts.length) { const i = by(tt, lost, s); return s.field[i].dmg >= Math.max(2, Math.min(4, f.mend - 1)) ? [i, null] : null; }
    if (has('limpar', 'recarregar')) return [tt[0], null];
    const boost = has('energia') || fxL(f.aid).some(e => STATUS[e[0]].late);   // mais ataque: no personagem que vai atacar
    if (boost) return m && tt.includes(m.idx) ? [m.idx, null] : null;
    const i = by(tt, x => -left(x), s); return left(s.field[i]) < C(s.field[i]).hp * .7 ? [i, null] : null;   // defesa: no mais ferido
  }
  // no inimigo: tirar do campo ou isolar o mais forte; dano e veneno no mais fraco
  const strong = has('banir', 'devolver') || fxL(f.hit).some(e => STATUS[e[0]].stun);
  return [by(tt, strong ? left : x => -left(x), o), null];
}
// off = true só ataques, false só cura/defesa (que não passam a vez), undefined = qualquer
function bestMove(g, who, off) {
  const s = g[who];
  let best = null;
  E.occupied(s).forEach(idx => {
    atksOf(C(s.field[idx])).forEach((atk, ai) => {
      if (off != null && E.isOffense(atk) !== off) return;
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
  const tok = {}; st.aiOn = tok;   // a IA está jogando (para o Auto não começar outra vez por cima)
  try { await aiPlay(st, g, who); } finally {
    if (st.aiOn === tok) st.aiOn = null;
    // Auto desligado no meio da jogada: a IA para e a partida volta para o jogador (sem isto ficava ocupada e o Passar não respondia)
    if (who === myK() && !st.auto && !st.aiOn && B.st === st && g.phase === 'main' && g.cur === who && st.busy) { st.busy = false; renderBattle(); }
  }
}
async function aiPlay(st, g, who) {
  if (E.isTac(g)) return aiPlayTac(st, g, who);
  const s = g[who], mine = who === myK();
  // com o "Auto" deste jogador numa partida online, as jogadas também vão para o outro aparelho
  const act = (a, args, opts) => (mine ? doMove(a, args, opts) : run(E[a](g, who, ...args), opts));
  const placeAll = () => {
    // primeiro quem luta; as Missões depois, e só com alguém lutando em campo
    for (const mis of [false, true]) for (let i = s.hand.length - 1; i >= 0; i--) {
      if (!E.isChar(s.hand[i]) || E.isMis(s.hand[i]) !== mis || !E.canPlaceMore(g, who, s.hand[i])) continue;
      if (mis && !s.field.some(x => x && E.fighter(x))) continue;
      const slot = aiSlotFor(s, s.hand[i]);
      if (mine) { const r = E.place(g, who, i, slot); if (r.ok) noteMove('place', [i, slot]); } else E.place(g, who, i, slot);
    }
  };
  st.busy = true;
  const step = async () => { renderBattle(); await sleep(550); };
  const stillAuto = () => B.st === st && g.phase === 'main' && g.cur === who && (!mine || st.auto);
  // 1. Personagens
  if (stillAuto() && s.hand.some(h => E.isChar(h) && E.canPlaceMore(g, who, h))) { placeAll(); await step(); }
  // 2. Terreno (com a mesa sem terreno)
  const ti = s.hand.findIndex(h => E.isTer(h) && aiTerrainOk(g, who, C(h)));
  if (stillAuto() && ti >= 0 && E.canPlay(g, who, ti)) { await act('playTerrain', [ti], { chain: false }); st.busy = true; await sleep(300); }
  if (g.phase !== 'main' || g.cur !== who) return;
  // 3. Itens
  for (let i = s.hand.length - 1; i >= 0 && stillAuto(); i--) {
    const h = s.hand[i]; if (!h || E.isChar(h) || E.isTer(h) || !E.canPlay(g, who, i)) continue;   // itens e Contos
    const pick = aiItem(g, who, C(h)); if (!pick) continue;
    await act('useItem', [i, ...pick], { chain: false }); st.busy = true; await sleep(300);
    if (g.phase !== 'main' || g.cur !== who) return;
    i = s.hand.length;
  }
  if (stillAuto() && s.hand.some(h => E.isChar(h) && E.canPlaceMore(g, who, h))) { placeAll(); await step(); }
  // 4. Cura e defesa (não passam a vez); por último o ataque (só 1 personagem ataca, e atacar passa a vez)
  for (let guard = 0; guard < 12 && stillAuto(); guard++) {
    const m = bestMove(g, who, false) || bestMove(g, who, true); if (!m) break;
    await act('attack', [m.idx, m.ai, m.t]);   // se o ataque passou a vez, run chama o outro lado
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
  const st = B.st;
  st.sel = null; st.banner = null; st.bannerPersist = false;
}

function onBattle(el) {
  const st = B.st; if (!st) return;
  const g = st.g, k = el.dataset.b;
  if (k === 'menu') return battleMenu();
  if (k === 'close') return closeModal();
  if (k === 'quit') { closeModal(); if (g.phase !== 'over') doMove('concede', []); return; }
  if (g.phase === 'over') return;
  if (k === 'auto') {
    st.auto = !st.auto; clearSel(); closeModal(); renderBattle();
    if (st.auto && g.cur === myK() && g.phase === 'main' && !st.busy && !st.aiOn) aiTurn(myK());
    return;
  }
  if (k === 'cancel') { clearSel(); renderBattle(); return; }
  if (k === 'hand') return onHand(+el.dataset.i);
  if (k === 'slot') return onSlot(el.dataset.side, +el.dataset.pos);
  if (k === 'sq') return onSq(+el.dataset.sq);
  if (k === 'ter') return onTerrain();
  if (k === 'end') { if (myMain()) { clearSel(); doMove('endTurn', []); } return; }
  if (k === 'sac') { closeModal(); if (myMain()) setSel({ kind: 'sac', mi: +el.dataset.idx }, 'Escolha o personagem que vai para o descarte'); return; }
  if (k === 'atk') {
    closeModal(); if (!myMain()) return;
    const idx = +el.dataset.idx, ai = +el.dataset.ai, atk = E.atkOf(g[myK()].field[idx], ai);
    const ct = E.clickTargets(g, myK(), idx, ai);
    if (E.isTac(g)) {   // Tático: alvo já escolhido no tabuleiro, ou escolher agora
      const uid = g[myK()].field[idx].uid; clearSel();
      if (el.dataset.t != null) return doMove('attack', [idx, ai, el.dataset.t === '' ? null : +el.dataset.t]).then(() => tacKeep(uid));
      if (ct) return setSel({ kind: 'attack', idx, ai }, atk.support ? 'Escolha o aliado' : 'Escolha o alvo');
      return doMove('attack', [idx, ai, null]).then(() => tacKeep(uid));
    }
    // com um alvo só, ataca direto; se há inimigos fora do alcance, o jogador confirma e vê por quê
    if (ct && (ct.length > 1 || outOfReach({ kind: 'attack', idx, ai }).length)) return setSel({ kind: 'attack', idx, ai }, atk.support ? (atk.area === 'line' ? 'Escolha o aliado: vale para todos no caminho até ele' : 'Escolha o aliado')
      : atk.area === 'line' ? 'Escolha o alvo: acerta todos no caminho até ele' : 'Escolha o alvo');
    doMove('attack', [idx, ai, ct ? ct[0] : null]); return;
  }
  if (k === 'play') {
    closeModal(); if (!myMain()) return;
    const hi = +el.dataset.i, h = g[myK()].hand[hi], c = C(h);
    if (E.evolves(h)) { const l = E.placeFor(g, myK(), h); if (l.length === 1) { doMove('place', [hi, l[0]], { chain: false }); return; }   // só uma: evolui direto
      return setSel({ kind: 'place', hi }, `Toque em ${(CARD[c.evo] || {}).name || 'quem ela evolui'}`); }
    if (c.kind === 'criatura' || E.isMis(h)) return setSel({ kind: 'place', hi }, E.isTac(g) ? 'Escolha uma casa vazia marcada' : 'Escolha um espaço vazio');
    if (c.kind === 'terreno') { if (E.isTac(g)) return setSel({ kind: 'terrain', hi }, 'Escolha uma casa vazia da sua primeira fila'); doMove('playTerrain', [hi], { chain: false }); return; }
    // itens são lançados por você: com alvo (dano, cura…), você sempre escolhe em quem; sem alvo, vale na hora
    const tt = E.itemTargets(g, myK(), c);
    if (tt) return setSel({ kind: 'item', hi }, E.itemSide(c) === 'op' ? `Escolha o alvo de ${c.name}` : (TWO_ASK[E.twoOf(E.useOf(c))] || [`Escolha quem recebe ${c.name}`])[0]);
    doMove('useItem', [hi, null], { chain: false }); return;
  }
}
// botão da Missão de sacrifício (só no seu turno, com alguém que possa ir)
const sacBtn = mi => (mi >= 0 && myMain() && E.sacTargets(G(), myK(), mi).length ? `<button class="btn-play" data-b="sac" data-idx="${mi}">Sacrificar um personagem</button>` : '');
// itens com dois alvos: o que pedir em cada toque
const TWO_ASK = { mover: ['Escolha quem muda de lugar', 'Escolha para onde ele vai'], trocar: ['Escolha o seu personagem que troca a vida', 'Escolha o personagem do adversário'],
  transferir: ['Escolha o seu personagem com estados negativos', 'Escolha quem do adversário recebe os estados'], absorver: ['Escolha quem passa os estados negativos', 'Escolha quem recebe os estados'],
  igualar: ['Escolha o primeiro personagem', 'Escolha o segundo personagem'] };
function onHand(i) {
  const g = G(), me = g[myK()], h = me.hand[i]; if (!h) return;
  const c = C(h);
  const ok = myMain() && E.canPlay(g, myK(), i);
  const mis = E.isMis(h), conto = E.isConto(h);
  const evo = E.evolves(h), prev = evo && CARD[c.evo];
  const label = evo ? `Evoluir ${prev ? prev.name : ''}`.trim() : c.kind === 'criatura' || mis ? 'Colocar em campo' : c.kind === 'terreno' ? 'Jogar terreno' : conto ? 'Jogar Conto' : 'Usar';
  const swap = mis ? 'A Missão ocupa um espaço e não luta. Concluída, a recompensa vale até o fim do jogo e ela sai do campo.' : '';
  let why = '';
  const tac = E.isTac(g);
  if (myMain() && !ok) why = evo ? (prev ? `${c.name} entra no lugar de ${prev.name}: tenha ${prev.name} em campo, virada para cima.` : `${c.name} tem ${starOf(c)} estrelas e não tem de quem evoluir.`)
    : c.kind === 'criatura' || mis ? ((tac && mis && E.occupied(me).some(i => E.isMis(me.field[i]))) ? 'Você já tem uma Missão na mesa: conclua ou perca a que está lá antes.' : (tac ? E.placeSq(g, myK()).length > 0 : me.field.includes(null)) ? limitMsg() : tac ? 'Não há casa vazia onde colocar.' : 'Todos os espaços estão ocupados.')
    : c.kind === 'terreno' ? (tac ? (g.ters.filter(x => x.own === myK()).length >= E.TAC.terMax ? 'Você já tem um terreno na mesa: ele precisa sair antes.' : 'A sua primeira fila está cheia.') : 'Já há um terreno em jogo: ele precisa ser destruído antes.')
    : conto && !E.reqOk(g, myK(), c) ? `Falta o pré-requisito: ${reqText(c.req)}` : 'Não há efeito para usar agora.';
  modal(`<div style="width:78%;margin:0 auto">${cardHTML(c)}</div>
    ${why || swap ? `<div class="prev-stat">${why || swap}</div>` : ''}
    <div class="prev-act col">${ok ? `<button class="btn-play" data-b="play" data-i="${i}">${label}</button>` : ''}<button class="bt-x" data-b="close" aria-label="Fechar">✕</button></div>`, 'clear');
}
// alvos possíveis para a seleção atual, por lado da tela
function selTargets() {
  const st = B.st, g = st.g, sel = st.sel, me = g[myK()]; if (!sel) return { me: [], op: [] };
  if (sel.kind === 'place') return { me: E.placeFor(g, myK(), me.hand[sel.hi]), op: [] };
  if (sel.kind === 'item') { const c = C(me.hand[sel.hi]), first = sel.first != null;
    const t = (first ? E.itemTargets2(g, myK(), c, sel.first) : E.itemTargets(g, myK(), c)) || [], side = first ? E.itemTwo(c) : E.itemSide(c);
    return side === 'op' ? { me: [], op: t } : { me: t, op: [] }; }
  if (sel.kind === 'sac') return { me: E.sacTargets(g, myK(), sel.mi), op: [] };
  if (sel.kind === 'attack') { const atk = E.atkOf(me.field[sel.idx], sel.ai), t = E.clickTargets(g, myK(), sel.idx, sel.ai) || [];
    return atk.support ? { me: t, op: [] } : { me: [], op: t }; }
  return { me: [], op: [] };
}
// personagens do oponente que a habilidade escolhida não consegue atingir de jeito nenhum
function outOfReach(sel) {
  if (!sel || sel.kind !== 'attack') return [];
  const g = G(), a = g[myK()].field[sel.idx], atk = a && E.atkOf(a, sel.ai), op = g[opK()];
  if (!atk || atk.support) return [];
  const reach = E.inReach(g, myK(), sel.idx, atk);
  const hit = new Set((E.clickTargets(g, myK(), sel.idx, sel.ai) || [null]).flatMap(t => E.hitsFor(atk, op, t, reach)));
  return E.occupied(op).filter(i => !hit.has(i));
}
function onSlot(view, pos) {
  const st = B.st, g = st.g, s = g[eng(view)], inst = s.field[pos];
  if (st.sel) {
    const sel = st.sel, okT = selTargets()[view].includes(pos);
    if (!okT) {
      if (sel.kind === 'attack' && view === 'op' && inst) toast(outOfReach(sel).includes(pos) ? 'Fora do alcance desta habilidade' : 'Toque em quem está na frente desta fila');
      return;
    }
    clearSel();
    if (sel.kind === 'place') { doMove('place', [sel.hi, pos], { chain: false }); return; }
    if (sel.kind === 'item') {
      const c = C(g[myK()].hand[sel.hi]), two = E.itemTwo(c);
      if (two && sel.first == null) return setSel({ ...sel, first: pos }, (TWO_ASK[E.twoOf(E.useOf(c))] || [])[1] || 'Escolha o personagem do adversário');
      doMove('useItem', sel.first != null ? [sel.hi, sel.first, pos] : [sel.hi, pos], { chain: false }); return;
    }
    if (sel.kind === 'attack') { doMove('attack', [sel.idx, sel.ai, pos]); return; }
    if (sel.kind === 'sac') { doMove('sacrifice', [sel.mi, pos], { chain: false }); return; }
    renderBattle(); return;
  }
  if (!inst) return;
  if (E.isMis(inst)) { modal(`<div style="width:78%;margin:0 auto">${cardHTML(C(inst))}</div>${misLine(inst)}${statusLine(inst)}
    <div class="prev-act col">${sacBtn(view === 'me' ? pos : -1)}<button class="bt-x" data-b="close" aria-label="Fechar">✕</button></div>`, 'clear'); return; }
  if (view === 'me' && myMain()) return attackMenu(pos);
  modal(`<div style="width:78%;margin:0 auto">${cardHTML(C(inst))}</div>${termsHTML(C(inst))}${statusLine(inst)}
    <div class="prev-act col"><button class="bt-x" data-b="close" aria-label="Fechar">✕</button></div>`, 'clear');
}
// tocar no terreno: alvo do ataque escolhido ou ver a carta
function onTerrain() {
  const st = B.st, g = st.g, x = g.ter; if (!x) return;
  const sel = st.sel;
  if (sel && sel.kind === 'attack') {
    if (!(E.clickTargets(g, myK(), sel.idx, sel.ai) || []).includes(E.TER)) { toast('Esta habilidade não acerta o terreno (só alvo único ou área "todos")'); return; }
    clearSel(); doMove('attack', [sel.idx, sel.ai, E.TER]); return;
  }
  if (sel) return;
  const c = C(x);
  modal(`<div style="width:78%;margin:0 auto">${cardHTML(c)}</div>
    <div class="prev-stat">PV ${Math.max(0, E.hpLeft(x))}/${c.hp} · ${x.own === myK() ? 'Seu terreno' : `Terreno de ${esc(oppName())}`} · ${esc(c.text)}</div>
    <div class="prev-act col"><button class="bt-x" data-b="close" aria-label="Fechar">✕</button></div>`, 'clear');
}
// a Runa que o personagem usa (ao tocar nele)
const runeIcOf = h => runeIc((C(h).equip.pass || [])[0]);
const eqLine = x => E.eqOf(x).length ? `<div class="prev-stat prev-eq">${E.eqOf(x).map(h => { const e = C(h);
  return `${runeIcOf(h)} <b>${esc(e.name)}</b>: ${esc(e.equip.pass.map(runeText).join(' '))}`; }).join('<br>')}</div>` : '';
function statusLine(x) {
  const sts = Object.keys(x.st).map(k => `${stIcon(k)} ${stText([k, x.st[k], E.stPow(x, k), x.sv[k] && x.sv[k].c])}`).join(' · ');
  const cds = atksOf(C(x)).map((a, ai) => [a, E.cdOf(x, ai)]).filter(([, n]) => n > 0).map(([a, n]) => `${esc(a.name)} volta em ${n === 1 ? '1 turno' : n + ' turnos'}`).join(' · ');
  return `<div class="prev-stat">PV ${Math.max(0, E.hpLeft(x))}/${E.hpMax(x)}${cds ? ' · ' + cds : ''}${sts ? ' · ' + sts : ''}</div>${eqLine(x)}`;
}
// t = alvo já tocado no tabuleiro (modo Tático): só as habilidades que o acertam ficam liberadas
function attackMenu(idx, t) {
  const g = G(), me = g[myK()], a = me.field[idx], c = C(a), picked = t !== undefined;
  const bonus = me.buff + E.modOf(a, 'out');
  const all = atksOf(c);
  const atks = all.map((x, ai) => {
    let why = E.whyNot(g, myK(), idx, ai), tt = '';
    if (picked && !why) { const ct = E.clickTargets(g, myK(), idx, ai);
      if (x.support) why = 'É de suporte: toque no personagem para usar';
      else if (ct ? !ct.includes(t) : !E.hitsFor(x, g[opK()], null, E.inReach(g, myK(), idx, x), idx).includes(t)) why = 'Não acerta este alvo';
      else tt = ` data-t="${ct ? t : ''}"`; }
    const dmg = x.support ? (x.fx.mend ? '+' + x.fx.mend : '') : x.dmg ? Math.max(0, x.dmg + bonus) : '';
    return `<button class="atk-btn" data-b="atk" data-idx="${idx}" data-ai="${ai}"${tt} ${why ? 'disabled' : ''}>${paHTML(E.lvlOf(x), E.lvlOf(x))}<b>${esc(x.name)}</b><span class="d ar sym">${dmg === '' ? '' : scNum(String(dmg), x.support ? 'vida' : 'dano')}${areaHTML(x.area, x.range)}</span><small>${x.support ? 'Suporte · ' : ''}${AREAS[x.area].n} · ${REACH_NAMES[x.range] || 'Distância'}${x.text ? ' · ' + esc(x.text) : ''}${why ? ` <em>(${why})</em>` : ''}</small></button>`;
  }).join('');
  modal(`<div class="atk-menu">${cardHTML(c)}<div class="atk-list">${atks}</div>${eqLine(a)}${termsHTML(c)}</div>`, 'clear');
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
   Cada turno tem RULES.turnSeconds. No lugar de um relógio, a linha do meio do campo encolhe
   até sumir. Online quem confere é o servidor; contra a IA, battleClock. */
const turnMs = () => (RULES.turnSeconds || 20) * 1000 - (Date.now() - (B.st.turnT0 || Date.now()));
const turnLeft = () => Math.max(0, Math.ceil(turnMs() / 1000));
const turnFrac = () => Math.min(1, Math.max(0, turnMs() / ((RULES.turnSeconds || 20) * 1000)));
// a parte da linha do meio que mostra o tempo
function timeBarHTML() {
  const g = G(); if (g.phase !== 'main') return '';
  const mine = g.cur === myK(), f = turnFrac();
  return `<i id="bttime" class="${mine ? 'mine' : ''} ${f <= .3 ? 'low' : ''}" style="transform:scaleX(${f})"></i>`;
}
// chamado a cada instante pelo relógio de js/pvp.js
function tickTimeBar() {
  const eb = $('#btend'); if (eb) { const f = turnFrac(); eb.style.setProperty('--p', f); eb.classList.toggle('low', f <= .3); }
  const el = $('#bttime'); if (!el) return;
  const f = turnFrac(); el.style.transform = `scaleX(${f})`; el.classList.toggle('low', f <= .3);
}

/* ---------------- render ---------------- */
function slotHTML(view, pos, tg) {
  const st = B.st, g = st.g, k = eng(view), inst = g[k].field[pos] || (st.ghosts[k] || {})[pos];
  const can = view === 'me' && inst && myMain() && !st.sel && E.canAnyAttack(g, myK(), pos);
  const done = k === g.cur && inst && g.phase === 'main' && !!g[k].acted && !E.canAnyAttack(g, k, pos);
  const out = view === 'op' && inst && outOfReach(st.sel).includes(pos);
  const wait = !!inst && g.phase === 'main' && E.justIn(g, inst);   // acabou de entrar: age no próximo turno
  const cls = `sl ${tg.includes(pos) ? 'tgt' : ''} ${can ? 'can' : ''} ${done ? 'done' : ''} ${wait ? 'wait' : ''} ${out ? 'out' : ''} ${inst && st.fx[inst.uid] ? st.fx[inst.uid] : ''}`;
  if (!inst) return `<div class="${cls}" data-b="slot" data-side="${view}" data-pos="${pos}"><div class="ph"></div></div>`;
  const c = C(inst), hp = Math.max(0, E.hpLeft(inst)), pct = hp / E.hpMax(inst) * 100, pop = st.pops && st.pops[inst.uid];
  return `<div class="${cls}" data-b="slot" data-side="${view}" data-pos="${pos}">
    <div class="hp">${hp}<span class="bar ${pct <= 25 ? 'low' : pct <= 50 ? 'mid' : ''}"><i style="width:${pct}%"></i></span></div>
    ${cardHTML(c)}
    ${E.isMis(inst) ? `<div class="misp" title="Missão">📜 ${misProg(inst).join('/')}</div>` : ''}
    ${stsHTML(inst)}
    ${pop ? `<div class="pop" ${pop.heal ? 'style="color:#2fd08a"' : ''}>${popIcons(pop.txt)}</div>` : ''}
    ${wait ? '<div class="zz" title="Acabou de entrar: age no próximo turno">💤</div>' : ''}
  </div>`;
}
/* estados de quem está em campo: os positivos numa coluna à esquerda da carta (com a Runa no alto) e os negativos numa coluna
   à direita, para ver de longe se ela está sofrendo algum efeito (verde-claro = positivo, rosa = negativo) */
function stsHTML(x) {
  const pill = k => `<i class="${STATUS[k].neg ? 'neg' : 'pos'}" title="${stText([k, x.st[k], E.stPow(x, k), x.sv[k] && x.sv[k].c])}">${stIcon(k)}<b>${x.st[k]}</b></i>`;
  const l = Object.keys(x.st).filter(k => STATUS[k]), p = l.filter(k => !STATUS[k].neg), n = l.filter(k => STATUS[k].neg);
  const eq = E.eqOf(x).map(h => `<i class="eq" title="${esc(C(h).name)}">${runeIcOf(h)}</i>`).join('');
  return (p.length || eq ? `<div class="sts pos">${eq}${p.map(pill).join('')}</div>` : '') + (n.length ? `<div class="sts neg">${n.map(pill).join('')}</div>` : '');
}
// Missão em campo: o progresso ("2/3") num selo no espaço e, ao tocar, por extenso
const misProg = inst => { const M = C(inst).mis || {}, n = +M.n || 1; return [Math.min(inst.mp || 0, n), n]; };
function misLine(inst) {
  const [p, n] = misProg(inst), c = C(inst);
  return `<div class="prev-stat">Missão: ${esc(misText(c.mis))} · ${p} de ${n}<br>Recompensa: ${esc(c.rew.map(rewText).join(' '))}</div>`;
}
/* terreno da mesa: carta deitada à esquerda da linha do meio, com a Vida em cima e o efeito num selo.
   Borda azul = seu, laranja = do adversário. A seta do selo diz quem recebe o efeito (↓ você, ↑ o adversário, ↕ os dois). */
function terrainHTML() {
  const st = B.st, g = st.g, x = g.ter || st.terGhost;
  if (!x) return `<div class="bt-ter empty" title="Lugar do terreno: só um em jogo na mesa"><div class="ph"><span>Terreno</span></div></div>`;
  const c = C(x), A = c.aura || {}, S2 = STATUS[A.st], hp = Math.max(0, E.hpLeft(x)), pct = hp / c.hp * 100, pop = st.pops && st.pops[x.uid];
  const sel = st.sel, a = sel && sel.kind === 'attack' && g[myK()].field[sel.idx];
  const tgt = !!(a && g.ter && (E.clickTargets(g, myK(), sel.idx, sel.ai) || []).includes(E.TER));
  const mine = x.own === myK(), me = A.who === 'all' ? '↕' : (A.who === 'own') === mine ? '↓' : '↑';
  return `<div class="bt-ter ${mine ? 'mine' : 'theirs'} ${tgt ? 'tgt' : ''} ${st.fx[x.uid] || ''}" data-b="ter">
    <div class="hp">${hp}<span class="bar ${pct <= 25 ? 'low' : pct <= 50 ? 'mid' : ''}"><i style="width:${pct}%"></i></span></div>
    <div class="tc">${cardHTML(c)}</div>
    ${S2 ? `<div class="sts"><i class="${S2.neg ? 'neg' : 'pos'}" title="${esc(c.text)}">${stIcon(A.st)}<b>${me}</b>${A.el && TYPES[A.el] ? typeIcon(A.el) : ''}</i></div>` : ''}
    ${pop ? `<div class="pop" ${pop.heal ? 'style="color:#2fd08a"' : ''}>${popIcons(pop.txt)}</div>` : ''}
  </div>`;
}
/* cenário: o desenho do tipo (SCENES em js/data.js) cobrindo a tela inteira da batalha, com as cores do cenário.
   Tela de 400 × 800 (cortada nas bordas se a proporção mudar): os personagens ficam no meio (x 60 a 340), então
   árvores, paredões, muralhas etc. ficam nos lados; a faixa do meio (y ≈ 400) é a linha do tempo do turno. */
const hexOk = (v, d) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : d);
const imgUrl = v => (/^(https:\/\/|blob:)/.test(v || '') ? `url('${String(v).replace(/["'\\\s()]/g, encodeURIComponent)}')` : '');
// sorteio fixo (o mesmo desenho toda vez)
const seeded = n => () => { n = (n * 16807) % 2147483647; return (n - 1) / 2147483646; };
const f1 = v => Math.round(v * 10) / 10;
const SCENE_ART = {
  floresta(c) {
    const r = seeded(7); let o = '';
    for (let k = 0; k < 140; k++) { const x = f1(r() * 400), y = f1(r() * 800); o += `<path d="M${x} ${y}l2 -7l2 7m1 0l3 -5" stroke="${c.ground2}" stroke-width="1.4" fill="none" opacity=".55"/>`; }
    for (let k = 0; k < 26; k++) o += `<circle cx="${f1(r() * 400)}" cy="${f1(r() * 800)}" r="${f1(1.5 + r() * 1.5)}" fill="${['#fff', '#ffe36b', '#ff9ec0'][k % 3]}" opacity=".8"/>`;
    o += `<path d="M200 -20 C 170 200 240 300 200 400 S 160 650 200 820" stroke="${c.ground2}" stroke-width="46" fill="none" opacity=".22" stroke-linecap="round"/>`;
    const tree = (x, y, s) => { let t = `<ellipse cx="${x + s * .25}" cy="${y + s * .35}" rx="${s * 1.05}" ry="${s * .8}" fill="#000" opacity=".25"/>`;
      [[-.45, .1, .62], [.4, .15, .6], [0, -.35, .62], [-.1, .35, .55], [.1, 0, .7]].forEach(([dx, dy, rr]) => { t += `<circle cx="${f1(x + dx * s)}" cy="${f1(y + dy * s)}" r="${f1(rr * s)}" fill="${c.accent2}"/>`; });
      [[-.3, -.05, .45], [.25, -.1, .42], [-.05, -.35, .38]].forEach(([dx, dy, rr]) => { t += `<circle cx="${f1(x + dx * s)}" cy="${f1(y + dy * s)}" r="${f1(rr * s)}" fill="${c.accent}"/>`; });
      return t + `<circle cx="${f1(x - .25 * s)}" cy="${f1(y - .3 * s)}" r="${f1(.2 * s)}" fill="${c.light}" opacity=".18"/>`; };
    for (let y = -30; y < 860; y += 70 + r() * 30) { o += tree(f1(-10 + r() * 40), f1(y), 38 + r() * 18); o += tree(f1(370 + r() * 40), f1(y + 35), 38 + r() * 18); }
    [[90, -25], [310, -30], [100, 830], [300, 828]].forEach(([x, y]) => { o += tree(x, y, 44); });
    o += `<g class="sc-rays">${[40, 150, 260].map(x => `<path d="M${x} -20 L${x + 70} -20 L${x + 190} 820 L${x + 110} 820Z" fill="${c.light}" opacity=".07"/>`).join('')}</g>`;
    o += `<g class="sc-fall">${Array.from({ length: 10 }, (_, k) => `<ellipse class="lf" style="--d:${(k * 1.3) % 9}s;--x:${f1(r() * 60 - 30)}px" cx="${f1(r() * 400)}" cy="-10" rx="4" ry="2" fill="${k % 2 ? c.accent : '#c9a23a'}"/>`).join('')}</g>`;
    return o;
  },
  canion(c) {
    const r = seeded(11); let o = '';
    for (let k = 0; k < 30; k++) o += `<ellipse cx="${f1(r() * 400)}" cy="${f1(r() * 800)}" rx="${f1(20 + r() * 50)}" ry="${f1(6 + r() * 14)}" fill="${c.ground2}" opacity=".28"/>`;
    // rachaduras no chão
    for (let k = 0; k < 9; k++) { let x = 70 + r() * 260, y = r() * 800, d = `M${f1(x)} ${f1(y)}`; for (let q = 0; q < 4; q++) { x += r() * 40 - 20; y += 12 + r() * 18; d += ` L${f1(x)} ${f1(y)}`; } o += `<path d="${d}" stroke="${c.accent2}" stroke-width="1.6" fill="none" opacity=".45"/>`; }
    // paredões: bordas recortadas nos dois lados, com camadas de rocha
    const wall = side => { const pts = [], L = side < 0; for (let y = -20; y <= 820; y += 40) pts.push([f1(L ? 34 + r() * 30 : 366 - r() * 30), y]);
      const edge = pts.map(([x, y]) => `${x},${y}`).join(' '), base = L ? '-10,820 -10,-20' : '410,820 410,-20';
      let w = `<polygon points="${edge} ${base}" fill="${c.accent2}" transform="translate(${L ? 8 : -8} 6)" opacity=".55"/><polygon points="${edge} ${base}" fill="${c.accent}"/>`;
      for (let k = 1; k <= 3; k++) w += `<polyline points="${pts.map(([x, y]) => `${f1(L ? x - k * 9 : x + k * 9)},${y}`).join(' ')}" stroke="${k % 2 ? c.accent2 : c.light}" stroke-width="${k % 2 ? 3 : 1.5}" fill="none" opacity="${k % 2 ? .35 : .25}"/>`;
      return w + `<polyline points="${edge}" stroke="${c.light}" stroke-width="2" fill="none" opacity=".35"/>`; };
    o += wall(-1) + wall(1);
    const rock = (x, y, s) => `<ellipse cx="${x + 3}" cy="${y + 4}" rx="${s}" ry="${s * .6}" fill="#000" opacity=".2"/><ellipse cx="${x}" cy="${y}" rx="${s}" ry="${s * .65}" fill="${c.accent}"/><ellipse cx="${x - s * .3}" cy="${y - s * .25}" rx="${s * .4}" ry="${s * .22}" fill="${c.light}" opacity=".3"/>`;
    for (let k = 0; k < 10; k++) o += rock(f1(k % 2 ? 60 + r() * 30 : 310 + r() * 30), f1(r() * 800), 8 + r() * 10);
    o += `<g class="sc-dust">${Array.from({ length: 12 }, (_, k) => `<circle class="ds" style="--d:${(k * .9) % 8}s" cx="${f1(r() * 400)}" cy="${f1(r() * 800)}" r="${f1(1 + r() * 2)}" fill="${c.light}" opacity=".5"/>`).join('')}</g>`;
    return o;
  },
  rio(c) {
    const r = seeded(5); let o = '';
    for (let k = 0; k < 120; k++) { const x = f1(r() * 400), y = f1(r() * 800); if (y > 320 && y < 480) continue; o += `<path d="M${x} ${y}l2 -7l2 7" stroke="#000" stroke-width="1.3" fill="none" opacity=".18"/>`; }
    const wave = (y0, amp) => { let d = `M-20 ${y0}`; for (let x = -20; x <= 420; x += 40) d += ` Q${x + 20} ${f1(y0 + (x / 40 % 2 ? amp : -amp))} ${x + 40} ${y0}`; return d; };
    // margens de areia, água e o fundo mais escuro no meio
    const band = (top, bot, amp, fill, op = 1) => `<path d="${wave(top, amp)} L420 ${bot} ${(() => { let d = ''; for (let x = 420; x >= -20; x -= 40) d += ` Q${x - 20} ${f1(bot + ((x / 40) % 2 ? -amp : amp))} ${x - 40} ${bot}`; return d; })()} Z" fill="${fill}" opacity="${op}"/>`;
    o += band(326, 474, 9, c.ground2) + band(340, 460, 8, c.accent) + band(372, 428, 6, c.accent2, .55);
    o += `<g class="sc-flow">${[352, 388, 412, 446].map((y, k) => `<path d="${wave(y, 4)}" stroke="${c.light}" stroke-width="${k % 2 ? 1.5 : 2}" stroke-dasharray="14 26" fill="none" opacity=".5" style="--d:${k * .7}s"/>`).join('')}</g>`;
    const stone = (x, y, s) => `<ellipse cx="${x}" cy="${y}" rx="${s}" ry="${s * .6}" fill="#7d8186"/><ellipse cx="${x - s * .3}" cy="${y - s * .2}" rx="${s * .4}" ry="${s * .2}" fill="#fff" opacity=".35"/>`;
    [[30, 336, 9], [70, 466, 7], [360, 332, 8], [330, 470, 10], [16, 470, 6], [388, 466, 7]].forEach(a => { o += stone(...a); });
    const reed = (x, y) => [-6, 0, 6].map(dx => `<path d="M${x + dx} ${y} q${dx / 2} -18 ${dx} -30" stroke="#4d6b2a" stroke-width="2" fill="none"/><ellipse cx="${x + dx * 2}" cy="${y - 30}" rx="2.4" ry="6" fill="#6b4a2a"/>`).join('');
    [[14, 320], [384, 318], [24, 500], [374, 502], [200, 312]].forEach(([x, y]) => { if (x !== 200) o += reed(x, y); });
    const bush = (x, y, s) => `<circle cx="${x}" cy="${y}" r="${s}" fill="#2f5a22"/><circle cx="${x + s * .7}" cy="${y + s * .2}" r="${s * .8}" fill="#3d7030"/><circle cx="${x - s * .2}" cy="${y - s * .4}" r="${s * .5}" fill="${c.light}" opacity=".12"/>`;
    for (let y = 0; y < 820; y += 110) { if (y > 280 && y < 500) continue; o += bush(f1(4 + r() * 20), f1(y + r() * 40), 22) + bush(f1(380 + r() * 20), f1(y + 50 + r() * 40), 22); }
    return o;
  },
  castelo(c) {
    const r = seeded(3); let o = `<defs><pattern id="sc-tile" width="50" height="34" patternUnits="userSpaceOnUse"><rect width="50" height="34" fill="${c.ground}"/><path d="M0 .5H50M.5 0V17M25.5 17V34M0 17.5H50" stroke="${c.ground2}" stroke-width="2"/></pattern></defs>
      <rect width="400" height="800" fill="url(#sc-tile)"/>`;
    for (let k = 0; k < 40; k++) o += `<rect x="${Math.floor(r() * 8) * 50 + (k % 2) * 25}" y="${Math.floor(r() * 24) * 34}" width="25" height="17" fill="${k % 3 ? '#000' : '#fff'}" opacity=".07"/>`;
    // tapete no meio, com borda dourada
    o += `<rect x="140" y="-10" width="120" height="820" fill="${c.accent}"/><rect x="148" y="-10" width="104" height="820" fill="none" stroke="${c.accent2}" stroke-width="3" opacity=".9"/>
      <rect x="140" y="-10" width="120" height="820" fill="url(#sc-sh)" opacity=".5"/>`;
    for (let y = 30; y < 800; y += 90) o += `<path d="M200 ${y} l12 14 l-12 14 l-12 -14Z" fill="${c.accent2}" opacity=".55"/>`;
    // muralhas nos lados, com pilares, tochas e estandartes
    const side = L => { const x0 = L ? 0 : 352; let w = `<rect x="${x0}" y="-10" width="48" height="820" fill="${c.ground2}"/>`;
      for (let y = 0; y < 800; y += 20) w += `<path d="M${x0} ${y}.5H${x0 + 48}M${x0 + ((y / 20) % 2 ? 16 : 32)}.5 ${y}V${y + 20}" stroke="#000" stroke-width="1.2" opacity=".3"/>`;
      w += `<rect x="${L ? 46 : 350}" y="-10" width="4" height="820" fill="#000" opacity=".3"/>`;
      for (let y = 60; y < 800; y += 170) {
        const px = L ? 32 : 344;
        w += `<rect x="${px}" y="${y}" width="24" height="56" rx="3" fill="${c.ground}" stroke="#000" stroke-opacity=".3" stroke-width="2"/>`;
        w += `<g class="sc-torch"><circle cx="${px + 12}" cy="${y - 4}" r="34" fill="url(#sc-glow)"/><path d="M${px + 12} ${y - 16} q8 10 0 16 q-8 -6 0 -16Z" fill="${c.light}"/><path d="M${px + 12} ${y - 8} q3 4 0 7 q-3 -3 0 -7Z" fill="#fff6c8"/></g>`;
        w += `<rect x="${px + 7}" y="${y - 2}" width="10" height="8" fill="#3a2a1a"/>`;
      }
      [130, 470].forEach(y => { const bx = L ? 6 : 360; w += `<path d="M${bx} ${y} h34 v70 l-17 -12 l-17 12Z" fill="${c.accent}" stroke="${c.accent2}" stroke-width="2"/><circle cx="${bx + 17}" cy="${y + 28}" r="7" fill="${c.accent2}"/>`; });
      return w; };
    o = o.replace('<rect width="400"', `<defs><radialGradient id="sc-glow"><stop offset="0" stop-color="${c.light}" stop-opacity=".55"/><stop offset="1" stop-color="${c.light}" stop-opacity="0"/></radialGradient>
      <linearGradient id="sc-sh" x1="0" x2="1"><stop offset="0" stop-color="#000"/><stop offset=".15" stop-color="#000" stop-opacity="0"/><stop offset=".85" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000"/></linearGradient></defs><rect width="400"`);
    return o + side(true) + side(false);
  },
  gelo(c) {
    const r = seeded(13); let o = '';
    for (let k = 0; k < 24; k++) o += `<ellipse cx="${f1(r() * 400)}" cy="${f1(r() * 800)}" rx="${f1(20 + r() * 50)}" ry="${f1(8 + r() * 16)}" fill="${c.ground2}" opacity=".35"/>`;
    // placas de gelo com rachaduras
    [[120, 130, 70], [290, 660, 80], [250, 250, 50], [140, 560, 55]].forEach(([x, y, s]) => {
      o += `<ellipse cx="${x}" cy="${y}" rx="${s}" ry="${s * .45}" fill="${c.accent}" opacity=".55"/><ellipse cx="${x - s * .3}" cy="${y - s * .12}" rx="${s * .35}" ry="${s * .1}" fill="#fff" opacity=".6"/>
        <path d="M${x - s * .6} ${y} l${s * .3} ${-s * .1} l${s * .2} ${s * .15} l${s * .4} ${-s * .12}" stroke="${c.accent2}" stroke-width="1.2" fill="none" opacity=".4"/>`; });
    const pine = (x, y, s) => `<ellipse cx="${x + 4}" cy="${y + s * 1.05}" rx="${s * .7}" ry="${s * .2}" fill="${c.accent2}" opacity=".25"/>` +
      [0, 1, 2].map(k => { const w = s * (.75 - k * .18), yy = y + s * (.9 - k * .38); return `<path d="M${x - w} ${yy} L${x} ${yy - s * .55} L${x + w} ${yy}Z" fill="${c.accent2}"/><path d="M${x - w * .55} ${yy - s * .2} L${x} ${yy - s * .55} L${x + w * .45} ${yy - s * .23} q-${w * .3} 6 -${w * .5} 0Z" fill="#fff" opacity=".9"/>`; }).join('');
    for (let y = -20; y < 840; y += 80 + r() * 30) { o += pine(f1(12 + r() * 26), f1(y), 40 + r() * 14); o += pine(f1(362 + r() * 26), f1(y + 40), 40 + r() * 14); }
    for (let k = 0; k < 14; k++) o += `<circle cx="${f1(k % 2 ? r() * 50 : 350 + r() * 50)}" cy="${f1(r() * 800)}" r="${f1(14 + r() * 16)}" fill="#fff" opacity=".85"/>`;
    o += `<g class="sc-snow">${Array.from({ length: 26 }, (_, k) => `<circle class="sn" style="--d:${f1((k * .77) % 10)}s;--x:${f1(r() * 40 - 20)}px" cx="${f1(r() * 400)}" cy="-6" r="${f1(1.5 + r() * 2)}" fill="#fff"/>`).join('')}</g>`;
    return o;
  },
  vulcao(c) {
    const r = seeded(17); let o = `<defs><filter id="sc-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter></defs>`;
    for (let k = 0; k < 30; k++) o += `<ellipse cx="${f1(r() * 400)}" cy="${f1(r() * 800)}" rx="${f1(20 + r() * 40)}" ry="${f1(8 + r() * 14)}" fill="${c.ground2}" opacity=".5"/>`;
    // rios de lava (com brilho)
    let lava = '';
    for (let k = 0; k < 7; k++) { let x = r() * 400, y = r() * 800, d = `M${f1(x)} ${f1(y)}`; for (let q = 0; q < 5; q++) { x += r() * 60 - 30; y += 18 + r() * 26; d += ` L${f1(x)} ${f1(y)}`; } lava += `<path d="${d}" stroke-width="${f1(2 + r() * 2.5)}"/>`; }
    o += `<g class="sc-lava"><g stroke="${c.accent}" fill="none" filter="url(#sc-blur)" opacity=".9">${lava}</g><g stroke="${c.accent2}" fill="none">${lava}</g></g>`;
    // poças de lava nos lados e rochas
    [[10, 150, 50], [392, 420, 56], [16, 660, 46], [386, 40, 40]].forEach(([x, y, s]) => {
      o += `<ellipse cx="${x}" cy="${y}" rx="${s + 12}" ry="${s * .6 + 10}" fill="#120c0a"/><ellipse class="sc-pool" cx="${x}" cy="${y}" rx="${s}" ry="${s * .6}" fill="${c.accent}"/><ellipse cx="${x - s * .2}" cy="${y - s * .1}" rx="${s * .5}" ry="${s * .25}" fill="${c.accent2}" opacity=".8"/>`; });
    for (let k = 0; k < 12; k++) { const x = f1(k % 2 ? 20 + r() * 40 : 340 + r() * 40), y = f1(r() * 800), s = 10 + r() * 12;
      o += `<path d="M${x - s} ${y + s * .5} L${x - s * .5} ${y - s * .6} L${x + s * .3} ${y - s * .7} L${x + s} ${y + s * .5}Z" fill="#241816"/><path d="M${x - s * .5} ${y - s * .6} L${x + s * .3} ${y - s * .7} L${x} ${y - s * .1}Z" fill="${c.light}" opacity=".18"/>`; }
    o += `<g class="sc-ember">${Array.from({ length: 16 }, (_, k) => `<circle class="em" style="--d:${f1((k * .63) % 7)}s;--x:${f1(r() * 40 - 20)}px" cx="${f1(r() * 400)}" cy="810" r="${f1(1.2 + r() * 1.6)}" fill="${k % 2 ? c.accent2 : c.light}"/>`).join('')}</g>`;
    return o;
  },
};
// o cenário inteiro (desenho ou imagem), atrás de tudo na tela da batalha
function sceneHTML(a) {
  a = arenaFix(a);
  const c = Object.fromEntries(SCENE_COLORS.map(f => [f, hexOk(a[f], SCENES[a.scene][f])])), img = imgUrl(a.img);
  const art = img ? '' : `<svg class="sc-art" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="400" height="800" fill="${c.ground}"/>${SCENE_ART[a.scene](c)}</svg>`;
  return `<div class="bt-scene sc-${a.scene} ${a.fx ? 'fx' : ''}" style="--light:${c.light}${img ? `;background-image:${img}` : ''}">${art}</div>`;
}
// cenário da batalha atual: o cenário base (o primeiro da lista de Cenários) em todas as partidas;
// com um terreno em jogo, a arte da carta cobre a tela (sem arte, fica o cenário base)
const terArt = c => (c && c.studio && c.studio.chkArt && c.studio.artSrc ? artURL(c.studio.artSrc) : '');
const battleArena = st => { const t = st && st.g && st.g.ter && C(st.g.ter);
  const base = arenaOf(''), img = terArt(t);
  return img ? { ...base, id: 'ter_' + t.id, img, fx: false } : base; };
function renderBattle() {
  const st = B.st, root = $('#bt'); if (!st || !root) return;
  // o cenário fica numa camada à parte (#btscene): só é desenhado de novo quando muda, para as animações seguirem
  const host = $('#btscene'), ar = battleArena(st), key = JSON.stringify(ar);
  if (host && host.dataset.k !== key) { host.dataset.k = key; host.innerHTML = sceneHTML(ar); }
  root.classList.toggle('tac', E.isTac(st.g));
  if (E.isTac(st.g)) return renderTac(root);
  const g = st.g, me = g[myK()], op = g[opK()], tg = selTargets();
  const n = me.hand.length, ov = n <= 5 ? -4 : -Math.min(30, 4 + (n - 5) * 5);
  let mid = '';
  // no seu turno, dá para encerrar a qualquer momento (atacar também encerra)
  if (g.phase === 'main' && g.cur === myK() && !st.auto) mid = `<button class="endbtn" data-b="end" ${myMain() ? '' : 'disabled'}>Encerrar turno</button>`;
  else if (g.phase === 'main' && g.cur !== myK()) mid = `<div class="endbtn wait">${isPvp() ? `Vez de ${esc(op.name || 'Adversário')}` : 'Vez do oponente'}</div>`;
  const row = (view, ids) => `<div class="frow">${ids.map(i => slotHTML(view, i, tg[view])).join('')}</div>`;
  root.innerHTML = `
    <div class="bt-line timed ${g.phase === 'main' && g.cur !== myK() ? 'op' : ''}">${timeBarHTML()}</div>
    ${terrainHTML()}
    <div class="bt-oppbar"><span ${personAct(isPvp() && st.opp.oid)}>${esc(isPvp() ? op.name || 'Adversário' : 'Oponente')}</span></div>
    <div class="bt-ohand">${op.hand.map((_, i) => `<div class="cback" style="--r:${(i - (op.hand.length - 1) / 2) * 7}deg"></div>`).join('')}</div>
    <div class="pile o"><div class="cback"></div><span>${op.deck.length}</span></div>
    <div class="bt-field">
      <div class="fside op">${row('op', [3, 4, 5])}${row('op', [0, 1, 2])}</div>
      <div class="fside me">${row('me', [0, 1, 2])}${row('me', [3, 4, 5])}</div>
    </div>
    ${mid}
    <button class="auto ${st.auto ? 'on' : ''}" data-b="auto">Auto</button>
    <button class="bt-menu" data-b="menu">${icon('menu')}</button>
    <div class="pile m"><div class="cback"></div><span>${me.deck.length}</span></div>
    <div class="bt-hand" style="--ov:${ov}px">${me.hand.map((h, i) => {
      const off = i - (n - 1) / 2, playable = myMain() && E.canPlay(g, myK(), i);
      const picked = st.sel && st.sel.hi === i && st.sel.kind !== 'attack';
      return `<div class="hc ${playable ? 'playable' : ''} ${picked ? 'picked' : ''}" data-b="hand" data-i="${i}" style="--r:${off * 3}deg;--y:${Math.abs(off) * 3}px">${cardHTML(C(h))}</div>`; }).join('')}</div>
    <div class="bt-mybar"><span>${esc(S.name)}</span></div>
    ${st.banner ? `<div class="bt-banner ${st.bannerPersist ? 'persist' : ''}">${esc(st.banner)}${st.sel ? '<button data-b="cancel">✕</button>' : ''}</div>` : ''}`;
}
