/* =========================================================
   CARTAS CRIADAS NO EDITOR
   Cada carta guarda o DESENHO (`look`, os mesmos campos do CardStudio) e o que só
   existe no jogo (alcance, pacote, efeitos das habilidades…). Tipos: Personagem ou Item (utilizável).
   Os números de jogo saem do desenho: PV, PA, punhos, Raça • Classe • Elemento e as
   habilidades escritas no texto de regras. Tudo fica no navegador; as artes ficam no
   IndexedDB (cabe muito mais que no localStorage).
   ========================================================= */
const CUSTOM_KEY = 'arcanum-custom-v1';
let CUSTOM = [];
try { CUSTOM = JSON.parse(localStorage.getItem(CUSTOM_KEY) || '[]'); } catch (e) { CUSTOM = []; }
if (!Array.isArray(CUSTOM)) CUSTOM = [];

const nrm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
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

/* ---------------- desenho padrão ----------------
   O desenho (`look`) guarda o que aparece na carta: o hexágono é a Vida (hp), as estrelas são as Ações (acts)
   e os punhos são ✊ Ação (act) e ✋ Reação (react). `char` = personagem (mostra Vida, Ações e punhos). */
const INK_OF_TYPE = { fogo: 'ruby', ar: 'sapphire', eletricidade: 'amber', agua: 'sapphire', planta: 'emerald', terra: 'steel', vazio: 'amethyst', neutro: 'steel' };
const LEVEL_INK = { 1: 'emerald', 2: 'amber', 3: 'ruby' };
const AREA_TAG = { single: 'alvo', line: 'coluna', front: 'fileira', all: 'todos', none: 'alvo' };
const RARITY_LOOK = { 1: 'triangle-bronze', 2: 'diamond-silver', 3: 'pentagon-gold', 4: 'hexagon-rainbow' };
function defaultLook() {
  return {
    activeInks: ['ruby'], borderStyle: 'default', cardTitle: 'NOVA CARTA', cardSubtitle: '', cardClass: '',
    char: true, hp: '10', acts: 1, act: '1', react: '1', rulesText: '', flavorText: '', artistName: '', setInfo: '',
    rarityType: RARITY_LOOK[1], artSrc: '', artZoom: 100, artX: 0, artY: 0,
    chkSubtitle: true, chkFlavor: true, chkArtist: true, chkArt: true,
  };
}
// desenhos do CardStudio e das versões anteriores -> campos atuais (o que o jogo não usa sai)
const LOOK_OLD = ['inkCost', 'loreCount', 'diceStat1', 'diceStat1Val', 'diceStat2', 'diceStat2Val', 'statMove', 'locationPlusGrid', 'cardLayout',
  'inkable', 'chkCostType', 'chkCost', 'chkLore', 'chkDice1', 'chkDice2', 'chkMove', 'chkGrid', 'chkRules', 'chkClass', 'chkTitle', 'chkSet', 'chkRarity', 'chkBorder'];
function normalizeLook(look) {
  const L = { ...defaultLook(), ...(look || {}) };
  if ('inkCost' in L) L.hp = String(L.inkCost);
  if ('loreCount' in L) L.acts = +L.loreCount || 1;
  if ('diceStat1Val' in L) L.act = String(L.diceStat1Val);
  if ('diceStat2Val' in L) L.react = String(L.diceStat2Val);
  LOOK_OLD.forEach(k => delete L[k]);
  if (!Array.isArray(L.activeInks) || !L.activeInks.length) L.activeInks = ['steel'];
  return L;
}

/* ---------------- Raça • Classe • Elemento ---------------- */
const CLASS_TYPE = [[/fire|fogo|flame|chama/i, 'fogo'], [/eletric|electric|storm|thunder|raio|trov/i, 'eletricidade'], [/water|agua|água|sea|mar\b|ocean/i, 'agua'],
  [/nature|plant|planta|forest|floresta/i, 'planta'], [/earth|terra|stone|pedra|rocha|luta/i, 'terra'], [/void|vazio|shadow|dark|sombra|trevas/i, 'vazio'],
  [/\bair\b|\bar\b|wind|vento|psychic|ps[ií]q/i, 'ar'], [/neutr/i, 'neutro']];
