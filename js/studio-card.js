/* =========================================================
   CARTA NO LAYOUT DO CARDSTUDIO
   Desenho da carta (layout do CardStudio), usado em todo o jogo e no Editor de Cartas, em JS puro.
   A Vida fica no escudo à direita do nome (icons/escudo-vida.png); a estrela do rodapé é a raridade. O alcance é de cada habilidade (forma do ícone).
   A carta tem 450×630 px e é escalada para caber no espaço (ver fitStudioCards).
   ========================================================= */
const STUDIO_W = 450, STUDIO_H = 630;
const INK_PALETTES = {
  amber:    { name: 'Amber',    primary: '#d98918', secondary: '#9c5b08', subbar: '#6d4009', statBg: '#b86d0f', accent: '#f5b041' },
  amethyst: { name: 'Amethyst', primary: '#732c7b', secondary: '#4c1852', subbar: '#4a2650', statBg: '#6c3271', accent: '#a955b2' },
  emerald:  { name: 'Emerald',  primary: '#1e8449', secondary: '#10522b', subbar: '#114225', statBg: '#1c7340', accent: '#45b372' },
  ruby:     { name: 'Ruby',     primary: '#c9242b', secondary: '#8a1217', subbar: '#61191b', statBg: '#8e2427', accent: '#e64c53' },
  sapphire: { name: 'Sapphire', primary: '#1b76b5', secondary: '#0f4770', subbar: '#133b59', statBg: '#19669c', accent: '#48a0dc' },
  steel:    { name: 'Steel',    primary: '#67747d', secondary: '#434d54', subbar: '#384047', statBg: '#58646d', accent: '#909ea8' },
};
/* Cores prontas além das tintas acima, e a ordem dos quadrados no Editor. Uma tinta pode ser o nome de uma
   paleta (amber…) ou uma cor qualquer "#rrggbb" (a cor personalizada): aí as outras cores da paleta saem dela (inkPal). */
const INK_PRESETS = [['#1f3a8a', 'Marinho'], ['#7a4a24', 'Marrom']];
const INK_ORDER = ['ruby', 'sapphire', 'amber', '#1f3a8a', 'emerald', '#7a4a24', 'amethyst', 'steel'];
const isHexInk = k => /^#[0-9a-f]{6}$/i.test(k || '');
// mistura a cor h com preto (t < 0) ou branco (t > 0)
function inkMix(h, t) {
  const n = parseInt(h.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255], to = t < 0 ? 0 : 255, a = Math.abs(t);
  return '#' + c.map(v => Math.round(v + (to - v) * a).toString(16).padStart(2, '0')).join('');
}
function inkPal(k) {
  if (INK_PALETTES[k]) return INK_PALETTES[k];
  if (!isHexInk(k)) return null;
  const h = k.toLowerCase();
  return { name: h, primary: h, secondary: inkMix(h, -.35), subbar: inkMix(h, -.5), statBg: inkMix(h, -.15), accent: inkMix(h, .3) };
}
const sid = p => p + '_' + Math.random().toString(36).slice(2, 9);
const INK_RE = 'amber|amethyst|emerald|ruby|sapphire|steel';

// pedrinha de tinta usada como símbolo de nível (e, vazada, como símbolo de passiva)
function scSymbolSVG(kind, fillColor = '#060608', strokeColor = '#ffffff') {
  const s = `stroke="${strokeColor}" stroke-width="4.5" stroke-linejoin="round"`;
  if (kind === 'passive') return `<svg viewBox="0 0 100 100" width="100%" height="100%"><polygon points="50,6 90,28 90,72 50,94 10,72 10,28" fill="#060608" ${s}/><circle cx="50" cy="50" r="17" fill="none" stroke="${strokeColor}" stroke-width="9"/></svg>`;
  return `<svg viewBox="0 0 100 100" width="100%" height="100%"><polygon points="50,6 90,28 90,72 50,94 10,72 10,28" fill="${fillColor}" ${s}/></svg>`;
}
/* raridade: estrela de quatro pontas (curvas) na cor da raridade, com contorno escuro para aparecer em qualquer fundo. */
const RARITY_NAMES = { 1: 'Bronze', 2: 'Prata', 3: 'Ouro', 4: 'Colorido' };
const RARITY_STOPS = { 1: ['#ffd2a6', '#c9783a', '#8a4a1c'], 2: ['#ffffff', '#cfd8e3', '#8794a6'], 3: ['#fff6b0', '#f7b51c', '#b87408'],
  4: ['#ff5e7e', '#facc15', '#4ade80', '#38bdf8', '#c084fc'] };
