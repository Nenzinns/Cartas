/* =========================================================
   ESPAÇO SOCIAL: Amigos, Guilda e Troca de cartas (servidor: supabase/social.sql)
   Tudo passa por funções do servidor; aqui só as telas. O jogo avisa o servidor a cada minuto
   que está aberto (social_touch), e assim os outros veem quem está online.
   ========================================================= */
const SOC = { guild: null, gtab: 'members', friends: null, trade: null, pick: null };
const sOn = () => typeof SB !== 'undefined' && SB && ONLINE.user;
async function sRpc(fn, args) {
  const { data, error } = await withTimeout(SB.rpc(fn, args || {}), 9000);
  if (error) throw error;
  return data;
}
function socialErr(e) {
  const m = String((e && (e.message || e.code)) || e || '');
  const T = {
    jogador_nao_encontrado: 'Nenhum jogador com esse ID. Confira o número.', voce_mesmo: 'Esse é o seu próprio ID.',
    ja_amigos: 'Vocês já são amigos.', limite_amigos: 'Limite de 100 amigos.', sem_pedido: 'Esse pedido não existe mais.',
    nao_e_amigo: 'Só com amigos ou membros da sua guilda.', ja_tem_guilda: 'Você (ou essa pessoa) já está numa guilda.',
    nome_invalido: 'O nome da guilda precisa ter de 3 a 20 letras.', nome_em_uso: 'Já existe uma guilda com esse nome.',
    guilda_nao_encontrada: 'Essa guilda não existe mais.', guilda_cheia: 'A guilda está cheia.', so_o_lider: 'Só o líder pode fazer isso.',
    use_sair: 'Para sair, use "Sair da guilda".', nao_e_membro: 'Essa pessoa não é da guilda.', sem_guilda: 'Você não está numa guilda.',
    recado_invalido: 'O recado precisa ter de 1 a 200 letras.', devagar: 'Calma! Espere um pouco para mandar outro recado.',
    missao_incompleta: 'A missão da guilda ainda não foi completada.', ja_resgatada: 'Você já resgatou esta semana.',
    mesma_carta: 'Escolha cartas diferentes.', carta_invalida: 'Carta desconhecida.', raridade_diferente: 'As duas cartas precisam ter a mesma raridade.',
    sem_repetida: 'Você precisa ter essa carta repetida (fica com pelo menos 1).', amigo_sem_repetida: 'A outra pessoa não tem mais essa carta repetida.',
    muitas_ofertas: 'Você já tem 5 ofertas esperando resposta.', imagem_invalida: 'Imagem inválida ou grande demais.',
    recado_sumiu: 'Esse recado foi apagado.', anuncio_vazio: 'Coloque um preço ou escolha uma carta para trocar.',
    preco_invalido: 'O preço vai de 1 a 9999 essências.', muitos_anuncios: 'Você já tem 10 anúncios na comunidade.',
    oferta_indisponivel: 'Esse anúncio não está mais disponível.', propria_oferta: 'Esse anúncio é seu.', sem_moedas: 'Essências insuficientes.',
    so_troca: 'Esse anúncio é só para troca.', so_venda: 'Esse anúncio é só para venda.', troca_indisponivel: 'Essa troca não está mais disponível.',
  };
  // o código mais longo primeiro: 'amigo_sem_repetida' também contém 'sem_repetida'
  const k = Object.keys(T).filter(x => m.includes(x)).sort((a, b) => b.length - a.length)[0]; if (k) return T[k];
  if (/PGRST202|could not find the function|schema cache/i.test(m)) return 'O servidor ainda não tem o Espaço Social (rode o supabase/social.sql).';
  return typeof pvpErr === 'function' ? pvpErr(e) : m;
}
const sFail = e => toast(socialErr(e));

/* ---------------- presença (online) ---------------- */
let socTouchAt = 0;
function socialTouch() {
  if (!sOn() || Date.now() - socTouchAt < 50000) return;
  socTouchAt = Date.now();
  sRpc('social_touch', { p_name: S.name }).catch(() => {});
}
setInterval(socialTouch, 60000);
// foto do perfil para os outros verem: manda quando muda (desenho = número; imagem = grande + pequena de 48 px)
const shrinkImg = (src, n) => new Promise(res => {
  const im = new Image();
  im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = n; const side = Math.min(im.width, im.height);
    c.getContext('2d').drawImage(im, (im.width - side) / 2, (im.height - side) / 2, side, side, 0, 0, n, n); res(c.toDataURL('image/jpeg', .8)); };
  im.onerror = () => res(null); im.src = src;
});
async function socialAvatarSync() {
  if (!sOn()) return;
  const a = S.avatar == null ? 0 : S.avatar, key = typeof a === 'string' ? a.length + ':' + a.slice(-40) : String(+a || 0);
  if (SOC.avSent === key) return;
  SOC.avSent = key;
  try {
    if (typeof a === 'string' && a.startsWith('data:image/')) {
      const full = a.length > 90000 ? await shrinkImg(a, 128) : a, small = await shrinkImg(a, 48);
      if (full && small) await sRpc('social_avatar', { p_full: full, p_small: small });
    } else await sRpc('social_avatar', { p_full: String(+a || 0), p_small: null });
  } catch (e) { SOC.avSent = null; }
}
setInterval(socialAvatarSync, 5000);
setTimeout(socialTouch, 4000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) socialTouch(); });

/* ---------------- pedaços de tela ---------------- */
// foto de outro jogador: número do desenho pronto ou imagem
const avatarOf = a => (typeof a === 'string' && a.startsWith('data:image/') ? `<img src="${a}" alt="" draggable="false">`
  : avatarSVG(AVATAR_LOOKS[+a || 0] || AVATAR_LOOKS[0]));
const seenTxt = p => (p.online ? 'online agora' : p.seen ? `visto ${new Date(p.seen).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}` : 'offline');
// tocar em um jogador (foto, nome ou linha) abre o perfil dele; sem o id (servidor antigo, partida Solo), não faz nada
const personAct = id => (id ? `data-act="socPerson" data-id="${esc(id)}" role="button"` : '');
// as medalhas do próprio perfil: guarda as últimas lidas (por conta) e confere de novo a cada abertura
const myMedals = () => (SOC.medals && SOC.medals.uid === myUid() ? SOC.medals.list : null);
async function myMedalsLoad() {
  const uid = SB && myUid(); if (!uid) return;
  try {
    const list = (await sRpc('player_profile', { p_user: uid })).medals, old = JSON.stringify(myMedals());
    if (uid !== myUid()) return;   // trocou de conta enquanto carregava
    SOC.medals = { uid, list };
    const b = $('#mymedals'); if (b && JSON.stringify(list) !== old) b.innerHTML = medalsHTML(list, true);
  } catch (e) {}
}
function personHTML(p, right = '', act = '') {
  return `<div class="li soc-p" ${act}><span class="soc-av">${avatarOf(p.avatar)}<i class="soc-dot ${p.online ? 'on' : ''}"></i></span>
    <div class="grow"><b>${esc(p.name)}${p.role === 'leader' ? ' <span class="soc-lead">Líder</span>' : ''}</b>
      <small>Nv. ${p.level}${p.ranked ? ` · ${tierHTML(p.gpos, p.n)} ${p.rating}` : ''}${p.guild && !p.role ? ` · ${esc(p.guild)}` : ''} · ${seenTxt(p)}</small></div>${right}</div>`;
}
const sHead = (title, back = 'social') => `${pageHead(`${title}`, '', `data-act="go" data-to="${back}"`)}`;
const sLoading = '<p class="empty-msg">Carregando…</p>';
const offlineHTML = '<p class="empty-msg">Entre na sua conta para usar o Espaço Social.</p>';
const emblemHTML = g => (g.icon ? `<span class="soc-emb img"><img src="${g.icon}" alt=""></span>`
  : `<span class="soc-emb" style="--gc:${esc(g.color || '#4fd0c1')}">${typeIcon(g.type || 'fogo')}</span>`);
