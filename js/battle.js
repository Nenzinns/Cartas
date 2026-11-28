/* =========================================================
   BATALHA — motor simplificado + IA
   ========================================================= */
const B = { st: null, bannerT: null };
let UID = 1;

const mkInst = id => ({ uid: UID++, id, card: CARD[id], dmg: 0, energy: [], played: 0 });
const isBasic = x => x.card.kind === 'criatura' && x.card.stage === 0;
const other = w => w === 'me' ? 'op' : 'me';
const creatures = s => [s.active, ...s.bench].filter(Boolean);
const at = (s, pos) => pos === 'a' ? s.active : s.bench[+pos];

function newSide(type, name, ids) {
  return { type, name, deck: shuffle((ids || buildDeck(type)).map(mkInst)), hand: [], active: null, bench: [null, null, null], discard: [],
    points: 0, turns: 0, energyCur: null, energyUsed: false, supporterUsed: false, buff: 0, retreatDisc: 0, retreated: false };
}
function drawN(s, n) { for (let i = 0; i < n && s.deck.length; i++) s.hand.push(s.deck.shift()); }
function drawOpening(s) {
  const bi = s.deck.findIndex(isBasic);
  s.hand.push(s.deck.splice(bi, 1)[0]);
  shuffle(s.deck); drawN(s, 4);
}
function canPay(en, cost) {
  const pool = [...en]; let any = 0;
  for (const c of cost) { if (c === 'neutro') { any++; continue; } const i = pool.indexOf(c); if (i < 0) return false; pool.splice(i, 1); }
  return pool.length >= any;
}
function evoTargets(s, inst) {
  if (inst.card.kind !== 'criatura' || !inst.card.stage || s.turns < 2) return [];
  const res = [];
  if (s.active && s.active.id === inst.card.evolvesFrom && s.active.played < B.st.turn) res.push('a');
  s.bench.forEach((b, i) => { if (b && b.id === inst.card.evolvesFrom && b.played < B.st.turn) res.push(String(i)); });
  return res;
}
function trainerOk(s, c) {
  switch (c.effect) {
    case 'draw2': return s.deck.length > 0;
    case 'heal50': case 'heal20': return !!(s.active && s.active.dmg > 0);
    case 'seekBasic': return s.deck.some(isBasic);
    case 'retreat2': return s.bench.some(Boolean) && !s.retreated;
    default: return true;
  }
}
function canPlay(s, inst) {
  const c = inst.card;
  if (c.kind === 'criatura') return c.stage === 0 ? (!s.active || s.bench.includes(null)) : evoTargets(s, inst).length > 0;
  if (c.kind === 'apoiador' && s.supporterUsed) return false;
  return trainerOk(s, c);
}
const retreatCost = s => Math.max(0, s.active.card.retreat - s.retreatDisc);

/* ---------------- início ---------------- */
function startBattle(opp) {
  UID = 1;
  const me = newSide(S.deck, S.name, [...deckIds()]), op = newSide(opp.type, 'Oponente');
  drawOpening(me); drawOpening(op);
  // IA posiciona: o Básico com mais PV vira Ativo, até 2 vão ao Banco
  const basics = op.hand.filter(isBasic).sort((a, b) => b.card.hp - a.card.hp);
  op.active = basics[0]; basics.slice(1, 3).forEach((b, i) => op.bench[i] = b);
  op.hand = op.hand.filter(h => !basics.slice(0, 3).includes(h));
  B.st = { me, op, opp, turn: 0, cur: null, mode: 'setup', sel: null, fx: {}, pop: null,
    banner: 'Escolha sua criatura Ativa', bannerPersist: true, busy: false, over: false, auto: false, promoteResolve: null };
  go('battleScr');
}
function finishSetup() {
  const st = B.st; if (!st.me.active) return;
  st.mode = 'coin';
  const first = Math.random() < .5 ? 'me' : 'op';
  showBanner(first === 'me' ? 'Você será o primeiro a jogar.' : 'Você será o segundo a jogar.', 1700);
  renderBattle();
  setTimeout(() => beginTurn(first), 1800);
}

