/* Tela do modo Tático (js/engine.js com g.mode === 'tatico'): tabuleiro de 4 colunas × 5 filas que os dois dividem.
   A sua primeira fila fica sempre embaixo (quem joga pelo lado 'op' vê o tabuleiro girado, como no xadrez).
   O tabuleiro usa a largura toda; seu nome e o seu baralho ficam no canto de baixo, como os do adversário no de cima;
   Passar (com o tempo num anel), Auto e menu ficam soltos à direita, no rodapé. O baralho do adversário fica junto do nome dele, no alto. Os pontos de ação
   (E.TAC.ap por turno) aparecem como bolinhas junto do nome de quem está jogando.
   Tocar num personagem seu: bolinhas = casas para onde ele anda; borda vermelha = alvos ao alcance.
   Tocar numa bolinha anda; tocar num alvo abre as habilidades que o acertam; tocar nele de novo abre todas. */
const tacN = () => E.TAC.cols * E.TAC.rows;
const tacOrder = () => { const l = [...Array(tacN()).keys()]; return myK() === 'op' ? l.reverse() : l; };
// o que está na casa: { k: lado do motor, x: carta, ter: terreno? } (personagem, Missão, terreno ou quem acabou de cair)
function tacAt(sq) {
  const st = B.st, g = st.g;
  for (const k of ['me', 'op']) { const x = g[k].field[sq] || (st.ghosts[k] || {})[sq]; if (x) return { k, x }; }
  const t = E.terAt(g, sq) || (st.terGhost && st.terGhost.sq === sq ? st.terGhost : null);
  return t ? { k: t.own, x: t, ter: true } : null;
}
// casas marcadas na seleção atual: move = bolinhas; atk = alvos em vermelho; tgt = casas para tocar (colocar, item, habilidade)
function tacMarks() {
  const st = B.st, g = st.g, sel = st.sel, me = g[myK()], M = { move: [], atk: [], tgt: [] };
  if (!sel || !myMain()) return M;
  if (sel.kind === 'piece') {
    M.move = E.moveTargets(g, myK(), sel.idx);
    const a = me.field[sel.idx], o = g[opK()];
    if (a) atksOf(C(a)).forEach((atk, ai) => {
      if (atk.support || !E.canAttack(g, myK(), sel.idx, ai)) return;
      const ct = E.clickTargets(g, myK(), sel.idx, ai);
      (ct || E.hitsFor(atk, o, null, E.inReach(g, myK(), sel.idx, atk), sel.idx)).forEach(i => { if (!M.atk.includes(i)) M.atk.push(i); });
    });
    return M;
  }
  if (sel.kind === 'place') M.tgt = E.placeFor(g, myK(), g[myK()].hand[sel.hi]);   // 2 ou 3 estrelas: a casa da carta que ela evolui
  else if (sel.kind === 'terrain') M.tgt = E.terSq(g, myK());
  else if (sel.kind === 'item') { const c = C(me.hand[sel.hi]);
    M.tgt = (sel.first != null ? E.itemTargets2(g, myK(), c, sel.first) : E.itemTargets(g, myK(), c)) || []; }
  else if (sel.kind === 'attack') M.tgt = E.clickTargets(g, myK(), sel.idx, sel.ai) || [];
  else if (sel.kind === 'sac') M.tgt = E.sacTargets(g, myK(), sel.mi);
  return M;
}
// escolhe um personagem seu: mostra para onde anda e quem ele alcança
function tacPick(idx) {
  const g = G(), x = g[myK()].field[idx];
  if (!x || !myMain() || x.down || !E.fighter(x)) return false;
  if (!E.moveTargets(g, myK(), idx).length && !E.canAnyAttack(g, myK(), idx)) { clearSel(); renderBattle(); attackMenu(idx); return true; }
  setSel({ kind: 'piece', idx }, 'Bolinha anda · vermelho ataca · toque de novo no personagem para ver as habilidades');
  return true;
}
// depois de andar ou agir, o mesmo personagem continua escolhido enquanto ainda puder fazer algo
function tacKeep(uid) {
  const g = G(), s = g[myK()], idx = s.field.findIndex(x => x && x.uid === uid);
  if (idx >= 0 && myMain() && (E.moveTargets(g, myK(), idx).length || E.canAnyAttack(g, myK(), idx))) tacPick(idx);
}
const tacInfo = (x, extra = '', btn = '') => modal(`<div style="width:78%;margin:0 auto">${cardHTML(C(x))}</div>${extra}
  <div class="prev-act col">${btn}<button class="bt-x" data-b="close" aria-label="Fechar">✕</button></div>`, 'clear');
