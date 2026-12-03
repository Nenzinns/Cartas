/* =========================================================
   APLICATIVO (PWA): instalar no PC e no celular, abrir sem internet e avisar de versão nova.
   O cache fica em sw.js (na raiz); nome, cores e ícones em manifest.webmanifest.
   No localhost o cache fica desligado para não atrapalhar o desenvolvimento (abra com ?sw=1 para testar).
   ========================================================= */
const PWA = { prompt: null, checkedAt: Date.now(), busy: false };
const isApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

if ('serviceWorker' in navigator && (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || /[?&]sw=1/.test(location.search)))
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(e => console.warn('app:', e && e.message));

/* ---------------- instalar ---------------- */
// Chrome, Edge e Android avisam quando dá para instalar; nos outros o botão mostra o passo a passo
addEventListener('beforeinstallprompt', e => { e.preventDefault(); PWA.prompt = e; });
addEventListener('appinstalled', () => { PWA.prompt = null; toast('Aplicativo instalado'); });
const installRowHTML = () => isApp() ? '' : `<h3 class="pvp-h">Aplicativo</h3>
        <div class="li" data-act="install">${icon('download')}<div class="grow"><b>Instalar aplicativo</b><small>Open TCG na tela inicial do celular ou no PC</small></div>${icon('chev')}</div>`;
function installHelp() {
  const steps = isIOS()
    ? ['Abra este site no <b>Safari</b>.', 'Toque em <b>Compartilhar</b> (o quadrado com a seta para cima).', 'Escolha <b>Adicionar à Tela de Início</b> e confirme.']
    : /Android/.test(navigator.userAgent)
      ? ['Abra este site no <b>Chrome</b>.', 'Toque no menu <b>⋮</b>, no canto de cima.', 'Escolha <b>Adicionar à tela inicial</b> ou <b>Instalar app</b> e confirme.']
      : ['Abra este site no <b>Chrome</b> ou no <b>Edge</b>.', 'Clique no ícone de <b>instalar</b>, no fim da barra de endereço (ou procure <b>Instalar</b> no menu do navegador).', 'Confirme: o jogo abre numa janela própria.'];
  modal(`<div class="mod acc"><button class="mod-close" data-act="closeModal" aria-label="Fechar">${icon('close')}</button><h3>Instalar aplicativo</h3>
    <img class="app-ic" src="icons/icon-192.png" alt="">
    <ol class="app-steps">${steps.map(s => `<li>${s}</li>`).join('')}</ol>
    <p class="acc-note">Se ele já estiver instalado, é só abrir pelo ícone. Na primeira vez, entre com a mesma conta: o progresso é o mesmo.</p></div>`);
}
ACT.install = async () => {
  const p = PWA.prompt; if (!p) { installHelp(); return; }
  PWA.prompt = null;   // o navegador só deixa usar cada aviso uma vez
  try { await p.prompt(); } catch (e) { installHelp(); }
};

/* ---------------- sem internet ---------------- */
SCREENS.offline = { nonav: true, render: () => `<div class="login-scr">${logoHTML()}
    <div class="login-box"><h3>Sem conexão</h3><p class="acc-note">O Open TCG precisa de internet para carregar o seu progresso. Assim que a conexão voltar, o jogo continua sozinho.</p>
      <div class="login-btns"><button class="btn-next" data-act="retry">Tentar de novo</button></div></div>
    <div class="copy">© Jabuticaba</div></div>` };
ACT.retry = () => { if (navigator.onLine) location.reload(); else toast('Ainda sem internet'); };
const startOnline = ACT.start;
// aberto sem internet, a conta e as cartas não foram carregadas: recarrega quando a conexão voltar
PWA.cold = !navigator.onLine;
ACT.start = () => { if (!PWA.cold) startOnline(); else if (navigator.onLine) location.reload(); else go('offline'); };
addEventListener('online', () => { if (PWA.cold) location.reload(); });

/* ---------------- versão nova ---------------- */
// o app pode ficar dias aberto: ao voltar para ele, confere se o site já tem outra versão
const pageVer = html => (html.match(/js\/app\.js\?v=(\d+)/) || [])[1];
const MY_VER = pageVer(document.documentElement.innerHTML);
async function checkVersion() {
  if (document.hidden || PWA.busy || !navigator.onLine || Date.now() - PWA.checkedAt < 10 * 60e3) return;
  PWA.busy = true; PWA.checkedAt = Date.now();
  try { const r = await fetch('./', { cache: 'no-store' }); const v = r.ok && pageVer(await r.text()); if (v && +v > +MY_VER) showUpdate(); } catch (e) {}
  PWA.busy = false;
}
function showUpdate() {
  if ($('#upd')) return;
  const d = document.createElement('div'); d.id = 'upd';
  d.innerHTML = '<span>Há uma versão nova do jogo</span><button data-act="update">Atualizar</button>';
  appEl.appendChild(d);   // some durante a batalha e as telas sem menu (css: #app.nonav #upd)
}
ACT.update = () => location.reload();
document.addEventListener('visibilitychange', checkVersion);
setInterval(checkVersion, 10 * 60e3);

/* ---------------- botão Voltar do Android (só no aplicativo) ----------------
   Sem isto, Voltar fecharia o jogo na hora, até no meio de uma batalha. */
let backArmed = false;
const armBack = () => { if (!backArmed) { backArmed = true; history.pushState({ opentcg: 1 }, ''); } };
if (isApp() && /Android/.test(navigator.userAgent)) {
  document.addEventListener('click', armBack, true);
  addEventListener('popstate', () => {
    backArmed = false;
    if ($('#overlay').classList.contains('show')) { closeModal(); armBack(); }
    else if (['home', 'title', 'login', 'offline'].includes(current)) toast('Toque em Voltar de novo para sair');
    else if (appEl.classList.contains('nonav') && current !== 'missions') { armBack(); toast('Use os botões do jogo para voltar'); }
    else { go('home'); armBack(); }
  });
}
