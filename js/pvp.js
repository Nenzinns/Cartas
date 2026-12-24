/* =========================================================
   PARTIDAS ONLINE (dois jogadores, por código de convite, por turnos)
   - O servidor guarda a semente, os baralhos e as jogadas em ordem (supabase/pvp.sql).
   - Os dois aparelhos rodam o mesmo motor (js/engine.js) com a mesma semente e as mesmas
     jogadas, então chegam ao mesmo estado. Cada jogada deste aparelho vai para o servidor;
     as do adversário chegam pelo tempo real e são animadas na ordem.
   - Lados no motor: quem cria a partida = 'me', quem entra = 'op'. Na tela, cada um se vê embaixo.
   ========================================================= */
const PVP = { id: null, side: null, next: 0, buf: {}, chan: null, waitChan: null, sendQ: Promise.resolve(), gapT: null, tick: null, claimAt: 0 };

function pvpErr(e) {
  const m = String((e && (e.message || e.code)) || e || '');
  if (/codigo_nao_encontrado/.test(m)) return 'Código não encontrado. Confira com o seu amigo.';
  if (/propria_partida/.test(m)) return 'Este código é da sua própria partida. Envie para um amigo.';
  if (/partida_indisponivel/.test(m)) return 'Essa partida já começou ou foi cancelada.';
  // o servidor confere o baralho (supabase/baralho-servidor-2026-12.sql)
  const bk = m.match(/baralho_(tamanho|copias|nao_tem|sem_personagem|desconhecida)(?::([^:\s]+))?(?::([^:\s]+))?/);
  if (bk) {
    const nm = id => (CARD[id] ? CARD[id].name : 'uma carta');
    return { tamanho: `Seu baralho precisa ter ${bk[2] === bk[3] ? bk[2] : `de ${bk[2]} a ${bk[3]}`} cartas.`,
      copias: `No máximo ${bk[2]} cópias de cada carta: tire cópias de ${nm(bk[3])}.`,
      nao_tem: `Você não tem todas as cópias de ${nm(bk[2])} que estão no baralho.`,
      sem_personagem: 'Seu baralho precisa de pelo menos 1 personagem.',
      desconhecida: 'Seu baralho tem uma carta que saiu do jogo. Recarregue a página e confira o baralho.' }[bk[1]];
  }
  if (/baralho_invalido/.test(m)) return 'Seu baralho precisa ter entre 1 e 40 cartas.';
  if (/partida_encerrada/.test(m)) return 'Essa partida já terminou.';
  if (/pvp_queue/.test(m) && /PGRST202|does not exist|schema cache/i.test(m)) return 'O servidor ainda não tem a fila (rode o supabase/matchmaking.sql).';
  if (/PGRST202|function .* does not exist|PGRST205|relation .* does not exist|schema cache/i.test(m)) return 'O servidor ainda não tem as partidas online (rode o supabase/pvp.sql).';
  return typeof errText === 'function' ? errText(e) : m;
}
// baralho para jogar online: só cartas que o outro aparelho também conhece (nada de rascunho do Editor)
const pvpDeck = () => knownIds(deckIds()).filter(id => !localOnly(id));
const ptsTxt = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(+n || 0);   // pontos com sinal: +12, −3, 0
const myUid = () => ONLINE.user && ONLINE.user.id;

/* ---------------- servidor ---------------- */
async function pvpLoad(id) {
  const [{ data: row, error: e1 }, { data: moves, error: e2 }] = await Promise.all([
    withTimeout(SB.from('matches').select('*').eq('id', id).single()),
    withTimeout(SB.from('match_moves').select('n, by, move').eq('match_id', id).order('n')),
  ]);
  if (e1 || e2) throw e1 || e2;
  return { row, moves: moves || [] };
}
// baixa as cartas de novo: alguma pode ter sido publicada ou editada depois que o jogo abriu (o servidor usa sempre a versão atual)
async function pvpEnsureCards(ids) {
  await loadOfficial();
  const miss = ids.filter(id => !CARD[id]);
  if (miss.length) toast('Algumas cartas do adversário ainda não carregaram neste aparelho.');
}
// monta a partida desde o começo, aplicando todas as jogadas já feitas (sem animação)
function pvpBuild(row, moves) {
  const g = E.create({ seed: Number(row.seed), mode: 'tatico',   // toda partida é no tabuleiro (como no servidor, supabase/function-handler.js)
    me: { name: row.p1_name || 'Jogador 1', ids: row.p1_deck || [] }, op: { name: row.p2_name || 'Jogador 2', ids: row.p2_deck || [] } });
  moves.forEach(m => { const r = E[m.move.a] ? E[m.move.a](g, m.move.who, ...(m.move.args || [])) : { ok: false }; if (!r.ok) console.warn('jogada inválida no histórico', m.n, r.why); });
  return g;
}