function onSq(sq) {
  const st = B.st, g = st.g, at = tacAt(sq), sel = st.sel, me = g[myK()];
  const mine = !!at && !at.ter && at.k === myK();
  if (sel && sel.kind !== 'piece') {
    if (!tacMarks().tgt.includes(sq)) {
      if (sel.kind === 'attack' && at && at.k !== myK()) toast('Fora do alcance desta habilidade');
      else if (sel.kind === 'place') toast(E.evolves(me.hand[sel.hi]) ? 'Toque na carta que ela evolui' : 'Coloque numa casa vazia marcada');
      else if (sel.kind === 'terrain') toast('O terreno vai numa casa vazia da sua primeira fila');
      return;
    }
    clearSel();
    if (sel.kind === 'place') return doMove('place', [sel.hi, sq], { chain: false });
    if (sel.kind === 'terrain') return doMove('playTerrain', [sel.hi, sq], { chain: false });
    if (sel.kind === 'item') {
      const c = C(me.hand[sel.hi]), two = E.itemTwo(c);
      if (two && sel.first == null) return setSel({ ...sel, first: sq }, (TWO_ASK[E.twoOf(E.useOf(c))] || [])[1] || 'Escolha o segundo alvo');
      return doMove('useItem', sel.first != null ? [sel.hi, sel.first, sq] : [sel.hi, sq], { chain: false });
    }
    if (sel.kind === 'attack') { const uid = me.field[sel.idx].uid; return doMove('attack', [sel.idx, sel.ai, sq]).then(() => tacKeep(uid)); }
    if (sel.kind === 'sac') return doMove('sacrifice', [sel.mi, sq], { chain: false });
    return;
  }
  if (sel && sel.kind === 'piece') {
    const M = tacMarks(), uid = me.field[sel.idx] && me.field[sel.idx].uid;
    if (sq === sel.idx) return attackMenu(sq);
    if (M.move.includes(sq)) { clearSel(); return doMove('move', [sel.idx, sq]).then(() => tacKeep(uid)); }
    if (M.atk.includes(sq)) return attackMenu(sel.idx, sq);
    if (mine && tacPick(sq)) return;
    clearSel(); renderBattle();
    if (!at) return;
  }
  if (!at) return;
  if (at.ter) { const c = C(at.x);
    return tacInfo(at.x, `<div class="prev-stat">PV ${Math.max(0, E.hpLeft(at.x))}/${c.hp} · ${at.k === myK() ? 'Seu terreno' : `Terreno de ${esc(oppName())}`} · vale nas casas vizinhas · ${esc(c.text || '')}</div>`); }
  if (!mine && at.x.down) return toast('Carta de costas: só aparece quando desvirar');
  if (mine && myMain() && tacPick(sq)) return;
  if (E.isMis(at.x)) return tacInfo(at.x, misLine(at.x) + statusLine(at.x), mine ? sacBtn(sq) : '');
  tacInfo(at.x, (mine && at.x.down ? '<div class="prev-stat">De costas: nada dela conta até desvirar, no seu próximo turno.</div>' : '') + termsHTML(C(at.x)) + statusLine(at.x));
}
// uma casa do tabuleiro
function tacSq(sq, M) {
  const st = B.st, g = st.g, at = tacAt(sq), R = E.TAC.rows;
  const row = E.sqR(sq), mineRow = row === E.sqR(E.homeSq(myK())[0]), opRow = row === E.sqR(E.homeSq(opK())[0]);
  const aura = g.ters.find(t => t.sq !== sq && E.sqDist(t.sq, sq) <= 1);
  const cls = ['tq', mineRow ? 'home-me' : opRow ? 'home-op' : row === Math.floor(R / 2) ? 'midrow' : '',
    aura ? (aura.own === myK() ? 'aura-me' : 'aura-op') : '', M.move.includes(sq) ? 'move' : '', M.atk.includes(sq) ? 'atk' : '',
    M.tgt.includes(sq) ? (at ? 'tgt' : 'tgt empty') : ''].join(' ');
  let inner = '';
  if (at) {
    const x = at.x, c = C(x), fx = st.fx[x.uid] || '', theirs = at.k !== myK();
    if (at.ter) {
      const hp = Math.max(0, E.hpLeft(x)), pct = hp / c.hp * 100, pop = st.pops && st.pops[x.uid];
      inner = `<div class="sl ter ${fx}" data-uid="${x.uid}"><div class="hp">${hp}<span class="bar ${pct <= 25 ? 'low' : pct <= 50 ? 'mid' : ''}"><i style="width:${pct}%"></i></span></div>
        <div class="mk ${theirs ? 'op' : 'me'}">MAPA</div>${cardHTML(c)}${pop ? `<div class="pop" ${pop.heal ? 'style="color:#2fd08a"' : ''}>${popIcons(pop.txt)}</div>` : ''}</div>`;
    } else if (theirs && x.down) {
      const pop = st.pops && st.pops[x.uid];
      inner = `<div class="sl ${fx}" data-uid="${x.uid}"><div class="mk op">NOVA</div><div class="cback"></div>${pop ? `<div class="pop">${popIcons(pop.txt)}</div>` : ''}</div>`;
    } else {
      const hp = Math.max(0, E.hpLeft(x)), pct = hp / E.hpMax(x) * 100, pop = st.pops && st.pops[x.uid];
      const can = !theirs && myMain() && !st.sel && (E.canAnyAttack(g, myK(), sq) || E.moveTargets(g, myK(), sq).length > 0);
      const picked = st.sel && st.sel.kind === 'piece' && st.sel.idx === sq;
      const tired = !theirs && !x.down && E.fighter(x) && atksOf(c).length > 0 && atksOf(c).every((_, ai) => E.cdOf(x, ai) > 0);   // todas as habilidades recarregando
      inner = `<div class="sl ${theirs ? 'foe' : ''} ${x.down ? 'wait' : ''} ${can ? 'can' : ''} ${tired ? 'tired' : ''} ${picked ? 'picked' : ''} ${fx}" data-uid="${x.uid}">
        <div class="hp">${hp}<span class="bar ${pct <= 25 ? 'low' : pct <= 50 ? 'mid' : ''}"><i style="width:${pct}%"></i></span></div>
        ${theirs ? '<div class="mk op">ADV</div>' : ''}${cardHTML(c)}
        ${E.isMis(x) ? `<div class="misp" title="Missão">📜 ${misProg(x).join('/')}</div>` : ''}
        ${stsHTML(x)}
        ${pop ? `<div class="pop" ${pop.heal ? 'style="color:#2fd08a"' : ''}>${popIcons(pop.txt)}</div>` : ''}
        ${x.down ? '<div class="zz" title="De costas: desvira no seu próximo turno">↻</div>' : ''}
      </div>`;
    }
  }
  return `<div class="${cls}" data-b="sq" data-sq="${sq}">${inner}</div>`;
}
// pontos de ação: acesos só para quem está jogando
const tacAP = k => { const g = G(), n = g.cur === k && g.phase === 'main' ? g[k].ap || 0 : 0;
  return `<b class="tacap" title="Pontos de ação: ${n}">${[...Array(Math.max(E.TAC.ap, n)).keys()].map(i => `<i class="${i < n ? '' : 'off'}"></i>`).join('')}</b>`; };
