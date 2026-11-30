/* =========================================================
   CARTAS CRIADAS NO EDITOR
   Cada carta guarda o DESENHO (`look`, os mesmos campos do CardStudio) e o que só
   existe no jogo (alcance, evolução, pacote, efeitos das habilidades…).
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
    const used = new Set([...CUSTOM.map(d => d.look && d.look.artSrc), ...keep].filter(s => s && s.startsWith('idb:')).map(s => s.slice(4)));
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

/* ---------------- desenho padrão ---------------- */
const INK_OF_TYPE = { fogo: 'ruby', agua: 'sapphire', planta: 'emerald', raio: 'amber', psiquico: 'amethyst', sombra: 'amethyst', luta: 'steel', neutro: 'steel' };
const LEVEL_INK = { 1: 'emerald', 2: 'amber', 3: 'ruby' };
function defaultLook() {
  return {
    activeInks: ['ruby'], cardLayout: 'standard', borderStyle: 'default', inkable: 'false',
    inkCost: '5', loreCount: 1, cardTitle: 'NOVA CARTA', cardSubtitle: '', cardClass: 'Raça • Classe • Elemento',
    diceStat1: 'hand', diceStat1Val: '1', diceStat2: 'hand', diceStat2Val: '1', statMove: '2', locationPlusGrid: '4*3',
    rulesText: '[{alvo emerald}Habilidade] 2 de dano.', flavorText: '', artistName: '', setInfo: '001/204 • PT • 1',
    rarityType: 'triangle-gold', artSrc: '', artZoom: 100, artX: 0, artY: 0,
    chkBorder: true, chkCostType: true, chkCost: true, chkLore: true, chkTitle: true, chkSubtitle: true, chkClass: true,
    chkDice1: true, chkDice2: true, chkMove: false, chkGrid: false, chkRules: true, chkFlavor: true, chkArtist: true,
    chkSet: true, chkRarity: true, chkArt: true,
  };
}

/* ---------------- leitura do desenho -> números de jogo ---------------- */
const CLASS_TYPE = [[/fire|fogo|flame|chama/i, 'fogo'], [/water|agua|água|sea|mar\b|ocean/i, 'agua'], [/nature|plant|planta|forest|floresta/i, 'planta'],
  [/storm|thunder|raio|electric|trov/i, 'raio'], [/psychic|mind|arcan|ps[ií]q/i, 'psiquico'], [/shadow|dark|sombra|undead|trevas/i, 'sombra'],
  [/warrior|fighter|luta|knight|guerreir/i, 'luta'], [/neutr/i, 'neutro']];
const INK_LEVEL = Object.fromEntries(Object.entries(LEVELS).map(([k, l]) => [l.n.toLowerCase(), +k]));
const FX_KEYS = ['hit', 'hitT', 'self', 'selfT', 'allies', 'alliesT', 'heal', 'healAll', 'coin'];
const noFx = () => ({ hit: '', hitT: 2, self: '', selfT: 1, allies: '', alliesT: 1, heal: 0, healAll: 0, coin: false });