/* ---------------- turnos ---------------- */
async function beginTurn(who) {
  const st = B.st; if (!st || st.over || current !== 'battleScr') return;
  const s = st[who];
  st.cur = who; st.turn++; s.turns++; st.mode = 'main'; st.sel = null;
  Object.assign(s, { supporterUsed: false, buff: 0, retreatDisc: 0, retreated: false, energyUsed: false });
  s.energyCur = st.turn === 1 ? null : s.type;
  drawN(s, 1);
  showBanner(who === 'me' ? 'Seu turno' : 'Turno do oponente', 1100);
  renderBattle();
  if (who === 'op' || st.auto) { await sleep(1100); await aiTurn(who); }
}
function endTurn(who) {
  const st = B.st; if (st.over) return;
  st.sel = null;
  beginTurn(other(who));
}

/* ---------------- ações ---------------- */
function playFromHand(who, i) {
  const st = B.st, s = st[who], inst = s.hand[i], c = inst.card;
  if (!canPlay(s, inst)) return false;
  if (c.kind === 'criatura' && c.stage === 0) {
    if (!s.active) s.active = inst; else s.bench[s.bench.indexOf(null)] = inst;
    inst.played = st.turn; s.hand.splice(i, 1);
    st.fx = { [inst.uid]: 'evo' };
    return true;
  }
  if (c.kind === 'criatura') {
    const t = evoTargets(s, inst);
    if (who === 'me' && !st.auto && t.length > 1) {
      st.sel = { kind: 'evolve', hi: i };
      st.banner = `Escolha quem evolui para ${c.name}`; st.bannerPersist = true;
      return true;
    }
    evolveAt(who, i, t[0]); return true;
  }
  applyTrainer(who, i); return true;
}
function evolveAt(who, hi, pos) {
  const st = B.st, s = st[who], inst = s.hand[hi], old = at(s, pos);
  inst.dmg = old.dmg; inst.energy = old.energy; inst.played = st.turn;
  s.discard.push(old); s.hand.splice(hi, 1);
  if (pos === 'a') s.active = inst; else s.bench[+pos] = inst;
  st.fx = { [inst.uid]: 'evo' };
  showBanner(`${old.card.name} evoluiu para ${inst.card.name}!`);
}
function applyTrainer(who, i) {
  const st = B.st, s = st[who], inst = s.hand[i], c = inst.card;
  s.hand.splice(i, 1); s.discard.push(inst);
  if (c.kind === 'apoiador') s.supporterUsed = true;
  switch (c.effect) {
    case 'draw2': drawN(s, 2); break;
    case 'heal50': s.active.dmg = Math.max(0, s.active.dmg - 50); st.pop = { uid: s.active.uid, txt: '+50', heal: true }; break;
    case 'heal20': s.active.dmg = Math.max(0, s.active.dmg - 20); st.pop = { uid: s.active.uid, txt: '+20', heal: true }; break;
    case 'buff20': s.buff += 20; break;
    case 'retreat2': s.retreatDisc = 2; break;
    case 'seekBasic': {
      const opts = s.deck.filter(isBasic); const pick = rnd(opts);
      s.deck.splice(s.deck.indexOf(pick), 1); s.hand.push(pick); shuffle(s.deck); break;
    }
  }
  showBanner(`${who === 'me' ? 'Você usou' : 'Oponente usou'} ${c.name}`);
  setTimeout(() => { if (B.st && B.st.pop && B.st.pop.heal) { B.st.pop = null; } }, 900);
}
function attachEnergy(who, pos) {
  const st = B.st, s = st[who], t = at(s, pos);
  if (!t || !s.energyCur || s.energyUsed) return;
  t.energy.push(s.energyCur); s.energyCur = null; s.energyUsed = true;
  st.fx = { [t.uid]: 'evo' };
}
function doRetreat(who, bi) {
  const st = B.st, s = st[who], a = s.active;
  const rc = retreatCost(s);
  for (let k = 0; k < rc; k++) a.energy.pop();
  s.active = s.bench[bi]; s.bench[bi] = a; s.retreated = true;
  showBanner(`${a.card.name} recuou`);
}
function promote(s, bi) { s.active = s.bench[bi]; s.bench[bi] = null; }
function bestBench(s) {
  let best = -1, v = -1;
  s.bench.forEach((b, i) => { if (b) { const score = (b.card.hp - b.dmg) + b.energy.length * 30; if (score > v) { v = score; best = i; } } });
  return best;
}
function bestAttack(s) {
  const a = s.active; if (!a) return -1;
  let best = -1, v = -1;
  a.card.attacks.forEach((x, i) => { if (canPay(a.energy, x.cost)) { const d = x.fx && x.fx.coin ? x.dmg / 2 : x.dmg; if (d > v) { v = d; best = i; } } });
  return best;
}

