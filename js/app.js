/* =========================================================
   OPEN TCG — protótipo de jogo de cartas (navegador)
   ========================================================= */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rnd = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const esc = s => String(s).replace(/[&<>"]/g, m => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[m]));
const CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));
const appEl = document.getElementById('app');

/* ---------------- estado salvo ---------------- */
const SAVE_KEY = 'arcanum-proto-v1'; // nome interno antigo, mantido para não perder os saves
function defState() {
  return { collection:{}, level:1, exp:0, gold:24, stamina:2, staminaTs:Date.now(), wonder:5, wonderTs:Date.now(),
    stats:{ packs:0, wins:0, battles:0, wonder:0 }, claimed:{}, progress:{}, deck:'ar',
    seenNews:false, giftDay:'', name:'', started:false };
}
let S;
// deixa um save (do navegador ou da nuvem) no formato atual
function fixState(raw) {
  const st = fixSaveIds(Object.assign(defState(), raw || {}));   // códigos antigos de cartas do Editor (ver js/custom.js)
  st.deck = typeKey(st.deck); if (!ELEMENTS.includes(st.deck)) st.deck = 'ar'; // saves com os tipos antigos
  if (st.gold == null) st.gold = st.hourglass ?? 24;   // as Ampulhetas viraram Essências
  delete st.hourglass;
  /* vários baralhos: st.decks = [{ id, name, ids }], st.deckSel = o baralho usado na batalha.
     Saves antigos tinham um só (myDeck). */
  if (!Array.isArray(st.decks) || !st.decks.length) {
    st.decks = [{ id: 'd1', name: 'Meu Baralho', ids: Array.isArray(st.myDeck) ? st.myDeck.filter(id => CARD[id]) : buildDeck(st.deck).filter(id => CARD[id]) }];
  }
  st.pstats = st.pstats || {};   // progresso do dia/semana/mês (missões que se renovam)
  delete st.myDeck; delete st.dev; // o modo desenvolvedor agora vem da conta (servidor)
  if (!st.decks.some(d => d.id === st.deckSel)) st.deckSel = st.decks[0].id;
  if (!st.started) { buildDeck('ar').forEach(id => st.collection[id] = Math.min(2, (st.collection[id] || 0) + 1)); st.started = true; }
  return st;
}
try { S = fixState(JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { S = fixState({}); }
// guarda no navegador e, com conta conectada, também na nuvem (js/online.js)
function save() {
  S.savedAt = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {}
  if (typeof cloudQueue === 'function') cloudQueue();
}
save();

/* ---------------- tela: modo noturno e filtro de luz azul (ficam neste aparelho) ----------------
   Guardados à parte (DISP_KEY), fora do progresso: o progresso é trocado pelo da nuvem ao abrir o jogo e volta ao começo ao
   sair da conta, e levava junto o Modo noturno (o jogo às vezes abria claro). O index.html lê a mesma chave antes de
   desenhar a tela, para não piscar claro. Saves antigos: o valor que estava no progresso vale uma vez. */
const BLUE_LEVELS = [['Fraco', .12], ['Médio', .2], ['Forte', .3]];
const DISP_KEY = 'otcg_tela';
const DISP = (() => { try { const v = JSON.parse(localStorage.getItem(DISP_KEY)); if (v && typeof v === 'object') return v; } catch (e) {}
  return { dark: !!S.dark, blueOn: !!S.blueOn, blueLvl: S.blueLvl ?? 1 }; })();
const saveDisp = () => { try { localStorage.setItem(DISP_KEY, JSON.stringify(DISP)); } catch (e) {} };
saveDisp();
function applyDisplay() {
  document.documentElement.classList.toggle('dark', !!DISP.dark);
  let f = document.getElementById('bluef');
  if (!f) { f = document.createElement('div'); f.id = 'bluef'; document.body.appendChild(f); }
  f.style.opacity = DISP.blueOn ? (BLUE_LEVELS[DISP.blueLvl ?? 1] || BLUE_LEVELS[1])[1] : 0;
  const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = DISP.dark ? '#12161d' : '#eaf0f7';
}
applyDisplay();

const owned = id => S.collection[id] || 0;
// cartas novas (ainda não vistas na Coleção): ponto vermelho até tocar nelas
const isNewCard = id => !!(S.newCards && S.newCards[id]) && owned(id) > 0;
function markNew(ids) { S.newCards = S.newCards || {}; ids.forEach(id => { S.newCards[id] = true; }); }
const addCard = id => { if (!owned(id)) markNew([id]); S.collection[id] = owned(id) + 1; };
// economia no servidor ligada? (js/online.js)
const online = () => typeof econOn === 'function' && econOn();
// carta do Editor ainda não publicada (só existe neste navegador)
const localOnly = k => String(k).startsWith('u_') && !(typeof OFFICIAL !== 'undefined' && OFFICIAL.has(k));
// conta de desenvolvedor (permissão no servidor, ver supabase/cards.sql)
const isDev = () => typeof ONLINE !== 'undefined' && !!ONLINE.dev;
// a coleção pode ter códigos de cartas que saíram do jogo: não contam (se a carta voltar, volta a contar)
const uniqueCount = () => Object.entries(S.collection).filter(([k, n]) => n > 0 && CARD[k] && !(online() && localOnly(k))).length;
const totalCount = () => Object.entries(S.collection).reduce((a, [k, n]) => a + (CARD[k] ? n : 0), 0);
// progresso de uma missão: diárias/semanais/mensais contam só o período atual; conquistas, o total
function statOf(m) {
  if (m.stat === 'unique') return uniqueCount();
  const k = missionKey(m), per = MISSION_PERIOD[m.tab];
  if (!per) return S.stats[k] || 0;
  const cur = (S.pstats || {})[per];
  return cur && cur.k === periodKey(per) ? cur[k] || 0 : 0;
}
// "chegar ao top N da Ranqueada": completa com a melhor posição N ou melhor (0 = ainda sem posição)
const missionDone = m => { const v = statOf(m); return m.stat === 'rank_pos' ? v > 0 && v <= m.goal : v >= m.goal; };
// marca de missão resgatada: as que se renovam levam o período ("d_pack@2026-12-01")
const claimKey = m => (MISSION_PERIOD[m.tab] ? `${m.id}@${periodKey(MISSION_PERIOD[m.tab])}` : m.id);
// soma uma estatística (no total e no dia/semana/mês) — só sem a economia do servidor; com ela, quem soma é o servidor
function bumpStat(k, n = 1) {
  S.stats[k] = (S.stats[k] || 0) + n;
  S.pstats = S.pstats || {};
  ['day', 'week', 'month'].forEach(per => {
    const key = periodKey(per), cur = S.pstats[per] && S.pstats[per].k === key ? S.pstats[per] : { k: key };
    cur[k] = (cur[k] || 0) + n; S.pstats[per] = cur;
  });
}
// quanto falta para as missões de um período se renovarem
function renewIn(per) {
  const now = new Date(), y = now.getUTCFullYear(), mo = now.getUTCMonth(), d = now.getUTCDate(), dow = (now.getUTCDay() + 6) % 7;
  const next = per === 'week' ? Date.UTC(y, mo, d + 7 - dow) : per === 'month' ? Date.UTC(y, mo + 1, 1) : Date.UTC(y, mo, d + 1);
  const h = Math.ceil((next - now) / 3600e3);
  return h <= 24 ? `${h} h` : `${Math.ceil(h / 24)} dias`;
}
function gainExp(n) { S.exp += n; while (S.exp >= levelExp(S.level)) { S.exp -= levelExp(S.level); S.level++; toast(`Subiu para o Nv. ${S.level}!`); } }

// energia de pacote e Escolhas do dia: o máximo e as horas para recarregar 1 vêm da Economia (Área do desenvolvedor),
// com os mesmos limites do servidor (supabase/economia-taxas-energia-2026-12.sql)
const econNum = (k, d, lo, hi) => Math.min(hi, Math.max(lo, Math.round(+ECONOMY[k]) || d));
const staminaMax = () => econNum('packEnergy', 2, 1, 10), wonderMax = () => econNum('wonderMax', 5, 1, 20);
const packCd = () => econNum('energyHours', 12, 1, 168) * 3600e3;
// chances de raridade [Bronze, Prata, Ouro, Colorido]: cartas 1–3, carta 4 e carta 5 do pacote, e cada carta da Escolha do dia
const RATE_DEF = { rateLow: [100, 0, 0, 0], rate4: [70, 22, 8, 0], rate5: [0, 55, 31, 14], rateWonder: [45, 30, 17, 8] };
const rateOf = k => { const w = ECONOMY[k];
  return Array.isArray(w) && w.length === 4 && w.every(x => +x >= 0) && w.reduce((a, b) => a + +b, 0) > 0 ? w.map(x => Math.min(100, Math.round(+x))) : RATE_DEF[k]; };
const rollRar = k => { const w = rateOf(k); let r = Math.random() * w.reduce((a, b) => a + b, 0), last = 1;
  for (let i = 0; i < 4; i++) if (w[i] > 0) { if (r < w[i]) return i + 1; r -= w[i]; last = i + 1; }
  return last; };
// recarrega a energia de pacotes e a da Escolha do dia com o tempo. Só salva quando a energia muda de verdade
// (salvar a cada tela fazia um aparelho parado mandar progresso velho para a nuvem).
function tickStamina() {
  let changed = false;
  const cd = packCd();
  while (S.stamina < staminaMax() && Date.now() - S.staminaTs >= cd) { S.stamina++; S.staminaTs += cd; changed = true; }
  while (S.wonder < wonderMax() && Date.now() - S.wonderTs >= cd) { S.wonder++; S.wonderTs += cd; changed = true; }
  if (changed) save();
}
const cdLeft = ts => { const ms = Math.max(0, packCd() - (Date.now() - ts)); return `${Math.floor(ms / 3600e3)} h ${Math.floor(ms % 3600e3 / 60e3)} m`; };
const staminaLeft = () => (S.stamina >= staminaMax() ? 'Cheio' : cdLeft(S.staminaTs));
const wonderLeft = () => cdLeft(S.wonderTs);
// dá para entrar? (com energia, ou com uma escolha que ficou aberta)
const hasCards = () => CARDS.some(c => c.active !== false && !(online() && localOnly(c.id)));   // há cartas para sortear?
const wonderReady = () => { tickStamina(); return hasCards() && (S.wonder > 0 || !!S.wonderOpen); };

/* ---------------- ícones ---------------- */
const ICONS = {
  download:'<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  edit:'<path d="M4 20l1-5L16 4l4 4L9 19zM13.5 6.5l4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  cards:'<rect x="5" y="3" width="14" height="18" rx="2"/><rect x="8" y="6" width="8" height="7" rx="1"/>',
  social:'<circle cx="16" cy="8" r="3"/><path d="M13 14.6a5 5 0 0 1 8 4.4v1h-6"/><circle cx="8" cy="8" r="3"/><path d="M3 20v-1a5 5 0 0 1 10 0v1z"/>',
  battle:'<path d="M12 2l2 5 5-2-2 5 5 2-5 2 2 5-5-2-2 5-2-5-5 2 2-5-5-2 5-2-2-5 5 2z"/>',
  menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
  guild:'<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M12 8l1.5 3 3.2.4-2.3 2.2.6 3.2-3-1.6-3 1.6.6-3.2-2.3-2.2 3.2-.4z"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  gift:'<rect x="3" y="9" width="18" height="12" rx="1"/><path d="M3 13h18M12 9v12M12 9c-2-4-6-4-6-1s6 1 6 1zm0 0c2-4 6-4 6-1s-6 1-6 1z"/>',
  ticket:'<path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z"/><path d="M14 7v10" stroke-dasharray="2 2"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17.5v.01"/>',
  back:'<path d="M9 14l-5-5 5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  close:'<path d="M6 6l12 12M18 6L6 18"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  // essências, a moeda do jogo (S.gold no save e no servidor): cristal lilás com as próprias cores
  essencia:'<path d="M12 1.5 19 8 16.5 19 12 22.5 7.5 19 5 8Z" fill="#8f7be8" stroke="#fff" stroke-width="1.5"/><g stroke="none"><path d="M12 2.5 15 9 12 21.5 9 9Z" fill="#c9bdfa"/><path d="M12 2.5 9 9 6 8.5Z" fill="#ece7ff"/><path d="M15 9 18 8.5 16 18.5 12 21.5Z" fill="#6a55c9"/></g>',
  lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  chev:'<path d="M9 6l6 6-6 6"/>',
  ff:'<path d="M4 6l7 6-7 6zM13 6l7 6-7 6z"/>',
  bag:'<path d="M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2"/>',
  grid:'<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
  check:'<path d="M5 12l5 5 9-10"/>',
  list:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 9l2 2 4-4M8 15h8"/>',
  trade:'<path d="M4 7.5h15M15.5 3.5l4 4-4 4M20 16.5H5M8.5 12.5l-4 4 4 4"/>',
  box:'<path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/>',
  star:'<path d="M12 3l2.6 5.6 6 .6-4.5 4 1.3 6L12 16l-5.4 3.2 1.3-6-4.5-4 6-.6z"/>',
  binder:'<rect x="6" y="3" width="13" height="18" rx="2"/><path d="M3 6v13a2 2 0 0 0 2 2M9 8h7"/>',
  sword:'<path d="M14 4h6v6L9 21l-6-6zM5 13l6 6"/>',
  people:'<circle cx="16" cy="7" r="3"/><path d="M13.6 13.4A6 6 0 0 1 22 19v1h-5"/><circle cx="9" cy="8" r="3.6"/><path d="M2 20v-.5c0-3.6 3.1-6 7-6s7 2.4 7 6v.5z"/>',
  frame:'<rect x="3" y="4" width="18" height="16" rx="2"/><rect x="7" y="8" width="5" height="7" rx="1"/><rect x="13" y="8" width="5" height="7" rx="1"/>',
  vs:'<path d="M2.5 5.5 6.8 18.5 11 5.5"/><path d="M21 8.2C20.3 6.3 18.8 5.5 17.3 5.5c-2 0-3.5 1.2-3.5 3 0 4.2 7.5 2.6 7.5 6.7 0 2-1.7 3.3-3.9 3.3-1.9 0-3.400-.9-4-2.7"/>',   // adesivo do Desafiar
  mais:'<path d="M12 5v14M5 12h14"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7"/>',
  reset:'<path d="M4 4v6h6"/><path d="M5 15a8 8 0 1 0 2-8L4 10"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>',
  bolt:'<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  mountain:'<path d="M2 20l7-11 4 6 3-4 6 9z"/><path d="M9 9V3l4 1.5L9 6"/>',   // Progressão
  trophy:'<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8l-1-4H9z"/>',   // Ranking
  moon:'<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
  eye:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
};
// .ie = cópia de trás, grossa e arredondada: a borda recortada dos ícones estilo figurinha (só aparece onde o css liga)
// servidor sem o supabase/essencias-2026-12.sql ainda escreve "moedas" na mensagem dos pacotes
const essTxt = t => String(t || '').replace(/moedas(?: de ouro)?/g, 'essências');
const icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24"><g class="ie">${ICONS[n] || ''}</g>${ICONS[n] || ''}</svg>`;
/* foto de perfil: um dos desenhos prontos (S.avatar = número) ou uma imagem enviada (S.avatar = data URL) */
const AVATAR_LOOKS = [ // [fundo, roupa, pele, cabelo]
  ['#dfe8f5', '#3d4b63', '#f3c9a8', '#e8742a'], ['#fde2e4', '#b23a48', '#f1c27d', '#3b2a20'], ['#e3f6ec', '#2f8f5b', '#8d5524', '#1f1a17'],
  ['#fff1cc', '#c9821e', '#ffdbac', '#f4d03f'], ['#ece4ff', '#6b4fd6', '#e0ac69', '#8e44ad'], ['#dff4fb', '#1b76b5', '#c68642', '#2c3e50'],
  ['#ffe6d5', '#d9534f', '#f3c9a8', '#ecf0f1'], ['#e6e9ee', '#434d54', '#ffdbac', '#c0392b'],
];
const avatarSVG = ([bg, shirt, skin, hair]) => `<svg viewBox="0 0 64 64" width="100%" height="100%"><rect width="64" height="64" fill="${bg}"/><path d="M14 64c0-14 8-22 18-22s18 8 18 22z" fill="${shirt}"/><circle cx="32" cy="28" r="13" fill="${skin}"/><path d="M18 26c0-10 7-16 15-16 9 0 14 7 13 16-3-4-8-6-14-6-6 0-11 2-14 6z" fill="${hair}"/></svg>`;
const avatarHTML = (a = S.avatar) => typeof a === 'string' && a.startsWith('data:image/')
  ? `<img src="${esc(a)}" alt="Foto de perfil" draggable="false">` : avatarSVG(AVATAR_LOOKS[+a || 0] || AVATAR_LOOKS[0]);

/* ---------------- render de cartas ---------------- */
function typeIcon(t, cls = '') {
  const T = TYPES[t]; if (!T) return '';
  return `<i class="ti ${cls} ${t === 'neutro' ? 'tn' : ''}" style="--tc:${T.c}" title="${T.n}"><svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="${T.p}"/></svg></i>`;
}
// lvl = nível da habilidade (cor em LEVELS) = recarga em turnos; sem nível usa o dourado das cartas de teste
const recharge = l => (+l > 1 ? `recarrega a cada ${l} turnos` : 'pode ser usada todo turno');
const paHTML = (n, lvl) => LEVELS[lvl] ? `<span class="pa lv" style="--lc:${LEVELS[lvl].c}" title="Nível ${lvl} (${LEVELS[lvl].n}) · ${recharge(lvl)}">${lvl}</span>` : `<span class="pa" title="Nível ${n} · ${recharge(n)}">${n}</span>`;
// distância e área da habilidade, com os símbolos da carta. all = mostra também o que é o comum (corpo a corpo e alvo único), para o Editor
const areaHTML = (a, range, all = false) => { const k = AREA_TAG[a], n = RANGE_N[range] || 0;
  if (!AREAS[a] || a === 'none') return all ? '<span class="ar none" title="Sem alvo">✦</span>' : '';
  const h = scReach(k, n) || (all ? scAreaHTML('alvo') : '');
  return h ? `<span class="ar sym">${h}</span>` : ''; };
const raceName = c => RACES[c.race] || '', clsName = c => CLASSES[c.cls] || '';
const lineage = c => [raceName(c), clsName(c)].filter(Boolean)   // o Elemento saiu da carta (é só tipo de dano)
  .map(esc).join(' • ');
const artHTML = c => c.art ? `<div class="cart" style="background-image:url('${artURL(c.art)}');background-position:50% ${c.artY == null ? 50 : c.artY}%"></div>` : '<div class="cart"></div>';
function cardHTML(c, extra = '') {
  if (!c) return '';
  const cls = `card ${extra}`;
  const style = `--tc:${c.type ? TYPES[c.type].c : '#c8ccd3'}`;
  if (c.img) return `<div class="${cls}" style="${style}"><img class="cimg" src="${c.img}" alt="${esc(c.name)}" draggable="false"></div>`;
  if (c.studio) return `<div class="${cls} sc">${cardStudioHTML(c)}</div>`; // layout do CardStudio
  let body;
  if (c.kind === 'criatura') {
    body = `<div class="ch"><span class="cst">PERSONAGEM</span><b class="cn">${esc(c.name)}</b><span class="chp"><small>PV</small>${c.hp}</span></div>
      <div class="cev">${lineage(c) || '&nbsp;'}</div>
      ${artHTML(c)}
      <div class="catks">${c.attacks.map(a => `<div class="ca">${paHTML(a.pa, a.lvl)}<b>${esc(a.name)}</b>${areaHTML(a.area, a.range)}<span class="cd">${a.dmg || ''}</span></div>${a.text ? `<div class="ct">${esc(a.text)}</div>` : ''}`).join('')}</div>
`;
  } else {
    body = c.kind === 'terreno' ? `<div class="ch"><span class="cst">TERRENO</span><b class="cn">${esc(c.name)}</b><span class="chp"><small>PV</small>${c.hp}</span></div>` : `<div class="ch"><span class="cst">${c.kind === 'historia' ? 'HISTÓRIA' : 'ITEM'}</span><b class="cn">${esc(c.name)}</b><span class="ctr">${c.kind === 'historia' ? (c.sub === 'conto' ? 'CONTO' : 'MISSÃO') : 'UTILIZÁVEL'}</span></div>
      ${artHTML(c)}<div class="ctext">${esc(c.text)}</div>
`;
  }
  return `<div class="${cls}" style="${style}"><div class="cface">${body}<div class="crar">${rarityHTML(c)}</div></div></div>`;
}
/* contorno do pacote: lacres serrilhados em cima/embaixo e corpo "estufado" nas laterais */
const PACK_CLIP = (() => {
  const T = 24, SEAL = 7, pts = [];
  for (let k = 0; k <= T; k++) pts.push([1.5 + k * 97 / T, k % 2 ? 1.4 : 0]);
  for (let y = SEAL; y <= 100 - SEAL; y += 4.3) pts.push([98.5 + 1.5 * Math.sin(Math.PI * (y - SEAL) / (100 - 2 * SEAL)), y]);
  for (let k = T; k >= 0; k--) pts.push([1.5 + k * 97 / T, k % 2 ? 98.6 : 100]);
  for (let y = 100 - SEAL; y >= SEAL; y -= 4.3) pts.push([1.5 - 1.5 * Math.sin(Math.PI * (y - SEAL) / (100 - 2 * SEAL)), y]);
  return `polygon(${pts.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(',')})`;
})();
function packHTML(p, cls = '') {
  const art = packArt(p);   // a última é desenhada primeiro: a 1ª escolhida fica na frente
  const stamp = art.length ? art.map((c, i) => `<div class="pk-card on n${art.length} k${i}">${cardHTML(c)}</div>`).reverse().join('')
    : `<div class="pk-card c2"></div><div class="pk-card">${typeIcon(p.type)}</div>`;
  return `<div class="pack ${cls}" style="--c1:${p.c1};--c2:${p.c2};--c3:${p.c3}"><div class="pk" style="clip-path:${PACK_CLIP}">
    <div class="pk-art"><div class="pk-swirl"></div><div class="pk-emblem">${typeIcon(p.type)}</div>
      ${stamp}<div class="pk-sparks"></div></div>
    <div class="pk-brand"><span class="pk-logo">OPEN TCG</span><span class="pk-rib">TRADING CARD GAME</span></div>
    <div class="pk-set"><span class="pk-code">${p.code}</span><b>${p.lines.join('<br>')}</b></div>
    <div class="pk-count">5 CARTAS DE JOGO</div>
    <div class="pk-seal top"></div><div class="pk-seal bot"></div>
    <div class="pk-gloss"></div><div class="pk-shine"></div>
  </div></div>`;
}
/* ID de Suporte (para o jogador informar ao pedir ajuda): com conta vem do id da conta (igual em qualquer aparelho);
   sem conta, é um número sorteado uma vez e guardado no save. Formato 123-456-789. */
function supportId() {
  const u = typeof ONLINE !== 'undefined' && ONLINE.user;
  let n = u ? parseInt(String(u.id).replace(/-/g, '').slice(0, 12), 16) % 1e9 : S.supportId;
  if (!u && !n) { n = S.supportId = 100000000 + Math.floor(Math.random() * 9e8); save(); }
  return String(n).padStart(9, '0').replace(/(\d{3})(\d{3})(\d{3})/, '$1-$2-$3');
}
// logo: a faixa vermelha com o nome do jogo
const logoHTML = () => `<div class="logo"><div class="logo-ribbon">OPEN TCG</div></div>`;

/* ---------------- infraestrutura de UI ---------------- */
let current = null, currentParams = {};
const NAV = [['home','home'],['collection','cards'],['social','social'],['battle','battle'],['menu','menu']];
function renderNav(tab) {
  $('#nav').innerHTML = NAV.map(([s, ic]) => `<button class="nav-btn ${tab === s ? 'on' : ''}" data-act="go" data-to="${s}">${icon(ic)}${s === 'battle' && !S.stats.battles ? '<span class="dot"></span>' : ''}</button>`).join('');
}
// Área do desenvolvedor (telas forge… e dev…) num computador: o jogo sai da moldura de celular e ocupa a janela inteira
// (css: body.wide). No celular e nas outras telas nada muda; trocar o tamanho da janela liga e desliga na hora.
const WIDE_MQ = matchMedia('(min-width:900px) and (pointer:fine)');
const wideDev = () => document.body.classList.toggle('wide', WIDE_MQ.matches && /^(forge|dev)/.test(current || ''));
WIDE_MQ.addEventListener('change', wideDev); addEventListener('resize', wideDev);
function go(name, params = {}) {
  if (name === 'decks') { name = 'collection'; params = { view: 'deck' }; }
  const scr = SCREENS[name]; if (!scr) return;
  closeModal();
  current = name; currentParams = params;
  appEl.classList.toggle('nonav', !!scr.nonav);
  wideDev();
  // cada tela ganha um #screen novo: os ouvintes que o bind() da tela anterior pôs nele vão embora junto
  // (sem isso eles se acumulavam a cada visita e um campo chegava a disparar dezenas de vezes)
  const old = $('#screen'), el = old.cloneNode(false); old.replaceWith(el); el.scrollTop = 0;
  el.innerHTML = scr.render(params);
  if (!scr.nonav) renderNav(scr.tab || name);
  // faixa de abas que rola de lado: a aba escolhida aparece no meio (senão "Bots" ou "Missões" ficavam escondidas)
  el.querySelectorAll('.dev-tabs > .on, .chips > .on').forEach(b => { const s = b.parentElement, r = b.getBoundingClientRect(), q = s.getBoundingClientRect();
    if (s.scrollWidth > s.clientWidth) s.scrollLeft += r.left - q.left - (q.width - r.width) / 2; });
  fitTitle(el);
  scr.bind && scr.bind(el, params);
}
const rerender = () => { const y = $('#screen').scrollTop; go(current, currentParams); $('#screen').scrollTop = y; };

// topo padrão das telas: título no meio, faixa colorida e (se houver) o botão de ajuda à direita
// cabeçalho padrão de todas as telas (menos a Home): uma linha com o botão de voltar à esquerda (back = os atributos do botão,
// por exemplo 'data-act="go" data-to="shop"'), o título no meio e a ajuda à direita (help = a ação), e a faixa colorida embaixo
const pageHead = (title, help = '', back = '') => `<div class="pg-head">${back ? `<button class="round" ${back} aria-label="Voltar">${icon('back')}</button>` : '<span></span>'}<h1 class="sec-title">${title}</h1>${help ? `<button class="help" data-act="${help}" aria-label="Ajuda">${icon('help')}</button>` : '<span></span>'}</div><div class="rainbow"></div>`;
// título longo diminui até caber numa linha (de 28 px até 16 px), como "Área do desenvolvedor" num celular estreito
function fitTitle(root) {
  root.querySelectorAll('.pg-head .sec-title').forEach(t => { t.style.fontSize = '';
    for (let f = 28; f > 16 && t.scrollWidth > t.clientWidth; f -= 1) t.style.fontSize = f - 1 + 'px'; });
}
// cartas de vitrine (tela de título, Batalha): as mais raras que existem no jogo (nenhuma = sem decoração)
const showcase = n => CARDS.filter(c => c.active !== false).sort((a, b) => (b.rarity || 0) - (a.rarity || 0)).slice(0, n);
function modal(html, cls = '') {
  const o = $('#overlay');
  o.innerHTML = `<div class="ov-bg" data-act="closeModal"></div><div class="ov-box ${cls}">${html}</div>`;
  o.classList.add('show');
}
function closeModal() { const o = $('#overlay'); o.classList.remove('show'); o.innerHTML = ''; }
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200); }

