/* =========================================================
   ÁREA DO DESENVOLVEDOR (contas de desenvolvedor)
   Abas: Cartas (o Editor, em js/forge.js) · Pacotes · Progressão (lista e mapa da campanha) · Cenários · Missões · Economia · Atributos.
   Cada aba edita uma cópia (rascunho na memória) e "Publicar" manda para o servidor (save_content, ver
   supabase/dev-content.sql). Os jogadores recebem a versão nova ao abrir o jogo (loadContent em js/online.js).
   ========================================================= */
const DEV = { d: {}, dirty: {}, q: '', pick: null };
const DEV_LIVE = { packs: PACKS, opponents: OPPONENTS, missions: MISSIONS, economy: ECONOMY, arenas: ARENAS, map: MAP, traits: TRAITS };
const devGet = k => { if (!DEV.d[k]) DEV.d[k] = clone(DEV_LIVE[k]); return DEV.d[k]; };
// o que ainda não foi publicado fica guardado neste aparelho (não se perde ao fechar o app)
const DEV_WIP = 'otcg_dev_wip';
let devKeepT = 0;
const devKeep = () => { clearTimeout(devKeepT); devKeepT = setTimeout(() => {
  const d = {}; Object.keys(DEV.dirty).forEach(k => { if (DEV.dirty[k] && DEV.d[k]) d[k] = DEV.d[k]; });
  try { if (Object.keys(d).length) localStorage.setItem(DEV_WIP, JSON.stringify(d)); else localStorage.removeItem(DEV_WIP); } catch (e) {}
}, 250); };
const devMark = k => { DEV.dirty[k] = true; devKeep(); };
try { const w = JSON.parse(localStorage.getItem(DEV_WIP) || 'null'); if (w) Object.keys(w).forEach(k => { if (DEV_LIVE[k]) { DEV.d[k] = w[k]; DEV.dirty[k] = true; } }); } catch (e) {}
const devNewId = p => p + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
const DIFFS = ['Iniciante', 'Intermediário', 'Avançado', 'Especialista'];
const MISS_TABS = [['dia', 'Diária'], ['semana', 'Semanal'], ['mes', 'Mensal'], ['conquista', 'Conquista']];
const MISS_STATS = [['packs', 'Pacotes abertos'], ['wonder', 'Escolhas Misteriosas'], ['battles', 'Batalhas jogadas'], ['wins', 'Vitórias'], ['unique', 'Cartas diferentes na coleção'],
  ['friends', 'Amigos adicionados'], ['guild_join', 'Entrar em uma guilda'], ['friend_battles', 'Jogar com amigos'], ['friend_wins', 'Vencer amigos'],
  ['ranked', 'Jogar Ranqueada'], ['ranked_wins', 'Vencer Ranqueada'], ['rank_pos', 'Chegar ao top N da Ranqueada'],
  ['prog_battles', 'Jogar Progressão'], ['prog_wins', 'Vencer na Progressão (oponente)']];
// texto curto do que a missão conta (lista da Área do desenvolvedor)
function missWhat(m) {
  const n = (MISS_STATS.find(s => s[0] === m.stat) || ['', m.stat])[1];
  if (m.stat === 'rank_pos') return `Ranqueada: top ${m.goal}`;
  if (m.stat === 'prog_wins') { const o = devGet('opponents').find(x => x.id === m.opp); return `${n.replace(' (oponente)', '')}: ${o ? `${esc(o.name)} (Nv. ${o.level || 1})` : 'qualquer oponente'} · meta ${m.goal}`; }
  return `${n} · meta ${m.goal}`;
}
const ECON_FIELDS = [['giftGold', 'Presente diário (moedas)'], ['packGold', 'Preço padrão do pacote (moedas)'], ['winExp', 'EXP padrão por vitória'], ['loseExp', 'EXP padrão por derrota'],
  ['pvpWinExp', 'EXP da vitória online'], ['pvpLoseExp', 'EXP da derrota online'],
  ['guildGoal', 'Guilda: vitórias da missão semanal'], ['guildGold', 'Guilda: moedas da missão (cada membro)'], ['guildMax', 'Guilda: limite de membros'],
  ['deckMin', 'Baralho: mínimo de cartas'], ['deckMax', 'Baralho: máximo de cartas (até 40)'], ['copiesMax', 'Baralho: cópias de uma mesma carta']];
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
  const T = [['forge', 'Cartas'], ['devPacks', 'Pacotes', 'packs'], ['devProg', 'Progressão', 'opponents', 'map'], ['devArenas', 'Cenários', 'arenas'], ['devMiss', 'Missões', 'missions'], ['devEcon', 'Economia', 'economy'], ['devTraits', 'Atributos', 'traits']];
  const cards = typeof forgePending === 'function' ? forgePending() : 0;   // cartas com algo para publicar
  return `<div class="dev-tabs">${T.map(([s, n, k, k2]) => `<button class="${cur === s ? 'on' : ''}" data-act="go" data-to="${s}">${n}${s === 'forge' && cards ? `<b class="dev-cnt" title="${cards} ${cards === 1 ? 'carta' : 'cartas'} para publicar">${cards}</b>` : (k && DEV.dirty[k]) || (k2 && DEV.dirty[k2]) ? '<i></i>' : ''}</button>`).join('')}</div>`;
}
const devHead = cur => `<div class="top-back"><button class="round" data-act="go" data-to="menu">${icon('back')}</button></div>
  <h1 class="sec-title">Área do desenvolvedor</h1><div class="rainbow"></div>${devTabsHTML(cur)}`;
const devSubHead = (back, title) => `<div class="top-back"><button class="round" data-act="go" data-to="${back}">${icon('back')}</button></div>
  <h1 class="sec-title">${title}</h1><div class="rainbow"></div>`;