async function doAttack(who, i) {
  const st = B.st, s = st[who], o = st[other(who)], a = s.active, d = o.active, atk = a.card.attacks[i];
  if (!d || !canPay(a.energy, atk.cost) || st.over) return;
  st.busy = true; st.sel = null;
  let dmg = atk.dmg;
  if (atk.fx && atk.fx.coin) {
    const heads = Math.random() < .5;
    showBanner(heads ? 'Moeda: CARA!' : 'Moeda: COROA…', 1000); renderBattle(); await sleep(1000);
    if (!heads) dmg = 0;
  }
  const weak = dmg > 0 && d.card.weak === a.card.type;
  if (dmg > 0) dmg += s.buff + (weak ? 20 : 0);
  showBanner(`${a.card.name} usou ${atk.name}!`, 1300);
  st.fx = { [a.uid]: who === 'me' ? 'lunge-up' : 'lunge-down' }; renderBattle();
  await sleep(380);
  d.dmg += dmg;
  st.fx = { [d.uid]: dmg ? 'shake' : '' };
  st.pop = { uid: d.uid, txt: dmg ? `-${dmg}${weak ? '!' : ''}` : 'Errou' };
  if (atk.fx && atk.fx.heal) a.dmg = Math.max(0, a.dmg - atk.fx.heal);
  if (atk.fx && atk.fx.discard) for (let k = 0; k < atk.fx.discard; k++) { const ix = a.energy.indexOf(a.card.type); if (ix >= 0) a.energy.splice(ix, 1); else a.energy.pop(); }
  renderBattle(); await sleep(1000);
  st.pop = null; st.fx = {};
  if (d.dmg >= d.card.hp) { await knockOut(who, other(who)); if (st.over) return; }
  st.busy = false; renderBattle();
  endTurn(who);
}
async function knockOut(aw, dw) {
  const st = B.st, s = st[aw], o = st[dw], d = o.active;
  st.fx = { [d.uid]: 'ko' }; renderBattle(); await sleep(650);
  st.fx = {};
  o.discard.push(d); o.active = null; s.points += d.card.ex ? 2 : 1;
  showBanner(`${d.card.name} foi nocauteado!`, 1300); renderBattle(); await sleep(1300);
  if (s.points >= 3 || !o.bench.some(Boolean)) { finish(aw); return; }
  if (dw === 'me' && !st.auto) {
    st.sel = { kind: 'promote' }; st.banner = 'Escolha uma nova criatura Ativa'; st.bannerPersist = true; st.busy = false;
    renderBattle();
    await new Promise(r => st.promoteResolve = r);
    st.busy = true;
  } else { promote(o, bestBench(o)); renderBattle(); await sleep(500); }
}
function finish(w) {
  const st = B.st; if (st.over) return;
  st.over = true; st.busy = false; st.sel = null;
  const win = w === 'me';
  S.stats.battles++; if (win) S.stats.wins++;
  const first = win && st.opp.id !== 'rand' && !S.progress[st.opp.id];
  if (win && st.opp.id !== 'rand') S.progress[st.opp.id] = true;
  const exp = win ? 25 : 10; gainExp(exp); if (first) S.hourglass += 12; save();
  showBanner(win ? 'Vitória!' : 'Derrota…', 3000); renderBattle();
  setTimeout(() => go('result', { win, opp: st.opp, exp, first }), 1900);
}