const miniCard = (id, extra = '') => `<div class="soc-card ${extra}">${CARD[id] ? cardHTML(CARD[id]) : `<div class="soc-unk">${esc(id)}</div>`}</div>`;
async function needCards(ids) { if (ids.some(id => !CARD[id]) && typeof loadOfficial === 'function') await loadOfficial(); }

/* ---------------- Amigos ---------------- */
function friendsBody(d) {
  const sec = (t, html) => (html ? `<h3 class="pvp-h">${t}</h3>${html}` : '');
  return `<div class="col-panel pvp">
      <p class="pvp-intro">Seu ID de Suporte: <b class="soc-code">${esc(supportId())}</b> <button class="pill sm" data-act="socCopyId">Copiar</button><br>Passe para um amigo, ou digite o ID dele:</p>
      <div class="dk-ren"><input class="inp" id="socadd" inputmode="numeric" maxlength="11" placeholder="123-456-789" autocomplete="off"><button class="btn-main" data-act="socAdd">Adicionar</button></div>
    </div>
    <div class="list">
      ${sec('Desafios para você', d.challenges.map(c => personHTML(c.from, `<button class="pill" data-act="socChNo" data-id="${c.id}">Recusar</button><button class="btn-main sm" data-act="socChYes" data-code="${esc(c.code)}">Jogar</button>`, `data-act="socPerson" data-id="${c.from.id}"`)).join(''))}
      ${sec('Pedidos de amizade', d.incoming.map(p => personHTML(p, `<button class="pill" data-act="socFrNo" data-id="${p.id}">Recusar</button><button class="btn-main sm" data-act="socFrYes" data-id="${p.id}">Aceitar</button>`, `data-act="socPerson" data-id="${p.id}"`)).join(''))}
      <h3 class="pvp-h">Amigos (${d.friends.length})</h3>
      ${d.friends.map(p => personHTML(p, icon('chev'), `data-act="socPerson" data-id="${p.id}"`)).join('') || '<p class="empty-msg">Ainda sem amigos. Adicione pelo ID de Suporte.</p>'}
      ${sec('Pedidos enviados', d.outgoing.map(p => personHTML(p, `<button class="pill" data-act="socFrCancel" data-id="${p.id}">Cancelar</button>`, `data-act="socPerson" data-id="${p.id}"`)).join(''))}
    </div>`;
}
async function friendsLoad() {
  const box = $('#socbody'); if (!box) return;
  try { SOC.friends = await sRpc('friends_list'); if (current === 'friends') box.innerHTML = friendsBody(SOC.friends); }
  catch (e) { box.innerHTML = `<p class="empty-msg">${esc(socialErr(e))}</p>`; }
}
// perfil de outro jogador (amigo ou membro da guilda): como o perfil da tela inicial, mas no lugar das fotos
// aparecem as cartas de destaque e as ações (adicionar aos amigos, trocar, desafiar)
async function personModal(p, { guild } = {}) {
  const tk = SOC.profTk = (SOC.profTk || 0) + 1, inBattle = current === 'battleScr';   // durante a partida: só ver o perfil e pedir amizade
  modal(`<div class="mod prof" data-tk="${tk}"><button class="mod-close" data-act="closeModal" aria-label="Fechar">${icon('close')}</button>
    <div class="avatar" style="margin:0 auto 12px"><div class="av-ring" style="--p:0"></div><div class="av-img">${avatarOf(p.avatar)}</div></div>
    <h3>${esc(p.name)}</h3>${sLoading}</div>`);
  const open = () => !!$(`.mod.prof[data-tk="${tk}"]`);
  let d;
  try { d = await sRpc('player_profile', { p_user: p.id }); } catch (e) { if (open()) { closeModal(); sFail(e); } return; }
  await needCards(d.highlights || []);
  if (!open()) return;   // fechou (ou abriu outro perfil) enquanto carregava
  // bot da Fila: não tem conta, então só o que o Ranking mostra dele
  if (d.rel === 'bot') { modal(`<div class="mod prof"><button class="mod-close" data-act="closeModal" aria-label="Fechar">${icon('close')}</button>
    <div class="avatar" style="margin:0 auto 12px"><div class="av-ring" style="--p:0"></div><div class="av-img">${avatarOf(d.avatar_full)}</div></div>
    <h3>${esc(d.name)}</h3>
    <p style="text-align:center">${d.ranked ? `${tierHTML(d.gpos, d.n)} ${d.rating} pontos<br>` : ''}Vitórias: ${d.w} · Derrotas: ${d.l}</p></div>`); return; }
  SOC.prof = d;   // Trocar precisa do nome de quem está aberto (pode ser qualquer jogador)
  const lead = !inBattle && SOC.guild && SOC.guild.role === 'leader' && d.role && d.id !== myUid();
  // adicionar aos amigos: só o ícone com o + no canto; fica ao lado de Trocar e Desafiar, ou sozinho quando eles não aparecem
  const addBtn = d.rel === 'none' ? `<button class="fr-add" data-act="socFrAdd" data-code="${esc(d.code)}" title="Adicionar aos amigos" aria-label="Adicionar aos amigos">${icon('people')}${icon('mais', 'fr-mais')}</button>` : '';
  const inRow = !inBattle;
  const friendBtn = { none: inRow ? '' : addBtn,
    outgoing: '<button class="pill" disabled>Pedido de amizade enviado</button>',
    incoming: `<button class="btn-main" data-act="socFrYes" data-id="${d.id}">Aceitar amizade</button>`,
    friend: '', me: '' }[d.rel] || '';
  modal(`<div class="mod prof"><button class="mod-close" data-act="closeModal" aria-label="Fechar">${icon('close')}</button>
    <div class="avatar" style="margin:0 auto 12px"><div class="av-ring" style="--p:${d.exp || 0}"></div><div class="av-img">${avatarOf(d.avatar_full)}</div></div>
    <h3>${esc(d.name)}</h3>
    <p style="text-align:center">Nv. ${d.level}${d.ranked ? ` · ${tierHTML(d.gpos, d.n)} ${d.rating}` : ''} · ${seenTxt(d)}<br>
      Vitórias: ${d.wins} · Pacotes: ${d.packs} · Cartas: ${d.unique}${d.guild ? `<br>Guilda: ${esc(d.guild)}${d.role === 'leader' ? ' (líder)' : ''}` : ''}</p>
    ${medalsHTML(d.medals)}
    <p class="av-lbl">Cartas de destaque</p>
    <div class="prof-hl">${(d.highlights || []).map(id => `<div data-act="zoom" data-id="${id}">${miniCard(id)}</div>`).join('') || '<p class="empty-msg">Nenhuma carta ainda.</p>'}</div>
    ${d.rel === 'me' ? '' : `<div class="pvp-btns">${friendBtn}
      ${inBattle ? '' : `<div class="pvp-btns2 fr-row">${addBtn}<button class="fr-add" data-act="socTradeWith" data-id="${d.id}" title="Trocar cartas" aria-label="Trocar cartas">${icon('trade', 'tr-stk')}</button><button class="fr-add" data-act="socChallenge" data-id="${d.id}" title="Desafiar" aria-label="Desafiar">${icon('vs', 'vs-stk')}</button></div>`}
      ${lead ? `<div class="pvp-btns2"><button class="pill" data-act="socGTransfer" data-id="${d.id}">Tornar líder</button><button class="pill soc-red" data-act="socGKick" data-id="${d.id}">Remover da guilda</button></div>` : ''}
      ${d.rel === 'friend' && !inBattle ? `<button class="pill soc-red sm" style="align-self:center" data-act="socFrRemove" data-id="${d.id}">Desfazer amizade</button>` : ''}</div>`}</div>`);
}
const personById = id => { const f = SOC.friends || {};
  return [...(f.friends || []), ...(f.incoming || []), ...(f.outgoing || []), ...(f.challenges || []).map(c => c.from), ...((SOC.guild && SOC.guild.members) || [])].find(p => p && p.id === id); };