/* ---------------- entrar numa partida ---------------- */
async function pvpEnter(id) {
  try {
    const { row, moves } = await pvpLoad(id);
    if (row.status === 'waiting') { if (row.public_queue) go('pvpSearch', { i: id }); else go('pvpWait', { id, code: row.code }); return; }
    if (row.status === 'canceled') { toast('Essa partida foi cancelada.'); go('pvp'); return; }
    await pvpEnsureCards([...(row.p1_deck || []), ...(row.p2_deck || [])]);
    pvpStop();
    Object.assign(PVP, { id, side: row.p1 === myUid() ? 'me' : 'op', next: moves.length, buf: {}, sendQ: Promise.resolve(), ranked: !!row.public_queue });
    const g = pvpBuild(row, moves);
    openBattle({ g, lk: PVP.side, opp: { id: 'pvp', oid: PVP.side === 'me' ? row.p2 || row.bot : row.p1, name: (PVP.side === 'me' ? row.p2_name : row.p1_name) || 'Adversário' }, pvp: { id },
      turnT0: row.turn_started ? Date.parse(row.turn_started) : Date.now() });
    go('battleScr');
    if (g.phase === 'over') { finish(g.winner); return; }
    pvpListen(id);
    pvpClock();
    if (!moves.length) battleOpening();   // partida nova: avisa quem começa
    // contra bot, na vez dele (ele começa, ou alguma jogada dele não foi gravada): pede ao servidor para jogar
    if (row.bot_diff && (row.waiting_for || []).includes('op')) SB.functions.invoke('pvp-move', { body: { match_id: id, bot: true } }).then(pvpCatchUp).catch(() => {});
  } catch (e) { toast(pvpErr(e)); }
}
// tempo real: novas jogadas e mudanças na partida
function pvpListen(id) {
  PVP.chan = SB.channel('match-' + id)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'match_moves', filter: `match_id=eq.${id}` }, p => pvpOnMove(p.new))
    .subscribe(s => { if (s === 'SUBSCRIBED') pvpCatchUp(); });
  // o tempo real pode perder jogadas (as primeiras do bot saem antes de ele estar ligado de verdade): confere no servidor também
  clearInterval(PVP.poll); PVP.poll = setInterval(() => { if (current === 'battleScr') pvpCatchUp(); }, 4000);
}
function pvpStop() {
  if (PVP.chan) { try { SB.removeChannel(PVP.chan); } catch (e) {} PVP.chan = null; }
  if (PVP.waitChan) { try { SB.removeChannel(PVP.waitChan); } catch (e) {} PVP.waitChan = null; }
  clearTimeout(PVP.gapT); clearInterval(PVP.poll); clearInterval(PVP.tick);
}
// relógio: encolhe a linha do meio e, quando o tempo acaba, avisa o servidor (que confere a hora de verdade)
function pvpClock() {
  clearInterval(PVP.tick);
  PVP.tick = setInterval(() => {
    if (current !== 'battleScr' || !B.st || !isPvp()) { clearInterval(PVP.tick); return; }
    tickTimeBar();
    if (turnLeft() <= 0 && Date.now() - PVP.claimAt > 5000) pvpClaimTimeout();
  }, 200);
}
async function pvpClaimTimeout() {
  PVP.claimAt = Date.now();
  const st = B.st;
  try {
    const { data, error } = await withTimeout(SB.functions.invoke('pvp-move', { body: { match_id: PVP.id, timeout: true } }), 12000);
    if (!error) return data;   // as jogadas de "tempo esgotado" chegam pelo tempo real
    let body = null; try { body = error.context && typeof error.context.json === 'function' ? await error.context.json() : null; } catch (e) {}
    // ainda não deu o tempo no relógio do servidor: acerta o relógio daqui
    if (body && body.error === 'cedo' && B.st === st) st.turnT0 = Date.now() - ((RULES.turnSeconds || 20) - (body.wait || 1)) * 1000;
  } catch (e) {}
}
// jogadas chegam numeradas; aplica em ordem (as deste aparelho já foram aplicadas quando foram feitas;
// "tempo esgotado" vem sempre do servidor, mesmo quando foi este aparelho que avisou)
function pvpOnMove(r) {
  if (!r || r.n < PVP.next || !B.st || !isPvp() || B.st.pvp.id !== r.match_id) return;
  PVP.buf[r.n] = r;
  while (PVP.buf[PVP.next]) {
    const m = PVP.buf[PVP.next]; delete PVP.buf[PVP.next]; PVP.next++;
    if (m.move.who !== PVP.side || m.move.a === 'timeout') remoteMove(m.move);   // as do bot vêm gravadas com o id deste jogador: o lado é que diz de quem é
  }
  clearTimeout(PVP.gapT);
  if (Object.keys(PVP.buf).length) PVP.gapT = setTimeout(pvpCatchUp, 1500);   // faltou alguma: busca no servidor
}
async function pvpCatchUp() {
  if (!PVP.id) return;
  try {
    const { data } = await withTimeout(SB.from('match_moves').select('match_id, n, by, move').eq('match_id', PVP.id).gte('n', PVP.next).order('n'));
    (data || []).forEach(pvpOnMove);
  } catch (e) {}
}
// manda uma jogada para o servidor conferir (função pvp-move): uma de cada vez, na ordem em que foram feitas.
// Se a função ainda não foi publicada, usa o caminho antigo (pvp_move direto no banco).
async function pvpPost(id, move) {
  const { data, error } = await withTimeout(SB.functions.invoke('pvp-move', { body: { match_id: id, move } }), 12000);
  if (!error) return data;
  let body = null; try { body = error.context && typeof error.context.json === 'function' ? await error.context.json() : null; } catch (e) {}
  const status = error.context && error.context.status;
  if (!body && (status === 404 || /not found|failed to send|fetch/i.test(String(error.message)))) { // função não publicada
    const r = await withTimeout(SB.rpc('pvp_move', { p_id: id, p_move: move }));
    if (r.error) throw r.error;
    return r.data;
  }
  throw Object.assign(new Error((body && body.error) || error.message), { why: body && body.why });
}
function pvpSend(move) {
  const id = PVP.id;
  PVP.sendQ = PVP.sendQ.then(async () => {
    for (let tries = 0; tries < 4; tries++) {
      try { await pvpPost(id, move); if (PVP.id === id) pvpCatchUp(); return; }   // contra bot, a resposta dele já está gravada
      catch (e) {
        if (/fora_de_ordem/.test(e.message) && tries < 3) { await sleep(300 + 300 * tries); continue; } // outra jogada entrou antes: tenta de novo
        pvpResync(e.why ? `O servidor recusou a jogada: ${e.why}` : pvpErr(e)); return;
      }
    }
  });
}
// os aparelhos ficaram diferentes (ou caiu a internet): refaz a partida pelas jogadas do servidor
async function pvpResync(why) {
  if (!PVP.id || !B.st || !isPvp()) return;
  const st = B.st;
  try {
    await PVP.sendQ;
    const { row, moves } = await pvpLoad(PVP.id);
    if (B.st !== st) return;
    st.g = pvpBuild(row, moves); PVP.next = moves.length; PVP.buf = {};
    if (row.turn_started) st.turnT0 = Date.parse(row.turn_started);
    st.busy = false; st.sel = null; st.ghosts = {}; st.q = Promise.resolve();
    renderBattle(); toast(why ? `${why} A partida voltou ao que está no servidor.` : 'Partida sincronizada de novo.');
    if (st.g.phase === 'over') finish(st.g.winner);
  } catch (e) { toast(why || pvpErr(e)); }
}
// fim da partida: quem decide o vencedor e dá a EXP é o servidor; aqui só atualiza a EXP na tela depois
function pvpFinish() {
  PVP.sendQ.then(() => sleep(1500)).then(() => (typeof econLoad === 'function' ? econLoad() : null)).catch(() => {});
  setTimeout(pvpStop, 2500);
  PVP.id = null;
}

