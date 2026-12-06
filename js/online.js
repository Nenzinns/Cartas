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
const ONLINE = { user: null, state: 'off', at: 0, timer: null, pending: false, cloudAt: undefined, last: '', busy: false, econ: false, dev: false };
const BACKUP_KEY = SAVE_KEY + '-antes-da-conta';

const accEmail = () => (ONLINE.user && ONLINE.user.email) || '';
function accountLine() {
  if (!SB) return 'Sem conexão com o servidor';
  if (!ONLINE.user) return '';
  const st = { sync: 'salvando…', ok: 'salvo na nuvem', err: 'erro ao salvar (tentando de novo)' }[ONLINE.state] || 'conectado';
  return `${esc(accEmail())} · ${st}`;
}
// mensagens do Supabase em português
function errText(e) {
  const m = String((e && (e.message || e.error_description || e.code)) || e || '');
  if (/invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
  if (/already registered|already exists/i.test(m)) return 'Este e-mail já tem conta. Use “Entrar”.';
  if (/password.*(6|characters|short)/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/email.*not.*confirmed/i.test(m)) return 'Confirme o seu e-mail (veja a caixa de entrada) e depois entre.';
  if (/invalid.*email|email.*invalid/i.test(m)) return 'E-mail inválido.';
  if (/rate limit|too many/i.test(m)) return 'Muitas tentativas. Espere um pouco e tente de novo.';
  if (/PGRST205|42P01|relation .* does not exist|schema cache/i.test(m)) return 'O banco ainda não foi configurado (rode o supabase/schema.sql).';
  if (/failed to fetch|network/i.test(m)) return 'Sem internet ou servidor fora do ar.';
  return m || 'Algo deu errado.';
}
const withTimeout = (p, ms = 6000) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('network timeout')), ms))]);

/* ---------------- save na nuvem ----------------
   Cada aparelho lembra a versão da nuvem que conhece (cloudAt). Antes de enviar, confere se outro
   aparelho salvou depois: se sim, carrega o mais novo em vez de sobrescrever. Ao voltar para o jogo
   (trocar de aba/app), também busca o mais novo. E só envia quando algo mudou de verdade. */
/* Com a economia no servidor (supabase/economy.sql), moedas, EXP, energia, coleção, missões etc. vêm da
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
  if (!('gold' in d)) { // save só com a parte livre: mantém moedas, coleção etc. que já estão aqui (o servidor manda os certos logo depois)
    const keep = Object.fromEntries(ECON_KEYS.map(k => [k, S[k]]));
    keep.collection = { ...(S.collection || {}), ...(d.collection || {}) };
    S = fixState({ ...d, ...keep });
  } else S = fixState(d);
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {}
  ONLINE.cloudAt = row.updated_at; ONLINE.last = snap(); ONLINE.state = 'ok'; ONLINE.at = Date.now();
}
const cloudRow = cols => withTimeout(SB.from('saves').select(cols).eq('user_id', ONLINE.user.id).maybeSingle());
// traz o save da conta. Se a conta ainda não tem save, envia o deste navegador.
async function pullSave() {
  const { data, error } = await cloudRow('data, updated_at');
  if (error) throw error;
  if (!data) { ONLINE.cloudAt = null; await pushSave(); return 'up'; }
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
  } catch (e) { ONLINE.econ = false; console.warn('economia no servidor indisponível:', e && e.message); return false; }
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
  if (/sem_escolha_energia/.test(m)) return 'Sem Escolhas Misteriosas. Elas recarregam com o tempo.';
  if (/sem_energia/.test(m)) return 'Sem energia de pacote e sem moedas de ouro suficientes.';
  if (/pacote_indisponivel/.test(m)) return 'Este pacote não está mais à venda.';
  if (/nivel_baixo/.test(m)) return 'Seu nível ainda é baixo para este baralho.';
  if (/sem_permissao/.test(m)) return 'Só contas de desenvolvedor podem fazer isso.';
  if (/missao_invalida/.test(m)) return 'Alguma missão está incompleta (tipo, contagem ou meta).';
  if (/conteudo_/.test(m)) return 'O servidor recusou o conteúdo (dados inválidos ou grandes demais).';
  if (/ja_resgatado/.test(m)) return 'Presente diário já resgatado hoje.';
  if (/ja_resgatada/.test(m)) return 'Esta missão já foi resgatada.';
  if (/missao_incompleta/.test(m)) return 'Esta missão ainda não está completa.';
  if (/batalha_invalida/.test(m)) return 'Batalha curta demais: sem recompensa.';
  if (/sem_escolha/.test(m)) return 'Esta Escolha Misteriosa expirou. Tente de novo.';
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
  if (r.def.look && r.def.look.setInfo) c.studio.setInfo = r.def.look.setInfo;  // numeração de quando foi publicada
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
    (data || []).forEach(r => {
      OFFICIAL.set(r.id, r);
      // no aparelho do desenvolvedor, o rascunho local da mesma carta continua valendo para o Editor
      if (BASE_CARDS[r.id] || !CUSTOM.some(d => d.id === r.id)) registerOfficial(r);
      else { const c = CARD[r.id]; if (c) { c.official = true; c.active = r.active; } }
    });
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
    if (ONLINE.user) { await loadOfficial(); await loadContent(); await pullSave(); await econLoad(); await loadDev(); }
  } catch (e) { ONLINE.state = 'err'; console.warn('online:', e); }
}

/* ---------------- entrar / criar conta (obrigatório para jogar) ---------------- */
const loginFormHTML = (msg = '') => `
    <input class="inp" id="accmail" type="email" autocomplete="email" placeholder="E-mail">
    <input class="inp" id="accpass" type="password" autocomplete="current-password" placeholder="Senha (mínimo 6 caracteres)" style="margin-top:8px">
    <p class="acc-msg" id="accmsg" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
    <div class="login-btns"><button class="btn-next" data-act="accSignIn">Entrar</button><button class="pill" data-act="accSignUp">Criar conta</button></div>
    ${isApp() ? '' : `<button class="app-get" data-act="install">${icon('download')} Instalar aplicativo</button>`}`;
