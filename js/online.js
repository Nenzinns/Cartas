/* =========================================================
   ONLINE (Supabase): conta e save na nuvem
   - Sem conta, o jogo funciona como antes (save só no navegador).
   - Com conta, o save também vai para a tabela `saves` (ver supabase/schema.sql)
     e volta em qualquer aparelho em que você entrar.
   A URL e a chave "publishable" são públicas de propósito: a segurança vem das regras do banco
   (cada jogador só lê e altera o próprio save). Nunca coloque aqui a chave secreta.
   ========================================================= */
const SB_URL = 'https://xpxfylnvhvcqciopupdp.supabase.co';
const SB_KEY = 'sb_publishable_yY7KTxCps7jxI1V_l5W5Jw_xTWCPru8';
const SB = window.supabase && window.supabase.createClient ? window.supabase.createClient(SB_URL, SB_KEY) : null;
const ONLINE = { user: null, state: 'off', at: 0, timer: null, pending: false, cloudAt: undefined, last: '', busy: false };
const BACKUP_KEY = SAVE_KEY + '-antes-da-conta';

const accEmail = () => (ONLINE.user && ONLINE.user.email) || '';
function accountLine() {
  if (!SB) return 'Sem conexão com o servidor · jogando só neste navegador';
  if (!ONLINE.user) return 'Convidado · entre para salvar na nuvem';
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
const snap = () => JSON.stringify({ ...S, savedAt: 0 });
function useCloud(row) {
  S = fixState(row.data);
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
      useCloud(cur); showCloud('Progresso atualizado com o de outro aparelho.');
      return;
    }
    const { data, error } = await withTimeout(SB.from('saves')
      .upsert({ user_id: ONLINE.user.id, data: S, updated_at: new Date().toISOString() }).select('updated_at').single());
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
    if (error || !data || data.updated_at === ONLINE.cloudAt) return;
    const full = await cloudRow('data, updated_at');
    if (full.data) { useCloud(full.data); showCloud('Progresso atualizado com o de outro aparelho.'); }
  } catch (e) { /* sem internet: tenta de novo na próxima vez */ }
  finally { ONLINE.busy = false; }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (ONLINE.pending) pushSave().catch(() => {}); }   // saindo: envia o que falta
  else cloudRefresh();                                                         // voltando: pega o mais novo
});
window.addEventListener('focus', () => cloudRefresh());

/* ---------------- início ---------------- */
async function onlineReady() {
  if (!SB) return;
  try {
    const { data } = await withTimeout(SB.auth.getSession(), 4000);
    ONLINE.user = data && data.session ? data.session.user : null;
    if (ONLINE.user) await pullSave();
  } catch (e) { ONLINE.state = 'err'; console.warn('online:', e); }
}

/* ---------------- tela de conta ---------------- */
function accountModal(msg = '') {
  const head = `<div class="mod acc"><button class="mod-close" data-act="closeModal" aria-label="Fechar">${icon('close')}</button><h3>Conta</h3>`;
  if (!SB) { modal(`${head}<p style="text-align:center">Não foi possível falar com o servidor. Verifique a internet e recarregue a página.</p></div>`); return; }
  if (ONLINE.user) {
    modal(`${head}
      <p class="acc-mail">${esc(accEmail())}</p>
      <p class="acc-st">${accountLine().split(' · ').slice(1).join(' · ')}${ONLINE.at ? ` · ${new Date(ONLINE.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}</p>
      <p class="acc-note">Seu progresso (coleção, moedas, baralhos, foto e missões) é salvo na nuvem e volta em qualquer aparelho em que você entrar com esta conta.</p>
      ${msg ? `<p class="acc-msg">${esc(msg)}</p>` : ''}
      <div class="mod-foot"><button class="pill" data-act="accSync">Salvar agora</button><button class="pill" style="background:#ff5a7a;color:#fff" data-act="accSignOut">Sair da conta</button></div></div>`);
    return;
  }
  modal(`${head}
    <p class="acc-note">Entre para salvar o seu progresso na nuvem e jogar em qualquer aparelho.</p>
    <input class="inp" id="accmail" type="email" autocomplete="email" placeholder="E-mail">
    <input class="inp" id="accpass" type="password" autocomplete="current-password" placeholder="Senha (mínimo 6 caracteres)" style="margin-top:8px">
    ${msg ? `<p class="acc-msg">${esc(msg)}</p>` : ''}
    <p class="acc-note small">Criar conta: o progresso deste navegador vai junto. Entrar numa conta que já tem progresso: o da conta é carregado (o deste navegador fica guardado como cópia).</p>
    <div class="mod-foot"><button class="pill" data-act="accSignUp">Criar conta</button><button class="btn-next" style="min-width:130px" data-act="accSignIn">Entrar</button></div></div>`);
}
const accFields = () => ({ email: (($('#accmail') || {}).value || '').trim(), password: ($('#accpass') || {}).value || '' });
async function afterLogin(user, isNew) {
  ONLINE.user = user;
  const dir = await pullSave();
  closeModal(); rerender();
  toast(dir === 'up' ? (isNew ? 'Conta criada! Seu progresso foi salvo na nuvem.' : 'Conectado! Seu progresso foi enviado para a nuvem.') : 'Conectado! Progresso da conta carregado.');
}
Object.assign(ACT, {
  account: () => accountModal(),
  accSignIn: async () => {
    const f = accFields(); if (!f.email || !f.password) { accountModal('Preencha o e-mail e a senha.'); return; }
    toast('Entrando…');
    try {
      const { data, error } = await withTimeout(SB.auth.signInWithPassword(f));
      if (error) throw error;
      await afterLogin(data.user, false);
    } catch (e) { accountModal(errText(e)); }
  },
  accSignUp: async () => {
    const f = accFields(); if (!f.email || !f.password) { accountModal('Preencha o e-mail e a senha.'); return; }
    toast('Criando conta…');
    try {
      const { data, error } = await withTimeout(SB.auth.signUp(f));
      if (error) throw error;
      if (!data.session) { accountModal('Conta criada! Confirme o seu e-mail (veja a caixa de entrada) e depois toque em “Entrar”.'); return; }
      await afterLogin(data.user, true);
    } catch (e) { accountModal(errText(e)); }
  },
  accSync: async () => {
    try { ONLINE.last = ''; await pushSave(); accountModal(ONLINE.state === 'ok' ? 'Progresso salvo na nuvem.' : ''); } catch (e) { accountModal(errText(e)); }
  },
  accSignOut: async () => {
    try { if (ONLINE.pending) await pushSave(); } catch (e) {}
    try { await SB.auth.signOut(); } catch (e) {}
    ONLINE.user = null; ONLINE.state = 'off'; ONLINE.cloudAt = undefined; ONLINE.last = ''; closeModal(); rerender(); toast('Você saiu da conta. O jogo continua neste navegador.');
  },
});