function renderTac(root) {
  const st = B.st, g = st.g, me = g[myK()], op = g[opK()], M = tacMarks();
  const n = me.hand.length, ov = n <= 5 ? -4 : -Math.min(30, 4 + (n - 5) * 5), f = turnFrac();
  let end = '';
  if (g.phase === 'main' && g.cur === myK()) end = `<button class="endb ${f <= .3 ? 'low' : ''}" id="btend" data-b="end" style="--p:${f}" ${myMain() ? '' : 'disabled'}>Passar</button>`;
  else if (g.phase === 'main') end = `<div class="endb op" id="btend" style="--p:${f}">Aguarde</div>`;
  root.innerHTML = `
    <div class="bt-ohand">${op.hand.map((_, i) => `<div class="cback" style="--r:${(i - (op.hand.length - 1) / 2) * 7}deg"></div>`).join('')}</div>
    <div class="bt-oppbar"><span ${personAct(isPvp() && st.opp.oid)}>${esc(isPvp() ? op.name || 'Adversário' : 'Oponente')}</span>${tacAP(opK())}<b class="tdeck" title="Cartas no baralho do adversário"><i class="cback"></i>${op.deck.length}</b></div>
    <div class="tboard">${tacOrder().map(sq => tacSq(sq, M)).join('')}</div>
    <div class="bt-hand" style="--ov:${ov}px">${me.hand.map((h, i) => {
      const off = i - (n - 1) / 2, playable = myMain() && E.canPlay(g, myK(), i);
      const picked = st.sel && st.sel.hi === i && st.sel.kind !== 'attack' && st.sel.kind !== 'piece';
      return `<div class="hc ${playable ? 'playable' : ''} ${picked ? 'picked' : ''}" data-b="hand" data-i="${i}" style="--r:${off * 3}deg;--y:${Math.abs(off) * 3}px">${cardHTML(C(h))}</div>`; }).join('')}</div>
    <div class="bt-mybar"><span>${esc(S.name)}</span>${tacAP(myK())}<b class="tdeck" title="Cartas no seu baralho"><i class="cback"></i>${me.deck.length}</b></div>
    <div class="tbar">
      ${end}
      <button class="auto ${st.auto ? 'on' : ''}" data-b="auto">Auto</button>
      <button class="bt-menu" data-b="menu">${icon('menu')}</button>
    </div>
    ${st.banner ? `<div class="bt-banner ${st.bannerPersist ? 'persist' : ''}"><span>${esc(st.banner).replace(/^Bolinha/, '<b class="hi-mv">Bolinha</b>').replace(' vermelho ', ' <b class="hi-atk">vermelho</b> ')}</span>${st.sel ? '<button data-b="cancel">✕</button>' : ''}</div>` : ''}`;
}
// andar: a carta desliza da casa antiga para a nova
async function tacMoveAnim(e) {
  const old = $(`#bt [data-uid="${e.uid}"]`), r0 = old && old.getBoundingClientRect();
  renderBattle();
  const el = $(`#bt [data-uid="${e.uid}"]`);
  if (r0 && el && el.animate) { const r1 = el.getBoundingClientRect();
    el.animate([{ transform: `translate(${r0.left - r1.left}px,${r0.top - r1.top}px)` }, { transform: 'none' }], { duration: 260, easing: 'ease-out' }); }
  await sleep(300);
}

