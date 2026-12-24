/* =========================================================
   CARTA NO LAYOUT DO CARDSTUDIO
   Desenho da carta (layout do CardStudio), usado em todo o jogo e no Editor de Cartas, em JS puro.
   A Vida fica na figurinha de hexágono no canto de cima; o nome sai da faixa do título para a arte (ver studioCardHTML).
   A estrela do rodapé é a raridade. O alcance é de cada habilidade (forma do ícone).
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
const cardStudioHTML = c => studioCardHTML(c.studio, { ...(c.studioOv || {}), rarity: c.rarity, ...(c.kind === 'criatura' ? { star: starOf(c), mov: movOf(c) } : {}) });
/* SÍMBOLOS DA HABILIDADE (21/12/2026). Cada um diz uma coisa só, sempre na mesma ordem: dano, distância, área.
   custo: bolinha na faixa do nome, a cor é o grau (a recarga) · distância: o número de casas e a seta que cai no traço (corpo a corpo
   não leva símbolo) · área: linha de frente = bolinha com uma ponta de cada lado · perfuração = bolinha, bolinha, ponta da seta ·
   todos = o centro com setas e pontos em volta (alvo único não leva símbolo) */
const TARGET_NAMES = { alvo: 'Alvo único', fileira: 'Linha de frente', coluna: 'Perfuração', todos: 'Todos' };
const RANGE_TITLE = { 1: 'Corpo a corpo', 2: 'Distância: até 2 casas', 3: 'Distância: até 3 casas' };
const SC_AREA = {
  alvo: [44, '<circle cx="22" cy="50" r="18"/>'],
  fileira: [120, '<circle cx="60" cy="50" r="17"/><path d="M0 50L32 22V78ZM120 50L88 22V78Z"/>'],
  coluna: [134, '<circle cx="17" cy="50" r="17"/><circle cx="62" cy="50" r="17"/><path d="M90 16L134 50L90 84Z"/>'],
  todos: [100, '<circle cx="50" cy="50" r="13"/>' + [0, 90, 180, 270].map(a => `<path transform="rotate(${a} 50 50)" d="M50 -4L70 22H30Z"/>`).join('')
    + [45, 135, 225, 315].map(a => `<circle transform="rotate(${a} 50 50)" cx="50" cy="2" r="10"/>`).join('')],
};
const scSym = (w, x) => `<svg class="sy-ic" viewBox="0 0 ${w} 100" style="aspect-ratio:${w}/100" aria-hidden="true">${x}</svg>`;
const scAreaHTML = kind => `<span class="sy" role="img" title="${TARGET_NAMES[kind]}" aria-label="${TARGET_NAMES[kind]}">${scSym(...SC_AREA[kind])}</span>`;
const scDistHTML = n => `<span class="sy sy-dist" role="img" title="${RANGE_TITLE[n]}" aria-label="${RANGE_TITLE[n]}"><b>${n}</b>`
  + scSym(78, '<path d="M1 30C8 -4 46 -4 52 44" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round"/><path d="M70 38L55 78L29 44Z"/><rect x="14" y="88" width="62" height="12"/>') + '</span>';
// distância e área de uma habilidade; o que é o comum (corpo a corpo, alvo único) não aparece
const scReach = (kind, n) => (n > 1 ? scDistHTML(n) : '') + (kind !== 'alvo' && SC_AREA[kind] ? scAreaHTML(kind) : '');
const COST_TURNS = { emerald: 'Usa todo turno', amber: 'Volta em 2 turnos', ruby: 'Volta em 3 turnos' };
const scCost = ink => { const k = String(ink || 'emerald').toLowerCase(), t = COST_TURNS[k] || '';
  return `<span class="inline-symbol cost" role="img" title="${t}" aria-label="${t}"><svg viewBox="0 0 30 30"><circle cx="15" cy="15" r="13" fill="${(INK_PALETTES[k] || INK_PALETTES.emerald).primary}" stroke="#f5ecd8" stroke-width="2.6"/></svg></span>`; };
// códigos {…} soltos no texto: habilidade {alvo ruby 2} (área, grau e alcance de 1 a 3) e grau {ruby}
const SC_CODE = `\\{(alvo|fileira|coluna|todos)(?:[\\s_-]+(${INK_RE}))?(?:[\\s_-]+([123]))?\\}`;
const scInline = str => str
  .replace(new RegExp(SC_CODE, 'gi'), (_, kind, ink, n) => scCost(ink) + scReach(kind.toLowerCase(), +n || 0))
  .replace(/\{passiva\}/gi, '')
  .replace(new RegExp(`\\{(${INK_RE})\\}`, 'gi'), (_, ink) => scCost(ink));
/* ÍCONES: no desenho da carta, o dano e a Vida viram o número com o ícone ("18 de dano" -> 18 ✹) e os estados ficam por extenso, em
   negrito (scText). O texto guardado e o do Editor continuam por extenso. Os desenhos ficam em FX_ICON (100 × 100):
   o d de um path, ou o SVG de dentro quando começa com < */