/* ---------------- IA ---------------- */
function energyTarget(s) {
  const a = s.active;
  if (a) { const top = a.card.attacks[a.card.attacks.length - 1]; if (!canPay(a.energy, top.cost)) return 'a'; }
  let best = -1, v = 99;
  s.bench.forEach((b, i) => { if (b && b.energy.length < v) { v = b.energy.length; best = i; } });
  return best >= 0 ? String(best) : 'a';
}
async function aiTurn(who) {
  const st = B.st; if (st.over || st.cur !== who) return;
  const s = st[who];
  st.busy = true;
  const step = async () => { renderBattle(); await sleep(600); };
  const stillAuto = () => who === 'op' || st.auto;
  // 1. Básicos no banco
  for (let i = s.hand.length - 1; i >= 0; i--) {
    if (!stillAuto()) break;
    if (isBasic(s.hand[i]) && (s.bench.includes(null) || !s.active)) { playFromHand(who, i); await step(); }
  }
  // 2. Evoluções
  for (let i = s.hand.length - 1; i >= 0; i--) {
    if (!stillAuto()) break;
    const h = s.hand[i]; if (!h || h.card.kind !== 'criatura' || !h.card.stage) continue;
    const t = evoTargets(s, h); if (t.length) { evolveAt(who, i, t[0]); await step(); }
  }
  // 3. Treinadores
  for (let i = s.hand.length - 1; i >= 0; i--) {
    if (!stillAuto()) break;
    const h = s.hand[i]; if (!h) continue; const c = h.card;
    if (c.kind === 'criatura' || !canPlay(s, h)) continue;
    if (c.effect === 'heal50' && s.active.dmg < 40) continue;
    if (c.effect === 'heal20' && s.active.dmg < 20) continue;
    if (c.effect === 'retreat2') continue;
    if (c.effect === 'buff20' && bestAttack(s) < 0 && !(s.energyCur && s.active.energy.length + 1 >= s.active.card.attacks[0].cost.length)) continue;
    applyTrainer(who, i); await step();
    i = s.hand.length; // a mão mudou; recomeça
  }
  // 3b. Básicos novos comprados por treinadores
  for (let i = s.hand.length - 1; i >= 0; i--) {
    if (!stillAuto()) break;
    if (isBasic(s.hand[i]) && s.bench.includes(null)) { playFromHand(who, i); await step(); }
  }
  // 4. Energia
  if (stillAuto() && s.energyCur && !s.energyUsed) { attachEnergy(who, energyTarget(s)); await step(); }
  if (!stillAuto()) { st.busy = false; renderBattle(); return; }
  // 5. Ataque
  const bi = bestAttack(s);
  st.busy = false;
  if (bi >= 0 && st[other(who)].active) await doAttack(who, bi);
  else { await sleep(400); endTurn(who); }
}

/* ---------------- interação do jogador ---------------- */
const myMain = () => { const st = B.st; return st && st.cur === 'me' && st.mode === 'main' && !st.busy && !st.auto && !st.over; };
let bannerTimer;
function showBanner(msg, ms = 1500) {
  const st = B.st; st.banner = msg; st.bannerPersist = false;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { if (B.st === st && !st.bannerPersist) { st.banner = null; renderBattle(); } }, ms);
}
function clearSel() { const st = B.st; st.sel = null; st.banner = null; st.bannerPersist = false; }