/* ---------------- robô do Tático: decisões (não desenham nada; tests/tatico-test.js joga com elas) ----------------
   A cada ponto de ação: usa a habilidade que mais rende (a pontuação do modo de hoje: dano, quem cai, cura, estados)
   ou anda 1 casa, se a casa nova for melhor: mais alvos bons ao alcance, menos perigo dos ataques do adversário
   e mais perto da luta. Quem cairia na casa nova só vai lá se não houver coisa melhor. */
const tacReach = { melee: 1, mid: 2, ranged: 3 };
// pesos: perigo, distância da luta, ganho mínimo para andar (o robô fica mais ousado com o passar dos turnos)
const TAC_AI = { threat: .45, near: .8, min: .5, late: 30 };
const tacOff = x => atksOf(C(x)).map((atk, ai) => [atk, ai]).filter(([atk]) => !atk.support && atk.dmg > 0);
// quanto `x` (do lado who) consegue bater a partir da casa sq: o melhor golpe num inimigo ao alcance (cair vale mais)
function tacHitValue(g, who, x, sq) {
  const o = g[E.other(who)]; let best = 0;
  tacOff(x).forEach(([atk]) => { const r = tacReach[atk.range] || 3;
    E.occupied(o).forEach(i => { if (E.sqDist(sq, i) > r) return; const d = o.field[i], dmg = E.calcDmg(g, who, x, atk, d), left = E.hpLeft(d);
      best = Math.max(best, Math.min(dmg, left) + (dmg >= left ? 6 : 0) + (E.isMis(d) ? 2 : 0)); }); });
  return best;
}
// perigo na casa sq para `x`: o dano que os inimigos dariam nele no próximo turno (andando 1 casa e atacando)
function tacThreat(g, who, x, sq) {
  const ow = E.other(who), o = g[ow]; let sum = 0;
  E.occupied(o).forEach(i => { const e = o.field[i]; if (!E.fighter(e)) return; let m = 0;
    tacOff(e).forEach(([atk]) => { if (E.sqDist(i, sq) <= (tacReach[atk.range] || 3) + 1) m = Math.max(m, E.calcDmg(g, ow, e, atk, x)); });
    sum += m; });
  return sum;
}
// quanto vale `x` estar na casa sq
function tacSpot(g, who, x, sq) {
  const o = g[E.other(who)], foes = E.occupied(o), left = E.hpLeft(x);
  const th = tacThreat(g, who, x, sq), near = foes.length ? Math.min(...foes.map(i => E.sqDist(sq, i))) : 0;
  const bold = Math.min(1, g.turn / TAC_AI.late), dies = th >= left;   // quem cairia ali só vai se não houver jeito
  return tacHitValue(g, who, x, sq) - th * TAC_AI.threat * (1 - .5 * bold) - (dies ? 8 : 0) - near * TAC_AI.near * (1 + bold);
}
// as jogadas possíveis com 1 ponto de ação, da melhor para a pior: [{ v, a: 'attack' | 'move', args }]
// (os bots da Fila usam a lista inteira: supabase/bot-ai.js)
function tacCands(g, who) {
  const s = g[who], cands = [];
  ['off', 'sup'].forEach(k => { const m = bestMove(g, who, k === 'off'); if (m) cands.push({ v: scoreAttack(g, who, m.idx, m.ai, m.t), a: 'attack', args: [m.idx, m.ai, m.t] }); });
  const homeBusy = s.hand.some(h => E.isChar(h) && !E.isMis(h)) && !E.homeSq(who).some(q => E.freeSq(g, q));
  E.occupied(s).forEach(idx => { const x = s.field[idx], mt = E.moveTargets(g, who, idx); if (!mt.length) return;
    const here = tacSpot(g, who, x, idx);
    mt.forEach(q => { let v = tacSpot(g, who, x, q) - here;
      if (homeBusy && E.homeSq(who).includes(idx) && !E.homeSq(who).includes(q)) v += 1.5;   // abre lugar para quem está na mão
      if (v > TAC_AI.min) cands.push({ v: v * .8, a: 'move', args: [idx, q] }); }); });
  return cands.sort((p, q) => q.v - p.v);
}
// a próxima jogada: a melhor da lista, ou null (passar)
function tacNextAct(g, who) { const c = tacCands(g, who); return c.length && c[0].v > 0 ? c[0] : null; }
// onde colocar: quem luta no meio da primeira fila; Missões nas pontas (deixando um canto livre se há terreno na mão)
// quem luta pode entrar mais à frente, na área de um Posto avançado seu (perto do adversário, mas não colado nele)
function tacPlaceSq(g, who, h) {
  // 2 ou 3 estrelas: entra no lugar da carta que ela evolui (a que mais apanhou ganha mais com a Vida a mais)
  if (E.evolves(h)) return E.evoSq(g, who, h).sort((p, q) => E.hpLeft(g[who].field[p]) - E.hpLeft(g[who].field[q]))[0] ?? null;
  const home = E.homeSq(who), cor = E.cornerSq(who), free = home.filter(q => E.freeSq(g, q)), all = E.placeSq(g, who);
  if (!all.length) return null;
  if (E.isMis(h) && E.occupied(g[who]).some(i => E.isMis(g[who].field[i]))) return null;   // só 1 Missão na mesa
  if (E.isMis(h)) { const ter = g[who].hand.some(E.isTer), fc = cor.filter(q => E.freeSq(g, q));
    if (free.length < 2 || (ter && fc.length < 2)) return null;
    return fc.length ? fc[0] : null; }
  const foes = E.occupied(g[E.other(who)]), near = q => (foes.length ? Math.min(...foes.map(f => E.sqDist(q, f))) : 9);
  const fwd = all.filter(q => !home.includes(q) && near(q) >= 2).sort((p, q) => near(p) - near(q));
  if (fwd.length) return fwd[0];
  const mid = free.filter(q => !cor.includes(q));
  return (mid.length ? mid : free)[0] ?? null;
}
// em qual casa pôr o terreno: onde o efeito pega mais gente que ele ajuda (e menos gente que ele atrapalha);
// Posto avançado: onde abre mais casas livres fora da primeira fila. Deixa uma casa livre para quem está na mão
function tacTerSq(g, who, c) {
  const A = c.aura || {}, good = STATUS[A.st] && !STATUS[A.st].neg ? 1 : -1, home = E.homeSq(who);
  const fake = q => ({ sq: q, own: who, id: c.id });
  const score = A.st === 'base' ? q => Array.from({ length: E.TAC.cols * E.TAC.rows }, (_, i) => i).filter(i => !home.includes(i) && E.freeSq(g, i) && E.terIn(fake(q), i)).length
    : q => ['me', 'op'].reduce((v, w) => v + E.occupied(g[w]).filter(i => E.terIn(fake(q), i) && E.fighter(g[w].field[i])
      && !(A.who === 'own' && w !== who) && !(A.who === 'opp' && w === who)).length * (w === who ? good : -good), 0);
  const fc = E.terSq(g, who); if (!fc.length) return null;
  if (fc.length < 2 && g[who].hand.some(h => E.isChar(h) && !E.isMis(h)) && !E.placeSq(g, who).some(q => !home.includes(q))) return null;
  return fc.sort((p, q) => score(q) - score(p) || (E.cornerSq(who).includes(q) ? 1 : 0) - (E.cornerSq(who).includes(p) ? 1 : 0))[0];
}
/* o turno inteiro do robô, uma jogada de cada vez ({ a, args }): quem chama aplica a jogada em g antes de pedir a próxima.
   Não sorteia nada: com a mesma partida, joga sempre igual. A tela (aiPlayTac) e o servidor (supabase/function-handler.js, que refaz
   as partidas contra o computador) usam esta mesma função: se ela mudar, publique a função pvp-move de novo. */
