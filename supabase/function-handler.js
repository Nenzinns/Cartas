/* ---------------- servidor: conferir e registrar uma jogada de partida online ----------------
   Recebe de um jogador logado:
   - { match_id, move: { who, a, args } }: uma jogada dele; ou
   - { match_id, timeout: true }: "o tempo acabou" (qualquer um dos dois pode avisar; o servidor confere o relógio).
   - { solo, moves: [{ a, args }] }: fim de uma partida contra o computador (só as jogadas do jogador, ver soloDone).
   Refaz a partida inteira com o mesmo motor do jogo (mesma semente e jogadas já registradas),
   confere se a jogada é válida e só então grava. Guarda também quem precisa agir agora e quando o turno
   começou (relógio de RULES.turnSeconds). Quando a partida acaba, marca o vencedor e dá a EXP dos dois. */
const MOVES_OK = ['place', 'playTerrain', 'useItem', 'attack', 'move', 'sacrifice', 'endTurn', 'concede'];   // sacrifice = Missão de sacrifício   // move = andar 1 casa (modo Tático)
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
var CARD = {};
E.setCards(id => CARD[id]);

// cartas: as originais (BASE_CARDS, cards-core) + as publicadas que estão nestes baralhos (inclusive originais editadas).
// Quem chama põe o resultado em CARD sem nenhum await até terminar de usar o motor: outro pedido pode trocar o CARD no meio.
async function loadCards(admin, ids) {
  const cards = { ...BASE_CARDS };
  if (ids.length) {
    const { data: rows, error } = await admin.from('cards').select('id, def').in('id', [...new Set(ids)]).not('def', 'is', null);
    if (error) throw new Error('A função não conseguiu ler as cartas: ' + error.message);
    (rows || []).forEach(r => { const d = normalizeDef(JSON.parse(JSON.stringify(r.def))); d.id = r.id; cards[r.id] = customToCard(d); });
  }
  return cards;
}

/* fim de uma partida contra o computador (supabase/batalha-servidor-2026-12.sql): refaz a partida com a semente e os baralhos
   guardados no começo. O jogador manda só as jogadas dele; as do oponente são decididas aqui, pelo mesmo robô da tela (tacTurn). */
const SOLO_MAX = 3000;
function soloPlay(b, moves) {
  const g = E.create({ seed: Number(b.seed), mode: 'tatico', me: { name: '', ids: b.deck }, op: { name: '', ids: b.op_deck } });
  const robot = () => { if (g.phase === 'main' && g.cur === 'op') for (const m of tacTurn(g, 'op')) E[m.a](g, 'op', ...m.args); };
  for (const m of moves) {
    if (m.a === 'concede') return { win: false };      // desistir vale a qualquer hora, até no turno do oponente
    robot();
    if (g.phase === 'over' || !E[m.a](g, 'me', ...(m.args || [])).ok) return null;
  }
  robot();
  return g.phase === 'over' ? { win: g.winner === 'me' } : null;
}
async function soloDone(admin, uid, id, moves) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id)) || !Array.isArray(moves) || moves.length > SOLO_MAX
    || moves.some(m => !m || !(m.a === 'timeout' || MOVES_OK.includes(m.a)) || !Array.isArray(m.args || []) || JSON.stringify(m).length > 500))
    return reply({ error: 'jogada_invalida', why: 'Jogada desconhecida' }, 400);
  const { data: b, error } = await admin.from('solo_battles').select('*').eq('id', id).eq('user_id', uid).maybeSingle();
  if (error) return reply({ error: 'servidor', why: error.message }, 500);
  if (!b) return reply({ error: 'batalha_trocada' }, 409);
  let win = !!(b.result && b.result.win);
  if (!b.result) {
    const cards = await loadCards(admin, [...b.deck, ...b.op_deck]);
    CARD = cards;
    let r = null; try { r = soloPlay(b, moves); } catch (e) { r = null; }
    if (!r) return reply({ error: 'batalha_nao_confere' }, 422);
    win = r.win;
  }
  const { data, error: dErr } = await admin.rpc('battle_done', { p_user: uid, p_id: id, p_win: win });
  if (dErr) { const k = (/batalha_\w+|tempo_esgotado/.exec(dErr.message) || [])[0]; return reply(k ? { error: k } : { error: 'servidor', why: dErr.message }, k ? 409 : 500); }
  return reply(data);
}