function parseClass(cls) {
  const clean = String(cls || '').replace(/\{[^}]*\}/g, '').trim();
  const [race = '', klass = '', elem = ''] = clean.split(/\s*[•·|\/]\s*/);
  const type = (CLASS_TYPE.find(([re]) => re.test(elem)) || CLASS_TYPE.find(([re]) => re.test(clean)) || [])[1] || 'neutro';
  return { race: race.trim(), cls: klass.trim(), elemText: elem.trim(), type,
    raceKey: axisKey(RACES, race), clsKey: axisKey(CLASSES, klass) };
}

/* ---------------- habilidades ----------------
   Cada habilidade é guardada em campos (def.abil) e o texto da carta é gerado a partir deles,
   então o que está escrito é sempre o que acontece no jogo. */
const INK_LEVEL = Object.fromEntries(Object.entries(LEVELS).map(([k, l]) => [l.n.toLowerCase(), +k]));
const FX_KEYS = ['hit', 'hitT', 'self', 'selfT', 'allies', 'alliesT', 'heal', 'healAll', 'coin', 'aid', 'aidT', 'mend'];
// ataque: hit (no alvo), self e heal (em quem usa) · suporte: aid (efeito positivo) e mend (cura) nos aliados da área
const noFx = () => ({ hit: '', hitT: 2, self: '', selfT: 1, allies: '', alliesT: 1, heal: 0, healAll: 0, coin: false, aid: '', aidT: 2, mend: 0 });
const newAbility = () => ({ name: 'Habilidade', kind: 'attack', lvl: 1, area: 'single', dmg: 2, plus: false, ...noFx(), note: '' });
// habilidades antigas "de suporte" (área sem alvo) viram Suporte com área: em si mesmo = alvo único, aliados = todos
function normalizeAbil(a) {
  a = { ...noFx(), note: '', plus: false, ...a };
  if (a.area === 'none') {
    a.kind = 'support';
    a.area = a.allies || +a.healAll ? 'all' : 'single';
    if (!a.aid) { a.aid = a.allies || a.self || ''; a.aidT = a.allies ? a.alliesT : a.selfT; }
    if (!+a.mend) a.mend = +a.healAll || +a.heal || 0;
    Object.assign(a, { self: '', allies: '', heal: 0, healAll: 0, hit: '', dmg: 0, plus: false });
  }
  if (a.kind !== 'support') a.kind = 'attack';
  if (!AREAS[a.area] || a.area === 'none') a.area = 'single';
  return a;
}
function abilFx(a) {
  const fx = {};
  if (a.kind === 'support') {
    if (a.aid) fx.aid = [a.aid, +a.aidT || 1];
    if (+a.mend) fx.mend = +a.mend;
    if (a.coin) fx.coin = true;
    return fx;
  }
  if (a.hit) fx.hit = [a.hit, +a.hitT || 1];
  if (a.self) fx.self = [a.self, +a.selfT || 1];
  if (a.allies) fx.allies = [a.allies, +a.alliesT || 1];
  if (+a.heal) fx.heal = +a.heal;
  if (+a.healAll) fx.healAll = +a.healAll;
  if (a.coin) fx.coin = true;
  return fx;
}
// efeitos do jogo ({hit:[…]}) -> campos do editor
const flatFx = fx => ({ ...noFx(), hit: fx.hit ? fx.hit[0] : '', hitT: fx.hit ? fx.hit[1] : 2, self: fx.self ? fx.self[0] : '', selfT: fx.self ? fx.self[1] : 1,
  allies: fx.allies ? fx.allies[0] : '', alliesT: fx.allies ? fx.allies[1] : 1, heal: fx.heal || 0, healAll: fx.healAll || 0, coin: !!fx.coin,
  aid: fx.aid ? fx.aid[0] : '', aidT: fx.aid ? fx.aid[1] : 2, mend: fx.mend || 0 });
