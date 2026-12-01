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
    limite_trocas: 'Você chegou ao limite de trocas de hoje.', limite_trocas_amigo: 'A outra pessoa chegou ao limite de trocas de hoje.',
    muitas_ofertas: 'Você já tem 5 ofertas esperando resposta.', troca_indisponivel: 'Essa troca não está mais disponível.',
  };
  const k = Object.keys(T).find(x => m.includes(x)); if (k) return T[k];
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
setTimeout(socialTouch, 4000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) socialTouch(); });

/* ---------------- pedaços de tela ---------------- */
const seenTxt = p => (p.online ? 'online agora' : p.seen ? `visto ${new Date(p.seen).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}` : 'offline');
function personHTML(p, right = '', act = '') {
  return `<div class="li soc-p" ${act}><span class="soc-dot ${p.online ? 'on' : ''}"></span>
    <div class="grow"><b>${esc(p.name)}${p.role === 'leader' ? ' <span class="soc-lead">Líder</span>' : ''}</b>
      <small>Nv. ${p.level}${p.ranked ? ` · ${tierHTML(p.rating)} ${p.rating}` : ''}${p.guild && !p.role ? ` · ${esc(p.guild)}` : ''} · ${seenTxt(p)}</small></div>${right}</div>`;
}
const sHead = (title, back = 'social') => `<div class="top-back"><button class="round" data-act="go" data-to="${back}">${icon('back')}</button></div>
  <h1 class="sec-title">${title}</h1><div class="rainbow"></div>`;
