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
const ONLINE = { user: null, state: 'off', at: 0, timer: null, pending: false };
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

/* ---------------- save na nuvem ---------------- */
// traz o save da conta. Se a conta ainda não tem save, envia o deste navegador.
async function pullSave() {
  const { data, error } = await withTimeout(SB.from('saves').select('data, updated_at').eq('user_id', ONLINE.user.id).maybeSingle());
  if (error) throw error;
  if (!data) { await pushSave(); return 'up'; }
  try { localStorage.setItem(BACKUP_KEY, localStorage.getItem(SAVE_KEY) || ''); } catch (e) {} // guarda o progresso local, por segurança
  S = fixState(data.data);
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {}
  ONLINE.state = 'ok'; ONLINE.at = Date.now();
  return 'down';
}
async function pushSave() {
  if (!SB || !ONLINE.user) return;
  clearTimeout(ONLINE.timer); ONLINE.pending = false; ONLINE.state = 'sync';
  const { error } = await withTimeout(SB.from('saves').upsert({ user_id: ONLINE.user.id, data: S, updated_at: new Date().toISOString() }));
  if (error) { ONLINE.state = 'err'; ONLINE.timer = setTimeout(pushSave, 15000); throw error; }
  ONLINE.state = 'ok'; ONLINE.at = Date.now();
}
// chamado pelo save(): junta várias mudanças seguidas num envio só
function cloudQueue() {
  if (!SB || !ONLINE.user) return;
  ONLINE.pending = true; clearTimeout(ONLINE.timer);
  ONLINE.timer = setTimeout(() => pushSave().catch(() => {}), 1500);
}
// ao sair da aba / fechar o app, envia o que estiver pendente
document.addEventListener('visibilitychange', () => { if (document.hidden && ONLINE.pending) pushSave().catch(() => {}); });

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
    try { await pushSave(); accountModal('Progresso salvo na nuvem.'); } catch (e) { accountModal(errText(e)); }
  },
  accSignOut: async () => {
    try { if (ONLINE.pending) await pushSave(); } catch (e) {}
    try { await SB.auth.signOut(); } catch (e) {}
    ONLINE.user = null; ONLINE.state = 'off'; closeModal(); rerender(); toast('Você saiu da conta. O jogo continua neste navegador.');
  },
});