/* ---------------- telas ---------------- */
// baralho que vai para a partida online
function pvpDeckRow() {
  const ids = pvpDeck(), chars = ids.filter(id => CARD[id].kind === 'criatura').length;
  return `<div class="li on" style="cursor:default">${icon('box')}<div class="grow"><b>${esc(curDeck().name)}</b><small>${ids.length} cartas · ${chars} personagens</small></div><button class="pill" data-act="go" data-to="decks">Trocar</button></div>`;
}
// partidas em andamento: as da fila (ranked) ou as com amigos
async function pvpListLoad(el, ranked) {
  if (!SB || !ONLINE.user) return;
  try {
    const { data, error } = await withTimeout(SB.from('matches').select('*')
      .in('status', ['waiting', 'playing']).order('updated_at', { ascending: false }).limit(20));
    if (error) throw error;
    const box = $('#pvplist', el); if (box) box.innerHTML = pvpListHTML((data || []).filter(m => !!m.public_queue === ranked).slice(0, 10), ranked);
  } catch (e) { const box = $('#pvplist', el); if (box) box.innerHTML = `<p class="empty-msg">${esc(pvpErr(e))}</p>`; }
}
function pvpListHTML(list, ranked) {
  if (!list.length) return `<p class="empty-msg">${ranked ? 'Nenhuma partida da fila em andamento.' : 'Nenhuma partida com amigos em andamento.'}</p>`;
  return list.map(m => {
    const mine = m.p1 === myUid(), other = mine ? m.p2_name : m.p1_name;
    const myTurn = m.status === 'playing' && (m.waiting_for || []).includes(mine ? 'me' : 'op');
    const q = m.status === 'waiting' && m.public_queue;
    const sub = q ? 'Procurando adversário…' : m.status === 'waiting' ? `Esperando adversário · código <b>${esc(m.code)}</b>` : `Contra ${esc(other || 'Adversário')} · ${myTurn ? '<b class="pvp-yours">sua vez</b>' : `vez de ${esc(other || 'Adversário')}`}`;
    return `<div class="li ${myTurn ? 'on' : ''}" ${q ? `data-act="go" data-to="pvpSearch" data-i="${m.id}"` : `data-act="pvpOpen" data-id="${m.id}"`}>${m.status === 'waiting' ? icon('people') : icon('vs', 'vs-stk')}<div class="grow"><b>${q ? 'Na fila' : m.status === 'waiting' ? 'Sua partida' : 'Continuar partida'}</b><small>${sub}</small></div>${icon('chev')}</div>`;
  }).join('');
}
Object.assign(SCREENS, {
  // Contra: partida com um amigo, por código de convite (não vale pontos)
  pvp: { tab: 'battle', render() {
    return `<div class="col">
      ${pageHead(`Contra`, '', 'data-act="go" data-to="battle"')}
      <div class="col-panel pvp">
        <p class="pvp-intro">Jogue com um amigo, por turnos: um cria a partida e envia o código; o outro entra com o código. Partidas por convite não valem pontos de ranking.</p>
        ${pvpDeckRow()}
        <div class="pvp-btns"><button class="btn-main" data-act="pvpCreate">Criar partida</button><button class="pill" data-act="pvpJoinAsk">Entrar com código</button></div>
        <h3 class="pvp-h">Suas partidas com amigos</h3>
        <div class="list" id="pvplist" style="padding:0"><p class="empty-msg">Carregando…</p></div>
      </div></div>`;
  }, bind(el) { pvpListLoad(el, false); }},

  // Fila: jogadores aleatórios, vale pontos de ranking (os valores e os sinais vêm da aba Economia)
  fila: { tab: 'battle', render() {
    return `<div class="col">
      ${pageHead(`Fila`, '', 'data-act="go" data-to="battle"')}
      <div class="col-panel pvp">
        <p class="pvp-intro">Jogue contra alguém que também está procurando partida. <b>Vale pontos de ranking:</b> vitória <b>${ptsTxt(ECONOMY.rankWinPts)}</b>, derrota <b>${ptsTxt(ECONOMY.rankLosePts)}</b>.</p>
        <div class="li rk-li" data-act="go" data-to="ranking" style="margin-top:0">${icon('trophy')}<div class="grow"><b>Sua pontuação</b><small id="rkmine">Todos começam com 0 pontos</small></div>${icon('chev')}</div>
        ${pvpDeckRow()}
        <div class="pvp-btns"><button class="btn-main" data-act="pvpQueue">Procurar adversário</button></div>
        <h3 class="pvp-h">Partidas da fila em andamento</h3>
        <div class="list" id="pvplist" style="padding:0"><p class="empty-msg">Carregando…</p></div>
      </div></div>`;
  }, bind(el) {
    if (!SB || !ONLINE.user) return;
    rankLoad().then(r => { const m = r && r.me, box = $('#rkmine', el); if (box && m) box.innerHTML = m.w + m.l ? `${tierHTML(m.gpos, r.n)} ${m.rating} pontos · ${m.pos}º de ${m.total}` : `${tierHTML(m.gpos, r.n)} ${m.rating} pontos · jogue para subir no ranking`; });
    pvpListLoad(el, true);
  }},

  pvpWait: { tab: 'battle', render(p) {
    return `<div class="col">
      ${pageHead(`Esperando adversário`, '', 'data-act="go" data-to="pvp"')}
      <div class="col-panel pvp">
        <p class="pvp-intro">Envie este código para o seu amigo. Ele entra em <b>Batalha → Contra → Entrar com código</b>.</p>
        <div class="pvp-code">${esc(p.code || '')}</div>
        <div class="pvp-btns"><button class="btn-main" data-act="pvpCopy" data-code="${esc(p.code || '')}">Copiar código</button>
          <button class="pill" style="background:#ff5a7a;color:#fff" data-act="pvpCancel" data-id="${p.id}">Cancelar partida</button></div>
        <p class="pvp-intro small">A partida começa sozinha quando ele entrar. Pode sair desta tela: ela fica em “Suas partidas”.</p>
      </div></div>`;
  }, bind(el, p) {
    pvpStop();
    const check = async () => {
      try { const { data } = await SB.from('matches').select('status').eq('id', p.id).single();
        if (current === 'pvpWait' && data && data.status === 'playing') { pvpStop(); pvpEnter(p.id); } } catch (e) {}
    };
    PVP.waitChan = SB.channel('wait-' + p.id)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'matches', filter: `id=eq.${p.id}` }, r => { if (r.new && r.new.status === 'playing') check(); })
      .subscribe();
    PVP.poll = setInterval(() => { if (current !== 'pvpWait') { pvpStop(); return; } check(); }, 5000); // reserva, se o tempo real falhar
  }},
});