// a legenda dos estados que a carta cita
const termsHTML = c => { const l = cardTerms(c); return l.length ? `<ul class="terms">${l.map(t => `<li><b>${stIcon(t.k)} ${esc(t.n)}</b> ${esc(t.d)}</li>`).join('')}</ul>` : ''; };
function zoomCard(id) {
  const c = CARD[id];
  const star = owned(id) ? `<button class="zfav solo ${isFav(id) ? 'on' : ''}" data-act="fav" data-id="${id}" title="Favorita" aria-label="Favorita">${icon('star')}</button>` : '';
  const edit = isDev() && current === 'collection' ? `<button class="zfav" data-act="cardEdit" data-id="${id}">${icon('edit')}<span>Editar carta</span></button>` : '';
  modal(`<div class="zoom" data-act="closeModal">${cardHTML(c, 'foil')}${star}${edit}</div>`, 'clear');
}

/* ---------------- pacotes ---------------- */
// as mesmas chances do servidor (open_pack): cartas 1–3, carta 4 e carta 5, editáveis na Economia
const rollRarity = slot => rollRar(slot < 3 ? 'rateLow' : slot === 3 ? 'rate4' : 'rate5');
function rollPack(packId) {
  const res = [];
  for (let i = 0; i < 5; i++) {
    const r = rollRarity(i);
    const all = packPool(PACKS.find(p => p.id === packId));
    let pool = all.filter(c => c.rarity === r);
    if (!pool.length) pool = all.length ? all : CARDS.filter(c => c.rarity === r);
    if (!pool.length) pool = CARDS;
    if (pool.length) res.push(rnd(pool).id);
  }
  return res;
}
function consumePack(pk) {
  tickStamina();
  const price = packPrice(pk);
  if (S.stamina > 0) { if (S.stamina >= staminaMax()) S.staminaTs = Date.now(); S.stamina--; return 'Energia de pacote usada'; }
  S.gold -= price; return `${price} essências usadas`;   // quem chama já conferiu com packMax
}

