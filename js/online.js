/* =========================================================
   ONLINE (Supabase): conta e save na nuvem
   - Para jogar é preciso entrar com uma conta (tela de entrar logo depois do título).
   - O save vai para a tabela `saves` (ver supabase/schema.sql) e a economia para a `player`
     (supabase/economy.sql); tudo volta em qualquer aparelho em que você entrar.
   A URL e a chave "publishable" são públicas de propósito: a segurança vem das regras do banco
   (cada jogador só lê e altera o próprio save). Nunca coloque aqui a chave secreta.
   ========================================================= */
const SB_URL = 'https://xpxfylnvhvcqciopupdp.supabase.co';
const SB_KEY = 'sb_publishable_yY7KTxCps7jxI1V_l5W5Jw_xTWCPru8';
/* Login vencido ("JWT expired"): o Supabase renova o login sozinho, mas com o aparelho dormindo ou a aba
   em segundo plano a renovação pode atrasar. Se o servidor recusar o login (401), renova uma vez e repete o pedido. */
let jwtRenew = null;
const renewLogin = () => jwtRenew || (jwtRenew = SB.auth.refreshSession().finally(() => { jwtRenew = null; }));
async function sbFetch(input, init = {}) {
  const res = await fetch(input, init);
  const url = String(input && input.url || input);
  if (res.status !== 401 || url.includes('/auth/v1/') || !SB) return res;
  const txt = await res.clone().text().catch(() => '');
  if (!/jwt|token/i.test(txt)) return res;
  const { data } = await renewLogin().catch(() => ({ data: null }));
  const tok = data && data.session && data.session.access_token;
  if (!tok) return res;
  const h = new Headers(init.headers || (input && input.headers) || {});
  h.set('Authorization', 'Bearer ' + tok);
  return fetch(input, { ...init, headers: h });
}
const SB = window.supabase && window.supabase.createClient ? window.supabase.createClient(SB_URL, SB_KEY, { global: { fetch: sbFetch } }) : null;
// voltando para o jogo: retoma a renovação automática do login (ela para com a aba em segundo plano)
if (SB) document.addEventListener('visibilitychange', () => { if (document.hidden) SB.auth.stopAutoRefresh(); else SB.auth.startAutoRefresh(); });
const ONLINE = { user: null, acc: null, state: 'off', at: 0, timer: null, pending: false, cloudAt: undefined, last: '', busy: false, econ: false, dev: false };
const BACKUP_KEY = SAVE_KEY + '-antes-da-conta';

function accountLine() {
  if (!SB) return 'Sem conexão com o servidor';
  if (!ONLINE.user) return '';
  const st = { sync: 'salvando…', ok: 'salvo na nuvem', err: 'erro ao salvar (tentando de novo)' }[ONLINE.state] || 'conectado';
  return `${esc(accName())} · ${st}`;
}
// mensagens do Supabase em português
function errText(e) {
  const m = String((e && (e.message || e.error_description || e.code)) || e || '');
  if (/invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
  const CODES = { login_em_uso: 'Este login já está em uso. Escolha outro.', login_invalido: 'Login inválido: use 3 a 20 letras (sem acento), números, ponto, hífen ou _.',
    senha_curta: 'A senha precisa ter pelo menos 6 caracteres.', email_invalido: 'E-mail inválido.', email_em_uso: 'Este e-mail já tem conta. Use outro.',
    limite_familia: 'Limite de logins da família atingido.', nao_adulto: 'É preciso confirmar que tem 18 anos ou mais.', muitas_tentativas: 'Muitas tentativas erradas. Espere 10 minutos e tente de novo.',
    conta_vinculada: 'Um login da família não pode criar outros logins.', sem_login: 'Escolha o seu login primeiro (Menu → Conta).', sem_permissao: 'Você não pode mexer neste login.',
    nao_vinculada: 'Esta conta já é independente.', precisa_entrar: 'Entre na conta de novo.',
    controle_pais_friends: 'Amigos bloqueados pelo controle dos pais.', controle_pais_guild: 'Guilda bloqueada pelo controle dos pais.',
    controle_pais_trade: 'Trocas e Comunidade bloqueadas pelo controle dos pais.', controle_pais_pvp_queue: 'Partidas com desconhecidos bloqueadas pelo controle dos pais.',
    controle_pais_pvp: 'Partidas online bloqueadas pelo controle dos pais.', controle_pais_amigos: 'Este jogador só pode jogar online com amigos.',
    tempo_esgotado: 'O tempo de jogo de hoje acabou (controle dos pais).' };
  const code = Object.keys(CODES).find(k => m.includes(k)); if (code) return CODES[code];
  if (/database error saving new user/i.test(m)) return 'Este login já está em uso. Escolha outro.';
  if (/PGRST202|could not find the function.*(login|account)/i.test(m) || /Failed to send a request to the Edge Function|404/i.test(m)) return 'O servidor ainda não tem as contas da família (rode o supabase/family.sql e publique a função account).';
  if (/already registered|already exists/i.test(m)) return 'Este e-mail já tem conta. Use “Entrar”.';
  if (/password.*(6|characters|short)/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/email.*not.*confirmed/i.test(m)) return 'Confirme o seu e-mail (veja a caixa de entrada) e depois entre.';
  if (/invalid.*email|email.*invalid/i.test(m)) return 'E-mail inválido.';
  if (/rate limit|too many|only request this after/i.test(m)) return 'Muitas tentativas. Espere um pouco e tente de novo.';
  if (/PGRST205|42P01|relation .* does not exist|schema cache/i.test(m)) return 'O banco ainda não foi configurado (rode o supabase/schema.sql).';
  if (/failed to fetch|network/i.test(m)) return 'Sem internet ou servidor fora do ar.';
  return m || 'Algo deu errado.';
}
const withTimeout = (p, ms = 6000) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('network timeout')), ms))]);

/* ---------------- save na nuvem ----------------
   Cada aparelho lembra a versão da nuvem que conhece (cloudAt). Antes de enviar, confere se outro
   aparelho salvou depois: se sim, carrega o mais novo em vez de sobrescrever. Ao voltar para o jogo
   (trocar de aba/app), também busca o mais novo. E só envia quando algo mudou de verdade. */
/* Com a economia no servidor (supabase/economy.sql), essências, EXP, energia, coleção, missões etc. vêm da
   tabela `player` e só mudam pelas funções do servidor. O save da nuvem guarda só o resto (baralhos, foto, nome…)
   e as cópias das cartas do Editor (ids "u_…"), que ainda não existem no servidor. */