// fila: esperando alguém que também está procurando (a partida começa sozinha)
Object.assign(SCREENS, {
  pvpSearch: { tab: 'battle', render() {
    return `<div class="col">
      ${pageHead(`Procurando adversário`, '', 'data-act="pvpQueueCancel"')}
      <div class="col-panel pvp">
        <div class="pvp-radar"><i></i><i></i><i></i>${icon('people')}</div>
        <p class="pvp-intro">Esperando alguém que também esteja procurando… <b id="pvpsecs">0:00</b></p>
        <div class="pvp-btns"><button class="pill" style="background:#ff5a7a;color:#fff" data-act="pvpQueueCancel">Cancelar</button></div>
        <p class="pvp-intro small">A partida começa sozinha quando alguém aparecer. Deixe esta tela aberta: ao sair, você sai da fila.</p>
      </div></div>`;
  }, bind(el, p) {
    pvpStop();
    const id = p.i, t0 = Date.now();
    PVP.queueId = id;
    const found = () => { if (current !== 'pvpSearch' || PVP.queueId !== id) return; PVP.queueId = null; pvpStop(); pvpEnter(id); };
    const check = async () => {
      try { const { data } = await SB.rpc('pvp_queue_ping', { p_id: id });
        if (data && data.status === 'playing') found();
        else if (data && data.status !== 'waiting' && current === 'pvpSearch') { PVP.queueId = null; pvpStop(); toast('A busca foi cancelada.'); go('fila'); } } catch (e) {}
    };
    PVP.waitChan = SB.channel('queue-' + id)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'matches', filter: `id=eq.${id}` }, r => { if (r.new && r.new.status === 'playing') found(); })
      .subscribe();
    let k = 0;
    PVP.poll = setInterval(() => {
      if (current !== 'pvpSearch') { pvpQueueLeave(id); return; }   // saiu da tela: sai da fila
      const s = Math.floor((Date.now() - t0) / 1000), el2 = $('#pvpsecs'); if (el2) el2.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      if (s === 20 || (s > 20 && s % 15 === 5)) SB.rpc('pvp_queue_bot', { p_id: id }).then(r => { if (r.data && r.data.matched) found(); }, () => {});   // ninguém em 20 s: entra um bot
      if (++k % 15 === 0) check();                                        // a cada 15 s: "continuo aqui" (e confere se alguém entrou)
    }, 1000);
    check();
  }},
});
function pvpQueueLeave(id) {
  if (PVP.queueId !== id) return;
  PVP.queueId = null; pvpStop();
  SB.rpc('pvp_cancel', { p_id: id }).then(() => {}, () => {});
}