const REACH_NAMES = { melee: 'Corpo a corpo', mid: 'Meia distância', ranged: 'Distância', item: 'Item' };
const STAR_PATH = 'M15,2 C16.2,10.5 19.5,13.8 28,15 C19.5,16.2 16.2,19.5 15,28 C13.8,19.5 10.5,16.2 2,15 C10.5,13.8 13.8,10.5 15,2 Z';
function scRaritySVG(rarity) {
  const id = sid('rr'), st = RARITY_STOPS[rarity] || RARITY_STOPS[1];
  return `<svg viewBox="0 0 30 30" role="img" aria-label="${RARITY_NAMES[rarity] || ''}"><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="3" y1="3" x2="27" y2="27">${st.map((c, i) => `<stop offset="${Math.round(i / (st.length - 1) * 100)}%" stop-color="${c}"/>`).join('')}</linearGradient></defs>`
    + `<path d="${STAR_PATH}" fill="#0b0d14" stroke="#0b0d14" stroke-width="3.4" stroke-linejoin="round"/><path d="${STAR_PATH}" fill="url(#${id})"/></svg>`;
}
// raridade de uma carta, para usar em textos e listas
const rarityHTML = c => `<span class="rar" title="${RARITY_NAMES[c.rarity]}">${scRaritySVG(c.rarity)}</span>`;
// raridade sem uma carta específica
const rarityTrio = r => `<span class="rar trio" title="${RARITY_NAMES[r]}">${scRaritySVG(r)}</span>`;
// desenho da carta do jogo, com o que não fica no desenho (raridade)
const cardStudioHTML = c => studioCardHTML(c.studio, { ...(c.studioOv || {}), rarity: c.rarity });
/* ícone da habilidade: a cor é o grau, a forma é o alcance e os pontos pretos são a área
   forma: 1 hexágono = corpo a corpo · 2 losango = meia distância · 3 círculo = distância
   área: alvo único = ponto no centro · linha de frente = 3 na horizontal · fila = 3 na vertical · todos = 4 pontos
   passiva = círculo cinza sem ponto */
