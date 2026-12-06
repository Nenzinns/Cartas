/* =========================================================
   ÁREA DO DESENVOLVEDOR (contas de desenvolvedor)
   Abas: Cartas (o Editor, em js/forge.js) · Pacotes · Progressão · Missões · Economia.
   Cada aba edita uma cópia (rascunho na memória) e "Publicar" manda para o servidor (save_content, ver
   supabase/dev-content.sql). Os jogadores recebem a versão nova ao abrir o jogo (loadContent em js/online.js).
   ========================================================= */
const DEV = { d: {}, dirty: {}, q: '', pick: null };
const DEV_LIVE = { packs: PACKS, opponents: OPPONENTS, missions: MISSIONS, economy: ECONOMY };
const devGet = k => { if (!DEV.d[k]) DEV.d[k] = clone(DEV_LIVE[k]); return DEV.d[k]; };
const devNewId = p => p + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
const DIFFS = ['Iniciante', 'Intermediário', 'Avançado', 'Especialista'];
const MISS_TABS = [['dia', 'Diária'], ['semana', 'Semanal'], ['mes', 'Mensal'], ['conquista', 'Conquista']];
const MISS_STATS = [['packs', 'Pacotes abertos'], ['wonder', 'Escolhas Misteriosas'], ['battles', 'Batalhas jogadas'], ['wins', 'Vitórias'], ['unique', 'Cartas diferentes na coleção']];
const ECON_FIELDS = [['giftGold', 'Presente diário (moedas)'], ['packGold', 'Preço padrão do pacote (moedas)'], ['winExp', 'EXP padrão por vitória'], ['loseExp', 'EXP padrão por derrota'],
  ['pvpWinExp', 'EXP da vitória online'], ['pvpLoseExp', 'EXP da derrota online'],
  ['guildGoal', 'Guilda: vitórias da missão semanal'], ['guildGold', 'Guilda: moedas da missão (cada membro)'], ['guildMax', 'Guilda: limite de membros']];
// evento da tela inicial (fica junto da Economia; ver BANNERS em js/app.js)
function devEventHTML(e) {
  const ev = e.event || {}, at = f => bindAttr('economy', null, 'event.' + f);
  const cards = CARDS.filter(c => c.active !== false).sort((a, b) => a.name.localeCompare(b.name)).map(c => [c.id, c.name]);
  const date = (f, v) => `<input class="fi" type="date" ${at(f)} value="${esc(v || '')}">`;
  return `<div class="ff-sec"><h4>Evento na tela inicial</h4>
    <label class="ff-ck"><input type="checkbox" ${at('on')} ${ev.on ? 'checked' : ''}>Mostrar o banner do evento</label>
    ${row(dFld('Título', dIn('economy', null, 'event.title', ev.title, 'Ex.: Semana do Fogo'), 'w3'))}
    ${row(dFld('Texto', dIn('economy', null, 'event.text', ev.text, 'Uma frase curta'), 'w3'))}
    ${row(dFld('Cor (elemento)', dSel('economy', null, 'event.type', ev.type || 'fogo', elOpts())), dFld('Ao tocar, abre', dSel('economy', null, 'event.to', ev.to || 'shop', Object.entries(EVENT_TO))))}
    ${row(dFld('Carta no banner', dSel('economy', null, 'event.card', ev.card || '', [['', 'Nenhuma (símbolo do elemento)'], ...cards]), 'w3'))}
    ${row(dFld('Começa em', date('from', ev.from)), dFld('Termina em', date('until', ev.until)))}
    <p class="dev-note">Datas em branco = sem limite (dias em UTC, o último dia incluído). O banner só anuncia: as recompensas do evento são
      definidas nas outras abas (missões, pacotes…).</p></div>`;
}
const elOpts = () => ELEMENTS.map(t => [t, TYPES[t].n]);
const cardName = id => (CARD[id] ? CARD[id].name : id);

