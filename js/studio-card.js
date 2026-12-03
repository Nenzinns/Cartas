/* =========================================================
   CARTA NO LAYOUT DO CARDSTUDIO
   Desenho da carta (layout do CardStudio), usado em todo o jogo e no Editor de Cartas, em JS puro.
   Hexágono = Pontos de Vida · estrelas = Ações · punhos = ✊ Ação e ✋ Reação.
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
const FIST_POLY_LEFT = "47.7,4.5 62.3,7.1 67.6,8.7 69.4,9.9 72.8,13.3 73.1,14.4 73.8,15.2 73.8,16.0 74.6,17.5 74.6,18.6 75.0,19.1 75.0,23.6 85.0,24.0 88.4,25.2 90.7,26.7 92.9,29.0 94.8,32.4 95.1,34.7 95.5,35.1 95.5,39.7 95.1,40.1 95.1,41.2 94.4,42.4 94.4,43.1 93.2,44.6 94.8,47.4 95.1,49.6 95.5,50.0 95.5,54.6 95.1,55.0 94.8,57.3 93.2,59.9 94.8,62.2 95.1,64.6 95.5,64.9 95.5,69.5 95.1,69.8 94.8,72.2 93.7,74.5 91.0,77.6 91.4,80.6 91.8,80.9 91.8,83.3 91.4,83.7 91.4,85.6 91.0,85.9 91.0,86.7 89.5,89.8 87.7,92.0 85.0,94.0 80.9,95.5 8.6,95.5 6.8,94.8 4.5,92.0 4.5,27.4 4.9,26.7 6.8,24.8 8.2,24.0 15.7,23.6 29.9,10.2 35.1,6.8 41.1,4.9 43.3,4.5 47.4,4.5";
const FIST_POLY_RIGHT = "52.3,4.5 37.7,7.1 32.4,8.7 30.6,9.9 27.2,13.3 26.9,14.4 26.2,15.2 26.2,16.0 25.4,17.5 25.4,18.6 25.0,19.1 25.0,23.6 15.0,24.0 11.6,25.2 9.3,26.7 7.1,29.0 5.2,32.4 4.9,34.7 4.5,35.1 4.5,39.7 4.9,40.1 4.9,41.2 5.6,42.4 5.6,43.1 6.8,44.6 5.2,47.4 4.9,49.6 4.5,50.0 4.5,54.6 4.9,55.0 5.2,57.3 6.8,59.9 5.2,62.2 4.9,64.6 4.5,64.9 4.5,69.5 4.9,69.8 5.2,72.2 6.3,74.5 9.0,77.6 8.6,80.6 8.2,80.9 8.2,83.3 8.6,83.7 8.6,85.6 9.0,85.9 9.0,86.7 10.5,89.8 12.3,92.0 15.0,94.0 19.1,95.5 91.4,95.5 93.2,94.8 95.5,92.0 95.5,27.4 95.1,26.7 93.2,24.8 91.8,24.0 84.3,23.6 70.1,10.2 64.9,6.8 58.9,4.9 56.7,4.5 52.6,4.5";
const sid = p => p + '_' + Math.random().toString(36).slice(2, 9);
const INK_RE = 'amber|amethyst|emerald|ruby|sapphire|steel';

// punho (✊ Ação à esquerda, ✋ Reação à direita) e a pedrinha de tinta usada como símbolo de nível
function scSymbolSVG(kind, fillColor = '#060608', strokeColor = '#ffffff', slot = 'left') {
  const s = `stroke="${strokeColor}" stroke-width="4.5" stroke-linejoin="round"`;
  if (kind === 'gem') return `<svg viewBox="0 0 100 100" width="100%" height="100%"><polygon points="50,6 90,28 90,72 50,94 10,72 10,28" fill="${fillColor}" ${s}/></svg>`;
  const id = sid('hs'), poly = slot === 'right' ? FIST_POLY_RIGHT : FIST_POLY_LEFT;
  return `<svg viewBox="0 0 100 100" width="100%" height="100%"><defs><clipPath id="${id}"><polygon points="${poly}"/></clipPath></defs>
    <polygon points="${poly}" fill="${fillColor}" ${s}/><rect x="50" y="0" width="50" height="100" fill="rgba(0,0,0,0.22)" clip-path="url(#${id})"/>
    <polygon points="${poly}" fill="none" ${s}/></svg>`;
}
// punho grande com o número (✊ Ação / ✋ Reação), na cor da tinta da carta
function scFistSVG(inks, value, slot = 'left') {
  const s = `stroke="#ffffff" stroke-width="4.5" stroke-linejoin="round"`, num = esc(String(value ?? '').trim() || '0');
  let fill = '#060608', defs = '';
  if (inks.length > 1) {
    const id = sid('bd');
    defs = `<defs><linearGradient id="${id}" x1="0%" y1="0%" x2="100%" y2="100%">${inks.map((k, i) => `<stop offset="${i / (inks.length - 1) * 100}%" stop-color="${(INK_PALETTES[k] || {}).primary || '#732c7b'}"/>`).join('')}</linearGradient></defs>`;
    fill = `url(#${id})`;
  } else if (inks.length === 1) fill = (INK_PALETTES[inks[0]] || {}).primary || '#732c7b';
  const poly = slot === 'right' ? FIST_POLY_RIGHT : FIST_POLY_LEFT, id = sid('fc');
  return `<svg viewBox="0 0 100 100" width="100%" height="100%">${defs}<defs><clipPath id="${id}"><polygon points="${poly}"/></clipPath></defs>
    <polygon points="${poly}" fill="${fill}" ${s}/><rect x="50" y="0" width="50" height="100" fill="rgba(0,0,0,0.22)" clip-path="url(#${id})"/>
    <polygon points="${poly}" fill="none" ${s}/>
    <text x="50" y="62" text-anchor="middle" fill="#ffffff" font-family="'Barlow Condensed', system-ui, sans-serif" font-weight="800" font-size="38" style="filter: drop-shadow(0 2px 3px rgba(0,0,0,0.95)) drop-shadow(0 1px 1px #000);">${num}</text></svg>`;
}
// hexágono dos Pontos de Vida
function scHpSVG(hp) {
  const v = esc(String(hp ?? '').trim() || '0');
  return `<svg viewBox="0 0 100 100" width="100%" height="100%"><polygon points="50,8 87,29 87,71 50,92 13,71 13,29" fill="#060608"/>
    <polygon points="50,13 82,31.5 82,68.5 50,87 18,68.5 18,31.5" fill="#060608" stroke="#d5bd7c" stroke-width="4.5" stroke-linejoin="round"/>
    <polygon points="50,19 77,34.5 77,65.5 50,81 23,65.5 23,34.5" fill="#060608"/>
    <text x="50" y="62" text-anchor="middle" fill="#ffffff" font-family="'Barlow Condensed', sans-serif" font-weight="700" font-size="38">${v}</text></svg>`;
}
// estrela das Ações
const scActionPipSVG = () => `<svg class="lore-icon-svg" viewBox="0 0 36 48"><path d="M 18,1 C 21,14 25,20 35,24 C 25,28 21,34 18,47 C 15,34 11,28 1,24 C 11,20 15,14 18,1 Z" fill="#090a0f" stroke="#ffffff" stroke-width="2.2"/><path d="M 18,11 C 19.5,18 22,21.5 27,24 C 22,26.5 19.5,30 18,37 C 16.5,30 14,26.5 9,24 C 14,21.5 16.5,18 18,11 Z" fill="#ffffff"/></svg>`;
/* símbolo do rodapé: a FORMA é o alcance (espada = corpo a corpo, arco = distância, poção = item)
   e a COR é a raridade (bronze, prata, ouro, colorido), sempre com contorno escuro para aparecer em qualquer fundo */