/* ---------------- Guilda ---------------- */
function guildNoneHTML(list) {
  return `<div class="col-panel pvp">
      <p class="pvp-intro">Você ainda não está numa guilda. Crie a sua ou entre numa das guildas abaixo.</p>
      <h3 class="pvp-h">Criar guilda</h3>
      <div class="ff-row"><div class="ff-f w2"><span>Nome</span><input class="fi" id="gname" maxlength="20" placeholder="Ordem do Dragão" autocomplete="off"></div>
        <div class="ff-f"><span>Cor</span><input class="fi dev-color" type="color" id="gcolor" value="#4fd0c1"></div></div>
      <div class="ff-row"><div class="ff-f"><span>Emblema</span>${sel('id="gtype"', 'fogo', ELEMENTS.map(t => [t, TYPES[t].n]))}</div>
        <label class="ff-f ff-chk"><input type="checkbox" id="gopen" checked><span>Qualquer um pode entrar</span></label></div>
      <button class="btn-main" style="width:100%" data-act="socGCreate">Criar guilda</button>
    </div>
    <div class="col-panel pvp"><h3 class="pvp-h" style="margin-top:0">Procurar guilda</h3>
      <div class="col-search-w">${icon('search')}<input class="col-search" id="gq" placeholder="Nome da guilda…" autocomplete="off"></div>
      <div class="list" id="glist" style="padding:0;margin-top:10px">${guildListHTML(list)}</div></div>`;
}
function guildListHTML(list) {
  if (!list) return sLoading;
  return list.map(g => `<div class="li">${emblemHTML(g)}<div class="grow"><b>${esc(g.name)}</b><small>${g.members}/${g.max} membros · ${g.open ? 'aberta' : 'por pedido'}</small></div>
    ${g.requested ? `<button class="pill" data-act="socGCancelReq" data-id="${g.id}">Pedido enviado ✕</button>`
      : g.members >= g.max ? '<small>cheia</small>' : `<button class="btn-main sm" data-act="socGJoin" data-id="${g.id}">${g.open ? 'Entrar' : 'Pedir'}</button>`}</div>`).join('')
    || '<p class="empty-msg">Nenhuma guilda encontrada.</p>';
}
function guildHTML(g) {
  const m = g.mission, pct = Math.min(100, Math.round(m.wins / m.goal * 100)), lead = g.role === 'leader';
  const tabs = [['members', `Membros (${g.members.length})`], ['board', 'Mural'], ['rank', 'Ranking'], ...(lead ? [['req', `Pedidos${g.requests.length ? ` (${g.requests.length})` : ''}`], ['set', 'Ajustes']] : [])];
  let body = '';
  if (SOC.gtab === 'members') body = g.members.map(p => personHTML(p, p.id === myUid() ? '<small>você</small>' : icon('chev'), p.id === myUid() ? personAct(p.id) : `data-act="socGPerson" data-id="${p.id}"`)).join('');
  if (SOC.gtab === 'board') body = boardHTML(g);
  if (SOC.gtab === 'rank') body = '<div id="grank">' + sLoading + '</div>';
  if (SOC.gtab === 'req') body = g.requests.map(p => personHTML(p, `<button class="pill" data-act="socGReq" data-id="${p.id}" data-ok="0">Recusar</button><button class="btn-main sm" data-act="socGReq" data-id="${p.id}" data-ok="1">Aceitar</button>`, personAct(p.id))).join('') || '<p class="empty-msg">Nenhum pedido.</p>';
  if (SOC.gtab === 'set') body = guildSetHTML(g);
  return `<div class="col-panel pvp soc-g">
      <div class="soc-gh">${emblemHTML(g)}<div class="grow"><b>${esc(g.name)}</b><small>${g.members.length}/${g.max} membros · ${g.open ? 'aberta' : 'por pedido'} · você é ${lead ? 'líder' : 'membro'}</small></div></div>
      <div class="soc-mis"><div class="soc-mis-t"><b>Missão da semana</b><span>${icon('essencia')} ${m.gold} para cada membro</span></div>
        <small>A guilda vence ${m.goal} batalhas (Solo e online, somando todos)</small>
        <div class="miss-prog"><i style="width:${pct}%"></i></div><div class="soc-mis-n">${m.wins}/${m.goal}</div>
        ${m.claimed ? '<div class="soc-mis-ok">✓ Resgatado esta semana</div>' : m.wins >= m.goal ? '<button class="btn-main" style="width:100%" data-act="socGClaim">Resgatar</button>' : ''}</div>
    </div>
    <div class="dev-tabs">${tabs.map(([k, n]) => `<button class="${SOC.gtab === k ? 'on' : ''}" data-act="socGTab" data-t="${k}">${n}${k === 'req' && g.requests.length ? '<i></i>' : ''}</button>`).join('')}</div>
    <div class="list" style="margin-top:12px">${body}</div>
    <button class="pill soc-red" style="display:block;margin:10px auto 30px" data-act="socGLeave">Sair da guilda</button>`;
}
// Ajustes: ícone como a foto de perfil (emblemas prontos ou uma imagem enviada), cor e entrada
function guildSetHTML(g) {
  const st = SOC.gset || (SOC.gset = { type: g.type, color: g.color, icon: g.icon || '' });
  return `<div class="col-panel" style="margin:0">
      <div class="soc-gprev">${emblemHTML({ type: st.type, color: st.color, icon: st.icon })}<small>Ícone da guilda</small></div>
      <div class="av-grid">${ELEMENTS.map(t => `<button class="${!st.icon && st.type === t ? 'on' : ''}" data-act="socGIcon" data-t="${t}">${emblemHTML({ type: t, color: st.color })}</button>`).join('')}
        <label class="av-up ${st.icon ? 'on' : ''}" title="Enviar uma imagem">${st.icon ? `<img src="${st.icon}" alt="">` : icon('frame')}<input type="file" accept="image/*" id="gicon" hidden></label></div>
      <p class="av-tip">Escolha um emblema ou toque no último círculo para usar uma imagem.</p>
      <div class="ff-row" style="margin-top:10px"><div class="ff-f"><span>Cor do emblema</span><input class="fi dev-color" type="color" id="gcolor" value="${esc(st.color)}"></div></div>
      <label class="ff-f ff-chk"><input type="checkbox" id="gopen" ${g.open ? 'checked' : ''}><span>Qualquer um pode entrar (sem pedido)</span></label>
      <button class="btn-main" style="width:100%" data-act="socGSave">Salvar</button></div>`;
}
document.addEventListener('change', async e => {
  if (e.target.id === 'gcolor' && SOC.gset && current === 'guild' && SOC.gtab === 'set') { SOC.gset.color = e.target.value; guildSet(SOC.guild); return; }
  const f = e.target.id === 'gicon' && e.target.files[0]; if (!f) return;
  const url = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(null); r.readAsDataURL(f); });
  const small = url && await shrinkImg(url, 96);
  if (!small) { toast('Não consegui abrir essa imagem'); return; }
  SOC.gset.icon = small; guildSet(SOC.guild);
});
/* Mural: recados com curtir / não curtir, comentários e respostas (minimizados até tocar em "Ver") */
const when = t => { const s = (Date.now() - Date.parse(t)) / 1000;
  return s < 60 ? 'agora' : s < 3600 ? `${Math.floor(s / 60)} min` : s < 86400 ? `${Math.floor(s / 3600)} h` : new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }); };