/* ---------------- partes da tela ---------------- */
function devTabsHTML(cur) {
  const T = [['forge', 'Cartas'], ['devPacks', 'Pacotes', 'packs'], ['devProg', 'Progressão', 'opponents'], ['devMiss', 'Missões', 'missions'], ['devEcon', 'Economia', 'economy']];
  return `<div class="dev-tabs">${T.map(([s, n, k]) => `<button class="${cur === s ? 'on' : ''}" data-act="go" data-to="${s}">${n}${k && DEV.dirty[k] ? '<i></i>' : ''}</button>`).join('')}</div>`;
}
const devHead = cur => `<div class="top-back"><button class="round" data-act="go" data-to="menu">${icon('back')}</button></div>
  <h1 class="sec-title">Área do desenvolvedor</h1><div class="rainbow"></div>${devTabsHTML(cur)}`;
const devSubHead = (back, title) => `<div class="top-back"><button class="round" data-act="go" data-to="${back}">${icon('back')}</button></div>
  <h1 class="sec-title">${title}</h1><div class="rainbow"></div>`;
function devPubHTML(k) {
  return DEV.dirty[k]
    ? `<div class="dev-pub"><span>Alterações ainda não publicadas</span><button class="pill" data-act="devDiscard" data-k="${k}">Descartar</button><button class="btn-main" data-act="devPublish" data-k="${k}">Publicar</button></div>`
    : `<div class="dev-pub ok"><span>✓ Os jogadores veem esta versão</span></div>`;
}
// campo ligado ao rascunho: data-dk (assunto) · data-di (posição na lista) · data-df (campo, ex.: lines.0)
const bindAttr = (k, i, f, type = 'text') => `data-dk="${k}" ${i == null ? '' : `data-di="${i}"`} data-df="${f}" data-dt="${type}"`;
const dIn = (k, i, f, v, ph = '') => txtIn(bindAttr(k, i, f), v, ph);
const dNum = (k, i, f, v, min = 0, max = 9999) => numIn(bindAttr(k, i, f, 'num'), v ?? 0, min, max);
const dSel = (k, i, f, v, pairs) => sel(bindAttr(k, i, f), v, pairs);
const dFld = (label, html, w = '') => `<div class="ff-f ${w}"><span>${label}</span>${html}</div>`;
const row = (...f) => `<div class="ff-row">${f.join('')}</div>`;

function setPath(o, path, v) {
  const ks = path.split('.'); let t = o;
  ks.slice(0, -1).forEach((k, j) => { if (t[k] == null) t[k] = /^\d+$/.test(ks[j + 1]) ? [] : {}; t = t[k]; });
  t[ks[ks.length - 1]] = v;
}
// mudanças nos campos vão direto para o rascunho (sem redesenhar a tela, para não perder o foco)
function devBind(el, after) {
  const on = e => {
    const t = e.target.closest('[data-df]'); if (!t) return;
    const k = t.dataset.dk, data = devGet(k), obj = t.dataset.di == null ? data : data[+t.dataset.di];
    if (!obj) return;
    let v = t.type === 'checkbox' ? t.checked : t.value;
    if (t.dataset.dt === 'num') v = Math.max(0, Math.round(+v || 0));
    setPath(obj, t.dataset.df, v);
    DEV.dirty[k] = true;
    const pub = $('#devpub', el); if (pub) pub.innerHTML = devPubHTML(k);
    if (after) after(t);
  };
  el.addEventListener('input', on); el.addEventListener('change', on);
}

