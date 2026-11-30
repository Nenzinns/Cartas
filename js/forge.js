/* =========================================================
   EDITOR DE CARTAS (contas de desenvolvedor)
   Um só lugar para DESENHAR a carta (layout do CardStudio) e dizer o que ela FAZ no jogo.
   - O desenho fica em `def.look` e é desenhado por studioCardHTML (js/studio-card.js).
   - PV, PA, punhos, Raça • Classe • Elemento e as habilidades saem do próprio desenho
     (cardInfo em js/custom.js); aqui você ajusta só o que não está impresso.
   ========================================================= */
const ED = { def: null, isNew: false, hist: [], lastKey: '', lastT: 0, focus: 'rulesText', q: '', col: '' };
const ED_MAX_HIST = 10;
const clone = o => JSON.parse(JSON.stringify(o));
const opt = (v, n, cur) => `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(n)}</option>`;
const sel = (attr, cur, pairs) => `<select class="fi" ${attr}>${pairs.map(([v, n]) => opt(v, n, cur)).join('')}</select>`;
const stOpts = neg => [['', 'Nenhum'], ...Object.entries(STATUS).filter(([, s]) => s.neg === neg).map(([k, s]) => [k, `${s.ic} ${s.n}`])];
const numIn = (attr, v, min = 0, max = 99, step = 1) => `<input class="fi" type="number" inputmode="numeric" ${attr} value="${esc(v)}" min="${min}" max="${max}" step="${step}">`;
const txtIn = (attr, v, ph = '') => `<input class="fi" type="text" ${attr} value="${esc(v ?? '')}" placeholder="${esc(ph)}" autocomplete="off">`;
// campo com rótulo; `chk` = chave da caixinha que mostra/esconde aquele elemento na carta
function fld(label, html, { chk, w = '' } = {}) {
  const L = ED.def.look;
  const head = chk ? `<label class="ff-ck"><input type="checkbox" data-l="${chk}" ${L[chk] ? 'checked' : ''}>${label}</label>` : `<span>${label}</span>`;
  return `<div class="ff-f ${w} ${chk && !L[chk] ? 'off' : ''}">${head}${html}</div>`;
}
const RARITY_SHAPES = [['triangle', 'Triângulo'], ['diamond', 'Diamante'], ['pentagon', 'Pentágono'], ['hexagon', 'Hexágono'], ['circle', 'Círculo'], ['book', 'Livro']];
const RARITY_TIERS = [['bronze', 'Bronze'], ['silver', 'Prata'], ['gold', 'Ouro'], ['rainbow', 'Arco-íris']];
const DICE = [['', 'Nenhum'], ['hand', 'Punho'], ['d4', 'd4'], ['d6', 'd6'], ['d8', 'd8'], ['d10', 'd10'], ['d12', 'd12'], ['d20', 'd20']];
const BORDERS = [['default', 'Padrão (preta)'], ['ink', 'Cor da tinta'], ['gold', 'Dourada'], ['silver', 'Prateada'], ['yellow', 'Amarela'],
  ['extended', 'Estendida (arte cheia)'], ['ereader', 'e-Reader'], ['holo', 'Holográfica'], ['reverse', 'Holo reversa'], ['textured', 'Texturizada'],
  ['confetti', 'Confete'], ['cracked', 'Brilho quebrado'], ['prism', 'Prismática ♢'], ['radiant', 'Radiante'], ['gallery', 'Galeria']];
const TAGS = [
  ['Alvos (grade 2×3)', [['Alvo único', '{alvo}'], ['Fileira', '{fileira}'], ['Coluna', '{coluna}'], ['Todos', '{todos}']]],
  ['Punhos', [['Punho esquerdo', '{punho}'], ['Punho direito', '{punho direito}']]],
  ['Dados', [['d4', '{d4}'], ['d6', '{d6}'], ['d8', '{d8}'], ['d10', '{d10}'], ['d12', '{d12}'], ['d20', '{d20}']]],
  ['Tintas', Object.entries(INK_PALETTES).map(([k, p]) => [p.name, `{${k}}`])],
  ['Símbolos', [['Exercer', '{E}'], ['Custo', '{I}'], ['Canção', '{S}'], ['Tinta ativa', '{ink}']]],
  ['Texto', [['Habilidade', '[{alvo emerald}Nome]'], ['Negrito', '**texto**'], ['Itálico', '*texto*']]],
];

