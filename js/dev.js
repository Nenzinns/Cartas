/* =========================================================
   ÁREA DO DESENVOLVEDOR (contas de desenvolvedor)
   Abas: Cartas (o Editor, em js/forge.js) · Pacotes · Progressão (lista e mapa da campanha) · Bots (no fim deste arquivo) · Cenários · Missões · Economia.
   Cada aba edita uma cópia (rascunho na memória) e "Publicar" manda para o servidor (save_content, ver
   supabase/dev-content.sql). Os jogadores recebem a versão nova ao abrir o jogo (loadContent em js/online.js).
   ========================================================= */
const DEV = { d: {}, dirty: {}, q: '', pick: null };
const DEV_LIVE = { packs: PACKS, opponents: OPPONENTS, missions: MISSIONS, economy: ECONOMY, arenas: ARENAS, map: MAP };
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
const MISS_STATS = [['packs', 'Pacotes abertos'], ['wonder', 'Escolhas do dia'], ['battles', 'Batalhas jogadas'], ['wins', 'Vitórias'], ['unique', 'Cartas diferentes na coleção'],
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
const ECON_FIELDS = [['levelExp', 'EXP para subir do nível 1'], ['levelGrow', 'Aumento de EXP a cada nível (%)'], ['giftGold', 'Presente diário (essências)'], ['packGold', 'Preço padrão do pacote (essências)'], ['winExp', 'EXP padrão por vitória'], ['loseExp', 'EXP padrão por derrota'],
  ['pvpWinExp', 'EXP da vitória online (nível)'], ['pvpLoseExp', 'EXP da derrota online (nível)'],
  ['rankWinPts', 'Ranking: pontos da vitória na Fila (3 dá, −3 tira)'], ['rankLosePts', 'Ranking: pontos da derrota na Fila (3 dá, −3 tira)'],
  ['guildGoal', 'Guilda: vitórias da missão semanal'], ['guildGold', 'Guilda: essências da missão (cada membro)'], ['guildMax', 'Guilda: limite de membros'],
  ['deckMin', 'Baralho: mínimo de cartas'], ['deckMax', 'Baralho: máximo de cartas (até 40)'], ['copiesMax', 'Baralho: cópias de uma mesma carta']];
const ECON_SIGNED = ['rankWinPts', 'rankLosePts'];   // aceitam número negativo (tira pontos; ninguém fica abaixo de 0)
// Ranking: prêmio por partida da Fila e prêmio de cada faixa no fim da temporada (supabase/ranking-premios-2026-12.sql)
const RANK_TIERS = [['c', 'Colorido (1º)'], ['o', 'Ouro'], ['p', 'Prata'], ['b', 'Bronze']];
function devRankHTML(e) {
  const packs = [['', 'Nenhum'], ...devGet('packs').map(p => [p.id, p.name || p.id])];
  const prize = (lbl, g, pk, n) => `<p class="dev-sub">${lbl}</p>` + row(dFld('Essências', dNum('economy', null, g, getPath(e, g))),
    dFld('Pacote', dSel('economy', null, pk, getPath(e, pk) || '', packs)), dFld('Quantos', dNum('economy', null, n, getPath(e, n), 0, 99)));
  const ss = e.season || {};
  return `<div class="ff-sec"><h4>Ranking: prêmios</h4>
    ${prize('Vitória na Fila', 'rankWinGold', 'rankWinPack', 'rankWinPackN')}
    ${prize('Derrota na Fila', 'rankLoseGold', 'rankLosePack', 'rankLosePackN')}
    <p class="dev-note">Por partida da Fila (contra jogador ou bot), além dos pontos e do EXP. Os pacotes do prêmio abrem na hora:
      as cartas entram na coleção e aparecem na tela de resultado (e no aviso do fim da temporada).</p>
    ${row(dFld('Fim da temporada (último dia)', `<input class="fi" type="date" ${bindAttr('economy', null, 'season.end')} value="${esc(ss.end || '')}">`))}
    ${RANK_TIERS.map(([k, n]) => prize(n, `season.${k}.gold`, `season.${k}.pack`, `season.${k}.n`)).join('')}
    <p class="dev-note">No dia seguinte ao fim (UTC), quem jogou na Fila na temporada recebe o prêmio da faixa em que terminou e vê um aviso
      ao entrar. Depois os pontos, vitórias e derrotas de todos voltam a 0. Para a próxima temporada, escolha uma nova data.</p></div>`;
}
// pacotes e Escolha do dia: chances de cada raridade, energia máxima e recarga (supabase/economia-taxas-energia-2026-12.sql)
const RATE_ROWS = [['rateLow', 'Cartas 1–3'], ['rate4', 'Carta 4'], ['rate5', 'Carta 5']];
const RATE_PLAIN = { packEnergy: [2, 1, 10], wonderMax: [5, 1, 20], energyHours: [12, 1, 168] };
function devRatesHTML(e) {
  const tbl = rows => `<table class="dev-rates"><tr><td></td>${[1, 2, 3, 4].map(r => `<th>${RARITY_NAMES[r]}</th>`).join('')}<th>Soma</th></tr>${rows.map(([k, n]) => {
    const w = Array.isArray(e[k]) ? e[k] : RATE_DEF[k], s = w.reduce((a, b) => a + (+b || 0), 0);
    return `<tr><td>${n}</td>${[0, 1, 2, 3].map(j => `<td>${dNum('economy', null, `${k}.${j}`, w[j] ?? 0, 0, 100)}</td>`).join('')}<td class="${s === 100 ? 'ok' : 'bad'}" data-rsum="${k}">${s}</td></tr>`; }).join('')}</table>`;
  const num = (f, n) => dFld(n, dNum('economy', null, f, e[f] ?? RATE_PLAIN[f][0], RATE_PLAIN[f][1], RATE_PLAIN[f][2]));
  return `<div class="ff-sec"><h4>Pacotes e Escolha do dia</h4>
    <p class="dev-sub">Chances do pacote (%; cada linha soma 100)</p>${tbl(RATE_ROWS)}
    <p class="dev-sub">Chances da Escolha do dia (cada uma das 5 cartas)</p>${tbl([['rateWonder', 'Cada carta']])}
    ${row(num('packEnergy', 'Energia de pacote (máx.)'), num('wonderMax', 'Escolhas do dia (máx.)'), num('energyHours', 'Recarga de 1 (horas)'))}
    <p class="dev-note">As chances valem para os pacotes comprados, os prêmios do Ranking e a tela "Cartas e Taxas" da loja. A energia de pacote e as
      Escolhas do dia recarregam 1 de cada a cada ${e.energyHours ?? 12} h.</p></div>`;
}
// evento da tela inicial (fica junto da Economia; ver BANNERS em js/app.js)
function devEventHTML(e) {
  const ev = e.event || {}, at = f => bindAttr('economy', null, 'event.' + f);
  const cards = CARDS.filter(c => c.active !== false).sort((a, b) => a.name.localeCompare(b.name)).map(c => [c.id, c.name]);
  const date = (f, v) => `<input class="fi" type="date" ${at(f)} value="${esc(v || '')}">`;
  return `<div class="ff-sec"><h4>Evento na tela inicial</h4>
    <label class="ff-ck"><input type="checkbox" ${at('on')} ${ev.on ? 'checked' : ''}>Mostrar o banner do evento</label>
    ${row(dFld('Título', dIn('economy', null, 'event.title', ev.title, 'Ex.: Semana do Fogo'), 'w3'))}
    ${row(dFld('Texto', dIn('economy', null, 'event.text', ev.text, 'Uma frase curta'), 'w3'))}
    ${row(dFld('Cor', dSel('economy', null, 'event.type', ev.type || 'fogo', elOpts())), dFld('Ao tocar, abre', dSel('economy', null, 'event.to', ev.to || 'shop', Object.entries(EVENT_TO))))}
    ${row(dFld('Carta no banner', dSel('economy', null, 'event.card', ev.card || '', [['', 'Nenhuma (símbolo do elemento)'], ...cards]), 'w3'))}
    ${row(dFld('Começa em', date('from', ev.from)), dFld('Termina em', date('until', ev.until)))}
    <p class="dev-note">Datas em branco = sem limite (dias em UTC, o último dia incluído). O banner só anuncia: as recompensas do evento são
      definidas nas outras abas (missões, pacotes…).</p></div>`;
}
// o que impede o baralho de um oponente de valer (as mesmas regras do baralho dos jogadores e dos bots); '' = nada
const oppDeckWhy = deck => { const ids = (deck || []).filter(id => CARD[id]);
  if (!ids.length) return 'Monte o baralho: sem ele o oponente não pode ser enfrentado';
  if (ids.some(localOnly)) return 'O baralho tem cartas que ainda não foram publicadas no Editor';
  return (deckProblem(ids) || '').replace('Seu baralho', 'O baralho'); };
const elOpts = () => ELEMENTS.map(t => [t, TYPES[t].n]);
const cardName = id => (CARD[id] ? CARD[id].name : id);

/* ---------------- partes da tela ---------------- */
function devTabsHTML(cur) {
  const T = [['forge', 'Cartas'], ['devPacks', 'Pacotes', 'packs'], ['devProg', 'Progressão', 'opponents', 'map'], ['devBots', 'Bots', 'bots'], ['devArenas', 'Cenários', 'arenas'], ['devMiss', 'Missões', 'missions'], ['devEcon', 'Economia', 'economy']];
  const cards = typeof forgePending === 'function' ? forgePending() : 0;   // cartas com algo para publicar
  return `<div class="dev-tabs">${T.map(([s, n, k, k2]) => `<button class="${cur === s ? 'on' : ''}" data-act="go" data-to="${s}">${n}${s === 'forge' && cards ? `<b class="dev-cnt" title="${cards} ${cards === 1 ? 'carta' : 'cartas'} para publicar">${cards}</b>` : (k && DEV.dirty[k]) || (k2 && DEV.dirty[k2]) ? '<i></i>' : ''}</button>`).join('')}</div>`;
}
const devHead = cur => `${pageHead(`Desenvolvedor`, '', 'data-act="go" data-to="menu"')}${devTabsHTML(cur)}${devAllHTML()}`;
// Publicar tudo: aparece quando duas ou mais abas têm alterações (as cartas e os bots publicam à parte)
const DEV_PUB_KEYS = ['packs', 'opponents', 'map', 'arenas', 'missions', 'economy'];
const DEV_KEY_NAME = { packs: 'Pacotes', opponents: 'Progressão', map: 'Progressão', arenas: 'Cenários', missions: 'Missões', economy: 'Economia' };
function devAllHTML() {
  const ks = DEV_PUB_KEYS.filter(k => DEV.dirty[k]), names = [...new Set(ks.map(k => DEV_KEY_NAME[k]))];
  return names.length > 1 ? `<div class="dev-pub dev-all"><span>${joinE(names)} têm alterações não publicadas</span><button class="btn-main" data-act="devPublish" data-k="${ks.join('+')}">Publicar tudo</button></div>` : '';
}
// backup de uma aba (k pode juntar assuntos: 'opponents+map'). Importar só põe no rascunho: nada vale antes de Publicar
const devBackupHTML = k => `<div class="ff-actions2 dev-bk"><button class="pill" data-act="devBackup" data-k="${k}">⬇ Salvar backup</button><label class="pill ff-up">Importar backup<input type="file" accept=".json,application/json" data-devimp="${k}" hidden></label><button class="pill" data-act="devVers" data-k="${k}">🕘 Versões</button></div>`;
// versões publicadas (supabase/conteudo-versoes-2026-12.sql): o servidor guarda as últimas 30 de cada aba
const VERS_NAME = { packs: 'Pacotes', opponents: 'Oponentes', map: 'Mapa', arenas: 'Cenários', missions: 'Missões', economy: 'Economia' };
const versErr = e => { const m = String((e && (e.message || e.code)) || e || '');
  if (/content_version/.test(m) && /PGRST202|does not exist|schema cache/i.test(m)) return 'O servidor ainda não guarda as versões (rode o supabase/conteudo-versoes-2026-12.sql).';
  return typeof pubErr === 'function' ? pubErr(e) : 'Não deu para buscar as versões'; };
const versWhen = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
async function devVers(k) {
  if (typeof SB === 'undefined' || !SB || !ONLINE.user) { toast('Entre com a conta de desenvolvedor para ver as versões.'); return; }
  modal('<div class="mod"><h3>Versões publicadas</h3><p class="empty-msg">Carregando…</p></div>');
  try {
    const parts = await Promise.all(k.split('+').map(async x => { const { data, error } = await withTimeout(SB.rpc('content_versions', { p_key: x }), 10000); if (error) throw error; return [x, data]; }));
    const many = parts.length > 1;
    modal(`<div class="mod dev-vers"><button class="mod-close" data-act="closeModal" aria-label="Fechar">${icon('close')}</button><h3>Versões publicadas</h3>
      <p class="dev-note" style="text-align:center">As últimas 30 publicações de cada aba. Escolher uma põe ela no rascunho: nada muda para os jogadores antes de <b>Publicar</b>.</p>
      ${parts.map(([x, d]) => `${many ? `<h4 class="dev-h">${VERS_NAME[x] || x}</h4>` : ''}<div class="list">
        ${d && d.cur ? `<div class="li dev-li"><div class="grow"><b>${versWhen(d.cur.at)}</b><small>${d.cur.by ? `por ${esc(d.cur.by)} · ` : ''}<b class="dev-live">no ar</b></small></div></div>` : ''}
        ${(d && d.list || []).map(v => `<div class="li dev-li"><div class="grow"><b>${versWhen(v.at)}</b><small>${v.by ? `por ${esc(v.by)}` : ''}</small></div><button class="pill" data-act="devVerUse" data-id="${v.id}">Pôr no rascunho</button></div>`).join('')
          || '<p class="dev-note" style="text-align:center">Nenhuma versão anterior guardada ainda: elas são guardadas a partir da próxima publicação.</p>'}</div>`).join('')}
      <div class="mod-foot"><button class="btn-main" data-act="closeModal">Fechar</button></div></div>`);
  } catch (e) { closeModal(); toast(versErr(e)); }
}
async function devVerUse(id) {
  try {
    const { data, error } = await withTimeout(SB.rpc('content_version', { p_id: +id }), 10000); if (error) throw error;
    if (!data || !DEV_LIVE[data.key]) { toast('Versão não encontrada'); return; }
    DEV.d[data.key] = clone(data.value); devMark(data.key); closeModal(); rerender(); toast('Versão no rascunho: confira e publique para valer');
  } catch (e) { toast(versErr(e)); }
}
function devBackup(k) {
  const o = { otcg: 'conteudo', em: new Date().toISOString() }; k.split('+').forEach(x => { o[x] = devGet(x); });
  download(`backup-${k.replace('+', '-')}-${today()}.json`, new Blob([JSON.stringify(o, null, 2)], { type: 'application/json' }));
}
async function devImport(k, file) {
  let o; try { o = JSON.parse(await readFile(file, 'readAsText')); } catch (e) { toast('Este arquivo não é um backup válido'); return; }
  const ks = k.split('+').filter(x => o && o[x] && typeof o[x] === 'object' && Array.isArray(o[x]) === Array.isArray(DEV_LIVE[x]));
  if (!ks.length) { toast('Este backup não é desta aba'); return; }
  ks.forEach(x => { DEV.d[x] = clone(o[x]); devMark(x); }); rerender(); toast('Backup no rascunho: confira e publique para valer');
}
document.addEventListener('change', e => { const t = e.target.closest && e.target.closest('[data-devimp]');
  if (t && t.files[0]) { devImport(t.dataset.devimp, t.files[0]); t.value = ''; } });
const devSubHead = (back, title) => `${pageHead(`${title}`, '', `data-act="go" data-to="${back}"`)}`;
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

const getPath = (o, path) => path.split('.').reduce((t, k) => (t == null ? undefined : t[k]), o);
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
    if (t.dataset.dt === 'num') v = Math.max(Math.min(0, +t.min || 0), Math.round(+v || 0));   // só os campos com mínimo negativo aceitam número negativo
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
        Toque num pacote para editar.</p><div id="devpub">${devPubHTML('packs')}</div>${devBackupHTML('packs')}</div>
      <div class="list">${list.map((p, i) => `<div class="li dev-li ${p.active === false ? 'off' : ''}" data-act="go" data-to="devPack" data-i="${i}">
          <div class="dev-pk">${packHTML(p)}</div>
          <div class="grow"><b>${esc(p.name || 'Sem nome')}</b><small>${p.active === false ? 'Desativado' : 'À venda'} · ${packPrice(p)} essências · ${packPool(p).length} carta(s)${p.cards && p.cards.length ? ' escolhida(s)' : ' marcadas no Editor'}${packPool(p).some(c => !hasArt(c)) ? ` · <span class="dev-warn">${packPool(p).filter(c => !hasArt(c)).length} sem imagem</span>` : ''}</small></div>${icon('chev')}</div>`).join('')}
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
          ${row(dFld('Símbolo', dSel(k, i, 'type', pk.type, elOpts())))}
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
          ${row(dFld('Preço sem energia (essências)', dNum(k, i, 'price', packPrice(pk), 1, 999)),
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
        <div class="dev-ends"><button class="pill" data-act="devDup" data-k="${k}" data-i="${i}">⧉ Duplicar</button><button class="pill dev-del" data-act="devDel" data-k="${k}" data-i="${i}">Excluir pacote</button></div>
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
        <div id="devpub">${devPubHTML('opponents')}</div>${devBackupHTML('opponents+map')}</div>
      <div class="list">${list.map((o, i) => `<div class="li dev-li">
          <span class="dev-ord"><button class="round sm" data-act="devMove" data-k="opponents" data-i="${i}" data-d="-1" ${i ? '' : 'disabled'}>▲</button><b>${i + 1}</b>
            <button class="round sm" data-act="devMove" data-k="opponents" data-i="${i}" data-d="1" ${i < list.length - 1 ? '' : 'disabled'}>▼</button></span>
          <div class="grow" data-act="go" data-to="devOpp" data-i="${i}"><b>${typeIcon(o.type)} ${esc(o.name || 'Sem nome')}</b>
            <small>${esc(o.diff || '')} · Nv. ${o.level || 1} · ${o.deck && o.deck.length ? `${o.deck.length} cartas` : '<b class="bot-pend">sem baralho</b>'} · ${o.expWin ?? ECONOMY.winExp}/${o.expLose ?? ECONOMY.loseExp} EXP${o.firstGold ? ` · ${o.firstGold} essências` : ''}</small></div>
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
          ${row(dFld('Dificuldade', dSel(k, i, 'diff', o.diff, [...new Set([...DIFFS, o.diff || DIFFS[0]])].map(x => [x, x]))), dFld('Símbolo e cor <small>(no mapa)</small>', dSel(k, i, 'type', o.type, elOpts())))}
          ${row(dFld('Carta de capa', dSel(k, i, 'boss', o.boss, chars.map(c => [c.id, c.name])), 'w2'))}
          <p class="dev-note">O cenário da batalha é o cenário base (o primeiro da aba Cenários) ou o do terreno em jogo. A posição no mapa e os caminhos ficam em “Editar o mapa da campanha”.</p>
        </div>
        <div class="ff-sec"><h4>Nível e recompensas</h4>
          ${row(dFld('Nível mínimo do jogador', dNum(k, i, 'level', o.level || 1, 1, 999)), dFld('Essências na 1ª vitória', dNum(k, i, 'firstGold', o.firstGold || 0, 0, 9999)))}
          ${row(dFld('EXP na vitória', dNum(k, i, 'expWin', o.expWin ?? ECONOMY.winExp)), dFld('EXP na derrota', dNum(k, i, 'expLose', o.expLose ?? ECONOMY.loseExp)))}
          <p class="dev-note">O EXP para subir de nível vem da aba Economia. As essências da 1ª vitória são dadas uma vez só.</p>
        </div>
        <div class="ff-sec"><h4>Baralho do oponente</h4>
          <p class="dev-note">${deck.length ? `${deck.length} carta(s).` : '<b class="bot-pend">⚠ Monte o baralho:</b> sem ele o oponente não pode ser enfrentado.'}</p>
          ${deck.length && oppDeckWhy(deck) ? `<p class="dev-note dev-bad">⚠ ${esc(oppDeckWhy(deck))}. Mude antes de publicar: as regras de baralho da Economia valem também para os oponentes.</p>` : ''}
          ${deck.length ? `<div class="dev-tags">${Object.entries(counts).map(([id, n]) => `<span>${n}× ${esc(cardName(id))}</span>`).join('')}</div>` : ''}
          <button class="pill" data-act="devPick" data-k="${k}" data-i="${i}">Montar baralho</button>
        </div>
        <div id="devpub" class="dev-pub-w">${devPubHTML(k)}</div>
        <div class="dev-ends"><button class="pill" data-act="devDup" data-k="${k}" data-i="${i}">⧉ Duplicar</button><button class="pill dev-del" data-act="devDel" data-k="${k}" data-i="${i}">Excluir oponente</button></div>
      </div></div>`;
  }, bind(el) { devBind(el); }},

  devArenas: { tab: 'menu', render() {
    if (devGuard()) return devGuard();
    const list = devGet('arenas');
    return `<div class="col forge">${devHead('devArenas')}
      <div class="col-panel"><p class="ff-intro">Os <b>cenários</b> das batalhas (floresta, cânion, rio, castelo…), cobrindo a tela inteira. O <b>primeiro</b> da lista é o <b>cenário base</b>:
        vale em todas as partidas (contra o robô e online) enquanto não há terreno em jogo. Com um terreno em jogo, o fundo é a arte da carta de terreno.</p><div id="devpub">${devPubHTML('arenas')}</div>${devBackupHTML('arenas')}</div>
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
        As essências do jogo vêm daqui e do presente diário. <b>Arraste</b> pelo ⋮⋮ para mudar a ordem em que aparecem no jogo.</p><div id="devpub">${devPubHTML('missions')}</div>${devBackupHTML('missions')}</div>
      <div class="list">${MISS_TABS.map(([t, n]) => {
        const items = list.map((m, i) => [m, i]).filter(([m]) => m.tab === t);   // n = nome no singular
        return `<h4 class="dev-h">${{ dia: 'Diárias', semana: 'Semanais', mes: 'Mensais', conquista: 'Conquistas' }[t] || n}</h4>${items.map(([m, i]) => `<div class="li dev-li dev-mi" data-g="${t}" data-i="${i}">
          <span class="dev-grip" title="Arraste para mudar a ordem" aria-label="Arraste para mudar a ordem">⋮⋮</span>
          <div class="grow" data-act="go" data-to="devMis" data-i="${i}"><b>${esc(m.title || 'Sem título')}</b><small>${missWhat(m)} · ${[m.reward && m.reward.gold ? `${m.reward.gold} essências` : '', m.reward && m.reward.exp ? `${m.reward.exp} EXP` : ''].filter(Boolean).join(' + ') || 'sem recompensa'}</small></div><span data-act="go" data-to="devMis" data-i="${i}">${icon('chev')}</span></div>`).join('') || '<p class="dev-note">Nenhuma.</p>'}`;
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
        ${row(dFld(m.stat === 'rank_pos' ? 'Top (posição)' : 'Meta', dNum(k, i, 'goal', m.goal, 1, 99999)), dFld('Essências', dNum(k, i, 'reward.gold', (m.reward || {}).gold || 0)), dFld('EXP', dNum(k, i, 'reward.exp', (m.reward || {}).exp || 0)))}
        <p class="dev-note">${MISS_NOTE[m.stat] ? MISS_NOTE[m.stat] + '<br>' : ''}Diárias, semanais e mensais contam só o que foi feito no período (UTC; a semana começa na segunda).</p></div>
        <div id="devpub" class="dev-pub-w">${devPubHTML(k)}</div>
        <div class="dev-ends"><button class="pill" data-act="devDup" data-k="${k}" data-i="${i}">⧉ Duplicar</button><button class="pill dev-del" data-act="devDel" data-k="${k}" data-i="${i}">Excluir missão</button></div>
      </div></div>`;
  }, bind(el) { devBind(el, t => { if (t.dataset.df === 'stat') { const m = devGet('missions')[+t.dataset.di]; if (m && m.stat !== 'prog_wins') delete m.opp; rerender(); } }); }},

  devEcon: { tab: 'menu', render() {
    if (devGuard()) return devGuard();
    const e = devGet('economy');
    return `<div class="col forge">${devHead('devEcon')}
      <div class="col-panel"><p class="ff-intro">Valores gerais do jogo. A EXP de cada oponente da Progressão e o preço de cada pacote
        são definidos nas abas deles; estes valem quando não há um valor próprio.</p><div id="devpub">${devPubHTML('economy')}</div>${devBackupHTML('economy')}</div>
      <div class="ff-form"><div class="ff-sec"><h4>Economia</h4>
        ${ECON_FIELDS.map(([f, n]) => row(dFld(n, dNum('economy', null, f, e[f], ECON_SIGNED.includes(f) ? -9999 : 0)))).join('')}
</div>${devRatesHTML(e)}${devRankHTML(e)}${devEventHTML(e)}</div></div>`;
  }, bind(el) { devBind(el, t => { const k = (t.dataset.df || '').split('.')[0], c = $(`[data-rsum="${k}"]`, el); if (!c) return;   // soma da linha de chances
    const s = devGet('economy')[k].reduce((a, b) => a + (Math.max(0, Math.round(+b || 0))), 0); c.textContent = s; c.className = s === 100 ? 'ok' : 'bad'; }); }},
});

/* ---------------- escolher cartas (pacote: quais podem sair, estampa e destaques · oponente: baralho com cópias) ---------------- */
// listas do pacote: título da janela e limite (estampa e destaques guardam a ordem em que foram tocadas)
const PICK_F = { cards: ['Cartas do pacote', 0], art: ['Cartas na estampa', PACK_ART_MAX], feat: ['Destaques acima do pacote', PACK_FEAT_MAX] };
function devChosen(ids, none, some) {
  const l = (ids || []).filter(id => CARD[id]);
  return `<p class="dev-note">${l.length ? some : none}</p>${l.length ? `<div class="dev-tags">${l.map((id, n) => `<span>${n + 1}. ${esc(cardName(id))}</span>`).join('')}</div>` : ''}`;
}
function devPickRows() {
  const P = DEV.pick, it = devGet(P.k)[P.i], deck = P.k === 'opponents' || P.k === 'bots', q = DEV.q.trim().toLowerCase();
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
    <h3>${k === 'opponents' ? 'Baralho do oponente' : k === 'bots' ? 'Baralho do bot' : PICK_F[f][0]}</h3><p class="dev-note" id="dpcount"></p>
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
  rank_pos: 'Completa quando a melhor posição do jogador no ranking, no período, for esta ou melhor (ex.: 10 = top 10). A temporada termina na data escolhida em Economia › Ranking.',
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
  if (k === 'economy') { const g0 = +v.levelGrow === 0; ECON_FIELDS.forEach(([f]) => { v[f] = ECON_SIGNED.includes(f) ? Math.max(-9999, Math.min(9999, Math.round(+v[f] || 0))) : int(v[f], ECONOMY[f]); }); if (g0) v.levelGrow = 0;   // 0% = todos os níveis pedem o mesmo EXP v.packGold = Math.max(1, v.packGold);
    // baralho: o servidor aceita até 40 cartas por partida online
    v.deckMax = Math.min(40, Math.max(1, v.deckMax)); v.deckMin = Math.min(v.deckMax, Math.max(1, v.deckMin)); v.copiesMax = Math.max(1, v.copiesMax);
    v.levelExp = Math.max(1, v.levelExp); v.levelGrow = Math.min(500, v.levelGrow);
    // Ranking: prêmios por partida e da temporada (pacote que não existe vira "nenhum")
    const pkOk = id => (devGet('packs').some(p => p.id === id) ? id : '');
    ['Win', 'Lose'].forEach(w => { v[`rank${w}Gold`] = int(v[`rank${w}Gold`]); v[`rank${w}Pack`] = pkOk(v[`rank${w}Pack`]); v[`rank${w}PackN`] = Math.min(99, int(v[`rank${w}PackN`])); });
    const ss = v.season = v.season || {};
    ss.end = /^\d{4}-\d{2}-\d{2}$/.test(ss.end || '') ? ss.end : '';
    RANK_TIERS.forEach(([k]) => { const t = ss[k] = ss[k] || {}; t.gold = int(t.gold); t.pack = pkOk(t.pack); t.n = Math.min(99, int(t.n)); });
    const ev = v.event;
    // chances: 4 inteiros de 0 a 100 que somam 100; energia e recarga dentro dos limites do servidor
    for (const [k, n] of [...RATE_ROWS, ['rateWonder', 'Escolha do dia']]) {
      const w = (Array.isArray(v[k]) ? v[k] : RATE_DEF[k]).slice(0, 4).map(x => Math.min(100, int(x))); while (w.length < 4) w.push(0);
      const s = w.reduce((a, b) => a + b, 0); if (s !== 100) return { why: `As chances de "${n}" precisam somar 100 (somam ${s}).` };
      v[k] = w;
    }
    Object.entries(RATE_PLAIN).forEach(([f, [d, lo, hi]]) => { v[f] = Math.min(hi, Math.max(lo, int(v[f], d))); });
    if (ev) {
      ev.title = String(ev.title || '').trim().slice(0, 40); ev.text = String(ev.text || '').trim().slice(0, 90); ev.on = !!ev.on;
      ev.type = TYPES[ev.type] ? ev.type : 'fogo'; ev.to = EVENT_TO[ev.to] ? ev.to : 'shop';
      if (ev.on && !ev.title) return { why: 'O evento precisa de título.' };
      if (ev.from && ev.until && ev.until < ev.from) return { why: 'O evento termina antes de começar.' };
    }
    return { v }; }
  const hex = (x, d) => (/^#[0-9a-f]{6}$/i.test(x || '') ? x : d), url = x => (/^https:\/\//.test(x || '') ? String(x).slice(0, 500) : '');
  if (k === 'map') { return { v: { color: hex(v.color, '#4f8a4c'), img: url(v.img) } }; }
  if (k === 'arenas' && !v.length) return { why: 'Precisa de pelo menos 1 cenário.' };
  for (const it of v) {
    if (k === 'arenas') {
      it.name = String(it.name || '').trim().slice(0, 40); if (!it.name) return { why: 'Todo cenário precisa de nome.' };
      const D = ARENAS_DEFAULT;
      if (!SCENES[it.scene]) it.scene = 'floresta';
      SCENE_COLORS.forEach(f => { it[f] = hex(it[f], SCENES[it.scene][f] || D[f]); });
      it.fx = it.fx !== false; it.img = url(it.img);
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
      delete it.arena;   // campo antigo: o cenário é o base ou o do terreno em jogo
      const bad = oppDeckWhy(it.deck); if (bad) return { why: `${it.name}: ${bad}.` };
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

const DEV_LIST_SCR = { packs: 'devPacks', opponents: 'devProg', missions: 'devMiss', economy: 'devEcon', arenas: 'devArenas', map: 'devMap', 'map+opponents': 'devMap' };
const DEV_EDIT_SCR = { packs: 'devPack', opponents: 'devOpp', missions: 'devMis', arenas: 'devArena' };
Object.assign(ACT, {
  devPublish: d => devPublish(d.k),
  devDiscard: d => { d.k.split('+').forEach(x => { DEV.d[x] = null; DEV.dirty[x] = false; }); devKeep(); toast('Alterações descartadas'); go(DEV_LIST_SCR[d.k]); },
  devBackup: d => devBackup(d.k),
  devVers: d => devVers(d.k),
  devVerUse: d => devVerUse(d.id),
  // cópia logo depois do original, com "(cópia)" no nome; o oponente copiado entra sem caminhos no mapa
  devDup: d => {
    const k = d.k, list = devGet(k), i = +d.i, it = list[i]; if (!it) return;
    const c = clone(it); c.id = devNewId({ packs: 'p', opponents: 'o', missions: 'm_' }[k]);
    if (k === 'missions') c.title = `${c.title || ''} (cópia)`.trim(); else c.name = `${c.name || ''} (cópia)`.trim();
    if (k === 'packs') c.code = nextPackCode(list);
    if (k === 'opponents') { c.next = []; if (c.x != null) { c.x = Math.min(96, +c.x + 6); c.y = Math.min(97, +c.y + 4); } }
    list.splice(i + 1, 0, c); devMark(k);
    go({ packs: 'devPack', opponents: 'devOpp', missions: 'devMis' }[k], { i: i + 1 }); toast('Cópia criada: publique para valer');
  },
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
    const k = DEV.pick.k, it = devGet(k)[DEV.pick.i]; it.deck = it.deck || [];
    if (+d.n > 0) { if (it.deck.length >= deckMax()) { toast(`O baralho já tem ${deckMax()} cartas`); return; } it.deck.push(d.id); }
    else { const j = it.deck.lastIndexOf(d.id); if (j >= 0) it.deck.splice(j, 1); }
    if (k === 'bots') botTouch(it); else DEV.dirty.opponents = true;
    devPickRows();
  },
  devPickNone: () => { const P = DEV.pick; devGet(P.k)[P.i][P.f] = [];
    if (P.f === 'cards') { devMark(P.k); P.pre = false; closeModal(); DEV.pick = null; toast('O pacote volta a usar as cartas marcadas no Editor'); rerender(); return; }
    devMark(P.k); devPickRows(); },
  devPickDone: () => { const P = DEV.pick; if (P && P.pre) devGet(P.k)[P.i][P.f] = [];   // abriu e fechou sem mudar: continua seguindo o Editor
    closeModal(); DEV.pick = null; rerender(); },
});


/* ---------------- Bots da Fila (supabase/bots-2026-12.sql) ----------------
   Ficam numa tabela do servidor (não no save_content): cada bot é publicado sozinho com bot_save.
   Os pontos são do servidor (o bot ganha e perde como os jogadores); aqui só dá para zerar.
   Na Fila, quando ninguém aparece em 20 s, entra um bot ativo; quem joga por ele é a função pvp-move (supabase/bot-ai.js). */
const BOT_DIFF_TXT = {
  'Iniciante': 'erra de propósito em 4 de cada 10 jogadas e não foge do perigo.',
  'Intermediário': 'erra de propósito em 15% das jogadas e foge pouco do perigo.',
  'Avançado': 'joga como os oponentes da Progressão: escolhe a melhor habilidade, foge do perigo e anda para a luta.',
  'Especialista': 'a IA da Progressão, e antes de cada jogada testa as melhores numa cópia da partida e escolhe a que deixa a mesa melhor.',
};
const BOT_DC = { 'Iniciante': '#4cd987', 'Intermediário': '#3db8ff', 'Avançado': '#ffb13d', 'Especialista': '#ff5a7a' };
const botErr = e => { const m = String((e && (e.message || e.code)) || e || '');
  if (/bot_list|bot_save|bot_delete|bot_reset/.test(m) && /PGRST202|does not exist|schema cache/i.test(m)) return 'O servidor ainda não tem os bots (rode o supabase/bots-2026-12.sql).';
  if (/sem_permissao/.test(m)) return 'Só contas de desenvolvedor mexem nos bots.';
  return econErr(e); };
const botTouch = b => { b._dirty = true; DEV.dirty.bots = true; };
const botsSync = () => { DEV.dirty.bots = (DEV.d.bots || []).some(b => b._dirty); };
async function botsLoad() {
  try { const { data, error } = await withTimeout(SB.rpc('bot_list'), 10000); if (error) throw error; DEV.d.bots = data || []; DEV.botErr = null; }
  catch (e) { DEV.botErr = botErr(e); }
  botsSync(); rerender();
}
const botDeckTxt = b => (b.deck && b.deck.length ? `${b.deck.length} cartas` : 'sem baralho');
const botDif = d => `<b class="bot-dif" style="background:${BOT_DC[d] || '#8f9bab'}">${esc(d || '')}</b>`;
const botPubHTML = b => (b._dirty
  ? `<div class="dev-pub"><span>Alterações ainda não publicadas</span>${b.id ? '<button class="pill" data-act="botDiscard">Descartar</button>' : ''}<button class="btn-main" data-act="botPublish" data-i="${DEV.d.bots.indexOf(b)}">Publicar</button></div>`
  : '<div class="dev-pub ok"><span>✓ Os jogadores veem esta versão</span></div>');
Object.assign(SCREENS, {
  devBots: { tab: 'menu', render() {
    if (devGuard()) return devGuard();
    const list = DEV.d.bots;
    return `<div class="col forge">${devHead('devBots')}
      <div class="col-panel"><p class="ff-intro">Os <b>bots</b> entram na <b>Fila</b> quando ninguém aparece em 20 segundos e jogam pela IA do servidor.
        Começam com 0 pontos, ganham e perdem como qualquer jogador e aparecem no <b>Ranking</b> Geral.</p></div>
      <div class="list">${DEV.botErr ? `<p class="empty-msg">${esc(DEV.botErr)}</p>` : !list ? '<p class="empty-msg">Carregando…</p>'
        : (list.map((b, i) => `<div class="li dev-li ${b.active === false ? 'off' : ''}" data-act="go" data-to="devBot" data-i="${i}">
          <div class="rk-av" style="--tc:${BOT_DC[b.diff] || '#8f9bab'}"><i></i><div>${avatarHTML(b.avatar)}</div></div>
          <div class="grow"><b>${esc(b.name || 'Sem nome')}</b><small>${botDif(b.diff)} ${b.rating ?? 0} pts · ${b.rank_w || 0}V ${b.rank_l || 0}D · ${botDeckTxt(b)}${b.active === false ? ' · pausado' : ''}${b._dirty ? ' · <b class="bot-pend">não publicado</b>' : ''}</small></div>${icon('chev')}</div>`).join('')
          || '<p class="empty-msg">Nenhum bot ainda.</p>') + '<button class="btn-main dev-add" data-act="botAdd">＋ Novo bot</button>'}</div></div>`;
  }, bind() { if (!DEV.d.bots && !DEV.botErr && SB && ONLINE.user) botsLoad(); }},

  devBot: { tab: 'menu', render(p) {
    if (devGuard()) return devGuard();
    const i = +p.i, k = 'bots', b = (DEV.d.bots || [])[i];
    if (!b) return SCREENS.devBots.render();
    const deck = b.deck || [], counts = {}; deck.forEach(id => { counts[id] = (counts[id] || 0) + 1; });
    const chars = deck.filter(id => CARD[id] && CARD[id].kind === 'criatura').length;
    return `<div class="col forge">${devSubHead('devBots', `Bot: ${esc(b.name || 'novo')}`)}
      <div class="ff-form">
        <div class="ff-sec"><h4>Bot</h4>
          ${row(dFld('Nome (como aparece para os jogadores)', dIn(k, i, 'name', b.name, 'Ex.: Luna_77'), 'w3'))}
          <div class="ff-f"><span>Foto</span><div class="av-grid bot-avs">${AVATAR_LOOKS.map((l, j) => `<button class="${(+b.avatar || 0) === j ? 'on' : ''}" data-act="botAv" data-i="${i}" data-av="${j}">${avatarSVG(l)}</button>`).join('')}</div></div>
          <label class="ff-ck"><input type="checkbox" ${bindAttr(k, i, 'active')} ${b.active !== false ? 'checked' : ''}>Ativo (entra na Fila)</label></div>
        <div class="ff-sec"><h4>Dificuldade</h4>
          <div class="bot-seg">${DIFFS.map(d => `<button class="${b.diff === d ? 'on' : ''}" style="--dc:${BOT_DC[d]}" data-act="botDiff" data-i="${i}" data-d="${d}">${d}</button>`).join('')}</div>
          <p class="dev-note"><b>${esc(b.diff)}:</b> ${BOT_DIFF_TXT[b.diff] || ''}</p></div>
        <div class="ff-sec"><h4>Baralho</h4>
          <p class="dev-note">${deck.length ? `${deck.length} cartas · ${chars} personagens` : 'Vazio: o bot só entra na Fila com um baralho.'}</p>
          ${deck.length ? `<div class="dev-tags">${Object.entries(counts).map(([id, n]) => `<span>${n}× ${esc(cardName(id))}</span>`).join('')}</div>` : ''}
          <button class="pill" data-act="devPick" data-k="${k}" data-i="${i}">Montar baralho</button></div>
        ${b.id ? `<div class="ff-sec"><h4>Ranking</h4>
          <div class="rk-chips bot-chips"><div><b>${b.rating ?? 0}</b><small>Pontos</small></div><div><b>${b.rank_w || 0}</b><small>Vitórias</small></div><div><b>${b.rank_l || 0}</b><small>Derrotas</small></div></div>
          <button class="pill" data-act="botReset" data-i="${i}">Zerar pontos</button></div>` : ''}
        <div id="devpub" class="dev-pub-w">${botPubHTML(b)}</div>
        <button class="pill dev-del" data-act="botDel" data-i="${i}">Excluir bot</button>
      </div></div>`;
  }, bind(el, p) {
    devBind(el, t => { const b = DEV.d.bots[+t.dataset.di]; if (!b) return; botTouch(b); const pub = $('#devpub', el); if (pub) pub.innerHTML = botPubHTML(b); });
  }},
});
Object.assign(ACT, {
  botAdd: () => {
    const list = DEV.d.bots || (DEV.d.bots = []);
    list.push({ id: null, name: 'Novo bot', diff: 'Intermediário', avatar: String(Math.floor(Math.random() * AVATAR_LOOKS.length)), deck: [], active: true, rating: 0, rank_w: 0, rank_l: 0, _dirty: true });
    botsSync(); go('devBot', { i: list.length - 1 });
  },
  botAv: d => { const b = DEV.d.bots[+d.i]; b.avatar = String(d.av); botTouch(b); rerender(); },
  botDiff: d => { const b = DEV.d.bots[+d.i]; b.diff = d.d; botTouch(b); rerender(); },
  botPublish: async d => {
    const i = +d.i, b = DEV.d.bots[i]; if (!b) return;
    b.name = String(b.name || '').trim().slice(0, 20); if (!b.name) { toast('O bot precisa de nome.'); return; }
    const ids = (b.deck || []).filter(id => CARD[id]);
    if (ids.some(localOnly)) { toast('O baralho tem cartas que ainda não foram publicadas no Editor.'); return; }
    const why = deckProblem(ids); if (why) { toast(why.replace('Seu baralho', 'O baralho do bot')); return; }
    try {
      const { data, error } = await withTimeout(SB.rpc('bot_save', { p: { id: b.id, name: b.name, diff: b.diff, avatar: String(b.avatar || '0'), deck: ids, active: b.active !== false } }), 10000);
      if (error) throw error;
      DEV.d.bots[i] = data; botsSync(); devKeep(); toast('Bot publicado!'); rerender();
    } catch (e) { toast(botErr(e)); }
  },
  botDiscard: () => { DEV.d.bots = null; DEV.dirty.bots = false; devKeep(); toast('Alterações descartadas'); go('devBots'); },
  botReset: d => {
    const b = DEV.d.bots[+d.i]; if (!b) return;
    modal(`<div class="mod"><h3>Zerar os pontos de "${esc(b.name)}"?</h3><p style="text-align:center">Volta para 0 pontos, sem vitórias nem derrotas. Vale na hora.</p>
      <div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button><button class="btn-main" data-act="botResetOk" data-i="${d.i}">Zerar</button></div></div>`);
  },
  botResetOk: async d => {
    const b = DEV.d.bots[+d.i]; closeModal(); if (!b || !b.id) return;
    try { const { error } = await withTimeout(SB.rpc('bot_reset', { p_id: b.id }), 10000); if (error) throw error;
      Object.assign(b, { rating: 0, rank_w: 0, rank_l: 0 }); toast('Pontos zerados'); rerender(); } catch (e) { toast(botErr(e)); }
  },
  botDel: d => {
    const b = DEV.d.bots[+d.i]; if (!b) return;
    modal(`<div class="mod"><h3>Excluir "${esc(b.name || '')}"?</h3><p style="text-align:center">${b.id ? 'O bot sai da Fila e do Ranking na hora. Partidas em andamento contra ele continuam até o fim.' : 'Ele ainda não foi publicado.'}</p>
      <div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button><button class="pill" style="background:#ff5a7a;color:#fff" data-act="botDelOk" data-i="${d.i}">Excluir</button></div></div>`);
  },
  botDelOk: async d => {
    const i = +d.i, b = DEV.d.bots[i]; closeModal(); if (!b) return;
    if (b.id) { try { const { error } = await withTimeout(SB.rpc('bot_delete', { p_id: b.id }), 10000); if (error) throw error; } catch (e) { toast(botErr(e)); return; } }
    DEV.d.bots.splice(i, 1); botsSync(); devKeep(); toast('Bot excluído'); go('devBots');
  },
});