SCREENS.login = { nonav: true, render(p = {}) {
  return `<div class="login-scr">
    ${logoHTML()}
    <div class="login-box">
      ${SB ? `<h3>Entrar</h3><p class="acc-note">Entre ou crie uma conta para jogar. Seu progresso fica salvo e volta em qualquer aparelho.</p>${loginFormHTML(p.msg || '')}`
        : `<h3>Sem conexão</h3><p class="acc-note">Não foi possível falar com o servidor. Verifique a internet e tente de novo.</p>
           <div class="login-btns"><button class="btn-next" onclick="location.reload()">Tentar de novo</button></div>`}
    </div>
    <div class="copy">© Jabuticaba</div>
  </div>`;
}};
// mensagem de erro/aviso no lugar certo (tela de entrar ou janela da conta)
function accSay(msg) {
  const m = $('#accmsg');
  if (m) { m.textContent = msg; m.hidden = !msg; } else accountModal(msg);
}

/* ---------------- janela da conta (no Menu) ---------------- */
function accountModal(msg = '') {
  const head = `<div class="mod acc"><button class="mod-close" data-act="closeModal" aria-label="Fechar">${icon('close')}</button><h3>Conta</h3>`;
  modal(`${head}
    <p class="acc-mail">${esc(accEmail())}</p>
    <p class="acc-st">${accountLine().split(' · ').slice(1).join(' · ')}${ONLINE.at ? ` · ${new Date(ONLINE.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}</p>
    <p class="acc-note">Seu progresso (coleção, moedas, baralhos, foto e missões) é salvo na nuvem e volta em qualquer aparelho em que você entrar com esta conta.</p>
    ${msg ? `<p class="acc-msg">${esc(msg)}</p>` : ''}
    <div class="mod-foot"><button class="pill" data-act="accSync">Salvar agora</button><button class="pill" style="background:#ff5a7a;color:#fff" data-act="accSignOut">Sair da conta</button></div></div>`);
}
const accFields = () => ({ email: (($('#accmail') || {}).value || '').trim(), password: ($('#accpass') || {}).value || '' });
async function afterLogin(user, isNew) {
  ONLINE.user = user;
  await loadOfficial();
  await loadContent();
  await pullSave();
  await econLoad();
  await loadDev();
  closeModal(); go('home');
  toast(isNew ? 'Conta criada! Bem-vindo ao Open TCG.' : 'Bem-vindo de volta!');
}
Object.assign(ACT, {
  account: () => accountModal(),
  accSignIn: async () => {
    const f = accFields(); if (!f.email || !f.password) { accSay('Preencha o e-mail e a senha.'); return; }
    accSay('Entrando…');
    try {
      const { data, error } = await withTimeout(SB.auth.signInWithPassword(f));
      if (error) throw error;
      await afterLogin(data.user, false);
    } catch (e) { accSay(errText(e)); }
  },
  accSignUp: async () => {
    const f = accFields(); if (!f.email || !f.password) { accSay('Preencha o e-mail e a senha.'); return; }
    accSay('Criando conta…');
    try {
      const { data, error } = await withTimeout(SB.auth.signUp(f));
      if (error) throw error;
      if (!data.session) { accSay('Conta criada! Confirme o seu e-mail (veja a caixa de entrada) e depois toque em “Entrar”.'); return; }
      await afterLogin(data.user, true);
    } catch (e) { accSay(errText(e)); }
  },
  accSync: async () => {
    try { ONLINE.last = ''; await pushSave(); accountModal(ONLINE.state === 'ok' ? 'Progresso salvo na nuvem.' : ''); } catch (e) { accountModal(errText(e)); }
  },
  accSignOut: async () => {
    try { if (ONLINE.pending) await pushSave(); } catch (e) {}
    try { await SB.auth.signOut(); } catch (e) {}
    ONLINE.user = null; ONLINE.state = 'off'; ONLINE.econ = false; ONLINE.dev = false; ONLINE.cloudAt = undefined; ONLINE.last = '';
    closeModal(); go('login'); toast('Você saiu da conta.');
  },
});