function onBattle(el) {
  const st = B.st; if (!st) return;
  const k = el.dataset.b;
  if (k === 'menu') return battleMenu();
  if (k === 'close') return closeModal();
  if (k === 'quit') { closeModal(); if (!st.over) finish('op'); return; }
  if (st.over) return;
  if (k === 'auto') {
    st.auto = !st.auto; renderBattle();
    if (st.auto && st.cur === 'me' && st.mode === 'main' && !st.busy) aiTurn('me');
    return;
  }
  if (k === 'cancel') { if (st.sel && st.sel.kind !== 'promote') { clearSel(); renderBattle(); } return; }
  if (k === 'ready') return finishSetup();
  if (k === 'hand') return onHand(+el.dataset.i);
  if (k === 'slot') return onSlot(el.dataset.side, el.dataset.pos);
  if (k === 'orb') return onOrb();
  if (k === 'end') { if (myMain()) { clearSel(); endTurn('me'); } return; }
  if (k === 'atk') { closeModal(); if (myMain()) doAttack('me', +el.dataset.i); return; }
  if (k === 'retreat') {
    closeModal(); if (!myMain()) return;
    st.sel = { kind: 'retreat' }; st.banner = 'Escolha quem vai para o Ativo'; st.bannerPersist = true; renderBattle(); return;
  }
  if (k === 'play') {
    closeModal(); if (!myMain()) return;
    playFromHand('me', +el.dataset.i); renderBattle(); return;
  }
}
function onHand(i) {
  const st = B.st, me = st.me, h = me.hand[i]; if (!h) return;
  if (st.mode === 'setup') {
    if (!isBasic(h)) { toast('Coloque apenas personagens Básicos'); return; }
    if (!me.active) me.active = h;
    else if (me.bench.includes(null)) me.bench[me.bench.indexOf(null)] = h;
    else { toast('O Banco está cheio'); return; }
    me.hand.splice(i, 1);
    st.banner = me.active ? 'Adicione ao Banco ou toque em Pronto' : 'Escolha sua criatura Ativa'; st.bannerPersist = true;
    renderBattle(); return;
  }
  const c = h.card, ok = myMain() && canPlay(me, h);
  const label = c.kind === 'criatura' ? (c.stage ? 'Evoluir' : (me.active ? 'Colocar no Banco' : 'Colocar no Ativo')) : 'Usar';
  let why = '';
  if (myMain() && !ok) {
    if (c.kind === 'criatura' && c.stage) why = me.turns < 2 ? 'Não é possível evoluir no primeiro turno.' : `Precisa de ${CARD[c.evolvesFrom].name} em jogo desde o turno anterior.`;
    else if (c.kind === 'criatura') why = 'O Banco está cheio.';
    else if (c.kind === 'apoiador' && me.supporterUsed) why = 'Você já usou um Apoiador neste turno.';
    else why = 'Não há efeito para usar agora.';
  }
  modal(`<div style="width:78%;margin:0 auto">${cardHTML(c)}</div>
    ${why ? `<div class="prev-stat">${why}</div>` : ''}
    <div class="prev-act"><button class="pill" data-b="close">Fechar</button>${ok ? `<button class="btn-main" data-b="play" data-i="${i}">${label}</button>` : ''}</div>`, 'clear');
}
function onSlot(side, pos) {
  const st = B.st, s = st[side], inst = at(s, pos);
  if (st.sel) {
    const k = st.sel.kind;
    if (k === 'promote') {
      if (side === 'me' && pos !== 'a' && inst) {
        promote(st.me, +pos); clearSel(); renderBattle();
        const r = st.promoteResolve; st.promoteResolve = null; r && r();
      }
      return;
    }
    if (!myMain()) return;
    if (side !== 'me' || !inst) return;
    if (k === 'energy') { attachEnergy('me', pos); clearSel(); renderBattle(); return; }
    if (k === 'evolve') { if (evoTargets(st.me, st.me.hand[st.sel.hi]).includes(pos)) { const hi = st.sel.hi; clearSel(); evolveAt('me', hi, pos); renderBattle(); } return; }
    if (k === 'retreat') { if (pos !== 'a') { clearSel(); doRetreat('me', +pos); renderBattle(); } return; }
    return;
  }
  if (st.mode === 'setup' && side === 'me' && inst) {
    // devolve à mão durante a preparação
    if (pos === 'a') st.me.active = null; else st.me.bench[+pos] = null;
    st.me.hand.push(inst);
    if (!st.me.active) { const b = st.me.bench.findIndex(Boolean); if (b >= 0) promote(st.me, b); }
    renderBattle(); return;
  }
  if (!inst) return;
  if (side === 'me' && pos === 'a' && myMain()) return attackMenu();
  modal(`<div style="width:78%;margin:0 auto">${cardHTML(inst.card)}</div>
    <div class="prev-stat">PV ${inst.card.hp - inst.dmg}/${inst.card.hp} · Energias: ${inst.energy.length ? costHTML(inst.energy) : 'nenhuma'}</div>
    <div class="prev-act"><button class="pill" data-b="close">Fechar</button></div>`, 'clear');
}
function onOrb() {
  const st = B.st, me = st.me;
  if (!myMain()) return;
  if (!me.energyCur) { toast(me.energyUsed ? 'Energia já usada neste turno' : 'Sem Energia no primeiro turno da partida'); return; }
  if (!me.bench.some(Boolean)) { attachEnergy('me', 'a'); renderBattle(); return; }
  st.sel = { kind: 'energy' }; st.banner = 'Toque em um personagem para ligar a Energia'; st.bannerPersist = true; renderBattle();
}
function attackMenu() {
  const st = B.st, me = st.me, a = me.active;
  const atks = a.card.attacks.map((x, i) => {
    const ok = canPay(a.energy, x.cost) && !!st.op.active;
    const dmg = x.dmg ? x.dmg + me.buff : '';
    return `<button class="atk-btn" data-b="atk" data-i="${i}" ${ok ? '' : 'disabled'}><span class="cc">${costHTML(x.cost)}</span><b>${esc(x.name)}</b><span class="d">${dmg}</span>${x.text ? `<small>${esc(x.text)}</small>` : ''}</button>`;
  }).join('');
  const rc = retreatCost(me);
  const rok = !me.retreated && me.bench.some(Boolean) && a.energy.length >= rc;
  modal(`<div class="atk-menu">${cardHTML(a.card)}<div class="atk-list">${atks}
    <button class="atk-btn ret" data-b="retreat" ${rok ? '' : 'disabled'}><span class="cc">${rc ? costHTML(Array(rc).fill('neutro')) : '—'}</span><b>Recuo</b></button></div></div>`, 'clear');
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
function isTarget(side, pos, inst) {
  const st = B.st, sel = st.sel; if (!sel || side !== 'me' || !inst) return false;
  if (sel.kind === 'energy') return true;
  if (sel.kind === 'evolve') return evoTargets(st.me, st.me.hand[sel.hi]).includes(pos);
  if (sel.kind === 'retreat' || sel.kind === 'promote') return pos !== 'a';
  return false;
}
function slotHTML(side, pos, inst) {
  const st = B.st;
  const tg = isTarget(side, pos, inst);
  const can = side === 'me' && pos === 'a' && inst && myMain() && !st.sel && bestAttack(st.me) >= 0;
  const cls = `sl ${pos === 'a' ? 'act' : ''} ${tg ? 'tgt' : ''} ${can ? 'can' : ''} ${inst && st.fx[inst.uid] ? st.fx[inst.uid] : ''}`;
  if (!inst) return `<div class="${cls}" data-b="slot" data-side="${side}" data-pos="${pos}"><div class="ph"></div></div>`;
  const c = inst.card, hp = Math.max(0, c.hp - inst.dmg), pct = hp / c.hp * 100;
  return `<div class="${cls}" data-b="slot" data-side="${side}" data-pos="${pos}">
    <div class="hp">${hp}<span class="bar ${pct <= 25 ? 'low' : pct <= 50 ? 'mid' : ''}"><i style="width:${pct}%"></i></span></div>
    ${cardHTML(c)}
    <div class="en">${inst.energy.map(t => typeIcon(t)).join('')}</div>
    ${st.pop && st.pop.uid === inst.uid ? `<div class="pop" ${st.pop.heal ? 'style="color:#2fd08a"' : ''}>${st.pop.txt}</div>` : ''}
  </div>`;
}
const ptsHTML = n => `<span class="pts">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}">${i <= n ? i : ''}</i>`).join('')}</span>`;
function orbIn(s) { return s.energyCur ? typeIcon(s.energyCur) + `<span class="nx">${typeIcon(s.type)}</span>` : `<span class="empty"></span><span class="nx">${typeIcon(s.type)}</span>`; }

function renderBattle() {
  const st = B.st, root = $('#bt'); if (!st || !root) return;
  const { me, op } = st;
  const n = me.hand.length, ov = n <= 5 ? -4 : -Math.min(30, 4 + (n - 5) * 5);
  const canOrb = myMain() && me.energyCur && !me.energyUsed;
  let mid = '';
  if (st.mode === 'setup') mid = `<button class="endbtn" data-b="ready" ${me.active ? '' : 'disabled'}>Pronto</button>`;
  else if (st.cur === 'me' && !st.over && st.mode === 'main') mid = `<button class="endbtn" data-b="end" ${myMain() ? '' : 'disabled'}>Encerrar turno</button>`;
  root.innerHTML = `
    <div class="bt-ring"></div><div class="bt-line"></div><div class="bt-center"></div>
    <div class="bt-oppbar">${ptsHTML(op.points)}<span>Oponente</span></div>
    <div class="bt-ohand">${op.hand.map((_, i) => `<div class="cback" style="--r:${(i - (op.hand.length - 1) / 2) * 7}deg"></div>`).join('')}</div>
    <div class="orb o">${orbIn(op)}</div>
    <div class="pile o"><div class="cback"></div><span>${op.deck.length}</span></div>
    <div class="bt-field">
      <div class="frow">${[0, 1, 2].map(i => slotHTML('op', String(i), op.bench[i])).join('')}</div>
      <div class="frow act">${slotHTML('op', 'a', op.active)}</div>
      <div class="frow act">${slotHTML('me', 'a', me.active)}</div>
      <div class="frow">${[0, 1, 2].map(i => slotHTML('me', String(i), me.bench[i])).join('')}</div>
    </div>
    ${mid}
    ${st.mode !== 'setup' ? `<div class="auto" data-b="auto"><span class="sw ${st.auto ? 'on' : ''}"></span>Auto</div>` : ''}
    <button class="bt-menu" data-b="menu">${icon('menu')}</button>
    <div class="pile m"><div class="cback"></div><span>${me.deck.length}</span></div>
    <div class="orb m ${canOrb ? 'on' : ''}" data-b="orb">${orbIn(me)}</div>
    <div class="bt-hand" style="--ov:${ov}px">${me.hand.map((h, i) => {
      const off = i - (n - 1) / 2, play = st.mode === 'setup' ? isBasic(h) : (myMain() && canPlay(me, h));
      return `<div class="hc ${play ? 'playable' : ''}" data-b="hand" data-i="${i}" style="--r:${off * 3}deg;--y:${Math.abs(off) * 3}px">${cardHTML(h.card)}</div>`; }).join('')}</div>
    <div class="bt-mybar"><span>${esc(S.name)}</span>${ptsHTML(me.points)}</div>
    ${st.cur && !st.over && st.mode === 'main' ? `<div class="turnflag ${st.cur}">${st.cur === 'me' ? 'Seu turno' : 'Oponente'}</div>` : ''}
    ${st.banner ? `<div class="bt-banner ${st.bannerPersist ? 'persist' : ''}">${esc(st.banner)}${st.sel && st.sel.kind !== 'promote' ? '<button data-b="cancel">✕</button>' : ''}</div>` : ''}`;
}
