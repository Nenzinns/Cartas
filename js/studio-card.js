/* =========================================================
   CARTA NO LAYOUT DO CARDSTUDIO
   Desenho da carta (layout do CardStudio), usado em todo o jogo e no Editor de Cartas, em JS puro.
   A Vida fica na caixa escura ao lado do nome; a forma do símbolo do rodapé é o alcance.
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
/* raridade: estrela de quatro pontas (curvas) na cor da raridade, com contorno escuro para aparecer em qualquer fundo.
   alcance: hexágonos em pé (1 = corpo a corpo, 2 = meia distância, 3 = distância) */
const RARITY_NAMES = { 1: 'Bronze', 2: 'Prata', 3: 'Ouro', 4: 'Colorido' };
const RARITY_STOPS = { 1: ['#ffd2a6', '#c9783a', '#8a4a1c'], 2: ['#ffffff', '#cfd8e3', '#8794a6'], 3: ['#fff6b0', '#f7b51c', '#b87408'],
  4: ['#ff5e7e', '#facc15', '#4ade80', '#38bdf8', '#c084fc'] };
const REACH_NAMES = { melee: 'Corpo a corpo', mid: 'Meia distância', ranged: 'Distância', item: 'Item' };
const REACH_HEX = { melee: 1, mid: 2, ranged: 3 };
const reachOf = c => (c.kind === 'criatura' ? (REACH_HEX[c.range] ? c.range : 'ranged') : 'item');
const STAR_PATH = 'M15,2 C16.2,10.5 19.5,13.8 28,15 C19.5,16.2 16.2,19.5 15,28 C13.8,19.5 10.5,16.2 2,15 C10.5,13.8 13.8,10.5 15,2 Z';
function scRaritySVG(rarity) {
  const id = sid('rr'), st = RARITY_STOPS[rarity] || RARITY_STOPS[1];
  return `<svg viewBox="0 0 30 30" role="img" aria-label="${RARITY_NAMES[rarity] || ''}"><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="3" y1="3" x2="27" y2="27">${st.map((c, i) => `<stop offset="${Math.round(i / (st.length - 1) * 100)}%" stop-color="${c}"/>`).join('')}</linearGradient></defs>`
    + `<path d="${STAR_PATH}" fill="#0b0d14" stroke="#0b0d14" stroke-width="3.4" stroke-linejoin="round"/><path d="${STAR_PATH}" fill="url(#${id})"/></svg>`;
}
// nome antigo: o símbolo do rodapé agora é só a raridade (o alcance foi para os hexágonos)
const scReachSVG = (kind, rarity) => scRaritySVG(rarity);
// hexágono em pé (ponta para cima) de raio r com centro em (cx, cy)
const hexPts = (cx, cy, r) => [0, 1, 2, 3, 4, 5].map(i => { const t = Math.PI / 180 * (-90 + 60 * i); return `${(cx + r * Math.cos(t)).toFixed(2)},${(cy + r * Math.sin(t)).toFixed(2)}`; }).join(' ');
// alcance fora da carta (listas, combate): hexágonos encaixados subindo em diagonal
function scRangeSVG(kind, color = '#f5ecd8') {
  const n = REACH_HEX[kind] || 0, r = 6, dx = r * Math.sqrt(3) / 2, dy = r * 1.5;
  if (!n) return '';
  const W = 2 * dx + (n - 1) * dx + 2, H = 2 * r + (n - 1) * dy + 2;
  const hx = [...Array(n)].map((_, i) => `<polygon points="${hexPts(W - 1 - dx - i * dx, H - 1 - r - i * dy, r)}" fill="${color}" stroke="#0b0d14" stroke-width="1.3" stroke-linejoin="round"/>`).join('');
  return `<svg class="rng" viewBox="0 0 ${W.toFixed(1)} ${H.toFixed(1)}" role="img" aria-label="${REACH_NAMES[kind]}">${hx}</svg>`;
}
/* alcance na carta: hexágonos em pé sobre a diagonal que separa o nome da Vida, na cor clara da tinta.
   A inclinação da diagonal muda com a altura da faixa do nome; o ângulo sai do tamanho da caixa (atan2 em CSS) */