const ECON_KEYS = ['gold', 'exp', 'level', 'stamina', 'staminaTs', 'wonder', 'wonderTs', 'wonderOpen', 'stats', 'pstats', 'claimed', 'progress', 'giftDay', 'collection'];
// cartas do Editor que ainda não foram publicadas (só existem neste navegador)
const localCards = col => Object.fromEntries(Object.entries(col || {}).filter(([k]) => localOnly(k)));
function freeData() {
  if (!ONLINE.econ) return S;
  const o = { ...S }; ECON_KEYS.forEach(k => delete o[k]); o.collection = localCards(S.collection);
  return o;
}
const snap = () => JSON.stringify({ ...freeData(), savedAt: 0 });
function useCloud(row) {
  const d = row.data || {};
  if (!('gold' in d)) { // save só com a parte livre: mantém essências, coleção etc. que já estão aqui (o servidor manda os certos logo depois)
    const keep = Object.fromEntries(ECON_KEYS.map(k => [k, S[k]]));
    keep.collection = { ...(S.collection || {}), ...(d.collection || {}) };
    S = fixState({ ...d, ...keep });
  } else S = fixState(d);
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {}
  ONLINE.cloudAt = row.updated_at; ONLINE.last = snap(); ONLINE.state = 'ok'; ONLINE.at = Date.now();
}
const cloudRow = cols => withTimeout(SB.from('saves').select(cols).eq('user_id', ONLINE.user.id).maybeSingle());
// o progresso deste navegador volta ao começo (conta nova ou saindo da conta)
function freshLocal() {
  S = fixState({});
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {}
}
// traz o save da conta. Conta nova (ainda sem save) começa do zero: o progresso que está neste navegador
// é de outra conta (por exemplo, a conta principal que criou um login da Família), então não é enviado.
async function pullSave() {
  const { data, error } = await cloudRow('data, updated_at');
  if (error) throw error;
  if (!data) {
    try { localStorage.setItem(BACKUP_KEY, localStorage.getItem(SAVE_KEY) || ''); } catch (e) {}
    freshLocal(); ONLINE.cloudAt = null; await pushSave(); return 'up';
  }
  try { localStorage.setItem(BACKUP_KEY, localStorage.getItem(SAVE_KEY) || ''); } catch (e) {} // guarda o progresso local, por segurança
  useCloud(data);
  return 'down';
}
// a tela atual mostra o progresso novo (sem atrapalhar uma batalha ou o Editor)
function showCloud(msg) {
  if (typeof current !== 'undefined' && current !== 'battleScr' && current !== 'forgeEdit') rerender();
  if (msg) toast(msg);
}
async function pushSave() {
  if (!SB || !ONLINE.user) return;
  clearTimeout(ONLINE.timer); ONLINE.pending = false;
  if (ONLINE.cloudAt !== undefined && snap() === ONLINE.last) { ONLINE.state = 'ok'; return; } // nada mudou
  ONLINE.state = 'sync';
  try {
    // outro aparelho salvou depois da versão que este conhece? então o de lá é o mais novo
    const { data: cur, error: e1 } = await cloudRow('data, updated_at');
    if (e1) throw e1;
    if (cur && ONLINE.cloudAt !== undefined && cur.updated_at !== ONLINE.cloudAt) {
      useCloud(cur); if (ONLINE.econ) await econLoad(); showCloud('Progresso atualizado com o de outro aparelho.');
      return;
    }
    const { data, error } = await withTimeout(SB.from('saves')
      .upsert({ user_id: ONLINE.user.id, data: freeData(), updated_at: new Date().toISOString() }).select('updated_at').single());
    if (error) throw error;
    ONLINE.cloudAt = data.updated_at; ONLINE.last = snap(); ONLINE.state = 'ok'; ONLINE.at = Date.now();
  } catch (e) {
    ONLINE.state = 'err'; ONLINE.pending = true; ONLINE.timer = setTimeout(() => pushSave().catch(() => {}), 15000);
    throw e;
  }
}
// chamado pelo save(): junta várias mudanças seguidas num envio só
function cloudQueue() {
  if (!SB || !ONLINE.user) return;
  if (snap() === ONLINE.last) return; // nada mudou
  ONLINE.pending = true; clearTimeout(ONLINE.timer);
  ONLINE.timer = setTimeout(() => pushSave().catch(() => {}), 1500);
}
// voltou para o jogo: envia o pendente ou busca o mais novo da nuvem
async function cloudRefresh() {
  if (!SB || !ONLINE.user || ONLINE.busy) return;
  ONLINE.busy = true;
  try {
    if (ONLINE.pending) { await pushSave(); return; }
    const { data, error } = await cloudRow('updated_at');
    if (error || !data || data.updated_at === ONLINE.cloudAt) { if (ONLINE.econ && await econLoad()) showCloud(); return; }
    const full = await cloudRow('data, updated_at');
    if (full.data) { useCloud(full.data); if (ONLINE.econ) await econLoad(); showCloud('Progresso atualizado com o de outro aparelho.'); }
  } catch (e) { /* sem internet: tenta de novo na próxima vez */ }
  finally { ONLINE.busy = false; }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (ONLINE.pending) pushSave().catch(() => {}); }   // saindo: envia o que falta
  else cloudRefresh();                                                         // voltando: pega o mais novo
});
window.addEventListener('focus', () => cloudRefresh());

/* ---------------- economia no servidor ---------------- */
const econOn = () => !!(SB && ONLINE.user && ONLINE.econ);
// aplica o que o servidor devolveu (mantém as cartas do Editor, que são só deste navegador)
function applyEcon(st, levelToast) {
  if (!st) return;
  const lvl = S.level, mine = localCards(S.collection), prev = { ...(S.collection || {}) };
  ECON_KEYS.forEach(k => { if (k in st) S[k] = st[k]; });
  S.collection = { ...(st.collection || {}), ...mine };
  // numa ação (pacote, troca, compra…), as cartas que o jogador não tinha viram "novas" na Coleção
  if (levelToast && typeof markNew === 'function') markNew(Object.keys(S.collection).filter(id => S.collection[id] > 0 && !(prev[id] > 0)));
  S.stats = { packs: 0, wins: 0, battles: 0, wonder: 0, ...(S.stats || {}) };
  S.claimed = S.claimed || {}; S.progress = S.progress || {};
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {}
  if (levelToast && S.level > lvl) setTimeout(() => toast(`Subiu para o Nv. ${S.level}!`), 1200);
}
// estado da economia no servidor. Se o economy.sql ainda não foi rodado, o jogo segue com a economia local.
async function econLoad() {
  if (!SB || !ONLINE.user) return false;
  try {
    const { data, error } = await withTimeout(SB.rpc('game_state'), 8000);
    if (error) throw error;
    ONLINE.econ = true; applyEcon(data); return true;
  } catch (e) {
    // só o servidor sem a economia liga a economia local; uma falha de internet não (o que se ganhasse nela seria perdido depois)
    ONLINE.econ = !/PGRST202|does not exist|could not find the function/i.test(`${e && e.code} ${e && e.message}`);
    console.warn('economia no servidor indisponível:', e && e.message); return false;
  }
}
// chama uma função do servidor e aplica o estado que volta
async function econ(fn, args) {
  const { data, error } = await withTimeout(SB.rpc(fn, args || {}), 8000);
  if (error) throw error;
  if (data && data.state) applyEcon(data.state, true);
  return data;
}
function econErr(e) {
  const m = String((e && (e.message || e.code)) || e || '');
  if (/sem_cartas/.test(m)) return 'O jogo ainda não tem cartas para sortear.';
  if (/sem_escolha_energia/.test(m)) return 'Sem Escolhas do dia. Elas recarregam com o tempo.';
  if (/sem_energia/.test(m)) return 'Sem energia de pacote e sem essências suficientes.';
  if (/pacote_indisponivel/.test(m)) return 'Este pacote não está mais à venda.';
  if (/nivel_baixo/.test(m)) return 'Seu nível ainda é baixo para este baralho.';
  if (/sem_permissao/.test(m)) return 'Só contas de desenvolvedor podem fazer isso.';
  if (/missao_invalida/.test(m)) return 'Alguma missão está incompleta (tipo, contagem ou meta).';
  if (/conteudo_/.test(m)) return 'O servidor recusou o conteúdo (dados inválidos ou grandes demais).';
  if (/ja_resgatado/.test(m)) return 'Presente diário já resgatado hoje.';
  if (/ja_resgatada/.test(m)) return 'Esta missão já foi resgatada.';
  if (/missao_incompleta/.test(m)) return 'Esta missão ainda não está completa.';
  if (/baralho_/.test(m)) return pvpErr(e);
  if (/oponente_/.test(m)) return 'Este oponente ainda não está pronto para jogar.';
  if (/batalha_nao_confere/.test(m)) return 'O servidor não conseguiu confirmar esta partida: sem recompensa. Recarregue a página antes da próxima.';
  if (/batalha_trocada/.test(m)) return 'Você começou outra batalha depois desta: sem recompensa.';
  if (/batalha_invalida/.test(m)) return 'Batalha curta demais: sem recompensa.';
  if (/sem_escolha/.test(m)) return 'Esta Escolha do dia expirou. Tente de novo.';
  return errText(e);
}