/* ---------------- missões ---------------- */
const missionReady = m => !S.claimed[claimKey(m)] && missionDone(m);
const anyMissionReady = () => MISSIONS.some(missionReady);
function claimMission(m) {
  if (!missionReady(m)) return '';
  S.claimed[claimKey(m)] = true;
  if (m.reward.gold) S.gold += m.reward.gold;
  if (m.reward.exp) gainExp(m.reward.exp);
  return m.reward.gold ? `+${m.reward.gold} essências` : `+${m.reward.exp} EXP`;
}

/* ---------------- abrir vários pacotes ----------------
   Quantos dá para abrir agora: energia primeiro, depois essências (até 10 de uma vez). */
let PACK_N = 1;
const expPct = () => Math.min(100, Math.round(S.exp / levelExp() * 100));   // anel de EXP em volta da foto
const packMax = pk => { tickStamina(); return Math.min(10, S.stamina + Math.floor(S.gold / packPrice(pk))); };   // 0 = não dá para abrir
const packLack = pk => `Sem energia (próxima em ${staminaLeft()}) e sem ${packPrice(pk)} essências`;
function packCost(pk, n) {
  const e = Math.min(S.stamina, n), g = (n - e) * packPrice(pk);
  return [e ? `${e} energia${e > 1 ? 's' : ''}` : '', g ? `${g} essências` : ''].filter(Boolean).join(' + ');
}
// tela de pacotes: fundo na cor do pacote, fileira de destaques e o carrossel (PSEL_GO troca de pacote sem recarregar a tela)
const pselBg = pk => `background:linear-gradient(162deg,${pk.c3} 0%,${pk.c1} 38%,#f2f5f9 38.3%,#e9eef5)`;
const pselFeat = pk => packFeat(pk).map(c => `<div class="fs-card" data-act="zoom" data-id="${c.id}">${cardHTML(c)}</div>`).join('');
let PSEL_GO = () => false;
function packQtyHTML(pk, i) {
  const max = packMax(pk); PACK_N = Math.max(1, Math.min(PACK_N, max));
  return `<div class="psel-info">${esc(pk.name)} · ${max ? `usa ${packCost(pk, PACK_N)}` : packLack(pk)}</div>
    <div class="pk-qty"><button class="round sm" data-act="packN" data-d="-1" data-i="${i}" ${PACK_N > 1 ? '' : 'disabled'}>−</button>
      <button class="btn-main" data-act="openPack" data-i="${i}" ${max ? '' : 'disabled'}>Abrir${PACK_N > 1 ? ` ${PACK_N} pacotes` : ''}</button>
      <button class="round sm" data-act="packN" data-d="1" data-i="${i}" ${PACK_N < max ? '' : 'disabled'}>＋</button></div>`;
}

/* ---------------- ícones da tela inicial ----------------
   Só aparecem quando há algo: passe (quando existir), mensagens não lidas e o presente do dia.
   Ficam da direita para a esquerda na ordem em que apareceram (o primeiro fica mais à direita). */
const NEWS_ID = '2026-12-a';   // mude quando as Novidades mudarem: o ícone de mensagens volta a aparecer
const HOME_ICONS = {
  pass: { on: () => false, html: () => `<button class="ic" data-act="soon">${icon('ticket')}</button>` },
  mail: { on: () => S.newsRead !== NEWS_ID, html: () => `<button class="ic" data-act="news">${icon('mail')}<span class="red-dot"></span></button>` },
  gift: { on: () => S.giftDay !== today(), html: () => `<button class="ic" data-act="gift">${icon('gift')}<span class="red-dot"></span></button>` },
};
function homeIcons() {
  const on = Object.keys(HOME_ICONS).filter(k => HOME_ICONS[k].on());
  const prev = Array.isArray(S.homeIcons) ? S.homeIcons : [];
  const order = [...prev.filter(k => on.includes(k)), ...on.filter(k => !prev.includes(k))];
  if (order.join() !== prev.join()) { S.homeIcons = order; save(); }
  return order;
}

/* ---------------- banners da tela inicial ----------------
   Passam de lado e o jogo preenche sozinho: até 3, nesta ordem de prioridade, só os que têm algo a mostrar.
   evento (publicado em Área do desenvolvedor → Economia) · carta recém-publicada · pacote do dia · Progressão · Ranking */
const BANNER_MAX = 3, CARD_NEWS_DAYS = 14;
const EVENT_TO = { shop: 'Loja', prog: 'Progressão', fila: 'Fila', ranking: 'Ranking', missions: 'Missões', social: 'Social', collection: 'Coleção' };
let BN_I = 0, BN_T = 0, RANK_ME = null, RANK_AT = 0;
// evento publicado e dentro das datas (dia em UTC, como as missões)
function liveEvent() {
  const e = ECONOMY.event, d = today();
  return e && e.on && e.title && (!e.from || e.from <= d) && (!e.until || e.until >= d) ? e : null;
}
const dayBR = d => d.split('-').reverse().slice(0, 2).join('/');
// carta publicada (ou editada) pelo Editor nos últimos dias
function newestCard() {
  if (typeof OFFICIAL === 'undefined') return null;
  const min = Date.now() - CARD_NEWS_DAYS * 864e5;
  const o = [...OFFICIAL.values()].filter(x => x.active && CARD[x.id] && new Date(x.updated_at).getTime() >= min)
    .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))[0];
  return o ? CARD[o.id] : null;
}
/* mapa da campanha: fundo, caminhos (SVG) e um ponto por oponente (posições em mapNodes, js/data.js).
   opt.beaten/level = progresso do jogador · opt.edit = no editor (sem cadeados, com o ponto escolhido em opt.sel) */