/* ---------------- telas ---------------- */
const devGuard = () => (isDev() ? '' : devLockedHTML());
Object.assign(SCREENS, {
  devPacks: { tab: 'menu', render() {
    if (devGuard()) return devGuard();
    const list = devGet('packs');
    return `<div class="col forge">${devHead('devPacks')}
      <div class="col-panel"><p class="ff-intro">Os pacotes da loja. <b>Desativar</b> tira o pacote da loja, mas quem já tem as cartas continua com elas.
        Toque num pacote para editar.</p><div id="devpub">${devPubHTML('packs')}</div></div>
      <div class="list">${list.map((p, i) => `<div class="li dev-li ${p.active === false ? 'off' : ''}" data-act="go" data-to="devPack" data-i="${i}">
          <div class="dev-pk">${packHTML(p)}</div>
          <div class="grow"><b>${esc(p.name || 'Sem nome')}</b><small>${p.active === false ? 'Desativado' : 'À venda'} · ${packPrice(p)} moedas · ${p.cards && p.cards.length ? `${p.cards.length} carta(s) escolhida(s)` : 'cartas marcadas no Editor'}</small></div>${icon('chev')}</div>`).join('')}
        <button class="btn-main dev-add" data-act="devAdd" data-k="packs">＋ Novo pacote</button></div></div>`;
  }, bind(el) { devBind(el); }},

  devPack: { tab: 'menu', render(p) {
    if (devGuard()) return devGuard();
    const i = +p.i, k = 'packs', pk = devGet(k)[i];
    if (!pk) return SCREENS.devPacks.render();
    const ch = pk.cards || [];
    return `<div class="col forge">${devSubHead('devPacks', 'Pacote')}
      <div class="dev-prev" id="devprev">${packHTML(pk)}</div>
      <div class="ff-form">
        <div class="ff-sec"><h4>Aparência</h4>
          ${row(dFld('Nome', dIn(k, i, 'name', pk.name, 'Fúria do Dragão'), 'w2'), dFld('Código', dIn(k, i, 'code', pk.code, 'A1')))}
          ${row(dFld('Título (linha 1)', dIn(k, i, 'lines.0', (pk.lines || [])[0])), dFld('Título (linha 2)', dIn(k, i, 'lines.1', (pk.lines || [])[1])))}
          ${row(dFld('Elemento (símbolo)', dSel(k, i, 'type', pk.type, elOpts())))}
          ${row(...['c1', 'c2', 'c3'].map((c, j) => dFld(['Cor principal', 'Cor escura', 'Cor do brilho'][j], `<input class="fi dev-color" type="color" ${bindAttr(k, i, c)} value="${esc(pk[c] || '#888888')}">`)))}
        </div>
        <div class="ff-sec"><h4>Cartas na estampa</h4>
          ${devChosen(pk.art, 'Nenhuma: aparece o símbolo do elemento.', 'A primeira fica na frente.')}
          <button class="pill" data-act="devPick" data-k="${k}" data-i="${i}" data-f="art">Escolher estampa</button>
        </div>
        <div class="ff-sec"><h4>Destaques acima do pacote</h4>
          ${devChosen(pk.feat, 'Nenhum: aparecem as cartas mais raras do pacote.', 'A fileira de cartas na tela de abrir o pacote.')}
          <button class="pill" data-act="devPick" data-k="${k}" data-i="${i}" data-f="feat">Escolher destaques</button>
        </div>
        <div class="ff-sec"><h4>Venda</h4>
          ${row(dFld('Preço sem energia (moedas)', dNum(k, i, 'price', packPrice(pk), 1, 999)),
            `<label class="ff-f ff-chk"><input type="checkbox" ${bindAttr(k, i, 'active')} ${pk.active !== false ? 'checked' : ''}><span>À venda na loja</span></label>`)}
        </div>
        <div class="ff-sec"><h4>Cartas que podem sair</h4>
          <p class="dev-note">${ch.length ? `${ch.length} carta(s) escolhida(s). A raridade de cada carta define a chance (veja a Taxa de Aparição).`
            : 'Nenhuma escolhida: saem as cartas marcadas com este pacote no Editor e as de "Todos os pacotes".'}</p>
          ${ch.length ? `<div class="dev-tags">${ch.map(id => `<span>${esc(cardName(id))}</span>`).join('')}</div>` : ''}
          <button class="pill" data-act="devPick" data-k="${k}" data-i="${i}">Escolher cartas</button>
        </div>
        <div id="devpub" class="dev-pub-w">${devPubHTML(k)}</div>
        <button class="pill dev-del" data-act="devDel" data-k="${k}" data-i="${i}">Excluir pacote</button>
      </div></div>`;
  }, bind(el, p) {
    devBind(el, () => { const pk = devGet('packs')[+p.i]; const pv = $('#devprev', el); if (pk && pv) pv.innerHTML = packHTML(pk); });
  }},

  devProg: { tab: 'menu', render() {
    if (devGuard()) return devGuard();
    const list = devGet('opponents');
    return `<div class="col forge">${devHead('devProg')}
      <div class="col-panel"><p class="ff-intro">A <b>Progressão</b>, em ordem: vencer um baralho libera o próximo.
        Cada um tem nível mínimo, baralho e recompensas.</p><div id="devpub">${devPubHTML('opponents')}</div></div>
      <div class="list">${list.map((o, i) => `<div class="li dev-li">
          <span class="dev-ord"><button class="round sm" data-act="devMove" data-k="opponents" data-i="${i}" data-d="-1" ${i ? '' : 'disabled'}>▲</button><b>${i + 1}</b>
            <button class="round sm" data-act="devMove" data-k="opponents" data-i="${i}" data-d="1" ${i < list.length - 1 ? '' : 'disabled'}>▼</button></span>
          <div class="grow" data-act="go" data-to="devOpp" data-i="${i}"><b>${typeIcon(o.type)} ${esc(o.name || 'Sem nome')}</b>
            <small>${esc(o.diff || '')} · Nv. ${o.level || 1} · ${o.deck && o.deck.length ? `${o.deck.length} cartas` : 'baralho automático'} · ${o.expWin ?? ECONOMY.winExp}/${o.expLose ?? ECONOMY.loseExp} EXP${o.firstGold ? ` · ${o.firstGold} moedas` : ''}</small></div>
          <span data-act="go" data-to="devOpp" data-i="${i}">${icon('chev')}</span></div>`).join('')}
        <button class="btn-main dev-add" data-act="devAdd" data-k="opponents">＋ Novo oponente</button></div></div>`;
  }},

  devOpp: { tab: 'menu', render(p) {
    if (devGuard()) return devGuard();
    const i = +p.i, k = 'opponents', o = devGet(k)[i];
    if (!o) return SCREENS.devProg.render();
    const chars = CARDS.filter(c => c.kind === 'criatura' && c.active !== false).sort((a, b) => a.name.localeCompare(b.name));
    const deck = o.deck || [], counts = {}; deck.forEach(id => { counts[id] = (counts[id] || 0) + 1; });
    return `<div class="col forge">${devSubHead('devProg', `Oponente ${i + 1}`)}
      <div class="ff-form">
        <div class="ff-sec"><h4>Oponente</h4>
          ${row(dFld('Nome', dIn(k, i, 'name', o.name, 'Baralho Serpe'), 'w2'))}
          ${row(dFld('Dificuldade', dSel(k, i, 'diff', o.diff, [...new Set([...DIFFS, o.diff || DIFFS[0]])].map(x => [x, x]))), dFld('Elemento', dSel(k, i, 'type', o.type, elOpts())))}
          ${row(dFld('Carta de capa', dSel(k, i, 'boss', o.boss, chars.map(c => [c.id, c.name])), 'w2'))}
        </div>
        <div class="ff-sec"><h4>Nível e recompensas</h4>
          ${row(dFld('Nível mínimo do jogador', dNum(k, i, 'level', o.level || 1, 1, 999)), dFld('Moedas na 1ª vitória', dNum(k, i, 'firstGold', o.firstGold || 0, 0, 9999)))}
          ${row(dFld('EXP na vitória', dNum(k, i, 'expWin', o.expWin ?? ECONOMY.winExp)), dFld('EXP na derrota', dNum(k, i, 'expLose', o.expLose ?? ECONOMY.loseExp)))}
          <p class="dev-note">Cada 100 EXP sobe 1 nível. As moedas da 1ª vitória são dadas uma vez só.</p>
        </div>
        <div class="ff-sec"><h4>Baralho do oponente</h4>
          <p class="dev-note">${deck.length ? `${deck.length} carta(s).` : `Vazio: usa o baralho automático do elemento (${TYPES[o.type] ? TYPES[o.type].n : ''}).`}</p>
          ${deck.length ? `<div class="dev-tags">${Object.entries(counts).map(([id, n]) => `<span>${n}× ${esc(cardName(id))}</span>`).join('')}</div>` : ''}
          <button class="pill" data-act="devPick" data-k="${k}" data-i="${i}">Montar baralho</button>
          ${deck.length ? '<button class="pill" data-act="devClearDeck" data-i="' + i + '">Usar o automático</button>' : ''}
        </div>
        <div id="devpub" class="dev-pub-w">${devPubHTML(k)}</div>
        <button class="pill dev-del" data-act="devDel" data-k="${k}" data-i="${i}">Excluir oponente</button>
      </div></div>`;
  }, bind(el) { devBind(el); }},

  devMiss: { tab: 'menu', render() {
    if (devGuard()) return devGuard();
    const list = devGet('missions');
    return `<div class="col forge">${devHead('devMiss')}
      <div class="col-panel"><p class="ff-intro">Missões <b>diárias, semanais e mensais</b> se renovam sozinhas; <b>conquistas</b> valem uma vez.
        As moedas de ouro do jogo vêm daqui e do presente diário.</p><div id="devpub">${devPubHTML('missions')}</div></div>
      <div class="list">${MISS_TABS.map(([t, n]) => {
        const items = list.map((m, i) => [m, i]).filter(([m]) => m.tab === t);
        return `<h4 class="dev-h">${n}s</h4>${items.map(([m, i]) => `<div class="li dev-li" data-act="go" data-to="devMis" data-i="${i}">
          <div class="grow"><b>${esc(m.title || 'Sem título')}</b><small>${(MISS_STATS.find(s => s[0] === m.stat) || ['', m.stat])[1]} · meta ${m.goal} · ${[m.reward && m.reward.gold ? `${m.reward.gold} moedas` : '', m.reward && m.reward.exp ? `${m.reward.exp} EXP` : ''].filter(Boolean).join(' + ') || 'sem recompensa'}</small></div>${icon('chev')}</div>`).join('') || '<p class="dev-note">Nenhuma.</p>'}`;
      }).join('')}
        <button class="btn-main dev-add" data-act="devAdd" data-k="missions">＋ Nova missão</button></div></div>`;
  }},

  devMis: { tab: 'menu', render(p) {
    if (devGuard()) return devGuard();
    const i = +p.i, k = 'missions', m = devGet(k)[i];
    if (!m) return SCREENS.devMiss.render();
    return `<div class="col forge">${devSubHead('devMiss', 'Missão')}
      <div class="ff-form"><div class="ff-sec"><h4>Missão</h4>
        ${row(dFld('Título', dIn(k, i, 'title', m.title, 'Vencer 3 Batalhas'), 'w2'))}
        ${row(dFld('Tipo', dSel(k, i, 'tab', m.tab, MISS_TABS)), dFld('O que conta', dSel(k, i, 'stat', m.stat, MISS_STATS), 'w2'))}
        ${row(dFld('Meta', dNum(k, i, 'goal', m.goal, 1, 99999)), dFld('Moedas', dNum(k, i, 'reward.gold', (m.reward || {}).gold || 0)), dFld('EXP', dNum(k, i, 'reward.exp', (m.reward || {}).exp || 0)))}
        <p class="dev-note">Diárias, semanais e mensais contam só o que foi feito no período (UTC; a semana começa na segunda).</p></div>
        <div id="devpub" class="dev-pub-w">${devPubHTML(k)}</div>
        <button class="pill dev-del" data-act="devDel" data-k="${k}" data-i="${i}">Excluir missão</button>
      </div></div>`;
  }, bind(el) { devBind(el); }},

  devEcon: { tab: 'menu', render() {
    if (devGuard()) return devGuard();
    const e = devGet('economy');
    return `<div class="col forge">${devHead('devEcon')}
      <div class="col-panel"><p class="ff-intro">Valores gerais do jogo. A EXP de cada oponente da Progressão e o preço de cada pacote
        são definidos nas abas deles; estes valem quando não há um valor próprio.</p><div id="devpub">${devPubHTML('economy')}</div></div>
      <div class="ff-form"><div class="ff-sec"><h4>Economia</h4>
        ${ECON_FIELDS.map(([f, n]) => row(dFld(n, dNum('economy', null, f, e[f])))).join('')}
        <p class="dev-note">Cada 100 EXP sobe 1 nível. A energia de pacote (2) e a da Escolha Misteriosa (5) são fixas: cada uma recarrega 1 a cada 12 h.</p></div>${devEventHTML(e)}</div></div>`;
  }, bind(el) { devBind(el); }},
});