/* ---------------- guardar / registrar ---------------- */
function registerCustom(d) {
  const c = customToCard(d), k = CARDS.findIndex(x => x.id === d.id);
  if (c.kind === 'criatura' && c.evolvesFrom && !CARD[c.evolvesFrom]) { c.stage = 0; c.evolvesFrom = null; }
  if (k >= 0) CARDS[k] = c; else CARDS.push(c);
  CARD[d.id] = c;
}
function unregisterCustom(id) {
  const k = CARDS.findIndex(x => x.id === id); if (k >= 0) CARDS.splice(k, 1);
  delete CARD[id]; delete S.collection[id]; if (S.favs) delete S.favs[id];
  if (Array.isArray(S.myDeck)) S.myDeck = S.myDeck.filter(x => x !== id);
  CUSTOM.forEach(d => { if (d.evolvesFrom === id) { d.stage = 0; d.evolvesFrom = ''; registerCustom(d); } });
}
const readFile = (f, how) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r[how](f); });
const download = (name, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1500); };
const slug = s => nrm(s).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'carta';

/* ---------------- importar / exportar ---------------- */
// arquivo com as artes embutidas (abre em outro navegador / computador)
async function exportDefs(defs, name) {
  const cards = [];
  for (const d of defs) cards.push({ ...clone(d), look: { ...d.look, artSrc: await artAsDataURL(d.look.artSrc) } });
  download(name, new Blob([JSON.stringify({ app: 'Arcanum', exportType: 'cards', version: 2, cards }, null, 2)], { type: 'application/json' }));
}
async function importFile(file) {
  let j;
  try { j = JSON.parse(await readFile(file, 'readAsText')); } catch (e) { toast('Não consegui ler esse arquivo .json'); return; }
  let items = [];
  if (j && j.app === 'Arcanum' && Array.isArray(j.cards)) items = j.cards.map(c => c.v === 2 ? { def: c } : { old: c });     // backup do jogo
  else if (j && j.exportType === 'single_card' && j.card) items = [{ look: j.card.data || j.card, id: j.card.id, col: j.card.collection }]; // CardStudio
  else if (j && Array.isArray(j.cards)) items = j.cards.map(c => ({ look: c.data || c, id: c.id, col: c.collection }));
  else if (Array.isArray(j)) items = j.map(c => ({ look: c.data || c, id: c.id, col: c.collection }));
  else if (j && j.cardTitle) items = [{ look: j }];
  if (!items.length) { toast('Nenhuma carta encontrada no arquivo'); return; }
  toast('Importando…');
  let added = 0, updated = 0, last = null;
  for (const it of items) {
    let d;
    if (it.def) d = clone(it.def);
    else if (it.old) d = migrateDef(it.old);
    else {
      const old = it.id && CUSTOM.find(x => x.id === it.id || x.srcId === it.id);
      if (old) { d = clone(old); d.look = { ...defaultLook(), ...it.look, inkable: 'false' }; }   // mesma carta: atualiza o desenho
      else { d = defFromLook(it.look, null, it.col); d.srcId = it.id || null; }
    }
    if (d.look.artSrc && d.look.artSrc.startsWith('data:')) { try { d.look.artSrc = await artPutDataURL(d.look.artSrc); } catch (e) {} }
    const k = CUSTOM.findIndex(x => x.id === d.id);
    if (k >= 0) { CUSTOM[k] = d; updated++; } else { CUSTOM.push(d); added++; last = d.id; }
  }
  CUSTOM.slice().sort((a, b) => (+a.stage || 0) - (+b.stage || 0)).forEach(registerCustom);
  CUSTOM.forEach(d => { if (!owned(d.id)) S.collection[d.id] = 2; });
  if (!saveCustom()) return;
  save(); artGC();
  toast([added && `${added} nova(s)`, updated && `${updated} atualizada(s)`].filter(Boolean).join(' · '));
  if (added === 1 && !updated) openEditor(last); else go('forge');
}
// PNG em alta resolução, igual ao "Baixar Carta em PNG" do CardStudio
async function exportPNG() {
  if (!window.htmlToImage) { toast('Exportação de imagem indisponível'); return; }
  toast('Gerando imagem…');
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:-10000px;top:0;pointer-events:none';
  box.innerHTML = studioCardHTML(ED.def.look);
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

/* ---------------- histórico (desfazer) ---------------- */
function edSnap(key, typing) {
  const now = Date.now();
  if (!typing || key !== ED.lastKey || now - ED.lastT > 650) { ED.hist.push(clone(ED.def)); if (ED.hist.length > ED_MAX_HIST) ED.hist.shift(); }
  ED.lastKey = key; ED.lastT = now;
}
function edUndo() {
  if (!ED.hist.length) { toast('Nada para desfazer'); return; }
  ED.def = ED.hist.pop(); ED.lastKey = '';
  rerender(); toast(`Desfeito (${ED.hist.length} restantes)`);
}
document.addEventListener('keydown', e => {
  if (current === 'forgeEdit' && (e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z') && !e.shiftKey && ED.hist.length) { e.preventDefault(); edUndo(); }
});

/* ---------------- formulário ---------------- */
function abilitiesHTML() {
  const d = ED.def, I = cardInfo(d);
  if (d.kind !== 'criatura') return '';
  if (!I.abilities.length) return `<p class="ff-hint">Nenhuma habilidade no texto. Escreva cada uma numa linha das <b>Regras</b>, assim:<br><code>[{alvo emerald}Chamuscar] 2 de dano. Aplica Em Chamas no alvo.</code></p>`;
  return I.abilities.map(a => {
    const X = k => `data-x="${esc(nrm(a.name))}" data-k="${k}"`, lv = LEVELS[a.lvl];
    const extra = a.self || a.allies || +a.heal || +a.healAll || a.coin;
    return `<div class="ff-atk" style="--lc:${lv.c}">
      <div class="ff-atk-h"><b>${esc(a.name)}</b>${areaHTML(a.area, a.lvl)}<small>${lv.n} · ${a.lvl} PA · ${a.dmg ? a.dmg + ' de dano' : 'sem dano'} · ${AREAS[a.area].n}</small></div>
      <div class="ff-row">${fld('Efeito no alvo', sel(X('hit'), a.hit, stOpts(true)), { w: 'w3' })}${fld('Turnos', numIn(X('hitT'), a.hitT, 1, 9))}</div>
      <details class="ff-more" ${extra ? 'open' : ''}><summary>Efeitos de suporte</summary>
        <div class="ff-row">${fld('Em si mesmo', sel(X('self'), a.self, stOpts(false)), { w: 'w3' })}${fld('Turnos', numIn(X('selfT'), a.selfT, 1, 9))}</div>
        <div class="ff-row">${fld('Nos aliados', sel(X('allies'), a.allies, stOpts(false)), { w: 'w3' })}${fld('Turnos', numIn(X('alliesT'), a.alliesT, 1, 9))}</div>
        <div class="ff-row">${fld('Cura (esta)', numIn(X('heal'), a.heal))}${fld('Cura (todos)', numIn(X('healAll'), a.healAll))}
          <label class="ff-f ff-chk"><input type="checkbox" ${X('coin')} ${a.coin ? 'checked' : ''}><span>Moeda: coroa erra</span></label></div>
      </details></div>`;
  }).join('') + `<p class="ff-hint">Nome, nível (cor), área e dano vêm do texto das <b>Regras</b>. Aqui você ajusta os efeitos. O jogador tem ${RULES.pa} PA por turno; cada habilidade custa o seu nível.</p>`;
}
function editorFormHTML() {
  const d = ED.def, L = d.look, I = cardInfo(d), isCr = d.kind === 'criatura';
  const Lk = k => `data-l="${k}"`, G = k => `data-g="${k}"`;
  const [rShape = 'triangle', rTier = 'gold'] = String(L.rarityType || '').split('-');
  const evoPool = CARDS.filter(c => c.kind === 'criatura' && c.id !== d.id && c.stage < 2).sort((a, b) => a.name.localeCompare(b.name));
  const beats = ADV[I.type] || [], beatenBy = Object.keys(ADV).filter(k => (ADV[k] || []).includes(I.type));
  const tn = ks => ks.length ? ks.map(k => `${typeIcon(k)} ${TYPES[k].n}`).join(', ') : 'ninguém';
  const cols = [...new Set(CUSTOM.map(x => x.collection).filter(Boolean))];
  return `
  <div class="ff-sec"><h4>Carta</h4>
    <div class="ff-f"><span>Tintas (cor da carta)</span><div class="ink-row">${Object.entries(INK_PALETTES).map(([k, p]) => `<button type="button" class="ink ${L.activeInks.includes(k) ? 'on' : ''}" style="--ic:${p.primary};--ia:${p.accent}" data-act="edInk" data-k="${k}">${p.name}</button>`).join('')}</div></div>
    <div class="ff-row">${fld('Layout', sel(Lk('cardLayout'), L.cardLayout, [['standard', 'Padrão'], ['enchanted', 'Arte cheia']]), { w: 'w2' })}
      ${fld('Borda / efeito', sel(Lk('borderStyle'), L.borderStyle, BORDERS), { chk: 'chkBorder', w: 'w3' })}</div>
    <div class="ff-row">${fld('Nome', txtIn(Lk('cardTitle'), L.cardTitle, 'Nome da carta'), { chk: 'chkTitle', w: 'w3' })}</div>
    <div class="ff-row">${fld('Subtítulo', txtIn(Lk('cardSubtitle'), L.cardSubtitle, 'Ex.: Senhor das fagulhas'), { chk: 'chkSubtitle', w: 'w3' })}</div>
    <div class="ff-row">${fld('Raça • Classe • Elemento', txtIn(`${Lk('cardClass')} data-focus="cardClass"`, L.cardClass, 'Human • Mage • Fire'), { chk: 'chkClass', w: 'w3' })}</div>
  </div>

  <div class="ff-sec"><h4>Números</h4>
    <div class="ff-row">${fld('❤ Pontos de Vida', txtIn(Lk('inkCost'), L.inkCost, '5'), { chk: 'chkCost' })}${fld('✦ Pontos de Ação', numIn(Lk('loreCount'), L.loreCount, 0, 6), { chk: 'chkLore' })}</div>
    <div class="ff-row">${fld('✊ Ação', `<div class="ff-pair">${sel(Lk('diceStat1'), L.diceStat1, DICE)}${txtIn(Lk('diceStat1Val'), L.diceStat1Val, 'Nº')}</div>`, { chk: 'chkDice1', w: 'w2' })}
      ${fld('✋ Reação', `<div class="ff-pair">${sel(Lk('diceStat2'), L.diceStat2, DICE)}${txtIn(Lk('diceStat2Val'), L.diceStat2Val, 'Nº')}</div>`, { chk: 'chkDice2', w: 'w2' })}</div>
    <div class="ff-row">${fld('Movimento', txtIn(Lk('statMove'), L.statMove), { chk: 'chkMove' })}${fld('Grade na arte', txtIn(Lk('locationPlusGrid'), L.locationPlusGrid, '4*3'), { chk: 'chkGrid' })}</div>
  </div>

  <div class="ff-sec"><h4>Texto</h4>
    ${fld('Regras / habilidades', `<textarea class="fi ff-ta" rows="4" ${Lk('rulesText')} data-focus="rulesText" spellcheck="false">${esc(L.rulesText)}</textarea>`, { chk: 'chkRules' })}
    <details class="ff-more ff-tags"><summary>Símbolos e comandos (toque para inserir)</summary>
      ${TAGS.map(([g, list]) => `<div class="tg"><small>${g}</small>${list.map(([n, t]) => `<button type="button" data-act="edTag" data-t="${esc(t)}" title="${esc(n)}">${esc(t)}</button>`).join('')}</div>`).join('')}
      <p class="ff-hint">Habilidade: <code>[{área tinta}Nome] texto</code>. Área: alvo, coluna, fileira, todos. Tinta = nível: ${Object.entries(LEVELS).map(([k, l]) => `<b style="color:${l.c}">${l.n.toLowerCase()}</b> ${k}`).join(', ')}.</p>
    </details>
    ${fld('Texto de ambientação', `<textarea class="fi ff-ta it" rows="2" ${Lk('flavorText')} data-focus="flavorText">${esc(L.flavorText)}</textarea>`, { chk: 'chkFlavor' })}
  </div>

  <div class="ff-sec"><h4>Arte</h4>
    <div class="ff-row ff-art"><label class="pill ff-up">${icon('frame')} ${L.artSrc ? 'Trocar imagem' : 'Escolher imagem'}<input type="file" accept="image/*" id="edart" hidden></label>
      <label class="ff-ck"><input type="checkbox" data-l="chkArt" ${L.chkArt ? 'checked' : ''}>Mostrar</label></div>
    <div class="ff-row">${fld('Zoom %', numIn(Lk('artZoom'), L.artZoom, 10, 600, 5))}${fld('Posição X', numIn(Lk('artX'), L.artX, -2000, 2000, 5))}${fld('Posição Y', numIn(Lk('artY'), L.artY, -2000, 2000, 5))}</div>
    <p class="ff-hint">Dica: arraste a arte na prévia para enquadrar. <button type="button" class="lnk" data-act="edArtReset">↺ Centralizar</button></p>
  </div>

  <div class="ff-sec"><h4>Rodapé</h4>
    <div class="ff-row">${fld('Artista', txtIn(Lk('artistName'), L.artistName), { chk: 'chkArtist', w: 'w2' })}${fld('Numeração', txtIn(Lk('setInfo'), L.setInfo, '001/204 • PT • 1'), { chk: 'chkSet', w: 'w2' })}</div>
    <div class="ff-row">${fld('Símbolo de raridade', `<div class="ff-pair">${sel('data-r="shape"', rShape, RARITY_SHAPES)}${sel('data-r="tier"', rTier, RARITY_TIERS)}</div>`, { chk: 'chkRarity', w: 'w3' })}</div>
    <div class="ff-row">${fld('Coleção', `${txtIn(`${G('collection')} list="edcols"`, d.collection || '', 'Coleção Principal')}<datalist id="edcols">${cols.map(c => `<option value="${esc(c)}">`).join('')}</datalist>`, { w: 'w3' })}</div>
  </div>

  <div class="ff-sec"><h4>No jogo</h4>
    <div class="ff-row">${fld('Categoria', sel(G('kind'), d.kind, [['criatura', 'Personagem'], ['apoiador', 'Apoiador'], ['item', 'Item']]), { w: 'w2' })}
      ${fld('Raridade', sel(G('rarity'), d.rarity, [[1, '◆'], [2, '◆◆'], [3, '◆◆◆'], [4, '◆◆◆◆']]))}</div>
    <div class="ff-row">${fld('Aparece no pacote', sel(G('pack'), d.pack, [['todos', 'Todos os pacotes'], ...PACKS.map(p => [p.id, p.name])]), { w: 'w3' })}</div>
    ${isCr ? `
    <div class="ff-row">${fld('Elemento', sel(G('elem'), d.elem || '', [['', `Automático (${TYPES[I.autoType].n})`], ...Object.entries(TYPES).map(([k, t]) => [k, t.n])]), { w: 'w2' })}
      ${fld('Alcance', sel(G('range'), d.range, [['melee', '⚔ Corpo a corpo'], ['ranged', '🏹 Distância']]), { w: 'w2' })}</div>
    <div class="ff-row">${fld('Estágio', sel(G('stage'), d.stage, [[0, 'Básico'], [1, 'Estágio 1'], [2, 'Estágio 2']]))}
      ${+d.stage ? fld('Evolui de', sel(G('evolvesFrom'), d.evolvesFrom, [['', '— escolha —'], ...evoPool.map(c => [c.id, c.name + (c.custom ? ' ★' : '')])]), { w: 'w2' }) : ''}
      <label class="ff-f ff-chk"><input type="checkbox" ${G('ex')} ${d.ex ? 'checked' : ''}><span>Carta ex</span></label></div>
    <p class="ff-hint">No jogo: <b>${I.hp} PV</b> · <b>${I.pa} PA</b> (ações por turno) · ✊ <b>${I.act}</b> · ✋ <b>${I.react}</b> · ${esc(I.race || '—')} • ${esc(I.cls || '—')} • ${TYPES[I.type].n}<br>
      ${TYPES[I.type].n} vence: ${tn(beats)} · perde para: ${tn(beatenBy)}. ✊ soma no dano e ✋ reduz o dano recebido só com vantagem.</p>
  </div>
  <div class="ff-sec"><h4>Habilidades</h4><div id="edabil">${abilitiesHTML()}</div></div>` : `
    ${fld('Efeito', sel(G('effect'), d.effect, Object.entries(TRAINER_FX)), { w: 'w3' })}
    <p class="ff-hint">Treinadores não custam PA. ${d.kind === 'apoiador' ? 'Só 1 Apoiador por turno.' : 'Itens podem ser usados à vontade.'}</p>
  </div>`}`;
}
function previewHTML() {
  const c = customToCard(ED.def);
  if (c.kind === 'criatura' && c.evolvesFrom && !CARD[c.evolvesFrom]) { c.stage = 0; c.evolvesFrom = null; }
  return cardHTML(c);
}
function refreshPreview(abil) {
  const p = $('#fpv'); if (p) p.innerHTML = previewHTML();
  const u = $('#edundo'); if (u) { u.disabled = !ED.hist.length; u.querySelector('b').textContent = ED.hist.length; }
  if (abil) { const a = $('#edabil'); if (a) a.innerHTML = abilitiesHTML(); }
}
function openEditor(id) {
  const d = id ? CUSTOM.find(x => x.id === id) : null;
  if (d) ED.def = clone(d);
  else { ED.def = defFromLook(defaultLook()); ED.def.review = false; }
  ED.isNew = !d; ED.hist = []; ED.lastKey = '';
  go('forgeEdit');
}

/* ---------------- telas ---------------- */
function devLockedHTML() {
  return `<div class="col forge"><div class="top-back"><button class="round" data-act="go" data-to="menu">${icon('back')}</button></div>
    <h1 class="sec-title">Editor de Cartas</h1><div class="rainbow"></div>
    <div class="col-panel"><p class="ff-intro">${icon('lock')} Só para contas de desenvolvedor.</p>
    <button class="btn-main ff-imp" data-act="devLogin">Entrar como desenvolvedor</button></div></div>`;
}
function forgeGridHTML() {
  const q = nrm(ED.q);
  const list = CUSTOM.filter(d => CARD[d.id] && (!ED.col || d.collection === ED.col) &&
    (!q || nrm([CARD[d.id].name, d.look.cardSubtitle, d.look.cardClass, d.look.rulesText, d.collection].join(' ')).includes(q)));
  if (!list.length) return `<p class="empty-msg" style="padding:0 30px">${CUSTOM.length ? 'Nenhuma carta encontrada.' : 'Nenhuma carta ainda. Toque em “Nova carta” ou importe um arquivo .json.'}</p>`;
  return list.map(d => `<div class="gc" data-act="forgeEdit" data-id="${d.id}">${cardHTML(CARD[d.id])}${d.review ? '<span class="ff-rev">Revisar</span>' : ''}</div>`).join('');
}
Object.assign(SCREENS, {
  forge: { tab: 'menu', render() {
    if (!S.dev) return devLockedHTML();
    const cols = [...new Set(CUSTOM.map(d => d.collection).filter(Boolean))];
    return `<div class="col forge">
      <div class="top-back"><button class="round" data-act="go" data-to="menu">${icon('back')}</button></div>
      <h1 class="sec-title">Editor de Cartas</h1><div class="rainbow"></div>
      <div class="col-panel">
        <p class="ff-intro">Desenhe a carta e diga o que ela faz, tudo aqui. Ao salvar, ela entra no jogo (pacotes, coleção e batalha).</p>
        <div class="ff-actions">
          <button class="btn-main ff-imp" data-act="forgeNew">＋ Nova carta</button>
          <div class="ff-actions2">
            <label class="pill ff-up">Importar .json<input type="file" accept=".json,application/json" id="ffimp" hidden></label>
            <button class="pill" data-act="forgeExport" ${CUSTOM.length ? '' : 'disabled'}>Salvar backup</button>
          </div>
        </div>
        <div class="col-search-w">${icon('search')}<input class="col-search" id="edq" placeholder="Buscar cartas…" value="${esc(ED.q)}" autocomplete="off"></div>
        ${cols.length > 1 ? `<div class="chips">${[['', 'Todas'], ...cols.map(c => [c, c])].map(([k, n]) => `<button class="${ED.col === k ? 'on' : ''}" data-act="edCol" data-c="${esc(k)}">${esc(n)}</button>`).join('')}</div>` : ''}
      </div>
      <div class="grid" id="edgrid">${forgeGridHTML()}</div>
    </div>`;
  }, bind(el) {
    const f = $('#ffimp', el); if (!f) return;
    f.addEventListener('change', () => { if (f.files[0]) importFile(f.files[0]); f.value = ''; });
    const q = $('#edq', el); q.addEventListener('input', () => { ED.q = q.value; $('#edgrid', el).innerHTML = forgeGridHTML(); });
  }},

  forgeEdit: { tab: 'menu', render() {
    const d = ED.def; if (!d || !S.dev) return SCREENS.forge.render();
    return `<div class="col forge">
      <div class="top-back"><button class="round" data-act="forgeBack">${icon('back')}</button></div>
      <h1 class="sec-title">${ED.isNew ? 'Nova carta' : 'Editar carta'}</h1><div class="rainbow"></div>
      <div class="ff-top">
        <div class="ff-pv" id="fpv" title="Arraste a arte para enquadrar">${previewHTML()}</div>
        <div class="ff-tools">
          <button class="pill" id="edundo" data-act="edUndo" ${ED.hist.length ? '' : 'disabled'}>↶ Desfazer <b>${ED.hist.length}</b></button>
          <button class="pill" data-act="edZoom">${icon('search')} Ampliar</button>
          <button class="pill" data-act="edPNG">⬇ Imagem PNG</button>
          <button class="pill" data-act="edJSON">⬇ Arquivo .json</button>
          ${ED.isNew ? '' : '<button class="pill" data-act="edDup">⧉ Duplicar</button>'}
        </div>
      </div>
      <form class="ff-form" id="ffform" onsubmit="return false">${editorFormHTML()}</form>
      <div class="ff-foot">
        ${ED.isNew ? '' : `<button class="pill ff-del" data-act="forgeDel">Excluir</button>`}
        <button class="btn-main" data-act="forgeSave">Salvar carta</button>
      </div>
    </div>`;
  }, bind(el) {
    const form = $('#ffform', el); if (!form) return;
    const val = t => t.type === 'checkbox' ? t.checked : t.type === 'number' ? (t.value === '' ? 0 : +t.value) : t.value;
    const apply = (t, typing) => {
      const d = ED.def;
      if (t.dataset.l) {
        const k = t.dataset.l; edSnap('l:' + k, typing);
        d.look[k] = val(t);
        // dado escolhido: o número passa a ser o do dado (como no CardStudio)
        if ((k === 'diceStat1' || k === 'diceStat2') && !typing) { const m = String(t.value).match(/\d+/); if (m) d.look[k + 'Val'] = m[0]; else if (t.value === 'hand' && !d.look[k + 'Val']) d.look[k + 'Val'] = '1'; }
        if (k === 'cardClass') { // tintas citadas na classificação viram as tintas da carta
          const inks = [...String(t.value).matchAll(/\{(?:d\d+\s+)?(amber|amethyst|emerald|ruby|sapphire|steel)\}/gi)].map(x => x[1].toLowerCase());
          if (inks.length) d.look.activeInks = [...new Set(inks)];
        }
        if (t.type === 'checkbox') t.closest('.ff-f') && t.closest('.ff-f').classList.toggle('off', !t.checked);
        return k === 'rulesText' || k === 'cardClass' || k === 'inkCost' || k === 'loreCount' || /diceStat/.test(k);
      }
      if (t.dataset.r) {
        edSnap('rar', false);
        const [s0 = 'triangle', t0 = 'gold'] = String(d.look.rarityType || '').split('-');
        d.look.rarityType = t.dataset.r === 'shape' ? `${t.value}-${t0}` : `${s0}-${t.value}`;
        return false;
      }
      if (t.dataset.g) { edSnap('g:' + t.dataset.g, typing); d[t.dataset.g] = val(t); return false; }
      if (t.dataset.x != null) {
        edSnap('x:' + t.dataset.x + t.dataset.k, typing);
        const I = cardInfo(d), a = I.abilities.find(x => nrm(x.name) === t.dataset.x) || noFx();
        d.fx = d.fx || {};
        d.fx[t.dataset.x] = { ...Object.fromEntries(FX_KEYS.map(k => [k, a[k]])), ...(d.fx[t.dataset.x] || {}), [t.dataset.k]: val(t) };
        return false;
      }
    };
    form.addEventListener('focusin', e => { if (e.target.dataset.focus) ED.focus = e.target.dataset.focus; });
    form.addEventListener('input', e => {
      const t = e.target; if (t.type === 'file' || t.tagName === 'SELECT' || t.type === 'checkbox') return;
      apply(t, true); refreshPreview(t.dataset.l === 'rulesText');
    });
    form.addEventListener('change', e => {
      const t = e.target;
      if (t.id === 'edart' && t.files[0]) {
        const f = t.files[0];
        edSnap('art', false);
        artPutBlob(f).then(src => { Object.assign(ED.def.look, { artSrc: src, artX: 0, artY: 0, artZoom: 100, chkArt: true }); rerender(); toast('Imagem carregada'); })
          .catch(() => readFile(f, 'readAsDataURL').then(u => { Object.assign(ED.def.look, { artSrc: u, artX: 0, artY: 0, artZoom: 100 }); rerender(); }));
        return;
      }
      if (t.tagName === 'SELECT' || t.type === 'checkbox') apply(t, false);
      const k = t.dataset.l || t.dataset.g;
      if (['kind', 'stage', 'elem', 'cardClass', 'diceStat1', 'diceStat2'].includes(k)) { rerender(); return; }
      refreshPreview(t.dataset.l === 'rulesText');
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
    const end = () => { if (!drag) return; drag = null; ['artX', 'artY'].forEach(k => { const i = $(`[data-l="${k}"]`, el); if (i) i.value = ED.def.look[k]; }); refreshPreview(); };
    pv.addEventListener('pointerup', end); pv.addEventListener('pointercancel', end);
    pv.addEventListener('wheel', e => {
      if (!ED.def.look.artSrc) return; e.preventDefault();
      edSnap('zoom', true);
      ED.def.look.artZoom = Math.max(10, Math.min(600, Math.round((+ED.def.look.artZoom || 100) * (e.deltaY < 0 ? 1.06 : 1 / 1.06))));
      const i = $('[data-l="artZoom"]', el); if (i) i.value = ED.def.look.artZoom; refreshPreview();
    }, { passive: false });
  }},
});

function saveDef() {
  const d = ED.def;
  if (!String(d.look.cardTitle || '').trim()) { toast('Dê um nome para a carta'); return false; }
  if (d.kind === 'criatura' && +d.stage && !d.evolvesFrom) { toast('Escolha de quem esta carta evolui'); return false; }
  d.review = false; d.updatedAt = new Date().toISOString(); d.collection = String(d.collection || '').trim() || 'Coleção Principal';
  const k = CUSTOM.findIndex(x => x.id === d.id), prev = k >= 0 ? CUSTOM[k] : null, saved = clone(d);
  if (k >= 0) CUSTOM[k] = saved; else CUSTOM.push(saved);
  if (!saveCustom()) { if (prev) CUSTOM[k] = prev; else CUSTOM.pop(); return false; }
  registerCustom(saved);
  const gave = !owned(d.id); if (gave) S.collection[d.id] = 2;
  save(); artGC();
  toast(gave ? 'Carta salva! 2 cópias foram para a sua coleção' : 'Carta salva!');
  ED.isNew = false;
  return true;
}
const edDirty = () => { const o = CUSTOM.find(x => x.id === ED.def.id); return ED.isNew ? ED.hist.length > 0 : !o || JSON.stringify(o) !== JSON.stringify(ED.def); };

Object.assign(ACT, {
  forgeNew: () => openEditor(null),
  forgeEdit: d => openEditor(d.id),
  forgeExport: () => exportDefs(CUSTOM, 'arcanum_cartas.json'),
  edCol: d => { ED.col = d.c; go('forge'); },
  forgeBack: () => {
    if (!edDirty()) { go('forge'); return; }
    modal(`<div class="mod"><h3>Sair sem salvar?</h3><p style="text-align:center">As mudanças desta carta serão perdidas.</p>
      <div class="mod-foot"><button class="pill" data-act="closeModal">Continuar editando</button><button class="pill" data-act="edLeave">Sair</button><button class="btn-next" style="min-width:120px" data-act="edSaveLeave">Salvar</button></div></div>`);
  },
  edLeave: () => { closeModal(); ED.def = null; artGC(); go('forge'); },
  edSaveLeave: () => { closeModal(); if (saveDef()) { ED.def = null; go('forge'); } },
  forgeSave: () => { if (saveDef()) { ED.def = null; go('forge'); } },
  edUndo,
  edInk: d => {
    const L = ED.def.look, i = L.activeInks.indexOf(d.k);
    if (i >= 0 && L.activeInks.length === 1) { toast('A carta precisa de ao menos 1 tinta'); return; }
    edSnap('ink', false);
    if (i >= 0) L.activeInks.splice(i, 1); else L.activeInks.push(d.k);
    $$('.ink-row .ink').forEach(b => b.classList.toggle('on', L.activeInks.includes(b.dataset.k)));
    refreshPreview();
  },
  edTag: d => {
    const key = ED.focus || 'rulesText', ta = $(`[data-l="${key}"]`); if (!ta) return;
    edSnap('tag', false);
    const s = ta.selectionStart ?? ta.value.length, e = ta.selectionEnd ?? ta.value.length;
    ta.value = ta.value.slice(0, s) + d.t + ta.value.slice(e);
    ED.def.look[key] = ta.value;
    ta.focus(); ta.setSelectionRange(s + d.t.length, s + d.t.length);
    refreshPreview(key === 'rulesText');
  },
  edArtReset: () => { edSnap('art', false); Object.assign(ED.def.look, { artX: 0, artY: 0, artZoom: 100 }); rerender(); },
  edZoom: () => modal(`<div class="zoom" data-act="closeModal">${previewHTML()}</div>`, 'clear'),
  edPNG: exportPNG,
  edJSON: () => exportDefs([ED.def], slug(ED.def.look.cardTitle) + '.json'),
  edDup: () => {
    if (edDirty() && !saveDef()) return;
    const c = clone(ED.def); c.id = newCardId(); c.look.cardTitle = (c.look.cardTitle || 'Carta') + ' (cópia)'; c.review = false;
    ED.def = c; ED.isNew = true; ED.hist = []; go('forgeEdit'); toast('Cópia criada: salve para guardar');
  },
  forgeDel: () => modal(`<div class="mod"><h3>Excluir carta?</h3><p style="text-align:center">“${esc(ED.def.look.cardTitle || 'Sem nome')}” sai do editor, da sua coleção e do seu baralho. Não dá para desfazer (a não ser que você tenha um backup).</p>
      <div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button><button class="pill" style="background:#ff5a7a;color:#fff" data-act="forgeDelOk">Excluir</button></div></div>`),
  forgeDelOk: () => {
    const id = ED.def.id;
    CUSTOM = CUSTOM.filter(x => x.id !== id); saveCustom();
    unregisterCustom(id); save(); artGC();
    ED.def = null; closeModal(); toast('Carta excluída'); go('forge');
  },
  devLogin: () => modal(`<div class="mod"><h3>Conta de desenvolvedor</h3>
      <p style="text-align:center;color:#7d889a">Digite o código de desenvolvedor para liberar o Editor de Cartas.</p>
      <input class="inp" id="devcode" type="password" autocomplete="off" placeholder="Código">
      <div class="mod-foot"><button class="pill" data-act="closeModal">Cancelar</button><button class="btn-next" style="min-width:140px" data-act="devCheck">Entrar</button></div></div>`),
  devCheck: () => {
    const v = ($('#devcode') || {}).value || '';
    if (v.trim() !== DEV_CODE) { toast('Código incorreto'); return; }
    S.dev = true; save(); closeModal(); toast('Modo desenvolvedor ativado'); go('forge');
  },
  devLogout: () => { S.dev = false; save(); toast('Modo desenvolvedor desativado'); rerender(); },
});