Object.assign(ACT, {
  pvpQueue: async () => {
    const ids = pvpDeck();
    const why = deckProblem(ids); if (why) { toast(why); return; }
    try {
      const { data, error } = await withTimeout(SB.rpc('pvp_queue', { p_name: S.name, p_deck: ids }));
      if (error) throw error;
      if (data.matched) { toast('Adversário encontrado!'); pvpEnter(data.id); } else go('pvpSearch', { i: data.id });
    } catch (e) { toast(pvpErr(e)); }
  },
  pvpQueueCancel: () => { const id = PVP.queueId; if (id) pvpQueueLeave(id); toast('Você saiu da fila'); go('fila'); },
  pvpCreate: async () => {
    const ids = pvpDeck();
    const why = deckProblem(ids); if (why) { toast(why); return; }
    try {
      const { data, error } = await withTimeout(SB.rpc('pvp_create', { p_name: S.name, p_deck: ids }));
      if (error) throw error;
      go('pvpWait', { id: data.id, code: data.code });
    } catch (e) { toast(pvpErr(e)); }
  },
  pvpJoinAsk: () => modal(`<div class="mod"><button class="mod-close" data-act="closeModal" aria-label="Fechar">${icon('close')}</button><h3>Entrar com código</h3>
      <p style="text-align:center;color:#7d889a">Digite o código que o seu amigo enviou.</p>
      <input class="inp pvp-in" id="pvpcode" maxlength="6" autocomplete="off" autocapitalize="characters" placeholder="ABC234">
      <div class="mod-foot"><button class="btn-next" style="min-width:150px" data-act="pvpJoin">Entrar</button></div></div>`),
  pvpJoin: async () => {
    const code = (($('#pvpcode') || {}).value || '').trim().toUpperCase();
    if (code.length < 4) { toast('Digite o código'); return; }
    const ids = pvpDeck();
    const why = deckProblem(ids); if (why) { toast(why); return; }
    try {
      const { data, error } = await withTimeout(SB.rpc('pvp_join', { p_code: code, p_name: S.name, p_deck: ids }));
      if (error) throw error;
      closeModal(); pvpEnter(data.id);
    } catch (e) { toast(pvpErr(e)); }
  },
  pvpOpen: d => pvpEnter(d.id),
  pvpCopy: async d => { try { await navigator.clipboard.writeText(d.code); toast('Código copiado'); } catch (e) { toast('Código: ' + d.code); } },
  pvpCancel: async d => {
    try { await SB.rpc('pvp_cancel', { p_id: d.id }); } catch (e) {}
    pvpStop(); toast('Partida cancelada'); go('pvp');
  },
  pvpLeave: () => { closeModal(); pvpStop(); PVP.id = null; go(PVP.ranked ? 'fila' : 'pvp'); },
});