// habilidade de uma carta do jogo -> campos do editor
const abilFromAtk = a => normalizeAbil({ name: a.name, kind: a.support ? 'support' : 'attack', lvl: a.lvl, area: a.area, dmg: a.dmg, plus: false, ...flatFx(a.fx), note: '' });
// linha do texto da carta: "[{alvo emerald}Nome] {punho} +2 de dano. Deixa o alvo Queimado (2 turnos)."
function abilityLine(a) {
  const ink = LEVEL_INK[a.lvl] || 'emerald', dmg = +a.dmg || 0, parts = [], sup = a.kind === 'support';
  const tag = a.area === 'none' ? `{${ink}}` : `{${AREA_TAG[a.area] || 'alvo'} ${ink}}`;
  if (!sup && a.area !== 'none') { if (a.plus) parts.push(`{punho}${dmg ? ' +' + dmg : ''}.`); else if (dmg) parts.push(`${dmg} de dano.`); }
  const t = fxText(a.area, abilFx(a), sup); if (t) parts.push(t);
  if (String(a.note || '').trim()) parts.push(String(a.note).trim());
  return `[${tag}${String(a.name || 'Habilidade').trim() || 'Habilidade'}] ${parts.join(' ')}`.trim();
}
// só para cartas antigas, que tinham as habilidades escritas à mão: "[{alvo emerald}Nome] 6 de dano…"
function parseAbility(line) {
  const m = line.match(/^\s*\[\{\s*([^\s}]*)\s*([^}]*)\}\s*([^\]]*)\]\s*(.*)$/) || line.match(/^\s*\[([^\]]*)\]\s*(.*)$/);
  if (!m) return null;
  const [tag, color, name, text] = m.length === 5 ? [m[1], m[2], m[3], m[4]] : ['', '', m[1], m[2]];
  const t = nrm(text), tg = nrm(tag), a = { name: name.trim(), ...noFx(), note: '' };
  a.area = /colun|fila/.test(tg) ? 'line' : /fileir|linha|frente/.test(tg) ? 'front' : /todos|tudo|area/.test(tg) ? 'all' : 'single';
  const dm = t.match(/(\+\s*)?(\d+)\s*(de\s*)?dano/);
  a.dmg = dm ? +dm[2] : 0;
  a.plus = !!(dm && dm[1]);
  a.lvl = INK_LEVEL[nrm(color)] || INK_LEVEL[tg] || 1;
  if (/chama|queim/.test(t)) a.hit = 'queimado';
  else if (/venen/.test(t)) a.hit = 'veneno';
  else if (/atordo|paralis/.test(t)) { a.hit = 'atordoado'; a.hitT = 1; }
  else if (/enfraquec/.test(t)) a.hit = 'fraco';
  else if (/expost|vulner/.test(t)) a.hit = 'exposto';
  if (/recupera|cura/.test(t)) { const hv = +((t.match(/(\d+)\s*(de\s*)?(pv|vida)/) || [])[1] || 2); if (/todos|aliad/.test(t)) a.healAll = hv; else a.heal = hv; }
  if (/bloqueia|escudo|protege|defesa/.test(t)) { if (a.area === 'single' && !/aliad|todos/.test(t)) a.self = 'escudo'; else a.allies = 'escudo'; }
  if (/furia|fortalec/.test(t)) a.self = 'furia';
  if (/regener/.test(t)) a.allies = 'regen';
  if (/moeda/.test(t)) a.coin = true;
  if (!a.dmg && !a.plus && !a.hit) a.area = 'none';
  return a;
}

/* ---------------- carta do editor (def) ----------------
   def = { id, kind: 'criatura'|'item', look, abil: [...], effect, effN, range, rarity, pack, collection, ex } */