const FX_ICON = {
  cartas: '<rect x="30" y="8" width="40" height="84" rx="6"/><path d="M4 29L23 22V83ZM96 29L77 22V83Z" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>',   // três cartas em leque
  // só das Runas: Vida máxima, dano em quem atacou e estado em si, no outro e nos seus
  vidaMax: 'M50,92C20,70 4,52 4,31C4,15 16,5 30,5C40,5 46,11 50,19C54,11 60,5 70,5C84,5 96,15 96,31C96,52 80,70 50,92ZM50,24L73,48H58V68H42V48H27Z',
  revide: '<path transform="translate(42 42) scale(.58)" d="M50,0 63.1,17.9 85.2,14.8 81.9,36.7 99.8,50 81.9,63.1 85.2,85.2 63.1,81.9 50,100 36.7,81.9 14.8,85.2 18.1,63.1 0,50 18.1,36.7 14.8,14.8 36.7,17.9Z"/><path d="M82,32C74,2 34,0 22,40" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round"/><path d="M2,34L44,42L16,72Z"/>',
  emSi: '<circle cx="36" cy="30" r="18"/><path d="M4,98V82Q4,54 36,54Q68,54 68,82V98Z"/><path d="M76,6H88V18H100V30H88V42H76V30H64V18H76Z"/>',
  noOutro: '<circle cx="36" cy="30" r="18"/><path d="M4,98V82Q4,54 36,54Q68,54 68,82V98Z"/><path d="M64,18H100V30H64Z"/>',
  nosSeus: '<circle cx="50" cy="30" r="15"/><path d="M26,96V78Q26,52 50,52Q74,52 74,78V96Z"/><circle cx="17" cy="38" r="11"/><path d="M0,90V76Q0,56 17,55Q22,55 26,58Q19,66 19,80V90Z"/><g transform="translate(100 0) scale(-1 1)"><circle cx="17" cy="38" r="11"/><path d="M0,90V76Q0,56 17,55Q22,55 26,58Q19,66 19,80V90Z"/></g>',
  dano: 'M50,0 63.1,17.9 85.2,14.8 81.9,36.7 99.8,50 81.9,63.1 85.2,85.2 63.1,81.9 50,100 36.7,81.9 14.8,85.2 18.1,63.1 0,50 18.1,36.7 14.8,14.8 36.7,17.9Z',
  vida: 'M40,8H60Q66,8 66,14V34H86Q92,34 92,40V60Q92,66 86,66H66V86Q66,92 60,92H40Q34,92 34,86V66H14Q8,66 8,60V40Q8,34 14,34H34V14Q34,8 40,8Z',   // cruz de medicina
  fogo: 'M48.5,0.1 51,0 53.5,0.9 59.7,4.1 65.7,7.9 71.7,12.6 79.9,21.3 85.3,29.2 89.1,37.5 91.9,47.5 92.9,57.8 92.5,65.7 90.8,72.3 87.4,79.4 83.1,85.1 77.5,90.6 70.8,95.1 63.8,98.3 57.2,100 62.3,96.6 67.1,91.1 69.2,87.3 70.5,83.7 70.9,81.5 70.9,77 69.7,72.3 67.9,68.7 62.2,60.6 52.7,51.3 50.7,50.4 48.8,50.6 46.3,52.1 39.5,58.9 35,64.4 31,71.3 29.1,77.5 29.1,81.5 29.5,83.7 30.8,87.3 32.9,91.1 37.7,96.6 42.8,100 35.1,97.9 28.1,94.4 22.5,90.6 16.9,85.1 12.6,79.4 9.8,74 7.7,67.2 7.1,62.1 7.7,53.3 9.6,44.8 12.4,37.5 17.3,29.2 19.6,27.1 22.5,26.9 24.3,27.8 26.4,29.9 28.4,21.5 30.1,17.6 32.5,13.8 36.5,8.9 39.6,6 45.8,1.5ZM50,61.4 54.7,66.1 58.3,70.8 60.9,75.5 61.8,78.3 61.8,80.4 60.9,83.2 57.9,87.9 54,91.2 52,92.1 50.1,92.3 46.9,91.7 43.9,89.7 40.2,85.4 38.2,80.7 38.5,77.5 40.8,72.3 44.9,66.8Z',
  cego: 'M93,4.4 94.4,4.3 95.5,5.2 95.5,7.3 80.3,22.6 87,28.3 93.8,35.8 97.7,41.3 99,44.2 99.8,47.2 100,51.5 98.6,56.7 97.7,58.7 93.8,64.2 88.5,70.2 81.3,76.6 73.1,81.8 67.5,84.4 62.6,85.9 57.9,86.9 52.2,87.5 47.8,87.5 39.9,86.5 31.5,84 23.1,79.7 7,95.6 5.6,95.7 4.5,94.8 4.5,92.7 19.7,77.4 12.6,71.3 6.2,64.2 2.3,58.7 1.2,56.3 0.2,52.8 0,48.5 1.2,43.7 4.5,38.2 11.3,30 18.7,23.4 26.9,18.2 36,14.5 43.3,12.9 52.4,12.5 61,13.7 69.4,16.4 76.9,20.3ZM47.9,16.6 41.3,17.4 34.9,19.1 29.4,21.5 22.4,25.8 16.7,30.5 11.7,35.6 7.4,41.1 4.9,45.4 4.1,48.7 4.1,51.3 4.7,54 5.9,56.5 9.2,61.2 13.7,66.5 20.6,72.9 22.8,74.4 31,66.2 34,63.2 32,60.4 30.1,56.2 29.3,52.6 29.3,47.4 30.9,41.7 34.2,36.4 36.4,34.2 39.7,31.8 42.7,30.5 47.4,29.3 52.6,29.3 56.2,30.1 60.4,32 63.2,34 73.6,23.5 72.4,22.5 68.1,20.3 62,18.2 54.8,16.8ZM77.2,25.8 66,36.8 68,39.6 69.7,43.3 70.5,46.2 70.9,49.9 70.1,55.6 69.1,58.3 67.2,61.8 63.6,65.8 61.2,67.6 57.3,69.5 52.6,70.7 47.4,70.7 44.6,70.1 39.6,68 36.8,66 26.4,76.7 31.5,79.5 37.3,81.5 45.2,83.2 52.2,83.4 59.7,82.4 66.7,80.3 73.1,77.1 80.2,72.3 86.5,66.3 92.6,58.9 94.1,56.5 95.7,52.6 95.9,48.7 95.1,45.4 92.6,41.1 86.3,33.5 81.5,28.9ZM50.1,33.2 45,34 41.5,35.5 36.9,39.6 34.6,43.5 33.4,47.6 33.4,52.4 34.4,56 36.8,60.2 40.2,56.9 60.2,37 58.7,35.7 56,34.4 53.4,33.6ZM63.2,39.8 39.8,63 41.3,64.3 44.5,65.7 46.6,66.4 49.9,66.8 55,66 59.7,63.7 63.7,59.7 66.2,54.4 66.8,49.7 65.6,44Z',
  escudo: 'M49.6,0.1 51.3,0.2 90.1,11.9 91.6,13 92.2,14.6 92.2,58.3 91.4,63.6 89.6,68.3 86.3,73.7 82.6,78.2 75.3,85 64.2,92.8 58.1,96.3 50.5,100 48.9,99.8 46,98.4 34.3,91.8 24.7,85 18.8,79.7 14.3,74.5 10.7,69 8.6,63.6 7.8,58.3 7.8,14.6 8.4,13 9.1,12.3 11.6,11.3ZM49.7,6.1 13.7,16.9 13.7,59.5 14.6,63.6 16.4,67.3 18.6,70.6 23.3,76 28.6,80.7 37.4,86.9 45.8,91.8 50.3,93.8 62.6,86.9 72.6,79.7 76.7,76 80.7,71.6 83,68.3 85,64.6 86.3,59.5 86.3,16.9 51.3,6.2Z',
  exposto: 'M49.6,0.1 50,0.1 36.4,27.1 36.2,29.5 37.8,32.5 54.6,48.3 36,67.1 34.8,69.1 34.8,72.7 44.2,99.5 44.1,99.8 38.4,96.7 28.3,90.2 22.9,86 18.1,81.6 12.8,75.5 8.6,68.1 7.2,63.5 6.8,59.7 6.8,14.9 7.4,13.3 8.9,12.2ZM60,3.1 61.3,3.2 89.3,11.6 91.9,12.6 92.6,13.3 93.2,14.9 93.2,59.7 92.4,65.1 90.6,69.9 87.2,75.5 83.4,80.1 77.1,86 71.7,90.2 58.3,98.6 55.4,99.9 45.8,71.9 65.8,51.7 67.2,48.9 67,46.5 65.8,44.5 47.8,27.7Z',
  furia: '<path d="M30,2 Q34,50 8,98 Q16,46 30,2Z M60,2 Q66,52 36,98 Q46,46 60,2Z M90,2 Q98,52 66,98 Q76,46 90,2Z" stroke="currentColor" stroke-width="8" stroke-linejoin="round"/>',
  travado: '<g transform="rotate(-45 50 50)" fill="none" stroke="currentColor" stroke-width="13"><rect x="-8" y="33" width="56" height="34" rx="17"/><rect x="52" y="33" width="56" height="34" rx="17"/><path d="M30,50H70"/></g>',
  oculto: 'M12,96V44A38,40 0 0 1 88,44V96L75,84 62,96 50,84 38,96 25,84ZM28,44a8,11 0 1 0 16,0a8,11 0 1 0 -16,0ZM56,44a8,11 0 1 0 16,0a8,11 0 1 0 -16,0Z',
  muro: 'M2,12H60V36H2ZM67,12H98V36H67ZM2,43H30V67H2ZM37,43H98V67H37ZM2,74H60V98H2ZM67,74H98V98H67Z',
  silenciado: '<g fill="none" stroke="currentColor" stroke-width="15"><circle cx="50" cy="50" r="41"/><path d="M22,22L78,78"/></g>',
  isolado: 'M32,22a18,18 0 1 0 36,0a18,18 0 1 0 -36,0ZM14,98V80Q14,46 50,46Q86,46 86,80V98Z',
  chifre: 'M2,34Q0,24 10,22L22,22Q30,58 58,62Q72,64 84,30L100,40Q94,98 52,92Q8,86 2,34ZM38,58L44,58L38,86L32,86ZM64,64L70,64L74,87L68,87Z',
  sangue: 'M50,4C50,4 16,46 16,66A34,32 0 0 0 84,66C84,46 50,4 50,4Z',
  ampulheta: 'M16,2H84V13H77Q77,40 57,50Q77,60 77,87H84V98H16V87H23Q23,60 43,50Q23,40 23,13H16ZM35,82H65Q65,68 50,62Q35,68 35,82Z',
  caveira: 'M50,4C24,4 8,22 8,44C8,58 16,68 24,72V92H76V72C84,68 92,58 92,44C92,22 76,4 50,4ZM21,46a11,11 0 1 0 22,0a11,11 0 1 0 -22,0ZM57,46a11,11 0 1 0 22,0a11,11 0 1 0 -22,0ZM45,66L50,56L55,66ZM39,78H45V92H39ZM55,78H61V92H55Z',
  mira: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="10"><path d="M16,50a34,34 0 1 0 68,0a34,34 0 1 0 -68,0Z"/><path d="M50,2V26M50,74V98M2,50H26M74,50H98"/></g><path d="M41,50a9,9 0 1 0 18,0a9,9 0 1 0 -18,0Z"/>',
  presas: 'M6,16Q50,32 94,16V36Q50,50 6,36ZM20,40L30,86L40,44ZM60,44L70,86L80,40Z',
  chuva: '<path d="M2,52A48,46 0 0 1 98,52Q86,44 74,52Q62,44 50,52Q38,44 26,52Q14,44 2,52Z"/><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="9" d="M50,50V84Q50,94 40,94Q32,94 32,86"/>',
  infinito: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="12" d="M50,50C38,28 8,28 8,50C8,72 38,72 50,50C62,28 92,28 92,50C92,72 62,72 50,50Z"/>',
  montanha: 'M2,94L36,26L50,50L64,18L98,94Z',
  galho: '<path d="M6,94Q50,60 94,6" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round"/><path d="M24,78L12,60L34,70ZM46,60L40,40L56,54ZM66,42L64,22L78,36ZM38,76L52,88L30,84ZM58,58L74,66L52,68ZM78,38L92,46L72,48Z"/>',
  brilho: 'M50,2Q56,44 98,50Q56,56 50,98Q44,56 2,50Q44,44 50,2Z',
  broca: 'M30,2H70V18H30ZM28,22H72L50,98ZM36,34L64,28L62,37L38,43ZM42,54L58,50L57,57L44,61Z',
  leque: 'M50,96L2,34A66,66 0 0 1 98,34ZM44,86a6,6 0 1 0 12,0a6,6 0 1 0 -12,0Z',
  esponja: 'M10,22Q10,12 20,12H80Q90,12 90,22V80Q90,90 80,90H20Q10,90 10,80ZM23,34a7,7 0 1 0 14,0a7,7 0 1 0 -14,0ZM57,30a5,5 0 1 0 10,0a5,5 0 1 0 -10,0ZM39,56a9,9 0 1 0 18,0a9,9 0 1 0 -18,0ZM68,62a6,6 0 1 0 12,0a6,6 0 1 0 -12,0ZM21,70a5,5 0 1 0 10,0a5,5 0 1 0 -10,0Z',
  copias: '<g transform="translate(24 52) scale(1.05)" opacity=".4"><circle cx="0" cy="-30" r="11"/><path d="M-14,-14H14L18,22H8L4,50H-6L-8,22H-18Z"/></g><g transform="translate(48 52) scale(1.05)" opacity=".7"><circle cx="0" cy="-30" r="11"/><path d="M-14,-14H14L18,22H8L4,50H-6L-8,22H-18Z"/></g><g transform="translate(74 52) scale(1.05)" opacity="1"><circle cx="0" cy="-30" r="11"/><path d="M-14,-14H14L18,22H8L4,50H-6L-8,22H-18Z"/></g>',
  terrenos: '<g transform="translate(0 4) scale(.46)"><path d="M94,4Q100,78 48,84Q34,86 24,78L12,98L2,92L16,68Q4,18 94,4Z"/></g><path transform="translate(50 0) scale(.46)" d="M50,4C50,4 16,46 16,66A34,32 0 0 0 84,66C84,46 50,4 50,4Z"/><g transform="translate(26 50) scale(.48)"><path fill-rule="evenodd" d="M48.5,0.1 51,0 53.5,0.9 59.7,4.1 65.7,7.9 71.7,12.6 79.9,21.3 85.3,29.2 89.1,37.5 91.9,47.5 92.9,57.8 92.5,65.7 90.8,72.3 87.4,79.4 83.1,85.1 77.5,90.6 70.8,95.1 63.8,98.3 57.2,100 62.3,96.6 67.1,91.1 69.2,87.3 70.5,83.7 70.9,81.5 70.9,77 69.7,72.3 67.9,68.7 62.2,60.6 52.7,51.3 50.7,50.4 48.8,50.6 46.3,52.1 39.5,58.9 35,64.4 31,71.3 29.1,77.5 29.1,81.5 29.5,83.7 30.8,87.3 32.9,91.1 37.7,96.6 42.8,100 35.1,97.9 28.1,94.4 22.5,90.6 16.9,85.1 12.6,79.4 9.8,74 7.7,67.2 7.1,62.1 7.7,53.3 9.6,44.8 12.4,37.5 17.3,29.2 19.6,27.1 22.5,26.9 24.3,27.8 26.4,29.9 28.4,21.5 30.1,17.6 32.5,13.8 36.5,8.9 39.6,6 45.8,1.5ZM50,61.4 54.7,66.1 58.3,70.8 60.9,75.5 61.8,78.3 61.8,80.4 60.9,83.2 57.9,87.9 54,91.2 52,92.1 50.1,92.3 46.9,91.7 43.9,89.7 40.2,85.4 38.2,80.7 38.5,77.5 40.8,72.3 44.9,66.8Z"/></g>',
  ar: '<path fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" d="M50,50C50,44 58,44 58,50C58,58 44,60 42,50C40,38 58,32 66,44C74,58 62,74 46,74C26,74 18,54 26,38C34,22 54,16 70,22C80,26 88,34 92,44"/>',   // espiral com cauda
  eletricidade: 'M62,0L16,56H44L34,100L84,40H54Z',
  planta: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="9" d="M50,96V46"/><path d="M50,52Q46,18 8,14Q8,50 50,52ZM52,40Q56,10 92,6Q92,40 52,40Z"/>',
  vazio: 'M60,4A46,46 0 1 0 96,64A38,38 0 1 1 60,4Z',
  agua: '<path fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" d="M8,30C22,16 36,16 50,30S78,44 92,30M8,54C22,40 36,40 50,54S78,68 92,54M8,78C22,64 36,64 50,78S78,92 92,78"/>',   // ondas
  terra: '<path fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" d="M4,90H96M8,90L42,14L76,90M60,54L72,38L96,90M30,40L36,46L42,40L48,46L54,40"/>',   // duas montanhas com neve (modelo da autora)
  regen: 'M50,92C20,70 4,52 4,31C4,15 16,5 30,5C40,5 46,11 50,19C54,11 60,5 70,5C84,5 96,15 96,31C96,52 80,70 50,92ZM44,25H56V37H68V49H56V61H44V49H32V37H44Z',   // coração com cruz (a cruz sozinha é a cura)
  perda: 'M50,92C20,70 4,52 4,31C4,15 16,5 30,5C40,5 46,11 50,19C54,11 60,5 70,5C84,5 96,15 96,31C96,52 80,70 50,92ZM32,37H68V49H32Z',   // o mesmo coração, com menos: Perda de Vida
  turno: 'M82.8,1.5 84.7,1.6 86.2,2.5 99.2,16.3 100,18.3 99.8,20 99.2,21.2 85.4,35.5 83.7,36.1 82.1,35.9 81,35.4 79.5,33.7 79.2,25 33.1,25 27.8,26.2 24.7,27.5 21.4,29.7 16.6,34.7 15,37.2 14.1,39.7 12.9,43.1 12.1,50.1 10.3,52.7 7.3,54.1 3.8,53.7 2.2,52.7 1,51.3 0,48.7 0.4,42.3 2.5,34.7 4.3,31 6.6,27.2 11.8,21.5 18.5,16.8 24.9,14.1 29.8,12.9 33.5,12.5 79.2,12.5 79.3,4.4 81,2.1ZM92.6,46 94.8,45.9 97,46.7 98.6,48.1 99.8,50.5 99.8,56.2 97.9,64.4 94.9,70.4 91,75.7 85.3,80.9 78.8,84.6 72.2,86.7 66.5,87.5 20.8,87.5 20.7,95.6 19,97.9 17.1,98.6 15.3,98.4 13.8,97.5 6,89.1 0.4,83.1 0,81.9 0.4,79.4 13.5,65.3 15.3,64.1 17.1,63.9 18.5,64.3 20.5,66.3 20.8,75 66.9,75 69.4,74.6 74.1,73 76.7,71.7 79.8,69.3 82.8,66.1 85,62.8 86.5,59.1 87.3,55.8 87.9,49.9 89.7,47.3Z',
};
const FX_FOR = '(?:\\s+por\\s+(?<t>\\d+)\\s+turnos?(?!\\p{L}))?';   // " por 2 turnos"
const FX_ALL = STATUS_KEYS.filter(k => !STATUS[k].q).map(k => STATUS[k].n).join('|');   // os simples (dano, Vida e escudo) são só o número com o ícone
// um estado, a força e os turnos. (on) = a marca de FX_ON: a habilidade aplica esse estado (não só o cita, como em "ignora Provocação")
const FX_NAME = new RegExp(`(?<on>\\u0003)?(?<!\\p{L})(?<nm>${FX_ALL})(?!\\p{L})(?:\\s*(?<n>(?:[+−–-]|1/)\\d+|\\d+%))?${FX_FOR}(?<ate>\\s+até(?!\\p{L}))?`, 'gu');
const FX_ONE = `(?:${FX_ALL}|(?:\\p{L}+ )?[+−]\\d+ de (?:dano|Vida|escudo))(?!\\p{L})(?:\\s*(?:(?:[+−–-]|1/)\\d+|\\d+%))?(?:\\s+por\\s+\\d+\\s+turnos?)?(?:\\s*\\([^)]*\\))?`;
const FX_ON = new RegExp(`(?<!\\p{L})(?:[Aa]plica|[Cc]oncede|[Gg]anham?)\\s+${FX_ONE}(?:(?:, e |, | e )${FX_ONE})*`, 'gu');
// ícone de cada estado, na legenda da carta e na mesa da batalha
const FX_ST = { veneno: 'perda', fraco: 'dano', desorientado: 'cego', escudo: 'escudo', exposto: 'exposto', furia: 'furia', enlameado: 'travado', oculto: 'oculto', protegido: 'muro', regen: 'regen', atordoado: 'silenciado', isolado: 'isolado', provocando: 'chifre',
  sangrando: 'sangue', congelado: 'ampulheta', amaldicoado: 'caveira', rastreado: 'mira', vampirismo: 'presas', abrigado: 'chuva', inabalavel: 'infinito', firme: 'montanha',
  espinhos: 'galho', abencoado: 'brilho', afiado: 'broca', ampliado: 'leque',
  absorcao: 'esponja', esquivo: 'copias', adaptado: 'terrenos' };