const RARITY_NAMES = { 1: 'Bronze', 2: 'Prata', 3: 'Ouro', 4: 'Colorido' };
const RARITY_STOPS = { 1: ['#ffd2a6', '#c9783a', '#8a4a1c'], 2: ['#ffffff', '#cfd8e3', '#8794a6'], 3: ['#fff6b0', '#f7b51c', '#b87408'],
  4: ['#ff5e7e', '#facc15', '#4ade80', '#38bdf8', '#c084fc'] };
const REACH_NAMES = { melee: 'Corpo a corpo', ranged: 'Distância', item: 'Item' };
const reachOf = c => (c.kind === 'criatura' ? (c.range === 'melee' ? 'melee' : 'ranged') : 'item');
function scReachSVG(kind, rarity) {
  const id = sid('rr'), st = RARITY_STOPS[rarity] || RARITY_STOPS[1], g = `url(#${id})`, dk = '#0b0d14';
  const defs = `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="3" y1="3" x2="27" y2="27">${st.map((c, i) => `<stop offset="${Math.round(i / (st.length - 1) * 100)}%" stop-color="${c}"/>`).join('')}</linearGradient></defs>`;
  // cada forma é desenhada duas vezes: o contorno escuro embaixo e a cor por cima
  const two = f => f(true) + f(false);
  const solid = shapes => two(o => `<g ${o ? `fill="${dk}" stroke="${dk}" stroke-width="3.6" stroke-linejoin="round"` : `fill="${g}"`}>${shapes}</g>`);
  let body;
  if (kind === 'melee') body = `<g transform="rotate(45 15 15) translate(15 15) scale(1.1) translate(-15 -15)">${solid('<polygon points="15,-1 18.6,3.4 18.6,18 11.4,18 11.4,3.4"/><rect x="7" y="18" width="16" height="3.8" rx="1.4"/><rect x="13" y="21.5" width="4" height="5"/><circle cx="15" cy="28" r="2.5"/>')}<line x1="15" y1="3.5" x2="15" y2="16.5" stroke="${dk}" stroke-opacity=".4" stroke-width="1.3"/></g>`;
  else if (kind === 'ranged') body = two(o => `<g fill="none" stroke="${o ? dk : g}" stroke-linecap="round" stroke-linejoin="round">
      <path d="M6,4.5 C18,3 27,12 25.5,24" stroke-width="${o ? 7 : 3.6}"/><path d="M6,4.5 L25.5,24" stroke-width="${o ? 4.6 : 1.4}"/><path d="M4.5,25.5 L22,8" stroke-width="${o ? 6 : 2.6}"/>
      <polygon points="27.5,2.5 25.8,11 19,4.2" fill="${o ? dk : g}" stroke-width="${o ? 3.6 : .4}"/></g>`);
  else body = solid('<rect x="9.8" y="2" width="10.4" height="3.8" rx="1.4"/><path d="M12,6.5 H18 V11 L24.6,20.6 A4.6,4.6 0 0 1 20.8,27.8 H9.2 A4.6,4.6 0 0 1 5.4,20.6 L12,11 Z"/>')
    + `<path d="M9.4,19.5 H20.6" stroke="${dk}" stroke-opacity=".5" stroke-width="1.6" stroke-linecap="round"/><circle cx="13" cy="23.4" r="1.3" fill="${dk}" fill-opacity=".45"/><circle cx="17.4" cy="22.6" r=".9" fill="${dk}" fill-opacity=".45"/>`;
  return `<svg viewBox="0 0 30 30" role="img" aria-label="${REACH_NAMES[kind] || ''} · ${RARITY_NAMES[rarity] || ''}">${defs}${body}</svg>`;
}
// o símbolo de uma carta, para usar em textos e listas
const reachHTML = c => `<span class="rar" title="${REACH_NAMES[reachOf(c)]} · ${RARITY_NAMES[c.rarity]}">${scReachSVG(reachOf(c), c.rarity)}</span>`;
// raridade sem uma carta específica: os três símbolos na cor dela
const rarityTrio = r => `<span class="rar trio" title="${RARITY_NAMES[r]}">${['melee', 'ranged', 'item'].map(k => scReachSVG(k, r)).join('')}</span>`;
// desenho da carta do jogo, com o que não fica no desenho (alcance e raridade)
const cardStudioHTML = c => studioCardHTML(c.studio, { ...(c.studioOv || {}), reach: reachOf(c), rarity: c.rarity });
const TARGET_PATTERNS = { alvo: [1], fileira: [0, 1, 2], coluna: [1, 4], todos: [0, 1, 2, 3, 4, 5] };
function scTargetGridSVG(hits, fillColor = 'currentColor') {
  let cells = '';
  for (let i = 0; i < 6; i++) {
    const x = 3 + (i % 3) * 50, y = 3 + Math.floor(i / 3) * 50, hit = hits.includes(i);
    cells += `<rect x="${x}" y="${y}" width="44" height="44" rx="7" fill="${hit ? fillColor : 'none'}" stroke="currentColor" stroke-width="${hit ? 5 : 6}"/>`;
  }
  return `<svg viewBox="0 0 150 100" width="100%" height="100%">${cells}</svg>`;
}
// recebe texto JÁ escapado (sem < >) e troca os códigos {…} pelos símbolos: área {alvo ruby}, {punho} e nível {ruby}
function scInline(str) {
  const pal = k => (INK_PALETTES[String(k).toLowerCase()] || {}).primary;
  return str
    .replace(new RegExp(`\\{(alvo|fileira|coluna|todos)(?:[\\s_-]+(${INK_RE}))?\\}`, 'gi'), (_, kind, ink) =>
      `<span class="inline-symbol target-grid">${scTargetGridSVG(TARGET_PATTERNS[kind.toLowerCase()], ink ? pal(ink) || 'currentColor' : 'currentColor')}</span>`)
    .replace(new RegExp(`\\{(?:punho|fist)(?:[\\s_-]+(direito|esquerdo|right|left))?\\}`, 'gi'), (_, side) =>
      `<span class="inline-symbol">${scSymbolSVG('fist', '#060608', '#ffffff', side && /^(direito|right)$/i.test(side) ? 'right' : 'left')}</span>`)
    .replace(new RegExp(`\\{(${INK_RE})\\}`, 'gi'), (_, ink) => `<span class="inline-symbol">${scSymbolSVG('gem', pal(ink) || '#060608')}</span>`);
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
  const inks = Array.isArray(card.activeInks) && card.activeInks.length ? card.activeInks : ['amethyst'];
  const p1 = INK_PALETTES[inks[0]] || INK_PALETTES.amethyst;
  let grad = `linear-gradient(135deg, ${p1.primary} 0%, ${p1.secondary} 100%)`, sub = p1.subbar;
  if (inks.length > 1) {
    grad = `linear-gradient(135deg, ${inks.map((k, i) => `${(INK_PALETTES[k] || {}).primary || '#732c7b'} ${i / (inks.length - 1) * 100}%`).join(', ')})`;
    sub = `linear-gradient(90deg, ${inks.map((k, i) => `${(INK_PALETTES[k] || {}).subbar || '#4a2650'} ${i / (inks.length - 1) * 100}%`).join(', ')})`;
  }
  const border = card.borderStyle || 'default', ch = card.char !== false; // personagem: Vida, Ações e punhos
  const foil = card.foil || (BORDER_FOIL.includes(border) ? border : 'none');
  const full = card.layout === 'full' ? `is-full nm-${card.nameStyle || 'outline'} tx-${card.textStyle || 'dark'}` : '';
  const s = v => String(v == null ? '' : v);
  const title = s(card.cardTitle).trim(), subt = card.chkSubtitle && s(card.cardSubtitle).trim();
  const rules = s(card.rulesText).trim(), flavor = card.chkFlavor && s(card.flavorText).trim();
  const acts = ch ? Math.max(0, +card.acts || 0) : 0;
  return `<div class="lorcana-card border-${border} foil-${foil} ${full}"
    style="--ink-primary:${p1.primary};--ink-secondary:${p1.secondary};--ink-subbar:${p1.subbar};--ink-accent:${p1.accent};--ink-gradient:${grad};--ink-subbar-gradient:${sub}">
    <div class="card-outer-frame"></div>
    <div class="ereader-dotcode-bars"><div class="ereader-strip-left"></div><div class="ereader-strip-bottom"></div></div>
    <div class="foil-card-overlay"></div>
    <div class="art-layer">${card.chkArt && card.artSrc ? `<img src="${artURL(card.artSrc)}" alt="" class="art-img" draggable="false" style="transform:translate(calc(-50% + ${+card.artX || 0}px), calc(-50% + ${+card.artY || 0}px)) scale(${(+card.artZoom || 100) / 100})">` : ''}<div class="foil-art-overlay"></div></div>
    ${ch ? `<div class="cost-and-lore-stack">
      <div class="hp-wrapper" title="Pontos de Vida">${scHpSVG(card.hp)}</div>
      ${acts ? `<div class="lore-under-cost" title="Ações">${Array.from({ length: acts }, () => `<div>${scActionPipSVG()}</div>`).join('')}</div>` : ''}
    </div>` : ''}
    <div class="card-lower-section"><div class="middle-assembly">
      <div class="name-bar ${!title && !subt ? 'is-empty-name' : ''}" style="padding-left:16px;padding-right:${ch ? 135 : 16}px">
        ${title ? `<div class="card-title-text">${esc(title)}${border === 'prism' && !title.includes('♢') ? ' ♢' : ''}</div>` : ''}
        ${subt ? `<div class="card-subtitle-text">${esc(subt)}</div>` : ''}
      </div>
      ${s(card.cardClass).trim() ? `<div class="classification-bar"><div class="classification-label">${esc(card.cardClass)}</div></div>` : ''}
      ${ch ? `<div class="stats-container">
        <div class="stat-svg-box dice-box-1" title="✊ Ação">${scFistSVG(inks, card.act, 'left')}</div>
        <div class="stat-svg-box dice-box-2" title="✋ Reação">${scFistSVG(inks, card.react, 'right')}</div>
      </div>` : ''}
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
      <div class="footer-center-rarity">${scReachSVG(card.reach, card.rarity)}</div>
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