/* ---------------- cartas oficiais (publicadas pelo Editor) ----------------
   Ficam na tabela `cards` do servidor (ver supabase/cards.sql). Todo jogador logado baixa ao abrir o jogo;
   elas entram nos pacotes do servidor, na coleção e na batalha. */
const OFFICIAL = new Map();   // id -> { def, active, updated_at }
function registerOfficial(r) {
  const d = normalizeDef(clone(r.def)); d.id = r.id;
  const c = customToCard(d);
  c.official = true; c.active = r.active;
  const k = CARDS.findIndex(x => x.id === r.id);
  if (k >= 0) CARDS[k] = c; else CARDS.push(c);
  CARD[r.id] = c;
}
async function loadOfficial() {
  if (!SB || !ONLINE.user) return;
  try {
    const { data, error } = await withTimeout(SB.from('cards').select('id, def, active, updated_at').not('def', 'is', null), 10000);
    if (error) throw error;
    OFFICIAL.clear();
    learnDefs((data || []).map(r => r.def));
    let stale = 0;
    (data || []).forEach(r => {
      OFFICIAL.set(r.id, r);
      // no aparelho do desenvolvedor, a cópia local da mesma carta (Editor) só vale se for mais nova que a do servidor;
      // se o servidor mudou a carta depois (ex.: balanceamento), a cópia local é trocada pela do servidor
      const k = BASE_CARDS[r.id] ? -1 : CUSTOM.findIndex(d => d.id === r.id);
      const old = k >= 0 && Date.parse(CUSTOM[k].updatedAt || 0) + 15 * 60000 < Date.parse(r.updated_at || 0);   // margem: relógio do aparelho
      // a cópia nova é a publicada: guarda a marca de publicada (senão o Editor mostraria "publique de novo")
      if (old) { const d = normalizeDef({ ...clone(r.def), id: r.id, updatedAt: r.updated_at }); d.pubKey = pubKey(d); d.pubAt = r.updated_at; CUSTOM[k] = d; stale++; }
      if (k < 0 || old) registerOfficial(r);
      else {
        const c = CARD[r.id]; if (c) { c.official = true; c.active = r.active; }
        // cópia local igual à do servidor mas sem a marca de publicada (ex.: trocada pela do servidor numa versão antiga do jogo)
        const L = CUSTOM[k];
        if (k >= 0 && !samePubKey(L.pubKey, pubKey(L)) && samePubKey(pubKey(L), pubKey(normalizeDef({ ...clone(r.def), id: r.id })))) { L.pubKey = pubKey(L); L.pubAt = r.updated_at; stale++; }
      }
    });
    if (stale) saveCustom();
  } catch (e) { console.warn('cartas oficiais indisponíveis:', e && e.message); }
}
// pacotes, progressão, missões e economia publicados pela Área do desenvolvedor (supabase/dev-content.sql)
async function loadContent() {
  if (!SB || !ONLINE.user) return;
  try {
    const { data, error } = await withTimeout(SB.from('content').select('key, value'), 8000);
    if (error) throw error;
    (data || []).forEach(r => applyContent(r.key, r.value));
  } catch (e) { console.warn('conteúdo do servidor indisponível:', e && e.message); }
}
async function loadDev() {
  ONLINE.dev = false;
  if (!SB || !ONLINE.user) return;
  try { const { data, error } = await withTimeout(SB.rpc('is_dev')); if (!error) ONLINE.dev = !!data; } catch (e) {}
}

/* ---------------- início ---------------- */
async function onlineReady() {
  if (!SB) return;
  try {
    const { data } = await withTimeout(SB.auth.getSession(), 4000);
    ONLINE.user = data && data.session ? data.session.user : null;
    if (ONLINE.user) { await accLoad(); await loadOfficial(); await loadContent(); renumberCards(); await pullSave(); await econLoad(); await loadDev(); await nameSync(); quickRemember(); seasonCheck(); }
  } catch (e) { ONLINE.state = 'err'; console.warn('online:', e); }
}

/* ---------------- entrar / criar conta (obrigatório para jogar) ----------------
   Entra-se com o e-mail ou com o login. A conta principal é criada com login, senha, e-mail e a confirmação
   de 18 anos. No Menu → Conta → Família ela cria logins (sem e-mail) para os filhos (supabase/family.sql e a
   função account). A conta principal pode emancipar um login da família: ele ganha e-mail e senha e vira uma conta
   independente. O próprio login da família não se emancipa. */
/* Login rápido: os perfis lembrados neste aparelho aparecem na tela de entrar e um toque já entra. Toda conta que entra
   neste aparelho fica lembrada (quickRemember); ao sair, o jogador escolhe se ela continua lembrada ou é esquecida. Guarda só a sessão do Supabase (refresh token), nunca a senha; cada token vale uma vez,
   então o guardado é sempre o último. Sem token (sessão vencida ou senha trocada), o perfil pede a senha. */
const QUICK_KEY = 'otcg_perfis', QUICK_MAX = 8;
const quickList = () => { try { const l = JSON.parse(localStorage.getItem(QUICK_KEY) || '[]'); return Array.isArray(l) ? l.filter(p => p && p.id) : []; } catch (e) { return []; } };
function quickSave(l) {
  try { localStorage.setItem(QUICK_KEY, JSON.stringify(l.slice(0, QUICK_MAX))); return true; } catch (e) { return false; }
}
const quickSet = (id, o) => quickSave(quickList().map(p => (p.id === id ? { ...p, ...o } : p)));
const quickDrop = id => quickSave(quickList().filter(p => p.id !== id));
// a sessão se renova sozinha (cerca de 1 vez por hora) e cada token só vale uma vez: o perfil lembrado acompanha a renovação.
// Sem isso, ele guardaria um token já usado, que não entra mais (e usá-lo de novo derruba a sessão no servidor).
if (SB) SB.auth.onAuthStateChange((ev, ses) => {
  if (!ses || !ses.refresh_token || !['SIGNED_IN', 'TOKEN_REFRESHED'].includes(ev)) return;
  const p = quickList().find(x => x.id === ses.user.id);
  if (p && p.rt !== ses.refresh_token) quickSet(p.id, { rt: ses.refresh_token });
});
// lembra neste aparelho a conta que acabou de entrar (ou que já estava aberta), com a sessão atual; vai para o topo da lista
async function quickRemember() {
  const id = ONLINE.user && ONLINE.user.id; if (!SB || !id) return;
  let ses = null; try { ses = (await withTimeout(SB.auth.getSession())).data.session; } catch (e) {}
  if (!ses || ses.user.id !== id) return;
  quickSave([{ id, name: S.name || accName(), login: accName(), avatar: S.avatar == null ? 0 : S.avatar, rt: ses.refresh_token }, ...quickList().filter(p => p.id !== id)]);
}
// encerra no servidor a sessão de um perfil esquecido (sem passar pelo login atual do jogo)
async function quickRevoke(rt) {
  if (!rt) return;
  const h = { apikey: SB_KEY, 'Content-Type': 'application/json' };
  try {
    const r = await (await fetch(SB_URL + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: h, body: JSON.stringify({ refresh_token: rt }) })).json();
    if (r.access_token) await fetch(SB_URL + '/auth/v1/logout?scope=local', { method: 'POST', headers: { ...h, Authorization: 'Bearer ' + r.access_token } });
  } catch (e) { /* sem internet: a sessão só deixa de existir neste aparelho */ }
}
const KID_DOMAIN = '@familia.opentcg.invalid';
const loginFormHTML = (msg = '', user = '') => `
    <input class="inp" id="accmail" type="text" value="${esc(user)}" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="E-mail ou login">
    <input class="inp" id="accpass" type="password" autocomplete="current-password" placeholder="Senha" style="margin-top:8px">
    <p class="acc-msg" id="accmsg" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
    <div class="login-btns"><button class="btn-next" data-act="accSignIn">Entrar</button><button class="pill" data-act="accSignUpForm">Criar conta</button></div>
    <button class="qk-back" data-act="accForgot">Esqueci a senha</button>
    ${isApp() ? '' : `<button class="app-get" data-act="install">${icon('download')} Instalar aplicativo</button>`}`;