const FX_EL = ['fogo', 'ar', 'eletricidade', 'agua', 'planta', 'terra', 'vazio'].filter(k => TYPES[k]);   // elementos que têm desenho em FX_ICON
const fxIcon = k => `<svg class="fx-ic ic-${k}" viewBox="0 0 100 100" aria-hidden="true">${FX_ICON[k][0] === '<' ? FX_ICON[k] : `<path fill-rule="evenodd" d="${FX_ICON[k]}"/>`}</svg>`;
// o ícone de um estado (os nomes antigos usam o do estado que ficou, ver STATUS_OLD)
const stIcon = k => { const q = (STATUS_OLD[k] || [k])[0]; return FX_ST[q] ? fxIcon(FX_ST[q]) : STATUS[k].ic; };
// texto que sobe da carta na batalha ("💔 -4"): o motor manda o emoji do estado e aqui ele vira o ícone
const ST_BY_IC = Object.fromEntries(STATUS_KEYS.map(k => [STATUS[k].ic, k]));
const ST_IC_RE = new RegExp(Object.keys(ST_BY_IC).sort((a, b) => b.length - a.length).join('|'), 'gu');
const popIcons = t => String(t).replace(ST_IC_RE, m => stIcon(ST_BY_IC[m]));
// um número com o ícone (dano ou Vida). A pontuação vai junto, para não ficar sozinha na outra linha
const scNum = (n, k, end = '', max = '') => { const say = `${n} de ${k === 'vida' ? 'Vida' : k}${max && ' máxima'}`;
  return `<span class="sy-w"><span class="sy" role="img" title="${say}" aria-label="${say}"><b>${n.replace(/[–-]/, '−')}</b>${fxIcon(k)}</span>${max && ' Máxima'}${end}</span>`; };
