/* =========================================================
   EDITOR DE CARTAS (contas de desenvolvedor)
   Um só lugar para DESENHAR a carta e dizer o que ela FAZ no jogo.
   - Personagem: Vida (número), Ações (estrelas), ✊ Ação e ✋ Reação (punhos), Raça • Classe • Elemento
     e as habilidades, montadas em campos. O texto da carta é gerado a partir delas (syncLook em js/custom.js).
   - Item (carta utilizável): efeito + quantidade; o texto também é gerado.
   ========================================================= */
const ED = { def: null, isNew: false, hist: [], fut: [], lastKey: '', lastT: 0, q: '', col: '', vs: 'golem', fromDraft: false };
const ED_MAX_HIST = 30;
const DRAFT_KEY = 'arcanum-editor-draft';
const clone = o => JSON.parse(JSON.stringify(o));
const opt = (v, n, cur) => `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(n)}</option>`;
const sel = (attr, cur, pairs) => `<select class="fi" ${attr}>${pairs.map(([v, n]) => opt(v, n, cur)).join('')}</select>`;
const numIn = (attr, v, min = 0, max = 99, step = 1) => `<input class="fi" type="number" inputmode="${min < 0 ? 'text' : 'numeric'}" ${attr} value="${esc(v)}" min="${min}" max="${max}" step="${step}">`;
const txtIn = (attr, v, ph = '') => `<input class="fi" type="text" ${attr} value="${esc(v ?? '')}" placeholder="${esc(ph)}" autocomplete="off">`;
// campo com rótulo; `chk` = caixinha que mostra/esconde aquele elemento na carta
function fld(label, html, { chk, w = '' } = {}) {
  const L = ED.def.look;
  const head = chk ? `<label class="ff-ck"><input type="checkbox" data-l="${chk}" ${L[chk] ? 'checked' : ''}>${label}</label>` : `<span>${label}</span>`;
  return `<div class="ff-f ${w} ${chk && !L[chk] ? 'off' : ''}">${head}${html}</div>`;
}
const BORDERS = [['default', 'Padrão (preta)'], ['ink', 'Cor da tinta'], ['gold', 'Dourada'], ['silver', 'Prateada'], ['yellow', 'Amarela'],
  ['none', 'Sem borda'], ['extended', 'Estendida'], ['ereader', 'e-Reader'], ['holo', 'Holográfica'], ['reverse', 'Holo reversa'], ['textured', 'Texturizada'],
  ['confetti', 'Confete'], ['cracked', 'Brilho quebrado'], ['prism', 'Prismática ♢'], ['radiant', 'Radiante'], ['gallery', 'Galeria']];
const FOILS = [['', 'O da borda'], ['none', 'Sem brilho'], ['holo', 'Holográfico (na arte)'], ['reverse', 'Holo reverso (nome e texto)'], ['textured', 'Texturizado'],
  ['confetti', 'Confete'], ['cracked', 'Quebrado'], ['prism', 'Prismático'], ['radiant', 'Radiante'], ['gallery', 'Galeria'], ['gold', 'Dourado']];
/* ---------------- cor da carta: quadrados prontos + cor personalizada ---------------- */
const INK_MAX = 4;
const hexToRgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgbToHex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(+v || 0))).toString(16).padStart(2, '0')).join('');
const inkName = k => (INK_PALETTES[k] ? INK_PALETTES[k].name : (INK_PRESETS.find(([x]) => x === k) || [k, k.toUpperCase()])[1]);
function inkPickerHTML(L) {
  const act = L.activeInks, cur = ED.inkCustom || '#8844cc', rgb = hexToRgb(cur);
  const sw = k => { const p = inkPal(k), i = act.indexOf(k);
    return `<button type="button" class="isw ${i >= 0 ? 'on' : ''}" style="--ic:${p.primary};--ia:${p.accent}" data-act="edInk" data-k="${k}" title="${esc(inkName(k))}" aria-label="${esc(inkName(k))}" aria-pressed="${i >= 0}">${i >= 0 ? `<b>${act.length > 1 ? i + 1 : '✓'}</b>` : ''}</button>`; };
  const extra = [...new Set([...act.filter(isHexInk), ...(ED.inkRecent || [])])].filter(h => !INK_ORDER.includes(h));
  const chosen = act.map(k => `<span class="ink-chip"><i style="background:${inkPal(k).primary}"></i>${esc(inkName(k))}${act.length > 1 ? `<button type="button" data-act="edInkOnly" data-k="${k}" title="Deixar só esta cor">só esta</button>` : ''}</span>`).join('');
  return `<div class="ink-grid">${[...INK_ORDER, ...extra].map(sw).join('')}</div>
    <div class="ink-chosen"><small>Na carta:</small>${chosen}</div>
    <div class="ink-custom"><small>Personalizada</small>
      <div class="ic-row">
        <label class="ic-pick" style="--c:${cur}" title="Escolher no seletor de cores"><input type="color" id="inkc" value="${cur}"></label>
        <button type="button" class="ic-drop" data-act="edInkDrop" title="Conta-gotas: pegar uma cor da tela" aria-label="Conta-gotas">${DROPPER_SVG}</button>
        <label class="ic-f ic-hex">HEX<input id="inkhex" value="${cur.toUpperCase()}" maxlength="7" spellcheck="false" autocomplete="off"></label>
        ${['R', 'G', 'B'].map((n, i) => `<label class="ic-f">${n}<input type="number" min="0" max="255" id="inkrgb${i}" value="${rgb[i]}"></label>`).join('')}
      </div>
      <button type="button" class="pill ic-add" data-act="edInkAdd">＋ Usar esta cor</button></div>`;
}
const DROPPER_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/></svg>';
const inkRefresh = () => { const el = $('#inkpick'); if (el) el.innerHTML = inkPickerHTML(ED.def.look); };
// muda a cor da área "Personalizada" sem redesenhar o campo que está sendo digitado
function inkSetCustom(h, from) {
  if (!isHexInk(h)) return;
  ED.inkCustom = h.toLowerCase();
  const rgb = hexToRgb(ED.inkCustom), c = $('#inkc'), x = $('#inkhex'), pk = $('.ic-pick');
  if (c && from !== 'c') c.value = ED.inkCustom;
  if (x && from !== 'hex') x.value = ED.inkCustom.toUpperCase();
  if (from !== 'rgb') rgb.forEach((v, i) => { const el = $('#inkrgb' + i); if (el) el.value = v; });
  if (pk) pk.style.setProperty('--c', ED.inkCustom);
}
document.addEventListener('input', e => {
  const id = e.target.id || '';
  if (id === 'inkc') inkSetCustom(e.target.value, 'c');
  else if (id === 'inkhex') {
    let v = e.target.value.trim(); if (!v.startsWith('#')) v = '#' + v;
    if (/^#[0-9a-f]{3}$/i.test(v)) v = '#' + v.slice(1).split('').map(ch => ch + ch).join('');
    inkSetCustom(v, 'hex');
  } else if (/^inkrgb[012]$/.test(id)) inkSetCustom(rgbToHex(...[0, 1, 2].map(i => ($('#inkrgb' + i) || {}).value)), 'rgb');
});
// faixa do título na full art · corpo da carta no Padrão · fundo das regras ('' muda com o formato: escuro na full art, pergaminho no Padrão)
const NAME_STYLES = [['', 'Cor da carta'], ['glass', 'Translúcida, contorno branco']];
const BODY_STYLES = [['', 'Cor da carta'], ['white', 'Branco']];
const TEXT_STYLES = [['', 'Padrão do formato'], ['dark', 'Translúcido escuro'], ['light', 'Translúcido claro'], ['parch', 'Pergaminho'], ['none', 'Sem fundo']];
const textStyles = full => full ? [['', 'Translúcido escuro'], ['light', 'Translúcido claro'], ['parch', 'Pergaminho'], ['none', 'Sem fundo']]
  : [['', 'Pergaminho'], ['dark', 'Translúcido escuro'], ['light', 'Translúcido claro'], ['none', 'Sem fundo']];
const AREA_ORDER = ['single', 'line', 'front', 'all'];

/* ---------------- guardar / registrar ---------------- */
/* RAÇAS E CLASSES (ver learnClass em js/data.js): todas, as 7 de cada que vêm com o jogo e as criadas no Editor, podem ser
   renomeadas ou removidas; isso muda as cartas que as usam. Nenhuma tem regra própria. A lista do Editor mostra só as que
   alguma carta usa (assim uma removida não volta). pos 0 = Raça, 1 = Classe. As cartas mudadas são salvas como rascunho
   (as originais e as oficiais de outro aparelho viram rascunho aqui) e valem no jogo depois de publicadas. */
const axisOf = pos => (+pos ? { x: 'cls', map: CLASSES, n: 'Classe' } : { x: 'race', map: RACES, n: 'Raça' });
const axisDefs = () => [...CUSTOM, ...remoteOfficial().map(remoteDef), ...Object.keys(BASE_CARDS).filter(id => !CUSTOM.some(d => d.id === id)).map(baseDef)]
  .filter(d => !ED.def || d.id !== ED.def.id);
// as chaves que alguma carta usa (a carta aberta no Editor também conta), na ordem da lista
function axisInUse(pos) {
  const A = axisOf(pos), used = new Set();
  [...axisDefs(), ED.def].forEach(d => { if (!d || d.kind !== 'criatura') return; learnClass(d.look.cardClass);
    const k = axisKey(A.map, String(d.look.cardClass || '').split(/\s*•\s*/)[+pos] || ''); if (k) used.add(k); });
  return Object.keys(A.map).filter(k => used.has(k));
}
// a carta usa a Raça/Classe: na faixa (personagem) ou num efeito "só para" (qualquer carta)
function axisUsed(d, pos, k) {
  const A = axisOf(pos);
  if (d.kind === 'criatura' && axisKey(A.map, String(d.look.cardClass || '').split(/\s*•\s*/)[+pos] || '') === k) return true;
  return JSON.stringify(d).includes(`"${A.x}:${k}"`);
}
const axisUse = (pos, k) => axisDefs().filter(d => axisUsed(d, pos, k));
const axisUseText = use => !use.length ? 'Nenhuma outra carta usa.'
  : `${use.length === 1 ? 'Usada em 1 carta' : `Usada em ${use.length} cartas`}: ${use.slice(0, 8).map(d => esc(String(d.look.cardTitle || 'Sem nome'))).join(', ')}${use.length > 8 ? '…' : ''}.`;
// troca k por k2 (nome n2) em cada carta; k2 vazio = tira (só quando nenhuma outra carta usa)
function axisChange(d, pos, k, k2, n2) {
  const A = axisOf(pos);
  if (d.kind === 'criatura') {
    const parts = String(d.look.cardClass || '').split(/\s*•\s*/);
    if (axisKey(A.map, parts[+pos] || '') === k) { while (parts.length <= +pos) parts.push(''); parts[+pos] = n2; d.look.cardClass = parts.map(x => x.trim()).join(' • ').replace(/(\s*•\s*)+$/, ''); }
  }
  const j = JSON.stringify(d), from = `"${A.x}:${k}"`;
  if (j.includes(from)) Object.assign(d, JSON.parse(k2 ? j.split(from).join(`"${A.x}:${k2}"`) : j.split(from).join('""')));
  return d;
}
function axisReplace(pos, k, k2, n2) {
  const A = axisOf(pos), use = axisUse(pos, k), now = new Date().toISOString();
  edSnap('axis', false);
  if (k2 && !A.map[k2]) A.map[k2] = n2; else if (k2 && k2 === k) A.map[k] = n2;
  use.forEach(d0 => {
    const d = syncLook(axisChange(clone(d0), pos, k, k2, n2)); d.review = false; d.updatedAt = now;
    const i = CUSTOM.findIndex(x => x.id === d.id); if (i >= 0) CUSTOM[i] = d; else CUSTOM.push(d);
  });
  axisChange(ED.def, pos, k, k2, n2);
  if (k2 !== k) delete A.map[k];
  if (use.length && !saveCustom()) toast('Não deu para salvar as cartas mudadas');
  use.forEach(d => registerCustom(CUSTOM.find(x => x.id === d.id)));
  toast(k2 ? `${use.length ? `${use.length} ${use.length === 1 ? 'carta mudou' : 'cartas mudaram'} (falta publicar)` : 'Pronto'}` : `${A.n} removida`);
  edChanged(true);
}
function registerCustom(d) {
  if (BASE_CARDS[d.id]) return;   // rascunho de carta original: só vale no jogo depois de publicado
  const c = customToCard(d), k = CARDS.findIndex(x => x.id === d.id);
  if (k >= 0) CARDS[k] = c; else CARDS.push(c);
  CARD[d.id] = c;
}
function unregisterCustom(id) {
  const k = CARDS.findIndex(x => x.id === id); if (k >= 0) CARDS.splice(k, 1);
  delete CARD[id]; delete S.collection[id]; if (S.favs) delete S.favs[id];
  S.decks.forEach(dk => { dk.ids = dk.ids.filter(x => x !== id); });
}
const readFile = (f, how) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r[how](f); });
const download = (name, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1500); };
const slug = s => nrm(s).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'carta';

/* ---------------- rascunho automático (o que ainda não foi salvo: carta nova ou mudanças numa carta que já existe) ---------------- */
const draftKey = id => (id ? DRAFT_KEY + ':' + id : DRAFT_KEY);
const curDraftKey = () => draftKey(ED.isNew || !ED.def ? '' : ED.def.id);
const saveDraft = () => { if (!ED.def) return;
  try { if (ED.isNew || edDirty()) localStorage.setItem(curDraftKey(), JSON.stringify(ED.def)); else localStorage.removeItem(curDraftKey()); } catch (e) {} };
const clearDraft = () => { try { localStorage.removeItem(curDraftKey()); } catch (e) {} ED.fromDraft = false; };
const readDraft = id => { try { const d = JSON.parse(localStorage.getItem(draftKey(id)) || 'null'); return d && d.look ? d : null; } catch (e) { return null; } };

/* ---------------- importar / exportar ---------------- */
// arquivo com as artes embutidas (abre em outro navegador / computador)
async function exportDefs(defs, name) {
  const cards = [];
  for (const d of defs) cards.push({ ...clone(d), look: { ...d.look, artSrc: await artAsDataURL(d.look.artSrc) } });
  download(name, new Blob([JSON.stringify({ app: 'OpenTCG', exportType: 'cards', version: 3, cards }, null, 2)], { type: 'application/json' }));
}
async function importFile(file) {
  let j;
  try { j = JSON.parse(await readFile(file, 'readAsText')); } catch (e) { toast('Não consegui ler esse arquivo .json'); return; }
  let items = [];
  if (j && ['OpenTCG', 'NovosMundos', 'Arcanum'].includes(j.app) && Array.isArray(j.cards)) items = j.cards.map(c => c.v >= 2 ? { def: c } : { old: c });     // backup do jogo
  else if (j && j.exportType === 'single_card' && j.card) items = [{ look: j.card.data || j.card, id: j.card.id, col: j.card.collection }]; // CardStudio
  else if (j && Array.isArray(j.cards)) items = j.cards.map(c => ({ look: c.data || c, id: c.id, col: c.collection }));
  else if (Array.isArray(j)) items = j.map(c => ({ look: c.data || c, id: c.id, col: c.collection }));
  else if (j && j.cardTitle) items = [{ look: j }];
  if (!items.length) { toast('Nenhuma carta encontrada no arquivo'); return; }
  toast('Importando…');
  let added = 0, updated = 0, last = null;
  for (const it of items) {
    let d;
    if (it.def) d = normalizeDef(clone(it.def));
    else if (it.old) d = migrateDef(it.old);
    else {
      const old = it.id && CUSTOM.find(x => x.id === it.id || x.srcId === it.id);
      if (old) { d = clone(old); d.look = { ...it.look }; delete d.abil; d = normalizeDef(d); }   // mesma carta: atualiza o desenho
      else { d = defFromLook(it.look, null, it.col); d.srcId = it.id || null; }
    }
    if (!BASE_CARDS[d.id] && !okCardId(d.id)) d.id = cleanCardId(d.id);   // código que o servidor recusaria ao publicar
    if (d.look.artSrc && d.look.artSrc.startsWith('data:')) { try { d.look.artSrc = await artPutDataURL(d.look.artSrc); } catch (e) {} }
    const k = CUSTOM.findIndex(x => x.id === d.id);
    // carta nova sem número, ou com um número que outra carta da coleção já usa: fica com o próximo livre
    if (k < 0 && (!(+d.num > 0) || allNumbered().some(x => x.id !== d.id && x.collection === colOf(d) && x.num === +d.num))) d.num = nextNum(colOf(d), d.id);
    if (k >= 0) { CUSTOM[k] = d; updated++; } else { CUSTOM.push(d); added++; last = d.id; }
  }
  CUSTOM.forEach(registerCustom);
  CUSTOM.forEach(d => { if (!BASE_CARDS[d.id] && !owned(d.id)) S.collection[d.id] = 2; });
  if (!saveCustom()) return;
  save(); artGC();
  toast([added && `${added} nova(s)`, updated && `${updated} atualizada(s)`].filter(Boolean).join(' · '));
  if (added === 1 && !updated) openEditor(last); else go('forge');
}
// PNG em alta resolução
async function exportPNG() {
  if (!window.htmlToImage) { toast('Exportação de imagem indisponível'); return; }
  toast('Gerando imagem…');
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:-10000px;top:0;pointer-events:none';
  box.innerHTML = cardStudioHTML(previewCard());
  document.body.appendChild(box);
  try {
    await (document.fonts ? document.fonts.ready : Promise.resolve());
    await Promise.all([...box.querySelectorAll('img')].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
    const url = await htmlToImage.toPng(box.firstElementChild, { pixelRatio: 2.5 });
    download(slug(ED.def.look.cardTitle) + '.png', await dataURLToBlob(url));
    toast('Imagem baixada');
  } catch (e) { console.error(e); toast('Não consegui gerar a imagem'); }
  box.remove();
}

/* ---------------- desfazer / refazer ---------------- */
function edSnap(key, typing) {
  const now = Date.now();
  if (!typing || key !== ED.lastKey || now - ED.lastT > 650) {
    ED.hist.push(clone(ED.def)); if (ED.hist.length > ED_MAX_HIST) ED.hist.shift();
    ED.fut = [];
  }
  ED.lastKey = key; ED.lastT = now;
}
function edUndo() {
  if (!ED.hist.length) { toast('Nada para desfazer'); return; }
  ED.fut.push(clone(ED.def)); ED.def = ED.hist.pop(); ED.lastKey = '';
  saveDraft(); rerender();
}
function edRedo() {
  if (!ED.fut.length) { toast('Nada para refazer'); return; }
  ED.hist.push(clone(ED.def)); ED.def = ED.fut.pop(); ED.lastKey = '';
  saveDraft(); rerender();
}
document.addEventListener('keydown', e => {
  if (current !== 'forgeEdit' || !(e.ctrlKey || e.metaKey)) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey && ED.hist.length) { e.preventDefault(); edUndo(); }
  else if ((k === 'y' || (k === 'z' && e.shiftKey)) && ED.fut.length) { e.preventDefault(); edRedo(); }
});
// toda mudança passa por aqui: atualiza o texto gerado, guarda o rascunho e a prévia
function edChanged(full) {
  syncLook(ED.def); saveDraft();
  if (full) { rerender(); return; }
  refreshPreview();
}

/* ---------------- teste em batalha e força ---------------- */
const previewCard = () => customToCard(ED.def);
const AREA_MULT = { single: 1, line: 1.5, front: 2, all: 2.5, none: 0 };
// efeito com a força padrão vale 1; mais forte (ou que se espalha) vale mais
const stValue1 = e => (e ? (STATUS[e[0]].pow ? (e[2] || STATUS[e[0]].pow) / STATUS[e[0]].pow : 1) + (e[3] || 0) / 100 : 0);
const stValue = l => fxL(l).reduce((v, e) => v + stValue1(e), 0);   // um efeito ou uma lista
// ações na hora, em "pontos de dano" (estimativa): n = quantidade, t = turnos
const ACT_VALUE = { banir: () => 9, devolver: () => 6, dissipar: () => 1.5, trocar: () => 3, limpar: () => 1.5, recarregar: () => 2, energia: () => 3, mover: () => 1,
  comprar: n => 1.5 * n, buscar: () => 2, passe: () => 3, reabastecer: n => .6 * n, efusao: () => 1.5, limparTudo: () => 1.5, vampiro: (n, t) => 2 * t, buff: n => .6 * n, drenar: () => 1.5 };
const actValue = (f, m) => fxL(f.act).reduce((v, a) => { const A2 = ACTIONS[a[0]] || {};
  return v + (ACT_VALUE[a[0]] || (() => 2))(actN(a), actT(a)) * (A2.on && !A2.one ? m : 1); }, 0);
function atkValue(a) {
  const f = a.fx || {};
  const m = AREA_MULT[a.area] ?? 1, c = f.coin ? .5 : 1, cd = Math.max(1, a.lvl || a.pa || 1);
  // o nível é a recarga: uma habilidade de nível 3 rende 1/3 por turno. Curas valem 1/5 (a Vida é ~5× o dano).
  if (a.support) return (((f.mend || 0) / 5 + 2 * stValue(f.aid) - stValue(f.bane)) * m + actValue(f, m) + 2 * stValue(f.allies) + (f.healAll || 0) * 2 / 5) * c / cd;
  const dmg = (a.dmg || 0) * m * (f.pierce ? 1.2 : 1);
  return ((dmg + 2 * stValue(f.hit) * m + actValue(f, m)) * c + stValue(f.self) + 2 * stValue(f.allies) + (f.heal || 0) / 5 + (f.healAll || 0) * 2 / 5) / cd;
}
const PAS_VALUE = { couraca: 1, espinhos: .6, vigor: .4, lider: 1, forca: 1, fragil: -1, vidaMax: .25 };
// estimativa simples para comparar cartas (não é regra do jogo). Item: o efeito de um uso, na mesma escala.
const cardPower = c => c.kind === 'historia' ? 0 : c.equip ? Math.round(4 * c.equip.pass.reduce((s, p) => s + (PAS_VALUE[p.k] || 1) * (+p.n || 0), 0))   // equipamento: as passivas, que valem o jogo todo
  : c.kind !== 'criatura' ? Math.round(4 * atkValue({ ...E.useOf(c), lvl: 1 }))
  : Math.round(c.hp / 5 + 2 * c.attacks.reduce((s, a) => s + atkValue(a), 0) + (c.passives || []).reduce((s, p) => s + (PAS_VALUE[p.k] || 1) * (+p.n || 0), 0));
