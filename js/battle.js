/* =========================================================
   BATALHA — 2 linhas de 3 espaços, Pontos de Ação (PA) e IA
   Campo de cada lado: índices 0-2 = linha de frente, 3-5 = linha de trás
   (o índice % 3 é a fila: 0 esquerda, 1 meio, 2 direita).
   ========================================================= */
const B = { st: null };
let UID = 1;

const mkInst = id => ({ uid: UID++, id, card: CARD[id], dmg: 0, st: {}, used: [], played: 0 });
const actsOf = x => Math.max(1, x.card.acts || 1);           // Ações da carta: quantas vezes age por turno
const actsLeft = x => actsOf(x) - x.used.length;
// `a` tem vantagem sobre `d` quando a soma de Elemento + Raça + Classe é positiva (matchup em data.js)
const hasAdv = (a, d) => matchup(a, d).total > 0;
const isChar = x => x.card.kind === 'criatura';
const other = w => w === 'me' ? 'op' : 'me';
const occupied = s => s.field.map((x, i) => x ? i : -1).filter(i => i >= 0);
const frontRow = s => [0, 1, 2].some(i => s.field[i]) ? [0, 1, 2] : [3, 4, 5];
const hpLeft = x => x.card.hp - x.dmg;
const paFor = s => RULES.paBase + occupied(s).length * RULES.paPerCard; // PA do jogador: base + 1 por carta em campo
const hasSt = (x, k) => !!(x.st[k] > 0);
const negOf = x => Object.keys(x.st).filter(k => STATUS[k].neg);

function newSide(type, name, ids) {
  return { type, name, deck: shuffle((ids || buildDeck(type)).map(mkInst)), hand: [], field: Array(6).fill(null), discard: [],
    turns: 0, pa: 0, buff: 0 };
}
function drawN(s, n) { for (let i = 0; i < n && s.deck.length; i++) s.hand.push(s.deck.shift()); }
function drawOpening(s) {
  const bi = s.deck.findIndex(isChar);
  if (bi >= 0) s.hand.push(s.deck.splice(bi, 1)[0]);
  shuffle(s.deck); drawN(s, RULES.hand - s.hand.length);
}

/* ---------------- alvos e dano ---------------- */
// lado que a habilidade mira: ataque = oponente, suporte = os seus personagens
const aimSide = (s, o, atk) => atk.support ? s : o;
// espaços que o jogador pode TOCAR como alvo (null = sem escolha). `o` = lado mirado (ver aimSide)
function clickTargets(a, atk, o) {
  if (atk.area !== 'single' && atk.area !== 'line') return null;
  const pool = a.card.range === 'melee' && !atk.support ? frontRow(o) : [0, 1, 2, 3, 4, 5];
  return pool.filter(i => o.field[i]);
}
// quem é atingido de fato
function hitsFor(atk, o, t) {
  if (atk.area === 'single') return [t];
  if (atk.area === 'line') return [t % 3, t % 3 + 3].filter(i => o.field[i]);
  if (atk.area === 'front') return frontRow(o).filter(i => o.field[i]);
  if (atk.area === 'all') return occupied(o);
  return [];
}
function calcDmg(s, a, atk, d) {
  if (!atk.dmg) return 0;
  let v = atk.dmg + s.buff;
  for (const k in a.st) if (a.st[k] > 0 && STATUS[k].out) v += STATUS[k].out;
  for (const k in d.st) if (d.st[k] > 0 && STATUS[k].inc) v += STATUS[k].inc;
  v += matchup(a.card, d.card).total;                            // Elemento + Raça + Classe
  v -= d.card.react || 0;                                        // ✋ Reação: sempre reduz
  return Math.max(0, v);
}
function whyNot(s, idx, ai) {
  const a = s.field[idx], atk = atksOf(a.card)[ai], o = B.st[s === B.st.me ? 'op' : 'me'];
  if (!atk.basic && a.used.includes(ai)) return 'Já usada neste turno';
  if (actsLeft(a) <= 0) return actsOf(a) > 1 ? `Já fez ${actsOf(a)} ações` : 'Já agiu neste turno';
  if (hasSt(a, 'atordoado')) return 'Atordoado';
  if (s.pa < atk.pa) return `Faltam ${atk.pa - s.pa} PA`;
  if (atk.area !== 'none' && !atk.support && !occupied(o).length) return 'Sem alvos';
  const ct = clickTargets(a, atk, aimSide(s, o, atk));
  if (ct && !ct.length) return 'Sem alvos ao alcance';
  return '';
}
const canAttack = (s, idx, ai) => !whyNot(s, idx, ai);
const canAnyAttack = (s, idx) => s.field[idx] && atksOf(s.field[idx].card).some((_, ai) => canAttack(s, idx, ai));