const FX_NUM = [['dano', /(?<n>[+−–-]?\d+)(?:\s+pontos)?\s+de\s+dano(?!\p{L})(?<end>[.,;:)]*)/giu],
  ['vida', /(?<n>[+−]\d+)\s+de\s+vida(?!\p{L})(?<max>\s+máxima(?!\p{L}))?(?<end>[.,;:)]*)/giu], ['escudo', /(?<n>[+−]\d+)\s+de\s+escudo(?!\p{L})(?<end>[.,;:)]*)/giu],
  ['vida', /(?<pre>(?<!\p{L})(?:cura|recuperam?|restaura|perde)\s+)(?<n>\d+)(?!\d|\s*%)(?:\s+de\s+vida(?!\p{L}))?(?<end>[.,;:)]*)/giu]];
/* texto de regras: dano e Vida com o ícone; os estados em negrito, com a força e os turnos sempre escritos quando a habilidade
   os aplica (a carta que não diz usa a força e a duração padrão) */
/* condicionais: "menos de 10 de Vida", "mais dano que", "a 3 casas" e "o efeito −Vida" usam o ícone; quem e as cartas ficam por extenso.
   As marcas (\u0004ícone|número\u0005) só viram desenho no fim, para as outras trocas não mexerem nelas. */
const CQ_IC = { vida: 'vida', dano: 'dano', escudo: 'escudo', movimento: 'pe' };
const scCond = t => t.replace(/\b(Se (?:o|a) (?:Alvo|Carta|Jogador|Adversário) )([^,.]*)/giu, (_, s, q) => s + q
  .replace(/(\d+%?) d[ea] (Vida|dano|escudo|movimento)/iu, (m, n, k) => `\u0004${CQ_IC[k.toLowerCase()]}|${n}\u0005`)
  .replace(/(mais|menos|mesma|mesmo) (Vida|dano|escudo|movimento) que/iu, (m, x, k) => `${x} \u0004${CQ_IC[k.toLowerCase()]}|\u0005 que`)
  .replace(/(\d+) casas?/iu, (m, n) => `\u0004dist|${n}\u0005`)
  .replace(/efeito ([+−])(Vida|Dano|Escudo)/iu, (m, x, k) => `efeito \u0004${k.toLowerCase()}|${x}\u0005`));