// k pode juntar assuntos publicados juntos ('map+opponents', no editor do mapa)
const devDirty = k => k.split('+').some(x => DEV.dirty[x]);
function devPubHTML(k) {
  return devDirty(k)
    ? `<div class="dev-pub"><span>Alterações ainda não publicadas <small>(guardadas neste aparelho)</small></span><button class="pill" data-act="devDiscard" data-k="${k}">Descartar</button><button class="btn-main" data-act="devPublish" data-k="${k}">Publicar</button></div>`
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
    if (t.dataset.dt === 'file') return;
    if (t.dataset.dt === 'num') v = Math.max(0, Math.round(+v || 0));
    setPath(obj, t.dataset.df, v);
    devMark(k);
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
          <div class="grow"><b>${esc(p.name || 'Sem nome')}</b><small>${p.active === false ? 'Desativado' : 'À venda'} · ${packPrice(p)} moedas · ${packPool(p).length} carta(s)${p.cards && p.cards.length ? ' escolhida(s)' : ' marcadas no Editor'}${packPool(p).some(c => !hasArt(c)) ? ` · <span class="dev-warn">${packPool(p).filter(c => !hasArt(c)).length} sem imagem</span>` : ''}</small></div>${icon('chev')}</div>`).join('')}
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
          ${(() => { const pool = packPool(pk).sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name));
            return pool.length ? `<p class="dev-note"><b>${pool.length} carta(s) podem sair agora${pool.some(c => !hasArt(c)) ? ` · ${pool.filter(c => !hasArt(c)).length} sem imagem (⚠)` : ''}:</b></p>
              <div class="pk-grid dev-pk-grid">${pool.map(c => `<div class="gc" data-act="zoom" data-id="${c.id}">${cardHTML(c)}${hasArt(c) ? '' : '<span class="pk-miss warn">⚠ Sem imagem</span>'}</div>`).join('')}</div>` : '<p class="dev-note">Nenhuma carta pode sair deste pacote ainda.</p>'; })()}
          <button class="pill" data-act="devPick" data-k="${k}" data-i="${i}">＋ Adicionar cartas</button>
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
      <div class="col-panel"><p class="ff-intro">A <b>Progressão</b> é um mapa: vencer um oponente libera os que têm caminho saindo dele.
        Cada um tem nível mínimo, baralho, cenário e recompensas. A ordem da lista é a numeração dos pontos.</p>
        <button class="btn-main dev-add" style="margin:8px 0" data-act="go" data-to="devMap">${icon('star')} Editar o mapa da campanha</button>
        <div id="devpub">${devPubHTML('opponents')}</div></div>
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
          <p class="dev-note">O cenário da batalha é o cenário base (o primeiro da aba Cenários) ou o do terreno em jogo. A posição no mapa e os caminhos ficam em “Editar o mapa da campanha”.</p>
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

  devArenas: { tab: 'menu', render() {
    if (devGuard()) return devGuard();
    const list = devArenasFix();
    return `<div class="col forge">${devHead('devArenas')}
      <div class="col-panel"><p class="ff-intro">Os <b>cenários</b> das batalhas (floresta, cânion, rio, castelo…), cobrindo a tela inteira. O <b>primeiro</b> da lista é o <b>cenário base</b>:
        vale em todas as partidas (contra o robô e online) enquanto não há terreno em jogo. Com um terreno em jogo, o fundo é a arte da carta de terreno.</p><div id="devpub">${devPubHTML('arenas')}</div></div>
      <div class="list">${list.map((a, i) => `<div class="li dev-li">
          <span class="dev-ord"><button class="round sm" data-act="devMove" data-k="arenas" data-i="${i}" data-d="-1" ${i ? '' : 'disabled'}>▲</button><b>${i + 1}</b>
            <button class="round sm" data-act="devMove" data-k="arenas" data-i="${i}" data-d="1" ${i < list.length - 1 ? '' : 'disabled'}>▼</button></span>
          <div class="ar-sw">${sceneHTML(a)}</div>
          <div class="grow" data-act="go" data-to="devArena" data-i="${i}"><b>${esc(a.name || 'Sem nome')}</b>
            <small>${i ? '' : 'Cenário base · '}${esc((SCENES[a.scene] || {}).n || '')}${a.img ? ' · com imagem' : ''}${a.fx === false ? '' : ' · animado'}</small></div>
          <span data-act="go" data-to="devArena" data-i="${i}">${icon('chev')}</span></div>`).join('')}
        <button class="btn-main dev-add" data-act="devAdd" data-k="arenas">＋ Novo cenário</button></div></div>`;
  }},

  devArena: { tab: 'menu', render(p) {
    if (devGuard()) return devGuard();
    devArenasFix();
    const i = +p.i, k = 'arenas', a = devGet(k)[i];
    if (!a) return SCREENS.devArenas.render();
    const T = SCENES[a.scene] || SCENES.floresta;
    const color = (f, n) => dFld(n, `<input class="fi dev-color" type="color" ${bindAttr(k, i, f)} value="${esc(a[f] || T[f] || '#888888')}">`);
    return `<div class="col forge">${devSubHead('devArenas', 'Cenário')}
      <div class="arena-pv" id="devprev">${arenaPreviewHTML(a)}</div>
      <div class="ff-form">
        <div class="ff-sec"><h4>Cenário</h4>${row(dFld('Nome', dIn(k, i, 'name', a.name, 'Floresta'), 'w3'))}
          ${row(dFld('Tipo', dSel(k, i, 'scene', a.scene, Object.entries(SCENES).map(([id, x]) => [id, x.n])), 'w3'))}
          <p class="dev-note">O tipo é o desenho que cobre a tela da batalha. Trocar o tipo põe as cores dele.</p></div>
        <div class="ff-sec"><h4>Cores</h4>
          ${row(color('ground', T.lbl.ground), color('ground2', T.lbl.ground2))}
          ${row(color('accent', T.lbl.accent), color('accent2', T.lbl.accent2))}
          ${row(color('light', 'Luz'))}
          <button class="pill" data-act="devArenaReset">Voltar às cores do tipo</button>
          <label class="ff-ck"><input type="checkbox" ${bindAttr(k, i, 'fx')} ${a.fx !== false ? 'checked' : ''}>Animado (folhas, água, tochas, neve, brasas)</label>
        </div>
        <div class="ff-sec"><h4>Imagem de fundo</h4>
          <div class="ff-row ff-art"><label class="pill ff-up">${icon('frame')} ${a.img ? 'Trocar imagem' : 'Usar uma imagem'}<input type="file" accept="image/*" id="arimg" hidden></label>
            ${a.img ? '<button class="pill" data-act="devArenaImgDel">Tirar imagem</button>' : ''}</div>
          <p class="dev-note">A imagem cobre a tela inteira da batalha (de cima a baixo), no lugar do desenho. Use uma imagem em pé (retrato), com o meio mais limpo para as cartas aparecerem.</p>
        </div>
        <div id="devpub" class="dev-pub-w">${devPubHTML(k)}</div>
        ${devGet(k).length > 1 ? `<button class="pill dev-del" data-act="devDel" data-k="${k}" data-i="${i}">Excluir cenário</button>` : ''}
      </div></div>`;
  }, bind(el, p) {
    devBind(el, t => {
      const a = devGet('arenas')[+p.i], pv = $('#devprev', el); if (!a) return;
      if (t && t.dataset.df === 'scene') { Object.assign(a, scenePreset(a.scene, { fx: a.fx, img: a.img })); rerender(); return; }   // tipo novo: cores dele
      if (pv) pv.innerHTML = arenaPreviewHTML(a);
    });
    const f = $('#arimg', el); if (f) f.addEventListener('change', async () => {
      const file = f.files[0]; if (!file) return;
      try { toast('Enviando imagem…'); const url = await devUpload(file, 'arenas'); devGet('arenas')[+p.i].img = url; DEV.dirty.arenas = true; rerender(); toast('Imagem pronta: publique para valer no jogo'); }
      catch (e) { toast(typeof pubErr === 'function' ? pubErr(e) : 'Não deu para enviar a imagem'); }
    });
  }},

  // mapa da campanha: arrastar os pontos e tocar em dois pontos para ligar (ou desligar) um caminho
  devMap: { tab: 'menu', render() {
    if (devGuard()) return devGuard();
    const list = devGet('opponents'), m = devGet('map'), sel = list.find(o => o.id === DEV.msel);
    return `<div class="col forge">${devSubHead('devProg', 'Mapa da campanha')}
      <div class="col-panel"><p class="ff-intro"><b>Arraste</b> um ponto para mudar de lugar. <b>Toque</b> num ponto e depois em outro para criar (ou apagar) o caminho
        do primeiro até o segundo. Vencer um oponente libera os pontos aonde os caminhos dele chegam; pontos sem caminho chegando ficam liberados desde o começo.</p></div>
      <p class="dev-note" id="dmsel" style="text-align:center;min-height:18px">${sel ? `Escolhido: <b>${esc(sel.name)}</b>. Toque em outro ponto para ligar ou desligar o caminho; toque nele de novo para soltar.` : 'Nenhum ponto escolhido.'}</p>
      ${mapHTML(list, m, { edit: true, sel: DEV.msel })}
      <div class="ff-form">
        <div class="ff-sec"><h4>Fundo do mapa</h4>
          ${row(dFld('Cor', `<input class="fi dev-color" type="color" ${bindAttr('map', null, 'color')} value="${esc(m.color || '#4f8a4c')}">`))}
          <div class="ff-row ff-art"><label class="pill ff-up">${icon('frame')} ${m.img ? 'Trocar imagem' : 'Imagem do mapa'}<input type="file" accept="image/*" id="mapimg" hidden></label>
            ${m.img ? '<button class="pill" data-act="devMapImgDel">Tirar imagem</button>' : ''}</div>
          <p class="dev-note">A imagem cobre o mapa (formato em pé, 2 de largura por 3 de altura).</p>
        </div>
        <div class="ff-sec"><h4>Atalhos</h4>
          <button class="pill" data-act="devMapLine">Ligar em ordem (1 → 2 → 3…)</button>
          <button class="pill" data-act="devMapZig">Organizar em zigue-zague</button>
          <p class="dev-note">Novos oponentes entram na aba Progressão (botão “Novo oponente”) e aparecem aqui para posicionar.</p>
        </div>
        <div id="devpub" class="dev-pub-w">${devPubHTML('map+opponents')}</div>
      </div></div>`;
  }, bind(el) {
    devBind(el, () => { const pub = $('#devpub', el); if (pub) pub.innerHTML = devPubHTML('map+opponents'); const mp = $('#devmap', el); if (mp) mp.style.setProperty('--mapc', devGet('map').color); });
    const f = $('#mapimg', el); if (f) f.addEventListener('change', async () => {
      const file = f.files[0]; if (!file) return;
      try { toast('Enviando imagem…'); devGet('map').img = await devUpload(file, 'mapa'); DEV.dirty.map = true; rerender(); toast('Imagem pronta: publique para valer no jogo'); }
      catch (e) { toast(typeof pubErr === 'function' ? pubErr(e) : 'Não deu para enviar a imagem'); }
    });
    devMapDrag(el);
  }},

  devMiss: { tab: 'menu', render() {
    if (devGuard()) return devGuard();
    const list = devGet('missions');
    return `<div class="col forge">${devHead('devMiss')}
      <div class="col-panel"><p class="ff-intro">Missões <b>diárias, semanais e mensais</b> se renovam sozinhas; <b>conquistas</b> valem uma vez.
        As moedas de ouro do jogo vêm daqui e do presente diário. <b>Arraste</b> pelo ⋮⋮ para mudar a ordem em que aparecem no jogo.</p><div id="devpub">${devPubHTML('missions')}</div></div>
      <div class="list">${MISS_TABS.map(([t, n]) => {
        const items = list.map((m, i) => [m, i]).filter(([m]) => m.tab === t);   // n = nome no singular
        return `<h4 class="dev-h">${{ dia: 'Diárias', semana: 'Semanais', mes: 'Mensais', conquista: 'Conquistas' }[t] || n}</h4>${items.map(([m, i]) => `<div class="li dev-li dev-mi" data-g="${t}" data-i="${i}">
          <span class="dev-grip" title="Arraste para mudar a ordem" aria-label="Arraste para mudar a ordem">⋮⋮</span>
          <div class="grow" data-act="go" data-to="devMis" data-i="${i}"><b>${esc(m.title || 'Sem título')}</b><small>${missWhat(m)} · ${[m.reward && m.reward.gold ? `${m.reward.gold} moedas` : '', m.reward && m.reward.exp ? `${m.reward.exp} EXP` : ''].filter(Boolean).join(' + ') || 'sem recompensa'}</small></div><span data-act="go" data-to="devMis" data-i="${i}">${icon('chev')}</span></div>`).join('') || '<p class="dev-note">Nenhuma.</p>'}`;
      }).join('')}
        <button class="btn-main dev-add" data-act="devAdd" data-k="missions">＋ Nova missão</button></div></div>`;
  }, bind(el) { devMissDrag(el); }},

  devMis: { tab: 'menu', render(p) {
    if (devGuard()) return devGuard();
    const i = +p.i, k = 'missions', m = devGet(k)[i];
    if (!m) return SCREENS.devMiss.render();
    return `<div class="col forge">${devSubHead('devMiss', 'Missão')}
      <div class="ff-form"><div class="ff-sec"><h4>Missão</h4>
        ${row(dFld('Título', dIn(k, i, 'title', m.title, 'Vencer 3 Batalhas'), 'w2'))}
        ${row(dFld('Tipo', dSel(k, i, 'tab', m.tab, MISS_TABS)), dFld('O que conta', dSel(k, i, 'stat', m.stat, MISS_STATS), 'w2'))}
        ${m.stat === 'prog_wins' ? row(dFld('Oponente da Progressão', dSel(k, i, 'opp', m.opp || '', [['', 'Qualquer oponente'],
          ...devGet('opponents').map((o, j) => [o.id, `${j + 1}. ${o.name || 'Sem nome'} · Nv. ${o.level || 1} · ${o.diff || ''}`])]), 'w3')) : ''}
        ${row(dFld(m.stat === 'rank_pos' ? 'Top (posição)' : 'Meta', dNum(k, i, 'goal', m.goal, 1, 99999)), dFld('Moedas', dNum(k, i, 'reward.gold', (m.reward || {}).gold || 0)), dFld('EXP', dNum(k, i, 'reward.exp', (m.reward || {}).exp || 0)))}
        <p class="dev-note">${MISS_NOTE[m.stat] ? MISS_NOTE[m.stat] + '<br>' : ''}Diárias, semanais e mensais contam só o que foi feito no período (UTC; a semana começa na segunda).</p></div>
        <div id="devpub" class="dev-pub-w">${devPubHTML(k)}</div>
        <button class="pill dev-del" data-act="devDel" data-k="${k}" data-i="${i}">Excluir missão</button>
      </div></div>`;
  }, bind(el) { devBind(el, t => { if (t.dataset.df === 'stat') { const m = devGet('missions')[+t.dataset.di]; if (m && m.stat !== 'prog_wins') delete m.opp; rerender(); } }); }},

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

  // atributo de cada Elemento, Raça e Classe (TRAITS em js/data.js)
  devTraits: { tab: 'menu', render() {
    if (devGuard()) return devGuard();
    const T = devGet('traits'), kinds = Object.entries(TRAIT_KINDS).map(([k, x]) => [k, x.n]);
    const line = (ax, v, name) => { const t = (T[ax] || {})[v] || {}, K = TRAIT_KINDS[t.k] || TRAIT_KINDS.dano;
      return row(dFld(esc(name), dSel('traits', null, `${ax}.${v}.k`, t.k || 'dano', kinds), 'w2'), K.num ? dFld('Valor', dNum('traits', null, `${ax}.${v}.n`, t.n ?? K.def, 1, 30)) : '')
        + `<p class="dev-note">${esc(K.txt(K.num ? +t.n || K.def : 0))}</p>`; };
    return `<div class="col forge">${devHead('devTraits')}
      <div class="col-panel"><p class="ff-intro">Cada <b>Elemento</b>, <b>Raça</b> e <b>Classe</b> dá uma <b>folga na regra de Vida</b> do Editor:
        Vida base a mais, ou desconto no custo do dano, do alvo único, do alcance, da cura, dos turnos de efeito ou do grau. A carta mostra só o que foi digitado; nada novo aparece no jogo.
        Mudar esta tabela não mexe nas cartas publicadas: muda o aviso de Vida no Editor.</p><div id="devpub">${devPubHTML('traits')}</div></div>
      <div class="ff-form">${AXES.map(x => `<div class="ff-sec"><h4>${x.n}</h4>${x.list.map(v => line(x.k, v, x.name(v))).join('')}</div>`).join('')}
</div></div>`;
  }, bind(el) { devBind(el, t => { if (/\.k$/.test(t.dataset.df)) { const [ax, v] = t.dataset.df.split('.'), o = devGet('traits')[ax][v], K = TRAIT_KINDS[o.k];
    if (K.num) o.n = K.def; else delete o.n; rerender(); } }); }},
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
    .sort((a, b) => (P.f === 'cards' ? P.top.has(b.id) - P.top.has(a.id) : 0) || (a.kind === b.kind ? 0 : a.kind === 'criatura' ? -1 : 1) || b.rarity - a.rarity || a.name.localeCompare(b.name));
  $('#dpcount').textContent = deck ? `${sel.length}/${deckMax()} cartas` : max ? `${sel.length}/${max} · na ordem em que você tocar${P.f === 'art' ? '; a 1ª fica na frente' : ''}` : `${sel.length} carta(s) no pacote · toque para adicionar ou tirar`;
  $('#dpl').innerHTML = cards.map(c => {
    const n = cnt(c.id), meta = `<span class="dev-rar">${rarityHTML(c)}</span><b>${esc(c.name)}</b><small>${c.kind === 'criatura' ? typeIcon(c.type) : c.kind === 'terreno' ? 'Terreno' : 'Item'}</small>`;
    // pacotes: a carta de verdade (para ver o que entra); baralho do oponente: a lista com − e ＋
    return deck
      ? `<div class="dev-pr ${n ? 'on' : ''}">${meta}<button class="round sm" data-act="devPickN" data-id="${c.id}" data-n="-1" ${n ? '' : 'disabled'}>−</button><i>${n}</i><button class="round sm" data-act="devPickN" data-id="${c.id}" data-n="1">＋</button></div>`
      : `<div class="gc dev-pc ${n ? 'on' : ''}" data-act="devPickT" data-id="${c.id}">${cardHTML(c)}<span class="dev-ck">${n ? (max ? sel.indexOf(c.id) + 1 : '✓') : '＋'}</span></div>`;
  }).join('') || '<p class="dev-note">Nenhuma carta encontrada.</p>';
  $('#dpl').classList.toggle('dev-pgrid', !deck);
}
function devPickOpen(k, i, f = 'cards') {
  DEV.pick = { k, i, f }; DEV.q = '';
  // pacote que usa as cartas marcadas no Editor: elas entram na lista já marcadas, para adicionar sem perder as anteriores
  // (se nada mudar, ao fechar o pacote continua seguindo as marcas do Editor)
  const it = devGet(k)[i];
  if (k === 'packs' && f === 'cards' && !(it.cards || []).filter(id => CARD[id]).length) { it.cards = packPool(it).map(c => c.id); DEV.pick.pre = true; }
  modal(`<div class="mod dev-pick"><button class="mod-close" data-act="devPickDone" aria-label="Fechar">${icon('close')}</button>
    <h3>${k === 'opponents' ? 'Baralho do oponente' : PICK_F[f][0]}</h3><p class="dev-note" id="dpcount"></p>
    <div class="col-search-w">${icon('search')}<input class="col-search" id="dpq" placeholder="Buscar cartas…" autocomplete="off"></div>
    <div class="dev-pl" id="dpl"></div>
    <div class="mod-foot">${k === 'packs' ? `<button class="pill" data-act="devPickNone">${f === 'cards' ? 'Usar as marcadas no Editor' : 'Limpar'}</button>` : ''}<button class="btn-main" data-act="devPickDone">Pronto</button></div></div>`);
  DEV.pick.top = new Set(it[f] || []);   // as que já estavam ficam no topo; a ordem não muda enquanto a janela está aberta
  $('#dpq').addEventListener('input', e => { DEV.q = e.target.value; devPickRows(); });
  devPickRows();
}

/* ---------------- imagens (cenários e mapa) ---------------- */
// envia para o Storage (mesmo lugar das artes das cartas) e devolve o endereço público
async function devUpload(file, folder) {
  if (typeof SB === 'undefined' || !SB || !ONLINE.user) throw new Error('Entre com a conta de desenvolvedor para enviar imagens');
  file = await shrinkImage(file, 2000);   // cenários e mapa ocupam a tela toda: lado maior até 2000 px
  if (file.size > 5 * 1024 * 1024) throw new Error('Imagem grande demais (máximo 5 MB)');
  const ext = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' })[file.type] || 'png';
  const path = `${folder}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.${ext}`;
  const { error } = await SB.storage.from('card-art').upload(path, file, { contentType: file.type || 'image/png', upsert: false });
  if (error) throw error;
  return SB.storage.from('card-art').getPublicUrl(path).data.publicUrl;
}
// prévia do cenário: uma arena pequena com os espaços vazios
// cenários publicados antes (arena redonda) viram um tipo novo no rascunho
const devArenasFix = () => { const l = devGet('arenas'); l.forEach((a, i) => { if (!SCENES[a.scene]) { const f = arenaFix(a); ['floor', 'floor2', 'wall', 'rimOp', 'rimMe', 'rimSide', 'torches', 'lines'].forEach(x => delete f[x]); l[i] = f; } }); return l; };
const arenaPreviewHTML = a => `${sceneHTML(a)}<div class="bt"><div class="bt-line"></div>
  <div class="bt-field"><div class="fside">${[0, 1].map(() => `<div class="frow">${[0, 1, 2].map(() => '<div class="sl"><div class="ph"></div></div>').join('')}</div>`).join('')}</div>
  <div class="fside">${[0, 1].map(() => `<div class="frow">${[0, 1, 2].map(() => '<div class="sl"><div class="ph"></div></div>').join('')}</div>`).join('')}</div></div></div>`;

/* ---------------- mapa da campanha: arrastar e ligar ---------------- */
// grava em cada oponente a posição e os caminhos que o mapa mostra (inclusive os automáticos)
function devMapFix() { const l = devGet('opponents'); mapNodes(l).forEach(nd => { nd.o.x = nd.x; nd.o.y = nd.y; nd.o.next = nd.next.slice(); }); }
function devMapDrag(el) {
  const map = $('#devmap', el); if (!map) return;
  let drag = null;
  const redraw = () => { const tmp = document.createElement('div'); tmp.innerHTML = mapHTML(devGet('opponents'), devGet('map'), { edit: true, sel: DEV.msel });
    $('.cm-paths', map).innerHTML = $('.cm-paths', tmp).innerHTML; };
  map.addEventListener('pointerdown', e => {
    const n = e.target.closest('.cm-node'); if (!n) return;
    drag = { i: +n.dataset.mi, n, x0: e.clientX, y0: e.clientY, moved: false };
    map.setPointerCapture(e.pointerId); e.preventDefault();
  });
  map.addEventListener('pointermove', e => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
    if (!drag.moved) { devMapFix(); drag.moved = true; }
    const r = map.getBoundingClientRect(), o = devGet('opponents')[drag.i];
    o.x = Math.round(Math.min(96, Math.max(4, (e.clientX - r.left) / r.width * 100)));
    o.y = Math.round(Math.min(97, Math.max(3, (e.clientY - r.top) / r.height * 100)));
    drag.n.style.left = o.x + '%'; drag.n.style.top = o.y + '%'; redraw();
  });
  const end = () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.moved) { DEV.dirty.opponents = true; const pub = $('#devpub', el); if (pub) pub.innerHTML = devPubHTML('map+opponents'); return; }
    // toque: escolhe o ponto; com um escolhido, liga ou desliga o caminho dele até o tocado
    const l = devGet('opponents'), o = l[d.i];
    if (!DEV.msel || !l.some(x => x.id === DEV.msel)) DEV.msel = o.id;
    else if (DEV.msel === o.id) DEV.msel = null;
    else {
      devMapFix();
      const a = l.find(x => x.id === DEV.msel), j = a.next.indexOf(o.id);
      if (j >= 0) a.next.splice(j, 1); else { a.next.push(o.id); o.next = o.next.filter(id => id !== a.id); }   // sem ida e volta entre os dois
      DEV.dirty.opponents = true;
    }
    rerender();
  };
  map.addEventListener('pointerup', end); map.addEventListener('pointercancel', () => { drag = null; });
}

/* ---------------- missões: arrastar para mudar a ordem (dentro do mesmo tipo) ---------------- */
const MISS_NOTE = {
  friends: 'Conta cada amizade aceita (para os dois jogadores).',
  guild_join: 'Conta ao criar uma guilda, entrar numa aberta ou ter o pedido aceito.',
  friend_battles: 'Partidas online por convite entre amigos (não valem pontos de ranking).', friend_wins: 'Vitórias nas partidas online por convite entre amigos.',
  ranked: 'Partidas da Fila (Ranqueada).', ranked_wins: 'Vitórias nas partidas da Fila (Ranqueada).',
  rank_pos: 'Completa quando a melhor posição do jogador no ranking, no período, for esta ou melhor (ex.: 10 = top 10). A temporada é o mês: use o tipo Mensal.',
  prog_battles: 'Batalhas contra os oponentes da Progressão.', prog_wins: 'Vitórias na Progressão: contra qualquer oponente ou só contra o escolhido.',
};
function devMissDrag(el) {
  let d = null;
  el.addEventListener('pointerdown', e => {
    const g = e.target.closest('.dev-grip'); if (!g) return;
    const li = g.closest('.dev-mi'); e.preventDefault();
    const r = li.getBoundingClientRect();
    d = { li, g: li.dataset.g, y0: e.clientY, top0: r.top, t: 0, id: e.pointerId };
    g.setPointerCapture(e.pointerId); li.classList.add('drag');
  });
  el.addEventListener('pointermove', e => {
    if (!d || e.pointerId !== d.id) return;
    const sibs = [...el.querySelectorAll(`.dev-mi[data-g="${d.g}"]`)];
    // troca de lugar com o vizinho quando o dedo passa do meio dele
    const over = sibs.find(s => { if (s === d.li) return false; const r = s.getBoundingClientRect(); return e.clientY > r.top && e.clientY < r.bottom; });
    if (over) {
      const r = over.getBoundingClientRect(), after = sibs.indexOf(over) > sibs.indexOf(d.li);
      if (after ? e.clientY > r.top + r.height / 2 : e.clientY < r.top + r.height / 2) over.parentNode.insertBefore(d.li, after ? over.nextSibling : over);
    }
    const lay = d.li.getBoundingClientRect().top - d.t;   // onde a linha está sem o deslocamento
    d.t = d.top0 + e.clientY - d.y0 - lay; d.li.style.transform = `translateY(${d.t}px)`;
  });
  const end = e => {
    if (!d || (e && e.pointerId !== d.id)) return;
    const g = d.g; d.li.classList.remove('drag'); d.li.style.transform = ''; d = null;
    // as missões deste tipo ocupam as mesmas posições da lista, agora na ordem da tela
    const list = devGet('missions'), order = [...el.querySelectorAll(`.dev-mi[data-g="${g}"]`)].map(x => list[+x.dataset.i]);
    const slots = list.map((m, i) => (m.tab === g ? i : -1)).filter(i => i >= 0);
    if (order.every((m, j) => list[slots[j]] === m)) return;
    slots.forEach((s, j) => { list[s] = order[j]; });
    DEV.dirty.missions = true; rerender();
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}

/* ---------------- publicar ---------------- */
// confere e arruma antes de mandar (números inteiros, textos sem espaços sobrando)
function devClean(k, v) {
  v = clone(v);
  const int = (x, d = 0) => Math.max(0, Math.round(+x || d));
  if (k === 'economy') { ECON_FIELDS.forEach(([f]) => { v[f] = int(v[f], ECONOMY[f]); }); v.packGold = Math.max(1, v.packGold);
    // baralho: o servidor aceita até 40 cartas por partida online
    v.deckMax = Math.min(40, Math.max(1, v.deckMax)); v.deckMin = Math.min(v.deckMax, Math.max(1, v.deckMin)); v.copiesMax = Math.max(1, v.copiesMax);
    const ev = v.event;
    if (ev) {
      ev.title = String(ev.title || '').trim().slice(0, 40); ev.text = String(ev.text || '').trim().slice(0, 90); ev.on = !!ev.on;
      ev.type = TYPES[ev.type] ? ev.type : 'fogo'; ev.to = EVENT_TO[ev.to] ? ev.to : 'shop';
      if (ev.on && !ev.title) return { why: 'O evento precisa de título.' };
      if (ev.from && ev.until && ev.until < ev.from) return { why: 'O evento termina antes de começar.' };
    }
    return { v }; }
  const hex = (x, d) => (/^#[0-9a-f]{6}$/i.test(x || '') ? x : d), url = x => (/^https:\/\//.test(x || '') ? String(x).slice(0, 500) : '');
  if (k === 'map') { return { v: { color: hex(v.color, '#4f8a4c'), img: url(v.img) } }; }
  if (k === 'traits') { const out = {};
    AXES.forEach(x => { out[x.k] = {}; x.list.forEach(val => { const t = (v[x.k] || {})[val] || {}, K = TRAIT_KINDS[t.k];
      if (!K) return; out[x.k][val] = K.num ? { k: t.k, n: Math.min(30, Math.max(1, int(t.n, K.def))) } : { k: t.k }; }); });
    return { v: out }; }
  if (k === 'arenas' && !v.length) return { why: 'Precisa de pelo menos 1 cenário.' };
  for (const it of v) {
    if (k === 'arenas') {
      it.name = String(it.name || '').trim().slice(0, 40); if (!it.name) return { why: 'Todo cenário precisa de nome.' };
      const D = ARENAS_DEFAULT;
      if (!SCENES[it.scene]) it.scene = 'floresta';
      SCENE_COLORS.forEach(f => { it[f] = hex(it[f], SCENES[it.scene][f] || D[f]); });
      it.fx = it.fx !== false; it.img = url(it.img);
      ['floor', 'floor2', 'wall', 'rimOp', 'rimMe', 'rimSide', 'torches', 'lines'].forEach(f => delete it[f]);
    }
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
      if (it.x != null) { it.x = Math.min(96, Math.max(4, Math.round(+it.x || 0))); it.y = Math.min(97, Math.max(3, Math.round(+it.y || 0))); }
      if (it.next) it.next = it.next.filter(id => v.some(o => o.id === id && o.id !== it.id));
      it.arena = String(it.arena || '');
      if (it.deck.length && !it.deck.some(id => CARD[id].kind === 'criatura')) return { why: `O baralho de "${it.name}" precisa de pelo menos 1 personagem.` };
    }
    if (k === 'missions') {
      it.title = String(it.title || '').trim(); if (!it.title) return { why: 'Toda missão precisa de título.' };
      if (it.stat === 'prog_wins' && it.opp) { if (!OPPONENTS.some(o => o.id === it.opp)) return { why: `A missão "${it.title}" usa um oponente que não está publicado na Progressão.` }; }
      else delete it.opp;
      it.goal = Math.max(1, int(it.goal, 1)); it.reward = { gold: int((it.reward || {}).gold), exp: int((it.reward || {}).exp) };
    }
  }
  return { v };
}
async function devPublish(k) {
  if (typeof SB === 'undefined' || !SB || !ONLINE.user || !isDev()) { toast('Entre com uma conta de desenvolvedor para publicar.'); return; }
  if (k.includes('+')) { for (const x of k.split('+')) if (DEV.dirty[x] && !(await devPublish(x))) return false; return true; }
  const { v, why } = devClean(k, devGet(k));
  if (why) { toast(why); return; }
  try {
    const { error } = await withTimeout(SB.rpc('save_content', { p_key: k, p_value: v }), 10000);
    if (error) throw error;
    applyContent(k, clone(v));
    DEV.d[k] = null; DEV.dirty[k] = false; devKeep();
    toast('Publicado! Os jogadores recebem ao abrir o jogo.'); rerender();
    return true;
  } catch (e) {
    const m = String((e && (e.message || e.code)) || e);
    toast(/save_content|could not find the function|schema cache|conteudo_invalido/i.test(m) ? 'Falta rodar supabase/dev-content.sql no Supabase.' : econErr(e));
    return false;
  }
}

const DEV_LIST_SCR = { traits: 'devTraits', packs: 'devPacks', opponents: 'devProg', missions: 'devMiss', economy: 'devEcon', arenas: 'devArenas', map: 'devMap', 'map+opponents': 'devMap' };
const DEV_EDIT_SCR = { packs: 'devPack', opponents: 'devOpp', missions: 'devMis', arenas: 'devArena' };
Object.assign(ACT, {
  devPublish: d => devPublish(d.k),
  devDiscard: d => { d.k.split('+').forEach(x => { DEV.d[x] = null; DEV.dirty[x] = false; }); devKeep(); toast('Alterações descartadas'); go(DEV_LIST_SCR[d.k]); },
  devAdd: d => {
    const k = d.k, list = devGet(k);
    if (k === 'packs') list.push({ id: devNewId('p'), name: 'Novo pacote', lines: ['NOVO', 'PACOTE'], type: 'fogo', code: nextPackCode(list), c1: '#ff8a3d', c2: '#b8231f', c3: '#ffd36b', price: ECONOMY.packGold, cards: [], active: false });
    if (k === 'opponents') list.push({ id: devNewId('o'), name: 'Novo oponente', type: 'fogo', diff: DIFFS[0], boss: (CARDS.find(c => c.kind === 'criatura') || {}).id, level: 1, deck: [], expWin: ECONOMY.winExp, expLose: ECONOMY.loseExp, firstGold: 0 });
    if (k === 'missions') list.push({ id: devNewId('m_'), tab: 'dia', title: 'Nova missão', stat: 'wins', goal: 1, reward: { gold: 5, exp: 0 } });
    if (k === 'arenas') list.push({ ...clone(ARENAS_DEFAULT), id: devNewId('a'), name: 'Novo cenário' });
    devMark(k);
    go(DEV_EDIT_SCR[k], { i: list.length - 1 });
    if (k === 'packs') toast('Pacote novo começa desativado: marque "À venda" quando estiver pronto.');
  },
  devDel: d => {
    const k = d.k, it = devGet(k)[+d.i]; if (!it) return;
    const tip = k === 'packs' ? '<p style="text-align:center;color:#7d889a">Dica: para só tirar da loja, desmarque "À venda". Quem já tem cartas deste pacote continua com elas.</p>' : '';
    modal(`<div class="mod"><h3>Excluir "${esc(it.name || it.title || '')}"?</h3>${tip}<p style="text-align:center">Só vale para os jogadores depois de <b>Publicar</b>.</p>
      <div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button><button class="pill" style="background:#ff5a7a;color:#fff" data-act="devDelOk" data-k="${k}" data-i="${d.i}">Excluir</button></div></div>`);
  },
  devDelOk: d => {
    const list = devGet(d.k), gone = list[+d.i]; list.splice(+d.i, 1); devMark(d.k);
    // oponente excluído: os caminhos que chegavam nele somem do mapa
    if (d.k === 'opponents' && gone) list.forEach(o => { if (o.next) o.next = o.next.filter(id => id !== gone.id); });
    closeModal(); go(DEV_LIST_SCR[d.k]);
  },
  devArenaReset: () => { const a = devGet('arenas')[+currentParams.i]; if (a) { Object.assign(a, scenePreset(a.scene, { fx: a.fx, img: a.img })); DEV.dirty.arenas = true; rerender(); } },
  devArenaImgDel: () => { const a = devGet('arenas')[+currentParams.i]; if (a) { a.img = ''; DEV.dirty.arenas = true; rerender(); } },
  devMapImgDel: () => { devGet('map').img = ''; DEV.dirty.map = true; rerender(); },
  // atalhos do mapa: caminhos em ordem e pontos em zigue-zague (na ordem da lista)
  devMapLine: () => { const l = devGet('opponents'); devMapFix(); l.forEach((o, i) => { o.next = i < l.length - 1 ? [l[i + 1].id] : []; }); DEV.dirty.opponents = true; rerender(); },
  devMapZig: () => { const l = devGet('opponents'); devMapFix(); l.forEach(o => { delete o.x; delete o.y; }); mapNodes(l).forEach(nd => { nd.o.x = nd.x; nd.o.y = nd.y; }); DEV.dirty.opponents = true; rerender(); },
  devMove: d => {
    const list = devGet(d.k), i = +d.i, j = i + +d.d; if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]]; devMark(d.k); rerender();
  },
  devClearDeck: d => { devGet('opponents')[+d.i].deck = []; DEV.dirty.opponents = true; rerender(); },
  devPick: d => devPickOpen(d.k, +d.i, d.f),
  devPickT: d => {
    const { k, i, f } = DEV.pick, it = devGet(k)[i], max = PICK_F[f][1], l = it[f] = (it[f] || []).filter(id => CARD[id]);
    const j = l.indexOf(d.id);
    if (j >= 0) l.splice(j, 1);
    else if (max && l.length >= max) { toast(`No máximo ${max} cartas: toque numa escolhida para tirar`); return; }
    else l.push(d.id);
    DEV.pick.pre = false; devMark(DEV.pick.k); devPickRows();
  },
  devPickN: d => {
    const it = devGet('opponents')[DEV.pick.i]; it.deck = it.deck || [];
    if (+d.n > 0) { if (it.deck.length >= deckMax()) { toast(`O baralho já tem ${deckMax()} cartas`); return; } it.deck.push(d.id); }
    else { const j = it.deck.lastIndexOf(d.id); if (j >= 0) it.deck.splice(j, 1); }
    DEV.dirty.opponents = true; devPickRows();
  },
  devPickNone: () => { const P = DEV.pick; devGet(P.k)[P.i][P.f] = [];
    if (P.f === 'cards') { devMark(P.k); P.pre = false; closeModal(); DEV.pick = null; toast('O pacote volta a usar as cartas marcadas no Editor'); rerender(); return; }
    devMark(P.k); devPickRows(); },
  devPickDone: () => { const P = DEV.pick; if (P && P.pre) devGet(P.k)[P.i][P.f] = [];   // abriu e fechou sem mudar: continua seguindo o Editor
    closeModal(); DEV.pick = null; rerender(); },
});