/* Regra da Vida (dezembro de 2026, cartas/regras.md): o personagem começa com a Vida base das estrelas (21/12/2026: 1 estrela 40,
   2 estrelas 45, 3 estrelas 50; a raridade não muda a Vida, só a arte), desconta o pé (HP_MOV a cada casa acima de 1) e o que a
   habilidade mais cara faz: o alcance (HP_DIST), a área (HP_AREA), o dano acima da base do grau (1 a cada 3), a cura (1 por ponto) e os bônus
   (1 a cada 3). As outras habilidades não custam nada. O grau (a recarga) é escolhido no Editor; quanto maior, maior o dano base.
   Passivas e os outros efeitos (estados que não são bônus, ações) seguem as tabelas antigas × 0,4. O custo é linear: o dobro da
   força custa o dobro. */
const HP_BASE = n => 35 + 5 * (n || 1);                                 // 1 estrela 40, 2 estrelas 45, 3 estrelas 50
const HP_MOV = 3;                                                       // pé: cada casa a mais que 1 tira 3 de Vida (pé 2 −3, pé 3 −6, pé 4 −9)
const HP_DIST = { melee: 0, mid: 6, ranged: 9 };                        // alcance de cada habilidade: corpo a corpo 0, meia distância −6, distância −9
const HP_ATK = 1 / 3, HP_CURE = 1, HP_BONUS = 1 / 3;                    // por ponto: dano −1 a cada 3, cura −1 por ponto, bônus (buff e debuff) −1 a cada 3
// área (21/12/2026): perfuração e linha de frente −6, todos −9, alvo único 0, em qualquer grau
const HP_AREA = { line: 6, front: 6, all: 9 };
const areaCost = area => HP_AREA[area] || 0;
const BONUS_ST = ['furia', 'escudo', 'fraco', 'exposto'];               // os bônus: +dano, −dano recebido, −dano, +dano recebido
/* As tabelas antigas (estados que não são bônus, ações, dano com condição, Ignorar defesa / Provocação e passivas) foram medidas
   com Vida base 55 a 70 e dano base 15; HP_OLD as traz para a escala nova pelo mesmo fator do dano (base 15 → 6 = 0,4). */
const HP_OLD = 6 / 15;
// grau mínimo dos efeitos que travam o adversário (regra C6), mesmo quando vêm sozinhos
const GRAU_MIN = { banir: 3, devolver: 3, isolado: 3, atordoado: 2, energia: 2, energiaSi: 2, recarregar: 2, recarregarSi: 2, inabalavel: 2 };
// os efeitos de uma habilidade com os de dentro das condicionais
const rowsIn = a => rowsOf(a).flatMap(e => (e.k === 'if' ? e.do : [e]));
const grauMin = a => rowsIn(a).filter(e => !e.k.startsWith('bane:')).reduce((v, e) => Math.max(v, GRAU_MIN[e.k.split(':')[1]] || 1), 1);
/* GRAU = o nível da habilidade = a recarga em turnos (21/12/2026): escolhido no Editor (a.lvl, de 1 a 3); quanto maior, mais
   demora para voltar e maior o dano base (dmgBase: 6 / 9 / 12), que não custa Vida. Alguns efeitos que travam o adversário pedem um grau mínimo (GRAU_MIN).
   Nenhuma Raça ou Classe muda essas contas. */
const grauOf = a => Math.min(3, Math.max(1, +a.lvl || 1, grauMin(a)));
const grauRule = a => grauMin(a);
/* Ataque base pelo grau: 6 / 9 / 12 (DMG_MIN + DMG_GRAU por grau acima de 1); o dano a mais do grau não custa Vida. DMG_MIN (6) também
   é o mínimo. Cura base: CURE_BASE (3). Bônus base: ±3 (STATUS.pow). */
const DMG_MIN = 6, DMG_GRAU = 3, CURE_BASE = 3;
const dmgBase = (area, lvl, range, race) => (area && area !== 'none' ? DMG_MIN + DMG_GRAU * (Math.min(3, Math.max(1, +lvl || 1)) - 1) : 0);
/* Estados: Vida por turno, num alvo, na força padrão. No aliado escolhido (Suporte) custa ×1,5 e em todos os seus ×3,5;
   no alvo, a área multiplica (HP_HITS). */
const HP_ST = { veneno: 6, sangrando: 1.5, fraco: 1.5, exposto: 3, amaldicoado: 1, congelado: 1, enlameado: 1.5, atordoado: 3, isolado: 3, desorientado: 2, rastreado: 1,
  furia: 5, escudo: 5, protegido: 4, regen: 10, vampirismo: 1.5, absorcao: 5, espinhos: 3.5, abencoado: 1, oculto: 18, abrigado: 3, provocando: 1, esquivo: 13, inabalavel: 17,
  firme: 1, adaptado: 1, afiado: 1, ampliado: 1.5 };
const HP_PLACE = { hit: 1, bane: 0, self: 1, aid: 1.5, allies: 3.5 };
const HP_HITS = { single: 1, line: 2, front: 4, all: 5, none: 1 };      // estado no alvo, por área
const HP_AIDS = { single: 1, line: 1, front: 1.5, all: 2, none: 1 };    // estado ou ação em aliados, por área
// ações: custo de uma vez; [valor por unidade] quando a ação tem quantidade (carta, ponto de dano…) ou turnos
const HP_ACT = { banir: 55, devolver: 12, trocar: 30, energia: 10, energiaSi: 12, drenar: 9, efusao: 25, dissipar: 3, recarregar: 3, recarregarSi: 3,
  comprar: [2], reabastecer: [10], buff: [HP_BONUS], ferir: [.8], armadilha: [.75], vampiro: [6], sacrificio: 0 };   // as outras: 2
// dano a mais com condição: Vida por ponto (por personagem em campo, ao lado ou a cada 10 de Vida perdida: quase sempre vale mais de uma vez)
const HP_COND = { aliados: 11, vizinhos: 3.5, perdido: 3, maisFerido: 2, estreia: .8, ferido: .7, tras: 1 };   // as outras: 0,5
const HP_ONLY = .5;                                                     // efeito só para uma Raça, Classe ou Elemento: metade
const HP_PIERCE = 3, HP_NOTAUNT = 1;
/* habilidades pelas estrelas (19/12/2026). "b" = grau 1 básico (sem efeito), "e" = grau 1 com efeito, "2+" = grau 2 com efeito,
   "2" / "3" = grau 2 / 3 com ou sem efeito. 1 estrela: 1 básico de grau 1. 2 estrelas: 1 de grau 1 com efeito, ou 1 básico de grau 1 e
   1 de grau 2. 3 estrelas: 1 de grau 1 com efeito e 1 de grau 2 com efeito, ou 1 de grau 1 com efeito, 1 de grau 2 e 1 de grau 3. */
const STAR_ABIL = { 1: [['b']], 2: [['e'], ['b', '2']], 3: [['e', '2+'], ['e', '2', '3']] };
const STAR_ABIL_TXT = { 1: '1 ataque básico de grau 1', 2: '1 ataque de grau 1 com efeito, ou 1 básico de grau 1 e 1 de grau 2',
  3: '1 ataque de grau 1 com efeito e 1 de grau 2 com efeito, ou 1 de grau 1 com efeito, 1 de grau 2 e 1 de grau 3' };
const abilHasFx = a => rowsOf(a).some(e => !/^bane:|^act:sacrificio$/.test(e.k));
const abilShort = a => `grau ${grauOf(a)}${abilHasFx(a) ? ' com efeito' : grauOf(a) === 1 ? ' básico' : ''}`;
// a carta segue um dos modelos da sua estrela? (cada habilidade casa com uma vaga do modelo, sem sobrar nenhuma)
function starFits(d) {
  const ab = (d.abil || []).map(a => [grauOf(a), abilHasFx(a)]);
  const fits = (slot, [g, fx]) => slot === 'b' ? g === 1 && !fx : slot === 'e' ? g === 1 && fx : slot === '2+' ? g === 2 && fx : g === +slot;
  return STAR_ABIL[starOf(d)].some(m => m.length === ab.length && (function match(i, left) {
    return i === ab.length || left.some((s, j) => fits(s, ab[i]) && match(i + 1, left.filter((_, k) => k !== j))); })(0, m));
}
const HP_PAS = { couraca: 3, espinhos: 4, vigor: 4, lider: 12, forca: 4, fragil: -3 };        // passiva: por ponto (vale o tempo todo)
const HP_MIN = CURE_BASE;                                               // cura sugerida no menu
const TER_HP = r => 15 + 5 * (+r || 1);                                 // Vida do terreno: Bronze 20, Prata 25, Ouro 30, Colorido 35
const hpFx = (l, place, m) => fxL(l).reduce((v, e) => { const S2 = STATUS[e[0]] || {};
  if (BONUS_ST.includes(e[0])) return v + (+e[2] || S2.pow || 0) * HP_BONUS * (e[4] ? HP_ONLY : 1);   // bônus: −1 de Vida a cada 3 pontos
  return v + HP_OLD * (HP_ST[e[0]] ?? 2) * HP_PLACE[place] * m * Math.max(1, +e[1] || 1) * (S2.half ? S2.pow / pct(e[2] || S2.pow) : S2.pct ? pct(e[2] || S2.pow) / S2.pow : S2.pow ? (+e[2] || S2.pow) / S2.pow : 1) * (e[4] ? HP_ONLY : 1); }, 0);
const hpAct = a => fxL((a.fx || {}).act).reduce((v, x) => { const A2 = ACTIONS[x[0]] || {}, p = HP_ACT[x[0]] ?? 2;
  return v + (x[0] === 'buff' ? 1 : HP_OLD) * (Array.isArray(p) ? p[0] * (A2.turns ? actT(x) : actN(x)) : p) * (A2.on && !A2.one ? HP_AIDS[a.area] || 1 : 1) * (x[3] ? HP_ONLY : 1); }, 0);
/* condicionais: os efeitos custam a metade do que custariam sempre valendo (HP_IF); o +N de dano, na linha de frente e em todos, o dobro */
const HP_IF = .5;
const hpIfs = a => ((a.fx || {}).ifs || []).reduce((v, [, x]) => v + HP_IF * ((+x.dmg || 0) * HP_ATK * (['front', 'all'].includes(a.area) ? 2 : 1) + (+x.cura || 0) * HP_CURE
  + hpFx(x.hit, 'hit', HP_HITS[a.area]) + hpFx(x.aid, 'aid', HP_AIDS[a.area]) + hpFx(x.self, 'self', 1) + hpFx(x.allies, 'allies', 1) + hpAct({ ...a, fx: x })), 0);
// o que uma habilidade desconta: { hit: o golpe (área, dano e alcance), pt: dano acima (+) ou abaixo (−) da base, fx: os outros efeitos }
function hpCost(a, race) {
  const f = a.fx || {}, r = rangeKey(a.range), coin = f.coin ? .5 : 1, dist = HP_DIST[r];
  const all = hpFx(f.allies, 'allies', 1) + (+f.healAll || 0) * HP_CURE * (f.healAllW ? HP_ONLY : 1) + hpAct(a) + hpIfs(a);
  const g = Math.min(3, Math.max(+a.lvl || 1, grauMin(abilFromAtk(a)))), ar = areaCost(a.area);
  if (a.support) return { hit: dist + (+f.mend || 0) * HP_CURE * coin, pt: ar, fx: (hpFx(f.aid, 'aid', HP_AIDS[a.area]) + all) * coin };
  const d = +a.dmg || 0, c = f.cond;
  return { hit: dist + Math.max(0, d - DMG_GRAU * (g - 1)) * coin * HP_ATK, pt: ar,
    fx: (hpFx(f.hit, 'hit', HP_HITS[a.area]) + hpFx(f.self, 'self', 1) + (+f.heal || 0) * HP_CURE + all + HP_OLD * ((f.pierce ? HP_PIERCE : 0) + (f.notaunt ? HP_NOTAUNT : 0))
      + (c ? HP_OLD * (+c[1] || 0) * (HP_COND[c[0]] ?? .5) * (['front', 'all'].includes(a.area) ? 2 : 1) * (c[2] && c[0] !== 'alvoDe' ? HP_ONLY : 1) : 0)) * coin };
}
// a Vida que a carta deveria ter e o que custou cada parte
function hpRule(c) {
  const parts = [], add = (n, v) => { if (Math.abs(v) > .05) parts.push([n, v]); };
  (c.passives || []).forEach(p => add(p.name || PASSIVES[p.k].n, HP_OLD * HP_PAS[p.k] * (+p.n || 0) * (p.w ? HP_ONLY : 1)));
  const ab = c.attacks.map(a => { const k = hpCost(a, c.race), r = rangeKey(a.range);
    return { n: HP_DIST[r] ? `${a.name} (com ${REACH_NAMES[r].toLowerCase()})` : a.name, name: a.name, k, v: k.hit + k.pt + k.fx }; });
  // só a habilidade mais cara desconta Vida; as outras não custam nada
  ab.sort((x, y) => y.v - x.v);
  if (ab[0]) { const { n, k } = ab[0]; add(n, k.hit); add('área', k.pt); add('outros efeitos', k.fx); }
  add(`Pé ${movOf(c)}`, HP_MOV * (movOf(c) - 1));
  const base = HP_BASE(starOf(c)), total = parts.reduce((s, p) => s + p[1], 0);
  return { base, rar: base, parts, free: ab.slice(1).map(x => x.name), hp: Math.round(base - total) };
}
function ruleHTML(c) {
  const R = hpRule(c), hp = c.hp, d = hp - R.hp;
  const [lbl, cls] = d > 3 ? [`Forte demais: tem ${d} de Vida a mais que a regra`, 'high'] : d < -3 ? [`Fraca: pela regra pode ter ${-d} de Vida a mais`, 'low'] : ['Dentro da regra', 'ok'];
  const ln = R.parts.map(([n, v]) => `${esc(n)} <b>${v < 0 ? '+' : '−'}${Math.round(Math.abs(v) * 10) / 10}</b>`).join(' · ');
  return `<div class="ff-pow ${cls}"><div class="ff-pow-h"><b>Vida pela regra: ${R.hp}</b><span>Esta carta tem ${hp} · ${lbl}</span></div>
    <div class="ff-pow-bar"><i style="width:${Math.max(0, Math.min(100, 50 * hp / Math.max(1, R.hp)))}%"></i><em></em></div>
    <p class="ff-hint">${starOf(c)} ${starOf(c) === 1 ? 'estrela' : 'estrelas'}: Vida base <b>${R.rar}</b>${ln ? ' · ' + ln : ''}${R.free.length ? ' · ' + R.free.map(n => `${esc(n)} <b>sem custo</b>`).join(' · ') : ''}${R.hp < 12 ? '<br>Vida muito baixa: diminua o dano (devolve Vida), a força ou os turnos de algum efeito.' : ''}</p>
    ${d ? `<div class="ff-row"><button type="button" class="pill" data-act="edRuleHp">Usar Vida ${Math.max(1, R.hp)}</button></div>` : ''}</div>`;
}
function powerHTML(c) {
  const item = c.kind !== 'criatura';
  if (!item) return ruleHTML(c);
  let ref = CARDS.filter(x => x.active !== false && x.id !== c.id && x.kind !== 'historia' && (x.kind === 'criatura') === !item && x.rarity === c.rarity);
  if (!ref.length) ref = CARDS.filter(x => x.active !== false && x.id !== c.id && x.kind !== 'historia' && (x.kind === 'criatura') === !item);
  const avg = ref.length ? ref.reduce((s, x) => s + cardPower(x), 0) / ref.length : cardPower(c);
  const p = cardPower(c), r = avg ? p / avg : 1;
  const [lbl, cls] = r < .85 ? ['Mais fraca que a média', 'low'] : r > 1.15 ? ['Mais forte que a média', 'high'] : ['Na média', 'ok'];
  return `<div class="ff-pow ${cls}"><div class="ff-pow-h"><b>Força ${p}</b><span>${lbl} ${item ? 'dos itens' : 'das cartas'} de raridade ${RARITY_NAMES[c.rarity]} (média ${Math.round(avg)})</span></div>
    <div class="ff-pow-bar"><i style="width:${Math.min(100, r * 50)}%"></i><em></em></div></div>`;
}
// o texto não cabe? A caixa das regras cresce para cima e a arte fica com o que sobra: se sobrar menos que ART_MIN, o texto está grande demais
const ART_MIN = 200;
function textOverflows() {
  const col = $('#fpv .dd-col'); if (!col) return false;
  const used = [...col.children].filter(e => !e.classList.contains('art-layer')).reduce((n, e) => n + e.offsetHeight, 0);
  return col.clientHeight - used < ART_MIN;
}
// o efeito que exige um grau mínimo (ou '' quando qualquer grau serve)
function grauWhy(a) {
  const m = grauMin(a), k = m > 1 && rowsIn(a).map(e => e.k.split(':')[1]).find(x => (GRAU_MIN[x] || 1) === m);
  return k ? `${(STATUS[k] || ACTIONS[k]).n.split(' (')[0]} exige no mínimo grau ${m}` : '';
}
function warningsOf(d, c) {
  const w = [], I = cardInfo(d), nm = nrm(d.look.cardTitle || '');
  if (!String(d.look.cardTitle || '').trim()) w.push('Dê um nome para a carta.');
  else { const twin = CARDS.find(x => x.id !== d.id && nrm(x.name) === nm); if (twin) w.push(`Já existe uma carta chamada “${twin.name}”.`); }
  if (textOverflows()) w.push('O texto não cabe na caixa da carta: encurte as habilidades ou o texto de ambientação.');
  const minNote = (fx, n) => { const l = fxL(fx.act).filter(x => ACTIONS[x[0]] && ACTIONS[x[0]].min2);
    if (l.length) w.push(`${n}: com ${l.map(x => ACTIONS[x[0]].n.split(' (')[0].toLowerCase()).join(' e ')}, só pode ser usado se o adversário tiver 2 ou mais personagens em campo (antes disso, nem o dano acontece).`); };
  // problemas e dicas dos efeitos em lista (habilidades e itens): partes que se anulam ou que não adiantam
  const fxNotes = (J, n) => { J.err.forEach(e => w.push(`${n}: ${e}`)); J.tip.forEach(e => w.push(`${n} (dica): ${e}`)); };
  if (d.kind === 'terreno') { const R = TER_HP(d.rarity); if (I.hp !== R) w.push(`Vida ${I.hp}: pela regra de balanceamento um terreno ${RARITY_NAMES[d.rarity]} tem ${R}.`); return w; }
  if (d.kind !== 'criatura' && d.slot) { parseRune(runeTxtOf(d)).bad.forEach(b => w.push(`Runa: “${b.t}” — ${b.why}.`)); return w; }   // Runa: as frases que o jogo não entendeu
  if (d.kind === 'historia') { const m = d.hist && d.hist.mis; if (m && HIST_MIS[m.k] && HIST_MIS[m.k].ter && !m.ter) w.push('Escolha o mapa (terreno) da missão.');
    if (d.hist && d.hist.sub === 'conto' && d.use) { const u0 = normalizeUse(d.use); if (u0.fxs) fxNotes(joinRows(u0, true), 'O Conto'); } return w; }
  if (d.kind !== 'criatura') { const u0 = itemUseOf(d), u = cardUse(u0); if (u0.fxs) fxNotes(joinRows(u0, true), 'O item'); txtMissing(u0, true).forEach(t => w.push(`O texto do item não fala de: ${t}.`)); readSkill(u0, skillText(u0, true), true).bad.forEach(b => w.push(`O item: “${b.t}” ${b.why}.`)); if (!u.dmg && !Object.keys(u.fx).filter(k => k !== 'coin').length) w.push('O item não faz nada: dê dano, um estado ou uma ação.');
    if (u.dmg || fxL(u.fx.act).length > 1) minNote(u.fx, 'O item'); return w; }
  if (!I.race) w.push('Escolha a Raça.');
  if (!I.cls) w.push('Escolha a Classe.');
  if (d.kind === 'criatura') { const R = hpRule(c).hp; if (Math.abs(I.hp - R) > 3) w.push(`Vida ${I.hp}: pela regra de balanceamento esta carta deveria ter ${R} (veja "Teste em batalha").`); }
  if (!d.abil.length) w.push('A carta não pode agir: adicione uma habilidade.');
  if (d.kind === 'criatura' && d.abil.length && !starFits(d)) w.push(`${starOf(d)} ${starOf(d) === 1 ? 'estrela' : 'estrelas'}: ${STAR_ABIL_TXT[starOf(d)]}. Esta carta tem ${d.abil.map(abilShort).join(', ')}.`);
  if (d.kind === 'criatura' && starOf(d) > 1) { const p = d.evo && CARD[d.evo];
    if (!d.evo) w.push(`Escolha de quem ela evolui: uma carta de ${starOf(d) - 1} ${starOf(d) === 2 ? 'estrela' : 'estrelas'} (sem isso ela não entra em jogo).`);
    else if (!p) w.push('A carta de quem ela evolui não existe mais: escolha outra.');
    else if (starOf(p) !== starOf(d) - 1) w.push(`${p.name} tem ${starOf(p)} ${starOf(p) === 1 ? 'estrela' : 'estrelas'}: esta carta de ${starOf(d)} estrelas evolui de uma de ${starOf(d) - 1}.`); }
  if (d.abil.length + (d.pass || []).length > 3) w.push('Mais de 3 habilidades e passivas: o texto pode não caber na carta.');
  (d.pass || []).forEach((p, i) => { if (!+p.n) w.push(`A passiva ${i + 1} está com valor 0.`); });
  const names = d.abil.map(a => nrm(a.name));
  d.abil.forEach((a, i) => {
    const n = `“${a.name || 'sem nome'}”`;
    txtMissing(a).forEach(t => w.push(`${n}: o texto não fala de: ${t}.`));
    readSkill(a, skillText(a)).bad.forEach(b => w.push(`${n}: “${b.t}” ${b.why}.`));
    if (a.fxs) fxNotes(joinRows(a), n);
    const extra = fxL(abilFx(a).act).map(x => x[0]), others = d.abil.filter((x, j) => j !== i);   // ações que só servem com outra habilidade na carta
    if (extra.includes('energiaSi') && !others.some(x => x.kind !== 'support')) w.push(`${n}: “mais uma habilidade” só ajuda se a carta tiver outra habilidade de ataque.`);
    if (extra.includes('recarregarSi') && !others.length) w.push(`${n}: recarregar só ajuda se a carta tiver outra habilidade.`);
    if (d.kind === 'criatura') {   // regra de balanceamento: dano mínimo e grau mínimo dos efeitos que travam
      if (a.kind !== 'support' && +a.dmg > 0 && +a.dmg < DMG_MIN) w.push(`${n}: ${+a.dmg} de dano; o mínimo é ${DMG_MIN}.`);
      const G = grauRule(a, I.race), l = +a.lvl || 1; if (l < G) w.push(`${n}: grau ${l}; pela regra é ${G} (${grauWhy(a)}).`);
    }
    if (!String(a.name || '').trim()) w.push(`A habilidade ${i + 1} está sem nome.`);
    else if (names.indexOf(nrm(a.name)) !== i) w.push(`Duas habilidades com o nome ${n}.`);
    const fx = abilFx(a);
    if (a.kind === 'support' && !fx.mend && !fx.aid && !fx.act && !fx.allies && !fx.healAll && !fx.ifs) w.push(`${n} é de suporte mas não cura nem dá estado nem ação.`);
    if (a.kind !== 'support' && !+a.dmg && !fx.hit && !fx.act && !fx.ifs) w.push(`${n} não causa dano, estado nem ação no alvo.`);
    if (a.kind !== 'support' && +a.dmg) minNote(fx, n);
  });
  return w;
}
// partidas de robô contra robô no modo Tático (como no jogo), com a IA dos bots da Fila no nível Avançado (supabase/bot-ai.js):
// o mesmo baralho, um lado com 3 cópias desta carta e o outro com 3 de outra carta do mesmo tipo e da mesma raridade
const SIM_N = 40;
function simulate() {
  const me = previewCard(), id = '__sim', hist = me.kind === 'historia';
  const same = c => c.active !== false && c.id !== me.id && c.kind === me.kind && (!hist || c.sub === me.sub);
  let refs = CARDS.filter(c => same(c) && c.rarity === me.rarity);
  if (!refs.length) refs = CARDS.filter(same);
  if (!refs.length) return { err: 'Não há outras cartas para comparar.' };
  if (typeof botTurn !== 'function') return { err: 'A IA dos bots não carregou (supabase/bot-ai.js).' };
  CARD[id] = { ...me, id };
  let wins = 0, played = 0, turns = 0;
  const per = {}, H = { in: 0, done: 0, used: 0 };   // Histórias: Missões em campo e concluídas; Contos usados
  const mine_ = x => x && C(x).id === id;
  try {
    for (let k = 0; k < SIM_N; k++) {
      const ref = refs[k % refs.length], type = ELEMENTS[k % ELEMENTS.length];   // um baralho base de cada tipo, para variar as partidas
      const base = buildDeck(type).filter(x => x !== me.id && x !== ref.id).slice(0, 17);
      const mine = [...base, id, id, id], theirs = [...base, ref.id, ref.id, ref.id], A = k % 2 ? 'op' : 'me';
      const g = E.create({ seed: 5000 + k * 7919, mode: 'tatico', me: { name: 'A', ids: A === 'me' ? mine : theirs }, op: { name: 'B', ids: A === 'me' ? theirs : mine } });
      let sd = 1 + k; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      let t = 0, inG = 0, doneG = 0;
      while (g.phase === 'main' && t < 300) {
        const w = g.cur, s = g[A], onB = s.field.some(mine_), rB = (s.rew || []).length;
        botTurn(g, w, 'Avançado', rnd);
        const onA = s.field.some(mine_);
        if (!onB && onA) inG++;
        if (onB && !onA && (s.rew || []).length > rB) doneG++;
        if (g.phase === 'main' && g.cur === w) break;   // o robô não conseguiu passar a vez
        t++;
      }
      if (g.phase !== 'over') continue;
      played++; turns += t; H.in += inG; H.done += doneG; H.used += g[A].discard.filter(mine_).length;
      const won = g.winner === A; if (won) wins++;
      const r = per[ref.id] = per[ref.id] || { w: 0, n: 0 }; r.n++; if (won) r.w++;
    }
  } finally { delete CARD[id]; }
  if (!played) return { err: 'As partidas não terminaram.' };
  const vs = Object.entries(per).map(([rid, r]) => ({ name: CARD[rid] ? CARD[rid].name : rid, p: r.w / r.n })).sort((a, b) => a.p - b.p);
  return { pct: Math.round(100 * wins / played), played, turns: Math.round(turns / played), worst: vs.slice(0, 2), best: vs.slice(-2).reverse(), refs: refs.length,
    hist: hist ? { sub: me.sub, in: H.in, done: H.done, used: H.used, games: played } : null };
}
// Histórias na simulação: quantas Missões entraram em campo e quantas foram concluídas; quantas vezes o Conto foi usado
const histSimTxt = h => (h.sub === 'missao'
  ? (h.in ? `<b>Missão concluída ${h.done} de ${h.in} vezes</b> que entrou em campo (${Math.round(100 * h.done / h.in)}%); nas outras, ela caiu ou a partida acabou antes.` : '<b>A Missão não chegou a entrar em campo</b> nas partidas.')
  : `<b>Conto usado ${h.used} vezes</b> em ${h.games} partidas (${(h.used / h.games).toFixed(1).replace('.', ',')} por partida, de 3 cópias no baralho).`);