const CQ_SAY = { vida: 'Vida', dano: 'dano', escudo: 'escudo', pe: 'movimento', dist: 'casas' };
const scCondDraw = t => t.replace(/\u0004(\w+)\|([^\u0005]*)\u0005/g, (_, k, n) => `<span class="sy" role="img" title="${n} ${CQ_SAY[k]}" aria-label="${n} ${CQ_SAY[k]}">${n ? `<b>${n}</b>` : ''}${fxIcon(k)}</span>`);
function scText(t) {
  t = scCond(t);
  t = t.replace(FX_ON, l => l.replace(new RegExp(`(?<!\\p{L})(?:${FX_ALL})(?!\\p{L})`, 'gu'), '\u0003$&'));
  t = t.replace(FX_NAME, (...m) => { const g = m[m.length - 1], s = STATUS[STATUS_KEYS.find(k => STATUS[k].n === g.nm)];
    const n = g.n ? (s.pct ? pct(parseInt(g.n.replace('1/', ''), 10)) + '%' : g.n.replace(/[–-]/, '−')) : g.on && s.pow ? s.sg + s.pow + (s.pct ? '%' : '') : '', d = +g.t || (g.on && !g.ate ? STD_T : 0);
    return `<b>${g.nm}${n ? ' ' + n : ''}</b>${d ? ' por ' + turns(d) : ''}${g.ate || ''}`; });
  FX_NUM.forEach(([k, re]) => { t = t.replace(re, (...m) => { const g = m[m.length - 1]; return (g.pre || '') + scNum(g.n, k, g.end, g.max); }); });
  return scCondDraw(scInline(t));
}
/* uma linha de regras. Habilidade: "[{coluna amber 2}Nove Caudas] Causa 6 de dano e aplica…" vira a faixa com o custo e o nome,
   os símbolos (dano ou cura, distância, área) e, embaixo, o resto do texto. Sem símbolo nenhum, o texto continua na linha do nome. */