function mapHTML(list, cfg, opt = {}) {
  const nodes = mapNodes(list), at = Object.fromEntries(nodes.map(nd => [nd.o.id, nd])), beaten = opt.beaten || {};
  const img = /^https:\/\//.test((cfg && cfg.img) || '') ? `url("${String(cfg.img).replace(/["\\\s()]/g, encodeURIComponent)}")` : 'none';
  const color = /^#[0-9a-f]{6}$/i.test((cfg && cfg.color) || '') ? cfg.color : '#4f8a4c';
  const paths = nodes.flatMap(nd => nd.next.map(id => {
    const b = at[id]; if (!b) return '';
    const done = !opt.edit && beaten[nd.o.id], mx = (nd.x + b.x) / 2 + (b.y - nd.y) * .18, my = (nd.y + b.y) / 2 - (b.x - nd.x) * .18;
    return `<path class="${done ? 'done' : ''}" d="M${nd.x} ${nd.y * 1.5} Q${mx} ${my * 1.5} ${b.x} ${b.y * 1.5}"/>`;
  })).join('');
  const dots = nodes.map(nd => {
    const o = nd.o, T = TYPES[o.type] || TYPES.fogo, won = !opt.edit && beaten[o.id], open = opt.edit || oppOpen(o, beaten, opt.level || 1, list);
    const cls = [won ? 'won' : '', open ? '' : 'locked', open && !won && !opt.edit ? 'next' : '', opt.sel === o.id ? 'sel' : ''].join(' ');
    return `<div class="cm-node ${cls}" style="left:${nd.x}%;top:${nd.y}%;--tc:${T.c}" data-mi="${nd.i}" ${opt.edit ? '' : `data-act="mapOpp" data-i="${nd.i}"`}>
      <div class="cm-dot">${typeIcon(o.type)}${won ? '<span class="cm-ok">✓</span>' : open ? '' : `<span class="cm-lock">${icon('lock')}</span>`}<i>${nd.i + 1}</i></div>
      <span class="cm-name">${esc(o.name || 'Sem nome')}</span></div>`;
  }).join('');
  return `<div class="cmap ${opt.edit ? 'edit' : ''}" id="${opt.edit ? 'devmap' : 'cmap'}" style="--mapc:${color};--mapimg:${img}">
    <svg class="cm-paths" viewBox="0 0 100 150" preserveAspectRatio="none">${paths}</svg>${dots}</div>`;
}
const bossOf = o => CARD[o.boss] || CARD[oppDeck(o).find(id => CARD[id] && CARD[id].kind === 'criatura')] || CARDS[0] || null;
const rankTxt = () => (RANK_ME ? `${tierOf(RANK_ME.gpos, RANK_ME.total)[0]} · ${RANK_ME.rating} pontos${RANK_ME.pos ? ` · ${RANK_ME.pos}º lugar` : ''}` : 'Jogue na Fila e suba de faixa');
const BANNERS = [
  () => { const e = liveEvent(); if (!e) return null; const T = TYPES[e.type] || TYPES.fogo;
    return { c: T.c, tag: e.until ? `Evento · até ${dayBR(e.until)}` : 'Evento', title: e.title, text: e.text || '', btn: 'Ver', act: `data-act="go" data-to="${EVENT_TO[e.to] ? e.to : 'shop'}"`,
      art: CARD[e.card] ? cardHTML(CARD[e.card]) : `<div class="bn-ic">${typeIcon(TYPES[e.type] ? e.type : 'fogo')}</div>` }; },
  () => { const c = newestCard(); if (!c) return null;
    return { c: c.kind === 'criatura' ? (TYPES[c.type] || TYPES.neutro).c : '#7d8fb3', tag: BASE_CARDS[c.id] ? 'Carta atualizada' : 'Carta nova', title: c.name,
      text: owned(c.id) ? 'Você já tem esta carta' : 'Já pode sair nos pacotes', btn: 'Ver carta', act: `data-act="zoom" data-id="${c.id}"`, art: cardHTML(c) }; },
  () => { const L = shopPacks(); if (!L.length) return null; const i = Math.floor(Date.now() / 864e5) % L.length, p = L[i];   // um pacote por dia
    return { c: p.c1, c2: p.c2, tag: 'Pacote em destaque', title: p.name, text: S.stamina ? (S.stamina > 1 ? `${S.stamina} pacotes prontos para abrir` : '1 pacote pronto para abrir') : `Próximo em ${staminaLeft()} ou ${packPrice(p)} essências`,
      btn: 'Abrir', act: `data-act="go" data-to="packs" data-i="${i}"`, art: packHTML(p), cls: 'bn-pk' }; },
  () => { const o = OPPONENTS.find(x => !S.progress[x.id] && oppOpen(x, S.progress, 999)); if (!o) return null;
    return { c: (TYPES[o.type] || TYPES.fogo).c, tag: 'Progressão', title: o.name, text: S.level < (o.level || 1) ? `Libera no Nv. ${o.level}` : 'Seu próximo oponente', btn: 'Enfrentar', act: 'data-act="go" data-to="prog"', art: cardHTML(bossOf(o)) }; },
  () => (typeof tierOf !== 'function' ? null : { c: '#e9a91f', c2: '#8a4a12', tag: 'Ranking', title: 'Suba no ranking', text: rankTxt(), id: 'bnrank', btn: 'Ver', act: 'data-act="go" data-to="ranking"', art: `<div class="bn-ic">${icon('trophy')}</div>` }),
];
function bannersHTML() {
  const L = []; for (const f of BANNERS) { const b = L.length < BANNER_MAX && f(); if (b) L.push(b); }
  if (!L.length) return '';
  BN_I = Math.min(BN_I, L.length - 1);
  return `<div class="bn"><div class="bn-track">${L.map(b => `<div class="bn-s ${b.cls || ''}" style="--bc:${esc(b.c)};--bd:${esc(b.c2 || '#27324a')}" ${b.act}>
      <div class="bn-t"><span class="bn-tag">${esc(b.tag)}</span><b>${esc(b.title)}</b><small ${b.id ? `id="${b.id}"` : ''}>${esc(b.text)}</small><button class="bn-btn">${esc(b.btn)}</button></div>
      <div class="bn-art">${b.art}</div></div>`).join('')}</div>
    ${L.length > 1 ? `<div class="bn-dots">${L.map((_, i) => `<button class="${i === BN_I ? 'on' : ''}" data-act="bnGo" data-i="${i}" aria-label="Destaque ${i + 1}"></button>`).join('')}</div>` : ''}</div>`;
}
function bnGo(i) { const t = $('.bn-track'); if (t) t.scrollTo({ left: i * t.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
function bindBanners(el) {
  clearInterval(BN_T);
  const t = $('.bn-track', el); if (!t) return;
  const n = t.children.length;
  t.scrollLeft = BN_I * t.clientWidth;   // volta ao destaque em que estava
  t.addEventListener('scroll', () => {
    BN_I = Math.max(0, Math.min(n - 1, Math.round(t.scrollLeft / (t.clientWidth || 1))));
    $$('.bn-dots button', el).forEach((b, i) => b.classList.toggle('on', i === BN_I));
  }, { passive: true });
  // passa sozinho até o jogador mexer
  if (n > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    BN_T = setInterval(() => { if (!t.isConnected) clearInterval(BN_T); else if (!document.hidden && !$('#overlay').classList.contains('show')) bnGo((BN_I + 1) % n); }, 6000);
    ['pointerdown', 'wheel'].forEach(ev => $('.bn', el).addEventListener(ev, () => clearInterval(BN_T), { passive: true }));
  }
  // pontos do ranking: busca de tempos em tempos, só se o banner estiver na tela
  if ($('#bnrank', el) && typeof rankLoad === 'function' && typeof ONLINE !== 'undefined' && ONLINE.user && Date.now() - RANK_AT > 300e3) {
    RANK_AT = Date.now();
    rankLoad().then(r => { if (r && r.me) { RANK_ME = r.me; const b = $('#bnrank'); if (b) b.textContent = rankTxt(); } });
  }
}
const stamHTML = () => `<div class="stam-bar"><div class="bars">${Array.from({ length: staminaMax() }, (_, i) => `<i class="${S.stamina > i ? 'on' : ''}"></i>`).join('')}</div>${S.stamina >= staminaMax() ? 'Pacotes prontos' : '⏱ ' + staminaLeft()}</div>`;
const pipsHTML = () => `<div class="pips">${[0,1,2,3,4].map(i => `<i class="${i < S.wonder ? 'on' : ''}"></i>`).join('')}</div>`;
const wonderTxt = () => (!hasCards() ? 'Sem cartas ainda' : S.wonderOpen ? 'Escolha aberta' : S.wonder < wonderMax() ? '⏱ ' + wonderLeft() : 'Escolhas prontas');

/* ---------------- revelação de cartas ---------------- */
let REV = null;
// a pilha desenha só as próximas 4 cartas (com 10 pacotes são 50 cartas: tudo de uma vez pesa no celular)
const REV_AHEAD = 4;
function revCardHTML(j) {
  const id = REV.ids[j], c = CARD[id];
  return `<div class="rv-card ${c.rarity >= 3 ? 'shiny' : ''}" data-j="${j}">
      ${REV.news[j] ? '<span class="nova">NOVA</span>' : ''}${cardHTML(c, c.rarity >= 3 ? 'foil' : '')}</div>`;
}
function revLayout() {
  const live = $$('.rv-card:not(.gone)', REV.el);
  live.forEach((c, o) => { c.classList.toggle('top', o === 0); c.style.setProperty('--o', o); c.style.zIndex = 10 - o; });
}
function startReveal(el, packIdx, ids, news) {
  REV = { el, packIdx, ids, news, k: 0 };
  const pk = shopPacks()[packIdx] || PACKS[0];
  el.innerHTML = `<div class="rv-scr" style="--c3:${pk.c3}"><div class="rv-rays"></div><div class="rv-flash"></div><div class="rv-stack">${ids.slice(0, REV_AHEAD).map((_, j) => revCardHTML(j)).join('')}</div>
    <div class="rv-count">Toque ou arraste para ver a próxima${ids.length > 5 ? ` · <span id="rvn">1</span>/${ids.length}` : ''}</div>
    <button class="ff" data-act="rvSkip">${icon('ff')}<span>Pular</span></button></div>`;
  revLayout();
  revDrag($('.rv-stack', el));
}
// arrastar a carta de cima: ela acompanha o dedo e sai para o lado em que foi jogada; um toque joga para cima
function revDrag(stack) {
  let d = null;
  stack.addEventListener('pointerdown', e => {
    const top = $('.rv-card.top', stack); if (!top || !REV) return;
    d = { x: e.clientX, y: e.clientY, top, dx: 0, dy: 0, id: e.pointerId };
    stack.setPointerCapture(e.pointerId); top.style.transition = 'none';
  });
  stack.addEventListener('pointermove', e => {
    if (!d || e.pointerId !== d.id) return;
    d.dx = e.clientX - d.x; d.dy = e.clientY - d.y;
    d.top.style.transform = `translate(${d.dx}px, ${d.dy}px) rotate(${d.dx / 18}deg)`;
  });
  const end = e => {
    if (!d || e.pointerId !== d.id) return;
    const { top, dx, dy } = d; d = null;
    top.style.transition = '';
    const dist = Math.hypot(dx, dy);
    if (dist < 12) { top.style.transform = ''; revealNext(0, -1); return; }          // toque: sai para cima
    if (dist < 70) { top.style.transform = ''; return; }                            // arrasto curto: volta
    revealNext(dx / dist, dy / dist);
  };
  stack.addEventListener('pointerup', end); stack.addEventListener('pointercancel', end);
}
function revealNext(nx = 0, ny = -1) {
  if (!REV) return;
  const top = $('.rv-card.top', REV.el); if (!top) return;
  const far = Math.max(window.innerWidth, window.innerHeight) * 1.3;
  top.style.transform = `translate(${nx * far}px, ${ny * far}px) rotate(${nx * 30}deg)`;
  top.classList.add('gone'); top.classList.remove('top');
  setTimeout(() => top.remove(), 500);
  REV.k++;
  if (REV.k >= REV.ids.length) { setTimeout(revealDone, 220); return; }
  const next = REV.k + REV_AHEAD - 1;
  if (next < REV.ids.length) $('.rv-stack', REV.el).insertAdjacentHTML('beforeend', revCardHTML(next));
  const rn = $('#rvn', REV.el); if (rn) rn.textContent = REV.k + 1;
  revLayout();
}
// fim da revelação: volta para os pacotes com um aviso (sem a tela "Olha o que saiu!")
function revealDone() {
  if (!REV || REV.ending) return;
  REV.ending = true;
  const { ids, news, packIdx, el } = REV;
  const nNew = news.filter(Boolean).length;
  // a tela da revelação some devagar e a dos pacotes aparece por cima (sem corte seco)
  const scr = $('.rv-scr', el); if (scr) scr.classList.add('leaving');
  setTimeout(() => {
    REV = null;
    go('packs', { i: packIdx });
    const ps = $('.psel'); if (ps) ps.classList.add('enter');
    toast(`${ids.length} cartas · ${nNew ? `${nNew} ${nNew === 1 ? 'nova' : 'novas'} na coleção` : 'nenhuma nova'}`);
    if (anyMissionReady()) setTimeout(() => toast('Há missões para completar!'), 2400);
  }, 420);
}

/* ---------------- Escolha do dia ---------------- */
async function wonderStart(el) {
  let ids = [];
  if (online()) { // com conta, o servidor sorteia as 5 cartas
    try { const r = await econ('wonder_start'); if ((r.ids || []).some(id => !CARD[id])) await loadOfficial(); ids = (r.ids || []).map(id => CARD[id] ? id : rnd(CARDS).id); if (r.resumed) toast('Continuando a escolha que ficou aberta'); }
    catch (e) { toast(econErr(e)); go('shop'); return; }
  } else {
    if (!wonderReady()) { toast(`Sem Escolhas do dia: a próxima chega em ${wonderLeft()}`); go('shop'); return; }
    if (S.wonderOpen && Array.isArray(S.wonderIds)) ids = knownIds(S.wonderIds);
    if (ids.length < 5) {
      ids = [];
      if (S.wonder <= 0) { S.wonderOpen = false; save(); toast(`Sem Escolhas do dia: a próxima chega em ${wonderLeft()}`); go('shop'); return; }
      if (S.wonder >= wonderMax()) S.wonderTs = Date.now();
      S.wonder--;
      for (let i = 0; i < 5; i++) { const rar = rollRar('rateWonder'); const pool = CARDS.filter(c => c.rarity === rar); const c = rnd(pool.length ? pool : CARDS); if (c) ids.push(c.id); }
      S.wonderIds = ids; S.wonderOpen = true; save();
    }
  }
  const SLOTS = [[20, 26], [50, 26], [80, 26], [35, 72], [65, 72]];
  const board = $('#wpb', el), sub = $('#wps', el);
  board.innerHTML = ids.map((id, i) => `<div class="wpc" data-k="${i}" style="left:${SLOTS[i][0]}%;top:${SLOTS[i][1]}%"><div class="in"><div class="fr">${cardHTML(CARD[id])}</div><div class="bk"><div class="cback"></div></div></div></div>`).join('');
  const els = $$('.wpc', board);
  await sleep(2200);
  if (current !== 'wonder') return;
  sub.textContent = 'Embaralhando…';
  els.forEach(e => e.classList.add('flip'));
  await sleep(650);
  els.forEach(e => { e.style.left = '50%'; e.style.top = '49%'; });
  await sleep(600);
  const perm = shuffle([0, 1, 2, 3, 4]);
  els.forEach((e, i) => { e.style.left = SLOTS[perm[i]][0] + '%'; e.style.top = SLOTS[perm[i]][1] + '%'; });
  await sleep(600);
  if (current !== 'wonder') return;
  sub.textContent = 'Escolha uma carta!';
  els.forEach(e => e.classList.add('pickable'));
  board.onclick = ev => {
    const e = ev.target.closest('.wpc.pickable'); if (!e) return;
    board.onclick = null;
    const id = ids[+e.dataset.k], isNew = !owned(id);
    els.forEach(x => { x.classList.remove('pickable'); if (x !== e) x.classList.add('fadeout'); });
    e.classList.add('chosen'); e.style.left = '50%'; e.style.top = '48%'; e.style.width = '46%';
    setTimeout(() => e.classList.remove('flip'), 450);
    if (online()) econ('wonder_pick', { p_index: +e.dataset.k }).catch(err => toast(econErr(err)));
    else { addCard(id); bumpStat('wonder'); delete S.wonderIds; S.wonderOpen = false; save(); }
    sub.textContent = isNew ? `NOVA carta: ${CARD[id].name}!` : `Você obteve: ${CARD[id].name}`;
    setTimeout(() => {
      els.forEach(x => { if (x !== e) x.classList.remove('flip'); });
      if (!$('#wpf', el)) return;   // já saiu da tela
      $('#wpf', el).innerHTML = `<button class="btn-next" data-act="go" data-to="shop">Próximo</button>`;
    }, 1100);
  };
}

/* ---------------- coleção, favoritas e baralho ---------------- */
// limites do baralho (ECONOMY em js/data.js, editáveis na Área do desenvolvedor → Economia)
const deckMin = () => Math.max(1, +ECONOMY.deckMin || 20);
const deckMax = () => Math.max(deckMin(), +ECONOMY.deckMax || 20);
const copiesMax = () => Math.max(1, +ECONOMY.copiesMax || 3);
// o que impede o baralho de ir para a batalha ('' = pode)
function deckProblem(ids) {
  ids = knownIds(ids);
  if (!ids.some(id => CARD[id].kind === 'criatura')) return 'Seu baralho precisa de pelo menos 1 personagem';
  if (ids.length < deckMin()) return `Seu baralho precisa de pelo menos ${deckMin()} cartas (tem ${ids.length})`;
  if (ids.length > deckMax()) return `Seu baralho pode ter no máximo ${deckMax()} cartas (tem ${ids.length})`;
  const n = {}; ids.forEach(id => { n[id] = (n[id] || 0) + 1; });
  const over = Object.keys(n).find(id => n[id] > copiesMax());
  return over ? `No máximo ${copiesMax()} cópias de cada carta (${CARD[over].name} tem ${n[over]})` : '';
}
const favIds = () => Object.keys(S.favs || {}).filter(id => S.favs[id] && CARD[id]);
const isFav = id => !!(S.favs && S.favs[id]);
const DECKS_MAX = 10;
const curDeck = () => S.decks.find(d => d.id === S.deckSel) || S.decks[0];   // o baralho aberto e usado na batalha
const deckIds = () => curDeck().ids;
const deckPersonagens = d => d.ids.filter(id => CARD[id] && CARD[id].kind === 'criatura').length;
const knownIds = ids => ids.filter(id => CARD[id]);   // ignora cartas que este aparelho ainda não conhece
const inDeck = id => deckIds().filter(x => x === id).length;
const deckBasics = () => deckIds().filter(id => CARD[id] && CARD[id].kind === 'criatura').length; // personagens no baralho
const norm = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// a busca acha por nome, elemento, raça, classe, habilidade ou texto
function matchCard(c, q) {
  if (!q.trim()) return true;
  const hay = norm([c.name, c.type ? TYPES[c.type].n : c.kind === 'terreno' ? 'terreno' : c.kind === 'historia' ? (c.sub === 'conto' ? 'historia conto' : 'historia missao personagem') : (c.equip ? 'item runa ' + runeName(c.equip.pass) : 'item consumivel'), raceName(c), clsName(c), c.kind, ...(c.attacks || []).map(a => a.name), c.text || ''].join(' '));
  return norm(q).trim().split(/\s+/).every(w => hay.includes(w));
}
function searchHTML(p) {
  return `<div class="col-search-w">${icon('search')}<input class="col-search" id="colq" placeholder="Buscar por nome, elemento, raça, classe…" value="${esc(p.q || '')}" autocomplete="off" spellcheck="false"><button class="sclear" data-act="colClear" ${p.q ? '' : 'hidden'}>${icon('close')}</button></div>`;
}
function colGridHTML(p) {
  const view = p.view || 'col', q = p.q || '';
  let list;
  if (view === 'fav') list = favIds().map(id => CARD[id]).filter(c => matchCard(c, q));
  else if (view === 'deck') list = CARDS.filter(c => owned(c.id) && matchCard(c, q));
  else list = CARDS.filter(c => (p.all || owned(c.id)) && matchCard(c, q));
  if (!list.length) return `<p class="empty-msg">${view === 'fav' && !favIds().length ? 'Nenhuma favorita ainda. Toque numa carta na Coleção e marque a estrela.' : 'Nenhuma carta encontrada.'}</p>`;
  if (view === 'deck') return list.map(c => { const n = inDeck(c.id), left = owned(c.id) - n;
    return `<div class="gc ${left > 0 ? '' : 'used'}" data-act="deckAdd" data-id="${c.id}">${cardHTML(c)}<span class="cnt">${left}</span>${n ? `<span class="indeck">${n} no baralho</span>` : ''}</div>`; }).join('');
  return list.map(c => `<div class="gc ${owned(c.id) ? '' : 'ghost'}" data-act="zoom" data-id="${c.id}">${cardHTML(c)}${owned(c.id) ? `<span class="cnt">${owned(c.id)}</span>` : ''}${isFav(c.id) ? `<span class="favb">${icon('star')}</span>` : ''}${isNewCard(c.id) ? '<span class="red-dot gc-new"></span>' : ''}</div>`).join('');
}
function deckEditorHTML(p) {
  const ids = knownIds(deckIds()), n = ids.length, basics = deckBasics();
  const groups = [...new Set(ids)].sort((a, b) => {
    const A = CARD[a], B = CARD[b], ko = k => ({ criatura: 0, terreno: 1, historia: 2 })[k] ?? 3, ka = ko(A.kind), kb = ko(B.kind);
    return ka - kb || (A.type || '').localeCompare(B.type || '') || A.name.localeCompare(B.name); });
  const prob = deckProblem(ids);
  const status = !basics ? `<span class="bad">Coloque pelo menos 1 personagem</span>` : n < deckMin() ? `<span class="bad">Faltam ${deckMin() - n} para o mínimo de ${deckMin()} cartas</span>`
    : prob ? `<span class="bad">${esc(prob)}</span>` : n < deckMax() ? `<span class="ok">Pronto para batalhar · pode colocar mais ${deckMax() - n}</span>` : `<span class="ok">Baralho completo</span>`;
  const cur = curDeck();
  return `
        <div class="dk-decks">${S.decks.map(d => `<button class="${d.id === cur.id ? 'on' : ''}" data-act="deckSel" data-id="${d.id}"><b>${esc(d.name)}</b><small>${knownIds(d.ids).length}/${deckMax()}</small></button>`).join('')}
          ${S.decks.length < DECKS_MAX ? `<button class="new" data-act="deckNew" title="Novo baralho">＋<small>Novo</small></button>` : ''}</div>
        <div class="dk-name"><b>${esc(cur.name)}</b><span>usado na batalha</span></div>
        <div class="dk-head">
          <div class="dk-count ${n >= deckMax() ? 'full' : ''}"><b>${n}</b>/${deckMax()}</div>
          <div class="dk-bar"><i style="width:${n / deckMax() * 100}%"></i></div>
          <button class="dk-menu" data-act="deckMenu" title="Opções do baralho">${icon('menu')}</button>
        </div>
        <div class="dk-status">${status}</div>
        <div class="dk-list">${groups.length ? groups.map(id => `<div class="dk-c" data-act="deckRem" data-id="${id}">${cardHTML(CARD[id])}<span class="cnt">×${inDeck(id)}</span><span class="rem">−</span></div>`).join('') : '<p class="empty-msg">Baralho vazio. Toque nas cartas abaixo para colocar.</p>'}</div>
        <div class="dk-hint">De ${deckMin()} a ${deckMax()} cartas, até ${copiesMax()} cópias de cada · toque numa carta do baralho para tirar, nas suas cartas abaixo para colocar</div>
      </div>
      <div class="col-panel dk-pick">
        <h3>Suas cartas</h3>
        ${searchHTML(p)}
      </div>
      <div class="grid" id="colgrid">${colGridHTML(p)}</div>`;
}
function deckRefresh() {
  const y = $('#screen').scrollTop;
  go('collection', { ...currentParams });
  $('#screen').scrollTop = y;
}

/* =========================================================
   TELAS
   ========================================================= */
const SCREENS = {

  title: { nonav: true, render() {
    const spots = [[6,6,58,.5,2,6],[78,3,46,.6,0,7],[30,14,48,.4,1.5,5],[-6,30,70,.75,0,8],[88,44,62,.7,0,6],[-8,50,58,.55,1,7],[44,64,50,.35,1.5,5],[86,70,56,.6,1,6],[12,80,50,.45,2,7],[60,86,46,.5,1,8],[40,93,44,.3,2,6],[55,2,40,.3,2,5]];
    const top = showcase(4), feat = [[16,20,25,-4],[64,18,22,3],[6,60,24,-3],[64,58,25,3]].map((f, i) => [...f, top[i]]).filter(f => f[4]);
    return `<div class="title-scr" data-act="start">
      <div class="ver">Ver. 0.1.0<br>ID de Suporte: ${supportId()}</div>
      ${(CARDS.length ? spots : []).map(([l,t,w,o,b,d]) => `<div class="fc" style="left:${l}%;top:${t}%;--w:${w}px;--o:${o};--b:${b}px;--d:${d}s">${cardHTML(rnd(CARDS))}</div>`).join('')}
      ${feat.map(([l,t,w,r,c]) => `<div class="feat" style="left:${l}%;top:${t}%;--w:${w}%;--r:${r}deg">${cardHTML(c, 'foil')}</div>`).join('')}
      ${logoHTML()}
      <div class="tap">Toque para iniciar</div>
      ${typeof ONLINE !== 'undefined' && ONLINE.user ? `<div class="acc-tag">${esc(accName())}</div>` : ''}
      <div class="copy">© Jabuticaba</div>
    </div>`;
  }},

  home: { tab: 'home', render() {
    tickStamina();
    const favs = favIds().filter(owned).slice(0, 2);   // vitrine: só as favoritas (sem favoritas, nada)
    return `<div class="home">
      <div class="home-top">
        <div>${favs.length ? `<div class="showcase" data-act="colView" data-v="fav">${favs.map(id => `<div class="mini">${cardHTML(CARD[id])}</div>`).join('')}<span class="sc-star">${icon('star')}</span></div>` : ''}</div>
        <div><div class="avatar still"><div class="av-ring" style="--p:${expPct()}"></div><div class="av-img">${avatarHTML()}</div></div><div class="lvl">Nv. ${S.level}</div></div>
        <div class="home-icons">${homeIcons().map(k => HOME_ICONS[k].html()).join('')}</div>
      </div>
      <div class="divider"></div>
      ${bannersHTML()}
      <div class="home-duo">
        <button class="hd-btn" data-act="go" data-to="shop" aria-label="Loja">${S.giftDay !== today() || S.stamina > 0 || wonderReady() ? '<span class="red-dot"></span>' : ''}${icon('bag')}<b>Loja</b></button>
        <button class="hd-btn hd-miss" data-act="go" data-to="missions" aria-label="Missões">${anyMissionReady() ? '<span class="red-dot"></span>' : ''}${icon('list')}<b>Missões</b></button>
      </div>
    </div>`;
  }, bind(el) {
    if (!S.seenNews) { S.seenNews = true; save(); }
    bindBanners(el);
  }},

  packs: { tab: 'home', render(p) {
    const list = shopPacks();
    if (!list.length) return `<div class="col">${pageHead('Pacotes', '', 'data-act="go" data-to="shop"')}<div class="col-panel"><p class="ff-intro">Nenhum pacote à venda no momento.</p></div></div>`;
    const n = list.length, i = Math.max(0, Math.min(n - 1, +(p.i || 0) || 0)), pk = list[i];
    return `<div class="psel">${pageHead('Pacotes', '', 'data-act="go" data-to="shop"')}
      <div class="psel-body"><div class="psel-bg" style="${pselBg(pk)}"></div>
      <div class="feat-strip">${pselFeat(pk)}</div>
      <div class="psel-stage${n > 1 ? ' swipe' : ''}">${list.map((q, k) => `<div class="ps-slide${k === i ? ' on' : ''}" data-act="packTap" data-i="${k}"><div class="ps-bob">${packHTML(q)}</div></div>`).join('')}</div>
      ${n > 1 ? `<div class="psel-dots">${list.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>` : ''}
      <div class="psel-qty">${packQtyHTML(pk, i)}</div>
      </div>
    </div>`;
  }, bind(el, p) {
    // carrossel: os pacotes seguem o dedo; soltando, deslizam até o pacote escolhido.
    // No primeiro e no último o arraste fica "pesado" e volta, como se estivesse puxando.
    const st = $('.psel-stage', el); if (!st) return;
    const list = shopPacks(), n = list.length, slides = [...st.children];
    let cur = Math.max(0, Math.min(n - 1, +(p.i || 0) || 0));
    const place = (dx = 0, anim = true) => {
      const w = st.offsetWidth, step = w * 0.5;
      slides.forEach((sl, k) => {
        const x = (k - cur) * step + dx, f = Math.min(1, Math.abs(x) / step);
        sl.style.transition = anim ? '' : 'none';
        sl.style.transform = `translateX(calc(-50% + ${x}px)) scale(${1 - 0.2 * f})`;
        sl.style.opacity = Math.abs(k - cur) > 2 ? 0 : 1 - 0.2 * f;
        sl.style.zIndex = 10 - Math.abs(k - cur);
      });
    };
    const goTo = k => {
      k = Math.max(0, Math.min(n - 1, k)); if (k === cur) { place(); return; }
      cur = k; currentParams.i = k;
      slides.forEach((sl, j) => sl.classList.toggle('on', j === k));
      place();
      const pk = list[k], body = $('.psel-body', el);
      el.querySelectorAll('.psel-dots i').forEach((d, j) => d.classList.toggle('on', j === k));
      $('.feat-strip', el).innerHTML = pselFeat(pk);
      $('.psel-qty', el).innerHTML = packQtyHTML(pk, k);
      // a cor do fundo troca devagar: o fundo novo aparece por cima e o velho sai depois
      const olds = [...el.querySelectorAll('.psel-bg')];
      const nb = document.createElement('div'); nb.className = 'psel-bg fade'; nb.style.cssText = pselBg(pk);
      olds[olds.length - 1].after(nb);
      setTimeout(() => olds.forEach(o => o.isConnected && o.parentNode.removeChild(o)), 450);
    };
    PSEL_GO = k => (k === cur ? false : (goTo(k), true));
    place(0, false);
    new ResizeObserver(() => place(0, false)).observe(st);   // girar o celular: refaz as posições
    if (n < 2) return;
    // pid: só o dedo/ponteiro que começou o arraste conta (um segundo dedo é ignorado)
    let x0 = null, y0 = 0, dx = 0, moved = false, pid = null;
    const atEdge = () => (cur === 0 && dx > 0) || (cur === n - 1 && dx < 0);
    // até um pacote de distância o arraste segue o dedo; passando disso fica pesado,
    // então os pacotes nunca saem da tela (antes dava pra arrastá-los até sumirem)
    const drag = () => {
      if (atEdge()) return dx / (1 + Math.abs(dx) / 90);   // na ponta: resistência, o pacote quase não sai do lugar
      const lim = st.offsetWidth * 0.5, a = Math.abs(dx);
      return a <= lim ? dx : Math.sign(dx) * (lim + (a - lim) / (1 + (a - lim) / 60));
    };
    const end = () => {
      if (x0 === null) return;
      x0 = null;
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      if (!moved) return;
      const edge = atEdge();
      st.classList.toggle('pull', edge);   // volta com um quique
      if (!edge && Math.abs(dx) > 40) goTo(cur + (dx < 0 ? 1 : -1)); else place();
    };
    const move = e => {
      if (x0 === null || e.pointerId !== pid) return;
      if (e.pointerType === 'mouse' && !e.buttons) { end(); return; }   // soltou o botão fora da janela: encerra o arraste
      dx = e.clientX - x0;
      if (!moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - y0)) moved = true;
      if (moved) place(drag(), false);
    };
    const up = e => { if (e.pointerId === pid) end(); };
    st.addEventListener('pointerdown', e => {
      if (e.button) return;
      if (x0 !== null) { if (e.pointerType === 'touch') return; end(); }   // segundo dedo: ignora
      x0 = e.clientX; y0 = e.clientY; dx = 0; moved = false; pid = e.pointerId; st.classList.remove('pull');
      addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    });
    // depois de arrastar, o toque não abre o pacote
    st.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  }},

  open: { nonav: true, render(p) {
    const pk = shopPacks()[p.i] || PACKS[0];
    return `<div class="open-scr" style="--c1:${pk.c1};--c3:${pk.c3}"><div class="open-dim"></div><div class="open-hint">Siga a linha para abrir</div>
      <div class="ow"><div class="ow-rays"></div><div class="ow-halo"></div><div class="half top">${packHTML(pk)}</div><div class="half bot">${packHTML(pk)}</div>
        <div class="cut-line"><div class="cut-prog"></div><div class="cut-hand"></div></div><div class="ow-seam"></div><div class="ow-beam"></div><div class="ow-sparks"></div><div class="cut-hit"></div></div>
      <div class="open-flash"></div>
      <button class="ff" data-act="go" data-to="packs" data-i="${p.i}" style="left:16px;right:auto">${icon('back')}<span>Voltar</span></button></div>`;
  }, bind(el, p) {
    const scr = $('.open-scr', el), ow = $('.ow', el), hit = $('.cut-hit', el), prog = $('.cut-prog', el), hand = $('.cut-hand', el);
    let active = false, maxp = 0, done = false;
    const pos = e => { const r = $('.cut-line', el).getBoundingClientRect(); return (e.clientX - r.left) / r.width; };
    hit.addEventListener('pointerdown', e => { if (done) return; if (pos(e) > .3) { toast('Comece pela esquerda da linha'); return; }
      const n = Math.max(1, +p.n || 1), pk0 = shopPacks()[p.i];
      if (n > packMax(pk0)) { toast(n > 1 ? 'Sem energia e essências suficientes para abrir todos' : packLack(pk0)); return; }
      active = true; hand.style.display = 'none'; hit.setPointerCapture(e.pointerId); });
    let raf = 0;   // atualiza o brilho no máximo 1 vez por quadro (fica leve no celular)
    hit.addEventListener('pointermove', e => {
      if (!active || done) return;
      maxp = Math.max(maxp, Math.min(1, pos(e)));
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; prog.style.width = (maxp * 100) + '%'; scr.style.setProperty('--p', maxp); });
      if (maxp > .94) {
        done = true; active = false;
        const pk = shopPacks()[p.i] || PACKS[0], before = { ...S.collection };
        // com conta, quem sorteia é o servidor; sem conta, o próprio jogo
        const n = Math.max(1, +p.n || 1);
        const job = online() ? econ(n > 1 ? 'open_packs' : 'open_pack', n > 1 ? { p_pack: pk.id, p_n: n } : { p_pack: pk.id }).then(async r => {
            if ((r.ids || []).some(id => !CARD[id])) await loadOfficial();
            return { ids: (r.ids || []).filter(id => CARD[id]), msg: essTxt(r.msg) }; })
          : Promise.resolve((() => { let msg = '', ids = []; for (let k = 0; k < n; k++) { msg = consumePack(pk); const got = rollPack(pk.id); got.forEach(addCard); bumpStat('packs'); ids = ids.concat(got); } return { ids, msg: n > 1 ? `${n} pacotes abertos` : msg }; })());
        const newsOf = ids => { const seen = new Set(); return ids.map(id => { const n = !before[id] && !seen.has(id); seen.add(id); return n; }); };
        // efeito de luz: fenda brilha, feixe sobe da abertura, raios giram, faíscas voam e a tela clareia
        $('.ow-sparks', el).innerHTML = Array.from({ length: 26 }, () => {
          const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 170;
          return `<i style="--x:${(Math.cos(a) * d).toFixed(0)}px;--y:${(Math.sin(a) * d * .8 - 40).toFixed(0)}px;--s:${(3 + Math.random() * 6).toFixed(1)}px;--d:${(Math.random() * .25).toFixed(2)}s"></i>`; }).join('');
        ow.classList.add('cut');
        scr.classList.add('cut'); setTimeout(() => scr.classList.add('flash'), 1150);
        setTimeout(() => job.then(({ ids, msg }) => { const nw = newsOf(ids); markNew(ids.filter((_, j) => nw[j])); save(); toast(msg); startReveal(el, p.i, ids, nw); })
          .catch(err => { toast(econErr(err)); go('packs', { i: p.i }); }), 1450);
      }
    });
    const up = () => { if (!done) { active = false; maxp = 0; prog.style.width = '0'; scr.style.setProperty('--p', 0); hand.style.display = ''; } };
    hit.addEventListener('pointerup', up); hit.addEventListener('pointercancel', up);
  }},

  missions: { nonav: true, render(p) {
    const tab = p.tab || 'dia', per = MISSION_PERIOD[tab];
    const list = MISSIONS.filter(m => m.tab === tab);
    const done = MISSIONS.filter(m => S.claimed[claimKey(m)]).length;
    return `<div class="miss">${pageHead('Missões')}
      <div class="miss-head"><div class="miss-prog"><i style="width:${done / MISSIONS.length * 100}%"></i></div><div class="miss-done">Missões completadas: ${done}/${MISSIONS.length}</div>
        <div class="miss-renew">${per ? `Renovam em ${renewIn(per)}` : 'Conquistas: valem uma vez'}</div></div>
      ${list.map(m => { const rk = m.stat === 'rank_pos', raw = statOf(m), v = rk ? raw : Math.min(raw, m.goal), rd = missionReady(m), cl = S.claimed[claimKey(m)];
        const pct = rk ? (raw ? Math.min(100, m.goal / raw * 100) : 0) : v / m.goal * 100, txt = rk ? `${raw ? '#' + raw : '—'} · top ${m.goal}` : `${v}/${m.goal}`;
        return `<div class="mc ${rd ? 'ready' : ''} ${cl ? 'claimed' : ''}">
          <div class="mc-ic">${m.reward.gold ? icon('essencia') + `<b>${m.reward.gold}</b>` : `<span class="exp">EXP</span><b>${m.reward.exp}</b>`}</div>
          <div class="mc-body"><p>${esc(m.title)}</p>${rd ? `<button class="claim" data-act="claim" data-id="${m.id}">Completar</button>` : cl ? '<b>✓ Concluída</b>' : `<div class="mc-bar"><span><i style="width:${pct}%"></i></span>${txt}</div>`}</div></div>`; }).join('')}
      <div class="miss-bar" style="position:fixed;max-width:440px;margin:0 auto">
        <div class="tabs">${[['dia','Diárias'],['semana','Semanais'],['mes','Mensais'],['conquista','Conquistas']].map(([k, n]) => `<button class="${k === tab ? 'on' : ''}" data-act="go" data-to="missions" data-tab="${k}">${n}${MISSIONS.some(m => m.tab === k && missionReady(m)) ? ' •' : ''}</button>`).join('')}</div>
        <div class="row"><button class="round" data-act="go" data-to="home">${icon('close')}</button><button class="btn-all" data-act="claimAll" ${anyMissionReady() ? '' : 'disabled'}>Completar Tudo</button></div>
      </div></div>`;
  }},

  collection: { tab: 'collection', render(p) {
    const view = p.view || 'col';
    const tabs = [['col', 'cards', 'Coleção'], ['deck', 'box', 'Baralhos'], ['fav', 'star', 'Favoritas']];
    const title = { col: 'Minhas Cartas', deck: 'Baralhos', fav: 'Favoritas' }[view];
    let body = '';
    if (view === 'col') body = `
        <div class="col-tools">
          <div class="col-count">${icon('cards')} ${totalCount()}</div>
          <div class="col-count" title="Cartas diferentes">${uniqueCount()}/${CARDS.length}</div>
          <button class="col-count col-all ${p.all ? 'on' : ''}" data-act="colAll" title="Mostrar todas as cartas do jogo">Todas</button>
        </div>
        ${searchHTML(p)}</div>
      <div class="grid" id="colgrid">${colGridHTML(p)}</div>`;
    else if (view === 'fav') body = `
        <p class="fav-note">${icon('star')}<span>Toque numa carta e marque a estrela. As favoritas ficarão à mostra no seu perfil (em breve).</span></p>
        ${searchHTML(p)}</div>
      <div class="grid" id="colgrid">${colGridHTML(p)}</div>`;
    else body = deckEditorHTML(p);
    return `<div class="col">
      ${pageHead(title, 'news')}
      <div class="col-panel${view === 'deck' ? '' : ' col-fix'}">
        <div class="col-btns">${tabs.map(([k, ic, n]) => `<button class="${view === k ? 'on' : ''}" data-act="colView" data-v="${k}">${icon(ic)}${n}${k === 'deck' ? `<small>${knownIds(deckIds()).length}/${deckMax()}</small>` : k === 'fav' ? `<small>${favIds().length}</small>` : `<small>${uniqueCount()}</small>`}</button>`).join('')}</div>
        ${body}
    </div>`;
  }, bind(el) {
    // pesquisa instantânea: atualiza só a grade a cada tecla, sem recarregar a tela
    const inp = $('#colq', el); if (!inp) return;
    inp.addEventListener('input', () => {
      currentParams.q = inp.value;
      $('#colgrid', el).innerHTML = colGridHTML(currentParams);
      $('.sclear', el).hidden = !inp.value;
    });
  }},

  social: { tab: 'social', render() {
    return `<div class="col hub">${pageHead('Espaço Social')}<div class="hub-body"><div class="hero banner green"><div class="hero-grid"></div>
      ${[[12,10,16,-12],[70,6,14,10],[40,22,17,4],[80,26,13,-8],[6,34,12,8]].map(([l,t,w,r]) => `<div class="hcard" style="left:${l}%;top:${t}%;--w:${w}%;--r:${r}deg"><div class="cback"></div></div>`).join('')}
      ${[[20,20,'#fff'],[85,15,'#fff'],[50,30,'#fff'],[30,70,'#fff'],[90,80,'#fff']].map(([l,t]) => `<span class="spark" style="left:${l}%;top:${t}%"></span>`).join('')}
      <div class="blob" style="left:22%;top:48%;width:70px;height:70px;background:#ff8a5c"></div>
      <div class="blob" style="left:58%;top:44%;width:86px;height:86px;background:#f2c14e"></div>
      <div class="blob" style="left:4%;top:24%;width:54px;height:54px;background:#8f6bff"></div>
      <div class="blob" style="left:84%;top:20%;width:60px;height:60px;background:#5fb6ff"></div>
    </div>
    <div class="hub-btns">
      <button class="hub-btn green center" data-act="socGuild">${icon('guild')}Guilda</button>
      <button class="hub-btn green" data-act="socFriends">${icon('people')}Amigos</button>
      <button class="hub-btn green" data-act="socTrade">${icon('trade')}Troca</button>
    </div></div</div>`;
  }},

  battle: { tab: 'battle', render() {
    return `<div class="col hub">${pageHead('Batalha', 'rules')}<div class="hub-body"><div class="hero banner blue"><div class="hero-grid"></div>
      <svg viewBox="0 0 100 100" style="position:absolute;right:10%;top:6%;width:26%;fill:#ffe45c;filter:drop-shadow(0 0 12px #fff8)"><path d="M55 2L20 55h22l-8 43 46-60H56z"/></svg>
      ${[[14,8,18,-10],[44,14,17,8],[28,30,15,-4]].map((f, i) => [...f, showcase(3)[i]]).filter(f => f[4]).map(([l,t,w,r,c]) => `<div class="hcard" style="left:${l}%;top:${t}%;--w:${w}%;--r:${r}deg">${cardHTML(c)}</div>`).join('')}
      ${[[10,20],[80,12],[45,28],[30,80],[88,70],[60,85]].map(([l,t]) => `<span class="spark" style="left:${l}%;top:${t}%"></span>`).join('')}
      <div class="blob" style="left:72%;top:42%;width:70px;height:70px;background:radial-gradient(#fff,#b78cff);box-shadow:0 0 30px #b78cff"></div>
    </div>
    <div class="hub-btns">
      <button class="hub-btn blue" data-act="versus">${icon('vs', 'vs-stk')}Contra</button>
      <button class="hub-btn blue" data-act="go" data-to="prog">${icon('mountain')}Progressão${!S.stats.battles ? '<span class="red-dot"></span>' : ''}</button>
      <button class="hub-btn blue" data-act="go" data-to="fila">${icon('bolt')}Fila</button>
      <button class="hub-btn blue" data-act="go" data-to="ranking">${icon('trophy')}Ranking</button>
    </div></div</div>`;
  }},

  prog: { tab: 'battle', render() {
    const left = OPPONENTS.filter(o => !S.progress[o.id]).length;
    return `<div class="prog">${pageHead('Progressão', '', 'data-act="go" data-to="battle"')}
      <div class="prog-sub"><span class="prog-badge">${left ? `${OPPONENTS.length - left} de ${OPPONENTS.length} vencidos` : 'Todos vencidos!'}</span></div>
      ${mapHTML(OPPONENTS, MAP, { beaten: S.progress, level: S.level })}
      <p class="cmap-tip">Toque num ponto do mapa para ver o oponente. Vencer um oponente abre os caminhos que saem dele.</p>
      <div class="bar-bottom" style="position:sticky;bottom:10px;justify-content:center;gap:14px">
        <button class="pill" data-act="go" data-to="decks">${icon('box')} Baralhos</button></div>
    </div>`;
  }},

  result: { nonav: true, render(p) {
    return `<div class="res"><div class="res-top"><div class="avatar"><div class="av-ring" style="--p:${expPct()}"></div><div class="av-img">${avatarHTML()}</div></div>
      <small ${personAct(p.opp.oid)}>vs. ${esc(p.opp.name)}</small><h1>${p.win ? 'Vitória!' : p.draw ? 'Empate' : 'Derrota'}</h1></div>
      <div class="res-box"><div class="lbl">${p.pvp ? 'Partida online · EXP' : 'EXP de jogador'}</div><div class="res-item"><div class="orbx">EXP</div><b>${p.exp}</b></div>${p.gold ? `<div class="res-item"><div class="orbx">${icon('essencia')}</div><b>+${p.gold}</b></div>` : ''}</div>
      <div style="margin-top:auto;padding:24px 0 34px"><button class="btn-next" data-act="go" data-to="${p.pvp ? (p.ranked ? 'fila' : 'pvp') : 'prog'}">Próximo</button></div></div>`;
  }},

  wonder: { nonav: true, render() {
    return `<div class="wp">${pageHead('Escolha do dia', '', 'data-act="go" data-to="shop"')}<div class="wp-sub" id="wps">Memorize as cartas…</div><div class="wp-board" id="wpb"></div><div class="wp-foot" id="wpf"></div></div>`;
  }, bind(el) { wonderStart(el); }},

  shop: { tab: 'home', render() {
    tickStamina();
    const got = S.giftDay === today(), list = shopPacks();
    return `<div class="col">${pageHead('Loja', '', 'data-act="go" data-to="home"')}<div style="height:16px"></div>
      <div class="shop-sec">
        <div class="pack-panel shop-pk">
          ${list.length ? `<div class="pp-row">${list.map((p, i) => `<div data-act="go" data-to="packs" data-i="${i}">${packHTML(p)}</div>`).join('')}</div>` : '<p class="empty-msg">Nenhum pacote à venda no momento.</p>'}
          <div class="stam">${stamHTML()}<div class="hg">${icon('essencia')} ${S.gold}</div></div>
        </div>
        <div class="tiles">
          <div class="tile twp" data-act="wonderGo">${icon('grid')}<b class="tile-name">Escolha do dia</b>${pipsHTML()}<small>${wonderTxt()}</small></div>
          <div class="tile shop ${got ? 'done' : ''}" data-act="gift">${got ? '' : '<span class="red-dot" style="top:10px;right:10px"></span>'}${icon('gift')}Presente diário<small>${got ? 'Já resgatado hoje' : `+${ECONOMY.giftGold} essências`}</small></div>
        </div>
      </div></div>`;
  }},

  menu: { tab: 'menu', render() {
    const items = [['account','user','Conta',accountLine()],['profile','user','Perfil',`${esc(S.name)} · Nv. ${S.level}`],...(isDev() ? [['go:forge','frame','Área do desenvolvedor','Cartas, pacotes, progressão, missões e economia']] : []),['reset','reset','Redefinir dados','Apaga a coleção e o progresso']];
    return `<div class="col">${pageHead('Menu')}<div style="height:16px"></div>
      <div class="list">${items.map(([a, ic, t, s]) => { const [act, to] = a.split(':'); return `<div class="li" data-act="${act}" ${to ? `data-to="${to}"` : ''}>${icon(ic)}<div class="grow"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</div>${icon('chev')}</div>`; }).join('')}
        <h3 class="pvp-h">Tela</h3>
        <div class="li" data-act="toggleDark">${icon('moon')}<div class="grow"><b>Modo noturno</b><small>Cores escuras, mais confortáveis à noite</small></div><span class="sw ${DISP.dark ? 'on' : ''}"><i></i></span></div>
        <div class="li ${DISP.blueOn ? 'li-open' : ''}" data-act="toggleBlue">${icon('eye')}<div class="grow"><b>Filtro de luz azul</b><small>Deixa a tela mais quente e cansa menos os olhos</small></div><span class="sw ${DISP.blueOn ? 'on' : ''}"><i></i></span></div>
        ${DISP.blueOn ? `<div class="chips blue-lvl">${BLUE_LEVELS.map(([n], i) => `<button class="${(DISP.blueLvl ?? 1) === i ? 'on' : ''}" data-act="blueLvl" data-i="${i}">${n}</button>`).join('')}</div>` : ''}
        ${installRowHTML()}
      </div></div>`;
  }},

  battleScr: { nonav: true, render() { return '<div class="bt-bg" id="btscene"></div><div class="bt" id="bt"></div>'; }, bind() { renderBattle(); } },
};

const today = () => new Date().toISOString().slice(0, 10);

function showNews() {
  if (S.newsRead !== NEWS_ID) { S.newsRead = NEWS_ID; save(); if (current === 'home') rerender(); }
  modal(`<div class="mod news"><h3>Novidades</h3><div class="body">
    <h4>Bem-vindo ao protótipo do Open TCG</h4>
    <p>Este é um protótipo local de jogo de cartas colecionáveis. As cartas aparecem como retângulos pretos — substitua pela sua arte preenchendo o campo <b>img</b> em <code>js/data.js</code>.</p>
    <h4>Como jogar</h4>
    <p>• <b>Abra pacotes</b> na Loja e siga a linha para rasgar o pacote.<br>• Na Loja, faça uma <b>Escolha do dia</b> para tentar a sorte.<br>• Complete <b>Missões</b> para ganhar essências.<br>• Em <b>Batalha → Progressão</b>, enfrente baralhos controlados pela IA. Perde quem ficar sem cartas na mesa.</p>
    </div><button class="mod-x" data-act="closeModal">${icon('close')}</button><div style="height:14px"></div></div>`);
}
function showRules() {
  modal(`<div class="mod news"><h3>Regras de batalha</h3><div class="body">
    <p>• Você começa com ${RULES.hand} cartas e compra 1 por turno. Os dois jogadores dividem um <b>tabuleiro de 4 colunas × 5 filas</b>: a sua primeira fila fica embaixo, a do adversário em cima e a <b>fila do meio</b> é neutra.</p>
    <p>• Existem quatro tipos de carta: <b>Personagens</b>, <b>Itens</b>, <b>Terrenos</b> e <b>Histórias</b>. Colocar cartas, equipar Runas, usar Consumíveis e jogar Terrenos e Contos é <b>grátis</b>: não gasta pontos de ação.</p>
    <p>• O baralho tem ${deckMin() === deckMax() ? deckMin() : `de ${deckMin()} a ${deckMax()}`} cartas, com até ${copiesMax()} cópias de cada.</p>
    <p>• <b>Estrelas:</b> cada personagem tem de 1 a 3 estrelas, no canto de cima da arte. A de <b>2 estrelas</b> só entra em jogo no lugar da de 1 estrela de quem ela evolui (que precisa estar em campo, virada para cima): fica na mesma casa, com o dano, os estados e a Runa da outra, e a de 1 estrela vai para o descarte. A de <b>3 estrelas</b> faz o mesmo sobre a de 2. Evoluir não gasta ponto de ação nem conta no limite de personagens em campo.</p>
    <p>• Personagens e Missões entram só numa casa vazia da <b>sua primeira fila</b>, e <b>de costas</b>: até desvirar, no seu próximo turno, nada deles conta (passivas e Runas) e eles não andam nem agem, mas podem ser atacados. O adversário não vê qual carta é.</p>
    <p>• <b>Limite de personagens em campo:</b> a partida começa com o tabuleiro vazio, e o limite é o <b>número do turno da partida</b>, até ${RULES.fieldMax}. Quem começa joga os turnos 1, 3, 5… (1, 3, 5 personagens); o outro, os turnos 2, 4, 6… (2, 4, 6). Não dá para passar a vez sem nenhuma carta sua na mesa.</p>
    <p>• A cada turno você tem <b>${E.TAC.ap} pontos de ação</b>. <b>Andar</b>, <b>atacar</b>, <b>curar</b> e <b>usar bônus</b> custam 1 ponto cada. Um personagem pode gastar todos os pontos sozinho, mas cada habilidade só uma vez por turno. A <b>Ação extra</b> dá mais 1 ponto. Sem pontos (ou sem nada que dê para fazer), a vez passa sozinha; o botão <b>Passar</b> encerra antes.${RULES.turnSeconds ? ` Cada turno tem <b>${RULES.turnSeconds} segundos</b>: o anel em volta do botão vai sumindo e, quando acaba, a vez passa (deixar o tempo acabar ${RULES.strikesToLose} vezes seguidas é derrota).` : ''}</p>
    <p>• <b>Andar:</b> o <b>pé</b> na faixa da carta diz até quantas casas ela anda numa ação, cada passo para uma das 8 casas em volta (pode fazer curva), por 1 ponto de ação, seja qual for a distância. Não dá para entrar numa casa ocupada nem passar por cima de ninguém. Missões não andam.</p>
    <p>• <b>Como jogar tocando:</b> toque num personagem seu: as bolinhas mostram para onde ele anda e a borda vermelha, quem ele alcança. Toque numa bolinha para andar, num alvo vermelho para escolher a habilidade, ou nele de novo para ver todas.</p>
    <p>• <b>Terrenos</b> vão numa casa vazia da sua primeira fila. Cada jogador tem <b>no máximo 1 terreno e 1 Missão</b> na mesa ao mesmo tempo. Dão o efeito deles a quem a carta diz, só na <b>área</b> escrita na carta: as casas vizinhas, até 2 casas ao redor, a fila dele (a coluna, de cima a baixo) ou a linha dele (de um lado ao outro). O ${TER_BASE.ic} <b>${TER_BASE.n}</b> deixa você colocar personagens e Missões nas casas livres da área dele, e não só na primeira fila. Terrenos ocupam a casa, têm Vida e podem ser atacados (por habilidades de alvo único ou que atingem todos); sem Vida, vão para o descarte de quem os jogou.</p>
    <p>• <b>Itens são de dois tipos.</b> Os <b>Consumíveis</b> (poções, bombas, pergaminhos…) fazem efeito uma vez e vão para o descarte. As <b>Runas</b> você equipa num personagem seu: ficam nele até ele cair (e vão para o descarte junto) e fazem o que as etiquetas delas dizem: cada etiqueta é um <b>Quando</b> (${Object.values(RUNE_Q).map(q => q.n.toLowerCase()).join(', ')}) e um <b>Efeito</b>. Cada personagem usa <b>uma Runa</b>: outra troca a antiga.</p>
    <p>• <b>Itens são lançados por você:</b> não precisam de nenhum personagem. Nos Consumíveis com alvo (dano, cura, defesa…), você escolhe em quem; os que atingem todos não pedem alvo.</p>
    <p>• <b>Histórias</b> são de dois tipos. Os <b>Contos</b> fazem um efeito uma vez (mover, tirar ou trazer personagens, trocar o terreno, aplicar ou tirar estados) e vão para o descarte; só podem ser jogados com o <b>pré-requisito</b> cumprido. As <b>Missões</b> são personagens que não lutam: ocupam uma casa, têm Vida e podem ser atacadas. Concluída a missão, a <b>recompensa</b> vale até o fim do jogo e a Missão sai do campo; se ela cair antes, a missão se perde.</p>
    <p>• O <b>nível</b> da habilidade (cor: ${Object.entries(LEVELS).map(([k, l]) => `<b style="color:${l.c}">${l.n}</b> ${k}`).join(', ')}) é a <b>recarga</b>: depois de usada, ela volta daqui a tantos turnos seus (nível 1 = todo turno).</p>
    <p>• Todo personagem tem <b>Elemento, Raça e Classe</b>. O dano escrito na habilidade é o dano que ela causa: não há bônus escondido contra outros Elementos, Raças ou Classes.</p>
    <p>• <b>Passivas</b> valem o tempo todo, sem gastar a ação: ${Object.values(PASSIVES).map(p => `<b>${p.n}</b> (${p.text('N').replace(/\.$/, '')})`).join('; ')}</p>
    <p>• <b>Símbolos da habilidade:</b> a bolinha na faixa do nome é o grau, e ao lado do nome vêm o dano, a distância e a área. ${[
      [scNum('6', 'dano'), 'o dano'], [scDistHTML(3), 'à distância, com o número de casas (sem a seta, é corpo a corpo)'], [scAreaHTML('fileira'), 'linha de frente'],
      [scAreaHTML('coluna'), 'perfuração'], [scAreaHTML('todos'), 'todos em volta do alvo (sem símbolo de área, é alvo único)']].map(([i, n]) => `<span class="ar sym">${i}</span> ${n}`).join('; ')}. A estrela no rodapé é a raridade da arte: bronze, prata, ouro ou colorida.</p>
    <p>• <b>Alcance em casas:</b> corpo a corpo acerta até 1 casa de distância, meia distância até 2 e distância até 3. A diagonal conta 1 casa.</p>
    <p>• Área da habilidade: <b>alvo único</b>; <b>perfuração</b> (todos no caminho entre quem usa e o alvo, o alvo incluído); <b>linha de frente</b> (o alvo e quem está à esquerda e à direita dele); ou <b>todos</b> (o alvo e as 8 casas em volta dele). Só o alvo precisa estar ao alcance. Habilidades de <b>Ataque</b> miram o adversário; as de <b>Suporte</b> (cura e estados positivos) miram os seus personagens, com a mesma área.</p>
    <p>• Efeitos que duram: ${STATUS_KEYS.map(k => `${stIcon(k)} <b>${STATUS[k].n}</b>: ${STATUS[k].d}`).join('; ')}. Duram ${STD_T} turnos, a não ser que a carta diga outro número. Os números acima são os padrões: quando a carta traz outro, vale o dela (“+8 de dano”).</p>
    <p>• Personagem com 0 PV é nocauteado e sai da mesa.</p>
    <p>• <b>Vence quem deixar o adversário sem cartas na mesa.</b> Se a partida chegar ao <b>turno ${E.TAC.lastTurn}</b>, termina empatada.</p>
    </div><div class="mod-foot"><button class="btn-next" data-act="closeModal" style="min-width:160px">Entendi</button></div></div>`);
}

/* =========================================================
   AÇÕES (cliques)
   ========================================================= */
const ACT = {
  go: d => go(d.to, { i: d.i, tab: d.tab }),
  back: () => go('home'),
  closeModal,
  start: () => go(typeof ONLINE !== 'undefined' && ONLINE.user ? 'home' : 'login'), // só joga quem entrou na conta
  soon: () => toast('Em breve'),
  news: showNews,
  rules: showRules,
  zoom: d => {
    if (S.newCards && S.newCards[d.id]) {
      delete S.newCards[d.id]; save();
      if (current === 'collection') { const g = $('#colgrid'); if (g) g.innerHTML = colGridHTML(currentParams); }
    }
    zoomCard(d.id);
  },
  openPack: d => { const pk = shopPacks()[+d.i]; if (!packMax(pk)) { toast(packLack(pk)); return; } go('open', { i: +d.i, n: Math.min(PACK_N, packMax(pk)) }); },
  bnGo: d => bnGo(+d.i),
  wonderGo: () => (!hasCards() ? toast('O jogo ainda não tem cartas para a Escolha do dia.') : wonderReady() ? go('wonder') : toast(`Sem Escolhas do dia: a próxima chega em ${wonderLeft()}`)),
  packN: d => { PACK_N += +d.d; rerender(); },
  packTap: d => { if (!PSEL_GO(+d.i)) ACT.openPack(d); },
  rvSkip: () => revealDone(),
  toggleDark: () => { DISP.dark = !DISP.dark; saveDisp(); applyDisplay(); rerender(); },
  toggleBlue: () => { DISP.blueOn = !DISP.blueOn; saveDisp(); applyDisplay(); rerender(); },
  blueLvl: d => { DISP.blueLvl = +d.i; saveDisp(); applyDisplay(); rerender(); },
  rates: d => {
    const pk = shopPacks()[d.i] || PACKS[0];
    // as cartas que podem sair, das mais raras para as comuns, com quantas você já tem
    const pool = packPool(pk).sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name)), have = pool.filter(c => owned(c.id)).length;
    // as cartas de verdade (com raça, classe e elemento), separadas por raridade; tocar amplia e tocar de novo volta para cá
    const rows = [4, 3, 2, 1].map(r => { const l = pool.filter(c => +c.rarity === r); if (!l.length) return '';
      return `<h4 class="pk-rh">${rarityTrio(r)} ${RARITY_NAMES[r]} · ${l.length}</h4><div class="pk-grid">${l.map(c => `<div class="gc ${owned(c.id) ? '' : 'pk-off'}" data-act="pkZoom" data-id="${c.id}" data-i="${d.i}">${cardHTML(c)}${owned(c.id) ? `<span class="cnt">${owned(c.id)}</span>` : '<span class="pk-miss">Falta</span>'}</div>`).join('')}</div>`; }).join('');
    modal(`<div class="mod pk-mod"><h3>Cartas e Taxas</h3><p style="text-align:center;color:#7d889a">${esc(pk.name)}</p>
      <p class="dev-note" style="text-align:center">${pool.length} cartas podem sair · você tem ${have}</p>
      <div class="pk-list">${rows || '<p class="empty-msg">Nenhuma carta neste pacote.</p>'}
      <h4 class="pk-h">Taxa de Aparição</h4>
      <table class="rates"><tr><td></td>${[1, 2, 3, 4].map(r => `<th>${rarityTrio(r)}${RARITY_NAMES[r]}</th>`).join('')}</tr>${[['Cartas 1–3', rateOf('rateLow')], ['Carta 4', rateOf('rate4')], ['Carta 5', rateOf('rate5')]].map(([n, v]) => `<tr><td><b>${n}</b></td>${v.map(x => `<td>${x ? x + '%' : '–'}</td>`).join('')}</tr>`).join('')}</table></div>
      <div class="mod-foot"><button class="btn-next" data-act="closeModal" style="min-width:140px">OK</button></div></div>`);
  },
  // carta ampliada a partir de "Cartas e Taxas": tocar volta para a lista do pacote
  pkZoom: d => modal(`<div class="zoom" data-act="rates" data-i="${d.i}">${cardHTML(CARD[d.id], 'foil')}<div class="zoom-info">${owned(d.id) ? 'Você tem ' + owned(d.id) : 'Você ainda não tem esta carta'} · toque para voltar</div></div>`, 'clear'),
  claim: async d => {
    const m = MISSIONS.find(x => x.id === d.id);
    if (online()) {
      try { const r = await econ('claim_mission', { p_id: m.id }); toast(r.gold ? `+${r.gold} essências` : `+${r.exp} EXP`); } catch (e) { toast(econErr(e)); }
      rerender(); return;
    }
    const r = claimMission(m); save(); toast(r); rerender();
  },
  claimAll: async () => {
    const list = MISSIONS.filter(missionReady);
    if (online()) {
      let n = 0; for (const m of list) { try { await econ('claim_mission', { p_id: m.id }); n++; } catch (e) {} }
      toast(`${n} missão(ões) completada(s)!`); rerender(); return;
    }
    const r = list.map(claimMission); save(); toast(`${r.length} missão(ões) completada(s)!`); rerender();
  },
  colAll: () => go('collection', { ...currentParams, all: !currentParams.all }),
  colView: d => go('collection', { view: d.v }),
  colClear: () => { const i = $('#colq'); i.value = ''; i.dispatchEvent(new Event('input')); i.focus(); },
  fav: (d, el) => {
    S.favs = S.favs || {};
    if (S.favs[d.id]) delete S.favs[d.id]; else S.favs[d.id] = true;
    save(); el.classList.toggle('on', isFav(d.id));
    toast(isFav(d.id) ? 'Adicionada às favoritas' : 'Removida das favoritas');
    if (current === 'collection') { const g = $('#colgrid'); if (g) g.innerHTML = colGridHTML(currentParams); }
  },
  deckAdd: d => {
    const ids = curDeck().ids = knownIds(deckIds());   // cartas que saíram do jogo não ocupam lugar
    if (ids.length >= deckMax()) { toast(`O baralho já tem ${deckMax()} cartas`); return; }
    if (inDeck(d.id) >= copiesMax()) { toast(`No máximo ${copiesMax()} cópias de cada carta no baralho`); return; }
    if (inDeck(d.id) >= owned(d.id)) { toast('Você não tem mais cópias desta carta'); return; }
    ids.push(d.id); save(); deckRefresh();
  },
  deckRem: d => { const ids = deckIds(), k = ids.lastIndexOf(d.id); if (k >= 0) ids.splice(k, 1); save(); deckRefresh(); },
  deckMenu: () => modal(`<div class="mod"><h3>${esc(curDeck().name)}</h3>
      <div class="dk-ren"><input class="inp" id="dkname" maxlength="20" value="${esc(curDeck().name)}"><button class="pill" data-act="deckRename">Renomear</button></div>
      <p style="text-align:center;color:#7d889a;margin-top:14px">Montar automaticamente com as cartas que você tem:</p>
      <div class="dk-auto">${DECK_TYPES.map(t => `<button class="pill" data-act="deckAuto" data-t="${t}">${typeIcon(t)} ${TYPES[t].n}</button>`).join('')}</div>
      <div class="mod-foot"><button class="pill" data-act="deckDup">Duplicar</button><button class="pill" data-act="deckClear">Esvaziar</button>
        ${S.decks.length > 1 ? '<button class="pill" style="background:#ff5a7a;color:#fff" data-act="deckDel">Excluir</button>' : ''}<button class="pill" data-act="closeModal">Fechar</button></div></div>`),
  deckSel: d => { S.deckSel = d.id; save(); deckRefresh(); },
  deckNew: () => {
    if (S.decks.length >= DECKS_MAX) { toast(`Até ${DECKS_MAX} baralhos`); return; }
    const id = 'd' + Date.now().toString(36);
    S.decks.push({ id, name: `Baralho ${S.decks.length + 1}`, ids: [] }); S.deckSel = id; save(); deckRefresh();
    toast('Baralho novo criado: toque nas suas cartas para colocar');
  },
  deckRename: () => { const v = ($('#dkname') || {}).value; if (v && v.trim()) { curDeck().name = v.trim(); save(); } closeModal(); deckRefresh(); },
  deckDup: () => {
    if (S.decks.length >= DECKS_MAX) { toast(`Até ${DECKS_MAX} baralhos`); return; }
    const c = curDeck(), id = 'd' + Date.now().toString(36);
    S.decks.push({ id, name: (c.name + ' (cópia)').slice(0, 20), ids: c.ids.slice() }); S.deckSel = id; save(); closeModal(); deckRefresh();
  },
  deckDel: () => modal(`<div class="mod"><h3>Excluir baralho?</h3><p style="text-align:center">“${esc(curDeck().name)}” será apagado. As cartas continuam na sua coleção.</p>
      <div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button><button class="pill" style="background:#ff5a7a;color:#fff" data-act="deckDelOk">Excluir</button></div></div>`),
  deckDelOk: () => { if (S.decks.length < 2) return; S.decks = S.decks.filter(d => d.id !== S.deckSel); S.deckSel = S.decks[0].id; save(); closeModal(); deckRefresh(); },
  deckAuto: d => {
    const left = { ...S.collection }, out = [];
    const take = id => { if (out.length < deckMax() && (left[id] || 0) > 0 && out.filter(x => x === id).length < copiesMax()) { left[id]--; out.push(id); } };
    buildDeck(d.t).forEach(take);
    CARDS.filter(c => c.type === d.t).forEach(c => { take(c.id); take(c.id); });
    CARDS.filter(c => c.kind !== 'criatura').forEach(c => take(c.id));
    // poucas cartas do elemento: completa com as outras que você tem, até o mínimo
    CARDS.filter(c => c.type !== d.t).forEach(c => { if (out.length < deckMin()) take(c.id); });
    curDeck().ids = out; S.deck = d.t; save(); closeModal(); deckRefresh();
    toast(out.length < deckMin() ? `Baralho montado com ${out.length} cartas: faltam cartas para o mínimo de ${deckMin()}` : `Baralho montado: ${out.length} cartas`);
  },
  deckClear: () => { curDeck().ids = []; save(); closeModal(); deckRefresh(); },
  gift: async () => {
    if (S.giftDay === today()) { toast('Presente diário já resgatado hoje'); return; }
    if (online()) { try { const r = await econ('claim_gift'); toast(`+${r.gold ?? ECONOMY.giftGold} essências!`); } catch (e) { toast(econErr(e)); } rerender(); return; }
    S.giftDay = today(); S.gold += ECONOMY.giftGold; save(); toast(`+${ECONOMY.giftGold} essências!`); rerender();
  },
  profile: () => profileModal(),
  avPick: d => { S.avatar = +d.i; save(); rerender(); profileModal(); },
  saveName: () => { const v = $('#pname').value.trim(); if (v) { S.name = v; save(); } closeModal(); rerender(); },
  reset: () => modal(`<div class="mod"><h3>Redefinir dados?</h3><p style="text-align:center">Isso apaga sua coleção, missões e progresso neste navegador.</p>
      <div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button><button class="pill" style="background:#ff5a7a;color:#fff" data-act="doReset">Redefinir</button></div></div>`),
  doReset: () => { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} location.reload(); },
  locked: d => { const o = OPPONENTS[d.i]; toast(o && S.level < (o.level || 1) ? `Precisa do Nv. ${o.level} para enfrentar este baralho` : 'Vença um oponente com caminho até este para desbloquear'); },
  // ponto do mapa: mostra o oponente e, se estiver liberado, o botão de batalhar
  mapOpp: d => {
    const o = OPPONENTS[+d.i]; if (!o) return;
    const open = oppOpen(o, S.progress, S.level), won = S.progress[o.id];
    modal(`<div class="mod cm-mod"><button class="mod-close" data-act="closeModal" aria-label="Fechar">${icon('close')}</button>
      <div class="cm-mod-card">${cardHTML(bossOf(o))}</div>
      <h3>${esc(o.name)}</h3><p style="text-align:center">${esc(o.diff || '')} · ${typeIcon(o.type)} ${(TYPES[o.type] || { n: '' }).n}${(o.level || 1) > 1 ? ` · Nv. ${o.level}` : ''}</p>
      <p style="text-align:center;color:#7d889a">${won ? '✓ Vencido · ' : ''}${o.expWin ?? ECONOMY.winExp} EXP na vitória${o.firstGold && !won ? ` · ${o.firstGold} essências na 1ª vitória` : ''}</p>
      <div class="mod-foot">${open ? `<button class="btn-main" style="min-width:150px" data-act="fight" data-i="${d.i}">Enfrentar</button>`
        : `<p style="margin:0;color:#7d889a">${S.level < (o.level || 1) ? `Libera no Nv. ${o.level}` : 'Vença um oponente com caminho até este para liberar'}</p>`}</div></div>`);
  },
  fight: d => { closeModal(); confirmBattle(OPPONENTS[d.i]); },
  versus: () => go('pvp'),   // Contra: partida online com um amigo (js/pvp.js)
  battleDeck: d => { S.deckSel = d.id; save(); confirmBattle(PENDING_OPP); },
  startFight: () => {
    const why = deckProblem(deckIds()); if (why) { toast(why); return; }
    if (!oppDeck(PENDING_OPP).length) { toast('Este oponente ainda não tem cartas no baralho.'); return; }
    closeModal(); startBattle(PENDING_OPP);
  },
};
let PENDING_OPP = null;
function profileModal() {
  const img = typeof S.avatar === 'string';
  modal(`<div class="mod"><h3>Perfil</h3><div class="avatar" style="margin:0 auto 12px"><div class="av-ring" style="--p:${expPct()}"></div><div class="av-img">${avatarHTML()}</div></div>
    <p style="text-align:center">Nv. ${S.level} · ${S.exp}/${levelExp()} EXP<br>Vitórias: ${S.stats.wins} · Pacotes: ${S.stats.packs}</p>
    <div id="mymedals">${medalsHTML(myMedals(), true)}</div>
    <p class="av-lbl">Foto de perfil</p>
    <div class="av-grid">${AVATAR_LOOKS.map((l, i) => `<button class="${!img && (+S.avatar || 0) === i ? 'on' : ''}" data-act="avPick" data-i="${i}">${avatarSVG(l)}</button>`).join('')}
      <label class="av-up ${img ? 'on' : ''}" title="Enviar uma imagem">${img ? `<img src="${S.avatar}" alt="">` : icon('frame')}<input type="file" accept="image/*" id="avfile" hidden></label></div>
    <p class="av-tip">Escolha um desenho ou toque no último círculo para usar uma imagem sua.</p>
    <p class="av-lbl">Nome</p>
    <input class="inp" id="pname" maxlength="16" value="${esc(S.name)}">
    <div class="mod-foot"><button class="btn-next" data-act="saveName" style="min-width:160px">Salvar</button></div></div>`);
  myMedalsLoad();
}
// imagem enviada: corta no centro e reduz para 160×160 (cabe no save do navegador)
document.addEventListener('change', e => {
  const f = e.target.id === 'avfile' && e.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    const im = new Image();
    im.onload = () => {
      const c = document.createElement('canvas'), n = 160, side = Math.min(im.width, im.height);
      c.width = c.height = n;
      c.getContext('2d').drawImage(im, (im.width - side) / 2, (im.height - side) / 2, side, side, 0, 0, n, n);
      S.avatar = c.toDataURL('image/jpeg', .85); save(); rerender(); profileModal(); toast('Foto de perfil atualizada');
    };
    im.onerror = () => toast('Não consegui abrir essa imagem');
    im.src = r.result;
  };
  r.readAsDataURL(f);
});
function confirmBattle(o) {
  PENDING_OPP = o;
  modal(`<div class="mod"><button class="mod-close" data-act="closeModal" title="Voltar" aria-label="Fechar">${icon('close')}</button><h3>vs. ${esc(o.name)}</h3>
    <p style="text-align:center">${esc(o.diff || '')} · ${typeIcon(o.type)} ${(TYPES[o.type] || { n: '' }).n}</p>
    <p style="text-align:center;color:#7d889a;margin:14px 0 6px">Escolha o baralho:</p>
    <div class="list dk-pickb" style="padding:0">${S.decks.map(d => `<div class="li ${d.id === S.deckSel ? 'on' : ''}" data-act="battleDeck" data-id="${d.id}">${icon('box')}<div class="grow"><b>${esc(d.name)}</b><small>${knownIds(d.ids).length} cartas · ${deckPersonagens(d)} personagens${deckProblem(d.ids) ? ` · <span style="color:#e2445c">${esc(deckProblem(d.ids))}</span>` : ''}</small></div>${d.id === S.deckSel ? '✓' : ''}</div>`).join('')}</div>
    <div class="mod-foot"><button class="pill" data-act="go" data-to="decks">Editar baralho</button><button class="btn-main" style="min-width:150px;padding:12px 28px;font-size:17px" data-act="startFight">Batalhar</button></div></div>`);
}