// "[{alvo emerald}Nome] 6 de dano. Aplica Em Chamas no alvo."
function parseAbility(line) {
  const m = line.match(/^\s*\[\{\s*([^\s}]*)\s*([^}]*)\}\s*([^\]]*)\]\s*(.*)$/) || line.match(/^\s*\[([^\]]*)\]\s*(.*)$/);
  if (!m) return null;
  const [tag, color, name, text] = m.length === 5 ? [m[1], m[2], m[3], m[4]] : ['', '', m[1], m[2]];
  const t = nrm(text), tg = nrm(tag), a = { name: name.trim(), ...noFx() };
  a.area = /colun|fila/.test(tg) ? 'line' : /fileir|linha|frente/.test(tg) ? 'front' : /todos|tudo|area/.test(tg) ? 'all' : 'single';
  const dm = t.match(/(\d+)\s*(de\s*)?dano/);
  a.dmg = dm ? +dm[1] : 0;
  a.lvl = INK_LEVEL[nrm(color)] || 1;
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
  if (!a.dmg && !a.hit) a.area = 'none';
  return a;
}
function parseClass(cls) {
  const clean = String(cls || '').replace(/\{[^}]*\}/g, '').trim();
  const [race = '', klass = '', elem = ''] = clean.split(/\s*[•·|\/]\s*/);
  const type = (CLASS_TYPE.find(([re]) => re.test(elem)) || CLASS_TYPE.find(([re]) => re.test(clean)) || [])[1] || 'neutro';
  return { race: race.trim(), cls: klass.trim(), elemText: elem.trim(), type };
}
// tudo o que o jogo precisa saber de uma carta (vem do desenho + ajustes do editor)
function cardInfo(d) {
  const L = d.look || defaultLook(), pc = parseClass(L.cardClass);
  const type = TYPES[d.elem] ? d.elem : pc.type;
  const abilities = String(L.rulesText || '').split(/\n+/).map(parseAbility).filter(Boolean).map(a => {
    const o = d.fx && d.fx[nrm(a.name)];
    return o ? { ...a, ...Object.fromEntries(FX_KEYS.filter(k => k in o).map(k => [k, o[k]])) } : a;
  });
  return {
    name: String(L.cardTitle || 'Sem nome').trim() || 'Sem nome',
    hp: Math.max(1, parseInt(L.inkCost) || 1), pa: Math.max(1, +L.loreCount || 1),
    act: Math.max(0, parseInt(L.diceStat1Val) || 0), react: Math.max(0, parseInt(L.diceStat2Val) || 0),
    race: pc.race, cls: pc.cls, autoType: pc.type, type, abilities,
  };
}

/* ---------------- carta do jogo ---------------- */
function customToCard(d) {
  const I = cardInfo(d);
  const base = { id: d.id, name: I.name, rarity: +d.rarity || 1, pack: d.pack || 'todos', img: null, custom: true, studio: d.look, studioOv: null };
  if (d.kind === 'apoiador' || d.kind === 'item')
    return { ...base, kind: d.kind, effect: d.effect || 'draw2', text: TRAINER_FX[d.effect || 'draw2'] || '' };
  return { ...base, kind: 'criatura', type: I.type, stage: +d.stage || 0, evolvesFrom: +d.stage ? d.evolvesFrom || null : null,
    hp: I.hp, range: d.range === 'melee' ? 'melee' : 'ranged', weak: null, ex: !!d.ex,
    acts: I.pa, act: I.act, react: I.react, race: I.race, cls: I.cls, elem: TYPES[I.type].n,
    attacks: I.abilities.map(a => {
      const fx = {};
      if (a.hit) fx.hit = [a.hit, +a.hitT || 1];
      if (a.self) fx.self = [a.self, +a.selfT || 1];
      if (a.allies) fx.allies = [a.allies, +a.alliesT || 1];
      if (+a.heal) fx.heal = +a.heal;
      if (+a.healAll) fx.healAll = +a.healAll;
      if (a.coin) fx.coin = true;
      // o nível da habilidade (cor) é o seu custo em PA do jogador
      return { ...A(a.name || 'Habilidade', a.lvl, Math.max(0, +a.dmg || 0), AREAS[a.area] ? a.area : 'single', fx), lvl: a.lvl };
    }) };
}
const TRAINER_FX = {
  draw2: 'Compre 2 cartas.', heal50: 'Cure 5 de dano de um dos seus personagens.', heal20: 'Cure 2 de dano de um dos seus personagens.',
  buff20: 'Durante este turno, os ataques dos seus personagens causam +2 de dano.', pa2: 'Ganhe 2 PA neste turno.',
  cleanse: 'Remova todos os efeitos negativos de um dos seus personagens.', seekBasic: 'Coloque 1 personagem Básico aleatório do seu baralho na sua mão.',
};

/* ---------------- carta nova a partir de um desenho (ex.: arquivo do CardStudio) ---------------- */
function defFromLook(look, id, collection) {
  const L = { ...defaultLook(), ...look, inkable: 'false' };
  return { v: 2, id: id || newCardId(), kind: 'criatura', look: L, collection: collection || 'Coleção Principal', elem: '',
    range: /warrior|fighter|knight|beast|guerreir|cavaleir|lutador/i.test(L.cardClass || '') ? 'melee' : 'ranged',
    stage: 0, evolvesFrom: '', rarity: 1, ex: false, pack: 'todos', effect: 'draw2', fx: {}, review: true, updatedAt: new Date().toISOString() };
}

