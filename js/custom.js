/* =========================================================
   CARTAS CRIADAS NO EDITOR
   Cada carta guarda o DESENHO (`look`, os mesmos campos do CardStudio) e o que só
   existe no jogo (alcance, pacote, efeitos das habilidades…). Tipos: Personagem ou Item (utilizável).
   Os números de jogo saem do desenho: PV, Raça • Classe • Elemento, passivas e as
   habilidades escritas no texto de regras. Tudo fica no navegador; as artes ficam no
   IndexedDB (cabe muito mais que no localStorage).
   ========================================================= */
const CUSTOM_KEY = 'arcanum-custom-v1';
let CUSTOM = [];
try { CUSTOM = JSON.parse(localStorage.getItem(CUSTOM_KEY) || '[]'); } catch (e) { CUSTOM = []; }
if (!Array.isArray(CUSTOM)) CUSTOM = [];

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

function setInfoOf(d) {
  if (BASE_CARDS[d.id]) {   // carta original: mantém o número dela
    const p = PACKS.find(x => x.id === d.pack);
    return `${BASE_CARDS[d.id].studio.setInfo.split(' • ')[0]} • PT • ${p ? p.code : 'A1'}`;
  }
  const col = d.collection || 'Coleção Principal', list = CUSTOM.filter(x => !BASE_CARDS[x.id] && (x.collection || 'Coleção Principal') === col);
  let i = list.findIndex(x => x.id === d.id); const total = list.length + (i < 0 ? 1 : 0); if (i < 0) i = total - 1;
  const pack = PACKS.find(p => p.id === d.pack), pad = n => String(n).padStart(3, '0');
  return `${pad(i + 1)}/${pad(total)} • PT • ${pack ? pack.code : 'A1'}`;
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
  const d = { id: id || newCardId(), kind: c.kind === 'criatura' ? 'criatura' : 'item', look: lookFromCard(c, 1, 1), collection: 'Coleção Principal',
    range: c.range || 'ranged', rarity: c.rarity || 1, pack: 'todos', effect: c.effect || 'draw', effN: c.n, effT: c.t || undefined,
    abil: (c.attacks || []).map(abilFromAtk), pass: (c.passives || []).map(p => ({ k: p.k, n: p.n, name: p.name === (PASSIVES[p.k] || {}).n ? '' : p.name })),
    review: false, updatedAt: new Date().toISOString() };
  return normalizeDef(d);
}

// carta original (data.js) pronta para editar: a versão publicada, se houver, ou a de fábrica
function baseDef(id, factory) {
  const o = !factory && typeof OFFICIAL !== 'undefined' && OFFICIAL.get(id);
  const d = o ? normalizeDef(JSON.parse(JSON.stringify(o.def))) : defFromCard(BASE_CARDS[id], id);
  d.id = id; d.review = false;
  if (!o) d.pack = BASE_CARDS[id].pack || 'todos';
  d.look.setInfo = setInfoOf(d);
  return d;
}

/* ---------------- migração das versões anteriores ----------------
   v1 = Oficina + CardStudio separado (cs_cards). v2 = desenho dentro da carta, habilidades escritas no texto.
   v3 = habilidades e itens em campos, texto gerado. v4 = habilidades de Ataque ou Suporte (sem a área "sem alvo").
   v5 = Vida em torno de 50, sem PA, punhos, Ações e carta ex; passivas (ver normalizeDef em js/cards-core.js). */
// o que importa para comparar a carta local com a publicada (usado no Editor)
const pubKey = d => JSON.stringify({ kind: d.kind, look: d.look, abil: d.abil, pass: d.pass, effect: d.effect, effN: d.effN, effT: d.effT, range: d.range, rarity: d.rarity, pack: d.pack });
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
    if (d.v === 5) return syncLook(d);
    changed = true;
    if (d.v < 2 || d.v == null) return migrateDef(d, studioLib);
    const same = d.v === 4 && d.pubKey && d.pubKey === pubKeyV4(d);
    normalizeDef(d);
    if (same) d.pubKey = pubKey(d);
    return d;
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
migrateCustom();

// rascunhos de cartas originais ficam só no Editor: no jogo elas só mudam depois de publicadas
CUSTOM.forEach(d => { if (!BASE_CARDS[d.id]) CARDS.push(customToCard(d)); });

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