const SC_HIT = new RegExp(`(^|\\.\\s+)(?:(Causa) (\\d+) de dano|(Cura) (\\d+)|(\\+\\d+) de Vida)(?=[.,]|\\s+e\\s|$)(\\.|,\\s*|\\s+e\\s+)?`);
function scLine(line) {
  const m = line.match(/^\s*\[([^\]]+)\]\s*([^]*)$/);
  if (!m) return `<div class="rule-line">${scText(line.replace(/\[([^\]]+)\]/g, '$1'))}</div>`;
  const code = m[1].match(new RegExp('^\\s*' + SC_CODE, 'i')), band = x => `<span class="ability-badge">${x}</span>`;
  if (!code) return `<div class="rule-line">${band(scInline(m[1]))} ${scText(m[2])}</div>`;
  let rest = m[2].trim(), hit = '';
  rest = rest.replace(SC_HIT, (_, pre, c, dmg, h, cure, vida) => { hit = c ? scNum(dmg, 'dano') : scNum(vida || '+' + cure, 'vida'); return pre; }).trim();
  const sy = hit + scReach(code[1].toLowerCase(), +code[3] || 0), text = rest && scText(cap1(rest));
  return `<div class="rule-line">${band(scCost(code[2]) + m[1].slice(code[0].length).trim())}${sy ? ` <span class="sy-row">${sy}</span>${text ? `<div class="rule-fx">${text}</div>` : ''}` : ' ' + text}</div>`;
}
const scRules = raw => (String(raw).trim() ? String(raw).split('\n').map(l => scLine(esc(l))).join('') : '');

// brilho que cada borda já traz (o campo `foil` do desenho troca esse brilho)
const BORDER_FOIL = ['holo', 'reverse', 'textured', 'confetti', 'cracked', 'prism', 'radiant', 'gallery', 'gold'];

/* NOME DA CARTA: letra de pincel (Kaushan Script) com contorno liso da cor do corpo, saindo da faixa do título para a arte.
   Fica centralizado na faixa (a carta não mostra mais o título/subtítulo); nome longo diminui até caber.
   As medidas saem de um canvas (não precisam da carta na tela). Antes de a fonte carregar a conta é aproximada; quando ela chega,
   scFitNames refaz as cartas já desenhadas. */
const NAME_FONT = 'Kaushan Script', NAME_PX = 72, STRIP_W = STUDIO_W - 32;   // faixa = largura da carta menos as margens de 16px
const NAME_GAP = 14, NAME_EDGE = 4, NAME_BLEED = 12;   // folga até o título · margem à direita · quanto o contorno passa das letras
let scCtx = null;
const scTextW = (font, t) => { scCtx = scCtx || document.createElement('canvas').getContext('2d'); scCtx.font = font; return scCtx.measureText(t).width; };
function scNameFit(title, sub) {
  const minX = 10 + (sub ? scTextW("600 19px 'Barlow Condensed'", sub) + NAME_GAP : 0) + NAME_BLEED, max = STRIP_W - NAME_EDGE - NAME_BLEED;
  let px = NAME_PX, w = scTextW(`400 ${px}px '${NAME_FONT}'`, title);
  if (minX + w > max) { px = Math.max(18, Math.floor(px * (max - minX) / w)); w = scTextW(`400 ${px}px '${NAME_FONT}'`, title); }
  // drop: o pé das letras fica no mesmo ponto da faixa em qualquer tamanho (a faixa de Raça fica na frente do contorno)
  const x = sub ? Math.max(max - w, minX) : Math.max(minX, (STRIP_W - w) / 2);   // sem título: centralizado
  // --name-mid: onde fica o pé da caixa do nome para o meio das letras minúsculas (a, o, e…: o corpo do nome, sem as hastes do
  // L e do d nem as pernas do g e do j) ficar no topo da faixa do título (45px). Usa as medidas da fonte: linha de .9em.
  scTextW(`400 ${px}px '${NAME_FONT}'`, ''); const m = scCtx.measureText(title || 'a'), xh = scCtx.measureText('xaeo').actualBoundingBoxAscent || px * .45;
  const fa = m.fontBoundingBoxAscent || px * .9, fd = m.fontBoundingBoxDescent || px * .3, base = fd + (px * .9 - fa - fd) / 2;
  const mid = 45 - base - xh / 2;
  return `--name-size:${px}px;--name-x:${Math.round(x)}px;--name-drop:${(px * .085 - 2).toFixed(1)}px;--name-mid:${mid.toFixed(1)}px`;
}
const scNameReady = document.fonts ? document.fonts.load(`${NAME_PX}px '${NAME_FONT}'`).catch(() => {}) : Promise.resolve();
function scFitNames(root = document) {
  root.querySelectorAll('.dd-namew').forEach(n => { n.style.cssText = scNameFit(n.dataset.t || '', n.dataset.s || ''); });
}
scNameReady.then(() => scFitNames());
// nome todo em maiúsculas vira "Guardiã do Bosque" (a letra cursiva não fica boa em maiúsculas); o nome guardado não muda
const scNameCase = t => t !== t.toUpperCase() ? t : t.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, sp, l) => sp + l.toUpperCase())
  .replace(/ (Da|De|Do|Das|Dos|E) /g, m => m.toLowerCase());