function addStatus(x, k, t) { x.st[k] = Math.max(x.st[k] || 0, t); }

/* ---------------- jogar cartas da mão (grátis) ---------------- */
function trainerTargets(s, c) {
  if (c.effect === 'heal') return occupied(s).filter(i => s.field[i].dmg > 0);
  if (c.effect === 'cleanse') return occupied(s).filter(i => negOf(s.field[i]).length);
  return null;
}
function trainerOk(s, c) {
  const t = trainerTargets(s, c); if (t) return t.length > 0;
  if (c.effect === 'draw') return s.deck.length > 0;
  if (c.effect === 'seek') return s.deck.some(isChar);
  if (c.effect === 'buff') return occupied(s).length > 0;
  return true;
}
function canPlay(s, inst) {
  const c = inst.card;
  if (c.kind === 'criatura') return s.field.includes(null);
  return trainerOk(s, c);
}
function placeAt(who, hi, idx) {
  const st = B.st, s = st[who], inst = s.hand[hi];
  if (!inst || s.field[idx] || !isChar(inst)) return false;
  s.hand.splice(hi, 1); s.field[idx] = inst; inst.played = st.turn; inst.used = [];
  if (st.mode === 'main' && st.cur === who) s.pa += RULES.paPerCard; // mais uma carta em campo = mais PA
  st.fx = { [inst.uid]: 'evo' };
  return true;
}
function applyTrainer(who, hi, idx) {
  const st = B.st, s = st[who], inst = s.hand[hi], c = inst.card;
  s.hand.splice(hi, 1); s.discard.push(inst);
  const t = idx != null ? s.field[idx] : null;
  switch (c.effect) {
    case 'draw': drawN(s, c.n); break;
    case 'heal': { const v = Math.min(t.dmg, c.n); t.dmg -= v; st.pops = { [t.uid]: { txt: `+${v}`, heal: true } }; break; }
    case 'cleanse': negOf(t).forEach(k => delete t.st[k]); st.pops = { [t.uid]: { txt: 'Curado', heal: true } }; break;
    case 'buff': s.buff += c.n; break;
    case 'pa': s.pa += c.n; break;
    case 'seek': { const pick = rnd(s.deck.filter(isChar)); s.deck.splice(s.deck.indexOf(pick), 1); s.hand.push(pick); shuffle(s.deck); break; }
  }
  showBanner(`${who === 'me' ? 'Você usou' : 'Oponente usou'} ${c.name}`);
  setTimeout(() => { if (B.st === st && st.pops) { st.pops = null; renderBattle(); } }, 900);
}

/* ---------------- início ---------------- */
function startBattle(opp) {
  UID = 1;
  const me = newSide(S.deck, S.name, knownIds(deckIds())), op = newSide(opp.type, 'Oponente');
  drawOpening(me); drawOpening(op);
  B.st = { me, op, opp, turn: 0, cur: null, mode: 'setup', sel: null, fx: {}, pops: null,
    banner: 'Coloque seus personagens nos espaços', bannerPersist: true, busy: false, over: false, auto: false };
  aiPlaceBasics('op');
  if (online()) econ('battle_start', { p_opp: opp.id }).catch(() => {}); // o servidor marca o começo (recompensa só se durar 20 s)
  go('battleScr');
}
function finishSetup() {
  const st = B.st; if (!occupied(st.me).length) return;
  st.mode = 'coin'; st.sel = null;
  const first = Math.random() < .5 ? 'me' : 'op';
  showBanner(first === 'me' ? 'Você joga primeiro.' : 'O oponente joga primeiro.', 1700);
  renderBattle();
  setTimeout(() => beginTurn(first), 1800);
}