function* tacTurn(g, who) {
  const s = g[who], on = () => g.phase === 'main' && g.cur === who;
  for (const mis of [false, true]) for (let i = s.hand.length - 1; i >= 0 && on(); i--) {
    const h = s.hand[i]; if (!h || !E.isChar(h) || E.isMis(h) !== mis || !E.canPlaceMore(g, who, h)) continue;
    if (mis && !s.field.some(x => x && E.fighter(x))) continue;
    const sq = tacPlaceSq(g, who, h); if (sq != null) yield { a: 'place', args: [i, sq] };
  }
  const ti = s.hand.findIndex(h => E.isTer(h) && aiTerrainOk(g, who, C(h))), tsq = ti >= 0 ? tacTerSq(g, who, C(s.hand[ti])) : null;
  if (on() && tsq != null && E.canPlay(g, who, ti)) yield { a: 'playTerrain', args: [ti, tsq] };
  for (let i = s.hand.length - 1, n = 0; i >= 0 && on() && n < 20; i--) {
    const h = s.hand[i]; if (!h || E.isChar(h) || E.isTer(h) || !E.canPlay(g, who, i)) continue;
    const pick = aiItem(g, who, C(h)); if (!pick) continue;
    yield { a: 'useItem', args: [i, ...pick] };
    i = s.hand.length; n++;
  }
  for (let k = 0; k < 10 && on() && E.tacBusy(g, who); k++) {
    const m = tacNextAct(g, who); if (!m) break;
    yield { a: m.a, args: m.args };
  }
  if (on()) yield { a: 'endTurn', args: [] };
}
// fim das decisões do robô
async function aiPlayTac(st, g, who) {
  const mine = who === myK();
  const act = (a, args, opts) => (mine ? doMove(a, args, opts) : run(E[a](g, who, ...args), opts));
  const live = () => B.st === st && g.phase === 'main' && g.cur === who && (!mine || st.auto);
  const WAIT = { move: 150, attack: 250, playTerrain: 300, useItem: 300 };
  let placed = false;   // os personagens entram todos de uma vez na tela
  st.busy = true;
  for (const m of tacTurn(g, who)) {
    if (!live()) return;
    if (m.a === 'place') { if (E.place(g, who, ...m.args).ok && mine) noteMove('place', m.args); placed = true; continue; }
    if (placed) { placed = false; renderBattle(); await sleep(500); if (!live()) return; }
    if (m.a === 'endTurn') { await sleep(400); if (live()) await act('endTurn', []); return; }
    await act(m.a, m.args, m.a === 'playTerrain' || m.a === 'useItem' ? { chain: false } : undefined);
    if (!live()) return;
    st.busy = true; await sleep(WAIT[m.a]);
  }
}