/* ESTRELAS, VIDA e PÉ (21/12/2026). Estrelas no canto de cima da arte, à esquerda, figurinhas no degradê da linha do cabeçalho
   (.rainbow) com borda branca: 1 grande; 2 lado a lado; 3 = duas embaixo e uma em cima, no meio. Vida: só o número, no canto de cima
   à direita (.dd-hp). O pé fica à direita da faixa de Raça • Classe, em .dd-marks, uma linha sem altura logo acima dela.
   Pé: a silhueta de uma pegada numa cor só (dedos e sola são uma forma única), com o número de casas que ele anda numa ação dentro;
   figurinha com contorno branco, na cor da tinta da carta. */
const SC_STAR = 'M50 6 L62 37 L95 38 L69 59 L78 92 L50 73 L22 92 L31 59 L5 38 L38 37 Z', SC_RAINBOW = ['#ff7aa8', '#c08cff', '#5fd6ff', '#62e0c8'];
const scStar = (x, y, s) => `<svg class="cls-star" viewBox="-14 -14 128 128" style="left:${x}px;top:${y}px;width:${s}px;height:${s}px" aria-hidden="true">`
  + `<defs><linearGradient id="dd-star-g" x1="0" y1="0" x2="1" y2="1">${SC_RAINBOW.map((c, i) => `<stop offset="${i / 3 * 100}%" stop-color="${c}"/>`).join('')}</linearGradient></defs>`
  + `<path d="${SC_STAR}" fill="#fff" stroke="#fff" stroke-width="22" stroke-linejoin="round"/><path d="${SC_STAR}" fill="url(#dd-star-g)" stroke="url(#dd-star-g)" stroke-width="4" stroke-linejoin="round"/>`
  + `<path d="M30 40 Q38 34 46 30" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".45"/></svg>`;
const scStarsHTML = n => `<div class="dd-stars" title="${n} ${n === 1 ? 'estrela' : 'estrelas'}">${n >= 3 ? scStar(3, 40, 44) + scStar(46, 40, 44) + scStar(24.5, 3, 44) : n === 2 ? scStar(2, 2, 56) + scStar(56, 2, 56) : scStar(2, 2, 64)}</div>`;
// dedos, sola e a elipse que tapa os vãos entre eles; o contorno na mesma cor (stroke 9) junta tudo
const SC_FOOT = '<ellipse cx="13" cy="33" rx="6.5" ry="8.5" transform="rotate(-20 13 33)"/><ellipse cx="27" cy="19" rx="7" ry="9.5" transform="rotate(-10 27 19)"/><ellipse cx="44" cy="13" rx="7.5" ry="10.5"/><ellipse cx="62" cy="14" rx="8" ry="11" transform="rotate(6 62 14)"/><ellipse cx="82" cy="23" rx="10.5" ry="14" transform="rotate(16 82 23)"/><path d="M19,56 C13,38 32,29 51,30 C72,31 88,43 82,61 C78,73 74,78 73,88 C72,99 63,105 50,105 C36,105 29,97 30,86 C31,75 23,67 19,56 Z"/><ellipse cx="51" cy="32" rx="30" ry="9"/>';
// ícones que só as condicionais usam: movimento (o pé) e distância
FX_ICON.pe = `<g transform="translate(2 3) scale(.88)">${SC_FOOT}</g>`;
FX_ICON.dist = '<g fill="none" stroke="currentColor" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"><path d="M8,62Q46,-6 84,54"/><path d="M62,46L85,58L94,34"/><path d="M4,88H96"/></g>';
const scFootSVG = (n, pal) => `<svg class="cls-foot" viewBox="-3 -4 106 116" aria-label="Anda até ${n} ${n === 1 ? 'casa' : 'casas'}"><title>Anda até ${n} ${n === 1 ? 'casa' : 'casas'} numa ação</title>`
  + `<g fill="#fff" stroke="#fff" stroke-width="24" stroke-linejoin="round">${SC_FOOT}</g><g fill="${pal.secondary}" stroke="${pal.secondary}" stroke-width="9" stroke-linejoin="round">${SC_FOOT}</g>`
  + `<path d="M12 36 Q14 27 24 17" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" opacity=".4"/>`
  + `<text x="51" y="86" text-anchor="middle" fill="#fff" font-family="'Barlow Condensed',sans-serif" font-weight="800" font-size="72">${n}</text></svg>`;
// a faixa de Raça • Classe sem o Elemento (que saiu do arquétipo da carta)
const SC_ELEM_NAMES = new Set(Object.values(TYPES).map(t => t.n.toLowerCase()));
const cardClassShown = c => String(c || '').split(/\s*•\s*/).filter(p => p.trim() && !SC_ELEM_NAMES.has(p.trim().toLowerCase())).join(' • ');