SOC.open = SOC.open || {};
function boardHTML(g) {
  const all = g.posts || [], kids = id => all.filter(x => x.parent === id);
  const roots = all.filter(x => x.parent == null).sort((a, b) => b.id - a.id);
  const lead = g.role === 'leader';
  // reações (como no Facebook): mostra os emojis do mais escolhido para o menos e o total; tocar abre a escolha
  const REACTS = [[1, '👍', 'Curtir', 'up'], [2, '❤️', 'Amei', 'love'], [-1, '👎', 'Não curtir', 'down']];
  const reacts = (x, small) => {
    const got = REACTS.filter(r => x[r[3]] > 0).sort((p, q) => x[q[3]] - x[p[3]]), total = got.reduce((n, r) => n + x[r[3]], 0);
    const mine = REACTS.find(r => r[0] === x.my);
    const label = total ? `<span class="soc-emo">${got.map(r => r[1]).join('')}</span>${total}` : '👍 Curtir';
    return `<span class="soc-rw"><button class="soc-rb ${mine ? 'on' : ''} ${small ? 'sm' : ''}" data-act="socPicker" data-id="${x.id}" title="${mine ? `Você: ${mine[2]}` : 'Reagir'}">${label}</button>
      ${SOC.picker === x.id ? `<span class="soc-pk">${REACTS.map(r => `<button class="${x.my === r[0] ? 'on' : ''}" data-act="socReact" data-id="${x.id}" data-v="${r[0]}" title="${r[2]}">${r[1]}<small>${r[2]}</small></button>`).join('')}</span>` : ''}</span>`;
  };
  const del = x => (x.mine || lead ? `<button class="soc-del" data-act="socPostDel" data-id="${x.id}" title="Apagar">${icon('close')}</button>` : '');
  const box = (id, ph) => `<div class="soc-reply"><input class="inp" id="rp${id}" maxlength="200" placeholder="${ph}" autocomplete="off"><button class="btn-main sm" data-act="socGPost" data-p="${id}">Enviar</button></div>`;
  const comment = c => {
    const reps = kids(c.id), open = SOC.open['c' + c.id];
    return `<div class="soc-cm"><span class="soc-av sm" ${personAct(c.uid)}>${avatarOf(c.avatar)}</span><div class="grow">
        <div class="soc-bub"><b ${personAct(c.uid)}>${esc(c.name || 'Jogador')}</b>${del(c)}<p>${esc(c.body)}</p></div>
        <div class="soc-cma">${reacts(c, true)}<button class="soc-rb" data-act="socReply" data-id="${c.id}">Responder</button><span>${when(c.at)}</span></div>
        ${reps.length ? (open ? reps.map(r => `<div class="soc-cm rep"><span class="soc-av sm" ${personAct(r.uid)}>${avatarOf(r.avatar)}</span><div class="grow">
            <div class="soc-bub"><b ${personAct(r.uid)}>${esc(r.name || 'Jogador')}</b>${del(r)}<p>${esc(r.body)}</p></div>
            <div class="soc-cma">${reacts(r, true)}<button class="soc-rb" data-act="socReply" data-id="${c.id}">Responder</button><span>${when(r.at)}</span></div></div></div>`).join('')
            + `<button class="soc-more" data-act="socOpen" data-k="c${c.id}">Ocultar respostas</button>`
          : `<button class="soc-more" data-act="socOpen" data-k="c${c.id}">↳ Ver ${reps.length} ${reps.length === 1 ? 'resposta' : 'respostas'}</button>`) : ''}
        ${SOC.replyTo === c.id ? box(c.id, `Responder a ${esc(c.name || 'Jogador')}…`) : ''}</div></div>`;
  };
  return `<div class="soc-new"><textarea class="inp" id="gpost" maxlength="200" rows="2" placeholder="Escreva um recado para a guilda…"></textarea><button class="btn-main sm" data-act="socGPost">Publicar</button></div>
    ${roots.map(x => {
      const cms = kids(x.id), open = SOC.open['p' + x.id], total = all.filter(y => y.root === x.id && y.id !== x.id).length;
      return `<div class="soc-post ${x.mine ? 'mine' : ''}">
        <div class="soc-ph"><span class="soc-av" ${personAct(x.uid)}>${avatarOf(x.avatar)}</span><div class="grow"><b ${personAct(x.uid)}>${esc(x.name || 'Jogador')}</b><small>${when(x.at)}</small></div>${del(x)}</div>
        <p>${esc(x.body)}</p>
        <div class="soc-cnt">${reacts(x)}<button class="soc-rb" data-act="socOpen" data-k="p${x.id}">${total ? `${total} ${total === 1 ? 'comentário' : 'comentários'}` : 'Comentar'}</button></div>
        ${open ? `<div class="soc-cms">${cms.map(comment).join('')}${box(x.id, 'Escreva um comentário…')}</div>` : ''}
      </div>`; }).join('') || '<p class="empty-msg">Nenhum recado ainda. Escreva o primeiro!</p>'}`;
}
async function guildLoad() {
  const box = $('#socbody'); if (!box) return;
  try {
    SOC.guild = await sRpc('guild_info');
    if (current !== 'guild') return;
    if (!SOC.guild) { box.innerHTML = guildNoneHTML(null); guildSearch(''); bindGuildSearch(); return; }
    box.innerHTML = guildHTML(SOC.guild);
    if (SOC.gtab === 'rank') guildRank();
  } catch (e) { box.innerHTML = `<p class="empty-msg">${esc(socialErr(e))}</p>`; }
}
async function guildSearch(q) {
  try { const list = await sRpc('guild_search', { p_q: q }); const b = $('#glist'); if (b) b.innerHTML = guildListHTML(list); }
  catch (e) { const b = $('#glist'); if (b) b.innerHTML = `<p class="empty-msg">${esc(socialErr(e))}</p>`; }
}
function bindGuildSearch() {
  const q = $('#gq'); if (!q) return; let t;
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => guildSearch(q.value.trim()), 350); });
}
async function guildRank() {
  try {
    const list = await sRpc('guild_ranking'); const b = $('#grank'); if (!b) return;
    b.innerHTML = list.map((g, i) => `<div class="li rk-row ${g.mine ? 'on' : ''}"><div class="rk-n">${i + 1}</div>${emblemHTML(g)}<div class="grow"><b>${esc(g.name)}</b><small>${g.members} membros · ${g.wins} vitórias na semana</small></div><b class="rk-pts">${g.power}</b></div>`).join('')
      + '<p class="pvp-intro small">Força = soma dos pontos de ranking dos membros.</p>';
  } catch (e) { const b = $('#grank'); if (b) b.innerHTML = `<p class="empty-msg">${esc(socialErr(e))}</p>`; }
}
const guildSet = g => { SOC.guild = g; if (current === 'guild') { const b = $('#socbody'); if (b) b.innerHTML = g ? guildHTML(g) : guildNoneHTML(null); if (!g) { guildSearch(''); bindGuildSearch(); } if (g && SOC.gtab === 'rank') guildRank(); } };

