/* =========================================================
   CARTAS CRIADAS NO EDITOR
   Cada carta guarda o DESENHO (`look`, os mesmos campos do CardStudio) e o que só
   existe no jogo (alcance, pacote, efeitos das habilidades…). Tipos: Personagem, Item (Consumível ou Runa), Terreno ou História.
   Os números de jogo saem do desenho: PV, Raça • Classe • Elemento, passivas e as
   habilidades escritas no texto de regras. Tudo fica no navegador; as artes ficam no
   IndexedDB (cabe muito mais que no localStorage).
   ========================================================= */
const CUSTOM_KEY = 'arcanum-custom-v1';
let CUSTOM = [];
try { CUSTOM = JSON.parse(localStorage.getItem(CUSTOM_KEY) || '[]'); } catch (e) { CUSTOM = []; }
if (!Array.isArray(CUSTOM)) CUSTOM = [];
learnDefs(CUSTOM);

const newCardId = () => 'u_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/* ---------------- artes (IndexedDB) ---------------- */
const ART = {};              // chave -> blob URL
const ART_DATA_URL = {};     // data URL antigo -> blob URL
let ART_DB = null;
function artDB() {
  if (ART_DB) return ART_DB;
  return ART_DB = new Promise((res, rej) => {
    if (!window.indexedDB) return rej(new Error('sem IndexedDB'));
    const r = indexedDB.open('arcanum', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('art');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const idbReq = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
/* Diminui uma imagem antes de guardar ou enviar: o lado maior fica com até `max` px e o arquivo vira JPG
   (ou WebP, se tiver partes transparentes). GIF (pode ser animado) e imagens que já são leves ficam como estão. */
const SHRINK_OK = 400 * 1024;
async function shrinkImage(blob, max = 1400) {
  if (!blob || !/^image\/(jpeg|png|webp|bmp)$/.test(blob.type || '')) return blob;
  let im;
  try { im = await createImageBitmap(blob); } catch (e) { return blob; }
  const big = Math.max(im.width, im.height), k = Math.min(1, max / big);
  if (k === 1 && blob.size <= SHRINK_OK) { im.close && im.close(); return blob; }
  const w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h); im.close && im.close();
  let alpha = false;
  if (blob.type !== 'image/jpeg') {
    const px = g.getImageData(0, 0, w, h).data;
    for (let i = 3; i < px.length; i += 4 * 7) if (px[i] < 250) { alpha = true; break; }
  }
  const out = await new Promise(res => c.toBlob(res, alpha ? 'image/webp' : 'image/jpeg', .85));
  if (!out) return blob;
  return k === 1 && out.size >= blob.size ? blob : out;   // sem ganho: fica a original
}
async function artPutBlob(blob) {
  const key = 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const db = await artDB();
  await idbReq(db.transaction('art', 'readwrite').objectStore('art').put(blob, key));
  ART[key] = URL.createObjectURL(blob);
  return 'idb:' + key;
}
const dataURLToBlob = async u => (await fetch(u)).blob();
async function artPutDataURL(u) { return artPutBlob(await dataURLToBlob(u)); }
async function artLoadAll() {
  const db = await artDB(), st = db.transaction('art').objectStore('art');
  const [keys, vals] = await Promise.all([idbReq(st.getAllKeys()), idbReq(st.getAll())]);
  keys.forEach((k, i) => { if (!ART[k]) ART[k] = URL.createObjectURL(vals[i]); });
}
// devolve a arte como data URL (para exportar arquivos .json que funcionam em outro lugar)
async function artAsDataURL(src) {
  if (!src || !src.startsWith('idb:')) return src || '';
  const db = await artDB();
  const blob = await idbReq(db.transaction('art').objectStore('art').get(src.slice(4)));
  if (!blob) return '';
  return new Promise(res => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(blob); });
}
// apaga do IndexedDB as artes que nenhuma carta usa mais
async function artGC(keep = []) {
  try {
    let draft = null; try { draft = JSON.parse(localStorage.getItem('arcanum-editor-draft') || 'null'); } catch (e) {}
    const used = new Set([...CUSTOM.map(d => d.look && d.look.artSrc), draft && draft.look && draft.look.artSrc, ...keep].filter(s => s && s.startsWith('idb:')).map(s => s.slice(4)));
    const db = await artDB(), st = db.transaction('art', 'readwrite').objectStore('art');
    (await idbReq(st.getAllKeys())).forEach(k => { if (!used.has(k)) { st.delete(k); if (ART[k]) { URL.revokeObjectURL(ART[k]); delete ART[k]; } } });
  } catch (e) {}
}
function artURL(src) {
  if (!src) return '';
  if (src.startsWith('idb:')) return ART[src.slice(4)] || '';
  if (!src.startsWith('data:')) return src;
  if (ART_DATA_URL[src]) return ART_DATA_URL[src];
  try {
    const [head, b64] = src.split(','), mime = (head.match(/data:([^;]+)/) || [])[1] || 'image/jpeg';
    const bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return ART_DATA_URL[src] = URL.createObjectURL(new Blob([u8], { type: mime }));
  } catch (e) { return src; }
}

/* ---------------- numeração: "003/040 • PT • A2" ----------------
   Cada carta guarda o seu número na coleção (num), dado ao salvar pela primeira vez (o próximo livre) e
   trocado só se ela mudar de coleção. O total é contado na hora (cartas originais, publicadas e do Editor),
   então todas as cartas da coleção mostram o mesmo total. As originais começam na Coleção Base, na ordem de data.js. */
const DEF_COL = 'Coleção Principal', BASE_COL = 'Coleção Base';
const colOf = d => String((d && d.collection) || '').trim() || DEF_COL;
const baseNum = id => Object.keys(BASE_CARDS).indexOf(id) + 1;
const numFromInfo = s => parseInt(String(s || '').split('/')[0], 10) || 0;
// carta sem número (salva antes da numeração fixa): original = Coleção Base e a posição de data.js;
// as outras = o número com que foi publicada, ou a posição que o Editor mostrava (pos)
function fixNum(d, pos) {
  if (+d.num > 0) return d;
  if (BASE_CARDS[d.id]) { d.collection = BASE_COL; d.num = baseNum(d.id); }
  else d.num = pos || numFromInfo(d.look && d.look.setInfo) || 0;
  return d;
}
// todas as cartas numeradas: { id, collection, num }. game = como o jogo mostra (sem os rascunhos de cartas originais)
function allNumbered(game) {
  const m = new Map();
  Object.keys(BASE_CARDS).forEach(id => m.set(id, { id, collection: BASE_COL, num: baseNum(id) }));
  if (typeof OFFICIAL !== 'undefined') OFFICIAL.forEach((r, id) => { const x = fixNum({ id, collection: r.def.collection, num: r.def.num, look: r.def.look }); m.set(id, { id, collection: colOf(x), num: +x.num || 0 }); });
  CUSTOM.forEach(d => { if (!(game && BASE_CARDS[d.id])) m.set(d.id, { id: d.id, collection: colOf(d), num: +d.num || 0 }); });
  return [...m.values()];
}
// próximo número livre da coleção
const nextNum = (col, except) => allNumbered().filter(x => x.collection === col && x.id !== except).reduce((v, x) => Math.max(v, x.num), 0) + 1;
function setInfoOf(d, game) {
  const col = colOf(d), others = allNumbered(game).filter(x => x.collection === col && x.id !== d.id);
  const num = +d.num > 0 ? +d.num : nextNum(col, d.id), pad = n => String(n).padStart(3, '0');
  const total = Math.max(others.length + 1, num, ...others.map(x => x.num));
  return `${pad(num)}/${pad(total)} • PT • ${packCode(d.pack)}`;
}
// atualiza o número no rodapé de todas as cartas do jogo (depois de salvar, publicar ou baixar as cartas oficiais)
function renumberCards() {
  const m = new Map(allNumbered(true).map(x => [x.id, x]));
  CARDS.forEach(c => { const x = m.get(c.id); if (x && c.studio) c.studio.setInfo = setInfoOf({ ...x, pack: c.pack }, true); });
}

/* ---------------- carta nova a partir de um desenho (ex.: arquivo do CardStudio) ---------------- */
function defFromLook(look, id, collection) {
  const d = { id: id || newCardId(), kind: 'criatura', look, collection: collection || 'Coleção Principal',
    range: /warrior|fighter|knight|beast|guerreir|cavaleir|lutador|vanguard|furtiv/i.test((look && look.cardClass) || '') ? 'melee' : 'ranged',
    rarity: 1, pack: 'todos', effect: 'draw', review: true, updatedAt: new Date().toISOString() };
  return normalizeDef(d);
}
// carta nova a partir de uma carta de teste (o "Começar de um modelo" do Editor)
function defFromCard(c, id) {
  const d = { id: id || newCardId(), kind: ['criatura', 'terreno', 'historia'].includes(c.kind) ? c.kind : 'item', ter: c.kind === 'terreno' ? { ...(c.aura || {}) } : undefined, hist: c.kind === 'historia' ? (c.sub === 'conto' ? { sub: 'conto', req: c.req } : { sub: 'missao', mis: c.mis, rew: c.rew }) : undefined, look: lookFromCard(c, 1, 1), collection: BASE_CARDS[id] ? BASE_COL : DEF_COL,
    rarity: c.rarity || 1, pack: 'todos', effect: c.effect || 'draw', effN: c.n, effT: c.t || undefined, ...((c.kind === 'item' || c.sub === 'conto') && !c.effect && c.use ? { use: useFromCard(c.use) } : {}), ...(c.equip ? { slot: c.equip.slot } : {}),
    abil: (c.attacks || []).map(abilFromAtk), pass: (c.equip ? c.equip.pass : c.passives || []).map(p => ({ k: p.k, n: p.n, name: p.name || '' })),
    review: false, updatedAt: new Date().toISOString() };
  return normalizeDef(d);
}

// carta original (data.js) pronta para editar: a versão publicada, se houver, ou a de fábrica
function baseDef(id, factory) {
  const o = !factory && typeof OFFICIAL !== 'undefined' && OFFICIAL.get(id);
  const d = o ? normalizeDef(JSON.parse(JSON.stringify(o.def))) : defFromCard(BASE_CARDS[id], id);
  d.id = id; d.review = false;
  if (!o) d.pack = BASE_CARDS[id].pack || 'todos';
  fixNum(d);
  d.look.setInfo = setInfoOf(d);
  return d;
}

/* ---------------- migração das versões anteriores ----------------
   v1 = Oficina + CardStudio separado (cs_cards). v2 = desenho dentro da carta, habilidades escritas no texto.
   v3 = habilidades e itens em campos, texto gerado. v4 = habilidades de Ataque ou Suporte (sem a área "sem alvo").
   v5 = Vida em torno de 50, sem PA, punhos, Ações e carta ex; passivas (ver normalizeDef em js/cards-core.js).
   Depois, ainda na v5, o alcance saiu da carta (d.range) e foi para cada habilidade (abil[i].range). */
// o que importa para comparar a carta local com a publicada (usado no Editor). A numeração do rodapé é calculada, não entra.
const pubKey = d => { const { setInfo, ...look } = d.look || {};
  return JSON.stringify({ kind: d.kind, look, abil: d.abil, pass: d.pass, effect: d.effect, effN: d.effN, effT: d.effT, ...(d.use ? { use: d.use } : {}), ...(d.slot ? { slot: d.slot } : {}), ...(d.ter ? { ter: d.ter } : {}), ...(d.hist ? { hist: d.hist } : {}), ...(d.kind === 'criatura' ? starKey(d) : {}), rarity: d.rarity, pack: d.pack, collection: colOf(d), num: +d.num || 0 }); };
// estrelas, pé e evolução só entram na comparação quando não são o padrão (1 estrela, pé 1): as cartas de antes não ficam "alteradas"
const starKey = d => ({ ...(starOf(d) > 1 ? { star: starOf(d) } : {}), ...(movOf(d) > 1 ? { mov: movOf(d) } : {}), ...(d.evo ? { evo: d.evo } : {}) });
// compara duas marcas sem depender da ordem dos campos (o servidor reordena os campos da carta)
const sortedKeys = v => Array.isArray(v) ? v.map(sortedKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sortedKeys(v[k])])) : v;
const samePubKey = (a, b) => a === b || (!!a && !!b && JSON.stringify(sortedKeys(JSON.parse(a))) === JSON.stringify(sortedKeys(JSON.parse(b))));
// a mesma comparação quando o alcance era da carta (para uma carta publicada não aparecer como alterada só por ter sido convertida)
const pubKeyRange = d => { const { setInfo, ...look } = d.look || {};
  return JSON.stringify({ kind: d.kind, look, abil: d.abil, pass: d.pass, effect: d.effect, effN: d.effN, effT: d.effT, ...(d.use ? { use: d.use } : {}), range: d.range, rarity: d.rarity, pack: d.pack, collection: colOf(d), num: +d.num || 0 }); };