const TARGET_DOTS = { alvo: ['c'], fileira: ['l', 'c', 'r'], coluna: ['t', 'c', 'b'], todos: ['t', 'l', 'r', 'b'], nada: [] };
const TARGET_NAMES = { alvo: 'Alvo único', fileira: 'Linha de frente', coluna: 'Fila', todos: 'Todos', nada: 'Sem área', passiva: 'Passiva' };
const DOT_AT = { c: [15, 15], t: [15, 7], b: [15, 23], l: [7, 15], r: [23, 15] };
const RANGE_TITLE = { 1: 'Corpo a corpo', 2: 'Meia distância', 3: 'Distância' };
function scTargetSVG(kind, color, n) {
  const st = `fill="${color}" stroke="#f5ecd8" stroke-width="1.6" stroke-linejoin="round"`;
  const shape = n == 2 ? `<rect x="5" y="5" width="20" height="20" rx="2.5" transform="rotate(45 15 15)" ${st}/>`
    : n == 1 ? `<polygon points="15,1.5 26.7,8.25 26.7,21.75 15,28.5 3.3,21.75 3.3,8.25" ${st}/>`
    : `<circle cx="15" cy="15" r="13" ${st}/>`;
  const s = n == 1 || n == 2 ? .85 : 1;   // no losango e no hexágono os pontos ficam um pouco mais juntos
  const dots = (TARGET_DOTS[kind] || []).map(k => `<circle cx="${15 + (DOT_AT[k][0] - 15) * s}" cy="${15 + (DOT_AT[k][1] - 15) * s}" r="${3 * s}" fill="#0b0d14"/>`).join('');
  return `<svg viewBox="0 0 30 30" width="100%" height="100%" overflow="visible">${shape}${dots}</svg>`;
}
const targetIcon = (kind, color, n) => `<span class="inline-symbol target-icon" title="${[TARGET_NAMES[kind], RANGE_TITLE[n]].filter(Boolean).join(' · ')}">${scTargetSVG(kind, color, n)}</span>`;
// recebe texto JÁ escapado (sem < >) e troca os códigos {…} pelos símbolos: habilidade {alvo ruby 2} (área, nível e alcance 1 a 3),
// passiva {passiva} e nível {ruby}
function scInline(str) {
  const pal = k => (INK_PALETTES[String(k).toLowerCase()] || {}).primary;
  return str
    .replace(new RegExp(`\\{(alvo|fileira|coluna|todos)(?:[\\s_-]+(${INK_RE}))?(?:[\\s_-]+([123]))?\\}`, 'gi'), (_, kind, ink, n) =>
      targetIcon(kind.toLowerCase(), (ink && pal(ink)) || pal('emerald'), +n || 0))
    .replace(/\{passiva\}/gi, () => targetIcon('passiva', pal('steel')))
    .replace(new RegExp(`\\{(${INK_RE})\\}`, 'gi'), (_, ink) => targetIcon('nada', pal(ink) || pal('emerald')));
}
function scRules(raw) {
  if (!String(raw).trim()) return '';
  return String(raw).split('\n').map(line => {
    const h = esc(line).replace(/\[([^\]]+)\]/g, '<span class="ability-badge">$1</span>');
    return `<div class="rule-line">${scInline(h)}</div>`;
  }).join('');
}

// brilho que cada borda já traz (o campo `foil` do desenho troca esse brilho)
const BORDER_FOIL = ['holo', 'reverse', 'textured', 'confetti', 'cracked', 'prism', 'radiant', 'gallery', 'gold'];