function simHTML() {
  const r = ED.sim && ED.sim.key === JSON.stringify(previewCard()) ? ED.sim.r : null;
  const res = !r ? '' : r.err ? `<p class="ff-hint">${esc(r.err)}</p>` : `<div class="ff-pow ${r.pct < 42 ? 'low' : r.pct > 58 ? 'high' : 'ok'}"><div class="ff-pow-h"><b>Vence ${r.pct}%</b>
      <span>de ${r.played} partidas de robô no modo Tático contra o mesmo baralho com outra ${r.hist ? 'História' : 'carta'} da mesma raridade no lugar (${r.refs} ${r.refs === 1 ? 'carta' : 'cartas'}) · ${r.turns} turnos em média</span></div>
      <div class="ff-pow-bar"><i style="width:${r.pct}%"></i><em></em></div></div>
    ${r.hist ? `<p class="ff-hint">${histSimTxt(r.hist)}</p>` : ''}
    ${r.worst.length > 1 ? `<p class="ff-hint">Pior contra: ${r.worst.map(v => `${esc(v.name)} (${Math.round(100 * v.p)}%)`).join(' · ')}<br>Melhor contra: ${r.best.map(v => `${esc(v.name)} (${Math.round(100 * v.p)}%)`).join(' · ')}</p>` : ''}`;
  return `<div class="ff-row"><button type="button" class="pill" data-act="edSim">▶ Simular ${SIM_N} partidas</button></div>${res}
    <p class="ff-hint">50% = tão boa quanto a média das cartas da mesma raridade. As partidas são de robô: servem para comparar, não são exatas.</p>`;
}
function testHTML() {
  const d = ED.def;
  if (d.kind === 'historia') return simHTML();
  if (d.kind === 'terreno') { const R = TER_HP(d.rarity), hp = cardInfo(d).hp;
    return `<div class="ff-pow ${hp > R ? 'high' : hp < R ? 'low' : 'ok'}"><div class="ff-pow-h"><b>Vida pela regra: ${R}</b><span>Este terreno tem ${hp}</span></div></div>
      ${hp !== R ? `<div class="ff-row"><button type="button" class="pill" data-act="edTerHp">Usar Vida ${R}</button></div>` : ''}${simHTML()}`; }
  if (d.kind !== 'criatura') return `${powerHTML(previewCard())}${simHTML()}`;
  const me = previewCard(), pool = CARDS.filter(c => c.kind === 'criatura' && c.id !== d.id).sort((a, b) => a.name.localeCompare(b.name));
  const vs = pool.find(c => c.id === ED.vs) || pool.find(c => c.id === 'golem') || pool[0];
  if (!vs) return '';
  const rows = atksOf(me).map(a => `<tr><td>${esc(a.name)}</td><td>${LEVELS[a.lvl] ? LEVELS[a.lvl].n : ''} · ${a.lvl > 1 ? `a cada ${a.lvl} turnos` : 'todo turno'}</td><td><b>${a.support ? (a.fx.mend ? `+${a.fx.mend} de Vida` : 'suporte') : E.previewDmg(me, a, vs)}</b></td></tr>`).join('');
  const back = atksOf(vs).filter(a => !a.support).reduce((v, a) => Math.max(v, E.previewDmg(vs, a, me)), 0);
  const arm = c => (c.passives || []).reduce((v, p) => v + (p.k === 'couraca' ? +p.n || 0 : 0), 0);
  return `<div class="ff-row">${fld('Contra', sel('id="edvs"', vs.id, pool.map(c => [c.id, `${c.name}${c.custom ? ' ★' : ''} — ${lineage(c)}`])), { w: 'w3' })}</div>
    <table class="ff-tbl"><tr><th>Habilidade</th><th>Recarga</th><th>Dano em ${esc(vs.name)}</th></tr>${rows || '<tr><td colspan="3">Sem habilidades.</td></tr>'}</table>
    <p class="ff-hint">${arm(vs) ? `${esc(vs.name)} recebe menos dano: <b>−${arm(vs)}</b><br>` : ''}
      O golpe mais forte de ${esc(vs.name)} em você: <b>${back}</b> de dano (você tem ${me.hp} de Vida).</p>
    ${powerHTML(me)}${simHTML()}`;
}
function warnHTML() {
  const w = warningsOf(ED.def, previewCard());
  return w.length ? `<ul class="ff-warn">${w.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="ff-ok">✓ Tudo certo com esta carta.</p>';
}

/* ---------------- enquadrar a arte ---------------- */
// medidas da imagem e da área da arte na prévia (espera a imagem carregar)
function whenArt(fn) {
  const img = $('#fpv .art-img'); if (!img) return;
  const run = () => { const b = img.parentElement; if (img.isConnected && img.naturalWidth) fn({ w: img.naturalWidth, h: img.naturalHeight, W: b.clientWidth, H: b.clientHeight, zoom: (+ED.def.look.artZoom || 100) / 100 }); };
  if (img.complete) run(); else img.addEventListener('load', run, { once: true });
}
function fitArt({ w, h, W, H }) {
  const z = Math.ceil(Math.max(W / w, H / h) * 100);
  Object.assign(ED.def.look, { artX: 0, artY: 0, artZoom: Math.max(5, Math.min(600, z)) }); edChanged(true);
}

/* ---------------- formulário ---------------- */
/* ---------- editor de uma habilidade (ou do efeito de um item) ----------
   Nome, alcance e área em botões; o grau sai do número de efeitos; o resto é o texto: os efeitos fazem parte da frase (js/skill-text.js). Embaixo,
   o que o jogo entendeu e o menu ☰ com a tabela de efeitos. i = posição da habilidade, ou 'u' no item. */
// "Só para": uma Raça, Classe ou Elemento
const groupSel = (attr, w, must) => `<select class="fi" ${attr}>${must ? '' : opt('', 'Qualquer grupo', w || '')}${['race', 'cls', 'type'].map(x => AXES.find(a => a.k === x)).map(A2 => `<optgroup label="${A2.n}">${(A2.k === 'type' ? A2.list : [...new Set([...axisInUse(A2.k === 'cls' ? 1 : 0), ...(String(w || '').startsWith(A2.k + ':') ? [String(w).split(':')[1]] : [])])]).map(k => opt(`${A2.k}:${k}`, A2.name(k), w || '')).join('')}</optgroup>`).join('')}</select>`;
const WHO_FX = { hit: 'Alvo', aid: 'Aliado', bane: 'Custo no aliado', self: 'Este personagem', allies: 'Todos os seus' };
// o que o jogo vai fazer, lido do texto; aqui se troca quem recebe e para qual grupo vale
function readHTML(a, i, item) {
  const R = readSkill(a, skillText(a, item), item), L = [], F = (j, k) => `data-ab="${i}" data-fx="${j}" data-k="${k}"`;
  if (a.coin) L.push('<li><b>Moeda</b> se sair coroa, não funciona</li>');
  if (a.kind !== 'support' && a.area !== 'none' && +a.dmg) L.push(`<li><b>Alvo</b> ${+a.dmg} de dano</li>`);
  if (a.kind === 'support' && +a.mend) L.push(`<li><b>Aliado</b> +${+a.mend} de Vida</li>`);
  rowsOf(a, item).forEach((e, j) => { const x = fxInfo(e.k), [f, st] = e.k.split(':');
    const alt = FX_PLACES[f] ? ['self', 'aid', 'allies'].filter(p => STATUS[st].neg === false && fxFits(`${p}:${st}`, a.kind, a.area, item)) : [];
    L.push(`<li>${alt.length > 1 ? `<select class="fi" ${F(j, 'p')} aria-label="Quem recebe">${alt.map(p => opt(p, WHO_FX[p], f)).join('')}</select>` : e.k === 'if' ? '<b>Condicional</b>' : WHO_FX[f] ? `<b>${WHO_FX[f]}</b>` : ''}
      <span>${esc(cap1(fxExplain({ ...e, w: x.group ? e.w : '' }, a, item)))}</span>${x.only ? groupSel(F(j, 'w') + ` aria-label="${x.group ? 'Grupo' : 'Só para'}"`, e.w, x.group) : ''}</li>`); });
  return `${L.length ? `<ul class="ff-read">${L.join('')}</ul>` : '<p class="ff-hint">Ainda não faz nada no jogo: escreva o dano ("Causa 15 de dano") ou toque num efeito do menu.</p>'}
    ${R.bad.map(b => `<p class="ff-bad">⚠ “${esc(b.t)}”: ${esc(b.why)}.</p>`).join('')}`;
}
/* montador das condicionais: [quem] [o que se mede] [sinal] [valor] -> [efeito]. As escolhas ficam em ED.cq até tocar em "Pôr no texto" */
const CQ_SIGN = { '<': 'menos de', '>': 'mais de', '=': 'exatamente' };
function cqNow(a, item) {   // as escolhas, arrumadas para o que cabe nesta habilidade
  const c = ED.cq = { a: 'alvo', m: 'vida', o: '<', v: '10', w: 'type:fogo', fk: '', n: 3, ...(ED.cq || {}) };
  const whos = Object.keys(CQ_WHO).filter(k => cqFits({ a: k }, a.area, item)); if (!whos.includes(c.a)) c.a = whos[0];
  const ms = [...cqMs(c.a).filter(m => cqFits({ a: c.a, m }, a.area, item)), ...(cqChar(c.a) ? ['vs'] : [])]; if (!ms.includes(c.m)) c.m = ms[0];
  const ref = c.m !== 'dist' && cqFits({ a: c.a, m: c.m, v: 'outro' }, a.area, item);
  if ((c.v === 'outro' && !ref) || (cqPct(c.v) && c.m !== 'vida')) c.v = '3';
  const fks = ['dmg', 'cura', ...FX_LIST].filter(k => doFits(k, a.kind, a.area, item)); if (!fks.includes(c.fk)) c.fk = fks[0];
  const q = cqFix(c.m === 'vs' ? { a: c.a, o: 'vs', w: c.w } : { a: c.a, m: c.m, o: c.o, v: c.v });
  const one = DO_NUM[c.fk] ? { k: c.fk, n: +c.n || 3 } : { ...newFx(c.fk), ...(fxInfo(c.fk).num ? { n: +c.n || fxInfo(c.fk).num[1] } : {}) };
  return { c, whos, ms, ref, fks, e: q && { k: 'if', t: 1, n: 0, c: 0, q, do: [one] } };
}
const cqFkName = (k, item) => (k === 'dmg' ? '+N de dano' : k === 'cura' ? '+N de Vida' : cap1(fxSay(newFx(k), item)));
function condHTML(a, i, item) {
  const { c, whos, ms, ref, fks, e } = cqNow(a, item), sel = (k, l) => `<select class="fi" data-cq="${k}" data-i="${i}">${l.map(([v, n]) => opt(v, n, c[k])).join('')}</select>`;
  const kind = c.v === 'outro' ? c.v : cqPct(c.v) ? 'pct' : 'n', other = CQ_WHO[CQ_OTHER[c.a]], num = DO_NUM[c.fk] || fxInfo(c.fk).num;
  const groups = ['type', 'race', 'cls'].map(x => AXES.find(y => y.k === x)).map(A2 => `<optgroup label="${A2.n}">${A2.list.map(k => opt(`${A2.k}:${k}`, A2.name(k), c.w)).join('')}</optgroup>`).join('');
  return `<div class="ff-cq">
    <label><small>Quem</small>${sel('a', whos.map(k => [k, cap1(CQ_WHO[k].slice(2))]))}</label>
    <label><small>O que se mede</small>${sel('m', ms.map(m => [m, m === 'vs' ? 'VS (grupo ou efeito)' : cap1(CQ_M[m].n)]))}</label>
    ${c.m === 'vs' ? `<label class="w"><small>É de / tem</small><select class="fi" data-cq="w" data-i="${i}">${groups}<optgroup label="Efeito">${opt('st:neg', 'Um efeito negativo', c.w)}${opt('st:pos', 'Um efeito positivo', c.w)}${STATUS_KEYS.map(k => opt('st:' + k, STATUS[k].n, c.w)).join('')}</optgroup></select></label>`
    : `<label class="w"><small>Sinal</small>${sel('o', Object.keys(CQ_SIGN).map(k => [k, `${k}  ${kind === 'outro' ? { '<': 'menos que', '>': 'mais que', '=': 'igual a' }[k] : CQ_SIGN[k]}`]))}</label>
    <label class="w"><small>Valor</small><span class="ff-row"><select class="fi" data-cq="vk" data-i="${i}">${opt('n', 'Número', kind)}${c.m === 'vida' ? opt('pct', '% da Vida', kind) : ''}${ref ? opt('outro', cap1(other), kind) : ''}</select>${kind !== 'outro' ? `<input class="fi" type="number" min="0" max="${kind === 'pct' ? 100 : 99}" data-cq="v" data-i="${i}" value="${parseInt(c.v, 10) || 0}" aria-label="Valor">` : ''}</span></label>`}
    <label class="w"><small>Efeito</small><span class="ff-row">${sel('fk', fks.map(k => [k, cqFkName(k, item)]))}${num ? `<input class="fi" type="number" min="1" max="60" data-cq="n" data-i="${i}" value="${+c.n || 3}" aria-label="Quanto">` : ''}</span></label>
    <p class="ff-cq-say w">${e ? esc(cap1(fxSay(e, item))) + '.' : 'Escolha um valor.'}</p>
    <button type="button" class="pill w" data-act="edCond" data-i="${i}" ${e ? '' : 'disabled'}>Pôr no texto</button></div>`;
}
// a tabela de efeitos: tocar numa linha põe o efeito no texto, onde está o cursor
const FX_GROUPS = [['Dano e cura', k => ['DANO', 'CURA', 'heal', 'healAll'].includes(k)], ['No alvo', 'hit'], ['No aliado', 'aid'], ['Neste personagem', 'self'], ['Em todos os seus', 'allies'],
  ['Golpe', k => ['pierce', 'notaunt', 'MOEDA'].includes(k)], ['Ações', 'act'], ['Custo no aliado', 'bane']];
const basePhrase = (k, a) => (k === 'DANO' ? `Causa ${(a.area !== 'none' && dmgBase(a.area, a.lvl, a.range, edRace())) || DMG_MIN} de dano` : k === 'CURA' ? `+${HP_MIN} de Vida` : '');
// a mira em que o efeito cabe junto com o que a habilidade já faz ('' = não cabe)
function fxKind(k, a, item) {
  const none = a.area === 'none', fit = kind => (k === 'DANO' ? kind === 'attack' && !none && !+a.dmg : k === 'CURA' ? kind === 'support' && !none && !+a.mend : k === 'MOEDA' ? !a.coin : fxFits(k, kind, a.area, item));
  const other = a.kind === 'support' ? 'attack' : 'support'; if (fit(a.kind)) return a.kind;
  return !none && fit(other) && !(other === 'support' ? +a.dmg : +a.mend) && rowsOf(a, item).every(e => fxFits(e.k, other, a.area, item, e)) ? other : '';
}
function menuHTML(a, i, item) {
  const keys = ['DANO', 'CURA', 'MOEDA', ...FX_LIST.filter(k => !FX_GONE.includes(k))]; let off = false;
  const body = FX_GROUPS.map(([g, t]) => { const l = keys.filter(k => (typeof t === 'string' ? k.startsWith(t + ':') : t(k))).filter(k => FX_GEN.includes(k) || ['attack', 'support'].some(m => Object.keys(AREAS).some(ar => fxFits(k, m, ar, item))));
    const rows = l.map(k => { const ok = fxKind(k, a, item), st = STATUS[FX_PLACES[k.split(':')[0]] ? k.split(':')[1] : '']; off = off || !ok;
      const ph = k === 'MOEDA' ? cap1(COIN_TXT) : basePhrase(k, a) || cap1(fxSay(newFx(k), item));
      const what = FX_GEN.includes(k) ? '' : cap1(FX_PLACES[k.split(':')[0]] ? STATUS[k.split(':')[1]].d : fxExplain(newFx(k), { ...a, kind: ok || a.kind }, item));
      return `<tr ${ok ? `data-act="edPut" data-i="${i}" data-fk="${k}"` : 'class="off"'}><td><button type="button" ${ok ? '' : 'disabled'}>${st ? st.ic + ' ' : ''}${esc(ph)}</button></td><td>${esc(what)}</td></tr>`; });
    return l.length ? `<details data-grp="${esc(g)}" ${(ED.grp || ['Dano e cura', 'No alvo']).includes(g) ? 'open' : ''}><summary>${g} <small>${l.length}</small></summary><table class="ff-fxt">${rows.join('')}</table></details>` : ''; }).join('');
  return `<p class="ff-hint">Toque num efeito para pôr no texto, onde está o cursor. Dano, Vida e escudo são só o número: “aplica −6 de Vida por 3 turnos”, “concede +3 de escudo por 2 turnos”. “+3 de Vida” sem turnos é a cura na hora. Nos outros, os turnos só aparecem quando não são ${STD_T}.${off ? ' Apagados: não cabem nesta área ou não combinam com o que a habilidade já faz.' + (a.area === 'none' ? '' : a.kind === 'support' ? ' Para dano e efeitos negativos, mude o Alvo para Inimigos.' : ' Para cura e efeitos no aliado, mude o Alvo para Aliados.') : ''}</p>
    <details data-grp="Condicional" ${(ED.grp || []).includes('Condicional') ? 'open' : ''}><summary>Condicional <small>Se…</small></summary>${condHTML(a, i, item)}</details>${body}`;
}
const FX_GEN = ['DANO', 'CURA', 'MOEDA'];
function txtHTML(a, i, item) {
  return `<small class="ff-lbl">${item ? 'Texto do item' : 'Texto da habilidade'} (os efeitos fazem parte da frase)</small>
    <textarea class="fi ff-ta" rows="4" data-ab="${i}" data-k="txt" placeholder="Ex.: Causa 15 de dano e aplica Silenciado.">${esc(skillText(a, item))}</textarea>
    <div data-read="${i}">${readHTML(a, i, item)}</div>
    <details class="ff-menu" data-menu="${i}" ${ED.menu === String(i) ? 'open' : ''}><summary>☰ Efeitos</summary><div data-menub="${i}">${menuHTML(a, i, item)}</div></details>`;
}
/* põe um efeito da tabela no texto: no fim ele entra na frase ("Causa 15 de dano, aplica Lento e compra 2 cartas."); com o
   cursor no meio, entra ali. O primeiro número dele fica selecionado. O dano e a cura vão sempre no começo. */
function putFx(i, a, k, item, live) {
  const kind = fxKind(k, a, item); if (!kind) return;
  toFxs(a, item); if (live != null && live !== skillText(a, item)) setSkill(a, live, item);
  const spans = [], s = skillText(a, item, spans), t = skillTokens(a, item); let caret = ED.caret && ED.caret.i === String(i) ? ED.caret.p : s.length;
  spans.forEach(([x, y]) => { if (caret > x && caret < y) caret = y; });   // nunca no meio de outro efeito
  a.note = ''; if (a.area !== 'none') a.kind = kind;
  if (k === 'MOEDA') { a.coin = true; a.txt = `{moeda}. ${t}`.trim(); }
  else if (FX_GEN.includes(k)) { const n = +basePhrase(k, a).match(/\d+/)[0], m = k === 'DANO' ? 'Causa {dano} de dano' : '+{cura} de Vida'; a[k === 'DANO' ? 'dmg' : 'mend'] = n;
    const f = t.match(/^\{efeito (\d+)\}/i); a.txt = !t ? m + '.' : m + (f && !a.fxs[f[1] - 1].k.startsWith('bane:') ? (/^\{[^}]*\}(, | e )/.test(t) ? ', ' : ' e ') : '. ') + t; }
  else {
    const was = a.fxs.slice(), m = `{efeito ${a.fxs.push(newFx(k))}}`, bane = x => x && x.k.startsWith('bane:');
    if (!t) a.txt = txtTemplate({ ...a, txt: '' }, item);
    else if (caret >= s.replace(/[.\s]+$/, '').length) {   // no fim: continua a última frase, se ela já diz algo do jogo
      const b = t.replace(/[.\s]+$/, ''), l = b.match(/\{\s*(dano|cura|efeito)\s*(\d*)\s*\}[^.!?{}]*$/i);
      a.txt = l && !bane({ k }) && !(l[1] === 'efeito' && bane(was[(+l[2] || 1) - 1])) ? `${b.replace(/ e (\{efeito \d+\})$/, ', $1')} e ${m}.` : `${b}${/[!?]$/.test(b) ? '' : '.'} ${m}.`;
    } else { let d = 0; spans.forEach(([x, y, , len]) => { if (caret >= y) d += y - x - len; });
      const L = t.slice(0, caret - d), R = t.slice(caret - d); a.txt = L + (/\S$/.test(L) && /^(, | e )\{/.test(R) ? ', ' : L && !/\s$/.test(L) ? ' ' : '') + m + (R && !/^[\s.,;:!?)]/.test(R) ? ' ' : '') + R; }
  }
  const now = [], out = skillText(a, item, now), q = FX_GEN.includes(k) ? (k === 'MOEDA' ? null : [0, out.length]) : now.find(x => x[2] === a.fxs.length), n = q && out.slice(q[0], q[1]).match(/\d+/);
  const p = n ? q[0] + n.index : q ? q[1] : out.length; ED.caret = { i: String(i), p, ...(n ? { e: p + n[0].length } : {}), go: true };
}
// só o que depende do texto muda na tela: refazer o formulário tiraria o cursor do lugar
function skillRefresh(i, el = document) {
  const a = abilAt(i), item = i === 'u', r = el.querySelector(`[data-read="${i}"]`), m = el.querySelector(`[data-menub="${i}"]`);
  const w = el.querySelector(`[data-mira="${i}"]`); if (w) w.innerHTML = miraHTML(a, i);   // o texto também pode trocar a mira
  if (r) r.innerHTML = readHTML(a, i, item); if (m) m.innerHTML = menuHTML(a, i, item);
}
/* o grau é escolhido no Editor (botões Grau); só sobe sozinho quando um efeito exige um grau mínimo (grauRule) */
const edRace = () => (ED.def ? cardInfo(ED.def).race : '');
const setGrau = a => { a.lvl = Math.min(3, Math.max(+a.lvl || 1, grauRule(a))); delete a.slow; };
function grauHTML(a, i) {
  const l = LEVELS[a.lvl] ? +a.lvl : 1, g = grauRule(a), why = grauWhy(a);
  return `<small class="ff-lbl">Grau</small>
    <div class="ff-seg">${[1, 2, 3].map(v => `<button type="button" class="${v === l ? 'on' : ''}" data-act="edLvl" data-i="${i}" data-v="${v}" ${v < g ? 'disabled' : ''}>${v} · ${v === 1 ? 'todo turno' : `a cada ${v} turnos`}</button>`).join('')}</div>
    <p class="ff-hint ff-grau"><b style="background:${LEVELS[l].c}">Grau ${l}</b> ${l < g ? `pela regra é no mínimo ${g} (${why})` : why ? `${why}. ` : ''}${a.kind !== 'support' ? `Dano base do grau ${l}: ${dmgBase('single', l)} (grau 1 6, grau 2 9, grau 3 12), sem custo de Vida.` : ''}</p>`;
}
// quanto a habilidade sozinha desconta de Vida
function costHTML(a) {
  let cost = 0; try { const c = customToCard({ ...ED.def, abil: [a], pass: [] }); cost = Math.round(HP_BASE(starOf(c)) - hpRule({ ...c, mov: 1 }).hp); } catch (e) { /* carta incompleta */ }
  return `<p class="ff-hint">${cost < 0 ? `Devolve ${-cost}` : `Desconta ${cost}`} de Vida (só a habilidade mais cara da carta conta).${a.kind !== 'support' && a.area !== 'none' ? ` Dano base do grau: ${dmgBase('single', a.lvl)} (sem custo); cada 3 de dano acima dele tiram 1 de Vida.` : a.kind === 'support' ? ` Cura base: ${CURE_BASE}. Cada 1 de cura tira ${HP_CURE} de Vida.` : ''} Alcance: meia distância −${HP_DIST.mid}, distância −${HP_DIST.ranged}. Área: perfuração e linha de frente −${HP_AREA.line}, todos −${HP_AREA.all}. Bônus (±${STATUS.furia.pow}): cada 3 tiram 1 de Vida.</p>`;
}
// quem a habilidade mira: inimigos (dano e efeitos negativos) ou aliados (cura e efeitos positivos)
const miraHTML = (a, i) => [['attack', 'Inimigos', 'dano e efeitos negativos'], ['support', 'Aliados', 'cura e efeitos positivos']]
  .map(([k, n, h]) => `<button type="button" class="${(a.kind === 'support') === (k === 'support') ? 'on' : ''}" data-act="edMira" data-i="${i}" data-v="${k}">${n}<small>${h}</small></button>`).join('');
/* troca a mira: os efeitos positivos em si passam para o aliado (e o contrário), sai o que não cabe, e o dano dá lugar à cura (ou o
   contrário) quando não sobra efeito nenhum. O texto é escrito de novo. Devolve quantos efeitos saíram. */
function setMira(a, kind, item) {
  toFxs(a, item); const n = a.fxs.length, sup = kind === 'support', [from, to] = sup ? ['self:', 'aid:'] : ['aid:', 'self:'];
  a.kind = kind; a.fxs = a.fxs.map(e => (e.k.startsWith(from) && FX_LIST.includes(to + e.k.slice(from.length)) ? { ...e, k: to + e.k.slice(from.length) } : e)).filter(e => fxFits(e.k, kind, a.area, item, e));
  a.dmg = sup ? 0 : dmgBase(a.area, a.lvl, a.range, edRace()) || DMG_MIN; a.mend = sup && !a.fxs.length ? HP_MIN : 0;
  a.note = ''; a.txt = ''; a.txt = txtTemplate(a, item);
  return n - a.fxs.length;
}
// uma habilidade de personagem (i = posição) ou o efeito de um item (i = 'u': sem nome, nível nem alcance; pode ser sem alvo)
function abilityHTML(a, i, n) {
  const item = i === 'u', A_ = k => `data-ab="${i}" data-k="${k}"`, lv = LEVELS[a.lvl] || LEVELS[1];
  const btn = (k, v, h, st = '') => `<button type="button" class="${a[k] == v ? 'on' : ''}" ${st} data-act="edAb" data-i="${i}" data-k="${k}" data-v="${v}">${h}</button>`;
  return `<div class="ff-atk" style="--lc:${lv.c}">
    ${item ? '' : `<small class="ff-lbl">Nome</small>
    <div class="ff-atk-h">${txtIn(`class="fi ff-an" ${A_('name')}`, a.name, 'Nome da habilidade')}
      <button type="button" class="ff-x" data-act="edAbMove" data-i="${i}" data-d="-1" ${i ? '' : 'disabled'} title="Subir">↑</button>
      <button type="button" class="ff-x" data-act="edAbMove" data-i="${i}" data-d="1" ${i < n - 1 ? '' : 'disabled'} title="Descer">↓</button>
      <button type="button" class="ff-x" data-act="edAbDup" data-i="${i}" title="Duplicar">⧉</button>
      <button type="button" class="ff-x" data-act="edAbDel" data-i="${i}" title="Remover">${icon('close')}</button></div>
    <div data-grau="${i}">${grauHTML(a, i)}</div>
    <small class="ff-lbl">Alcance</small>
    <div class="ff-seg ff-areas">${RANGES.map(r => btn('range', r, `${areaHTML('single', r, true)}<small>${REACH_NAMES[r]}</small>`)).join('')}</div>`}
    <small class="ff-lbl">Área</small>
    <div class="ff-seg ff-areas">${(item ? [...AREA_ORDER, 'none'] : AREA_ORDER).map(ar => btn('area', ar, `${areaHTML(ar, 'melee', true)}<small>${ar === 'none' ? 'Sem alvo' : AREAS[ar].n}</small>`)).join('')}</div>
    ${a.area === 'none' ? '' : `<small class="ff-lbl">Alvo</small>
    <div class="ff-seg" data-mira="${i}">${miraHTML(a, i)}</div>`}
    ${txtHTML(a, i, item)}
    ${item ? '' : `<div data-cost="${i}">${costHTML(a)}</div>`}</div>`;
}
// habilidade passiva: qual é, o valor e um nome opcional (sem nome, usa o da passiva)
function passiveHTML(p, i, n) {
  const P_ = k => `data-pv="${i}" data-k="${k}"`;
  return `<div class="ff-atk ff-pas">
    <div class="ff-atk-h">${txtIn(`class="fi ff-an" ${P_('name')}`, p.name, 'Nome (opcional)')}
      <button type="button" class="ff-x" data-act="edPasMove" data-i="${i}" data-d="-1" ${i ? '' : 'disabled'} title="Subir">↑</button>
      <button type="button" class="ff-x" data-act="edPasMove" data-i="${i}" data-d="1" ${i < n - 1 ? '' : 'disabled'} title="Descer">↓</button>
      <button type="button" class="ff-x" data-act="edPasDel" data-i="${i}" title="Remover">${icon('close')}</button></div>
    <div class="ff-row">${fld('O que faz', sel(P_('k'), p.k, Object.entries(PASSIVES).map(([k, f]) => [k, f.n])), { w: 'w2' })}${fld('Valor', numIn(P_('n'), p.n, 0, 30))}${PASSIVES[p.k].only ? fld('Só para', groupSel(P_('w'), p.w)) : ''}</div>
  </div>`;
}
/* História: a narrativa (texto de ambientação), a missão e até 3 recompensas.
   Os mapas são as cartas de terreno do catálogo; "Leve um personagem" aceita um grupo ou uma carta. */
function histFormHTML(d, flavor) {
  const H = d.hist = normalizeHist(d.hist), maps = CARDS.filter(c => c.kind === 'terreno');
  const seg = `<div class="ff-sec"><h4>Tipo de História</h4>
    <div class="ff-seg">${[['conto', 'Conto', 'um efeito, uma vez'], ['missao', 'Missão', 'personagem que pede algo']].map(([k, n, h]) => `<button type="button" class="${H.sub === k ? 'on' : ''}" data-act="edHistSub" data-k="${k}">${n}<small>${h}</small></button>`).join('')}</div>
  </div>`;
  if (H.sub === 'conto') { const r = H.req, R = CONTO_REQ[r.k], Q = k => `data-hq="${k}"`;
    return `${seg}<div class="ff-sec"><h4>Pré-requisito</h4>
    <div class="ff-row">${fld('O que precisa', sel(Q('k'), r.k, Object.entries(CONTO_REQ).map(([k, x]) => [k, x.n])), { w: 'w3' })}</div>
    <div class="ff-row">${R.one ? '' : fld('Quantidade', numIn(Q('n'), r.n, 1, 20))}${R.w ? fld('Só personagens de', groupSel(Q('w'), r.w), { w: 'w2' }) : ''}</div>
    ${R.ter ? `<div class="ff-row">${fld('Mapa (terreno em jogo)', sel(Q('ter'), r.ter || '', [['', 'Qualquer terreno'], ...maps.map(c => [c.id, c.name])]), { w: 'w3' })}</div>` : ''}
    <p class="ff-hint">${esc(reqText(r))} Sem o pré-requisito, o Conto não pode ser jogado.</p>
  </div>
  <div class="ff-sec"><h4>Efeito do Conto</h4>
    ${abilityHTML(itemUseOf(d), 'u')}
    <p class="ff-hint" id="edfxhint">${esc(fxHint(d))} O Conto faz o efeito uma vez e vai para o descarte, como um Consumível; não passa a vez.</p>
  </div>

  ${flavor}

  <div class="ff-sec"><h4>Teste em batalha</h4><div id="edtest">${testHTML()}</div></div>`; }
  const m = H.mis, M = HIST_MIS[m.k], A = k => `data-hm="${k}"`;
  const chars = CARDS.filter(c => c.kind === 'criatura').sort((a, b) => a.name.localeCompare(b.name));
  return `${seg}<div class="ff-sec"><h4>Missão</h4>
    <div class="ff-row">${fld('❤ Pontos de Vida', numIn('data-l="hp"', d.look.hp, 1, 200))}</div>
    <div class="ff-row">${fld('O que pede', sel(A('k'), m.k, Object.entries(HIST_MIS).map(([k, x]) => [k, x.n])), { w: 'w3' })}</div>
    <div class="ff-row">${M.one ? '' : fld('Quantidade', numIn(A('n'), m.n, 1, 200))}
      ${M.w && !m.id ? fld('Só personagens de', groupSel(A('w'), m.w), { w: 'w2' }) : ''}</div>
    ${M.card ? `<div class="ff-row">${fld('Ou uma carta', sel(A('id'), m.id || '', [['', 'Nenhuma (vale o grupo)'], ...chars.map(c => [c.id, c.name])]), { w: 'w3' })}</div>` : ''}
    ${M.ter ? `<div class="ff-row">${fld('Mapa (terreno em jogo)', sel(A('ter'), m.ter || '', [['', 'Escolha um terreno'], ...maps.map(c => [c.id, c.name])]), { w: 'w3' })}</div>` : ''}
    <p class="ff-hint">${esc(misText(m))} A missão só conta o que acontece depois que a carta entra${M.end ? ', e é conferida no fim do seu turno' : ''}.
      ${M.ter ? 'O mapa é o terreno na mesa (o seu ou o do adversário).' : ''}</p>
  </div>
  <div class="ff-sec"><h4>Recompensa</h4>
    ${H.rew.map((r, i) => `<div class="ff-row">${fld('Recompensa', sel(`data-hr="${i}" data-k="k"`, r.k, Object.entries(REWARDS).map(([k, x]) => [k, x.n])), { w: 'w2' })}
      ${fld('Valor', numIn(`data-hr="${i}" data-k="n"`, r.n, 1, 20))}
      ${REWARDS[r.k].w ? fld('Só para', groupSel(`data-hr="${i}" data-k="w"`, r.w), { w: 'w2' }) : ''}
      ${H.rew.length > 1 ? `<button type="button" class="ff-x" data-act="edRewDel" data-i="${i}" title="Remover">${icon('close')}</button>` : ''}</div>`).join('')}
    ${H.rew.length < 3 ? '<div class="ff-row"><button type="button" class="pill ff-add" data-act="edRewAdd">＋ Recompensa</button></div>' : ''}
    <p class="ff-hint">A Missão é colocada em campo como um personagem, mas não luta: tem Vida, pode ser atacada e não tem habilidades.
      Concluída, a recompensa vale até o fim do jogo e a Missão sai do campo. Se ela cair antes, a missão se perde.</p>
  </div>

  ${flavor}

  <div class="ff-sec"><h4>Teste em batalha</h4><div id="edtest">${testHTML()}</div></div>`;
}
// terreno: cenário, Vida e o efeito que ele dá enquanto está em jogo
function terrainFormHTML(d, flavor) {
  const T = d.ter || newTer(), base = T.st === 'base', s = base ? TER_BASE : STATUS[T.st], T_ = k => `data-tr="${k}"`;
  return `<div class="ff-sec"><h4>Terreno</h4>
    <div class="ff-row">${fld('❤ Pontos de Vida', numIn('data-l="hp"', d.look.hp, 1, 200))}</div>
    <div class="ff-row">${fld('Efeito', sel(T_('st'), T.st, [...TER_STATUS.map(k => [k, `${STATUS[k].ic} ${STATUS[k].n}`]), ['base', `${TER_BASE.ic} ${TER_BASE.n}`]]), { w: 'w2' })}${!base && s.pow ? fld(s.lbl, numIn(T_('n'), +T.n || s.pow, 1, 20)) : ''}</div>
    <div class="ff-row">${fld('Área', sel(T_('area'), T.area || 'r1', Object.entries(TER_AREA).map(([k, a]) => [k, a.n])), { w: 'w2' })}</div>
    ${base ? '' : `<div class="ff-row">${fld('Quem recebe', sel(T_('who'), T.who, Object.entries(TER_WHO).map(([k, n]) => [k, cap1(n)])), { w: 'w2' })}</div>`}
    <p class="ff-hint">${s.ic} ${cap1(s.d)}. O efeito vale enquanto o terreno estiver em jogo, só na área dele: casas vizinhas, até 2 casas ao redor, a fila dele (a coluna, de cima a baixo) ou a linha dele (de um lado ao outro)${base ? '' : ' ("seus" = de quem jogou o terreno)'}.
      O terreno vai numa casa vazia da primeira fila de quem joga (1 por jogador de cada vez), ocupa a casa e pode ser atacado por habilidades de alvo único e de área "todos". Jogar um terreno não gasta pontos de ação.</p>
  </div>

  ${flavor}

  <div class="ff-sec"><h4>Teste em batalha</h4><div id="edtest">${testHTML()}</div></div>`;
}
/* ---------- Runa (opção frase): o texto escrito, o que o jogo entendeu e o menu ☰ Etiquetas ---------- */
const runeTxtOf = d => (typeof d.rtxt === 'string' ? d.rtxt : equipText(d.pass));
function runeReadHTML(d) {
  const R = parseRune(runeTxtOf(d)), when = x => (x.q === 'calmo' ? RUNE_Q.calmo.n.replace('N', x.qn) : RUNE_Q[x.q].n);
  return `<small class="ff-lbl">O que o jogo entendeu</small>${R.tags.length ? `<ul class="ff-read">${R.tags.map(x => `<li><b>${esc(when(x))}</b><span>${runeIc(x)} ${esc(cap1(RUNE_FX[x.k].say(x)))}</span></li>`).join('')}</ul>`
    : '<p class="ff-hint">Ainda não faz nada no jogo: escreva uma frase (“Ao atacar: aplica Silenciado no alvo.”) ou toque numa etiqueta do menu.</p>'}
    ${R.bad.map(b => `<p class="ff-bad">⚠ “${esc(b.t)}”: ${esc(b.why)}.</p>`).join('')}`;
}
function runeMenuHTML() {
  const body = Object.entries(RUNE_Q).map(([q, Q]) => { const g = 'r:' + q;
    const rows = Q.fx.map(k => { const F = RUNE_FX[k];
      return `<tr data-act="edRuneAdd" data-q="${q}" data-k="${k}"><td><button type="button">${runeIc({ q, k })} ${esc(runeText({ q, k }))}</button></td><td>${esc(F.n)}</td></tr>`; });
    return `<details data-grp="${g}" ${(ED.grp || []).includes(g) ? 'open' : ''}><summary>${esc(Q.n)} <small>${Q.fx.length}</small></summary><table class="ff-fxt">${rows.join('')}</table></details>`; }).join('');
  return `<p class="ff-hint">Toque numa etiqueta para pôr a frase dela no texto. Depois mude os números e o estado na frase (“aplica Silenciado por 2 turnos no alvo”).</p>${body}`;
}
// de quem a carta pode evoluir: os personagens com uma estrela a menos (menos ela mesma), pelo nome
const evoChoices = d => CARDS.filter(c => c.kind === 'criatura' && c.id !== d.id && c.active !== false && starOf(c) === starOf(d) - 1)
  .sort((a, b) => a.name.localeCompare(b.name)).map(c => [c.id, c.name]);
function editorFormHTML() {
  const d = ED.def, L = d.look, I = cardInfo(d), isCr = d.kind === 'criatura';
  const Lk = k => `data-l="${k}"`, G = k => `data-g="${k}"`;
  const flavor = `<div class="ff-sec"><h4>Flavor</h4>
    ${fld('Texto de ambientação da carta', `<textarea class="fi ff-ta it" rows="2" ${Lk('flavorText')}>${esc(L.flavorText)}</textarea>`, { chk: 'chkFlavor' })}
  </div>`;   // um por carta, logo depois das habilidades
  const cols = [...new Set(CUSTOM.map(x => x.collection).filter(Boolean))];
  const chips = [['Raça', 0, axisInUse(0).map(k => RACES[k]), RACES[I.race]], ['Classe', 1, axisInUse(1).map(k => CLASSES[k]), CLASSES[I.cls]]];   // o Elemento saiu da carta
  return `
  ${BASE_CARDS[d.id] ? '' : `<div class="ff-sec"><h4>Tipo de carta</h4>
    <div class="ff-seg ff-kind">${[['criatura', 'Personagem'], ['item', 'Item'], ['terreno', 'Terreno'], ['historia', 'História']].map(([k, n]) => `<button type="button" class="${d.kind === k ? 'on' : ''}" data-act="edKind" data-k="${k}">${n}</button>`).join('')}</div>
  </div>`}

  <div class="ff-sec"><h4>Carta</h4>
    <div class="ff-row">${fld('Nome', txtIn(Lk('cardTitle'), L.cardTitle, 'Nome da carta'), { w: 'w3' })}</div>
    ${isCr ? `<div class="ff-f"><span>Raça • Classe</span><div class="ff-tags">
      ${chips.map(([g, pos, list, cur]) => `<div class="tg"><small>${g}</small>${list.map(n => { const k = axisKey(pos ? CLASSES : RACES, n);
        return `<span class="ff-ax"><button type="button" class="${n === cur ? 'on' : ''}" data-act="edClass" data-pos="${pos}" data-t="${esc(n)}">${esc(n)}</button><button type="button" class="ff-axb" data-act="edAxisRen" data-pos="${pos}" data-k="${k}" title="Renomear">✎</button><button type="button" class="ff-axb" data-act="edAxisDel" data-pos="${pos}" data-k="${k}" title="Remover">×</button></span>`; }).join('')}<span class="ff-newax"><input class="fi" data-newax="${pos}" maxlength="24" placeholder="${pos ? 'Nova classe' : 'Nova raça'}"><button type="button" data-act="edAxisNew" data-pos="${pos}">+ Nova</button></span></div>`).join('')}
      </div></div>` : ''}
    <div class="ff-f"><span>Cor da carta <small class="ink-sub">toque para escolher · com 2 ou mais, a carta fica em degradê na ordem dos números</small></span><div id="inkpick">${inkPickerHTML(L)}</div></div>
    <small class="ff-lbl">Formato</small>
    <div class="ff-seg">${[['', 'Padrão', 'arte na parte de cima'], ['full', 'Full art', 'arte na carta inteira']].map(([k, n, h]) => `<button type="button" class="${(L.layout || '') === k ? 'on' : ''}" data-act="edLayout" data-k="${k}">${n}<small>${h}</small></button>`).join('')}</div>
    <div class="ff-row">${L.layout === 'full' ? fld('Faixa do título', sel(Lk('nameStyle'), L.nameStyle === 'glass' ? 'glass' : '', NAME_STYLES), { w: 'w2' })
      : fld('Corpo da carta', sel(Lk('body'), L.body || '', BODY_STYLES), { w: 'w2' })}${fld('Fundo do texto', sel(Lk('textStyle'), L.textStyle || '', textStyles(L.layout === 'full')), { w: 'w2' })}</div>
    <div class="ff-row" style="margin-top:8px">${fld('Borda', sel(Lk('borderStyle'), L.borderStyle, BORDERS), { w: 'w2' })}${fld('Brilho', sel(Lk('foil'), L.foil || '', FOILS), { w: 'w2' })}</div>
  </div>

  <div class="ff-sec"><h4>Arte</h4>
    <div class="ff-row ff-art"><label class="pill ff-up">${icon('frame')} ${L.artSrc ? 'Trocar imagem' : 'Escolher imagem'}<input type="file" accept="image/*" id="edart" hidden></label>
      <label class="ff-ck"><input type="checkbox" data-l="chkArt" ${L.chkArt ? 'checked' : ''}>Mostrar</label></div>
    <div class="ff-row">${fld('Zoom %', numIn(Lk('artZoom'), L.artZoom, 5, 600, 1))}${fld('Posição X', numIn(Lk('artX'), L.artX, -2000, 2000, 5))}${fld('Posição Y', numIn(Lk('artY'), L.artY, -2000, 2000, 5))}</div>
    <p class="ff-hint">Dica: arraste a arte na prévia para enquadrar e use a rodinha para dar zoom. <button type="button" class="lnk" data-act="edArtFit">⤢ Preencher a área</button> · <button type="button" class="lnk" data-act="edArtReset">↺ Centralizar</button></p>
  </div>

  ${isCr ? `<div class="ff-sec"><h4>Números</h4>
    <div class="ff-row">${fld('★ Estrelas', sel(G('star'), String(starOf(d)), [1, 2, 3].map(n => [String(n), `${'★'.repeat(n)} ${n}`])))}${fld('❤ Pontos de Vida', numIn(Lk('hp'), L.hp, 1, 200))}${fld('Pé (casas)', sel(G('mov'), String(movOf(d)), Array.from({ length: MOV_MAX }, (_, i) => [String(i + 1), String(i + 1)])))}</div>
    ${starOf(d) > 1 ? `<div class="ff-row">${fld('Evolui de', sel(G('evo'), d.evo || '', [['', '— escolha —'], ...evoChoices(d)]), { w: 'w3' })}</div>` : ''}
    <p class="ff-hint">Vida base: 1 estrela ${HP_BASE(1)}, 2 estrelas ${HP_BASE(2)}, 3 estrelas ${HP_BASE(3)}, menos a habilidade mais cara e o pé (−${HP_MOV} por casa acima de 1). ${STAR_ABIL_TXT[starOf(d)].replace(/^./, m => m.toUpperCase())}. ${starOf(d) > 1 ? `Entra no lugar da carta de ${starOf(d) - 1} ${starOf(d) === 2 ? 'estrela' : 'estrelas'} de quem evolui, com o dano que ela tinha.` : ''} O pé é até quantas casas ela anda numa ação (1 ponto de ação).</p>
  </div>

  <div class="ff-sec"><h4>Habilidades</h4>
    ${(d.pass || []).map((p, i, L) => passiveHTML(p, i, L.length)).join('')}
    ${d.abil.map((a, i) => abilityHTML(a, i, d.abil.length)).join('') || '<p class="ff-hint">Nenhuma habilidade: a carta não pode agir.</p>'}
    <div class="ff-row"><button type="button" class="pill ff-add" data-act="edAbAdd">＋ Habilidade</button><button type="button" class="pill ff-add" data-act="edPasAdd">＋ Passiva</button></div>
    <p class="ff-hint">Cada jogador tem ${E.TAC.ap} pontos de ação por turno: andar, atacar, curar e usar bônus custam 1 ponto, e cada habilidade só pode ser usada uma vez por turno. Depois de usada, ela recarrega: grau 1 volta no turno seguinte, grau 2 a cada 2 turnos, grau 3 a cada 3.
      Passivas valem o tempo todo, sem gastar a ação: ${Object.values(PASSIVES).map(p => `<b>${p.n}</b> (${esc(p.text('N').replace(/\.$/, ''))})`).join(' · ')}</p>
  </div>

  ${flavor}

  <div class="ff-sec"><h4>Teste em batalha</h4><div id="edtest">${testHTML()}</div></div>`
  : d.kind === 'terreno' ? terrainFormHTML(d, flavor) : d.kind === 'historia' ? histFormHTML(d, flavor) : `<div class="ff-sec"><h4>Tipo de item</h4>
    <div class="ff-seg">${[['', 'Consumível', 'usado uma vez'], ['runa', 'Runa', 'fica no personagem']].map(([k, n, h]) => `<button type="button" class="${(d.slot ? 'runa' : '') === k ? 'on' : ''}" data-act="edItemType" data-k="${k}">${n}<small>${h}</small></button>`).join('')}</div>
  </div>
  ${d.slot ? `<div class="ff-sec"><h4>Runa</h4>
    <small class="ff-lbl">Texto da Runa (cada frase é uma etiqueta: “Quando: efeito.”; sem Quando, vale sempre)</small>
    <textarea class="fi ff-ta" rows="4" data-rt="1" placeholder="Ex.: Ao atacar: aplica Silenciado por 1 turno no alvo.">${esc(runeTxtOf(d))}</textarea>
    <div id="edrread">${runeReadHTML(d)}</div>
    <details class="ff-menu" data-menu="r" ${ED.menu === 'r' ? 'open' : ''}><summary>☰ Etiquetas</summary>${runeMenuHTML()}</details>
    <p class="ff-hint">Você equipa um personagem seu; a Runa fica nele até ele cair (e vai para o descarte junto). Cada personagem usa uma Runa: outra troca a antiga. No máximo ${RUNE_MAX} etiquetas.</p>
  </div>` : `<div class="ff-sec"><h4>Efeito do item</h4>
    ${abilityHTML(itemUseOf(d), 'u')}
    <p class="ff-hint" id="edfxhint">${esc(fxHint(d))}</p>
  </div>`}

  ${flavor}

  <div class="ff-sec"><h4>Teste em batalha</h4><div id="edtest">${testHTML()}</div></div>`}

  <div class="ff-sec"><h4>Avisos</h4><div id="edwarn">${warnHTML()}</div></div>

  <div class="ff-sec"><h4>Coleção</h4>
    <div class="ff-row">${fld('Raridade', `<div class="ff-rar">${sel(G('rarity'), d.rarity, Object.entries(RARITY_NAMES))}<span>${scRaritySVG(d.rarity)}</span></div>`, { w: 'w2' })}
      ${fld('Aparece no pacote', sel(G('pack'), d.pack, [['todos', 'Todos os pacotes'], ...PACKS.map(p => [p.id, p.name])]), { w: 'w2' })}</div>
    <div class="ff-row">${fld('Coleção', `${txtIn(`${G('collection')} list="edcols"`, d.collection || '', 'Coleção Principal')}<datalist id="edcols">${cols.map(c => `<option value="${esc(c)}">`).join('')}</datalist>`, { w: 'w2' })}
      ${fld('Artista', txtIn(Lk('artistName'), L.artistName), { chk: 'chkArtist', w: 'w2' })}</div>
    <p class="ff-hint">Numeração: <b>${esc(setInfoOf(d))}</b> (número da carta na coleção, que não muda; o total conta todas as cartas da coleção; no fim, o código do pacote, TD = todos). A estrela no rodapé mostra a raridade pela cor.</p>
  </div>`;
}
function refreshPreview() {
  const p = $('#fpv'); if (p) p.innerHTML = cardHTML(previewCard());
  const t = $('#edtest'); if (t) t.innerHTML = testHTML();
  const w = $('#edwarn'); if (w) w.innerHTML = warnHTML();
  document.querySelectorAll('#ffform [data-grau]').forEach(x => { const a = ED.def.abil[+x.dataset.grau]; if (a) { x.innerHTML = grauHTML(a, x.dataset.grau); x.parentElement.style.setProperty('--lc', (LEVELS[a.lvl] || LEVELS[1]).c); } });
  document.querySelectorAll('#ffform [data-cost]').forEach(x => { const a = ED.def.abil[+x.dataset.cost]; if (a) x.innerHTML = costHTML(a); });
  const u = $('#edundo'); if (u) u.disabled = !ED.hist.length;
  const r = $('#edredo'); if (r) r.disabled = !ED.fut.length;
}
// carta em branco: personagem com 1 habilidade para começar
function blankDef() {
  const d = defFromLook(defaultLook()); d.review = false; d.abil = [{ ...newAbility(), dmg: dmgBase('single', 1, 'melee'), fxs: [] }];
  return syncLook(d);
}
function openEditor(id) {
  const d = id ? CUSTOM.find(x => x.id === id) || (BASE_CARDS[id] ? baseDef(id) : null) : null;
  ED.fromDraft = false;
  const mine = d && readDraft(d.id);   // mudanças que não foram salvas (o app fechou no meio)
  if (mine) { ED.def = normalizeDef(mine); ED.fromDraft = true; }
  else if (d) ED.def = normalizeDef(clone(d));
  else {
    const draft = readDraft();
    if (draft) { ED.def = normalizeDef(draft); ED.fromDraft = true; }
    else ED.def = blankDef();
  }
  ED.caret = null; ED.menu = null;
  ED.isNew = !d; ED.hist = []; ED.fut = []; ED.lastKey = '';
  ED.col0 = colOf(ED.def); ED.num0 = +ED.def.num || 0;   // para voltar ao número dela se a coleção voltar a ser a mesma
  go('forgeEdit');
  if (ED.fromDraft) toast(ED.isNew ? 'Rascunho recuperado' : 'Mudanças não salvas recuperadas');
}

/* ---------------- seções do Editor que ficaram fechadas ---------------- */
const SHUT_KEY = 'otcg_ed_shut';
const edShut = () => { try { return JSON.parse(localStorage.getItem(SHUT_KEY) || '[]'); } catch (e) { return []; } };

/* ---------------- itens no formato antigo -> mesmos campos de uma habilidade ---------------- */
const oldItems = () => [...CUSTOM.filter(d => d.kind === 'item' && !d.use),
  ...Object.keys(BASE_CARDS).filter(id => !CUSTOM.some(d => d.id === id)).map(id => baseDef(id)).filter(d => d.kind === 'item' && !d.use)];
function convertItems() {
  const list = oldItems(); if (!list.length) return;
  const prev = clone(CUSTOM);
  list.forEach(d => {
    const n = normalizeDef(clone(d)); n.use = itemUseOf(n); syncLook(n); n.updatedAt = new Date().toISOString();
    if (!BASE_CARDS[n.id] || baseChanged(n)) { const k = CUSTOM.findIndex(x => x.id === n.id); if (k >= 0) CUSTOM[k] = n; else CUSTOM.push(n); }
  });
  if (!saveCustom()) { CUSTOM.splice(0, CUSTOM.length, ...prev); return; }
  CUSTOM.forEach(registerCustom); save(); rerender();
  toast(`${list.length} ${list.length === 1 ? 'item convertido' : 'itens convertidos'}: publique para valer no jogo`);
}

/* ---------------- telas ---------------- */
function devLockedHTML() {
  return `<div class="col forge">${pageHead(`Desenvolvedor`, '', 'data-act="go" data-to="menu"')}
    <div class="col-panel"><p class="ff-intro">${icon('lock')} Só para contas de desenvolvedor. A permissão é dada no servidor (tabela <b>devs</b>).</p></div></div>`;
}

/* ---------------- publicar (cartas oficiais) ---------------- */
// pubKey (o que importa para comparar a carta local com a publicada) fica em js/custom.js
// cartas originais: compara com a versão que está no jogo, sem depender da ordem dos campos (o servidor reordena)
const stable = v => Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, stable(v[k])])) : v;
const baseKey = d => { const { setInfo, ...look } = d.look;
  return JSON.stringify(stable({ kind: d.kind, look, abil: d.abil, pass: d.pass || [], effect: d.effect, effN: +d.effN || 0, effT: +d.effT || 0, ...(d.use ? { use: d.use } : {}), ...(d.slot ? { slot: d.slot } : {}), ...(d.ter ? { ter: d.ter } : {}), rarity: +d.rarity, pack: d.pack, collection: colOf(d), num: +d.num || 0 })); };
const baseChanged = d => baseKey(d) !== baseKey(baseDef(d.id));
function pubStatus(d) {
  const o = typeof OFFICIAL !== 'undefined' && OFFICIAL.get(d.id);
  if (BASE_CARDS[d.id]) {
    if (baseChanged(d)) return { k: 'changed', n: 'Alterada (falta publicar)' };
    return !o ? { k: 'base', n: 'Original' } : o.active ? { k: 'pub', n: 'Publicada' } : { k: 'off', n: 'Fora dos pacotes' };
  }
  if (!o) return { k: 'draft', n: 'Rascunho' };
  if (!samePubKey(d.pubKey, pubKey(d))) return { k: 'changed', n: 'Alterada (publique de novo)' };
  return o.active ? { k: 'pub', n: 'Publicada' } : { k: 'off', n: 'Fora dos pacotes' };
}
// envia a arte para o Storage (se ainda estiver só neste navegador) e devolve o endereço público
async function uploadArt(d) {
  const src = d.look.artSrc || '';
  if (!src.startsWith('idb:') && !src.startsWith('data:')) return src;
  const blob = await shrinkImage(await dataURLToBlob(await artAsDataURL(src)));   // rascunhos antigos podem ter arte pesada
  const ext = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' })[blob.type] || 'png';
  const path = `${d.id}/${Date.now().toString(36)}.${ext}`;
  const { error } = await SB.storage.from('card-art').upload(path, blob, { contentType: blob.type || 'image/png', upsert: false });
  if (error) throw error;
  return SB.storage.from('card-art').getPublicUrl(path).data.publicUrl;
}
function pubErr(e) {
  const m = String((e && (e.message || e.code)) || e || '');
  if (/sem_permissao|row-level security|unauthorized|403/i.test(m)) return 'Sua conta não tem permissão de desenvolvedor.';
  if (/id_invalido/.test(m)) return 'Esta carta tem um código inválido para publicar.';
  if (/grande_demais|too large|payload/i.test(m)) return 'A carta ou a arte é grande demais.';
  if (/PGRST202|function .* does not exist|schema cache/i.test(m)) return 'O servidor ainda não tem as cartas oficiais (rode o supabase/cards.sql).';
  return typeof errText === 'function' ? errText(e) : m;
}
const canPublish = () => typeof SB !== 'undefined' && SB && ONLINE.user && isDev();
// manda uma carta para o servidor (a arte vai antes para o Storage). Devolve se ela está nos pacotes.
// Quem chama guarda depois: renumberCards(), saveCustom() e artGC().
async function publishOne(d) {
  const url = await uploadArt(d);
  if (url !== d.look.artSrc) { d.look.artSrc = url; }
  syncLook(d);
  const def = clone(d); delete def.pubKey; delete def.pubAt; delete def.review;
  def.look.setInfo = setInfoOf(d);
  const { data, error } = await withTimeout(SB.rpc('publish_card', { p_id: d.id, p_kind: d.kind, p_rarity: +d.rarity, p_pack: d.pack, p_def: def }), 15000);
  if (error) throw error;
  const was = OFFICIAL.get(d.id), active = was ? was.active : true;   // publicar de novo não devolve aos pacotes
  OFFICIAL.set(d.id, { id: d.id, def, active, updated_at: data.updated_at });
  if (BASE_CARDS[d.id]) {   // carta original: o rascunho acabou, vale a versão do servidor
    CUSTOM = CUSTOM.filter(x => x.id !== d.id);
    registerOfficial(OFFICIAL.get(d.id));
  } else {
    d.pubKey = pubKey(d); d.pubAt = data.updated_at;
    const k = CUSTOM.findIndex(x => x.id === d.id); if (k >= 0) CUSTOM[k] = clone(d);
    registerCustom(d); CARD[d.id].official = true; CARD[d.id].active = active;
  }
  return active;
}
async function publishDef() {
  if (!canPublish()) { toast('Entre com uma conta de desenvolvedor para publicar.'); return; }
  if (!saveDef()) return;
  toast('Publicando…');
  try {
    const active = await publishOne(ED.def);
    renumberCards();
    saveCustom(); artGC();
    rerender(); toast(active ? 'Carta publicada! Ela já vale para todos os jogadores.' : 'Mudanças publicadas (a carta continua fora dos pacotes).');
  } catch (e) { toast(pubErr(e)); }
}

/* ---------------- seleção: publicar, alterar e excluir várias cartas de uma vez ----------------
   ED.sel = null fora do modo de seleção, ou o conjunto de ids marcados. Entra qualquer carta da lista: as do Editor, as oficiais
   publicadas em outro aparelho e as originais do jogo. Essas duas só ganham uma cópia no Editor quando alguma coisa muda nelas. */
const KEEP = '__keep';
// a carta para editar: a do Editor, a oficial (cópia do que está no servidor) ou a original do jogo
function defOf(id) {
  const d = CUSTOM.find(x => x.id === id); if (d) return d;
  if (BASE_CARDS[id]) return baseDef(id);
  const o = typeof OFFICIAL !== 'undefined' && OFFICIAL.get(id); return o ? remoteDef(o) : null;
}
const selDefs = () => ED.sel ? [...ED.sel].map(defOf).filter(Boolean) : [];
const inEditor = d => CUSTOM.some(x => x.id === d.id);
const SEL_PICKS = [['all', 'Todas'], ['criatura', 'Personagens'], ['item', 'Itens'], ['draft', 'Rascunhos'], ['changed', 'Alteradas'], ['noart', 'Sem imagem'], ['none', 'Nenhuma']];
function selPick(k) {
  const vis = forgeRows().map(r => r.d), st = d => pubStatus(d).k;   // só as que aparecem na lista agora, com a busca e os filtros
  const pick = { all: () => true, criatura: d => d.kind === 'criatura', item: d => d.kind === 'item', draft: d => st(d) === 'draft',
    changed: d => st(d) === 'changed', noart: d => !d.look.artSrc }[k];
  ED.sel = new Set(k === 'none' ? [] : vis.filter(pick).map(d => d.id));
}
function selBarHTML() {
  if (!ED.sel) return '';
  const l = selDefs(), n = l.length, dis = n ? '' : 'disabled';
  return `<div class="ff-selbar" id="edselbar">
    <div class="chips ff-selpick">${SEL_PICKS.map(([k, t]) => `<button data-act="edSelPick" data-k="${k}">${t}</button>`).join('')}</div>
    <div class="ff-selact"><b>${n} ${n === 1 ? 'selecionada' : 'selecionadas'}</b>
      <button class="btn-main" data-act="edBatchPub" ${dis}>⬆ Publicar</button>
      <button class="pill" data-act="edBatchEdit" ${dis}>✎ Alterar</button>
      <button class="pill ff-del" data-act="edBatchDel" ${l.some(inEditor) ? '' : 'disabled'}>Excluir</button>
      <button class="pill" data-act="edSelEnd" title="Sair da seleção">✕ Sair</button></div></div>`;
}
const selRefresh = () => { const g = $('#edgrid'), b = $('#edselbar'); if (g) g.innerHTML = forgeGridHTML(); if (b) b.outerHTML = selBarHTML(); };

// das marcadas, as que têm algo para publicar: oficiais e originais sem mudança já estão no jogo
const pubDefs = () => selDefs().filter(inEditor);
async function batchPublish() {
  const list = pubDefs();
  if (!canPublish()) { toast('Entre com uma conta de desenvolvedor para publicar.'); return; }
  const ok = [], bad = [];
  for (const d of list) {
    toast(`Publicando ${ok.length + bad.length + 1}/${list.length}…`);
    try {
      if (!String(d.look.cardTitle || '').trim()) throw new Error('A carta está sem nome.');
      d.collection = colOf(d); if (!(+d.num > 0)) d.num = nextNum(d.collection, d.id);
      d.review = false;
      await publishOne(d); ok.push(d);
    } catch (e) { bad.push([d, pubErr(e)]); }
  }
  renumberCards(); saveCustom(); artGC();
  ED.sel = new Set(bad.map(([d]) => d.id));   // as que deram erro continuam marcadas, para tentar de novo
  rerender();
  modal(`<div class="mod"><h3>Publicação em lote</h3>
    <p style="text-align:center"><b>${ok.length}</b> ${ok.length === 1 ? 'carta publicada' : 'cartas publicadas'}${bad.length ? ` · <b>${bad.length}</b> com erro (continuam marcadas)` : ''}.</p>
    ${bad.length ? `<ul class="ff-errs">${bad.map(([d, m]) => `<li><b>${esc(d.look.cardTitle || 'Sem nome')}</b>: ${esc(m)}</li>`).join('')}</ul>` : ''}
    <div class="mod-foot"><button class="btn-next" style="min-width:120px" data-act="closeModal">OK</button></div></div>`);
}

// janela "Alterar em lote": cada campo começa em "Não mudar"
function batchEditHTML(list) {
  const keep = [KEEP, '— Não mudar —'], items = list.filter(d => d.kind === 'item' && !d.use && ITEM_FX[d.effect] && ITEM_FX[d.effect].turns).length;
  const row = (label, html) => `<label class="ff-f"><span>${label}</span>${html}</label>`;
  const s = (id, pairs) => `<select class="fi" id="${id}">${pairs.map(([v, n]) => opt(v, n, KEEP)).join('')}</select>`;
  const inks = [...new Set([...INK_ORDER, ...list.flatMap(d => d.look.activeInks || [])])];
  const cols = [...new Set(CUSTOM.map(colOf))];
  return `<div class="mod ff-batch"><h3>Alterar ${list.length} ${list.length === 1 ? 'carta' : 'cartas'}</h3>
    <p class="ff-hint" style="text-align:center">Só muda o que você escolher. As cartas ficam como rascunho: publique depois para valer no jogo.</p>
    <div class="ff-batch-grid">
      ${row('Raridade', s('bx-rar', [keep, [1, 'Bronze'], [2, 'Prata'], [3, 'Ouro'], [4, 'Colorida']]))}
      ${row('Mover para o pacote', s('bx-pack', [keep, ['todos', 'Todos os pacotes'], ...PACKS.map(p => [p.id, p.name])]))}
      ${row('Coleção', `<input class="fi" id="bx-col" list="bx-cols" placeholder="Não mudar" autocomplete="off"><datalist id="bx-cols">${cols.map(c => `<option value="${esc(c)}">`).join('')}</datalist>`)}
      ${row('Cor da carta', s('bx-ink', [keep, ...inks.map(k => [k, inkName(k)])]))}
      ${row('Borda', s('bx-border', [keep, ...BORDERS]))}
      ${row('Brilho', s('bx-foil', [keep, ...FOILS]))}
      ${row('Layout', s('bx-layout', [keep, ['', 'Padrão (arte em cima)'], ['full', 'Full art (carta inteira)']]))}
      ${row('Faixa do título <small>(full art)</small>', s('bx-name', [keep, ...NAME_STYLES]))}
      ${row('Fundo do texto', s('bx-text', [keep, ...TEXT_STYLES]))}
      ${row('Artista', `<input class="fi" id="bx-artist" placeholder="Não mudar" autocomplete="off">`)}
      ${row('Mostrar artista', s('bx-chkartist', [keep, ['1', 'Mostrar'], ['0', 'Esconder']]))}
      ${row('Texto de ambientação', s('bx-chkflavor', [keep, ['1', 'Mostrar'], ['0', 'Esconder']]))}
      ${items ? row(`Turnos dos efeitos (${items} ${items === 1 ? 'item' : 'itens'})`, `<input class="fi" id="bx-turns" type="number" min="1" max="9" placeholder="Não mudar">`) : ''}
    </div>
    <div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button><button class="btn-next" style="min-width:120px" data-act="edBatchEditOk">Aplicar</button></div></div>`;
}
function batchEditApply() {
  const v = id => { const el = $('#' + id); return el ? el.value : KEEP; }, set = x => x !== KEEP && x !== '';
  const f = { rar: v('bx-rar'), pack: v('bx-pack'), col: v('bx-col').trim(), ink: v('bx-ink'), border: v('bx-border'), foil: v('bx-foil'), layout: v('bx-layout'),
    nameStyle: v('bx-name'), textStyle: v('bx-text'), artist: v('bx-artist').trim(), chkArtist: v('bx-chkartist'), chkFlavor: v('bx-chkflavor'), turns: v('bx-turns') };
  const list = selDefs(), prev = clone(CUSTOM);
  let n = 0;
  for (const d of list) {
    const before = JSON.stringify(d), L = d.look;
    if (set(f.rar)) d.rarity = +f.rar;
    if (set(f.pack)) d.pack = f.pack;
    if (f.col && f.col !== colOf(d)) { d.collection = f.col; d.num = nextNum(f.col, d.id); }   // outra coleção: o próximo número de lá
    if (set(f.ink)) L.activeInks = [f.ink];
    if (set(f.border)) L.borderStyle = f.border;
    if (f.foil !== KEEP) { if (f.foil) L.foil = f.foil; else delete L.foil; }
    if (f.layout !== KEEP) { if (f.layout) L.layout = f.layout; else delete L.layout; }
    // faixa do nome e fundo do texto só aparecem na full art, mas ficam guardados para quando a carta virar full art
    if (f.nameStyle !== KEEP) { if (f.nameStyle) L.nameStyle = f.nameStyle; else delete L.nameStyle; }
    if (f.textStyle !== KEEP) { if (f.textStyle) L.textStyle = f.textStyle; else delete L.textStyle; }
    if (f.artist) { L.artistName = f.artist; L.chkArtist = true; }
    if (set(f.chkArtist)) L.chkArtist = f.chkArtist === '1';
    if (set(f.chkFlavor)) L.chkFlavor = f.chkFlavor === '1';
    if (set(f.turns) && d.kind === 'item' && !d.use && ITEM_FX[d.effect] && ITEM_FX[d.effect].turns) d.effT = Math.min(9, Math.max(1, Math.round(+f.turns || 1)));
    syncLook(d);
    if (JSON.stringify(d) !== before) { d.updatedAt = new Date().toISOString(); n++; if (!inEditor(d)) CUSTOM.push(d); }
  }
  if (!saveCustom()) { CUSTOM.splice(0, CUSTOM.length, ...prev); return; }
  const lists = set(f.pack) ? movePackLists(list.map(d => d.id), f.pack) : 0;
  CUSTOM.forEach(registerCustom); renumberCards(); save();
  closeModal(); rerender();
  toast(n || lists ? `${n ? `${n} ${n === 1 ? 'carta alterada' : 'cartas alteradas'}. Publique para valer no jogo.` : ''}${lists ? ' A lista de cartas do pacote também mudou: publique na aba Pacotes.' : ''}`.trim() : 'Nada mudou.');
}
/* Um pacote com cartas escolhidas uma a uma (aba Pacotes) ignora o campo "Aparece no pacote" da carta. Ao mover, as cartas saem das
   listas dos outros pacotes e entram na do pacote novo ('todos' = em todas). Fica no rascunho da aba Pacotes. Devolve quantas listas mudaram. */
function movePackLists(ids, to) {
  const L = devGet('packs'); let n = 0;
  L.forEach(p => { if (!(p.cards || []).length) return;
    const inn = to === 'todos' || p.id === to, next = inn ? [...new Set([...p.cards, ...ids])] : p.cards.filter(id => !ids.includes(id));
    if (next.length !== p.cards.length) { p.cards = next; n++; } });
  if (n) devMark('packs');
  return n;
}
function batchDelete() {
  const list = pubDefs(), ids = new Set(list.map(d => d.id));
  CUSTOM = CUSTOM.filter(x => !ids.has(x.id));
  if (!saveCustom()) return;
  list.forEach(d => { if (BASE_CARDS[d.id]) return;   // original: só o rascunho sai, a carta do jogo fica
    const o = typeof OFFICIAL !== 'undefined' && OFFICIAL.get(d.id); if (o) registerOfficial(o); else unregisterCustom(d.id); });
  CUSTOM.forEach(registerCustom); renumberCards(); save(); artGC();
  ED.sel = new Set(); closeModal(); rerender();
  toast(`${list.length} ${list.length === 1 ? 'carta excluída' : 'cartas excluídas'} do Editor`);
}
async function setActive(on) {
  const d = ED.def;
  try {
    const { error } = await withTimeout(SB.rpc('set_card_active', { p_id: d.id, p_active: on }));
    if (error) throw error;
    const o = OFFICIAL.get(d.id); if (o) o.active = on;
    if (CARD[d.id]) CARD[d.id].active = on;
    rerender(); toast(on ? 'A carta voltou aos pacotes.' : 'A carta saiu dos pacotes (quem já tem continua com ela).');
  } catch (e) { toast(pubErr(e)); }
}
// cartas oficiais que não estão neste aparelho (publicadas em outro): tocar copia para o Editor
function remoteDef(o) {
  const d = fixNum(normalizeDef(clone(o.def))); d.id = o.id; d.pubKey = pubKey(d); d.pubAt = o.updated_at; d.review = false;
  return d;
}
function remoteOfficial() {
  if (typeof OFFICIAL === 'undefined') return [];
  return [...OFFICIAL.values()].filter(o => !BASE_CARDS[o.id] && !CUSTOM.some(d => d.id === o.id) && CARD[o.id]);
}
// filtros da lista: tipo, raridade, situação e ordem
const FG_KIND = [['', 'Todos os tipos'], ['criatura', 'Personagens'], ['item', 'Itens'], ['terreno', 'Terrenos'], ['historia', 'Histórias']];
const FG_STATUS = [['', 'Qualquer situação'], ['pend', 'Falta publicar'], ['draft', 'Rascunho'], ['changed', 'Alterada'], ['pub', 'Publicada'], ['off', 'Fora dos pacotes'], ['base', 'Original'], ['remote', 'Oficial (de outro aparelho)']];
const FG_SORT = [['', 'Ordem: padrão'], ['name', 'Ordem: nome'], ['num', 'Ordem: número'], ['rarity', 'Ordem: raridade'], ['star', 'Ordem: estrelas']];
const fgPacks = () => [['', 'Qualquer pacote'], ...PACKS.map(p => [p.id, 'Pacote: ' + (p.name || 'Sem nome')]), ['todos', 'Marcadas "Todos os pacotes"'], ['nenhum', 'Em nenhum pacote']];
const FG_ART = [['', 'Com ou sem imagem'], ['sem', 'Sem imagem'], ['com', 'Com imagem']];
const inNoPack = c => !PACKS.some(p => packHas(p, c));
// estrelas, Raça e Classe: só personagens passam (itens e terrenos somem da lista)
const fgChar = (c, v, f) => !v || (c.kind === 'criatura' && String(f(c)) === String(v));
const fgPass = (c, k) => c && (!ED.fk || c.kind === ED.fk) && (!ED.fr || +c.rarity === +ED.fr)
  && fgChar(c, ED.fst, starOf) && fgChar(c, ED.frc, x => x.race) && fgChar(c, ED.fcl, x => x.cls)
  && (!ED.fs || (ED.fs === 'pend' ? k === 'draft' || k === 'changed' : k === ED.fs))
  && (!ED.fp || (ED.fp === 'todos' ? c.pack === 'todos' : ED.fp === 'nenhum' ? inNoPack(c) : packHas(PACKS.find(p => p.id === ED.fp), c)))
  && (!ED.fa || hasArt(c) === (ED.fa === 'com'));
// quantas cartas têm algo para publicar (o aviso da aba Cartas)
const forgePending = () => CUSTOM.filter(d => { const k = pubStatus(d).k; return k === 'draft' || k === 'changed'; }).length;
// as cartas da lista com a busca, a coleção e os filtros da tela: { c (a carta), d (para editar), st (situação), remote }
function forgeRows() {
  const q = nrm(ED.q);
  const list = CUSTOM.filter(d => !BASE_CARDS[d.id] && CARD[d.id] && (!ED.col || d.collection === ED.col) &&
    (!q || nrm([CARD[d.id].name, d.look.cardSubtitle, d.look.cardClass, d.look.rulesText, d.collection].join(' ')).includes(q)));
  const remote = remoteOfficial().map(o => ({ o, d: remoteDef(o) })).filter(({ o, d }) => (!ED.col || colOf(d) === ED.col) && (!q || nrm(CARD[o.id].name).includes(q)));
  // cartas originais do jogo: o rascunho deste aparelho, a versão publicada ou a de fábrica
  const base = Object.keys(BASE_CARDS).map(id => CUSTOM.find(d => d.id === id) || baseDef(id)).filter(d => (!ED.col || d.collection === ED.col) &&
    (!q || nrm([d.look.cardTitle, d.look.cardSubtitle, d.look.cardClass, d.look.rulesText, d.collection].join(' ')).includes(q)));
  const rows = [
    ...list.map(d => ({ c: CARD[d.id], d, st: pubStatus(d) })),
    ...remote.map(({ o, d }) => ({ c: CARD[o.id], d, st: { k: 'remote', n: 'Oficial · tocar para editar' }, remote: true })),
    ...base.map(d => ({ c: customToCard(d), d, st: pubStatus(d) })),
  ].filter(r => fgPass(r.c, r.st.k));
  const nb = r => (r.d && +r.d.num) || 9999, by = { name: (a, b) => a.c.name.localeCompare(b.c.name), num: (a, b) => nb(a) - nb(b) || a.c.name.localeCompare(b.c.name),
    rarity: (a, b) => b.c.rarity - a.c.rarity || a.c.name.localeCompare(b.c.name),
    star: (a, b) => (a.c.kind === 'criatura' ? starOf(a.c) : 9) - (b.c.kind === 'criatura' ? starOf(b.c) : 9) || a.c.name.localeCompare(b.c.name) }[ED.sort];
  if (by) rows.sort(by);
  return rows;
}
function forgeGridHTML() {
  const rows = forgeRows();
  if (!rows.length) return '<p class="empty-msg" style="padding:0 30px">Nenhuma carta encontrada.</p>';
  if (ED.sel) return rows.map(r => { const on = ED.sel.has(r.d.id);   // modo de seleção: tocar marca ou desmarca
      return `<div class="gc ff-selc ${on ? 'on' : ''}" data-act="edSelTog" data-id="${r.d.id}">${cardHTML(r.c)}<span class="ff-ck-mark">${on ? '✓' : ''}</span><span class="ff-pub ${r.st.k}">${r.remote ? 'Oficial' : r.st.n}</span></div>`; }).join('');
  return rows.map(r => `<div class="gc" data-act="${r.remote ? 'forgeFetch' : 'forgeEdit'}" data-id="${r.c.id}">${cardHTML(r.c)}<span class="ff-pub ${r.st.k}">${r.st.n}</span></div>`).join('');
}
Object.assign(SCREENS, {
  forge: { tab: 'menu', render() {
    if (!isDev()) return devLockedHTML();
    const cols = [...new Set([...CUSTOM, ...Object.keys(BASE_CARDS).map(id => baseDef(id))].map(d => d.collection).filter(Boolean))];
    return `<div class="col forge">
      ${pageHead(`Desenvolvedor`, '', 'data-act="go" data-to="menu"')}
      ${devTabsHTML('forge')}
      <div class="col-panel">
        <p class="ff-intro">Crie uma carta nova ou toque em qualquer carta abaixo para editar, inclusive as originais do jogo. <b>Salvar</b> guarda só neste aparelho (rascunho); <b>Publicar</b> manda para o servidor e ela passa a valer para todos os jogadores.</p>
        <div class="ff-actions">
          <button class="btn-main ff-imp" data-act="forgeNew">＋ Nova carta${readDraft() ? ' <small>(rascunho)</small>' : ''}</button>
          <div class="ff-actions2">
            <label class="pill ff-up">Importar .json<input type="file" accept=".json,application/json" id="ffimp" hidden></label>
            <button class="pill" data-act="forgeExport" ${CUSTOM.length ? '' : 'disabled'}>Salvar backup</button>
            ${oldItems().length ? `<button class="pill" data-act="edConvert">⟳ Converter itens antigos (${oldItems().length})</button>` : ''}
            <button class="pill ${ED.sel ? 'on' : ''}" data-act="${ED.sel ? 'edSelEnd' : 'edSelStart'}">☑ ${ED.sel ? 'Sair da seleção' : 'Selecionar'}</button>
          </div>
        </div>
        <div class="col-search-w">${icon('search')}<input class="col-search" id="edq" placeholder="Buscar cartas…" value="${esc(ED.q)}" autocomplete="off"></div>
        <div class="ff-filt">${sel('data-fg="fst"', ED.fst || '', [['', 'Todas as estrelas'], ...[1, 2, 3].map(n => [String(n), `${'★'.repeat(n)} ${n} ${n > 1 ? 'estrelas' : 'estrela'}`])])}
          ${sel('data-fg="frc"', ED.frc || '', [['', 'Toda raça'], ...axisInUse(0).map(k => [k, RACES[k] || k])])}${sel('data-fg="fcl"', ED.fcl || '', [['', 'Toda classe'], ...axisInUse(1).map(k => [k, CLASSES[k] || k])])}
          ${sel('data-fg="fk"', ED.fk || '', FG_KIND)}${sel('data-fg="fr"', ED.fr || '', [['', 'Toda raridade'], ...Object.entries(RARITY_NAMES)])}
          ${sel('data-fg="fs"', ED.fs || '', FG_STATUS)}${sel('data-fg="sort"', ED.sort || '', FG_SORT)}
          ${sel('data-fg="fp"', ED.fp || '', fgPacks())}${sel('data-fg="fa"', ED.fa || '', FG_ART)}</div>
        ${cols.length > 1 ? `<div class="chips">${[['', 'Todas'], ...cols.map(c => [c, c])].map(([k, n]) => `<button class="${ED.col === k ? 'on' : ''}" data-act="edCol" data-c="${esc(k)}">${esc(n)}</button>`).join('')}</div>` : ''}
      </div>
      ${selBarHTML()}
      <div class="grid" id="edgrid">${forgeGridHTML()}</div>
    </div>`;
  }, bind(el) {
    const f = $('#ffimp', el); if (!f) return;
    f.addEventListener('change', () => { if (f.files[0]) importFile(f.files[0]); f.value = ''; });
    const q = $('#edq', el); q.addEventListener('input', () => { ED.q = q.value; $('#edgrid', el).innerHTML = forgeGridHTML(); });
    el.querySelectorAll('[data-fg]').forEach(x => x.addEventListener('change', () => { ED[x.dataset.fg] = x.value; $('#edgrid', el).innerHTML = forgeGridHTML(); }));
  }},

  forgeEdit: { tab: 'menu', render() {
    const d = ED.def; if (!d || !isDev()) return SCREENS.forge.render();
    return `<div class="col forge">
      ${pageHead(`${ED.isNew ? 'Nova carta' : 'Editar carta'}`, '', 'data-act="forgeBack"')}
      <div class="ff-top">
        <div class="ff-pv" id="fpv" title="Arraste a arte para enquadrar">${cardHTML(previewCard())}</div>
        <div class="ff-tools">
          <button class="pill ff-back" data-act="forgeBack" title="Voltar para as cartas">${icon('back')} Cartas</button>
          <div class="ff-undo"><button class="pill" id="edundo" data-act="edUndo" ${ED.hist.length ? '' : 'disabled'} title="Desfazer (Ctrl+Z)">↶ Desfazer</button>
            <button class="pill" id="edredo" data-act="edRedo" ${ED.fut.length ? '' : 'disabled'} title="Refazer (Ctrl+Y)">↷ Refazer</button></div>
          <button class="pill" data-act="edZoom">${icon('search')} Ampliar</button>
          <button class="pill" data-act="edPNG">⬇ Imagem PNG</button>
          <button class="pill" data-act="edJSON">⬇ Arquivo .json</button>
          ${ED.isNew ? (ED.fromDraft ? '<button class="pill" data-act="edDraftDiscard">✕ Descartar rascunho</button>' : '') : `${ED.fromDraft ? '<button class="pill" data-act="edDraftDiscard">✕ Descartar mudanças</button>' : ''}<button class="pill" data-act="edDup">⧉ Duplicar</button>`}
          ${BASE_CARDS[d.id] ? '<button class="pill" data-act="edFactory" title="Volta à carta como era antes de qualquer edição">↺ Versão original</button>' : ''}
        </div>
      </div>
      <form class="ff-form" id="ffform" onsubmit="return false">${editorFormHTML().replace(/<div class="ff-sec"><h4>([^<]+)<\/h4>/g, (m, t) =>
        `<div class="ff-sec ${edShut().includes(t) ? 'shut' : ''}"><h4 data-act="edSec" data-t="${t}">${t}</h4>`)}</form>
      ${pubBarHTML()}
      <div class="ff-foot">
        ${ED.isNew || (BASE_CARDS[d.id] && !CUSTOM.some(x => x.id === d.id)) ? '' : `<button class="pill ff-del" data-act="forgeDel">${BASE_CARDS[d.id] ? 'Descartar rascunho' : 'Excluir'}</button>`}
        <button class="btn-main" data-act="forgeSave">Salvar rascunho</button>
      </div>
    </div>`;
  }, bind(el) {
    const form = $('#ffform', el); if (!form) return;
    requestAnimationFrame(() => { const w = $('#edwarn', el); if (w && w.isConnected) w.innerHTML = warnHTML(); });
    const val = t => t.type === 'checkbox' ? t.checked : t.type === 'number' ? (t.value === '' ? 0 : +t.value) : t.value;
    const apply = (t, typing) => {
      const d = ED.def;
      if (t.dataset.l) { edSnap('l:' + t.dataset.l, typing); d.look[t.dataset.l] = val(t);
        if (t.type === 'checkbox') t.closest('.ff-f') && t.closest('.ff-f').classList.toggle('off', !t.checked); return true; }
      if (t.dataset.g) { edSnap('g:' + t.dataset.g, typing); d[t.dataset.g] = val(t);
        if (['star', 'mov'].includes(t.dataset.g)) d[t.dataset.g] = +d[t.dataset.g] || 1;
        if (!d.evo || starOf(d) === 1) delete d.evo;   // 1 estrela não evolui de ninguém
        if (t.dataset.g === 'collection') d.num = BASE_CARDS[d.id] && colOf(d) === BASE_COL ? baseNum(d.id) : colOf(d) === ED.col0 ? ED.num0 : 0;   // outra coleção: ganha o próximo número de lá ao salvar
        return true; }
      if (t.dataset.ab != null) { if (t.dataset.ab !== 'u' && !d.abil[+t.dataset.ab]) return false; const fxr = t.dataset.fx;
        if (fxr != null) {   // o que o jogo entendeu do texto (readHTML)
          edSnap(`fx:${t.dataset.ab}:${fxr}:${t.dataset.k}`, typing); const a = toFxs(abilAt(t.dataset.ab), t.dataset.ab === 'u');
          const e = a.fxs[+fxr]; if (!e) return false;
          if (t.dataset.k === 'p') { const st = e.k.split(':')[1]; e.k = `${t.value}:${st}`; if (t.value === 'self') delete e.w; } else e.w = t.value;   // quem recebe · só para qual grupo
          if (t.dataset.ab !== 'u') setGrau(a);
          return true; }
        edSnap('ab:' + t.dataset.ab + t.dataset.k, typing); const a = abilAt(t.dataset.ab), item = t.dataset.ab === 'u';
        if (t.dataset.k === 'txt') { if (t.value !== skillText(a, item)) { setSkill(toFxs(a, item), t.value, item); if (!item) setGrau(a); } }   // os efeitos saem do texto
        else a[t.dataset.k] = val(t);
        return true; }
      if (t.dataset.hm) { edSnap('hm:' + t.dataset.hm, typing); const H = d.hist = normalizeHist(d.hist), k = t.dataset.hm, v = val(t);
        if (k === 'k') { H.mis = { k: v, n: HIST_MIS[v].def }; }
        else if (k === 'ter') { const c = CARD[v]; H.mis.ter = v; H.mis.tn = c ? c.name : ''; if (!v) { delete H.mis.ter; delete H.mis.tn; } }
        else if (k === 'id') { const c = CARD[v]; H.mis.id = v; H.mis.cn = c ? c.name : ''; if (!v) { delete H.mis.id; delete H.mis.cn; } }
        else if (k === 'w') { if (v) H.mis.w = v; else delete H.mis.w; } else H.mis.n = v;
        return true; }
      if (t.dataset.hq) { edSnap('hq:' + t.dataset.hq, typing); const H = d.hist = normalizeHist(d.hist), k = t.dataset.hq, v = val(t);
        if (k === 'k') H.req = { k: v, n: CONTO_REQ[v].def };
        else if (k === 'ter') { const c = CARD[v]; if (v) { H.req.ter = v; H.req.tn = c ? c.name : ''; } else { delete H.req.ter; delete H.req.tn; } }
        else if (k === 'w') { if (v) H.req.w = v; else delete H.req.w; } else H.req.n = v;
        return true; }
      if (t.dataset.hr != null) { const H = d.hist = normalizeHist(d.hist), r = H.rew[+t.dataset.hr]; if (!r) return false; edSnap('hr:' + t.dataset.hr + t.dataset.k, typing);
        const v = val(t); if (t.dataset.k === 'k') { r.k = v; r.n = REWARDS[v].def; if (!REWARDS[v].w) delete r.w; } else if (t.dataset.k === 'w') { if (v) r.w = v; else delete r.w; } else r.n = v;
        return true; }
      if (t.dataset.tr) { edSnap('tr:' + t.dataset.tr, typing); d.ter = d.ter || newTer(); d.ter[t.dataset.tr] = val(t);
        if (t.dataset.tr === 'st') d.ter.n = 0;   // trocou o efeito: começa com a força sugerida dele
        return true; }
      if (t.dataset.rt) { edSnap('rt', typing); d.rtxt = t.value; const R = parseRune(t.value); if (R.tags.length) d.pass = R.tags; return true; }
      if (t.dataset.pv != null) { const p = (d.pass || [])[+t.dataset.pv]; if (!p) return false; edSnap('pv:' + t.dataset.pv + t.dataset.k, typing); p[t.dataset.k] = val(t);
        if (t.dataset.k === 'k') p.n = PASSIVES[p.k].def;   // trocou a passiva: começa com o valor sugerido dela
        return true; }
      return false;
    };
    // onde está o cursor no texto da habilidade: é ali que entram as marcas
    const mark = e => { const t = e.target; if (t.dataset && t.dataset.k === 'txt' && t.dataset.ab != null) ED.caret = { i: t.dataset.ab, p: t.selectionStart }; };
    ['input', 'keyup', 'click', 'focusout'].forEach(ev => form.addEventListener(ev, mark));
    if (ED.caret && ED.caret.go) { const c = ED.caret; delete c.go; requestAnimationFrame(() => { const t = $(`textarea[data-ab="${c.i}"][data-k="txt"]`, el); if (t) { t.focus({ preventScroll: true }); t.setSelectionRange(c.p, c.e || c.p); } }); }
    form.addEventListener('toggle', e => { const t = e.target, g = t.dataset.grp;   // o que está aberto no menu ☰ continua aberto
      if (t.dataset.menu != null) ED.menu = t.open ? t.dataset.menu : ED.menu === t.dataset.menu ? null : ED.menu;
      if (g) { const L = new Set(ED.grp || ['Dano e cura', 'No alvo']); L[t.open ? 'add' : 'delete'](g); ED.grp = [...L]; } }, true);
    // campos que mudam o próprio formulário (ex.: o efeito do item mostra ou esconde a quantidade)
    const FULL = ['rarity', 'collection', 'pack', 'star', 'mov', 'evo'];
    form.addEventListener('input', e => {
      const t = e.target; if (t.type === 'file' || t.tagName === 'SELECT' || t.type === 'checkbox') return;
      if (apply(t, true)) {
        edChanged(false);
        // só o que foi lido do texto muda: refazer o formulário aqui tiraria o cursor do lugar (e o clique no botão se perderia)
        if (t.dataset.k === 'txt') skillRefresh(t.dataset.ab, el);
        if (t.dataset.rt) { const r = $('#edrread', el); if (r) r.innerHTML = runeReadHTML(ED.def); }
        const h = $('#edfxhint', el); if (h && t.dataset.ab === 'u') h.textContent = fxHint(ED.def);
      }
    });
    form.addEventListener('change', e => {
      const t = e.target;
      if (t.id === 'edart' && t.files[0]) {
        const f = t.files[0];
        edSnap('art', false);
        shrinkImage(f).then(artPutBlob).then(src => { Object.assign(ED.def.look, { artSrc: src, artX: 0, artY: 0, artZoom: 100, chkArt: true }); edChanged(true); toast('Imagem carregada'); })
          .catch(() => readFile(f, 'readAsDataURL').then(u => { Object.assign(ED.def.look, { artSrc: u, artX: 0, artY: 0, artZoom: 100 }); edChanged(true); }));
        return;
      }
      if (t.dataset.cq) {   // montador das condicionais: só guarda a escolha e refaz o menu
        const c = ED.cq = ED.cq || {}, k = t.dataset.cq; if (k === 'vk') c.v = { n: '10', pct: '50%' }[t.value] || t.value; else c[k] = k === 'v' && cqPct(c.v) ? (parseInt(t.value, 10) || 1) + '%' : t.value;
        if (k === 'fk') c.n = DO_NUM[t.value] ? 3 : (fxInfo(t.value).num || [0, 3])[1]; skillRefresh(t.dataset.i, el); return; }
      if (t.dataset.newax != null) return;   // nome de Raça/Classe nova: só entra no "+ Nova"
      if (t.id === 'edvs') { ED.vs = t.value; refreshPreview(); return; }
      if (t.dataset.rt) { if (!parseRune(t.value).bad.length) delete ED.def.rtxt; edChanged(true); return; }   // tudo entendido: fica o texto padrão
      if (t.tagName === 'SELECT' || t.type === 'checkbox') { if (!apply(t, false)) return; }
      edChanged(FULL.includes(t.dataset.g) || t.dataset.tr === 'st' || t.dataset.hm != null || t.dataset.hq != null || (t.dataset.hr != null && t.dataset.k === 'k') || (t.dataset.ab != null && (t.dataset.fx != null || /^dmg$|^mend$/.test(t.dataset.k))) || (t.dataset.pv != null && t.dataset.k === 'k'));
    });
    // arrastar a arte na prévia para enquadrar
    const pv = $('#fpv', el); let drag = null;
    pv.addEventListener('pointerdown', e => {
      if (!ED.def.look.artSrc) return;
      const card = pv.querySelector('.card.sc'), s = card ? parseFloat(card.style.getPropertyValue('--ss')) || card.clientWidth / STUDIO_W : 1;
      drag = { x: e.clientX, y: e.clientY, ax: +ED.def.look.artX || 0, ay: +ED.def.look.artY || 0, s }; edSnap('drag', false);
      pv.setPointerCapture(e.pointerId); e.preventDefault();
    });
    pv.addEventListener('pointermove', e => {
      if (!drag) return;
      ED.def.look.artX = Math.round(drag.ax + (e.clientX - drag.x) / drag.s);
      ED.def.look.artY = Math.round(drag.ay + (e.clientY - drag.y) / drag.s);
      const img = pv.querySelector('.art-img');
      if (img) img.style.transform = `translate(calc(-50% + ${ED.def.look.artX}px), calc(-50% + ${ED.def.look.artY}px)) scale(${(+ED.def.look.artZoom || 100) / 100})`;
    });
    const end = () => { if (!drag) return; drag = null; ['artX', 'artY'].forEach(k => { const i = $(`[data-l="${k}"]`, el); if (i) i.value = ED.def.look[k]; }); edChanged(false); };
    pv.addEventListener('pointerup', end); pv.addEventListener('pointercancel', end);
    pv.addEventListener('wheel', e => {
      if (!ED.def.look.artSrc) return; e.preventDefault();
      edSnap('zoom', true);
      ED.def.look.artZoom = Math.max(5, Math.min(600, Math.round((+ED.def.look.artZoom || 100) * (e.deltaY < 0 ? 1.06 : 1 / 1.06))));
      const i = $('[data-l="artZoom"]', el); if (i) i.value = ED.def.look.artZoom; edChanged(false);
    }, { passive: false });
  }},
});

// o que mudou desta carta em relação à versão que os jogadores têm (publicada ou a original)
function pubDiff(d) {
  const o = typeof OFFICIAL !== 'undefined' && OFFICIAL.get(d.id), live = o && o.def ? normalizeDef(clone(o.def)) : BASE_CARDS[d.id] ? baseDef(d.id) : null;
  if (!live) return [];
  const a = customToCard(live), b = customToCard(d), out = [], L0 = live.look || {}, L1 = d.look || {};
  const ch = (n, x, y) => { if (String(x ?? '') !== String(y ?? '')) out.push(`${n}: ${x === '' || x == null ? '—' : x} → ${y === '' || y == null ? '—' : y}`); };
  ch('Nome', a.name, b.name); ch('Subtítulo', L0.cardSubtitle, L1.cardSubtitle); ch('Raça • Classe', L0.cardClass, L1.cardClass);
  if (b.kind === 'criatura') { ch('Vida', a.hp, b.hp);
    b.attacks.forEach(x => { const y = a.attacks.find(z => nrm(z.name) === nrm(x.name)); if (y) ch(`Alcance de ${x.name}`, REACH_NAMES[y.range].toLowerCase(), REACH_NAMES[x.range].toLowerCase()); }); }
  ch('Raridade', RARITY_NAMES[live.rarity], RARITY_NAMES[d.rarity]); ch('Pacote', live.pack, d.pack); ch('Coleção', colOf(live), colOf(d));
  const lines = t => String(t || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  const r0 = lines(L0.rulesText), r1 = lines(L1.rulesText);
  r0.filter(x => !r1.includes(x)).forEach(x => out.push(`Saiu do texto: ${x.replace(/\[\{[^}]*\}/, '[')}`));
  r1.filter(x => !r0.includes(x)).forEach(x => out.push(`Entrou no texto: ${x.replace(/\[\{[^}]*\}/, '[')}`));
  if (String(L0.flavorText || '') !== String(L1.flavorText || '')) out.push('Texto de ambientação mudou');
  if (['artSrc', 'artX', 'artY', 'artZoom', 'chkArt'].some(k => String(L0[k] ?? '') !== String(L1[k] ?? ''))) out.push('Arte ou enquadramento mudou');
  if (['activeInks', 'layout', 'borderStyle', 'foil', 'nameStyle', 'body', 'textStyle'].some(k => JSON.stringify(L0[k] ?? '') !== JSON.stringify(L1[k] ?? ''))) out.push('Cores, formato, borda ou brilho mudaram');
  return out;
}
// faixa de publicação no fim do Editor
function pubBarHTML() {
  const d = ED.def, st = pubStatus(d), o = typeof OFFICIAL !== 'undefined' && OFFICIAL.get(d.id);
  return `<div class="ff-sec ff-pubbar ${st.k}"><h4>Publicação</h4>
    <p class="ff-hint"><b>${st.n}.</b> ${st.k === 'draft' ? 'Só existe neste aparelho. Publique para ela sair nos pacotes de todos.'
      : st.k === 'base' ? 'Carta original do jogo, sem edições. Mude o que quiser e publique para valer para todos.'
      : st.k === 'changed' ? 'Há mudanças que os jogadores ainda não veem.'
      : st.k === 'off' ? 'Publicada, mas não sai nos pacotes. Quem já tem continua com ela.' : 'Todos os jogadores podem tirar esta carta nos pacotes.'}</p>
    ${(() => { const df = st.k === 'draft' ? [] : pubDiff(d); return df.length ? `<details class="ff-diff" open><summary>O que muda para os jogadores (${df.length})</summary><ul>${df.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''; })()}
    <div class="ff-row" style="margin-top:8px"><button class="btn-main" data-act="edPublish">${o || BASE_CARDS[d.id] ? '⬆ Publicar mudanças' : '⬆ Publicar carta'}</button>
      ${o ? `<button class="pill" data-act="edActive" data-on="${o.active ? 0 : 1}">${o.active ? 'Tirar dos pacotes' : 'Voltar aos pacotes'}</button>` : ''}</div></div>`;
}
function saveDef() {
  const d = ED.def;
  if (!String(d.look.cardTitle || '').trim()) { toast('Dê um nome para a carta'); return false; }
  syncLook(d);
  d.review = false; d.updatedAt = new Date().toISOString(); d.collection = colOf(d);
  if (!(+d.num > 0)) d.num = nextNum(d.collection, d.id);   // número fixo: o próximo livre da coleção
  const k = CUSTOM.findIndex(x => x.id === d.id), prev = k >= 0 ? CUSTOM[k] : null, saved = clone(d);
  const isBase = !!BASE_CARDS[d.id];
  if (isBase && !baseChanged(d)) {   // carta original igual à que está no jogo: não precisa de rascunho
    if (prev) CUSTOM.splice(k, 1);
    saveCustom(); artGC(); toast('Carta igual à que já está no jogo');
    return true;
  }
  if (k >= 0) CUSTOM[k] = saved; else CUSTOM.push(saved);
  if (!saveCustom()) { if (prev) CUSTOM[k] = prev; else CUSTOM.pop(); return false; }
  CUSTOM.forEach(registerCustom); renumberCards(); // o total da coleção pode mudar
  const gave = !isBase && !owned(d.id); if (gave) S.collection[d.id] = 2;
  clearDraft();
  save(); artGC();
  toast(gave ? 'Carta salva! 2 cópias foram para a sua coleção' : isBase ? 'Rascunho salvo! Publique para valer no jogo' : 'Carta salva!');
  ED.isNew = false;
  return true;
}
const edDirty = () => { const o = CUSTOM.find(x => x.id === ED.def.id);
  if (BASE_CARDS[ED.def.id]) return baseKey(ED.def) !== baseKey(o ? normalizeDef(clone(o)) : baseDef(ED.def.id));
  return ED.isNew ? ED.hist.length > 0 || ED.fromDraft : !o || JSON.stringify(normalizeDef(clone(o))) !== JSON.stringify(ED.def); };
// o efeito do item é editado em d.use (um item antigo passa a ter d.use na primeira mudança)
const abilAt = i => i === 'u' ? (ED.def.use = ED.def.use || itemUseOf(ED.def)) : ED.def.abil[+i];
const fxHint = d => d.kind === 'historia' ? `Na carta: “${useText(d.use || newContoUse())}”` : `Na carta: “${d.use ? useText(d.use) : itemText(d.effect, d.effN, d.effT)}” Itens podem ser usados à vontade.`;

Object.assign(ACT, {
  forgeNew: () => openEditor(null),
  forgeEdit: d => openEditor(d.id),
  // da Coleção: abre qualquer carta no Editor
  cardEdit: d => { closeModal(); if (BASE_CARDS[d.id] || CUSTOM.some(x => x.id === d.id)) openEditor(d.id); else ACT.forgeFetch(d); },
  // carta original: volta aos valores de fábrica (só vale para os jogadores depois de publicar)
  edFactory: () => { edSnap('factory', false); ED.def = baseDef(ED.def.id, true); edChanged(true); toast('Versão original carregada: publique para valer no jogo'); },
  forgeExport: () => exportDefs(CUSTOM, 'open_tcg_cartas.json'),
  // seleção de várias cartas
  edSelStart: () => { ED.sel = new Set(); rerender(); },
  edSelEnd: () => { ED.sel = null; rerender(); },
  edSelTog: d => { if (!ED.sel) return; if (ED.sel.has(d.id)) ED.sel.delete(d.id); else ED.sel.add(d.id); selRefresh(); },
  edSelPick: d => { selPick(d.k); selRefresh(); },
  edBatchPub: () => {
    const list = pubDefs(); if (!list.length) { toast('Nada para publicar: as cartas marcadas não mudaram.'); return; }
    if (!canPublish()) { toast('Entre com uma conta de desenvolvedor para publicar.'); return; }
    const noArt = list.filter(d => !d.look.artSrc).length;
    modal(`<div class="mod"><h3>Publicar ${list.length} ${list.length === 1 ? 'carta' : 'cartas'}?</h3>
      <p style="text-align:center">Elas vão para o servidor e passam a valer para <b>todos os jogadores</b>${list.some(d => !(typeof OFFICIAL !== 'undefined' && OFFICIAL.has(d.id))) ? ' (as novas já podem sair nos pacotes)' : ''}.</p>
      ${noArt ? `<p class="ff-hint" style="text-align:center">⚠ ${noArt} ${noArt === 1 ? 'está' : 'estão'} sem imagem.</p>` : ''}
      <div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button><button class="btn-next" style="min-width:120px" data-act="edBatchPubOk">Publicar</button></div></div>`);
  },
  edBatchPubOk: () => { closeModal(); batchPublish(); },
  edBatchEdit: () => { const list = selDefs(); if (list.length) modal(batchEditHTML(list)); },
  edBatchEditOk: () => batchEditApply(),
  edBatchDel: () => {
    const list = pubDefs(), out = selDefs().length - list.length; if (!list.length) return;
    const pub = list.filter(d => typeof OFFICIAL !== 'undefined' && OFFICIAL.has(d.id)).length;
    modal(`<div class="mod"><h3>Excluir ${list.length} ${list.length === 1 ? 'carta' : 'cartas'}?</h3>
      <p style="text-align:center">Elas saem do Editor deste aparelho${pub < list.length ? ', da sua coleção e do seu baralho' : ''}.${pub ? ` ${pub === 1 ? 'A que já foi publicada continua' : `As ${pub} já publicadas continuam`} no jogo (use “Tirar dos pacotes” para pararem de sair).` : ''} Não dá para desfazer (a não ser que você tenha um backup).</p>
      ${out ? `<p class="ff-hint" style="text-align:center">${out === 1 ? 'Outra marcada não tem' : `Outras ${out} marcadas não têm`} cópia neste aparelho e ${out === 1 ? 'fica' : 'ficam'} como ${out === 1 ? 'está' : 'estão'}.</p>` : ''}
      <div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button><button class="pill" style="background:#ff5a7a;color:#fff" data-act="edBatchDelOk">Excluir</button></div></div>`);
  },
  edBatchDelOk: () => batchDelete(),
  edCol: d => { ED.col = d.c; go('forge'); },
  forgeBack: () => {
    if (!edDirty()) { clearDraft(); go('forge'); return; }
    modal(`<div class="mod"><h3>Sair sem salvar?</h3><p style="text-align:center">As mudanças desta carta serão perdidas.</p>
      <div class="mod-foot"><button class="pill" data-act="closeModal">Continuar editando</button><button class="pill" data-act="edLeave">Sair</button><button class="btn-next" style="min-width:120px" data-act="edSaveLeave">Salvar</button></div></div>`);
  },
  edLeave: () => { closeModal(); clearDraft(); ED.def = null; artGC(); go('forge'); },
  edSaveLeave: () => { closeModal(); if (saveDef()) { ED.def = null; go('forge'); } },
  forgeSave: () => { if (saveDef()) { ED.def = null; go('forge'); } },
  edUndo, edRedo,
  edPublish: () => publishDef(),
  edActive: d => setActive(d.on === '1'),
  // carta oficial publicada em outro aparelho: copia para o Editor deste
  forgeFetch: d => {
    const o = OFFICIAL.get(d.id); if (!o) return;
    const def = remoteDef(o); CUSTOM.push(def); saveCustom(); registerCustom(def); openEditor(def.id);
  },
  edDraftDiscard: () => { const id = ED.def.id, isNew = ED.isNew; clearDraft(); ED.hist = []; ED.fut = [];
    if (isNew) ED.def = blankDef(); else { const o = CUSTOM.find(x => x.id === id); ED.def = o ? normalizeDef(clone(o)) : baseDef(id); }
    rerender(); toast(isNew ? 'Rascunho descartado' : 'Mudanças descartadas'); },
  edKind: d => { if (ED.def.kind === d.k) return; edSnap('kind', false); if (ED.def.kind === 'item') { delete ED.def.slot; delete ED.def.rtxt; ED.def.pass = []; } ED.def.kind = d.k;
    if (d.k === 'terreno') { ED.def.ter = normalizeTer(ED.def.ter); ED.def.look.hp = String(TER_HP(ED.def.rarity)); }
    if (d.k === 'historia') { ED.def.hist = normalizeHist(ED.def.hist); ED.def.look.chkFlavor = true; if (ED.def.hist.sub === 'missao') ED.def.look.hp = String(TER_HP(ED.def.rarity)); }
    edChanged(true); },
  // História: Conto (um efeito, com pré-requisito) ou Missão (personagem que não luta; Vida pela regra dos terrenos)
  edHistSub: d => { const D = ED.def; if (normalizeHist(D.hist).sub === d.k) return; edSnap('histsub', false);
    D.hist = newHist(d.k); if (d.k === 'conto') D.use = newContoUse(); else { delete D.use; D.look.hp = String(TER_HP(D.rarity)); }
    edChanged(true); },
  edRewAdd: () => { const H = ED.def.hist = normalizeHist(ED.def.hist); if (H.rew.length >= 3) return; edSnap('rewadd', false); H.rew.push({ k: 'couraca', n: REWARDS.couraca.def }); edChanged(true); },
  edRewDel: d => { const H = ED.def.hist = normalizeHist(ED.def.hist); if (H.rew.length <= 1) return; edSnap('rewdel', false); H.rew.splice(+d.i, 1); edChanged(true); },
  // item: Consumível (k = '') ou Runa (k = 'runa', começa de Ataque)
  edItemType: d => { const D = ED.def; if ((D.slot ? 'runa' : '') === d.k) return; edSnap('slot', false);
    delete D.rtxt; if (d.k) { D.slot = 'runa'; D.pass = [newRune()]; } else { delete D.slot; D.pass = []; } edChanged(true); },
  // Runa: põe no texto a frase padrão da etiqueta escolhida no menu ☰ (Quando + Efeito)
  edRuneAdd: d => { const D = ED.def, R = parseRune(runeTxtOf(D));
    if (R.tags.length >= RUNE_MAX) { toast(`A Runa tem no máximo ${RUNE_MAX} etiquetas`); return; }
    edSnap('rt', false); const txt = runeTxtOf(D).trim(); D.pass = [...R.tags, normalizeTag({ q: d.q, k: d.k })];
    if (R.bad.length) D.rtxt = `${txt}${txt ? '\n' : ''}${runeText({ q: d.q, k: d.k })}`; else delete D.rtxt;
    ED.menu = 'r'; edChanged(true); },
  edTerHp: () => { edSnap('l:hp', false); ED.def.look.hp = String(TER_HP(ED.def.rarity)); edChanged(true); },
  edInk: d => {
    const L = ED.def.look, i = L.activeInks.indexOf(d.k);
    if (i >= 0 && L.activeInks.length === 1) { toast('A carta precisa de ao menos 1 cor'); return; }
    if (i < 0 && L.activeInks.length >= INK_MAX) { toast(`No máximo ${INK_MAX} cores por carta`); return; }
    edSnap('ink', false);
    if (i >= 0) L.activeInks.splice(i, 1); else L.activeInks.push(d.k);
    inkRefresh(); edChanged(false);
  },
  // "só esta": deixa a carta com uma cor só
  edInkOnly: d => { const L = ED.def.look; edSnap('ink', false); L.activeInks = [d.k]; inkRefresh(); edChanged(false); },
  // cor personalizada: põe na carta a cor da área "Personalizada"
  edInkAdd: () => {
    const h = ED.inkCustom || '#8844cc', L = ED.def.look;
    if (L.activeInks.includes(h)) { toast('Essa cor já está na carta'); return; }
    if (L.activeInks.length >= INK_MAX) { toast(`No máximo ${INK_MAX} cores por carta: tire uma antes`); return; }
    edSnap('ink', false); L.activeInks.push(h);
    ED.inkRecent = [h, ...(ED.inkRecent || []).filter(x => x !== h)].slice(0, 8); inkRefresh(); edChanged(false);
  },
  // conta-gotas: pega uma cor de qualquer lugar da tela (Chrome e Edge no computador)
  edInkDrop: async () => {
    if (!window.EyeDropper) { toast('Conta-gotas não disponível neste navegador: use o quadrado de cor ou digite o código'); return; }
    try { const r = await new EyeDropper().open(); inkSetCustom(r.sRGBHex); } catch (e) { /* cancelado */ }
  },
  // troca a Raça (0), a Classe (1) ou o Elemento (2) do texto "Raça • Classe • Elemento"
  edClass: d => {
    const L = ED.def.look;
    edSnap('cls', false);
    const parts = String(L.cardClass || '').split(/\s*•\s*/);
    while (parts.length < 3) parts.push('');
    parts[+d.pos] = d.t;
    L.cardClass = parts.map(x => x.trim()).join(' • ').replace(/(\s*•\s*)+$/, '');   // sem Elemento: não sobra "•" no fim
    edChanged(true);
  },
  // Raça ou Classe nova: entra na carta e na lista (as outras cartas passam a ver depois que esta for salva)
  edAxisNew: d => {
    const inp = $(`#ffform [data-newax="${d.pos}"]`), n = String(inp && inp.value || '').replace(/\s+/g, ' ').trim(), map = +d.pos ? CLASSES : RACES;
    if (!n) { toast(+d.pos ? 'Escreva o nome da classe' : 'Escreva o nome da raça'); return; }
    if (/[•·|\/{}]/.test(n) || !axisSlug(n)) { toast('Use só letras, números e espaços'); return; }
    const k = learnAxis(map, n);
    ACT.edClass({ pos: d.pos, t: map[k] });
  },
  // renomear: muda o nome nesta carta e em todas que usam a Raça/Classe (e nos efeitos "só para" que a citam)
  edAxisRen: d => {
    const A = axisOf(d.pos), n = A.map[d.k]; if (!n) return;
    modal(`<div class="mod"><h3>Renomear ${A.n.toLowerCase()} ${esc(n)}</h3>
      <p>${axisUseText(axisUse(d.pos, d.k))}</p>
      <input class="fi" id="axren" maxlength="24" value="${esc(n)}">
      <div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button><button class="btn-next" style="min-width:120px" data-act="edAxisRenOk" data-pos="${d.pos}" data-k="${d.k}">Renomear</button></div></div>`);
    requestAnimationFrame(() => { const i = $('#axren'); if (i) { i.focus(); i.select(); } });
  },
  edAxisRenOk: d => {
    const A = axisOf(d.pos), n = String(($('#axren') || {}).value || '').replace(/\s+/g, ' ').trim();
    if (!n || /[•·|\/{}]/.test(n) || !axisSlug(n)) { toast('Use só letras, números e espaços'); return; }
    const k2 = axisSlug(n), other = axisKey(A.map, n);
    if (other && other !== d.k) { toast(`Já existe ${A.n === 'Raça' ? 'a raça' : 'a classe'} ${A.map[other]}: use o × para trocar por ela`); return; }
    closeModal(); axisReplace(d.pos, d.k, k2, n);
  },
  // remover: sem cartas usando, some da lista; com cartas usando, escolhe por qual trocar nelas
  edAxisDel: d => {
    const A = axisOf(d.pos), n = A.map[d.k]; if (!n) return;
    const use = axisUse(d.pos, d.k);
    if (!use.length) { closeModal(); axisReplace(d.pos, d.k, '', ''); return; }
    const opts = Object.entries(A.map).filter(([k]) => k !== d.k);
    modal(`<div class="mod"><h3>Remover ${A.n.toLowerCase()} ${esc(n)}</h3>
      <p>${axisUseText(use)} Troque por:</p>
      <select class="fi" id="axdel">${opts.map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select>
      <p class="ff-hint">As cartas mudadas ficam como rascunho: publique para valer no jogo.</p>
      <div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button><button class="btn-next" style="min-width:120px" data-act="edAxisDelOk" data-pos="${d.pos}" data-k="${d.k}">Trocar e remover</button></div></div>`);
  },
  edAxisDelOk: d => { const A = axisOf(d.pos), k2 = ($('#axdel') || {}).value; if (!A.map[k2]) return; closeModal(); axisReplace(d.pos, d.k, k2, A.map[k2]); },
  edAb: d => { if (d.i !== 'u' && !ED.def.abil[+d.i]) return; edSnap('abb', false); const a = abilAt(d.i), item = d.i === 'u';
    if (d.k === 'area') toFxs(a, item);
    const s = d.k === 'area' && hasTxt(a) ? skillText(a, item) : '';
    a[d.k] = d.v;
    if (s) setSkill(a, s, item);   // o texto fica; o que não couber na área nova aparece como aviso
    else if (a.fxs) { const n = a.fxs.length; let j = 0; remapTxt(a, a.fxs.map(e => (fxFits(e.k, a.kind, a.area, item, e) ? j++ : -1))); a.fxs = a.fxs.filter(e => fxFits(e.k, a.kind, a.area, item, e)); if (a.fxs.length < n) toast('Saíram os efeitos que não cabem nesta mira ou área (Ctrl+Z desfaz)'); }
    if (!item) setGrau(a);
    edChanged(true); },
  edMira: d => { if (d.i !== 'u' && !ED.def.abil[+d.i]) return; const a = abilAt(d.i), item = d.i === 'u'; if ((a.kind === 'support') === (d.v === 'support')) return;
    edSnap('mira', false); ED.caret = null; const out = setMira(a, d.v, item), g = d.v === 'support' ? 'No aliado' : 'No alvo';
    ED.grp = [...new Set([...(ED.grp || ['Dano e cura', 'No alvo']), g])];   // o menu ☰ já abre no grupo que passou a valer
    if (!item) setGrau(a); edChanged(true);
    if (out) toast(`${out === 1 ? 'Saiu 1 efeito que não cabe' : `Saíram ${out} efeitos que não cabem`} neste alvo (Ctrl+Z desfaz)`); },
  edLvl: d => { const a = ED.def.abil[+d.i]; if (!a) return; edSnap('grau', false); const b0 = dmgBase(a.area, a.lvl); a.lvl = Math.max(+d.v, grauRule(a)); setGrau(a);
    if (a.kind !== 'support' && +a.dmg === b0) a.dmg = dmgBase(a.area, a.lvl);   // dano no padrão do grau antigo: vai para o do grau novo
    edChanged(true); },
  edAbAdd: () => { edSnap('abadd', false); const r = 'melee'; const a = { ...newAbility(r), fxs: [], dmg: 1 }; setGrau(a); a.dmg = dmgBase('single', a.lvl, r, edRace()); ED.def.abil.push(a); edChanged(true); },
  edAbDup: d => { const a = ED.def.abil[+d.i]; if (!a) return; edSnap('abdup', false); ED.caret = null;
    const c = clone(a), names = ED.def.abil.map(x => nrm(x.name)); let k = 2; while (names.includes(nrm(`${a.name} ${k}`))) k++;
    c.name = `${a.name} ${k}`; ED.def.abil.splice(+d.i + 1, 0, c); edChanged(true); },
  edPasMove: d => { const i = +d.i, j = i + +d.d, L = ED.def.pass || []; if (j < 0 || j >= L.length) return; edSnap('pasmv', false); [L[i], L[j]] = [L[j], L[i]]; edChanged(true); },
  // o montador das condicionais (menu ☰): a frase entra no fim do texto
  edCond: d => { const item = d.i === 'u'; if (!item && !ED.def.abil[+d.i]) return; const a = abilAt(d.i), t = $(`#ffform textarea[data-ab="${d.i}"][data-k="txt"]`), live = t ? t.value : skillText(a, item);
    edSnap('cond', false); toFxs(a, item); if (live !== skillText(a, item)) setSkill(a, live, item);
    const { e } = cqNow(a, item); if (!e) return; const s = skillText(a, item).trim();
    setSkill(a, `${s}${s && !/[.!?]$/.test(s) ? '.' : ''} ${cap1(fxSay(e, item))}.`.trim(), item); if (!item) setGrau(a); edChanged(true); },
  // a tabela de efeitos (menu ☰): põe o efeito no texto
  edPut: d => { if (d.i !== 'u' && !ED.def.abil[+d.i]) return; edSnap('put', false); const t = $(`#ffform textarea[data-ab="${d.i}"][data-k="txt"]`); putFx(d.i, abilAt(d.i), d.fk, d.i === 'u', t && t.value); if (d.i !== 'u') setGrau(abilAt(d.i)); edChanged(true); },
  edAbDel: d => { edSnap('abdel', false); ED.caret = null; ED.def.abil.splice(+d.i, 1); edChanged(true); },
  edPasAdd: () => { edSnap('pasadd', false); (ED.def.pass = ED.def.pass || []).push(newPassive()); edChanged(true); },
  edPasDel: d => { edSnap('pasdel', false); ED.def.pass.splice(+d.i, 1); edChanged(true); },
  edAbMove: d => {
    const i = +d.i, j = i + +d.d, L = ED.def.abil; if (j < 0 || j >= L.length) return;
    edSnap('abmv', false); ED.caret = null; [L[i], L[j]] = [L[j], L[i]]; edChanged(true);
  },
  // full art não depende da borda; se a imagem não cobrir a carta inteira, o zoom é ajustado
  edLayout: d => {
    const L = ED.def.look; if ((L.layout || '') === d.k) return;
    edSnap('layout', false); L.layout = d.k; edChanged(true);
    if (d.k === 'full') whenArt(a => { if (a.w * a.zoom < a.W || a.h * a.zoom < a.H) fitArt(a); });
  },
  edArtFit: () => { if (!ED.def.look.artSrc) { toast('Escolha uma imagem primeiro'); return; } edSnap('art', false); whenArt(fitArt); },
  edArtReset: () => { edSnap('art', false); Object.assign(ED.def.look, { artX: 0, artY: 0, artZoom: 100 }); edChanged(true); },
  edRuleHp: () => { ED.def.look.hp = String(Math.max(1, hpRule(previewCard()).hp)); edChanged(true); },
  edSim: () => {
    const t = $('#edtest'), b = t && t.querySelector('[data-act="edSim"]'); if (b) { b.disabled = true; b.textContent = 'Simulando…'; }
    setTimeout(() => { let r; try { r = simulate(); } catch (e) { r = { err: 'Erro na simulação: ' + e.message }; }
      ED.sim = { key: JSON.stringify(previewCard()), r }; refreshPreview(); }, 30);
  },
  edSec: d => { const L = edShut(), k = L.indexOf(d.t); if (k >= 0) L.splice(k, 1); else L.push(d.t);
    try { localStorage.setItem(SHUT_KEY, JSON.stringify(L)); } catch (e) {}
    const h = [...document.querySelectorAll('#ffform .ff-sec > h4')].find(x => x.dataset.t === d.t); if (h) h.parentElement.classList.toggle('shut', k < 0); },
  edConvert: () => modal(`<div class="mod"><h3>Converter itens antigos?</h3><p style="text-align:center">${oldItems().length} ${oldItems().length === 1 ? 'item passa' : 'itens passam'} a usar os mesmos campos de uma habilidade.
    O efeito no jogo continua o mesmo, mas o texto da carta é escrito de novo (ex.: “Cure 21…” vira “Cura 21…”). Eles ficam como “Alterada”: publique para valer para todos.</p>
    <div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button><button class="btn-next" style="min-width:120px" data-act="edConvertOk">Converter</button></div></div>`),
  edConvertOk: () => { closeModal(); convertItems(); },
  edZoom: () => modal(`<div class="zoom" data-act="closeModal">${cardHTML(previewCard())}</div>`, 'clear'),
  edPNG: exportPNG,
  edJSON: () => exportDefs([ED.def], slug(ED.def.look.cardTitle) + '.json'),
  edDup: () => {
    if (edDirty() && !saveDef()) return;
    const c = clone(ED.def); c.id = newCardId(); c.look.cardTitle = (c.look.cardTitle || 'Carta') + ' (cópia)'; c.review = false; c.num = 0;
    ED.def = c; ED.isNew = true; ED.fromDraft = false; ED.hist = []; ED.fut = []; ED.num0 = 0; saveDraft(); go('forgeEdit'); toast('Cópia criada: salve para guardar');
  },
  forgeDel: () => BASE_CARDS[ED.def.id] ? modal(`<div class="mod"><h3>Descartar rascunho?</h3><p style="text-align:center">As mudanças não publicadas de “${esc(ED.def.look.cardTitle || 'Sem nome')}” serão perdidas. A carta que está no jogo não muda.</p>
      <div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button><button class="pill" style="background:#ff5a7a;color:#fff" data-act="forgeDelOk">Descartar</button></div></div>`) : modal(`<div class="mod"><h3>Excluir carta?</h3><p style="text-align:center">“${esc(ED.def.look.cardTitle || 'Sem nome')}” sai do Editor deste aparelho${typeof OFFICIAL !== 'undefined' && OFFICIAL.has(ED.def.id) ? '. A versão publicada continua no jogo (use “Tirar dos pacotes” para ela parar de sair)' : ', da sua coleção e do seu baralho'}. Não dá para desfazer (a não ser que você tenha um backup).</p>
      <div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button><button class="pill" style="background:#ff5a7a;color:#fff" data-act="forgeDelOk">Excluir</button></div></div>`),
  forgeDelOk: () => {
    const id = ED.def.id;
    CUSTOM = CUSTOM.filter(x => x.id !== id); saveCustom();
    if (BASE_CARDS[id]) { artGC(); ED.def = null; closeModal(); toast('Rascunho descartado'); go('forge'); return; }
    const o = typeof OFFICIAL !== 'undefined' && OFFICIAL.get(id);
    if (o) registerOfficial(o); else unregisterCustom(id);   // a publicada continua no jogo
    CUSTOM.forEach(registerCustom); renumberCards(); save(); artGC();
    ED.def = null; closeModal(); toast('Carta excluída'); go('forge');
  },
});