// a mesma comparação antes da numeração fixa
const pubKeyV5 = d => JSON.stringify({ kind: d.kind, look: d.look, abil: d.abil, pass: d.pass, effect: d.effect, effN: d.effN, effT: d.effT, range: d.range, rarity: d.rarity, pack: d.pack });
// a mesma comparação até a v4 (para uma carta publicada não aparecer como alterada só por ter sido convertida)
const pubKeyV4 = d => JSON.stringify({ kind: d.kind, look: d.look, abil: d.abil, effect: d.effect, effN: d.effN, range: d.range, rarity: d.rarity, pack: d.pack, ex: d.ex });
function migrateCustom() {
  let studioLib = [];
  try { studioLib = JSON.parse(localStorage.getItem('cs_cards') || '[]'); } catch (e) {}
  if (!Array.isArray(studioLib)) studioLib = [];
  const srcs = new Set(CUSTOM.map(d => d.src).filter(Boolean));
  let changed = false;
  // o texto da carta é sempre gerado de novo ao abrir (assim pega mudanças no jeito de escrever)
  CUSTOM = CUSTOM.map(d => {
    if (d.v === 5 && !('range' in d)) return syncLook(d);
    if (d.v === 5) { changed = true; const same = d.pubKey && d.pubKey === pubKeyRange(d); normalizeDef(d); if (same) d.pubKey = pubKey(d); return d; }
    changed = true;
    if (d.v < 2 || d.v == null) return migrateDef(d, studioLib);
    const same = d.v === 4 && d.pubKey && d.pubKey === pubKeyV4(d);
    normalizeDef(d);
    if (same) d.pubKey = pubKey(d);
    return d;
  });
  // numeração fixa: as cartas sem número ficam com o que o Editor já mostrava (publicadas continuam "Publicadas")
  const pos = {};
  CUSTOM.forEach(d => {
    const p = BASE_CARDS[d.id] ? 0 : (pos[colOf(d)] = (pos[colOf(d)] || 0) + 1);
    if (+d.num > 0) return;
    const same = d.pubKey && d.pubKey === pubKeyV5(d);
    fixNum(d, p); if (same) d.pubKey = pubKey(d); changed = true;
  });
  // cartas que estavam só na Biblioteca do CardStudio antigo
  studioLib.forEach(it => {
    if (!it || !it.data || srcs.has(it.id) || CUSTOM.some(d => d.id === it.id)) return;
    const n = defFromLook(it.data, null, it.collection); n.srcId = it.id || null; CUSTOM.push(n); changed = true;
  });
  if (changed) {
    try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(CUSTOM)); localStorage.removeItem('cs_cards'); localStorage.removeItem('cs_collections'); } catch (e) {}
  }
}
// uma carta do formato v1 (Oficina) -> formato atual
function migrateDef(d, studioLib = []) {
  const live = d.src && studioLib.find(x => x.id === d.src);
  let look = live ? live.data : d.studio;
  const attacks = d.attacks || [];
  if (look) look = { ...look, cardTitle: d.name || look.cardTitle, inkCost: String(d.hp ?? look.inkCost), loreCount: +(d.pa ?? look.loreCount),
    diceStat1Val: String(d.act ?? look.diceStat1Val), diceStat2Val: String(d.react ?? look.diceStat2Val) };
  else look = { activeInks: [INK_OF_TYPE[d.type] || 'steel'], cardTitle: d.name || 'Sem nome',
    cardClass: [d.race || '', d.cls || '', TYPES[typeKey(d.type)].n].join(' • '),
    hp: String(d.hp || 10), acts: +d.pa || 1, act: String(d.act || 0), react: String(d.react || 0), artSrc: d.art || '', chkArtist: false };
  const n = { id: d.id, kind: d.kind || 'criatura', look, collection: (live && live.collection) || 'Coleção Principal',
    range: d.range || 'ranged', rarity: +d.rarity || 1, pack: d.pack || 'todos', effect: d.effect || 'draw2',
    abil: attacks.map(a => ({ ...newAbility(), name: a.name || 'Habilidade', lvl: Math.min(3, Math.max(1, +a.lvl || +a.pa || 1)), area: a.area || 'single',
      dmg: +a.dmg || 0, ...Object.fromEntries(FX_KEYS.filter(k => a[k] != null).map(k => [k, a[k]])) })),
    elem: d.type && typeKey(d.type), review: !!d.review, updatedAt: new Date().toISOString(), srcId: d.src || null };
  return normalizeDef(n);
}
/* ---------------- código (id) das cartas ----------------
   O servidor só publica cartas do Editor com código "u_" + 4 a 40 letras minúsculas ou números (sem "_").
   cleanCardId conserta um código fora disso sempre do mesmo jeito: importar de novo atualiza a mesma carta,
   e a coleção, as favoritas e os baralhos salvos (também os da nuvem) acham a carta pelo código novo (fixSaveIds). */
