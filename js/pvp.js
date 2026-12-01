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
  if (/baralho_invalido/.test(m)) return 'Seu baralho precisa ter entre 1 e 40 cartas.';
  if (/partida_encerrada/.test(m)) return 'Essa partida já terminou.';
  if (/pvp_queue/.test(m) && /PGRST202|does not exist|schema cache/i.test(m)) return 'O servidor ainda não tem a fila (rode o supabase/matchmaking.sql).';
  if (/PGRST202|function .* does not exist|PGRST205|relation .* does not exist|schema cache/i.test(m)) return 'O servidor ainda não tem as partidas online (rode o supabase/pvp.sql).';
  return typeof errText === 'function' ? errText(e) : m;
}
// baralho para jogar online: só cartas que o outro aparelho também conhece (nada de rascunho do Editor)
const pvpDeck = () => knownIds(deckIds()).filter(id => !localOnly(id));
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
// cartas que este aparelho ainda não conhece (publicadas depois que o jogo abriu): baixa de novo
async function pvpEnsureCards(ids) {
  if (ids.some(id => !CARD[id])) await loadOfficial();
  const miss = ids.filter(id => !CARD[id]);
  if (miss.length) toast('Algumas cartas do adversário ainda não carregaram neste aparelho.');
}
// monta a partida desde o começo, aplicando todas as jogadas já feitas (sem animação)
function pvpBuild(row, moves) {
  const g = E.create({ seed: Number(row.seed), me: { name: row.p1_name || 'Jogador 1', ids: row.p1_deck || [] }, op: { name: row.p2_name || 'Jogador 2', ids: row.p2_deck || [] } });
  moves.forEach(m => { const r = E[m.move.a] ? E[m.move.a](g, m.move.who, ...(m.move.args || [])) : { ok: false }; if (!r.ok) console.warn('jogada inválida no histórico', m.n, r.why); });
  return g;
}