/* faixas que rolam de lado (abas da Área do desenvolvedor, filtros, baralhos…): no computador, arrastar com o mouse
   e a rodinha também rolam. No celular o dedo já rola sozinho. O carrossel da loja (.bn-track) tem o seu próprio arrasto. */
const sideStrip = el => {
  for (; el && el !== document.body; el = el.parentElement) {
    if (el.matches('input, textarea, select, .bn-track, #bt')) return null;
    const cs = getComputedStyle(el);
    if (/auto|scroll/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 2 && el.scrollHeight <= el.clientHeight + 2) return el;   // rola de lado e não para baixo
  }
  return null;
};
{
  let drag = null;
  document.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button) return;
    const s = sideStrip(e.target); if (s) drag = { s, x: e.clientX, left: s.scrollLeft, moved: false };
  });
  addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 6) return;
    drag.moved = true; drag.s.scrollLeft = drag.left - dx; drag.s.classList.add('dragging');
  });
  addEventListener('pointerup', () => { if (!drag) return; drag.s.classList.remove('dragging'); const m = drag.moved; drag = m ? { done: true } : null; if (m) setTimeout(() => { drag = null; }, 0); });
  // depois de arrastar, soltar o botão não conta como toque na aba
  document.addEventListener('click', e => { if (drag && drag.done) { e.stopPropagation(); e.preventDefault(); drag = null; } }, true);
  document.addEventListener('wheel', e => {
    if (!e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const s = sideStrip(e.target); if (!s) return;
    const max = s.scrollWidth - s.clientWidth;
    if ((e.deltaY < 0 && s.scrollLeft <= 0) || (e.deltaY > 0 && s.scrollLeft >= max - 1)) return;   // chegou na ponta: a rodinha volta a rolar a tela
    s.scrollLeft += e.deltaY; e.preventDefault();
  }, { passive: false });
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-b]');
  if (b && current === 'battleScr') { onBattle(b); return; }
  const a = e.target.closest('[data-act]');
  if (a && ACT[a.dataset.act]) ACT[a.dataset.act](a.dataset, a, e);
});