/* ---------------- aviso de "sua vez" na tela inicial ---------------- */
async function pvpMyTurns() {
  if (typeof SB === 'undefined' || !SB || !ONLINE.user) return 0;
  try {
    const { data } = await withTimeout(SB.from('matches').select('*').eq('status', 'playing'), 8000);
    return (data || []).filter(m => (m.waiting_for || []).includes(m.p1 === myUid() ? 'me' : 'op'));
  } catch (e) { return []; }
}
{
  const homeBind = SCREENS.home.bind;
  SCREENS.home.bind = (el, p) => {
    if (homeBind) homeBind(el, p);
    pvpMyTurns().then(list => {
      const n = list.length;
      if (!n || current !== 'home' || !el.isConnected) return;
      const b = document.createElement('div');
      b.className = 'pvp-turn'; b.dataset.act = 'go'; b.dataset.to = list.some(m => !m.public_queue) ? 'pvp' : 'fila';
      b.innerHTML = `${icon('sword')}<span>${n > 1 ? `É a sua vez em ${n} partidas online` : 'É a sua vez numa partida online'}</span>${icon('chev')}`;
      const home = $('.home', el); if (home) home.prepend(b);
    });
  };
}

/* ---------------- Ranking (supabase/ranking.sql) ----------------
   Só partidas da fila valem pontos (começa em 0; vitória e derrota valem os pontos do Ranking da aba Economia; nunca fica negativo). Faixas pela posição entre todas as contas (supabase/ranking-faixas-2026-12.sql):
   1º Colorido · do 2º até 2/10 Ouro · os 3/10 seguintes Prata · os 5/10 restantes Bronze. Quem nunca jogou fica no fim.
   [nome, cor, até que fração (a última posição da faixa = arredondado para cima de n × fração; o Colorido é só o 1º)] */
const TIERS = [['Colorido', '#c04fe0', 0], ['Ouro', '#e9a91f', 0.2], ['Prata', '#8f9bab', 0.5], ['Bronze', '#c9824a', 1]];
const tierEnd = (t, n) => (t[2] ? Math.max(1, Math.ceil(n * t[2])) : 1);   // a última posição da faixa t, com n contas
// faixa de quem está na posição gpos (entre n contas); sem posição, Bronze
const tierOf = (gpos, n) => (gpos ? TIERS.find(t => gpos <= tierEnd(t, n || gpos)) : null) || TIERS[TIERS.length - 1];
// fim da temporada e prêmio de cada faixa (aba Economia → Ranking: prêmios)
function seasonHTML() {
  const ss = ECONOMY.season || {}, end = ss.end && new Date(ss.end + 'T23:59:59Z');
  if (!end || end < new Date()) return '';
  const k = { Colorido: 'c', Ouro: 'o', Prata: 'p', Bronze: 'b' };
  const pr = t => { const x = ss[k[t[0]]] || {}, pk = (PACKS.find(p => p.id === x.pack) || {}).name;
    return [x.gold ? `${x.gold} essências` : '', pk && x.n ? `${x.n} ${esc(pk)}` : ''].filter(Boolean).join(' + ') || '—'; };
  return `<div class="season-box"><b>Temporada termina em ${end.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })}</b>
    ${TIERS.map(t => `<div><span class="rk-tier${tierCls(t)}" style="--tc:${t[1]}">${t[0]}</span><small>${pr(t)}</small></div>`).join('')}</div>`;
}
const tierCls = t => (t === TIERS[0] ? ' cor' : '');   // Colorido: o degradê da linha do cabeçalho em vez de uma cor (css .cor)
const tierHTML = (gpos, n) => { const t = tierOf(gpos, n); return `<span class="rk-tier${tierCls(t)}" style="--tc:${t[1]}">${t[0]}</span>`; };
// hexágono adesivo: faixa e posição (Ranking, medalhas do perfil e aviso do fim da temporada); z = tamanho (1 = o do Ranking)
const hexHTML = (t, pos, z = 1) => `<div class="hexb${tierCls(t)}" style="--tc:${t[1]};--z:${z}"><div class="rk-hex"><i class="rk-hw"></i><div class="rk-hi"><div><span>${t[0].toUpperCase()}</span><b>${pos ? `${pos}º` : '—'}</b></div></div></div></div>`;
/* Conquistas do perfil: uma medalha por temporada terminada (supabase/perfil-medalhas-2026-12.sql, da mais nova para a mais antiga).
   A melhor (posição mais alta; no empate, a mais nova) fica em destaque; "Ver mais" abre a grade com todas. */