function scHpHexHTML(kind) {
  const n = REACH_HEX[kind] || 0;
  if (!n) return '';
  return `<div class="hp-hex" title="${REACH_NAMES[kind]}"><div class="hx-line">${[...Array(n)].map((_, i) => `<svg class="hx" style="--i:${i}" viewBox="0 0 22 24"><polygon points="${hexPts(11, 12, 10.4)}"/></svg>`).join('')}</div></div>`;
}
// o símbolo de uma carta, para usar em textos e listas: alcance (hexágonos) e raridade (estrela)
const reachHTML = c => `<span class="rar" title="${c.kind === 'criatura' ? REACH_NAMES[reachOf(c)] + ' · ' : ''}${RARITY_NAMES[c.rarity]}">${scRangeSVG(reachOf(c))}${scRaritySVG(c.rarity)}</span>`;
// raridade sem uma carta específica
const rarityTrio = r => `<span class="rar trio" title="${RARITY_NAMES[r]}">${scRaritySVG(r)}</span>`;
// desenho da carta do jogo, com o que não fica no desenho (alcance e raridade)
const cardStudioHTML = c => studioCardHTML(c.studio, { ...(c.studioOv || {}), reach: reachOf(c), rarity: c.rarity });
/* ícone de alvos: círculo na cor do grau com pontos pretos que mostram a área
   alvo único = ponto no centro · linha de frente = 3 na horizontal · fila = 3 na vertical · todos = 4 pontos
   sem área = círculo vazio na cor do grau · passiva = círculo vazio cinza */
const TARGET_DOTS = { alvo: ['c'], fileira: ['l', 'c', 'r'], coluna: ['t', 'c', 'b'], todos: ['t', 'l', 'r', 'b'], nada: [] };
const TARGET_NAMES = { alvo: 'Alvo único', fileira: 'Linha de frente', coluna: 'Fila', todos: 'Todos', nada: 'Sem área', passiva: 'Passiva' };
const DOT_AT = { c: [15, 15], t: [15, 7], b: [15, 23], l: [7, 15], r: [23, 15] };
function scTargetSVG(kind, color) {
  const dots = (TARGET_DOTS[kind] || []).map(k => `<circle cx="${DOT_AT[k][0]}" cy="${DOT_AT[k][1]}" r="3" fill="#0b0d14"/>`).join('');
  return `<svg viewBox="0 0 30 30" width="100%" height="100%"><circle cx="15" cy="15" r="13" fill="${color}" stroke="#f5ecd8" stroke-width="1.6"/>${dots}</svg>`;
}
const targetIcon = (kind, color) => `<span class="inline-symbol target-icon" title="${TARGET_NAMES[kind] || ''}">${scTargetSVG(kind, color)}</span>`;
// recebe texto JÁ escapado (sem < >) e troca os códigos {…} pelos símbolos: área {alvo ruby}, passiva {passiva} e nível {ruby}
function scInline(str) {
  const pal = k => (INK_PALETTES[String(k).toLowerCase()] || {}).primary;
  return str
    .replace(new RegExp(`\\{(alvo|fileira|coluna|todos)(?:[\\s_-]+(${INK_RE}))?\\}`, 'gi'), (_, kind, ink) =>
      targetIcon(kind.toLowerCase(), (ink && pal(ink)) || pal('emerald')))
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
      <div class="name-bar ${!title && !subt ? 'is-empty-name' : ''}" style="padding-left:16px;padding-right:${ch ? 104 : 16}px">
        ${title ? `<div class="card-title-text">${esc(title)}${border === 'prism' && !title.includes('♢') ? ' ♢' : ''}</div>` : ''}
        ${subt ? `<div class="card-subtitle-text">${esc(subt)}</div>` : ''}
        ${ch ? `<div class="hp-box" title="Pontos de Vida"><span>${esc(String(card.hp ?? '').trim() || '0')}</span></div>` : ''}
        ${ch ? scHpHexHTML(card.reach) : ''}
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