/* ---------------- turnos ---------------- */
async function beginTurn(who) {
  const st = B.st; if (!st || st.over || current !== 'battleScr') return;
  const s = st[who];
  st.cur = who; st.turn++; s.turns++; st.mode = 'main'; st.sel = null;
  s.buff = 0;
  s.field.forEach(x => { if (x) x.used = []; });
  // efeitos que agem no início do turno (veneno, queimadura, regeneração); positivos terminam aqui
  const pops = {};
  s.field.forEach(x => {
    if (!x) return;
    for (const k in x.st) {
      const S2 = STATUS[k];
      if (S2.tick < 0) { x.dmg += -S2.tick; pops[x.uid] = { txt: `${S2.ic} ${S2.tick}` }; }
      if (S2.tick > 0 && x.dmg > 0) { const v = Math.min(x.dmg, S2.tick); x.dmg -= v; pops[x.uid] = { txt: `+${v}`, heal: true }; }
      if (!S2.neg && --x.st[k] <= 0) delete x.st[k];
    }
  });
  showBanner(who === 'me' ? 'Seu turno' : 'Turno do oponente', 1100);
  if (Object.keys(pops).length) { st.pops = pops; renderBattle(); await sleep(1000); st.pops = null; }
  await removeKOs(who, other(who)); if (st.over) return;
  s.pa = paFor(s);
  drawN(s, 1);
  renderBattle();
  if (who === 'op' || st.auto) { await sleep(900); await aiTurn(who); }
}
function endTurn(who) {
  const st = B.st; if (st.over) return;
  st[who].field.forEach(x => { if (x) for (const k in x.st) if (STATUS[k].neg && --x.st[k] <= 0) delete x.st[k]; });
  st.sel = null;
  beginTurn(other(who));
}

/* ---------------- ataque ---------------- */
async function doAttack(who, idx, ai, t) {
  const st = B.st, s = st[who], ow = other(who), o = st[ow], a = s.field[idx];
  if (!a || st.over || !canAttack(s, idx, ai)) return;
  const atk = atksOf(a.card)[ai];
  st.busy = true; st.sel = null;
  s.pa -= atk.pa; a.used.push(ai);
  let land = true;
  if (atk.fx.coin) {
    land = Math.random() < .5;
    showBanner(land ? 'Moeda: CARA!' : 'Moeda: COROA…', 1000); renderBattle(); await sleep(1000);
  }
  const aim = aimSide(s, o, atk);
  const hits = atk.area === 'none' ? [] : hitsFor(atk, aim, t != null ? t : (clickTargets(a, atk, aim) || [])[0]);
  showBanner(`${a.card.name} usou ${atk.name}!`, 1300);
  st.fx = { [a.uid]: who === 'me' ? 'lunge-up' : 'lunge-down' }; renderBattle();
  await sleep(380);
  const fx = {}, pops = {};
  const heal = (x, n) => { const v = Math.min(x.dmg, n); if (v) { x.dmg -= v; pops[x.uid] = { txt: `+${v}`, heal: true }; } };
  if (atk.support) hits.forEach(i => {   // suporte: cura e efeitos positivos nos seus personagens
    const x = s.field[i]; if (!x) return;
    if (!land) { pops[x.uid] = { txt: 'Errou' }; return; }
    if (atk.fx.aid) { addStatus(x, ...atk.fx.aid); pops[x.uid] = { txt: STATUS[atk.fx.aid[0]].ic, heal: true }; }
    if (atk.fx.mend) heal(x, atk.fx.mend);
  });
  else hits.forEach(i => {
    const d = o.field[i], dmg = land ? calcDmg(s, a, atk, d) : 0;
    d.dmg += dmg;
    if (land && atk.fx.hit) addStatus(d, ...atk.fx.hit);
    fx[d.uid] = dmg ? 'shake' : '';
    const mu = matchup(a.card, d.card).total;
    pops[d.uid] = { txt: dmg ? `-${dmg}${mu > 0 ? '!' : ''}` : (atk.fx.hit && land ? STATUS[atk.fx.hit[0]].ic : 'Errou') };
  });
  if (atk.fx.self) addStatus(a, ...atk.fx.self);
  if (atk.fx.allies) s.field.forEach(x => { if (x) { addStatus(x, ...atk.fx.allies); pops[x.uid] = { txt: STATUS[atk.fx.allies[0]].ic, heal: true }; } });
  if (atk.fx.heal) heal(a, atk.fx.heal);
  if (atk.fx.healAll) s.field.forEach(x => x && heal(x, atk.fx.healAll));
  if (atk.fx.self) pops[a.uid] = pops[a.uid] || { txt: STATUS[atk.fx.self[0]].ic, heal: true };
  st.fx = fx; st.pops = pops;
  renderBattle(); await sleep(1000);
  st.pops = null; st.fx = {};
  await removeKOs(ow, who); if (st.over) return;
  st.busy = false; renderBattle();
}
// tira do campo quem chegou a 0 PV e dá os pontos a `killer`
async function removeKOs(side, killer) {
  const st = B.st, s = st[side], k = st[killer];
  const dead = occupied(s).filter(i => hpLeft(s.field[i]) <= 0);
  if (!dead.length) return;
  st.fx = Object.fromEntries(dead.map(i => [s.field[i].uid, 'ko'])); renderBattle(); await sleep(650);
  st.fx = {};
  dead.forEach(i => { s.discard.push(s.field[i]); s.field[i] = null; });
  showBanner(dead.length > 1 ? `${dead.length} personagens nocauteados!` : `${s.discard[s.discard.length - 1].card.name} foi nocauteado!`, 1300);
  renderBattle(); await sleep(1100);
  // perde quem ficar sem cartas na mesa
  if (!occupied(s).length) { showBanner(`${side === 'me' ? 'Você ficou' : 'O oponente ficou'} sem cartas na mesa!`, 1500); renderBattle(); await sleep(1200); finish(killer); }
}
function finish(w) {
  const st = B.st; if (st.over) return;
  st.over = true; st.busy = false; st.sel = null;
  const win = w === 'me';
  if (online()) { // com conta, quem dá EXP e moedas é o servidor
    showBanner(win ? 'Vitória!' : 'Derrota…', 3000); renderBattle();
    const t0 = Date.now(), toResult = (exp, first) => setTimeout(() => go('result', { win, opp: st.opp, exp, first }), Math.max(0, 1900 - (Date.now() - t0)));
    econ('battle_finish', { p_opp: st.opp.id, p_win: win }).then(r => toResult(r.exp, r.first)).catch(e => { toast(econErr(e)); toResult(0, false); });
    return;
  }
  S.stats.battles++; if (win) S.stats.wins++;
  const first = win && st.opp.id !== 'rand' && !S.progress[st.opp.id];
  if (win && st.opp.id !== 'rand') S.progress[st.opp.id] = true;
  const exp = win ? 25 : 10; gainExp(exp); if (first) S.gold += 12; save();
  showBanner(win ? 'Vitória!' : 'Derrota…', 3000); renderBattle();
  setTimeout(() => go('result', { win, opp: st.opp, exp, first }), 1900);
}

