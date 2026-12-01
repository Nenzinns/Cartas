/* ---------------- servidor: conferir e registrar uma jogada de partida online ----------------
   Recebe { match_id, move: { who, a, args } } de um jogador logado.
   Refaz a partida inteira com o mesmo motor do jogo (mesma semente e jogadas já registradas),
   confere se a nova jogada é válida para esse jogador e só então grava. Quando a partida acaba,
   marca o vencedor e dá a EXP dos dois (moedas de ouro ficam só para as missões). */
const MOVES_OK = ['place', 'unplace', 'ready', 'useItem', 'attack', 'endTurn', 'concede'];
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const BASE_CARDS = Object.fromEntries(CARDS.map(c => [c.id, c]));   // cartas de teste (já ajustadas pelo cards-core)
var CARD = {};
E.setCards(id => CARD[id]);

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
  const { match_id, move } = body || {};
  if (!match_id || !move || !MOVES_OK.includes(move.a) || !Array.isArray(move.args || []) || JSON.stringify(move).length > 2000)
    return reply({ error: 'jogada_invalida', why: 'Jogada desconhecida' }, 400);

  const { data: m } = await admin.from('matches').select('*').eq('id', match_id).maybeSingle();
  if (!m || (uid !== m.p1 && uid !== m.p2)) return reply({ error: 'sem_partida' }, 403);
  if (m.status !== 'playing') return reply({ error: 'partida_encerrada' }, 409);
  const side = uid === m.p1 ? 'me' : 'op';
  if (move.who !== side) return reply({ error: 'lado_errado' }, 403);

  // cartas: as de teste + as publicadas que estão nos baralhos desta partida
  CARD = { ...BASE_CARDS };
  const extra = [...new Set([...(m.p1_deck || []), ...(m.p2_deck || [])])].filter(id => !BASE_CARDS[id]);
  if (extra.length) {
    const { data: rows } = await admin.from('cards').select('id, def').in('id', extra).not('def', 'is', null);
    (rows || []).forEach(r => { const d = normalizeDef(JSON.parse(JSON.stringify(r.def))); d.id = r.id; CARD[r.id] = customToCard(d); });
  }

  // refaz a partida com as jogadas já registradas
  const { data: done, error: mvErr } = await admin.from('match_moves').select('n, move').eq('match_id', match_id).order('n');
  if (mvErr) return reply({ error: 'servidor', why: mvErr.message }, 500);
  const g = E.create({ seed: Number(m.seed), me: { name: m.p1_name, ids: m.p1_deck || [] }, op: { name: m.p2_name, ids: m.p2_deck || [] } });
  for (const r of done || []) {
    const x = E[r.move.a] ? E[r.move.a](g, r.move.who, ...(r.move.args || [])) : { ok: false };
    if (!x.ok) return reply({ error: 'historico_invalido', n: r.n }, 500);
  }

  // confere a jogada nova
  const args = move.args || [];
  const res = E[move.a](g, side, ...args);
  if (!res.ok) return reply({ error: 'jogada_invalida', why: res.why }, 422);

  // grava (se outra jogada entrou antes, o número já existe e o aparelho tenta de novo)
  const n = (done || []).length;
  const { error: insErr } = await admin.from('match_moves').insert({ match_id, n, by: uid, move: { who: side, a: move.a, args } });
  if (insErr) return reply({ error: 'fora_de_ordem' }, 409);

  const now = new Date().toISOString();
  if (g.phase === 'over') {
    await admin.from('matches').update({ status: 'over', winner: g.winner, updated_at: now }).eq('id', match_id).eq('status', 'playing');
    await admin.rpc('pvp_reward', { p_match: match_id });
  } else {
    await admin.from('matches').update({ updated_at: now }).eq('id', match_id);
  }
  return reply({ n, over: g.phase === 'over', winner: g.winner });
}

Deno.serve(req => handle(req).catch(e => reply({ error: 'servidor', why: String((e && e.message) || e) }, 500)));