/* ---------------- migração das versões anteriores ----------------
   v1 = Oficina + CardStudio separado (cs_cards). Vira v2 com o desenho dentro da carta. */
function migrateCustom() {
  let studioLib = [];
  try { studioLib = JSON.parse(localStorage.getItem('cs_cards') || '[]'); } catch (e) {}
  if (!Array.isArray(studioLib)) studioLib = [];
  const srcs = new Set(CUSTOM.map(d => d.src).filter(Boolean));
  let changed = false;
  CUSTOM = CUSTOM.map(d => { if (d.v === 2) return d; changed = true; return migrateDef(d, studioLib); });
  // cartas que estavam só na Biblioteca do CardStudio antigo
  studioLib.forEach(it => {
    if (!it || !it.data || srcs.has(it.id) || CUSTOM.some(d => d.id === it.id)) return;
    const n = defFromLook(it.data, null, it.collection); n.srcId = it.id || null; CUSTOM.push(n); changed = true;
  });
  if (changed) {
    try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(CUSTOM)); localStorage.removeItem('cs_cards'); localStorage.removeItem('cs_collections'); } catch (e) {}
  }
}
// uma carta do formato antigo (Oficina) -> formato novo
function migrateDef(d, studioLib = []) {
    const live = d.src && studioLib.find(x => x.id === d.src);
    let look = live ? live.data : d.studio;
    const attacks = d.attacks || [];
    if (look) {
      // números que você tinha ajustado na Oficina passam para o desenho
      look = { ...defaultLook(), ...look, inkable: 'false', cardTitle: d.name || look.cardTitle, inkCost: String(d.hp ?? look.inkCost),
        loreCount: +(d.pa ?? look.loreCount), diceStat1Val: String(d.act ?? look.diceStat1Val), diceStat2Val: String(d.react ?? look.diceStat2Val) };
    } else {
      const areaTag = { single: 'alvo', line: 'coluna', front: 'fileira', all: 'todos', none: 'alvo' };
      look = { ...defaultLook(), activeInks: [INK_OF_TYPE[d.type] || 'steel'], cardTitle: d.name || 'Sem nome',
        cardClass: [d.race || 'Raça', d.cls || 'Classe', (TYPES[d.type] || TYPES.neutro).n].join(' • '),
        inkCost: String(d.hp || 5), loreCount: +d.pa || 1, diceStat1Val: String(d.act || 0), diceStat2Val: String(d.react || 0),
        rulesText: attacks.map(a => `[{${areaTag[a.area] || 'alvo'} ${LEVEL_INK[Math.min(3, Math.max(1, +a.lvl || +a.pa || 1))]}}${a.name || 'Habilidade'}] ${+a.dmg ? a.dmg + ' de dano.' : ''}`).join('\n'),
        artSrc: d.art || '', chkArtist: false, chkSet: false };
    }
    const fx = {};
    attacks.forEach(a => { if (a.name) fx[nrm(a.name)] = Object.fromEntries(FX_KEYS.map(k => [k, a[k] ?? noFx()[k]])); });
    const n = { v: 2, id: d.id, kind: d.kind || 'criatura', look, collection: (live && live.collection) || 'Coleção Principal',
      elem: '', range: d.range || 'ranged', stage: +d.stage || 0, evolvesFrom: d.evolvesFrom || '', rarity: +d.rarity || 1,
      ex: !!d.ex, pack: d.pack || 'todos', effect: d.effect || 'draw2', fx, review: !!d.review, updatedAt: new Date().toISOString(), srcId: d.src || null };
    if (d.type && TYPES[d.type] && parseClass(look.cardClass).type !== d.type) n.elem = d.type;
    return n;
}
migrateCustom();

// básicos primeiro, para que "evolui de" sempre aponte para uma carta já registrada
CUSTOM.slice().sort((a, b) => (+a.stage || 0) - (+b.stage || 0)).forEach(d => {
  const c = customToCard(d);
  if (c.kind === 'criatura' && c.evolvesFrom && !CARDS.some(x => x.id === c.evolvesFrom)) { c.stage = 0; c.evolvesFrom = null; }
  CARDS.push(c);
});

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