const quickHTML = (l, msg = '') => `
    <div class="qk-list">${l.map(p => `<div class="qk"><button class="qk-go" data-act="quickIn" data-id="${esc(p.id)}"><span class="av-img">${avatarHTML(p.avatar)}</span><span class="qk-n"><b>${esc(p.name || p.login)}</b><small>${esc(p.login || '')}${p.rt ? '' : ' · pede a senha'}</small></span></button>
      <button class="qk-x" data-act="quickDel" data-id="${esc(p.id)}" aria-label="Esquecer ${esc(p.name || p.login)}">${icon('close')}</button></div>`).join('')}</div>
    <p class="acc-msg" id="accmsg" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
    <div class="login-btns"><button class="pill" data-act="quickOther">Entrar com outra conta</button><button class="pill" data-act="accSignUpForm">Criar conta</button></div>
    ${isApp() ? '' : `<button class="app-get" data-act="install">${icon('download')} Instalar aplicativo</button>`}`;
SCREENS.login = { nonav: true, render(p = {}) {
  const l = quickList(), quick = SB && l.length && !p.form;
  return `<div class="login-scr">
    ${logoHTML()}
    <div class="login-box">
      ${quick ? `<h3>Escolha um perfil</h3><p class="acc-note">Toque no seu perfil para entrar.</p>${quickHTML(l, p.msg || '')}`
        : SB ? `<h3>Entrar</h3><p class="acc-note">Entre com o seu e-mail ou login. Seu progresso fica salvo e volta em qualquer aparelho.</p>${loginFormHTML(p.msg || '', p.user || '')}${l.length ? '<button class="qk-back" data-act="quickBack">Voltar aos perfis</button>' : ''}`
        : `<h3>Sem conexão</h3><p class="acc-note">Não foi possível falar com o servidor. Verifique a internet e tente de novo.</p>
           <div class="login-btns"><button class="btn-next" onclick="location.reload()">Tentar de novo</button></div>`}
    </div>
    <div class="copy">© Jabuticaba</div>
  </div>`;
}};
// mensagem de erro/aviso no lugar certo (janela aberta, tela de entrar ou janela da conta)
function accSay(msg) {
  const m = $('#ov-msg') || $('#accmsg');
  if (m) { m.textContent = msg; m.hidden = !msg; } else accountModal(msg);
}
const val = id => (($('#' + id) || {}).value || '').trim();
const ckd = id => !!($('#' + id) || {}).checked;
const MOD_X = `<button class="mod-close" data-act="closeModal" aria-label="Fechar">${icon('close')}</button>`;
const msgP = (msg = '') => `<p class="acc-msg" id="ov-msg" ${msg ? '' : 'hidden'}>${esc(msg)}</p>`;
const LOGIN_HINT = '3 a 20 letras (sem acento), números, ponto, hífen ou _';
// campos de cadastro: login (ou travado), e-mail, senha, confirmar e 18 anos
const regFields = (lockLogin = '') => `
    ${lockLogin ? `<input class="inp" value="${esc(lockLogin)}" disabled aria-label="Login">`
      : `<input class="inp" id="rglogin" type="text" maxlength="20" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Login">
         <p class="acc-note small">${LOGIN_HINT}</p>`}
    <input class="inp" id="rgpass" type="password" autocomplete="new-password" placeholder="Senha (mínimo 6 caracteres)">
    <input class="inp" id="rgpass2" type="password" autocomplete="new-password" placeholder="Confirmar senha">
    <input class="inp" id="rgmail" type="email" autocomplete="email" placeholder="E-mail">
    <label class="acc-ck"><input type="checkbox" id="rgadult">Confirmo que tenho 18 anos ou mais</label>`;
// confere os campos de senha (e de e-mail e 18 anos, se houver); devolve a mensagem do problema
function regProblem(o = {}) {
  const p = ($('#rgpass') || {}).value || '', p2 = ($('#rgpass2') || {}).value || '';
  if (o.login !== undefined && !/^[A-Za-z0-9._-]{3,20}$/.test(o.login)) return 'Login inválido: ' + LOGIN_HINT + '.';
  if (p.length < 6) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (p !== p2) return 'As senhas não são iguais.';
  if ($('#rgmail') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val('rgmail'))) return 'E-mail inválido.';
  if ($('#rgadult') && !ckd('rgadult')) return 'Marque a confirmação de que você tem 18 anos ou mais.';
  return '';
}
function signUpModal(msg = '') {
  modal(`<div class="mod acc">${MOD_X}<h3>Criar conta</h3>
    <p class="acc-note">A conta principal é de um adulto. Depois, em Menu → Conta → Família, ela pode criar logins para os filhos.</p>
    <div class="acc-form">${regFields()}</div>${msgP(msg)}
    <div class="login-btns"><button class="btn-next" data-act="accSignUp">Criar conta</button><button class="pill" data-act="closeModal">Voltar</button></div></div>`);
}
/* esqueci a senha: o Supabase manda um e-mail com um link que volta para o jogo já com a conta aberta (evento
   PASSWORD_RECOVERY); aí o jogo pede a senha nova. Só a conta com e-mail recupera assim; o login da família pede
   à conta principal (Família → Senha). */
function forgotModal(msg = '', mail = '') {
  modal(`<div class="mod acc">${MOD_X}<h3>Esqueci a senha</h3>
    <p class="acc-note">Digite o e-mail da sua conta. Vamos mandar um link para você criar uma senha nova.</p>
    <p class="acc-note small">Login da família (sem e-mail)? Peça a senha nova para a conta principal, em Menu → Conta → Família.</p>
    <div class="acc-form"><input class="inp" id="fgmail" type="email" value="${esc(mail)}" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="E-mail"></div>${msgP(msg)}
    <div class="login-btns"><button class="btn-next" data-act="accForgotGo">Enviar link</button><button class="pill" data-act="closeModal">Voltar</button></div></div>`);
}
function newPassModal(msg = '') {
  modal(`<div class="mod acc">${MOD_X}<h3>Nova senha</h3>
    <p class="acc-note">Escolha a senha nova da sua conta.</p>
    <div class="acc-form"><input class="inp" id="rgpass" type="password" autocomplete="new-password" placeholder="Senha (mínimo 6 caracteres)">
    <input class="inp" id="rgpass2" type="password" autocomplete="new-password" placeholder="Confirmar senha"></div>${msgP(msg)}
    <div class="login-btns"><button class="btn-next" data-act="accNewPass">Salvar senha</button></div></div>`);
}
// voltou pelo link do e-mail: mostra a tela da senha nova assim que o jogo abrir (a abertura fecha as janelas)
if (SB) SB.auth.onAuthStateChange(ev => {
  if (ev !== 'PASSWORD_RECOVERY') return;
  ONLINE.recovery = true;
  if (typeof current !== 'undefined' && current) { ONLINE.recovery = false; setTimeout(() => newPassModal(), 0); }
});