const medalMonth = m => new Date(m.ends + 'T12:00:00Z').toLocaleDateString('pt-BR', { month: 'short', year: 'numeric', timeZone: 'UTC' }).replace('.', '').replace(' de ', ' ');
const medalTier = m => TIERS.find(t => t[0] === m.tier) || TIERS[TIERS.length - 1];
function medalsHTML(list, mine) {
  if (!Array.isArray(list)) return '';   // servidor ainda sem as medalhas
  if (!list.length) return `<p class="av-lbl">Conquistas</p><p class="empty-msg medals-no">${mine ? 'Jogue na Fila para ganhar a medalha da temporada.' : 'Nenhuma medalha ainda.'}</p>`;
  const best = list.reduce((a, b) => (b.pos < a.pos ? b : a));
  return `<div class="medals">${hexHTML(medalTier(best), best.pos, 1.1)}
    <small>${list.length > 1 ? 'Melhor temporada' : 'Temporada'} · ${medalMonth(best)}</small>
    ${list.length > 1 ? `<button class="pill sm" data-act="medalsMore">Ver mais</button>
    <div class="medals-all" hidden><p class="av-lbl">Conquistas · ${list.length} medalhas</p>
      <div class="medals-g">${list.map(m => `<div>${hexHTML(medalTier(m), m.pos, .72)}<small>${medalMonth(m)}</small></div>`).join('')}</div></div>` : ''}</div>`;
}
/* abas: Geral (todos), Amigos (você e os amigos) e Guilda (os membros da sua guilda), supabase/ranking-abas-2026-12.sql */
const RK_TABS = [['all', 'Geral'], ['friends', 'Amigos'], ['guild', 'Guilda']];
let rkTab = 'all';
async function rankLoad(tab = 'all') {
  try { const { data, error } = await withTimeout(tab === 'all' ? SB.rpc('ranking') : SB.rpc('ranking_tab', { p_tab: tab }), 8000); if (error) throw error; return data; } catch (e) { return { error: e }; }
}
Object.assign(ACT, { rkTab: d => { rkTab = d.tab; go('ranking'); },
  medalsMore: (d, el) => { const all = el.parentElement.querySelector('.medals-all'); all.hidden = !all.hidden; el.textContent = all.hidden ? 'Ver mais' : 'Ver menos'; } });