function normalizeDef(d) {
  d.look = normalizeLook(d.look);
  d.kind = d.kind === 'item' || d.kind === 'apoiador' ? 'item' : 'criatura';
  // Elemento/Raça/Classe que antes eram escolhidos fora do texto passam para o texto da carta
  if (d.elem || d.raceK || d.clsK) {
    const parts = String(d.look.cardClass || '').split(/\s*•\s*/); while (parts.length < 3) parts.push('');
    if (RACES[d.raceK]) parts[0] = RACES[d.raceK];
    if (CLASSES[d.clsK]) parts[1] = CLASSES[d.clsK];
    if (d.elem && TYPES[typeKey(d.elem)]) parts[2] = TYPES[typeKey(d.elem)].n;
    d.look.cardClass = parts.join(' • ');
  }
  delete d.elem; delete d.raceK; delete d.clsK;
  if (!Array.isArray(d.abil)) d.abil = String(d.look.rulesText || '').split(/\n+/).map(parseAbility).filter(Boolean).map(a => {
    const o = d.fx && d.fx[nrm(a.name)];
    return o ? { ...a, ...Object.fromEntries(FX_KEYS.filter(k => k in o).map(k => [k, o[k]])) } : a;
  });
  delete d.fx;
  d.abil = d.abil.map(normalizeAbil);
  const old = ITEM_LEGACY[d.effect]; if (old) { d.effect = old[0]; d.effN = old[1]; }
  if (!ITEM_FX[d.effect]) d.effect = 'draw';
  if (d.effN == null || d.effN === '') d.effN = ITEM_FX[d.effect].def || 0;
  d.rarity = Math.min(4, Math.max(1, +d.rarity || 1));
  d.range = d.range === 'melee' ? 'melee' : 'ranged';
  d.pack = d.pack || 'todos';
  d.v = 4;
  return syncLook(d);
}
// o que o desenho mostra e vem de outro lugar: texto das regras, raridade e se é personagem
function syncLook(d) {
  const L = d.look, cr = d.kind === 'criatura';
  L.char = cr;
  L.rulesText = cr ? d.abil.map(abilityLine).join('\n') : itemText(d.effect, d.effN);
  L.rarityType = RARITY_LOOK[d.rarity] || RARITY_LOOK[1];
  return d;
}
// numeração automática dentro da coleção: "003/012 • PT • A1"
function setInfoOf(d) {
  const col = d.collection || 'Coleção Principal', list = CUSTOM.filter(x => (x.collection || 'Coleção Principal') === col);
  let i = list.findIndex(x => x.id === d.id); const total = list.length + (i < 0 ? 1 : 0); if (i < 0) i = total - 1;
  const pack = PACKS.find(p => p.id === d.pack), pad = n => String(n).padStart(3, '0');
  return `${pad(i + 1)}/${pad(total)} • PT • ${pack ? pack.code : 'A1'}`;
}
// tudo o que o jogo precisa saber de uma carta
function cardInfo(d) {
  const L = d.look, pc = parseClass(L.cardClass);
  return {
    name: String(L.cardTitle || 'Sem nome').trim() || 'Sem nome',
    hp: Math.max(1, parseInt(L.hp) || 1), pa: Math.max(1, +L.acts || 1),
    act: Math.max(0, parseInt(L.act) || 0), react: Math.max(0, parseInt(L.react) || 0),
    race: pc.raceKey, cls: pc.clsKey, type: pc.type, abilities: d.abil || [],
  };
}

/* ---------------- carta do jogo ---------------- */
function customToCard(d) {
  const I = cardInfo(d), cr = d.kind === 'criatura';
  const studio = { ...d.look, cardClass: cr ? d.look.cardClass : 'Utilizável', setInfo: setInfoOf(d) };
  const base = { id: d.id, name: I.name, rarity: +d.rarity || 1, pack: d.pack || 'todos', img: null, custom: true, studio, studioOv: null };
  if (!cr) return { ...base, kind: 'item', effect: d.effect, n: +d.effN || 0, text: itemText(d.effect, d.effN) };
  return { ...base, kind: 'criatura', type: I.type,
    hp: I.hp, range: d.range === 'melee' ? 'melee' : 'ranged', weak: null, ex: !!d.ex,
    acts: I.pa, act: I.act, react: I.react, race: I.race, cls: I.cls,
    attacks: I.abilities.map(a => {
      // o nível da habilidade (cor) é o seu custo em PA do jogador
      const sup = a.kind === 'support', area = AREAS[a.area] ? a.area : 'single';
      const dmg = sup || area === 'none' ? 0 : Math.max(0, (+a.dmg || 0) + (a.plus ? I.act : 0));
      return { ...A(a.name || 'Habilidade', a.lvl, dmg, area, abilFx(a), sup), lvl: a.lvl, plus: a.plus ? +a.dmg : null };
    }) };
}

