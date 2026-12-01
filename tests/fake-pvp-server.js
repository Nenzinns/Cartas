// Servidor de partidas SIMULADO (só para teste local): imita supabase/pvp.sql e o tempo real entre abas.
// Usa localStorage como "banco" e BroadcastChannel como "tempo real". Chame window.__fake(uid, nome).
window.__fake = (uid, name) => {
  const KEY = '__fakepvp';
  const db = () => JSON.parse(localStorage.getItem(KEY) || '{"matches":{},"moves":{}}');
  const put = d => localStorage.setItem(KEY, JSON.stringify(d));
  const bc = new BroadcastChannel('__fakepvp');
  const listeners = [];
  bc.onmessage = ev => listeners.forEach(l => l(ev.data));
  const emit = msg => { bc.postMessage(msg); listeners.forEach(l => l(msg)); };
  const err = m => ({ data: null, error: { message: m } });
  const rpc = async (fn, a) => {
    const d = db();
    if (fn === 'pvp_create') {
      const id = 'm' + Math.random().toString(36).slice(2, 9), code = Math.random().toString(36).slice(2, 8).toUpperCase();
      d.matches[id] = { id, code, status: 'waiting', seed: Math.floor(Math.random() * 4294967295), p1: uid, p2: null, p1_name: a.p_name, p2_name: null, p1_deck: a.p_deck, p2_deck: null, winner: null, updated_at: Date.now() };
      d.moves[id] = []; put(d); return { data: { id, code }, error: null };
    }
    if (fn === 'pvp_join') {
      const m = Object.values(d.matches).find(x => x.code === a.p_code);
      if (!m) return err('codigo_nao_encontrado'); if (m.p1 === uid) return err('propria_partida'); if (m.status !== 'waiting') return err('partida_indisponivel');
      Object.assign(m, { p2: uid, p2_name: a.p_name, p2_deck: a.p_deck, status: 'playing', updated_at: Date.now(), turn_started: new Date().toISOString(), waiting_for: ['me', 'op'] }); put(d);
      emit({ table: 'matches', event: 'UPDATE', row: m }); return { data: { id: m.id }, error: null };
    }
    if (fn === 'pvp_move') {
      const m = d.matches[a.p_id]; if (!m || ![m.p1, m.p2].includes(uid)) return err('sem_partida');
      if (m.status !== 'playing') return err('partida_encerrada');
      const side = uid === m.p1 ? 'me' : 'op'; if (a.p_move.who !== side) return err('lado_errado');
      const n = d.moves[a.p_id].length, row = { match_id: a.p_id, n, by: uid, move: a.p_move };
      d.moves[a.p_id].push(row); put(d); emit({ table: 'match_moves', event: 'INSERT', row }); return { data: { n }, error: null };
    }
    if (fn === 'pvp_finish') { const m = d.matches[a.p_id]; if (m && m.status === 'playing') { m.status = 'over'; m.winner = a.p_winner; put(d); } return { data: { ok: true }, error: null }; }
    if (fn === 'pvp_queue') {   // imita supabase/matchmaking.sql
      Object.values(d.matches).forEach(m => { if (m.p1 === uid && m.status === 'waiting') m.status = 'canceled'; });
      const m = Object.values(d.matches).filter(x => x.public_queue && x.status === 'waiting' && x.p1 !== uid && Date.now() - x.updated_at < 45000).sort((x, y) => x.created - y.created)[0];
      if (m) {
        Object.assign(m, { p2: uid, p2_name: a.p_name, p2_deck: a.p_deck, status: 'playing', updated_at: Date.now(), turn_started: new Date().toISOString(), waiting_for: ['me', 'op'] }); put(d);
        emit({ table: 'matches', event: 'UPDATE', row: m }); return { data: { id: m.id, matched: true }, error: null };
      }
      const id = 'm' + Math.random().toString(36).slice(2, 9), code = Math.random().toString(36).slice(2, 8).toUpperCase();
      d.matches[id] = { id, code, status: 'waiting', public_queue: true, created: Date.now(), seed: Math.floor(Math.random() * 4294967295), p1: uid, p2: null, p1_name: a.p_name, p2_name: null, p1_deck: a.p_deck, p2_deck: null, winner: null, updated_at: Date.now() };
      d.moves[id] = []; put(d); return { data: { id, matched: false }, error: null };
    }
    if (fn === 'ranking') {   // exemplo fixo (o de verdade está em supabase/ranking.sql)
      const top = [['Lia', 1420, 30, 9], ['Caio', 1261, 21, 12], [name, 1116, 9, 5], ['Rui', 1003, 4, 4], ['Bia', 951, 2, 6]]
        .map(([n, r, w, l], i) => ({ pos: i + 1, name: n, rating: r, w, l, me: n === name }));
      return { data: { top, me: { rating: 1116, w: 9, l: 5, pos: 3, total: 5 } }, error: null };
    }
    if (fn === 'pvp_queue_ping') {
      const m = d.matches[a.p_id]; if (m && m.p1 === uid && m.status === 'waiting') { m.updated_at = Date.now(); put(d); }
      return { data: { status: m && [m.p1, m.p2].includes(uid) ? m.status : null }, error: null };
    }
    if (fn === 'pvp_cancel') { const m = d.matches[a.p_id]; if (m && m.p1 === uid && m.status === 'waiting') { m.status = 'canceled'; put(d); } return { data: { ok: true }, error: null }; }
    return err('desconhecida: ' + fn);
  };
  // mini construtor de consultas: select/eq/in/gte/order/limit/single/maybeSingle
  const from = table => {
    const f = []; let ord = null, lim = null, one = false;
    const q = {
      select: () => q, eq: (k, v) => (f.push(r => r[k] === v), q), in: (k, vs) => (f.push(r => vs.includes(r[k])), q),
      gte: (k, v) => (f.push(r => r[k] >= v), q), order: k => (ord = k, q), limit: n => (lim = n, q), not: () => q,
      single: () => (one = true, q), maybeSingle: () => (one = true, q),
      then: (res, rej) => {
        const d = db();
        let rows = table === 'matches' ? Object.values(d.matches).filter(m => [m.p1, m.p2].includes(uid))
          : table === 'match_moves' ? Object.values(d.moves).flat() : [];
        rows = rows.filter(r => f.every(fn => fn(r)));
        if (ord) rows.sort((a, b) => (a[ord] > b[ord] ? 1 : -1));
        if (lim) rows = rows.slice(0, lim);
        return Promise.resolve({ data: one ? rows[0] || null : rows, error: null }).then(res, rej);
      },
    };
    return q;
  };
  const channel = () => {
    const subs = [];
    const ch = {
      on: (_, opt, cb) => { const [k, v] = opt.filter.split('=eq.'); subs.push(msg => { if (msg.table === opt.table && msg.event === opt.event && msg.row[k] === v) cb({ new: msg.row }); }); return ch; },
      subscribe: cb => { subs.forEach(s => listeners.push(s)); ch._subs = subs; setTimeout(() => cb && cb('SUBSCRIBED'), 50); return ch; },
    };
    return ch;
  };
  const removeChannel = ch => { (ch._subs || []).forEach(s => { const i = listeners.indexOf(s); if (i >= 0) listeners.splice(i, 1); }); };
  // função pvp-move: imita a do servidor (refaz a partida com o motor desta página, confere a jogada e o relógio)
  const fnErr = (error, status, extra) => ({ data: null, error: Object.assign(new Error(error), { context: { status, json: async () => ({ error, ...extra }) } }) });
  const functions = { invoke: async (name, { body }) => {
    const d = db(), m = d.matches[body.match_id];
    if (!m || ![m.p1, m.p2].includes(uid)) return fnErr('sem_partida', 403);
    if (m.status !== 'playing') return fnErr('partida_encerrada', 409);
    const side = uid === m.p1 ? 'me' : 'op';
    const g = E.create({ seed: m.seed, me: { name: m.p1_name, ids: m.p1_deck }, op: { name: m.p2_name, ids: m.p2_deck } });
    d.moves[m.id].forEach(r => E[r.move.a](g, r.move.who, ...(r.move.args || [])));
    const toSave = []; let turnChanged = false;
    if (body.timeout) {
      const limit = (RULES.turnSeconds || 60) * 1000, since = Date.now() - Date.parse(m.turn_started);
      if (since < limit) return fnErr('cedo', 409, { wait: Math.ceil((limit - since) / 1000) });
      for (const w of E.waitingFor(g)) { const r = E.timeout(g, w); if (!r.ok) continue; toSave.push({ who: w, a: 'timeout', args: [] });
        if (r.events.some(e => e.t === 'turn' || e.t === 'first')) turnChanged = true; if (g.phase !== 'setup') break; }
      if (!toSave.length) return fnErr('cedo', 409, { wait: 1 });
    } else {
      if (body.move.who !== side) return fnErr('lado_errado', 403);
      const r = E[body.move.a](g, side, ...(body.move.args || []));
      if (!r.ok) return fnErr('jogada_invalida', 422, { why: r.why });
      toSave.push({ who: side, a: body.move.a, args: body.move.args || [] }); turnChanged = r.events.some(e => e.t === 'turn' || e.t === 'first');
    }
    const rows = toSave.map(mv => { const row = { match_id: m.id, n: d.moves[m.id].length, by: uid, move: mv }; d.moves[m.id].push(row); return row; });
    m.waiting_for = E.waitingFor(g); if (turnChanged) m.turn_started = new Date().toISOString();
    if (g.phase === 'over') { m.status = 'over'; m.winner = g.winner; }
    put(d); rows.forEach(row => emit({ table: 'match_moves', event: 'INSERT', row })); emit({ table: 'matches', event: 'UPDATE', row: m });
    return { data: { ok: true }, error: null };
  } };
  SB.rpc = rpc; SB.from = from; SB.channel = channel; SB.removeChannel = removeChannel;
  Object.defineProperty(SB, 'functions', { value: functions, configurable: true });
  ONLINE.user = { id: uid, email: uid + '@teste' }; S.name = name;
  return 'servidor simulado pronto para ' + name;
};