/* ---------------- IA ---------------- */
function aiSlotFor(s, inst) {
  const pref = inst.card.range === 'melee' ? [1, 0, 2, 4, 3, 5] : [4, 3, 5, 1, 0, 2];
  // a linha de frente nunca fica vazia se der para evitar
  if (![0, 1, 2].some(i => s.field[i])) return pref.find(i => i < 3 && !s.field[i]);
  return pref.find(i => !s.field[i]);
}
function aiPlaceBasics(who) {
  const s = B.st[who];
  for (let i = s.hand.length - 1; i >= 0; i--) {
    if (!isChar(s.hand[i]) || !s.field.includes(null)) continue;
    placeAt(who, i, aiSlotFor(s, s.hand[i]));
  }
}
function scoreAttack(s, o, a, atk, t) {
  let v = 0;
  const p = atk.fx.coin ? .5 : 1;
  if (atk.support) {
    hitsFor(atk, s, t).forEach(i => { const x = s.field[i]; if (!x) return;
      if (atk.fx.mend) v += Math.min(x.dmg, atk.fx.mend) * p;
      if (atk.fx.aid && !hasSt(x, atk.fx.aid[0])) v += 1.5 * p; });
    return v;
  }
  const hits = atk.area === 'none' ? [] : hitsFor(atk, o, t);
  hits.forEach(i => {
    const d = o.field[i], dmg = calcDmg(s, a, atk, d), left = hpLeft(d);
    v += Math.min(dmg, left) * p;
    if (dmg >= left) v += 5 * p;
    if (atk.fx.hit && !hasSt(d, atk.fx.hit[0])) v += 1.5;
  });
  if (atk.fx.self && !hasSt(a, atk.fx.self[0])) v += 1.5;
  if (atk.fx.allies) s.field.forEach(x => { if (x && !hasSt(x, atk.fx.allies[0])) v += 1; });
  if (atk.fx.heal) v += Math.min(a.dmg, atk.fx.heal);
  if (atk.fx.healAll) s.field.forEach(x => { if (x) v += Math.min(x.dmg, atk.fx.healAll); });
  return v;
}
function bestMove(who) {
  const s = B.st[who], o = B.st[other(who)];
  let best = null;
  occupied(s).forEach(idx => {
    const a = s.field[idx];
    atksOf(a.card).forEach((atk, ai) => {
      if (!canAttack(s, idx, ai)) return;
      const ts = clickTargets(a, atk, aimSide(s, o, atk)) || [null];
      ts.forEach(t => {
        const v = scoreAttack(s, o, a, atk, t);
        const key = v / Math.max(1, atk.pa) + v * .01;
        if (v > 0 && (!best || key > best.key)) best = { idx, ai, t, key };
      });
    });
  });
  return best;
}
async function aiTurn(who) {
  const st = B.st; if (st.over || st.cur !== who) return;
  const s = st[who];
  st.busy = true;
  const step = async () => { renderBattle(); await sleep(550); };
  const stillAuto = () => !st.over && (who === 'op' || st.auto);
  // 1. Personagens
  if (stillAuto() && s.hand.some(isChar) && s.field.includes(null)) { aiPlaceBasics(who); await step(); }
  // 2. Itens
  for (let i = s.hand.length - 1; i >= 0 && stillAuto(); i--) {
    const h = s.hand[i]; if (!h) continue; const c = h.card;
    if (c.kind === 'criatura' || !canPlay(s, h)) continue;
    let idx = null;
    const tt = trainerTargets(s, c);
    if (tt) {
      if (c.effect === 'cleanse') idx = tt[0];
      else { idx = tt.sort((a, b) => s.field[b].dmg - s.field[a].dmg)[0]; if (s.field[idx].dmg < Math.max(2, Math.min(4, c.n - 1))) continue; }
    }
    if (c.effect === 'buff' && !bestMove(who)) continue;
    if (c.effect === 'seek' && !s.field.includes(null)) continue;
    applyTrainer(who, i, idx); await step();
    i = s.hand.length;
  }
  if (stillAuto() && s.hand.some(isChar) && s.field.includes(null)) { aiPlaceBasics(who); await step(); }
  // 3. Ataques enquanto houver PA
  st.busy = false;
  for (let guard = 0; guard < 12 && stillAuto() && st.cur === who; guard++) {
    const m = bestMove(who); if (!m) break;
    await doAttack(who, m.idx, m.ai, m.t);
    if (st.over) return;
    await sleep(250);
  }
  if (st.over || st.cur !== who) return;
  if (who === 'me' && !st.auto) { renderBattle(); return; }
  await sleep(400); endTurn(who);
}