/* ---------------- Troca ---------------- */
async function tradeLoad() {
  const box = $('#socbody'); if (!box) return;
  try {
    const [d, mk] = await Promise.all([sRpc('trade_list'), sRpc('market_list').catch(e => ({ error: e }))]);
    SOC.trade = d; SOC.market = mk.error ? null : mk;
    await needCards([...d.incoming, ...d.outgoing, ...d.recent].flatMap(t => [t.give, t.want, t.got, t.gave].filter(Boolean))
      .concat(SOC.market ? [...mk.open, ...mk.mine, ...mk.sold].flatMap(m => [m.card, m.want].filter(Boolean)) : []));
    if (current !== 'trade') return;
    const offer = (t, inc) => `<div class="soc-trade">
        <div class="soc-tw"><b ${personAct(t.who.id)}>${esc(t.who.name)}</b><small>${inc ? 'quer trocar com você' : 'ainda não respondeu'}</small></div>
        <div class="soc-tc"><div><small>${inc ? 'Você recebe' : 'Você dá'}</small>${miniCard(t.give)}</div><span class="soc-arrow">${icon('trade')}</span><div><small>${inc ? 'Você dá' : 'Você recebe'}</small>${miniCard(t.want)}</div></div>
        <div class="soc-ta">${inc ? `<button class="pill" data-act="socTrNo" data-id="${t.id}">Recusar</button><button class="btn-main sm" data-act="socTrYes" data-id="${t.id}">Aceitar</button>`
          : `<button class="pill" data-act="socTrCancel" data-id="${t.id}">Cancelar oferta</button>`}</div></div>`;
    const ST = { done: 'feita', declined: 'recusada', canceled: 'cancelada' };
    box.innerHTML = `<div class="col-panel pvp">
        <p class="pvp-intro">Troque cartas <b>repetidas</b> com qualquer jogador (toque nele e escolha Trocar) ou com a <b>comunidade</b> (troca ou compra com essências). As cartas trocadas têm a <b>mesma raridade</b>, e cada um fica com pelo menos 1 cópia.</p>
        <button class="btn-main" style="width:100%" data-act="socTradeNew">Nova troca</button>
        <div class="col-search-w" style="margin-top:12px">${icon('search')}<input class="col-search" id="mkq" placeholder="Procurar carta na comunidade…" autocomplete="off" value="${esc(SOC.mkq || '')}"></div></div>
      <div class="list">
        <h3 class="pvp-h">Trocas da comunidade</h3>
        <div id="mklist">${marketListHTML()}</div>
        ${SOC.market && SOC.market.mine.length ? `<h3 class="pvp-h">Seus anúncios na comunidade</h3>${SOC.market.mine.map(m => marketRow(m, true)).join('')}` : ''}
        ${d.incoming.length ? `<h3 class="pvp-h">Ofertas para você</h3>${d.incoming.map(t => offer(t, true)).join('')}` : ''}
        ${d.outgoing.length ? `<h3 class="pvp-h">Suas ofertas</h3>${d.outgoing.map(t => offer(t, false)).join('')}` : ''}
        ${!d.incoming.length && !d.outgoing.length ? '<p class="empty-msg">Nenhuma oferta esperando resposta.</p>' : ''}
        ${SOC.market && SOC.market.sold.length ? `<h3 class="pvp-h">Últimas da comunidade</h3>${SOC.market.sold.map(m => {
          const sold = m.seller.id === myUid(), who = sold ? m.buyer || {} : m.seller;
          return `<div class="li soc-hist" ${personAct(who.id)}><div class="grow"><b>${sold ? 'Você vendeu' : 'Você pegou'} ${esc(cardName(m.card))}</b>
            <small>${sold ? 'para' : 'de'} ${esc(who.name || 'Jogador')} · ${m.paid === 'gold' ? `${m.price} essências` : `troca por ${esc(cardName(m.want))}`}</small></div></div>`; }).join('')}` : ''}
        ${d.recent.length ? `<h3 class="pvp-h">Últimas trocas</h3>${d.recent.map(t => `<div class="li soc-hist" ${personAct(t.who.id)}><div class="grow"><b>${esc(t.who.name)} · ${ST[t.status] || t.status}</b>
          <small>${t.status === 'done' ? `Você recebeu ${esc(cardName(t.got))} e deu ${esc(cardName(t.gave))}` : `${esc(cardName(t.gave))} ⇄ ${esc(cardName(t.got))}`}</small></div></div>`).join('')}` : ''}
      </div>`;
    const q = $('#mkq', box); if (q) q.addEventListener('input', () => { SOC.mkq = q.value; const l = $('#mklist'); if (l) l.innerHTML = marketListHTML(); });
  } catch (e) { box.innerHTML = `<p class="empty-msg">${esc(socialErr(e))}</p>`; }
}
/* ---------------- Comunidade: anúncios de cartas para comprar com essências ou trocar ---------------- */
const normTxt = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function marketRow(m, mine) {
  return `<div class="li mk-row" ${mine ? '' : `data-act="mkOpen" data-id="${m.id}"`}>
    <div class="mk-card" data-act="zoom" data-id="${m.card}">${miniCard(m.card)}</div>
    <div class="grow"><b>${esc(cardName(m.card))}</b>${mine ? '' : `<small><span class="mk-link" ${personAct(m.seller.id)}>${esc(m.seller.name)}</span></small>`}
      <div class="mk-deal">${m.price ? `<span class="mk-gold">${icon('essencia')} ${m.price}</span>` : ''}${m.price && m.want ? '<i>ou</i>' : ''}${m.want ? `<span class="mk-swap">${icon('trade')} ${esc(cardName(m.want))}</span>` : ''}</div></div>
    ${mine ? `<button class="pill" data-act="mkCancel" data-id="${m.id}">Retirar</button>` : icon('chev')}</div>`;
}
function marketListHTML() {
  if (!SOC.market) return '<p class="empty-msg">A comunidade ainda não está disponível no servidor.</p>';
  const q = normTxt(SOC.mkq).trim();
  const list = SOC.market.open.filter(m => !q || normTxt(cardName(m.card)).includes(q) || normTxt(cardName(m.want)).includes(q));
  return list.map(m => marketRow(m, false)).join('') || `<p class="empty-msg">${q ? 'Nenhum anúncio com essa carta.' : 'Nenhum anúncio ainda. Seja o primeiro: Nova troca → Comunidade.'}</p>`;
}
function marketOpen(m) {
  modal(`<div class="mod"><button class="mod-close" data-act="closeModal" aria-label="Fechar">${icon('close')}</button><h3>${esc(cardName(m.card))}</h3>
    <div style="width:56%;margin:0 auto 10px">${miniCard(m.card)}</div>
    <p style="text-align:center;color:#7d889a">Anunciada por <a class="mk-link" data-act="socPerson" data-id="${m.seller.id}">${esc(m.seller.name)}</a> · Você tem ${owned(m.card)}</p>
    <div class="pvp-btns">
      ${m.price ? `<button class="btn-main" data-act="mkBuy" data-id="${m.id}" data-m="gold" ${S.gold < m.price ? 'disabled' : ''}>Comprar por ${m.price} essências</button>
        ${S.gold < m.price ? `<p class="dev-note" style="text-align:center">Você tem ${S.gold} essências.</p>` : ''}` : ''}
      ${m.want ? `<button class="${m.price ? 'pill' : 'btn-main'}" data-act="mkBuy" data-id="${m.id}" data-m="card" ${m.can_card ? '' : 'disabled'}>Trocar por ${esc(cardName(m.want))}</button>
        ${m.can_card ? '' : `<p class="dev-note" style="text-align:center">Para trocar, você precisa ter ${esc(cardName(m.want))} repetida.</p>`}` : ''}
    </div></div>`);
}
// anunciar na comunidade: 1) carta repetida, 2) preço e/ou carta pedida em troca (mesma raridade)
async function marketBuilder() {
  try {
    const mine = await sRpc('my_dupes');
    await needCards(mine.map(x => x.id));
    SOC.mkb = { mine, card: null, price: '', want: null, q: '' };
    marketBuilderRender();
  } catch (e) { sFail(e); }
}
function marketBuilderRender() {
  const B = SOC.mkb; if (!B) return;
  const rar = B.card ? B.mine.find(x => x.id === B.card).rarity : null;
  const q = normTxt(B.q);
  const wants = rar == null ? [] : CARDS.filter(c => c.rarity === rar && c.id !== B.card && c.active !== false && (!q || normTxt(c.name).includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const y = ($('.dev-pl') || {}).scrollTop || 0;
  modal(`<div class="mod dev-pick"><button class="mod-close" data-act="closeModal" aria-label="Fechar">${icon('close')}</button>
    <h3>Anunciar na comunidade</h3><p class="dev-note" style="text-align:center">Qualquer jogador pode comprar com essências ou trocar pela carta que você pedir.</p>
    <div class="dev-pl">
      <h4 class="dev-h">1. Carta que você oferece (suas repetidas)</h4>
      <div class="soc-grid">${B.mine.map(x => `<div class="soc-pick ${B.card === x.id ? 'on' : ''}" data-act="mkPick" data-id="${x.id}">${miniCard(x.id)}<span>${x.n}×</span></div>`).join('') || '<p class="empty-msg">Você não tem cartas repetidas.</p>'}</div>
      ${B.card ? `<h4 class="dev-h">2. Vender por essências (opcional)</h4>
        <input class="inp" id="mkprice" type="number" inputmode="numeric" min="1" max="9999" placeholder="Preço em essências" value="${esc(B.price)}">
        <h4 class="dev-h">3. Aceitar troca por (opcional, ${rarityTrio(rar)} ${RARITY_NAMES[rar]})</h4>
        ${B.want ? `<div class="li mk-row"><div class="mk-card">${miniCard(B.want)}</div><div class="grow"><b>${esc(cardName(B.want))}</b></div><button class="pill" data-act="mkWant" data-id="">Tirar</button></div>` : `
        <div class="col-search-w">${icon('search')}<input class="col-search" id="mkwq" placeholder="Buscar carta…" autocomplete="off" value="${esc(B.q)}"></div>
        <div class="soc-grid" style="margin-top:8px">${wants.map(c => `<div class="soc-pick" data-act="mkWant" data-id="${c.id}">${miniCard(c.id)}</div>`).join('') || '<p class="empty-msg">Nenhuma carta.</p>'}</div>`}` : ''}
    </div>
    <div class="mod-foot"><button class="btn-main" data-act="mkPublish" ${B.card ? '' : 'disabled'}>Publicar anúncio</button></div></div>`);
  const pl = $('.dev-pl'); if (pl) pl.scrollTop = y;
  const pr = $('#mkprice'); if (pr) pr.addEventListener('input', () => { B.price = pr.value; });
  const wq = $('#mkwq'); if (wq) wq.addEventListener('input', () => { B.q = wq.value; const pos = wq.selectionStart; marketBuilderRender(); const w2 = $('#mkwq'); if (w2) { w2.focus(); w2.setSelectionRange(pos, pos); } });
}
// escolher com quem trocar: amigos e membros da guilda
async function tradePartners() {
  const [f, g] = await Promise.all([sRpc('friends_list').catch(() => null), sRpc('guild_info').catch(() => null)]);
  SOC.friends = f || SOC.friends; SOC.guild = g;
  const all = new Map();
  [...((f && f.friends) || []), ...((g && g.members) || [])].forEach(p => { if (p.id !== myUid()) all.set(p.id, p); });
  return [...all.values()];
}
// montar a troca: 1) carta que você dá, 2) carta que você recebe (mesma raridade)
async function tradeBuilder(who) {
  try {
    const d = await sRpc('trade_cards', { p_other: who.id });
    await needCards([...d.mine, ...d.theirs].map(x => x.id));
    SOC.pick = { who, d, give: null, want: null };
    tradeBuilderRender();
  } catch (e) { sFail(e); }
}
function tradeBuilderRender() {
  const P = SOC.pick; if (!P) return;
  const rar = P.give ? P.d.mine.find(x => x.id === P.give).rarity : null;
  const theirs = P.d.theirs.filter(x => rar == null || x.rarity === rar);
  const grid = (list, k, sel) => list.map(x => `<div class="soc-pick ${sel === x.id ? 'on' : ''}" data-act="socTrPick" data-k="${k}" data-id="${x.id}">${miniCard(x.id)}<span>${x.n}×</span></div>`).join('');
  modal(`<div class="mod dev-pick"><button class="mod-close" data-act="closeModal" aria-label="Fechar">${icon('close')}</button>
    <h3>Troca com ${esc(P.who.name)}</h3><p class="dev-note" style="text-align:center">Escolha uma repetida sua e uma repetida da outra pessoa, da mesma raridade.</p>
    <div class="dev-pl">
      <h4 class="dev-h">1. Você dá (suas repetidas)</h4>
      <div class="soc-grid">${grid(P.d.mine, 'give', P.give) || '<p class="empty-msg">Você não tem cartas repetidas.</p>'}</div>
      <h4 class="dev-h">2. Você recebe ${rar ? `(${rarityTrio(rar)} ${RARITY_NAMES[rar]})` : ''}</h4>
      ${P.give ? `<div class="soc-grid">${grid(theirs, 'want', P.want) || `<p class="empty-msg">${esc(P.who.name)} não tem repetidas dessa raridade.</p>`}</div>` : '<p class="dev-note">Escolha primeiro a carta que você dá.</p>'}
    </div>
    <div class="mod-foot"><button class="btn-main" data-act="socTrSend" ${P.give && P.want ? '' : 'disabled'}>Enviar oferta</button></div></div>`);
}

/* ---------------- telas ---------------- */
Object.assign(SCREENS, {
  friends: { tab: 'social', render() { return `<div class="col">${sHead('Amigos')}<div id="socbody">${sOn() ? sLoading : offlineHTML}</div></div>`; },
    bind() { if (sOn()) { socialTouch(); friendsLoad(); } } },
  guild: { tab: 'social', render() { return `<div class="col">${sHead('Guilda')}<div id="socbody">${sOn() ? sLoading : offlineHTML}</div></div>`; },
    bind() { if (sOn()) guildLoad(); } },
  trade: { tab: 'social', render() { return `<div class="col">${sHead('Troca')}<div id="socbody">${sOn() ? sLoading : offlineHTML}</div></div>`; },
    bind() { if (sOn()) { if (typeof econLoad === 'function') econLoad(); tradeLoad(); } } },
});
// avisos na tela do Espaço Social (pedidos, desafios, ofertas)
{
  const socBind = SCREENS.social.bind;
  SCREENS.social.bind = (el, p) => {
    if (socBind) socBind(el, p);
    if (!sOn()) return;
    const dot = (act, n) => { const b = $(`[data-act="${act}"]`, el); if (b && n) b.insertAdjacentHTML('beforeend', `<span class="red-dot" style="top:10px;right:14px"></span>`); };
    sRpc('friends_list').then(d => dot('socFriends', d.incoming.length + d.challenges.length)).catch(() => {});
    sRpc('trade_list').then(d => dot('socTrade', d.incoming.length)).catch(() => {});
    sRpc('guild_info').then(g => dot('socGuild', g && g.role === 'leader' ? g.requests.length : 0)).catch(() => {});
  };
}

/* ---------------- ações ---------------- */
const reloadSoc = () => { if (current === 'friends') friendsLoad(); else if (current === 'guild') guildLoad(); else if (current === 'trade') tradeLoad(); };
Object.assign(ACT, {
  socFriends: () => go('friends'), socGuild: () => go('guild'), socTrade: () => go('trade'),
  socCopyId: async () => { try { await navigator.clipboard.writeText(supportId()); toast('ID copiado'); } catch (e) { toast('Seu ID: ' + supportId()); } },
  socAdd: async () => {
    const v = (($('#socadd') || {}).value || '').trim();
    if (v.replace(/\D/g, '').length !== 9) { toast('Digite o ID de 9 números (123-456-789)'); return; }
    try { const r = await sRpc('friend_request', { p_code: v }); toast(r.accepted ? `Agora você e ${r.friend.name} são amigos!` : `Pedido enviado para ${r.friend.name}`); friendsLoad(); } catch (e) { sFail(e); }
  },
  socFrYes: async d => { try { await sRpc('friend_respond', { p_from: d.id, p_accept: true }); toast('Pedido aceito'); closeModal(); reloadSoc(); } catch (e) { sFail(e); } },
  socFrNo: async d => { try { await sRpc('friend_respond', { p_from: d.id, p_accept: false }); friendsLoad(); } catch (e) { sFail(e); } },
  socFrCancel: async d => { try { await sRpc('friend_remove', { p_other: d.id }); friendsLoad(); } catch (e) { sFail(e); } },
  socFrRemove: d => modal(`<div class="mod"><h3>Desfazer amizade?</h3><div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button>
      <button class="pill soc-red" data-act="socFrRemoveOk" data-id="${d.id}">Desfazer</button></div></div>`),
  socFrRemoveOk: async d => { closeModal(); try { await sRpc('friend_remove', { p_other: d.id }); toast('Amizade desfeita'); friendsLoad(); } catch (e) { sFail(e); } },
  socPerson: d => d.id === myUid() ? profileModal() : personModal(personById(d.id) || { id: d.id, name: '' }),   // perfil de amigos, pedidos e desafios (igual ao da guilda)
  socChallenge: async d => {
    const ids = pvpDeck();
    const why = deckProblem(ids); if (why) { toast(why); return; }
    closeModal();
    try { const r = await sRpc('friend_challenge', { p_other: d.id, p_name: S.name, p_deck: ids }); toast('Desafio enviado!'); go('pvpWait', { id: r.id, code: r.code }); } catch (e) { sFail(e); }
  },
  socChYes: async d => {
    const ids = pvpDeck();
    const why = deckProblem(ids); if (why) { toast(why); return; }
    try { const r = await sRpc('pvp_join', { p_code: d.code, p_name: S.name, p_deck: ids }); pvpEnter(r.id); } catch (e) { sFail(e); friendsLoad(); }
  },
  socChNo: async d => { try { await sRpc('challenge_decline', { p_id: d.id }); friendsLoad(); } catch (e) { sFail(e); } },
  // guilda
  socGCreate: async () => {
    const name = (($('#gname') || {}).value || '').trim();
    if (name.length < 3) { toast('O nome precisa ter pelo menos 3 letras'); return; }
    try { guildSet(await sRpc('guild_create', { p_name: name, p_type: $('#gtype').value, p_color: $('#gcolor').value, p_open: $('#gopen').checked })); toast('Guilda criada!'); } catch (e) { sFail(e); }
  },
  socGJoin: async d => {
    try { const r = await sRpc('guild_join', { p_id: d.id }); if (r.joined) { toast('Você entrou na guilda!'); guildSet(r.guild); } else { toast('Pedido enviado ao líder'); guildSearch((($('#gq') || {}).value || '').trim()); } } catch (e) { sFail(e); }
  },
  socGCancelReq: async d => { try { await sRpc('guild_cancel_request', { p_id: d.id }); guildSearch((($('#gq') || {}).value || '').trim()); } catch (e) { sFail(e); } },
  socGTab: d => { SOC.gtab = d.t; if (d.t === 'set') SOC.gset = null; SOC.replyTo = null; guildSet(SOC.guild); },
  socGPerson: d => { const p = (SOC.guild.members || []).find(x => x.id === d.id); if (p) personModal(p, { guild: true }); },
  socGReq: async d => { try { guildSet(await sRpc('guild_respond', { p_user: d.id, p_accept: d.ok === '1' })); toast(d.ok === '1' ? 'Novo membro na guilda!' : 'Pedido recusado'); } catch (e) { sFail(e); guildLoad(); } },
  socGKick: async d => { closeModal(); try { guildSet(await sRpc('guild_kick', { p_user: d.id })); toast('Membro removido'); } catch (e) { sFail(e); } },
  socGTransfer: async d => { closeModal(); try { guildSet(await sRpc('guild_transfer', { p_user: d.id })); toast('Liderança passada'); } catch (e) { sFail(e); } },
  socGIcon: d => { SOC.gset.type = d.t; SOC.gset.icon = ''; guildSet(SOC.guild); },
  socGSave: async () => {
    const st = SOC.gset, g = SOC.guild;
    try {
      guildSet(await sRpc('guild_settings', { p_open: $('#gopen').checked, p_type: st.type, p_color: st.color, p_icon: st.icon === (g.icon || '') ? null : st.icon }));
      SOC.gset = null; guildSet(SOC.guild); toast('Guilda atualizada');
    } catch (e) { sFail(e); }
  },
  socGPost: async d => {
    const parent = d && d.p ? +d.p : null, i = parent ? $('#rp' + parent) : $('#gpost'), v = ((i || {}).value || '').trim(); if (!v) return;
    try {
      const g = await sRpc('guild_post', { p_body: v, p_parent: parent });
      if (parent) { const par = g.posts.find(x => x.id === parent); if (par) { SOC.open['p' + (par.root || par.id)] = true; if (par.parent != null) SOC.open['c' + par.id] = true; } SOC.replyTo = null; }
      guildSet(g);
    } catch (e) { sFail(e); }
  },
  socPicker: d => { SOC.picker = SOC.picker === +d.id ? null : +d.id; guildSet(SOC.guild); },
  socReact: async d => {
    const x = (SOC.guild.posts || []).find(y => y.id === +d.id); if (!x) return;
    SOC.picker = null;
    try { guildSet(await sRpc('guild_react', { p_id: +d.id, p_v: x.my === +d.v ? 0 : +d.v })); } catch (e) { sFail(e); }
  },
  socOpen: d => { SOC.open[d.k] = !SOC.open[d.k]; guildSet(SOC.guild); },
  socComment: d => { SOC.open['p' + d.id] = true; SOC.replyTo = null; guildSet(SOC.guild); const i = $('#rp' + d.id); if (i) i.focus(); },
  socReply: d => { SOC.replyTo = +d.id; SOC.open['c' + d.id] = true; guildSet(SOC.guild); const i = $('#rp' + d.id); if (i) i.focus(); },
  socPostDel: d => modal(`<div class="mod"><h3>Apagar?</h3><p style="text-align:center;color:#7d889a">Os comentários e respostas vão junto.</p>
      <div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button><button class="pill soc-red" data-act="socPostDelOk" data-id="${d.id}">Apagar</button></div></div>`),
  socPostDelOk: async d => { closeModal(); try { guildSet(await sRpc('guild_post_delete', { p_id: +d.id })); } catch (e) { sFail(e); } },
  socFrAdd: async d => {
    try { const r = await sRpc('friend_request', { p_code: d.code }); toast(r.accepted ? `Agora você e ${r.friend.name} são amigos!` : `Pedido enviado para ${r.friend.name}`); closeModal(); reloadSoc(); } catch (e) { sFail(e); }
  },
  socGClaim: async () => { try { const r = await econ('guild_claim'); toast(`+${r.gold} essências!`); guildSet(r.guild); } catch (e) { sFail(e); } },
  socGLeave: () => {
    const g = SOC.guild, last = g && g.members.length === 1;
    modal(`<div class="mod"><h3>Sair da guilda?</h3><p style="text-align:center;color:#7d889a">${last ? 'Você é o último membro: a guilda vai acabar.' : g && g.role === 'leader' ? 'A liderança passa para o membro mais antigo.' : 'Você pode entrar de novo depois (se houver vaga).'}</p>
      <div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button><button class="pill soc-red" data-act="socGLeaveOk">Sair</button></div></div>`);
  },
  socGLeaveOk: async () => { closeModal(); try { await sRpc('guild_leave'); toast('Você saiu da guilda'); SOC.gtab = 'members'; guildSet(null); } catch (e) { sFail(e); } },
  // troca
  socTradeNew: async () => {
    try {
      const list = await tradePartners();
      modal(`<div class="mod"><button class="mod-close" data-act="closeModal" aria-label="Fechar">${icon('close')}</button><h3>Trocar com quem?</h3>
        <div class="list" style="padding:0;max-height:55cqh;overflow:auto">
          <div class="li soc-p mk-comm" data-act="mkNew"><span class="soc-av mk-ic">${icon('people')}</span><div class="grow"><b>Comunidade</b>
            <small>Anuncie uma carta repetida para qualquer jogador trocar ou comprar com essências</small></div>${icon('chev')}</div>
          ${list.length ? `<h4 class="dev-h">Amigos e guilda</h4>${list.map(p => personHTML(p, icon('chev'), `data-act="socTradeWith" data-id="${p.id}"`)).join('')}` : ''}</div></div>`);
    } catch (e) { sFail(e); }
  },
  mkNew: () => { closeModal(); marketBuilder(); },
  mkPick: d => { const B = SOC.mkb; B.card = d.id; const r = B.mine.find(x => x.id === d.id).rarity; if (B.want && CARD[B.want] && CARD[B.want].rarity !== r) B.want = null; marketBuilderRender(); },
  mkWant: d => { SOC.mkb.want = d.id || null; marketBuilderRender(); },
  mkPublish: async () => {
    const B = SOC.mkb; if (!B || !B.card) return;
    const price = Math.round(+B.price || 0);
    if (!price && !B.want) { toast('Coloque um preço em essências ou escolha uma carta para trocar.'); return; }
    try { await sRpc('market_create', { p_card: B.card, p_price: price || null, p_want: B.want }); closeModal(); SOC.mkb = null; toast('Anúncio publicado na comunidade!'); if (current === 'trade') tradeLoad(); else go('trade'); } catch (e) { sFail(e); }
  },
  mkOpen: d => { const m = SOC.market && SOC.market.open.find(x => x.id === d.id); if (m) marketOpen(m); },
  mkBuy: async d => {
    try {
      const r = await econ('market_buy', { p_id: d.id, p_mode: d.m });
      closeModal(); toast(r.paid === 'gold' ? `Você comprou ${cardName(r.got)} por ${r.price} essências!` : `Troca feita! Você recebeu ${cardName(r.got)}.`); tradeLoad();
    } catch (e) { sFail(e); tradeLoad(); }
  },
  mkCancel: async d => { try { await sRpc('market_cancel', { p_id: d.id }); toast('Anúncio retirado'); tradeLoad(); } catch (e) { sFail(e); } },
  socTradeWith: async d => {
    const p = (SOC.prof && SOC.prof.id === d.id && SOC.prof) || personById(d.id) || (await tradePartners()).find(x => x.id === d.id);
    if (!p) { toast('Abra o perfil do jogador para trocar.'); return; }
    closeModal(); tradeBuilder(p);
  },
  socTrPick: d => {
    const P = SOC.pick; if (!P) return;
    if (d.k === 'give') { P.give = d.id; const r = P.d.mine.find(x => x.id === d.id).rarity; if (P.want && P.d.theirs.find(x => x.id === P.want).rarity !== r) P.want = null; }
    else P.want = d.id;
    const y = ($('.dev-pl') || {}).scrollTop || 0; tradeBuilderRender(); const pl = $('.dev-pl'); if (pl) pl.scrollTop = y;
  },
  socTrSend: async () => {
    const P = SOC.pick; if (!P || !P.give || !P.want) return;
    try { await sRpc('trade_offer', { p_to: P.who.id, p_give: P.give, p_want: P.want }); closeModal(); SOC.pick = null; toast(`Oferta enviada para ${P.who.name}`); if (current === 'trade') tradeLoad(); else go('trade'); } catch (e) { sFail(e); }
  },
  socTrYes: async d => {
    try { const r = await econ('trade_respond', { p_id: d.id, p_accept: true }); toast(`Troca feita! Você recebeu ${cardName(r.got)}.`); tradeLoad(); } catch (e) { sFail(e); tradeLoad(); }
  },
  socTrNo: async d => { try { await sRpc('trade_respond', { p_id: d.id, p_accept: false }); tradeLoad(); } catch (e) { sFail(e); } },
  socTrCancel: async d => { try { await sRpc('trade_cancel', { p_id: d.id }); tradeLoad(); } catch (e) { sFail(e); } },
});