/* ---------------- escolher cartas (pacote: quais podem sair, estampa e destaques · oponente: baralho com cópias) ---------------- */
// listas do pacote: título da janela e limite (estampa e destaques guardam a ordem em que foram tocadas)
const PICK_F = { cards: ['Cartas do pacote', 0], art: ['Cartas na estampa', PACK_ART_MAX], feat: ['Destaques acima do pacote', PACK_FEAT_MAX] };
function devChosen(ids, none, some) {
  const l = (ids || []).filter(id => CARD[id]);
  return `<p class="dev-note">${l.length ? some : none}</p>${l.length ? `<div class="dev-tags">${l.map((id, n) => `<span>${n + 1}. ${esc(cardName(id))}</span>`).join('')}</div>` : ''}`;
}
function devPickRows() {
  const P = DEV.pick, it = devGet(P.k)[P.i], deck = P.k === 'opponents', q = DEV.q.trim().toLowerCase();
  const max = deck ? 0 : PICK_F[P.f][1], sel = deck ? (it.deck || []) : (it[P.f] || []);
  const cnt = id => sel.filter(x => x === id).length;
  // na estampa e nos destaques só entram cartas que os outros jogadores também têm no jogo (publicadas)
  const cards = CARDS.filter(c => c.active !== false && !(max && localOnly(c.id)) && (!q || c.name.toLowerCase().includes(q)))
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'criatura' ? -1 : 1) || b.rarity - a.rarity || a.name.localeCompare(b.name));
  $('#dpcount').textContent = deck ? `${sel.length}/${DECK_MAX} cartas` : max ? `${sel.length}/${max} · na ordem em que você tocar${P.f === 'art' ? '; a 1ª fica na frente' : ''}` : `${sel.length} escolhida(s)`;
  $('#dpl').innerHTML = cards.map(c => {
    const n = cnt(c.id), meta = `<span class="dev-rar">${reachHTML(c)}</span><b>${esc(c.name)}</b><small>${c.kind === 'criatura' ? typeIcon(c.type) : 'Item'}</small>`;
    return deck
      ? `<div class="dev-pr ${n ? 'on' : ''}">${meta}<button class="round sm" data-act="devPickN" data-id="${c.id}" data-n="-1" ${n ? '' : 'disabled'}>−</button><i>${n}</i><button class="round sm" data-act="devPickN" data-id="${c.id}" data-n="1">＋</button></div>`
      : `<div class="dev-pr ${n ? 'on' : ''}" data-act="devPickT" data-id="${c.id}">${meta}<span class="dev-ck">${n ? (max ? sel.indexOf(c.id) + 1 : '✓') : ''}</span></div>`;
  }).join('') || '<p class="dev-note">Nenhuma carta encontrada.</p>';
}
function devPickOpen(k, i, f = 'cards') {
  DEV.pick = { k, i, f }; DEV.q = '';
  modal(`<div class="mod dev-pick"><button class="mod-close" data-act="devPickDone" aria-label="Fechar">${icon('close')}</button>
    <h3>${k === 'opponents' ? 'Baralho do oponente' : PICK_F[f][0]}</h3><p class="dev-note" id="dpcount"></p>
    <div class="col-search-w">${icon('search')}<input class="col-search" id="dpq" placeholder="Buscar cartas…" autocomplete="off"></div>
    <div class="dev-pl" id="dpl"></div>
    <div class="mod-foot">${k === 'packs' ? '<button class="pill" data-act="devPickNone">Limpar</button>' : ''}<button class="btn-main" data-act="devPickDone">Pronto</button></div></div>`);
  $('#dpq').addEventListener('input', e => { DEV.q = e.target.value; devPickRows(); });
  devPickRows();
}