/* ---------------- interação do jogador ---------------- */
const myMain = () => { const st = B.st; return st && st.cur === 'me' && st.mode === 'main' && !st.busy && !st.auto && !st.over; };
let bannerTimer;
function showBanner(msg, ms = 1500) {
  const st = B.st; st.banner = msg; st.bannerPersist = false;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { if (B.st === st && !st.bannerPersist) { st.banner = null; renderBattle(); } }, ms);
}
function setSel(sel, msg) { const st = B.st; st.sel = sel; st.banner = msg; st.bannerPersist = true; renderBattle(); }
function clearSel() { const st = B.st; st.sel = null; st.banner = st.mode === 'setup' ? 'Coloque seus personagens nos espaços' : null; st.bannerPersist = st.mode === 'setup'; }

function onBattle(el) {
  const st = B.st; if (!st) return;
  const k = el.dataset.b;
  if (k === 'menu') return battleMenu();
  if (k === 'close') return closeModal();
  if (k === 'quit') { closeModal(); if (!st.over) finish('op'); return; }
  if (st.over) return;
  if (k === 'auto') {
    st.auto = !st.auto; clearSel(); renderBattle();
    if (st.auto && st.cur === 'me' && st.mode === 'main' && !st.busy) aiTurn('me');
    return;
  }
  if (k === 'cancel') { clearSel(); renderBattle(); return; }
  if (k === 'ready') return finishSetup();
  if (k === 'hand') return onHand(+el.dataset.i);
  if (k === 'slot') return onSlot(el.dataset.side, +el.dataset.pos);
  if (k === 'end') { if (myMain()) { clearSel(); endTurn('me'); } return; }
  if (k === 'atk') {
    closeModal(); if (!myMain()) return;
    const idx = +el.dataset.idx, ai = +el.dataset.ai, a = st.me.field[idx], atk = atksOf(a.card)[ai];
    const ct = clickTargets(a, atk, aimSide(st.me, st.op, atk));
    if (ct && ct.length > 1) return setSel({ kind: 'attack', idx, ai }, atk.support ? (atk.area === 'line' ? 'Escolha a fila (toque num aliado)' : 'Escolha o aliado')
      : atk.area === 'line' ? 'Escolha a fila (toque num alvo)' : 'Escolha o alvo');
    doAttack('me', idx, ai, ct ? ct[0] : null); return;
  }
  if (k === 'play') {
    closeModal(); if (!myMain() && st.mode !== 'setup') return;
    const hi = +el.dataset.i, h = st.me.hand[hi], c = h.card;
    if (c.kind === 'criatura') return setSel({ kind: 'place', hi }, 'Escolha um espaço vazio');
    const tt = trainerTargets(st.me, c);
    if (tt) { if (tt.length === 1) { applyTrainer('me', hi, tt[0]); renderBattle(); return; } return setSel({ kind: 'trainer', hi }, `Escolha quem recebe ${c.name}`); }
    applyTrainer('me', hi); renderBattle(); return;
  }
}
function onHand(i) {
  const st = B.st, me = st.me, h = me.hand[i]; if (!h) return;
  const c = h.card;
  if (st.mode === 'setup') {
    if (!isChar(h)) { toast('Na preparação, coloque apenas personagens'); return; }
    if (!me.field.includes(null)) { toast('Todos os espaços estão ocupados'); return; }
    return setSel({ kind: 'place', hi: i }, 'Escolha um espaço vazio');
  }
  const ok = myMain() && canPlay(me, h);
  const label = c.kind === 'criatura' ? 'Colocar em campo' : 'Usar';
  let why = '';
  if (myMain() && !ok) {
    if (c.kind === 'criatura') why = 'Todos os espaços estão ocupados.';
    else why = 'Não há efeito para usar agora.';
  }
  modal(`<div style="width:78%;margin:0 auto">${cardHTML(c)}</div>
    ${why ? `<div class="prev-stat">${why}</div>` : ''}
    <div class="prev-act"><button class="pill" data-b="close">Fechar</button>${ok ? `<button class="btn-main" data-b="play" data-i="${i}">${label}</button>` : ''}</div>`, 'clear');
}
function selTargets() {
  const st = B.st, sel = st.sel, me = st.me; if (!sel) return { me: [], op: [] };
  if (sel.kind === 'place') return { me: [0, 1, 2, 3, 4, 5].filter(i => !me.field[i]), op: [] };
  if (sel.kind === 'trainer') return { me: trainerTargets(me, me.hand[sel.hi].card) || [], op: [] };
  if (sel.kind === 'attack') { const a = me.field[sel.idx], atk = atksOf(a.card)[sel.ai];
    return atk.support ? { me: clickTargets(a, atk, me) || [], op: [] } : { me: [], op: clickTargets(a, atk, st.op) || [] }; }
  return { me: [], op: [] };
}
function onSlot(side, pos) {
  const st = B.st, s = st[side], inst = s.field[pos];
  if (st.sel) {
    const sel = st.sel, ok = selTargets()[side].includes(pos);
    if (!ok) return;
    clearSel();
    if (sel.kind === 'place') placeAt('me', sel.hi, pos);
    else if (sel.kind === 'trainer') applyTrainer('me', sel.hi, pos);
    else if (sel.kind === 'attack') { doAttack('me', sel.idx, sel.ai, pos); return; }
    renderBattle(); return;
  }
  if (st.mode === 'setup' && side === 'me' && inst) { // devolve à mão durante a preparação
    s.field[pos] = null; s.hand.push(inst); renderBattle(); return;
  }
  if (!inst) return;
  if (side === 'me' && myMain()) return attackMenu(pos);
  modal(`<div style="width:78%;margin:0 auto">${cardHTML(inst.card)}</div>${statusLine(inst)}
    <div class="prev-act"><button class="pill" data-b="close">Fechar</button></div>`, 'clear');
}
function statusLine(x) {
  const sts = Object.keys(x.st).map(k => `${STATUS[k].ic} ${STATUS[k].n} (${x.st[k]})`).join(' · ');
  const acts = B.st && B.st.mode === 'main' ? ` · Ações ${Math.max(0, actsLeft(x))}/${actsOf(x)}` : ` · Ações ${actsOf(x)}`;
  return `<div class="prev-stat">PV ${Math.max(0, hpLeft(x))}/${x.card.hp}${acts}${sts ? ' · ' + sts : ''}</div>`;
}
function attackMenu(idx) {
  const st = B.st, me = st.me, a = me.field[idx];
  // a ✊ Ação não vira uma linha de habilidade: é um botão de punho, como a Vida e as Ações
  const all = atksOf(a.card), bi = all.findIndex(x => x.basic), bwhy = bi >= 0 ? whyNot(me, idx, bi) : '';
  const basic = bi < 0 ? '' : `<div class="atk-fists"><button class="atk-fist" data-b="atk" data-idx="${idx}" data-ai="${bi}" ${bwhy ? 'disabled' : ''} title="✊ Ação: 0 PA, gasta 1 das Ações da carta${bwhy ? ' · ' + bwhy : ''}">✊ <b>${Math.max(0, a.card.act + me.buff + (hasSt(a, 'furia') ? STATUS.furia.out : 0) + (hasSt(a, 'fraco') ? STATUS.fraco.out : 0))}</b></button><span class="atk-def" title="✋ Reação: recebe menos dano">✋ <b>${a.card.react}</b></span></div>`;
  const atks = all.map((x, ai) => {
    if (x.basic) return '';
    const why = whyNot(me, idx, ai);
    const dmg = x.support ? (x.fx.mend ? '+' + x.fx.mend : '') : x.dmg ? Math.max(0, x.dmg + me.buff + (hasSt(a, 'furia') ? STATUS.furia.out : 0) + (hasSt(a, 'fraco') ? STATUS.fraco.out : 0)) : '';
    return `<button class="atk-btn" data-b="atk" data-idx="${idx}" data-ai="${ai}" ${why ? 'disabled' : ''}>${paHTML(x.pa, x.lvl)}<b>${esc(x.name)}</b>${areaHTML(x.area, x.lvl)}<span class="d">${dmg}</span><small>${x.support ? 'Suporte · ' : ''}${AREAS[x.area].n}${x.text ? ' · ' + esc(x.text) : ''}${why ? ` <em>(${why})</em>` : ''}</small></button>`;
  }).join('');
  modal(`<div class="atk-menu">${cardHTML(a.card)}${statusLine(a)}<div class="atk-list">${basic}${atks}</div></div>`, 'clear');
}
function battleMenu() {
  modal(`<div class="mod"><h3>Menu da batalha</h3>
    <div class="list" style="padding:0">
      <div class="li" data-b="close">${icon('back')}<div class="grow"><b>Continuar</b></div></div>
      <div class="li" data-act="rules">${icon('help')}<div class="grow"><b>Regras</b></div></div>
      <div class="li" data-b="quit">${icon('close')}<div class="grow"><b>Desistir</b><small>Conta como derrota</small></div></div>
    </div></div>`);
}