/* desenha a carta. `d` = desenho (look); `ov` = valores que substituem os do desenho
   Padrão: corpo na cor da carta (ou branco, look.body = 'white'), arte em cima com cantos arredondados e o resto embaixo; a arte ocupa
   o espaço que sobra. Full art: a arte ocupa a carta inteira; nameStyle 'glass' = faixa do título translúcida e contorno do nome branco.
   Embaixo, em ordem: faixa do título (com o nome saindo dela para a arte), faixa de Raça • Classe • Elemento, caixa das regras. */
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
  const isFull = card.layout === 'full', glass = isFull && card.nameStyle === 'glass', white = !isFull && card.body === 'white';
  const dk = inkMix(p1.subbar, -.35);
  // body = cor do contorno do nome (e do corpo, no Padrão) · strip = fundo da faixa do título na full art
  const body = glass || white ? '#fff' : p1.primary, strip = glass ? 'rgba(8,12,22,.72)' : p1.primary;
  // 2 ou mais cores: corpo, faixa do título e contorno do nome no mesmo degradê, da esquerda para a direita (classe dd-multi)
  const multi = inks.length > 1 && !glass && !white;
  const wide = multi ? `linear-gradient(90deg, ${inks.map((k, i) => `${inkPal(k).primary} ${i / (inks.length - 1) * 100}%`).join(', ')})` : '';
  const cls = ['dd', isFull ? 'is-full dd-full' : 'dd-std', `nm-${isFull ? card.nameStyle || 'ink' : 'ink'}`, `tx-${card.textStyle || (isFull ? 'dark' : 'parch')}`,
    glass || white ? 'dd-darkname' : '', white ? 'dd-white' : '', multi ? 'dd-multi' : ''].filter(Boolean).join(' ');
  const s = v => String(v == null ? '' : v);
  const title = scNameCase(s(card.cardTitle).trim()) + (border === 'prism' && s(card.cardTitle).trim() && !s(card.cardTitle).includes('♢') ? ' ♢' : '');
  const subt = '';   // o título/subtítulo saiu da carta (dezembro de 2026): a faixa fica só para o nome, centralizado
  // o Elemento não faz mais parte da carta (ver cardClassShown): a faixa mostra só Raça • Classe
  const cls0 = cardClassShown(s(card.cardClass));
  const rules = s(card.rulesText).trim(), flavor = card.chkFlavor && s(card.flavorText).trim(), hp = s(card.hp).trim() || '0';
  return `<div class="lorcana-card border-${border} foil-${foil} ${cls}"
    style="--ink-primary:${p1.primary};--ink-secondary:${p1.secondary};--ink-subbar:${p1.subbar};--ink-accent:${p1.accent};--ink-gradient:${grad};--ink-subbar-gradient:${sub};--body:${body};--strip:${strip};--dk:${dk}${multi ? `;--wide:${wide}` : ''}">
    <div class="card-outer-frame"></div>
    <div class="ereader-dotcode-bars"><div class="ereader-strip-left"></div><div class="ereader-strip-bottom"></div></div>
    <div class="foil-card-overlay"></div>
    <div class="dd-col">
      <div class="art-layer">${card.chkArt && card.artSrc ? `<img src="${artURL(card.artSrc)}" alt="" class="art-img" draggable="false" style="transform:translate(calc(-50% + ${+card.artX || 0}px), calc(-50% + ${+card.artY || 0}px)) scale(${(+card.artZoom || 100) / 100})">` : ''}<div class="foil-art-overlay"></div></div>
      ${title || subt ? `<div class="dd-nm">
        ${title ? `<div class="dd-namew" data-t="${esc(title)}" data-s="${esc(subt || '')}" style="${scNameFit(title, subt)}"><div class="dd-name dd-name-bg">${esc(title)}</div><div class="dd-name card-title-text">${esc(title)}</div></div>` : ''}
        ${subt ? `<div class="dd-sub card-subtitle-text">${esc(subt)}</div>` : ''}
      </div>` : ''}
      ${card.mov ? `<div class="dd-marks">${scFootSVG(+card.mov, p1)}</div>` : ''}
      ${cls0 ? `<div class="classification-bar${card.mov ? ' has-foot' : ''}"><div class="classification-label">${esc(cls0)}</div></div>` : ''}
      ${rules || flavor ? `<div class="parchment-box"><div class="text-fit-wrapper">
        ${rules ? `<div class="rules-content">${scRules(card.rulesText)}</div>` : ''}
        ${flavor ? `<svg class="flavor-divider" viewBox="0 0 320 12"><line x1="0" y1="6" x2="22" y2="6" stroke="#6e5a3b" stroke-width="1"/><polygon points="22,6 32,2 42,6 32,10" fill="none" stroke="#6e5a3b" stroke-width="1"/><polygon points="42,6 49,3.5 56,6 49,8.5" fill="none" stroke="#6e5a3b" stroke-width="1"/><line x1="56" y1="6" x2="315" y2="6" stroke="#6e5a3b" stroke-width="1"/></svg>` : ''}
        ${flavor ? `<div class="flavor-content">${esc(flavor)}</div>` : ''}
      </div></div>` : ''}
    </div>
    ${card.star ? scStarsHTML(+card.star) : ''}
    ${ch ? `<div class="dd-hp${hp.length > 2 ? ' long' : ''}" title="Pontos de Vida">${esc(hp)}</div>` : ''}
    <div class="card-bottom-footer">
      <div class="footer-left-col">
        ${card.chkArtist && card.artistName ? `<div class="artist-row"><svg width="14" height="10" viewBox="0 0 20 14"><polygon points="0,7 13,1 20,7 13,13" fill="currentColor"/><circle cx="12" cy="7" r="2" fill="var(--eye, #060608)"/></svg><span>${esc(card.artistName)}</span></div>` : ''}
        ${card.setInfo ? `<div class="set-number-row">${esc(card.setInfo)}</div>` : ''}
      </div>
      <div class="footer-center-rarity">${scRaritySVG(card.rarity)}</div>
      <div class="footer-right-col">NënzinNS | Jabuticaba®</div>
    </div>
    <svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="dd-smooth" x="-30%" y="-40%" width="160%" height="180%"><feGaussianBlur in="SourceGraphic" stdDeviation="6"/><feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -8"/></filter></svg>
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