/* ---------------- publicar ---------------- */
// confere e arruma antes de mandar (números inteiros, textos sem espaços sobrando)
function devClean(k, v) {
  v = clone(v);
  const int = (x, d = 0) => Math.max(0, Math.round(+x || d));
  if (k === 'economy') { ECON_FIELDS.forEach(([f]) => { v[f] = int(v[f], ECONOMY[f]); }); v.packGold = Math.max(1, v.packGold);
    const ev = v.event;
    if (ev) {
      ev.title = String(ev.title || '').trim().slice(0, 40); ev.text = String(ev.text || '').trim().slice(0, 90); ev.on = !!ev.on;
      ev.type = TYPES[ev.type] ? ev.type : 'fogo'; ev.to = EVENT_TO[ev.to] ? ev.to : 'shop';
      if (ev.on && !ev.title) return { why: 'O evento precisa de título.' };
      if (ev.from && ev.until && ev.until < ev.from) return { why: 'O evento termina antes de começar.' };
    }
    return { v }; }
  for (const it of v) {
    if (k === 'packs') {
      it.name = String(it.name || '').trim(); if (!it.name) return { why: 'Todo pacote precisa de nome.' };
      it.lines = (it.lines || []).map(x => String(x || '').trim()).filter(Boolean); if (!it.lines.length) it.lines = [it.name.toUpperCase()];
      it.price = Math.max(1, int(it.price, ECONOMY.packGold)); it.cards = (it.cards || []).filter(id => CARD[id]);
      ['art', 'feat'].forEach(f => { it[f] = (it[f] || []).filter(id => CARD[id] && !localOnly(id)).slice(0, PICK_F[f][1]); }); it.active = it.active !== false;
    }
    if (k === 'opponents') {
      it.name = String(it.name || '').trim(); if (!it.name) return { why: 'Todo oponente precisa de nome.' };
      ['level', 'expWin', 'expLose', 'firstGold'].forEach(f => { it[f] = int(it[f]); }); it.level = Math.max(1, it.level);
      it.deck = (it.deck || []).filter(id => CARD[id]);
      if (it.deck.length && !it.deck.some(id => CARD[id].kind === 'criatura')) return { why: `O baralho de "${it.name}" precisa de pelo menos 1 personagem.` };
    }
    if (k === 'missions') {
      it.title = String(it.title || '').trim(); if (!it.title) return { why: 'Toda missão precisa de título.' };
      it.goal = Math.max(1, int(it.goal, 1)); it.reward = { gold: int((it.reward || {}).gold), exp: int((it.reward || {}).exp) };
    }
  }
  return { v };
}
async function devPublish(k) {
  if (typeof SB === 'undefined' || !SB || !ONLINE.user || !isDev()) { toast('Entre com uma conta de desenvolvedor para publicar.'); return; }
  const { v, why } = devClean(k, devGet(k));
  if (why) { toast(why); return; }
  try {
    const { error } = await withTimeout(SB.rpc('save_content', { p_key: k, p_value: v }), 10000);
    if (error) throw error;
    applyContent(k, clone(v));
    DEV.d[k] = null; DEV.dirty[k] = false;
    toast('Publicado! Os jogadores recebem ao abrir o jogo.'); rerender();
  } catch (e) {
    const m = String((e && (e.message || e.code)) || e);
    toast(/save_content|could not find the function|schema cache/i.test(m) ? 'Falta rodar supabase/dev-content.sql no Supabase.' : econErr(e));
  }
}