/* ---------------- carta nova a partir de um desenho (ex.: arquivo do CardStudio) ---------------- */
function defFromLook(look, id, collection) {
  const d = { id: id || newCardId(), kind: 'criatura', look, collection: collection || 'Coleção Principal',
    range: /warrior|fighter|knight|beast|guerreir|cavaleir|lutador|vanguard|furtiv/i.test((look && look.cardClass) || '') ? 'melee' : 'ranged',
    rarity: 1, ex: false, pack: 'todos', effect: 'draw', review: true, updatedAt: new Date().toISOString() };
  return normalizeDef(d);
}
// carta nova a partir de uma carta de teste (o "Começar de um modelo" do Editor)
function defFromCard(c, id) {
  const d = { id: id || newCardId(), kind: c.kind === 'criatura' ? 'criatura' : 'item', look: lookFromCard(c, 1, 1), collection: 'Coleção Principal',
    range: c.range || 'ranged', rarity: c.rarity || 1, ex: !!c.ex, pack: 'todos', effect: c.effect || 'draw', effN: c.n,
    abil: (c.attacks || []).map(abilFromAtk),
    review: false, updatedAt: new Date().toISOString() };
  return normalizeDef(d);
}

/* ---------------- migração das versões anteriores ----------------
   v1 = Oficina + CardStudio separado (cs_cards). v2 = desenho dentro da carta, habilidades escritas no texto.
   v3 = habilidades e itens em campos, texto gerado. v4 = habilidades de Ataque ou Suporte (sem a área "sem alvo"). */
function migrateCustom() {
  let studioLib = [];
  try { studioLib = JSON.parse(localStorage.getItem('cs_cards') || '[]'); } catch (e) {}
  if (!Array.isArray(studioLib)) studioLib = [];
  const srcs = new Set(CUSTOM.map(d => d.src).filter(Boolean));
  let changed = false;
  // o texto da carta é sempre gerado de novo ao abrir (assim pega mudanças no jeito de escrever)
  CUSTOM = CUSTOM.map(d => { if (d.v === 4) return syncLook(d); changed = true; return d.v >= 2 ? normalizeDef(d) : migrateDef(d, studioLib); });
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
    range: d.range || 'ranged', rarity: +d.rarity || 1, ex: !!d.ex, pack: d.pack || 'todos', effect: d.effect || 'draw2',
    abil: attacks.map(a => ({ ...newAbility(), name: a.name || 'Habilidade', lvl: Math.min(3, Math.max(1, +a.lvl || +a.pa || 1)), area: a.area || 'single',
      dmg: +a.dmg || 0, ...Object.fromEntries(FX_KEYS.filter(k => a[k] != null).map(k => [k, a[k]])) })),
    elem: d.type && typeKey(d.type), review: !!d.review, updatedAt: new Date().toISOString(), srcId: d.src || null };
  return normalizeDef(n);
}
migrateCustom();

/* ---------------- cartas de teste no modelo do Editor ----------------
   As cartas de data.js ganham o mesmo desenho das cartas do Editor.
   Como no Editor, o custo em PA de cada habilidade é o seu nível (tinta): Emerald 1, Amber 2, Ruby 3. */
function lookFromCard(c, num, total) {
  const cr = c.kind === 'criatura', pack = PACKS.find(p => p.id === c.pack);
  return { ...defaultLook(),
    activeInks: [cr ? INK_OF_TYPE[c.type] || 'steel' : 'steel'], borderStyle: c.ex ? 'gold' : 'default',
    cardTitle: c.name, cardSubtitle: cr ? (c.ex ? 'ex' : 'Personagem') : 'Item',
    cardClass: cr ? [RACES[c.race], CLASSES[c.cls], TYPES[c.type].n].join(' • ') : 'Utilizável',
    char: cr, hp: String(c.hp || ''), acts: c.acts || 1, act: String(c.act || 0), react: String(c.react || 0),
    rulesText: cr ? c.attacks.map(a => abilityLine(abilFromAtk(a))).join('\n') : c.text,
    setInfo: `${String(num).padStart(3, '0')}/${total} • PT • ${pack ? pack.code : 'A1'}`,
    rarityType: RARITY_LOOK[c.rarity] || RARITY_LOOK[1], chkFlavor: false, chkArtist: false };
}
CARDS.forEach((c, i, all) => {
  if (c.kind === 'criatura') c.attacks.forEach(a => { a.lvl = Math.min(3, Math.max(1, a.pa)); a.pa = a.lvl; });
  c.studio = lookFromCard(c, i + 1, all.length); c.studioOv = null;
});

CUSTOM.forEach(d => CARDS.push(customToCard(d)));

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
  if (typeof S !== 'undefined') { CUSTOM.forEach(d => { if (CARD[d.id] && !S.collection[d.id]) S.collection[d.id] = 2; }); save(); }
}