const sLoading = '<p class="empty-msg">Carregando…</p>';
const offlineHTML = '<p class="empty-msg">Entre na sua conta para usar o Espaço Social.</p>';
const emblemHTML = g => `<span class="soc-emb" style="--gc:${esc(g.color || '#4fd0c1')}">${typeIcon(g.type || 'fogo')}</span>`;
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
      ${sec('Desafios para você', d.challenges.map(c => personHTML(c.from, `<button class="pill" data-act="socChNo" data-id="${c.id}">Recusar</button><button class="btn-main sm" data-act="socChYes" data-code="${esc(c.code)}">Jogar</button>`)).join(''))}
      ${sec('Pedidos de amizade', d.incoming.map(p => personHTML(p, `<button class="pill" data-act="socFrNo" data-id="${p.id}">Recusar</button><button class="btn-main sm" data-act="socFrYes" data-id="${p.id}">Aceitar</button>`)).join(''))}
      <h3 class="pvp-h">Amigos (${d.friends.length})</h3>
      ${d.friends.map(p => personHTML(p, icon('chev'), `data-act="socPerson" data-id="${p.id}"`)).join('') || '<p class="empty-msg">Ainda sem amigos. Adicione pelo ID de Suporte.</p>'}
      ${sec('Pedidos enviados', d.outgoing.map(p => personHTML(p, `<button class="pill" data-act="socFrCancel" data-id="${p.id}">Cancelar</button>`)).join(''))}
    </div>`;
}
async function friendsLoad() {
  const box = $('#socbody'); if (!box) return;
  try { SOC.friends = await sRpc('friends_list'); if (current === 'friends') box.innerHTML = friendsBody(SOC.friends); }
  catch (e) { box.innerHTML = `<p class="empty-msg">${esc(socialErr(e))}</p>`; }
}
// janela com as ações sobre uma pessoa (amigo ou membro da guilda)
function personModal(p, { guild } = {}) {
  const lead = SOC.guild && SOC.guild.role === 'leader' && guild && p.id !== myUid();
  const me = p.id === myUid();
  modal(`<div class="mod"><button class="mod-close" data-act="closeModal" aria-label="Fechar">${icon('close')}</button><h3>${esc(p.name)}</h3>
    <p style="text-align:center;color:#7d889a">Nv. ${p.level}${p.ranked ? ` · ${tierHTML(p.rating)} ${p.rating} pontos` : ''} · ${seenTxt(p)}${p.guild ? `<br>Guilda: ${esc(p.guild)}` : ''}</p>
    ${me ? '' : `<div class="pvp-btns"><button class="btn-main" data-act="socChallenge" data-id="${p.id}">Desafiar</button>
      <button class="pill" data-act="socTradeWith" data-id="${p.id}">Propor troca</button>
      ${lead ? `<button class="pill" data-act="socGTransfer" data-id="${p.id}">Tornar líder</button><button class="pill soc-red" data-act="socGKick" data-id="${p.id}">Remover da guilda</button>` : ''}
      ${!guild ? `<button class="pill soc-red" data-act="socFrRemove" data-id="${p.id}">Desfazer amizade</button>` : ''}</div>`}</div>`);
}
const personById = id => [...((SOC.friends && SOC.friends.friends) || []), ...((SOC.guild && SOC.guild.members) || [])].find(p => p.id === id);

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
  if (SOC.gtab === 'members') body = g.members.map(p => personHTML(p, p.id === myUid() ? '<small>você</small>' : icon('chev'), p.id === myUid() ? '' : `data-act="socGPerson" data-id="${p.id}"`)).join('');
  if (SOC.gtab === 'board') body = `<div class="dk-ren"><input class="inp" id="gpost" maxlength="200" placeholder="Escreva um recado para a guilda…" autocomplete="off"><button class="btn-main" data-act="socGPost">Enviar</button></div>
    ${g.posts.map(x => `<div class="soc-post ${x.mine ? 'mine' : ''}"><b>${esc(x.name || 'Jogador')}</b><small>${new Date(x.at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</small><p>${esc(x.body)}</p></div>`).join('') || '<p class="empty-msg">Nenhum recado ainda.</p>'}`;
  if (SOC.gtab === 'rank') body = '<div id="grank">' + sLoading + '</div>';
  if (SOC.gtab === 'req') body = g.requests.map(p => personHTML(p, `<button class="pill" data-act="socGReq" data-id="${p.id}" data-ok="0">Recusar</button><button class="btn-main sm" data-act="socGReq" data-id="${p.id}" data-ok="1">Aceitar</button>`)).join('') || '<p class="empty-msg">Nenhum pedido.</p>';
  if (SOC.gtab === 'set') body = `<div class="col-panel" style="margin:0">
      <div class="ff-row"><div class="ff-f"><span>Emblema</span>${sel('id="gtype"', g.type, ELEMENTS.map(t => [t, TYPES[t].n]))}</div><div class="ff-f"><span>Cor</span><input class="fi dev-color" type="color" id="gcolor" value="${esc(g.color)}"></div></div>
      <label class="ff-f ff-chk"><input type="checkbox" id="gopen" ${g.open ? 'checked' : ''}><span>Qualquer um pode entrar (sem pedido)</span></label>
      <button class="btn-main" style="width:100%" data-act="socGSave">Salvar</button></div>`;
  return `<div class="col-panel pvp soc-g">
      <div class="soc-gh">${emblemHTML(g)}<div class="grow"><b>${esc(g.name)}</b><small>${g.members.length}/${g.max} membros · ${g.open ? 'aberta' : 'por pedido'} · você é ${lead ? 'líder' : 'membro'}</small></div></div>
      <div class="soc-mis"><div class="soc-mis-t"><b>Missão da semana</b><span>${icon('coin', 'gold')} ${m.gold} para cada membro</span></div>
        <small>A guilda vence ${m.goal} batalhas (Solo e online, somando todos)</small>
        <div class="miss-prog"><i style="width:${pct}%"></i></div><div class="soc-mis-n">${m.wins}/${m.goal}</div>
        ${m.claimed ? '<div class="soc-mis-ok">✓ Resgatado esta semana</div>' : m.wins >= m.goal ? '<button class="btn-main" style="width:100%" data-act="socGClaim">Resgatar</button>' : ''}</div>
    </div>
    <div class="dev-tabs">${tabs.map(([k, n]) => `<button class="${SOC.gtab === k ? 'on' : ''}" data-act="socGTab" data-t="${k}">${n}${k === 'req' && g.requests.length ? '<i></i>' : ''}</button>`).join('')}</div>
    <div class="list" style="margin-top:12px">${body}</div>
    <button class="pill soc-red" style="display:block;margin:10px auto 30px" data-act="socGLeave">Sair da guilda</button>`;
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
    const d = SOC.trade = await sRpc('trade_list');
    await needCards([...d.incoming, ...d.outgoing, ...d.recent].flatMap(t => [t.give, t.want, t.got, t.gave].filter(Boolean)));
    if (current !== 'trade') return;
    const offer = (t, inc) => `<div class="soc-trade">
        <div class="soc-tw"><b>${esc(t.who.name)}</b><small>${inc ? 'quer trocar com você' : 'ainda não respondeu'}</small></div>
        <div class="soc-tc"><div><small>${inc ? 'Você recebe' : 'Você dá'}</small>${miniCard(t.give)}</div><span class="soc-arrow">${icon('trade')}</span><div><small>${inc ? 'Você dá' : 'Você recebe'}</small>${miniCard(t.want)}</div></div>
        <div class="soc-ta">${inc ? `<button class="pill" data-act="socTrNo" data-id="${t.id}">Recusar</button><button class="btn-main sm" data-act="socTrYes" data-id="${t.id}">Aceitar</button>`
          : `<button class="pill" data-act="socTrCancel" data-id="${t.id}">Cancelar oferta</button>`}</div></div>`;
    const ST = { done: 'feita', declined: 'recusada', canceled: 'cancelada' };
    box.innerHTML = `<div class="col-panel pvp">
        <p class="pvp-intro">Troque cartas <b>repetidas</b> com amigos ou membros da sua guilda. As duas cartas precisam ter a <b>mesma raridade</b>, e cada um fica com pelo menos 1 cópia.</p>
        <p class="pvp-intro"><b>Trocas hoje:</b> restam ${d.left}.</p>
        <button class="btn-main" style="width:100%" data-act="socTradeNew">Nova troca</button></div>
      <div class="list">
        ${d.incoming.length ? `<h3 class="pvp-h">Ofertas para você</h3>${d.incoming.map(t => offer(t, true)).join('')}` : ''}
        ${d.outgoing.length ? `<h3 class="pvp-h">Suas ofertas</h3>${d.outgoing.map(t => offer(t, false)).join('')}` : ''}
        ${!d.incoming.length && !d.outgoing.length ? '<p class="empty-msg">Nenhuma oferta esperando resposta.</p>' : ''}
        ${d.recent.length ? `<h3 class="pvp-h">Últimas trocas</h3>${d.recent.map(t => `<div class="li soc-hist"><div class="grow"><b>${esc(t.who.name)} · ${ST[t.status] || t.status}</b>
          <small>${t.status === 'done' ? `Você recebeu ${esc(cardName(t.got))} e deu ${esc(cardName(t.gave))}` : `${esc(cardName(t.gave))} ⇄ ${esc(cardName(t.got))}`}</small></div></div>`).join('')}` : ''}
      </div>`;
  } catch (e) { box.innerHTML = `<p class="empty-msg">${esc(socialErr(e))}</p>`; }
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
    <h3>Troca com ${esc(P.who.name)}</h3><p class="dev-note" style="text-align:center">Restam ${P.d.left} troca(s) hoje.</p>
    <div class="dev-pl">
      <h4 class="dev-h">1. Você dá (suas repetidas)</h4>
      <div class="soc-grid">${grid(P.d.mine, 'give', P.give) || '<p class="empty-msg">Você não tem cartas repetidas.</p>'}</div>
      <h4 class="dev-h">2. Você recebe ${rar ? `(${'◆'.repeat(rar)})` : ''}</h4>
      ${P.give ? `<div class="soc-grid">${grid(theirs, 'want', P.want) || `<p class="empty-msg">${esc(P.who.name)} não tem repetidas dessa raridade.</p>`}</div>` : '<p class="dev-note">Escolha primeiro a carta que você dá.</p>'}
    </div>
    <div class="mod-foot"><button class="btn-main" data-act="socTrSend" ${P.give && P.want && P.d.left > 0 ? '' : 'disabled'}>Enviar oferta</button></div></div>`);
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
  socFrYes: async d => { try { await sRpc('friend_respond', { p_from: d.id, p_accept: true }); toast('Pedido aceito'); friendsLoad(); } catch (e) { sFail(e); } },
  socFrNo: async d => { try { await sRpc('friend_respond', { p_from: d.id, p_accept: false }); friendsLoad(); } catch (e) { sFail(e); } },
  socFrCancel: async d => { try { await sRpc('friend_remove', { p_other: d.id }); friendsLoad(); } catch (e) { sFail(e); } },
  socFrRemove: d => modal(`<div class="mod"><h3>Desfazer amizade?</h3><div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button>
      <button class="pill soc-red" data-act="socFrRemoveOk" data-id="${d.id}">Desfazer</button></div></div>`),
  socFrRemoveOk: async d => { closeModal(); try { await sRpc('friend_remove', { p_other: d.id }); toast('Amizade desfeita'); friendsLoad(); } catch (e) { sFail(e); } },
  socPerson: d => { const p = personById(d.id); if (p) personModal(p); },
  socChallenge: async d => {
    const ids = pvpDeck();
    if (!ids.some(id => CARD[id].kind === 'criatura')) { toast('Seu baralho precisa de pelo menos 1 personagem'); return; }
    closeModal();
    try { const r = await sRpc('friend_challenge', { p_other: d.id, p_name: S.name, p_deck: ids }); toast('Desafio enviado!'); go('pvpWait', { id: r.id, code: r.code }); } catch (e) { sFail(e); }
  },
  socChYes: async d => {
    const ids = pvpDeck();
    if (!ids.some(id => CARD[id].kind === 'criatura')) { toast('Seu baralho precisa de pelo menos 1 personagem'); return; }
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
  socGTab: d => { SOC.gtab = d.t; guildSet(SOC.guild); },
  socGPerson: d => { const p = (SOC.guild.members || []).find(x => x.id === d.id); if (p) personModal(p, { guild: true }); },
  socGReq: async d => { try { guildSet(await sRpc('guild_respond', { p_user: d.id, p_accept: d.ok === '1' })); toast(d.ok === '1' ? 'Novo membro na guilda!' : 'Pedido recusado'); } catch (e) { sFail(e); guildLoad(); } },
  socGKick: async d => { closeModal(); try { guildSet(await sRpc('guild_kick', { p_user: d.id })); toast('Membro removido'); } catch (e) { sFail(e); } },
  socGTransfer: async d => { closeModal(); try { guildSet(await sRpc('guild_transfer', { p_user: d.id })); toast('Liderança passada'); } catch (e) { sFail(e); } },
  socGSave: async () => { try { guildSet(await sRpc('guild_settings', { p_open: $('#gopen').checked, p_type: $('#gtype').value, p_color: $('#gcolor').value })); toast('Guilda atualizada'); } catch (e) { sFail(e); } },
  socGPost: async () => {
    const i = $('#gpost'), v = ((i || {}).value || '').trim(); if (!v) return;
    try { guildSet(await sRpc('guild_post', { p_body: v })); } catch (e) { sFail(e); }
  },
  socGClaim: async () => { try { const r = await econ('guild_claim'); toast(`+${r.gold} moedas de ouro!`); guildSet(r.guild); } catch (e) { sFail(e); } },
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
        <div class="list" style="padding:0;max-height:55vh;overflow:auto">${list.map(p => personHTML(p, icon('chev'), `data-act="socTradeWith" data-id="${p.id}"`)).join('')
          || '<p class="empty-msg">Adicione amigos ou entre numa guilda para trocar.</p>'}</div></div>`);
    } catch (e) { sFail(e); }
  },
  socTradeWith: async d => {
    let p = personById(d.id);
    if (!p) p = (await tradePartners()).find(x => x.id === d.id);
    if (!p) { toast('Só com amigos ou membros da sua guilda.'); return; }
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