Object.assign(SCREENS, {
  ranking: { tab: 'battle', render() {
    return `<div class="col">
      ${pageHead(`Ranking`, '', 'data-act="go" data-to="battle"')}
      <div id="rkme"><p class="empty-msg">Carregando…</p></div>
      <div class="rk-tabs">${RK_TABS.map(([k, n]) => `<button class="${rkTab === k ? 'on' : ''}" data-act="rkTab" data-tab="${k}">${n}</button>`).join('')}</div>
      <div class="list" id="rklist"></div></div>`;
  }, async bind(el) {
    const tab = rkTab, r = await rankLoad(tab); if (current !== 'ranking' || tab !== rkTab) return;
    const me = $('#rkme', el), list = $('#rklist', el);
    if (!r || r.error) { me.innerHTML = `<p class="empty-msg">${/ranking/.test(String(r && r.error && r.error.message)) ? 'O servidor ainda não tem o ranking (rode o supabase/ranking.sql).' : esc(pvpErr(r && r.error))}</p>`; return; }
    const m = r.me || { rating: 0, w: 0, l: 0 };
    // emblema da faixa: hexágono com a faixa e a posição, barra até a próxima faixa e o resumo das partidas
    // barra: quanto já subiu dentro da faixa (do fim dela até o começo) · "faltam X posições" para a faixa de cima
    const n = r.n || m.total || 1, t = tierOf(m.gpos, n), ti = TIERS.indexOf(t), up = TIERS[ti - 1], games = m.w + m.l;
    const start = ti ? tierEnd(TIERS[ti - 1], n) + 1 : 1, end = tierEnd(t, n), gap = up && m.gpos ? m.gpos - tierEnd(up, n) : 0;
    const pct = up && m.gpos ? Math.max(0, Math.min(100, (end - m.gpos + 1) / (end - start + 1) * 100)) : 100;
    me.innerHTML = `<div class="rk-emb${tierCls(t)}" style="--tc:${t[1]}">
        ${hexHTML(t, m.pos)}
        <h3>${esc(S.name)}</h3><div class="rk-ptsl">${m.rating} pontos</div>
        <div class="rk-bar"><i style="width:${pct}%"></i></div>
        <div class="rk-nx">${up ? `Faltam <b>${gap}</b> ${gap === 1 ? 'posição' : 'posições'} para <b class="rk-tn${tierCls(up)}" style="color:${up[1]}">${up[0]}</b>` : 'Você está na faixa mais alta'}</div>
        <div class="rk-chips"><div><b>${m.w}</b><small>Vitórias</small></div><div><b>${m.l}</b><small>Derrotas</small></div><div><b>${games ? Math.round(m.w / games * 100) + '%' : '—'}</b><small>Aproveit.</small></div></div></div>
      <p class="pvp-intro small">Só as partidas da <b>Fila</b> valem pontos: vitória <b>${ptsTxt(ECONOMY.rankWinPts)}</b>, derrota <b>${ptsTxt(ECONOMY.rankLosePts)}</b> (ninguém fica abaixo de 0).
        Faixas pela posição entre todos os jogadores: 1º Colorido · até 2/10 Ouro · os 3/10 seguintes Prata · o resto Bronze.</p>${seasonHTML()}`;
    list.innerHTML = (r.top || []).map(x => `<div class="li rk-row ${x.me ? 'on' : ''}${tierCls(tierOf(x.gpos, r.n))}" style="--tc:${tierOf(x.gpos, r.n)[1]}" ${personAct(x.id)}><span class="rk-n l${String(x.pos).length}">${x.pos}</span><div class="rk-av"><i></i><div>${avatarHTML(x.me ? S.avatar : x.avatar)}</div></div>
        <div class="grow"><b>${esc(x.name)}</b><small>${tierOf(x.gpos, r.n)[0]} · ${x.w}V · ${x.l}D</small></div><b class="rk-pts">${x.rating}</b></div>`).join('')
      || `<p class="empty-msg">${r.noguild ? 'Você ainda não está em uma guilda.' : 'Ninguém jogou partidas ranqueadas ainda.'}</p>`;
  }},
});
// resultado de partida online: mostra os pontos do ranking (o servidor grava logo depois do fim)
{
  const resBind = SCREENS.result.bind;
  SCREENS.result.bind = (el, p) => {
    if (resBind) resBind(el, p);
    if (!p.pvp || !p.mid || !SB) return;
    let tries = 0;
    const look = async () => {
      if (current !== 'result') return;
      try {
        const { data } = await SB.from('matches').select('p1_delta, p2_delta, p1_prize, p2_prize, public_queue').eq('id', p.mid).maybeSingle();
        const d = data && (p.side === 'me' ? data.p1_delta : data.p2_delta);
        if (data && !data.public_queue) return;                   // partida com amigo: não vale pontos
        if (d == null) { if (++tries < 5) setTimeout(look, 1500); return; }
        const box = $('.res-box', el); if (!box) return;
        box.insertAdjacentHTML('beforeend', `<div class="res-item rk-delta ${d >= 0 ? 'up' : 'down'}"><div class="orbx">${icon('trophy')}</div><b>${d >= 0 ? '+' : ''}${d} pontos</b></div>`);
        // prêmio da partida (aba Economia → Ranking: prêmios): essências e as cartas dos pacotes, já abertos no servidor
        const pz = p.side === 'me' ? data.p1_prize : data.p2_prize;
        if (pz) {
          const ids = (pz.ids || []).filter(id => CARD[id]);
          if (pz.gold) box.insertAdjacentHTML('beforeend', `<div class="res-item"><div class="orbx">${icon('essencia')}</div><b>+${pz.gold}</b></div>`);
          if (ids.length) { box.insertAdjacentHTML('beforeend', `<div class="lbl" style="margin-top:10px">${pz.n > 1 ? `${pz.n} pacotes` : 'Pacote'} ${esc(packNameOf(pz.pack))}</div>${prizeCardsHTML(ids)}`); if (typeof markNew === 'function') markNew(ids); }
          econLoad();   // essências e cartas novas na conta
        }
      } catch (e) {}
    };
    setTimeout(look, 1200);
  };
}