async function handle(req) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ error: 'metodo' }, 405);
  const admin = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: auth, error: authErr } = await admin.auth.getUser(jwt);
  if (authErr || !auth || !auth.user) return reply({ error: 'precisa_entrar' }, 401);
  const uid = auth.user.id;

  let body;
  try { body = await req.json(); } catch (e) { return reply({ error: 'jogada_invalida' }, 400); }
  if (body && body.solo) return soloDone(admin, uid, body.solo, body.moves);
  const { match_id, move, timeout, bot } = body || {};   // bot = só "jogue o turno do bot" (partida contra bot que começa pelo bot)
  if (!match_id || (!timeout && !bot && (!move || !MOVES_OK.includes(move.a) || !Array.isArray(move.args || []) || JSON.stringify(move).length > 2000)))
    return reply({ error: 'jogada_invalida', why: 'Jogada desconhecida' }, 400);

  const { data: m, error: mErr } = await admin.from('matches').select('*').eq('id', match_id).maybeSingle();
  if (mErr) return reply({ error: 'servidor', why: 'A função não conseguiu ler a partida: ' + mErr.message }, 500);
  if (!m) {
    // a partida existe para o jogador mas não para a função? então a função não está com a chave de serviço
    const asUser = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_ANON_KEY'), { auth: { persistSession: false }, global: { headers: { Authorization: 'Bearer ' + jwt } } });
    const { data: seen } = await asUser.from('matches').select('id').eq('id', match_id).maybeSingle();
    return reply({ error: 'sem_partida', why: seen ? 'A função não tem acesso de serviço ao banco (SUPABASE_SERVICE_ROLE_KEY).' : 'Partida não encontrada.' }, 403);
  }
  if (uid !== m.p1 && uid !== m.p2) return reply({ error: 'sem_partida', why: 'Você não está nesta partida.' }, 403);
  if (m.status !== 'playing') return reply({ error: 'partida_encerrada' }, 409);
  const side = uid === m.p1 ? 'me' : 'op';
  const botSide = m.bot_diff ? 'op' : null;   // contra bot: o jogador é sempre p1 ('me') e o bot é 'op'
  if (bot && !botSide) return reply({ error: 'jogada_invalida', why: 'Esta partida não tem bot' }, 400);
  if (!timeout && !bot && move.who !== side) return reply({ error: 'lado_errado' }, 403);

  // refaz a partida com as jogadas já registradas
  const { data: done, error: mvErr } = await admin.from('match_moves').select('n, move').eq('match_id', match_id).order('n');
  if (mvErr) return reply({ error: 'servidor', why: mvErr.message }, 500);
  const cards = await loadCards(admin, [...(m.p1_deck || []), ...(m.p2_deck || [])]);
  CARD = cards;   // daqui até gravar, nenhum await (ver loadCards)
  const g = E.create({ seed: Number(m.seed), mode: 'tatico',   // toda partida é no tabuleiro (modo Tático)
    me: { name: m.p1_name, ids: m.p1_deck || [] }, op: { name: m.p2_name, ids: m.p2_deck || [] } });
  for (const r of done || []) {
    const x = E[r.move.a] ? E[r.move.a](g, r.move.who, ...(r.move.args || [])) : { ok: false };
    if (!x.ok) {
      // a partida começou com regras antigas e não dá mais para refazer: só dá para desistir dela
      if (!timeout && move && move.a === 'concede') {
        const n = (done || []).length, now = new Date().toISOString();
        await admin.from('match_moves').insert({ match_id, n, by: uid, move: { who: side, a: 'concede', args: [] } });
        await admin.from('matches').update({ updated_at: now, waiting_for: [], status: 'over', winner: E.other(side) }).eq('id', match_id).eq('status', 'playing');
        await admin.rpc('pvp_reward', { p_match: match_id });
        return reply({ n, over: true, winner: E.other(side) });
      }
      return reply({ error: 'historico_invalido', n: r.n, why: 'Esta partida começou com regras antigas. Desista dela (menu → Desistir) e comece outra.' }, 409);
    }
  }

  // jogadas a gravar: a do jogador, ou "tempo esgotado" de quem estava devendo
  const toSave = [];
  let turnChanged = false;
  if (timeout) {
    const limit = (RULES.turnSeconds || 60) * 1000, since = Date.now() - new Date(m.turn_started || m.updated_at).getTime();
    if (since < limit) return reply({ error: 'cedo', wait: Math.ceil((limit - since) / 1000) }, 409);
    for (const w of E.waitingFor(g)) {
      const res = E.timeout(g, w);
      if (!res.ok) continue;
      toSave.push({ who: w, a: 'timeout', args: [] });
      if (res.events.some(e => e.t === 'turn' || e.t === 'first')) turnChanged = true;
      break;                                   // só quem está na vez
    }
    if (!toSave.length) return reply({ error: 'cedo', wait: 1 }, 409);
  } else if (!bot) {
    const res = E[move.a](g, side, ...(move.args || []));
    if (!res.ok) return reply({ error: 'jogada_invalida', why: res.why }, 422);
    toSave.push({ who: side, a: move.a, args: move.args || [] });
    turnChanged = res.events.some(e => e.t === 'turn' || e.t === 'first');
  }

  // contra bot: se agora é a vez dele, o servidor joga o turno inteiro dele (supabase/bot-ai.js)
  if (botSide && g.phase !== 'over' && E.waitingFor(g).includes(botSide)) {
    for (const mv of botTurn(g, botSide, m.bot_diff)) toSave.push(mv);
    turnChanged = true;
  }
  if (bot && !toSave.length) return reply({ n: (done || []).length - 1, over: g.phase === 'over' });

  // grava (se outra jogada entrou antes, o número já existe e o aparelho tenta de novo)
  let n = (done || []).length;
  for (const mv of toSave) {
    const { error: insErr } = await admin.from('match_moves').insert({ match_id, n, by: uid, move: mv });
    if (insErr) return /duplicate|23505/.test(String(insErr.code) + insErr.message)
      ? reply({ error: 'fora_de_ordem' }, 409)
      : reply({ error: 'servidor', why: 'A função não conseguiu gravar a jogada: ' + insErr.message }, 500);
    n++;
  }

  const now = new Date().toISOString(), upd = { updated_at: now, waiting_for: E.waitingFor(g) };
  if (turnChanged) upd.turn_started = now;       // o relógio recomeça quando o turno muda
  if (g.phase === 'over') {
    await admin.from('matches').update({ ...upd, status: 'over', winner: g.winner }).eq('id', match_id).eq('status', 'playing');
    await admin.rpc('pvp_reward', { p_match: match_id });
  } else {
    await admin.from('matches').update(upd).eq('id', match_id);
  }
  return reply({ n: n - 1, over: g.phase === 'over', winner: g.winner, turn_started: turnChanged ? now : m.turn_started });
}

Deno.serve(req => handle(req).catch(e => reply({ error: 'servidor', why: String((e && e.message) || e) }, 500)));