/* desenha a carta. `d` = desenho (look); `ov` = valores que substituem os do desenho */
function studioCardHTML(d, ov = {}) {
  const card = { ...d, ...ov };
  const inks = Array.isArray(card.activeInks) && card.activeInks.filter(inkPal).length ? card.activeInks.filter(inkPal) : ['amethyst'];
  const p1 = inkPal(inks[0]) || INK_PALETTES.amethyst;
  let grad = `linear-gradient(135deg, ${p1.primary} 0%, ${p1.secondary} 100%)`, sub = p1.subbar;
  if (inks.length > 1) {
    grad = `linear-gradient(135deg, ${inks.map((k, i) => `${inkPal(k).primary} ${i / (inks.length - 1) * 100}%`).join(', ')})`;
    sub = `linear-gradient(90deg, ${inks.map((k, i) => `${inkPal(k).subbar} ${i / (inks.length - 1) * 100}%`).join(', ')})`;
  }
  const border = card.borderStyle || 'default', ch = card.char !== false; // personagem: mostra a Vida
  const foil = card.foil || (BORDER_FOIL.includes(border) ? border : 'none');
  const full = card.layout === 'full' ? `is-full nm-${card.nameStyle || 'outline'} tx-${card.textStyle || 'dark'}` : '';
  const s = v => String(v == null ? '' : v);
  const title = s(card.cardTitle).trim(), subt = card.chkSubtitle && s(card.cardSubtitle).trim();
  const rules = s(card.rulesText).trim(), flavor = card.chkFlavor && s(card.flavorText).trim();
  return `<div class="lorcana-card border-${border} foil-${foil} ${full}"
    style="--ink-primary:${p1.primary};--ink-secondary:${p1.secondary};--ink-subbar:${p1.subbar};--ink-accent:${p1.accent};--ink-gradient:${grad};--ink-subbar-gradient:${sub}">
    <div class="card-outer-frame"></div>
    <div class="ereader-dotcode-bars"><div class="ereader-strip-left"></div><div class="ereader-strip-bottom"></div></div>
    <div class="foil-card-overlay"></div>
    <div class="art-layer">${card.chkArt && card.artSrc ? `<img src="${artURL(card.artSrc)}" alt="" class="art-img" draggable="false" style="transform:translate(calc(-50% + ${+card.artX || 0}px), calc(-50% + ${+card.artY || 0}px)) scale(${(+card.artZoom || 100) / 100})">` : ''}<div class="foil-art-overlay"></div></div>
    <div class="card-lower-section"><div class="middle-assembly">
      <div class="name-bar ${!title && !subt ? 'is-empty-name' : ''}" style="padding-left:16px;padding-right:${ch ? 94 : 16}px">
        ${title ? `<div class="card-title-text">${esc(title)}${border === 'prism' && !title.includes('♢') ? ' ♢' : ''}</div>` : ''}
        ${subt ? `<div class="card-subtitle-text">${esc(subt)}</div>` : ''}
        ${ch ? `<div class="hp-box ${s(card.hp).trim().length > 2 ? 'long' : ''}" title="Pontos de Vida"><span>${esc(s(card.hp).trim() || '0')}</span></div>` : ''}
      </div>
      ${s(card.cardClass).trim() ? `<div class="classification-bar"><div class="classification-label">${esc(card.cardClass)}</div></div>` : ''}
    </div>
    ${rules || flavor ? `<div class="parchment-box"><div class="text-fit-wrapper">
      ${rules ? `<div class="rules-content">${scRules(card.rulesText)}</div>` : ''}
      ${flavor ? `<svg class="flavor-divider" viewBox="0 0 320 12"><line x1="0" y1="6" x2="22" y2="6" stroke="#6e5a3b" stroke-width="1"/><polygon points="22,6 32,2 42,6 32,10" fill="none" stroke="#6e5a3b" stroke-width="1"/><polygon points="42,6 49,3.5 56,6 49,8.5" fill="none" stroke="#6e5a3b" stroke-width="1"/><line x1="56" y1="6" x2="315" y2="6" stroke="#6e5a3b" stroke-width="1"/></svg>` : ''}
      ${flavor ? `<div class="flavor-content">${esc(flavor)}</div>` : ''}
    </div></div>` : ''}
    </div>
    <div class="card-bottom-footer">
      <div class="footer-left-col">
        ${card.chkArtist && card.artistName ? `<div class="artist-row"><svg width="14" height="10" viewBox="0 0 20 14"><polygon points="0,7 13,1 20,7 13,13" fill="#ffffff"/><circle cx="12" cy="7" r="2" fill="#060608"/></svg><span>${esc(card.artistName)}</span></div>` : ''}
        ${card.setInfo ? `<div class="set-number-row">${esc(card.setInfo)}</div>` : ''}
      </div>
      <div class="footer-center-rarity">${scRaritySVG(card.rarity)}</div>
      <div class="footer-right-col">NënzinNS | Jabuticaba®</div>
    </div>
  </div>`;
}

/* escala cada carta (450×630) para a largura do espaço onde ela está */
(() => {
  if (!window.ResizeObserver) return;
  const ro = new ResizeObserver(es => es.forEach(e => {
    const w = e.contentRect.width; if (!w) return;
    e.target.style.setProperty('--ss', w / (e.target.classList.contains('loc') ? STUDIO_H : STUDIO_W));
  }));
  const scan = root => (root.querySelectorAll ? root.querySelectorAll('.card.sc:not([data-ro])') : []).forEach(el => { el.dataset.ro = 1; ro.observe(el); });
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) { if (n.matches('.card.sc:not([data-ro])')) { n.dataset.ro = 1; ro.observe(n); } scan(n); } })))
    .observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', () => scan(document));
})();