const DEV_LIST_SCR = { packs: 'devPacks', opponents: 'devProg', missions: 'devMiss', economy: 'devEcon' };
const DEV_EDIT_SCR = { packs: 'devPack', opponents: 'devOpp', missions: 'devMis' };
Object.assign(ACT, {
  devPublish: d => devPublish(d.k),
  devDiscard: d => { DEV.d[d.k] = null; DEV.dirty[d.k] = false; toast('Alterações descartadas'); go(DEV_LIST_SCR[d.k]); },
  devAdd: d => {
    const k = d.k, list = devGet(k);
    if (k === 'packs') list.push({ id: devNewId('p'), name: 'Novo pacote', lines: ['NOVO', 'PACOTE'], type: 'fogo', code: nextPackCode(list), c1: '#ff8a3d', c2: '#b8231f', c3: '#ffd36b', price: ECONOMY.packGold, cards: [], active: false });
    if (k === 'opponents') list.push({ id: devNewId('o'), name: 'Novo oponente', type: 'fogo', diff: DIFFS[0], boss: (CARDS.find(c => c.kind === 'criatura') || {}).id, level: 1, deck: [], expWin: ECONOMY.winExp, expLose: ECONOMY.loseExp, firstGold: 0 });
    if (k === 'missions') list.push({ id: devNewId('m_'), tab: 'dia', title: 'Nova missão', stat: 'wins', goal: 1, reward: { gold: 5, exp: 0 } });
    DEV.dirty[k] = true;
    go(DEV_EDIT_SCR[k], { i: list.length - 1 });
    if (k === 'packs') toast('Pacote novo começa desativado: marque "À venda" quando estiver pronto.');
  },
  devDel: d => {
    const k = d.k, it = devGet(k)[+d.i]; if (!it) return;
    const tip = k === 'packs' ? '<p style="text-align:center;color:#7d889a">Dica: para só tirar da loja, desmarque "À venda". Quem já tem cartas deste pacote continua com elas.</p>' : '';
    modal(`<div class="mod"><h3>Excluir "${esc(it.name || it.title || '')}"?</h3>${tip}<p style="text-align:center">Só vale para os jogadores depois de <b>Publicar</b>.</p>
      <div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button><button class="pill" style="background:#ff5a7a;color:#fff" data-act="devDelOk" data-k="${k}" data-i="${d.i}">Excluir</button></div></div>`);
  },
  devDelOk: d => { devGet(d.k).splice(+d.i, 1); DEV.dirty[d.k] = true; closeModal(); go(DEV_LIST_SCR[d.k]); },
  devMove: d => {
    const list = devGet(d.k), i = +d.i, j = i + +d.d; if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]]; DEV.dirty[d.k] = true; rerender();
  },
  devClearDeck: d => { devGet('opponents')[+d.i].deck = []; DEV.dirty.opponents = true; rerender(); },
  devPick: d => devPickOpen(d.k, +d.i, d.f),
  devPickT: d => {
    const { k, i, f } = DEV.pick, it = devGet(k)[i], max = PICK_F[f][1], l = it[f] = (it[f] || []).filter(id => CARD[id]);
    const j = l.indexOf(d.id);
    if (j >= 0) l.splice(j, 1);
    else if (max && l.length >= max) { toast(`No máximo ${max} cartas: toque numa escolhida para tirar`); return; }
    else l.push(d.id);
    DEV.dirty[DEV.pick.k] = true; devPickRows();
  },
  devPickN: d => {
    const it = devGet('opponents')[DEV.pick.i]; it.deck = it.deck || [];
    if (+d.n > 0) { if (it.deck.length >= DECK_MAX) { toast(`O baralho já tem ${DECK_MAX} cartas`); return; } it.deck.push(d.id); }
    else { const j = it.deck.lastIndexOf(d.id); if (j >= 0) it.deck.splice(j, 1); }
    DEV.dirty.opponents = true; devPickRows();
  },
  devPickNone: () => { devGet(DEV.pick.k)[DEV.pick.i][DEV.pick.f] = []; DEV.dirty[DEV.pick.k] = true; devPickRows(); },
  devPickDone: () => { closeModal(); DEV.pick = null; rerender(); },
});