/* ---------------- entrar numa partida ---------------- */
async function pvpEnter(id) {
  try {
    const { row, moves } = await pvpLoad(id);
    if (row.status === 'waiting') { go('pvpWait', { id, code: row.code }); return; }
    if (row.status === 'canceled') { toast('Essa partida foi cancelada.'); go('pvp'); return; }
    await pvpEnsureCards([...(row.p1_deck || []), ...(row.p2_deck || [])]);
    pvpStop();
    Object.assign(PVP, { id, side: row.p1 === myUid() ? 'me' : 'op', next: moves.length, buf: {}, sendQ: Promise.resolve() });
    const g = pvpBuild(row, moves);
    openBattle({ g, lk: PVP.side, opp: { id: 'pvp', name: (PVP.side === 'me' ? row.p2_name : row.p1_name) || 'Adversário' }, pvp: { id },
      turnT0: row.turn_started ? Date.parse(row.turn_started) : Date.now() });
    go('battleScr');
    if (g.phase === 'over') { finish(g.winner); return; }
    pvpListen(id);
    pvpClock();
  } catch (e) { toast(pvpErr(e)); }
}
// tempo real: novas jogadas e mudanças na partida
function pvpListen(id) {
  PVP.chan = SB.channel('match-' + id)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'match_moves', filter: `match_id=eq.${id}` }, p => pvpOnMove(p.new))
    .subscribe(s => { if (s === 'SUBSCRIBED') pvpCatchUp(); });
}
function pvpStop() {
  if (PVP.chan) { try { SB.removeChannel(PVP.chan); } catch (e) {} PVP.chan = null; }
  if (PVP.waitChan) { try { SB.removeChannel(PVP.waitChan); } catch (e) {} PVP.waitChan = null; }
  clearTimeout(PVP.gapT); clearInterval(PVP.poll); clearInterval(PVP.tick);
}
// relógio: atualiza a contagem e, quando o tempo acaba, avisa o servidor (que confere a hora de verdade)
function pvpClock() {
  clearInterval(PVP.tick);
  PVP.tick = setInterval(() => {
    if (current !== 'battleScr' || !B.st || !isPvp()) { clearInterval(PVP.tick); return; }
    const el = $('#btclock'); if (el) el.innerHTML = clockHTML();
    if (turnLeft() <= 0 && Date.now() - PVP.claimAt > 5000) pvpClaimTimeout();
  }, 500);
}
async function pvpClaimTimeout() {
  PVP.claimAt = Date.now();
  const st = B.st;
  try {
    const { data, error } = await withTimeout(SB.functions.invoke('pvp-move', { body: { match_id: PVP.id, timeout: true } }), 12000);
    if (!error) return data;   // as jogadas de "tempo esgotado" chegam pelo tempo real
    let body = null; try { body = error.context && typeof error.context.json === 'function' ? await error.context.json() : null; } catch (e) {}
    // ainda não deu o tempo no relógio do servidor: acerta o relógio daqui
    if (body && body.error === 'cedo' && B.st === st) st.turnT0 = Date.now() - ((RULES.turnSeconds || 60) - (body.wait || 1)) * 1000;
  } catch (e) {}
}
// jogadas chegam numeradas; aplica em ordem (as deste aparelho já foram aplicadas quando foram feitas;
// "tempo esgotado" vem sempre do servidor, mesmo quando foi este aparelho que avisou)
function pvpOnMove(r) {
  if (!r || r.n < PVP.next || !B.st || !isPvp() || B.st.pvp.id !== r.match_id) return;
  PVP.buf[r.n] = r;
  while (PVP.buf[PVP.next]) {
    const m = PVP.buf[PVP.next]; delete PVP.buf[PVP.next]; PVP.next++;
    if (m.by !== myUid() || m.move.a === 'timeout') remoteMove(m.move);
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
      try { await pvpPost(id, move); return; }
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
function pvpListHTML(list) {
  if (!list.length) return '<p class="empty-msg">Nenhuma partida em andamento.</p>';
  return list.map(m => {
    const mine = m.p1 === myUid(), other = mine ? m.p2_name : m.p1_name;
    const myTurn = m.status === 'playing' && (m.waiting_for || []).includes(mine ? 'me' : 'op');
    const q = m.status === 'waiting' && m.public_queue;
    const sub = q ? 'Procurando adversário…' : m.status === 'waiting' ? `Esperando adversário · código <b>${esc(m.code)}</b>` : `Contra ${esc(other || 'Adversário')} · ${myTurn ? '<b class="pvp-yours">sua vez</b>' : `vez de ${esc(other || 'Adversário')}`}`;
    return `<div class="li ${myTurn ? 'on' : ''}" ${q ? `data-act="go" data-to="pvpSearch" data-i="${m.id}"` : `data-act="pvpOpen" data-id="${m.id}"`}>${icon(m.status === 'waiting' ? 'people' : 'sword')}<div class="grow"><b>${q ? 'Na fila' : m.status === 'waiting' ? 'Sua partida' : 'Continuar partida'}</b><small>${sub}</small></div>${icon('chev')}</div>`;
  }).join('');
}
Object.assign(SCREENS, {
  pvp: { tab: 'battle', render() {
    const n = pvpDeck().length, chars = pvpDeck().filter(id => CARD[id].kind === 'criatura').length;
    return `<div class="col">
      <div class="top-back"><button class="round" data-act="go" data-to="battle">${icon('back')}</button></div>
      <h1 class="sec-title">Contra</h1><div class="rainbow"></div>
      <div class="col-panel pvp">
        <p class="pvp-intro">Jogue contra outra pessoa, por turnos: cada um joga quando for a sua vez. <b>Procurar adversário</b> acha alguém que também está procurando; com um amigo, use o código de convite.</p>
        <div class="li on" style="cursor:default">${icon('box')}<div class="grow"><b>${esc(curDeck().name)}</b><small>${n} cartas · ${chars} personagens</small></div><button class="pill" data-act="go" data-to="decks">Trocar</button></div>
        <div class="pvp-btns"><button class="btn-main" data-act="pvpQueue">Procurar adversário</button>
          <div class="pvp-btns2"><button class="pill" data-act="pvpCreate">Criar com código</button><button class="pill" data-act="pvpJoinAsk">Entrar com código</button></div></div>
        <h3 class="pvp-h">Suas partidas</h3>
        <div class="list" id="pvplist" style="padding:0"><p class="empty-msg">Carregando…</p></div>
      </div></div>`;
  }, async bind(el) {
    if (!SB || !ONLINE.user) return;
    try {
      const { data, error } = await withTimeout(SB.from('matches').select('*')
        .in('status', ['waiting', 'playing']).order('updated_at', { ascending: false }).limit(10));
      if (error) throw error;
      const box = $('#pvplist', el); if (box) box.innerHTML = pvpListHTML(data || []);
    } catch (e) { const box = $('#pvplist', el); if (box) box.innerHTML = `<p class="empty-msg">${esc(pvpErr(e))}</p>`; }
  }},

  pvpWait: { tab: 'battle', render(p) {
    return `<div class="col">
      <div class="top-back"><button class="round" data-act="go" data-to="pvp">${icon('back')}</button></div>
      <h1 class="sec-title">Esperando adversário</h1><div class="rainbow"></div>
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
      <div class="top-back"><button class="round" data-act="pvpQueueCancel">${icon('back')}</button></div>
      <h1 class="sec-title">Procurando adversário</h1><div class="rainbow"></div>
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
        else if (data && data.status !== 'waiting' && current === 'pvpSearch') { PVP.queueId = null; pvpStop(); toast('A busca foi cancelada.'); go('pvp'); } } catch (e) {}
    };
    PVP.waitChan = SB.channel('queue-' + id)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'matches', filter: `id=eq.${id}` }, r => { if (r.new && r.new.status === 'playing') found(); })
      .subscribe();
    let k = 0;
    PVP.poll = setInterval(() => {
      if (current !== 'pvpSearch') { pvpQueueLeave(id); return; }   // saiu da tela: sai da fila
      const s = Math.floor((Date.now() - t0) / 1000), el2 = $('#pvpsecs'); if (el2) el2.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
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
    if (!ids.some(id => CARD[id].kind === 'criatura')) { toast('Seu baralho precisa de pelo menos 1 personagem'); return; }
    try {
      const { data, error } = await withTimeout(SB.rpc('pvp_queue', { p_name: S.name, p_deck: ids }));
      if (error) throw error;
      if (data.matched) { toast('Adversário encontrado!'); pvpEnter(data.id); } else go('pvpSearch', { i: data.id });
    } catch (e) { toast(pvpErr(e)); }
  },
  pvpQueueCancel: () => { const id = PVP.queueId; if (id) pvpQueueLeave(id); toast('Você saiu da fila'); go('pvp'); },
  pvpCreate: async () => {
    const ids = pvpDeck();
    if (!ids.some(id => CARD[id].kind === 'criatura')) { toast('Seu baralho precisa de pelo menos 1 personagem'); return; }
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
    if (!ids.some(id => CARD[id].kind === 'criatura')) { toast('Seu baralho precisa de pelo menos 1 personagem'); return; }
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
  pvpLeave: () => { closeModal(); pvpStop(); PVP.id = null; go('pvp'); },
});

/* ---------------- aviso de "sua vez" na tela inicial ---------------- */
async function pvpMyTurns() {
  if (typeof SB === 'undefined' || !SB || !ONLINE.user) return 0;
  try {
    const { data } = await withTimeout(SB.from('matches').select('p1, p2, waiting_for').eq('status', 'playing'), 8000);
    return (data || []).filter(m => (m.waiting_for || []).includes(m.p1 === myUid() ? 'me' : 'op')).length;
  } catch (e) { return 0; }
}
{
  const homeBind = SCREENS.home.bind;
  SCREENS.home.bind = (el, p) => {
    if (homeBind) homeBind(el, p);
    pvpMyTurns().then(n => {
      if (!n || current !== 'home' || !el.isConnected) return;
      const b = document.createElement('div');
      b.className = 'pvp-turn'; b.dataset.act = 'go'; b.dataset.to = 'pvp';
      b.innerHTML = `${icon('sword')}<span>${n > 1 ? `É a sua vez em ${n} partidas online` : 'É a sua vez numa partida online'}</span>${icon('chev')}`;
      const home = $('.home', el); if (home) home.prepend(b);
    });
  };
}