/* ---------------- render ---------------- */
function slotHTML(side, pos, tg) {
  const st = B.st, inst = st[side].field[pos];
  const can = side === 'me' && inst && myMain() && !st.sel && canAnyAttack(st.me, pos);
  const done = side === st.cur && inst && st.mode === 'main' && (actsLeft(inst) <= 0 || atksOf(inst.card).every((x, ai) => !x.basic && inst.used.includes(ai)));
  const cls = `sl ${tg.includes(pos) ? 'tgt' : ''} ${can ? 'can' : ''} ${done ? 'done' : ''} ${inst && st.fx[inst.uid] ? st.fx[inst.uid] : ''}`;
  if (!inst) return `<div class="${cls}" data-b="slot" data-side="${side}" data-pos="${pos}"><div class="ph"></div></div>`;
  const c = inst.card, hp = Math.max(0, hpLeft(inst)), pct = hp / c.hp * 100, pop = st.pops && st.pops[inst.uid];
  return `<div class="${cls}" data-b="slot" data-side="${side}" data-pos="${pos}">
    <div class="hp">${hp}<span class="bar ${pct <= 25 ? 'low' : pct <= 50 ? 'mid' : ''}"><i style="width:${pct}%"></i></span></div>
    ${cardHTML(c)}
    <div class="sts">${Object.keys(inst.st).map(k => `<i class="${STATUS[k].neg ? 'neg' : 'pos'}" title="${STATUS[k].n}">${STATUS[k].ic}<b>${inst.st[k]}</b></i>`).join('')}</div>
    ${pop ? `<div class="pop" ${pop.heal ? 'style="color:#2fd08a"' : ''}>${pop.txt}</div>` : ''}
    ${muBadge(st, side, inst)}
  </div>`;
}
// durante a escolha do alvo: quanto o atacante ganha/perde contra este personagem
function muBadge(st, side, inst) {
  const sel = st.sel; if (!sel || sel.kind !== 'attack' || side !== 'op') return '';
  const a = st.me.field[sel.idx]; if (!a) return '';
  const m = matchup(a.card, inst.card); if (!m.total) return '';
  return `<div class="mu ${m.total > 0 ? 'up' : 'down'}" title="${m.parts.map(p => `${p.n} ${p.v > 0 ? '+' : ''}${p.v}`).join(' · ')}">${m.total > 0 ? '+' : ''}${m.total}</div>`;
}
// barra de PA (fica na placa do jogador, onde antes ficavam os pontos)
function paBar(s, on) {
  const v = B.st.mode === 'main' ? s.pa : paFor(s), tot = Math.max(paFor(s), v);
  return `<span class="pabar ${on ? 'on' : ''}" title="Pontos de Ação: ${v}">${Array.from({ length: tot }, (_, i) => `<i class="${i < v ? 'on' : ''}"></i>`).join('')}</span>`;
}
function renderBattle() {
  const st = B.st, root = $('#bt'); if (!st || !root) return;
  const { me, op } = st, tg = selTargets();
  const n = me.hand.length, ov = n <= 5 ? -4 : -Math.min(30, 4 + (n - 5) * 5);
  let mid = '';
  if (st.mode === 'setup') mid = `<button class="endbtn" data-b="ready" ${occupied(me).length ? '' : 'disabled'}>Pronto</button>`;
  else if (st.cur === 'me' && !st.over && st.mode === 'main') mid = `<button class="endbtn" data-b="end" ${myMain() ? '' : 'disabled'}>Encerrar turno</button>`;
  const row = (side, ids) => `<div class="frow">${ids.map(i => slotHTML(side, i, tg[side])).join('')}</div>`;
  root.innerHTML = `
    <div class="bt-ring"></div><div class="bt-line"></div>
    <div class="bt-oppbar">${paBar(op, st.cur === 'op')}<span>Oponente</span></div>
    <div class="bt-ohand">${op.hand.map((_, i) => `<div class="cback" style="--r:${(i - (op.hand.length - 1) / 2) * 7}deg"></div>`).join('')}</div>
    <div class="pile o"><div class="cback"></div><span>${op.deck.length}</span></div>
    <div class="bt-field">
      <div class="fside op">${row('op', [3, 4, 5])}${row('op', [0, 1, 2])}</div>
      <div class="fside me">${row('me', [0, 1, 2])}${row('me', [3, 4, 5])}</div>
    </div>
    ${mid}
    ${st.mode !== 'setup' ? `<div class="auto" data-b="auto"><span class="sw ${st.auto ? 'on' : ''}"></span>Auto</div>` : ''}
    <button class="bt-menu" data-b="menu">${icon('menu')}</button>
    <div class="pile m"><div class="cback"></div><span>${me.deck.length}</span></div>
    <div class="bt-hand" style="--ov:${ov}px">${me.hand.map((h, i) => {
      const off = i - (n - 1) / 2, play = st.mode === 'setup' ? isChar(h) && me.field.includes(null) : (myMain() && canPlay(me, h));
      const picked = st.sel && st.sel.hi === i && st.sel.kind !== 'attack';
      return `<div class="hc ${play ? 'playable' : ''} ${picked ? 'picked' : ''}" data-b="hand" data-i="${i}" style="--r:${off * 3}deg;--y:${Math.abs(off) * 3}px">${cardHTML(h.card)}</div>`; }).join('')}</div>
    <div class="bt-mybar"><span>${esc(S.name)}</span>${paBar(me, st.cur === 'me')}</div>
    ${st.cur && !st.over && st.mode === 'main' ? `<div class="turnflag ${st.cur}">${st.cur === 'me' ? 'Seu turno' : 'Oponente'}</div>` : ''}
    ${st.banner ? `<div class="bt-banner ${st.bannerPersist ? 'persist' : ''}">${esc(st.banner)}${st.sel ? '<button data-b="cancel">✕</button>' : ''}</div>` : ''}`;
}