const okCardId = id => /^u_[a-z0-9]{4,40}$/.test(String(id || ''));
function cleanCardId(id) {
  let x = String(id || '').replace(/^u_/, '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 40);
  while (x.length < 4) x += '0';
  return 'u_' + x;
}
// rascunhos com código que o servidor recusa (feitos antes desta regra) ganham um código válido
function fixCustomIds() {
  let n = 0;
  CUSTOM.forEach(d => {
    if (!d || !d.id || okCardId(d.id) || !/^u_/.test(d.id)) return;
    const id = cleanCardId(d.id);
    if (CUSTOM.some(x => x !== d && x.id === id)) return;   // já existe uma carta com esse código: fica como está
    d.id = id; n++;
  });
  if (n) { try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(CUSTOM)); } catch (e) {} }
}
// save do jogador (deste aparelho ou da nuvem): troca os códigos antigos pelos novos
function fixSaveIds(st) {
  const fix = id => (typeof id === 'string' && /^u_/.test(id) && !okCardId(id) ? cleanCardId(id) : id);
  ['collection', 'favs', 'newCards'].forEach(k => {
    const o = st[k]; if (!o || typeof o !== 'object') return;
    Object.keys(o).forEach(id => { const n = fix(id); if (n === id) return;
      o[n] = typeof o[id] === 'number' ? Math.max(o[n] || 0, o[id]) : (o[n] || o[id]); delete o[id]; });
  });
  (st.decks || []).forEach(dk => { if (Array.isArray(dk.ids)) dk.ids = dk.ids.map(fix); });
  return st;
}
migrateCustom();
fixCustomIds();

// rascunhos de cartas originais ficam só no Editor: no jogo elas só mudam depois de publicadas
CUSTOM.forEach(d => { if (!BASE_CARDS[d.id]) CARDS.push(customToCard(d)); });
renumberCards();

const saveCustom = () => {
  try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(CUSTOM)); return true; }
  catch (e) { if (typeof toast === 'function') toast('Sem espaço no navegador para salvar.'); return false; }
};

/* prepara tudo antes da primeira tela: carrega as artes e move as antigas (data URL) para o IndexedDB */
async function appReady() {
  try {
    await artLoadAll();
    let moved = false;
    for (const d of CUSTOM) {
      const src = d.look && d.look.artSrc;
      if (src && src.startsWith('data:')) { d.look.artSrc = await artPutDataURL(src); moved = true; }
    }
    if (moved) saveCustom();
  } catch (e) { /* sem IndexedDB: as artes continuam como data URL */ }
  if (typeof S !== 'undefined') { CUSTOM.forEach(d => { if (!BASE_CARDS[d.id] && CARD[d.id] && !S.collection[d.id]) S.collection[d.id] = 2; }); save(); }
}
