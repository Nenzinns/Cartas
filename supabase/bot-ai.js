/* ---------------- bots da Fila: o servidor joga o turno do bot (supabase/bots-2026-12.sql) ----------------
   Usa as decisões do robô do jogo (js/battle.js e js/battle-tac.js: tacCands, tacPlaceSq, tacTerSq, aiItem, aiTerrainOk).
   botTurn(g, who, diff) joga o turno inteiro no estado g e devolve as jogadas feitas ([{ who, a, args }]), na ordem,
   para a função gravar. A dificuldade muda:
   - err:    chance de, em cada ponto de ação, fazer uma jogada válida qualquer em vez da melhor
   - threat: quanto o perigo pesa na hora de andar (0 = não foge de nada)
   - items:  chance de usar um item ou Conto quando a IA acha que vale
   - look:   Especialista testa as melhores jogadas numa cópia da partida (jogando o resto do turno)
             e escolhe a que deixa a mesa melhor no fim do turno */
const BOT_DIFF = {
  'Iniciante':     { err: .4,  threat: 0,   items: .5,  look: 0 },
  'Intermediário': { err: .15, threat: .25, items: .85, look: 0 },
  'Avançado':      { err: 0,   threat: .45, items: 1,   look: 0 },
  'Especialista':  { err: 0,   threat: .45, items: 1,   look: 4 },
};
// todas as jogadas válidas com 1 ponto de ação (para os erros de propósito)
function botAnyActs(g, who) {
  const s = g[who], l = [];
  E.occupied(s).forEach(idx => {
    atksOf(E.card(s.field[idx])).forEach((_, ai) => { if (!E.canAttack(g, who, idx, ai)) return;
      (E.clickTargets(g, who, idx, ai) || [null]).forEach(t => l.push({ a: 'attack', args: [idx, ai, t] })); });
    E.moveTargets(g, who, idx).forEach(q => l.push({ a: 'move', args: [idx, q] }));
  });
  return l;
}
// como a mesa está para `who`: a Vida de quem está em campo (personagens que lutam valem mais), a dele menos a do adversário
function botEval(g, who) {
  if (g.phase === 'over') return g.winner === who ? 1e6 : g.winner ? -1e6 : 0;
  const side = w => E.occupied(g[w]).reduce((v, i) => { const x = g[w].field[i]; return v + E.hpLeft(x) + (E.isChar(x) && !E.isMis(x) ? 12 : 4); }, 0);
  return side(who) - side(E.other(who)) * 1.2;
}
const botLive = (g, who) => g.phase === 'main' && g.cur === who;
// o resto do turno do jeito simples (a melhor jogada a cada ponto de ação), numa cópia: para o Especialista comparar
function botFinish(g, who) {
  for (let k = 0; k < 10 && botLive(g, who); k++) { const m = tacNextAct(g, who); if (!m || !E[m.a](g, who, ...m.args).ok) break; }
  return botEval(g, who);
}
function botPick(g, who, D, rnd) {
  if (D.err && rnd() < D.err) { const l = botAnyActs(g, who); if (l.length) return l[Math.floor(rnd() * l.length)]; }
  const c = tacCands(g, who).filter(x => x.v > 0);
  if (!c.length) return null;
  if (!D.look || c.length < 2) return c[0];
  let best = null, bv = -Infinity;
  for (const m of c.slice(0, D.look)) {
    const t = JSON.parse(JSON.stringify(g));
    if (!E[m.a](t, who, ...m.args).ok) continue;
    const v = botFinish(t, who);
    if (v > bv) { bv = v; best = m; }
  }
  return best || c[0];
}
function botTurn(g, who, diff, rnd = Math.random) {
  const D = BOT_DIFF[diff] || BOT_DIFF['Intermediário'], s = g[who], out = [];
  const keep = TAC_AI.threat; TAC_AI.threat = D.threat;
  const play = (a, args) => { if (!botLive(g, who)) return false; const r = E[a](g, who, ...args); if (r.ok) out.push({ who, a, args }); return r.ok; };
  try {
    // 1. personagens (primeiro quem luta; Missões só com alguém lutando)
    for (const mis of [false, true]) for (let i = s.hand.length - 1; i >= 0; i--) {
      const h = s.hand[i]; if (!h || !E.isChar(h) || E.isMis(h) !== mis || !E.canPlaceMore(g, who)) continue;
      if (mis && !s.field.some(x => x && E.isChar(x) && !E.isMis(x))) continue;
      const q = tacPlaceSq(g, who, h); if (q != null) play('place', [i, q]);
    }
    // 2. terreno
    const ti = s.hand.findIndex(h => E.isTer(h) && aiTerrainOk(g, who, E.card(h))), tq = ti >= 0 ? tacTerSq(g, who, E.card(s.hand[ti])) : null;
    if (tq != null && E.canPlay(g, who, ti) && rnd() < D.items) play('playTerrain', [ti, tq]);
    // 3. itens e Contos
    for (let i = s.hand.length - 1, n = 0; i >= 0 && botLive(g, who) && n < 20; i--) {
      const h = s.hand[i]; if (!h || E.isChar(h) || E.isTer(h) || !E.canPlay(g, who, i)) continue;
      const pk = aiItem(g, who, E.card(h)); if (!pk || rnd() >= D.items) continue;
      if (play('useItem', [i, ...pk])) { i = s.hand.length; n++; }
    }
    // 4. habilidades e andar: cada personagem faz uma coisa (anda ou usa habilidade)
    for (let k = 0; k < 12 && botLive(g, who) && E.tacBusy(g, who); k++) {
      const m = botPick(g, who, D, rnd); if (!m || !play(m.a, m.args)) break;
    }
    if (botLive(g, who)) play('endTurn', []);
  } finally { TAC_AI.threat = keep; }
  return out;
}