/* ---------------- conta e Família ---------------- */
const isKidMail = m => String(m || '').toLowerCase().endsWith(KID_DOMAIN);
const accEmail = () => { const m = (ONLINE.user && ONLINE.user.email) || ''; return isKidMail(m) ? '' : m; };
const accName = () => (ONLINE.acc && ONLINE.acc.login) || accEmail();
// a minha conta no servidor (login, família); sem o family.sql no banco fica null e a Família some
async function accLoad() {
  ONLINE.acc = null;
  if (!SB || !ONLINE.user) return null;
  try { const { data, error } = await withTimeout(SB.rpc('account_me')); if (!error) ONLINE.acc = data; } catch (e) {}
  return ONLINE.acc;
}
// pedido para a função account (servidor); devolve a resposta ou lança o código do erro
async function accFn(body) {
  const { data, error } = await withTimeout(SB.functions.invoke('account', { body }), 15000);
  if (error) {
    let j = null; try { j = await error.context.json(); } catch (e) {}
    throw new Error((j && j.error) || error.message);
  }
  return data;
}
const ago = t => {
  if (!t) return 'nunca jogou';
  const m = (Date.now() - new Date(t)) / 60000;
  return m < 3 ? 'online agora' : m < 60 ? `há ${Math.round(m)} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} dia(s)`;
};
function accountModal(msg = '') {
  const A = ONLINE.acc;
  let fam = '';
  if (A && !A.login) fam = `<div class="acc-sec"><h4>Escolha o seu login</h4>
      <p class="acc-note small">Com ele você também entra no jogo (no lugar do e-mail). ${LOGIN_HINT}.</p>
      <input class="inp" id="rglogin" type="text" maxlength="20" autocapitalize="none" spellcheck="false" placeholder="Login">
      <label class="acc-ck"><input type="checkbox" id="rgadult">Confirmo que tenho 18 anos ou mais</label>
      <button class="pill" data-act="accSetLogin">Salvar login</button></div>`;
  else if (A && A.kid) fam = `<div class="acc-sec"><p class="acc-note">Login da família de <b>${esc(A.parent_login || '')}</b>.
      Senha, emancipação e exclusão deste login ficam com a conta principal.</p>
      ${A.controls && A.controls.minutes ? `<p class="acc-note small">Tempo de jogo hoje: ${fmtMin(A.today || 0)} de ${fmtMin(A.controls.minutes)}.</p>` : ''}</div>`;
  else if (A) fam = `<button class="acc-fam" data-act="accFamily">${icon('user')}<span><b>Família</b><small>Logins para os filhos · ${A.kids.length}/${A.max}</small></span></button>`;
  modal(`<div class="mod acc">${MOD_X}<h3>Conta</h3>
    <p class="acc-mail">${esc(accName())}</p>
    ${A && A.login && accEmail() ? `<p class="acc-sub">${esc(accEmail())}</p>` : ''}
    <p class="acc-st">${accountLine().split(' · ').slice(1).join(' · ')}${ONLINE.at ? ` · ${new Date(ONLINE.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}</p>
    <p class="acc-note">Seu progresso (coleção, essências, baralhos, foto e missões) é salvo na nuvem e volta em qualquer aparelho em que você entrar com esta conta.</p>
    ${fam}${msgP(msg)}
    <div class="mod-foot"><button class="pill" data-act="accSync">Salvar agora</button><button class="pill" style="background:#ff5a7a;color:#fff" data-act="accSignOut">Sair da conta</button></div></div>`);
}
function familyModal(msg = '') {
  const A = ONLINE.acc || { kids: [], max: 20 };
  const full = A.kids.length >= A.max;
  const list = A.kids.length ? A.kids.map(k => `<div class="fam-row">
      <div class="fam-who"><b>${esc(k.login)}</b><small>${k.name ? esc(k.name) + ' · ' : ''}Nv. ${k.level || 1} · ${ago(k.seen)} · hoje ${fmtMin(k.today || 0)}${k.controls && k.controls.minutes ? ' de ' + fmtMin(k.controls.minutes) : ''}</small></div>
      <div class="fam-btns"><button class="pill sm" data-act="famCtl" data-id="${k.id}">Controles</button><button class="pill sm" data-act="famPass" data-id="${k.id}">Senha</button><button class="pill sm" data-act="accEmancipate" data-id="${k.id}">Emancipar</button><button class="pill sm" style="background:#ff5a7a;color:#fff" data-act="famDel" data-id="${k.id}">Apagar</button></div></div>`).join('')
    : `<p class="acc-note">Nenhum login criado ainda.</p>`;
  const add = !A.adult ? `<div class="acc-sec"><p class="acc-note">Para criar logins para os filhos, confirme que você é adulto.</p>
      <label class="acc-ck"><input type="checkbox" id="rgadult">Confirmo que tenho 18 anos ou mais</label>
      <button class="pill" data-act="accSetLogin">Confirmar</button></div>`
    : full ? `<p class="acc-note">Limite de ${A.max} logins atingido.</p>`
    : `<div class="acc-sec"><h4>Novo login</h4>
      <input class="inp" id="rglogin" type="text" maxlength="20" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Login">
      <p class="acc-note small">${LOGIN_HINT}</p>
      <input class="inp" id="rgpass" type="password" autocomplete="new-password" placeholder="Senha (mínimo 6 caracteres)">
      <input class="inp" id="rgpass2" type="password" autocomplete="new-password" placeholder="Confirmar senha">
      <button class="btn-next" data-act="famAdd">Criar login</button></div>`;
  modal(`<div class="mod acc">${MOD_X}<h3>Família</h3>
    <p class="acc-note">Logins para os filhos: cada um tem a própria coleção, baralhos e progresso, e entra no jogo com login e senha (sem e-mail). ${A.kids.length}/${A.max}</p>
    <div class="fam-list">${list}</div>${add}${msgP(msg)}
    <div class="mod-foot"><button class="pill" data-act="account">Voltar</button></div></div>`);
}
const kidOf = id => ((ONLINE.acc && ONLINE.acc.kids) || []).find(k => k.id === id);
// só a conta principal emancipa um dos seus logins
function emancipateModal(kid, msg = '') {
  if (!kid) return;
  const login = kid.login;
  modal(`<div class="mod acc">${MOD_X}<h3>Emancipar conta</h3>
    <p class="acc-note">O login <b>${esc(login)}</b> ganha e-mail e senha próprios e deixa de ser ligado a esta conta. A coleção e o progresso continuam com ele.</p>
    <div class="acc-form">${regFields(login)}</div>${msgP(msg)}
    <div class="login-btns"><button class="btn-next" data-act="accEmancipateGo" data-id="${kid.id}">Emancipar</button><button class="pill" data-act="accFamily">Voltar</button></div></div>`);
}

async function afterLogin(user, isNew) {
  ONLINE.user = user;
  try { SB.auth.startAutoRefresh(); } catch (e) {}   // "Lembrar e sair" para a renovação: volta ao entrar
  await accLoad();
  await loadOfficial();
  await loadContent();
  await pullSave();
  await econLoad();
  await loadDev();
  await nameSync();
  quickRemember();
  closeModal(); go('home');
  seasonCheck();
  toast(isNew ? 'Conta criada! Bem-vindo ao Open TCG.' : `Bem-vindo de volta${ONLINE.acc && ONLINE.acc.login ? ', ' + ONLINE.acc.login : ''}!`);
}
// botão ocupado enquanto espera o servidor (evita clicar duas vezes)
async function busy(btn, fn) {
  if (btn) { if (btn.disabled) return; btn.disabled = true; }
  try { await fn(); } finally { if (btn && btn.isConnected) btn.disabled = false; }
}
Object.assign(ACT, {
  account: () => accountModal(),
  accSignIn: async (d, el) => busy(el, async () => {
    const id = val('accmail'), password = ($('#accpass') || {}).value || '';
    if (!id || !password) { accSay('Preencha o e-mail (ou login) e a senha.'); return; }
    accSay('Entrando…');
    try {
      let email = id;
      if (!id.includes('@')) {
        const { data, error } = await withTimeout(SB.rpc('login_email', { p_login: id, p_pass: password }));
        if (error) throw error;
        if (!data) { accSay('Login ou senha incorretos.'); return; }
        email = data;
      }
      const { data, error } = await withTimeout(SB.auth.signInWithPassword({ email, password }));
      if (error) throw error;
      await afterLogin(data.user, false);
    } catch (e) { accSay(errText(e)); }
  }),
  accSignUpForm: () => signUpModal(),
  accForgot: () => { const id = val('accmail'); forgotModal('', id.includes('@') ? id : ''); },
  accForgotGo: async (d, el) => busy(el, async () => {
    const email = val('fgmail').toLowerCase();
    if (!email.includes('@')) { accSay('Digite o e-mail da conta (não o login).'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { accSay('E-mail inválido.'); return; }
    if (isKidMail(email)) { accSay('Login da família: peça a senha nova para a conta principal.'); return; }
    accSay('Enviando…');
    try {
      const { error } = await withTimeout(SB.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }), 15000);
      if (error) throw error;
      forgotModal(`Pronto! Se existir uma conta com ${email}, o link chega em alguns minutos. Veja também a caixa de spam.`, email);
    } catch (e) { accSay(errText(e)); }
  }),
  accNewPass: async (d, el) => busy(el, async () => {
    const why = regProblem(); if (why) { accSay(why); return; }
    accSay('Salvando…');
    try {
      const { error } = await withTimeout(SB.auth.updateUser({ password: $('#rgpass').value }), 15000);
      if (error) throw error;
      closeModal(); toast('Senha trocada!');
    } catch (e) { accSay(errText(e)); }
  }),
  accSignUp: async (d, el) => busy(el, async () => {
    const login = val('rglogin'), why = regProblem({ login });
    if (why) { accSay(why); return; }
    accSay('Criando conta…');
    try {
      const { data: free, error: e1 } = await withTimeout(SB.rpc('login_free', { p_login: login }));
      if (e1) throw e1;
      if (free === 'em_uso') { accSay('Este login já está em uso. Escolha outro.'); return; }
      if (free !== 'ok') { accSay('Login inválido: ' + LOGIN_HINT + '.'); return; }
      const { data, error } = await withTimeout(SB.auth.signUp({ email: val('rgmail'), password: $('#rgpass').value, options: { data: { login, adult: true } } }));
      if (error) throw error;
      if (!data.session) { closeModal(); accSay('Conta criada! Confirme o seu e-mail (veja a caixa de entrada) e depois entre com o e-mail ou o login.'); return; }
      await afterLogin(data.user, true);
    } catch (e) { accSay(errText(e)); }
  }),
  accSetLogin: async (d, el) => busy(el, async () => {
    const A = ONLINE.acc || {}, login = A.login ? '' : val('rglogin');
    if (!A.login && !/^[A-Za-z0-9._-]{3,20}$/.test(login)) { accSay('Login inválido: ' + LOGIN_HINT + '.'); return; }
    if (A.login && !ckd('rgadult')) { accSay('Marque a confirmação de que você tem 18 anos ou mais.'); return; }
    try {
      const { data, error } = await withTimeout(SB.rpc('account_set_login', { p_login: login, p_adult: ckd('rgadult') }));
      if (error) throw error;
      ONLINE.acc = data;
      if (A.login) familyModal('Pronto! Agora você pode criar logins.'); else accountModal('Login salvo.');
    } catch (e) { accSay(errText(e)); }
  }),
  accFamily: async () => { familyModal(); await accLoad(); if ($('.fam-list')) familyModal(); },
  famAdd: async (d, el) => busy(el, async () => {
    const login = val('rglogin'), why = regProblem({ login });
    if (why) { accSay(why); return; }
    accSay('Criando login…');
    try {
      await accFn({ action: 'kid_create', login, password: $('#rgpass').value });
      await accLoad(); familyModal(`Login “${login}” criado. Ele entra no jogo com este login e a senha.`);
    } catch (e) { accSay(errText(e)); }
  }),
  famPass: (d) => {
    const k = kidOf(d.id); if (!k) return;
    modal(`<div class="mod acc">${MOD_X}<h3>Nova senha</h3><p class="acc-note">Nova senha para o login <b>${esc(k.login)}</b>.</p>
      <div class="acc-form"><input class="inp" id="rgpass" type="password" autocomplete="new-password" placeholder="Senha (mínimo 6 caracteres)">
      <input class="inp" id="rgpass2" type="password" autocomplete="new-password" placeholder="Confirmar senha"></div>${msgP()}
      <div class="login-btns"><button class="btn-next" data-act="famPassGo" data-id="${k.id}">Trocar senha</button><button class="pill" data-act="accFamily">Voltar</button></div></div>`);
  },
  famPassGo: async (d, el) => busy(el, async () => {
    const why = regProblem(); if (why) { accSay(why); return; }
    try { await accFn({ action: 'kid_password', kid: d.id, password: $('#rgpass').value }); familyModal('Senha trocada.'); }
    catch (e) { accSay(errText(e)); }
  }),
  famDel: (d) => {
    const k = kidOf(d.id); if (!k) return;
    modal(`<div class="mod acc">${MOD_X}<h3>Apagar login</h3>
      <p class="acc-note">Apagar o login <b>${esc(k.login)}</b>? A coleção, os baralhos e todo o progresso dele serão apagados. <b>Não dá para desfazer.</b></p>${msgP()}
      <div class="login-btns"><button class="btn-next" style="background:#ff5a7a;color:#fff;border-color:#ff5a7a" data-act="famDelGo" data-id="${k.id}">Apagar</button><button class="pill" data-act="accFamily">Cancelar</button></div></div>`);
  },
  famDelGo: async (d, el) => busy(el, async () => {
    try { await accFn({ action: 'kid_delete', kid: d.id }); await accLoad(); familyModal('Login apagado.'); }
    catch (e) { accSay(errText(e)); }
  }),
  accEmancipate: (d) => emancipateModal(kidOf(d.id)),
  accEmancipateGo: async (d, el) => busy(el, async () => {
    const why = regProblem(); if (why) { accSay(why); return; }
    const kid = d.id, email = val('rgmail').toLowerCase(), password = $('#rgpass').value;
    accSay('Emancipando…');
    try {
      const r = await accFn({ action: 'emancipate', kid, email, password, adult: true });
      await accLoad(); familyModal(`O login “${r.login}” agora é uma conta independente (${email}).`);
    } catch (e) { accSay(errText(e)); }
  }),
  accSync: async () => {
    try { ONLINE.last = ''; await pushSave(); accountModal(ONLINE.state === 'ok' ? 'Progresso salvo na nuvem.' : ''); } catch (e) { accountModal(errText(e)); }
  },
  // sair: lembrar o perfil neste aparelho (login rápido) ou esquecer
  accSignOut: () => {
    const A = ONLINE.acc, kids = A && !A.kid && A.kids && A.kids.length;
    modal(`<div class="mod acc">${MOD_X}<h3>Sair da conta</h3>
      <p class="acc-note">Quer lembrar este perfil? Na próxima vez é só tocar nele para entrar, sem senha.</p>
      <p class="acc-note small">${kids ? 'Seus filhos usam este aparelho? Então saia sem lembrar: com o perfil lembrado, qualquer um entra na sua conta.' : 'Use só em aparelho seu: com o perfil lembrado, quem tocar nele entra na conta.'}</p>${msgP()}
      <div class="login-btns"><button class="btn-next" data-act="accOut" data-keep="1">Lembrar e sair</button><button class="pill" data-act="accOut">Sair sem lembrar</button><button class="pill" data-act="closeModal">Cancelar</button></div></div>`);
  },
  accOut: async (d, el) => busy(el, async () => {
    try { if (ONLINE.pending) await pushSave(); } catch (e) {}
    const id = ONLINE.user && ONLINE.user.id; let kept = false;
    if (d.keep && id) {
      let ses = null; try { ses = (await withTimeout(SB.auth.getSession())).data.session; } catch (e) {}
      if (ses && ses.user.id === id) kept = quickSave([{ id, name: S.name || accName(), login: accName(), avatar: S.avatar == null ? 0 : S.avatar, rt: ses.refresh_token }, ...quickList().filter(p => p.id !== id)]);
      if (!kept) { accSay('Não foi possível lembrar o perfil agora. Confira a internet ou saia sem lembrar.'); return; }
      // tira a sessão só daqui (do armazenamento e da memória, e para a renovação automática): signOut a encerraria no
      // servidor e o perfil lembrado deixaria de entrar. Sem isso, a renovação gravava a sessão de volta e a conta reabria sozinha
      try { SB.auth.stopAutoRefresh(); } catch (e) {}
      try { await SB.auth._removeSession(); } catch (e) {}
      localStorage.removeItem(SB.auth.storageKey); try { SB.realtime.setAuth(SB_KEY); } catch (e) {}
    } else {
      if (id) quickDrop(id);
      try { await SB.auth.signOut({ scope: 'local' }); } catch (e) {}   // só neste aparelho: nos outros a conta continua aberta
    }
    ONLINE.user = null; ONLINE.acc = null; freshLocal(); ONLINE.state = 'off'; ONLINE.econ = false; ONLINE.dev = false; ONLINE.cloudAt = undefined; ONLINE.last = '';
    closeModal(); go('login'); toast(kept ? 'Você saiu. Seu perfil ficou lembrado.' : 'Você saiu da conta.');
  }),
  quickOther: () => go('login', { form: true }),
  quickBack: () => go('login'),
  quickIn: async (d, el) => busy(el, async () => {
    const p = quickList().find(x => x.id === d.id); if (!p || ONLINE.entering) return;
    const ask = msg => go('login', { form: true, user: p.login, msg });
    ONLINE.entering = true; accSay('Entrando…');
    try {
      let ses = (await withTimeout(SB.auth.getSession())).data.session;   // a sessão dele já está aberta neste aparelho?
      if (!ses || ses.user.id !== p.id) {
        if (!p.rt) { ask('Digite a senha para entrar neste perfil.'); return; }
        const { data, error } = await withTimeout(SB.auth.refreshSession({ refresh_token: p.rt }).then(r => { if (r.data && r.data.session) quickSet(p.id, { rt: r.data.session.refresh_token }); return r; }), 15000);
        if (error) {
          if (!(error.status >= 400 && error.status < 429)) throw error;   // sem internet ou servidor ocupado: o perfil continua valendo
          quickSet(p.id, { rt: '' }); ask('O login deste perfil venceu. Digite a senha para entrar de novo.'); return;
        }
        ses = data.session;
      }
      await afterLogin(ses.user, false);
    } catch (e) { accSay(errText(e)); } finally { ONLINE.entering = false; }
  }),
  quickDel: d => { const p = quickList().find(x => x.id === d.id); if (!p) return;
    modal(`<div class="mod acc">${MOD_X}<h3>Esquecer perfil</h3><p class="acc-note">Tirar <b>${esc(p.name || p.login)}</b> deste aparelho? A conta e o progresso continuam; para entrar de novo será preciso a senha.</p>
      <div class="login-btns"><button class="btn-next" data-act="quickDelGo" data-id="${esc(p.id)}">Esquecer</button><button class="pill" data-act="closeModal">Cancelar</button></div></div>`); },
  quickDelGo: d => { const p = quickList().find(x => x.id === d.id); quickDrop(d.id); closeModal(); go('login'); if (p) quickRevoke(p.rt); },
});

// Enter no e-mail ou na senha também entra (antes só o botão)
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target || !['accmail', 'accpass'].includes(e.target.id)) return;
  const b = document.querySelector('[data-act="accSignIn"]'); if (b) { e.preventDefault(); b.click(); }
});

/* ---------------- controle parental ----------------
   A conta principal escolhe, para cada login da família (Família → Controles): partidas online, amigos, guilda,
   trocas, nome e foto, tempo por dia e horário. O servidor confere tudo (supabase/family.sql); aqui só as telas e a
   tela de "tempo esgotado", que o jogo confere a cada minuto. */
const fmtMin = m => m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}` : `${m} min`;
const CTL_DEF = { pvp: 'friends', friends: true, guild: true, trade: true, rename: true, minutes: 0, hour_from: null, hour_to: null };
const CTL_MINUTES = [0, 30, 60, 90, 120, 180, 240];
const hourOpts = sel => Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${sel === h ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('');
function controlsModal(kid, msg = '') {
  if (!kid) return;
  const c = { ...CTL_DEF, ...(kid.controls || {}) }, anyHour = c.hour_from == null || c.hour_to == null;
  const sw = (k, t, sub) => `<label class="ctl-sw"><span><b>${t}</b><small>${sub}</small></span><input type="checkbox" id="ctl-${k}" ${c[k] ? 'checked' : ''}></label>`;
  modal(`<div class="mod acc">${MOD_X}<h3>Controles</h3>
    <p class="acc-note">Login <b>${esc(kid.login)}</b> · jogou hoje ${fmtMin(kid.today || 0)}. Vale na hora, em qualquer aparelho.</p>
    <div class="ctl">
      <div class="ctl-row"><span><b>Partidas online</b><small>Batalha Solo e pacotes continuam liberados</small></span>
        <select class="inp" id="ctl-pvp">${[['all', 'Liberadas'], ['friends', 'Só com amigos'], ['off', 'Bloqueadas']].map(([v, t]) => `<option value="${v}" ${c.pvp === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      ${sw('friends', 'Amigos', 'Adicionar e aceitar amigos')}
      ${sw('guild', 'Guilda e mural', 'Entrar numa guilda e escrever recados')}
      ${sw('trade', 'Trocas e Comunidade', 'Trocar cartas e comprar ou anunciar na Comunidade')}
      ${sw('rename', 'Nome e foto', 'Mudar o nome e a foto do perfil')}
      <div class="ctl-row"><span><b>Tempo por dia</b><small>Acabou, o jogo fecha até o dia seguinte</small></span>
        <select class="inp" id="ctl-minutes">${CTL_MINUTES.map(m => `<option value="${m}" ${c.minutes === m ? 'selected' : ''}>${m ? fmtMin(m) : 'Sem limite'}</option>`).join('')}${CTL_MINUTES.includes(c.minutes) ? '' : `<option value="${c.minutes}" selected>${fmtMin(c.minutes)}</option>`}</select></div>
      <div class="ctl-row ctl-hours"><span><b>Horário</b><small>Horário de Brasília</small></span>
        <label class="acc-ck"><input type="checkbox" id="ctl-anyhour" ${anyHour ? 'checked' : ''}>Qualquer horário</label>
        <div class="ctl-h" ${anyHour ? 'hidden' : ''}>das <select class="inp" id="ctl-from">${hourOpts(c.hour_from ?? 8)}</select> às <select class="inp" id="ctl-to">${hourOpts(c.hour_to ?? 20)}</select></div></div>
    </div>${msgP(msg)}
    <div class="login-btns"><button class="btn-next" data-act="famCtlSave" data-id="${kid.id}">Salvar</button><button class="pill" data-act="accFamily">Voltar</button></div></div>`);
}
document.addEventListener('change', e => {
  if (e.target.id === 'ctl-anyhour') { const h = $('.ctl-h'); if (h) h.hidden = e.target.checked; }
});
// regras do login da família que está jogando (nulo = sem controle)
const kidCtl = () => (ONLINE.acc && ONLINE.acc.kid && { ...CTL_DEF, ...(ONLINE.acc.controls || {}) }) || null;
const kidNo = k => { const c = kidCtl(); return !!c && !c[k]; };
const RENAME_MSG = 'Nome e foto bloqueados pelo controle dos pais.';
const BLOCK_TXT = {
  tempo: c => `O tempo de jogo de hoje (${fmtMin(c.minutes)}) acabou. Volte amanhã!`,
  horario: c => `Agora não é horário de jogar. O horário combinado é das ${String(c.hour_from).padStart(2, '0')}:00 às ${String(c.hour_to).padStart(2, '0')}:00.`,
};
SCREENS.kidLock = { nonav: true, render() {
  const c = kidCtl() || CTL_DEF, b = (ONLINE.acc && ONLINE.acc.block) || 'tempo';
  return `<div class="login-scr">${logoHTML()}
    <div class="login-box"><h3>${b === 'horario' ? 'Fora do horário' : 'Tempo esgotado'}</h3>
      <p class="acc-note">${esc((BLOCK_TXT[b] || BLOCK_TXT.tempo)(c))}</p>
      <p class="acc-note small">Regra combinada com ${esc((ONLINE.acc && ONLINE.acc.parent_login) || 'a conta principal')} (controle dos pais).</p>
      <div class="login-btns"><button class="btn-next" data-act="kidRecheck">Conferir de novo</button><button class="pill" data-act="accSignOut">Sair da conta</button></div></div>
    <div class="copy">© Jabuticaba</div></div>`;
}};
// confere o bloqueio (não interrompe uma batalha no meio: espera ela acabar)
async function kidGuard(reload) {
  if (!ONLINE.user || !ONLINE.acc || !ONLINE.acc.kid) return;
  if (reload) await accLoad();
  if (!ONLINE.acc) return;
  if (ONLINE.acc.block) { if (current !== 'kidLock' && current !== 'battleScr' && current !== 'title') { closeModal(); go('kidLock'); } }
  else if (current === 'kidLock') go('home');
}
setInterval(() => kidGuard(true).catch(() => {}), 60000);
const goBase = go;
go = (name, params) => {
  const r = (name !== 'kidLock' && name !== 'login' && name !== 'title' && ONLINE.acc && ONLINE.acc.kid && ONLINE.acc.block) ? goBase('kidLock') : goBase(name, params);
  if (ONLINE.recovery) { ONLINE.recovery = false; newPassModal(); }   // voltou pelo link de "esqueci a senha"
  return r;
};
/* nome de perfil único (supabase/nomes-unicos-2026-12.sql): ao entrar, o servidor dá o nome a quem ainda não tem
   (pelo e-mail; login da Família, pelo login) e o jogo passa a usar o nome do servidor; no Perfil, um nome em uso é recusado */
async function nameSync() {
  if (!SB || !ONLINE.user) return;
  try { const { data, error } = await withTimeout(SB.rpc('name_mine')); if (!error && data && data !== S.name) { S.name = data; save(); } } catch (e) {}
}
/* temporada do Ranking (supabase/ranking-premios-2026-12.sql): ao entrar, o servidor fecha a temporada se ela acabou e
   devolve o prêmio da faixa que o jogador ainda não viu (já entregue na conta); o jogo mostra um aviso */
// cartas que saíram dos pacotes de um prêmio (já estão na coleção)
const prizeCardsHTML = ids => (ids.length ? `<div class="prize-cards">${ids.map(id => `<div class="pc-cell">${cardHTML(CARD[id], 'sc')}</div>`).join('')}</div>` : '');
const packNameOf = id => ((PACKS.find(p => p.id === id) || {}).name || 'Pacote');
async function seasonCheck() {
  if (!SB || !ONLINE.user) return;
  let r; try { r = await econ('season_check'); } catch (e) { return; }
  const aw = (r && r.awards) || []; if (!aw.length) return;
  const a = aw[aw.length - 1], t = TIERS.find(x => x[0] === a.tier) || TIERS[TIERS.length - 1];
  const prize = [a.gold ? `${icon('essencia')} <b>${a.gold}</b> essências` : '', a.pack && a.n ? `${icon('gift')} <b>${a.n}</b> ${a.n > 1 ? 'pacotes' : 'pacote'} ${esc(packNameOf(a.pack))}` : ''].filter(Boolean);
  const ids = (a.cards || []).filter(id => CARD[id]);
  if (ids.length && typeof markNew === 'function') markNew(ids);
  modal(`<div class="mod season-mod">${MOD_X}<h3>Fim da temporada!</h3>
    ${hexHTML(t, a.pos, 1.1)}
    <p style="text-align:center">Você terminou em <b>${a.pos}º lugar</b> com ${a.rating} pontos, na faixa</p>
    <p style="text-align:center"><span class="rk-tier${t === TIERS[0] ? ' cor' : ''}" style="--tc:${t[1]};font-size:15px;padding:3px 14px">${esc(a.tier)}</span></p>
    <p class="acc-note">A medalha da temporada está nas Conquistas do seu perfil.</p>
    ${prize.length ? `<p class="season-prize">Prêmio: ${prize.join(' + ')}</p>${prizeCardsHTML(ids)}<p class="acc-note">Já está na sua conta.</p>` : ''}
    <p class="acc-note">Os pontos do Ranking voltaram a 0. Boa sorte na nova temporada!</p>
    <div class="mod-foot"><button class="btn-next" data-act="closeModal">Continuar</button></div></div>`);
}
const saveNameLocal = ACT.saveName;
ACT.saveName = async (d, el) => {
  const v = (($('#pname') || {}).value || '').trim(); if (!v || v === S.name) { closeModal(); return; }
  if (!SB || !ONLINE.user) return saveNameLocal(d, el);
  const say = m => { let p = $('#pnamemsg'); if (!p) { p = document.createElement('p'); p.id = 'pnamemsg'; p.className = 'acc-msg'; $('#pname').after(p); } p.textContent = m; };
  await busy(el, async () => {
    try {
      const { data, error } = await withTimeout(SB.rpc('name_set', { p_name: v }));
      if (error) throw error;
      if (!data.ok) { say(data.why === 'em_uso' ? 'Esse nome já está em uso por outro jogador. Escolha outro.' : 'Escolha um nome só seu.'); return; }
      S.name = data.name; save(); closeModal(); rerender(); toast('Nome salvo.');
    } catch (e) { say(errText(e)); }
  });
};
// nome e foto travados
['saveName', 'avPick'].forEach(k => { const f = ACT[k]; ACT[k] = (...a) => kidNo('rename') ? (closeModal(), toast(RENAME_MSG)) : f(...a); });
document.addEventListener('change', e => {
  if (e.target.id === 'avfile' && kidNo('rename')) { e.stopImmediatePropagation(); e.target.value = ''; toast(RENAME_MSG); }
}, true);
Object.assign(ACT, {
  famCtl: d => controlsModal(kidOf(d.id)),
  famCtlSave: async (d, el) => busy(el, async () => {
    const any = ckd('ctl-anyhour'), from = +val('ctl-from'), to = +val('ctl-to');
    if (!any && from === to) { accSay('O horário de início e de fim precisam ser diferentes.'); return; }
    const c = { pvp: val('ctl-pvp'), friends: ckd('ctl-friends'), guild: ckd('ctl-guild'), trade: ckd('ctl-trade'), rename: ckd('ctl-rename'),
      minutes: +val('ctl-minutes') || 0, hour_from: any ? null : from, hour_to: any ? null : to };
    try {
      const { data, error } = await withTimeout(SB.rpc('family_controls_set', { p_kid: d.id, p_c: c }));
      if (error) throw error;
      ONLINE.acc = data; controlsModal(kidOf(d.id), 'Controles salvos.');
    } catch (e) { accSay(errText(e)); }
  }),
  kidRecheck: async () => { await kidGuard(true); if (current === 'kidLock') toast('Ainda bloqueado.'); },
});

