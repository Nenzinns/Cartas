/* Gera css/dark.css (modo noturno) a partir de css/style.css.
   Rode com:  node tools/gen-dark.js   (de novo sempre que mudar cores em style.css)
   Para cada regra com fundo claro ou texto escuro, escreve a mesma regra sob "html.dark" trocando só essas cores.
   Não mexe nas cartas, nos pacotes nem nos efeitos de luz (eles ficam iguais nos dois modos). */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'css/style.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// cor clara/escura -> cor do modo noturno
const BG = {
  '#f8fafc': '#232a36', '#fff': '#2a3240', '#ffffff': '#2a3240', '#eef2f7': '#1c222c', '#f1f4f9': '#262d39', '#f2f5f9': '#1e2430',
  '#e5eaf1': '#343c4a', '#eef2f8': '#161b23', '#f4f6fa': '#181d26', '#f7f9fc': '#232a36', '#effbf9': '#183230', '#e8f3ff': '#1c2a3c',
  '#fff4e5': '#3a2f1f', '#ffe3e8': '#45232c', '#e9f8f1': '#183126', '#ffe9ee': '#45232c', '#fff4d6': '#3b321a', '#e6f7f4': '#183230',
  '#dfe8f5': '#273042', '#e6e9ee': '#2a313c', '#f1f4f8': '#262d39', '#eaf0f7': '#12161d', '#e3f6ec': '#183126', '#cfd8e6': '#3a4455',
};
const FG = {
  '#3a4558': '#e6ebf2', '#3d4a5c': '#e6ebf2', '#2b3546': '#f0f3f8', '#1d2635': '#f3f6fa', '#4b566a': '#dde3ec', '#3d4b63': '#dde3ec',
  '#556073': '#c4ccd8', '#5b6678': '#c4ccd8', '#6d7787': '#b2bccb', '#7d889a': '#98a3b4', '#9aa5b5': '#7f8a9b', '#8b95a5': '#98a3b4',
};
const LINE = { '#dfe5ee': '#3a4352', '#dfe6ef': '#3a4352', '#e5eaf1': '#343c4a', '#d5dde8': '#3a4352', '#cfd6e0': '#4a5464' };
// seletores que ficam iguais (cartas, pacotes, efeitos, avatares desenhados)
const SKIP = /\.card\b|\.cimg|\.pk|\.pack|spark|flash|beam|seam|halo|\.ow|\.rv-|hcard|\.cback|\.ti\b|\.blob|\.hero|\.fc\b|\.feat|\.logo|\.avatar|\.av-img|\.nova|\.badge-ex|\.red-dot|\.dot\b|soc-dot|\.btn-main|\.bt-|\.sl\b|\.sl\.|\.orb|\.hp|\.en\b|\.ff\b|\.open|\.psel|\.wp|\.wpc|cut-|\.ia\b|\.po-|\.prog|\.res|\.sum/;

const hexes = v => v.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
const swap = (v, map) => v.replace(/#[0-9a-fA-F]{3,8}\b/g, h => map[h.toLowerCase()] || h);
function darkDecls(body) {
  const out = [];
  body.split(';').forEach(d => {
    const i = d.indexOf(':'); if (i < 0) return;
    const prop = d.slice(0, i).trim().toLowerCase(), val = d.slice(i + 1).trim();
    if ((prop === 'background' || prop === 'background-color') && /^#[0-9a-fA-F]{3,8}$/.test(val) && BG[val.toLowerCase()]) out.push(`${prop}:${BG[val.toLowerCase()]}`);
    else if (prop === 'color' && FG[val.toLowerCase()]) out.push(`color:${FG[val.toLowerCase()]}`);
    else if (/^border(-(top|bottom|left|right))?(-color)?$/.test(prop) && hexes(val).some(h => LINE[h.toLowerCase()])) out.push(`${prop}:${swap(val, LINE)}`);
    else if (prop === 'box-shadow' && /0 0 0 [23]px #fff\b/.test(val) && !/,/.test(val)) out.push(`box-shadow:${val.replace(/#fff\b/, '#2a3240')}`);
  });
  return out;
}
// percorre as regras (entra em @media, pula @keyframes)
function walk(text) {
  let out = '', i = 0;
  while (i < text.length) {
    const open = text.indexOf('{', i); if (open < 0) break;
    const head = text.slice(i, open).trim();
    let depth = 1, j = open + 1;
    while (j < text.length && depth) { if (text[j] === '{') depth++; else if (text[j] === '}') depth--; j++; }
    const body = text.slice(open + 1, j - 1);
    if (head.startsWith('@media')) { const inner = walk(body); if (inner) out += `${head}{\n${inner}}\n`; }
    else if (!head.startsWith('@')) {
      const sels = head.split(',').map(s => s.trim()).filter(s => s && !SKIP.test(s) && !/^(html|body|:root|\*)/.test(s));
      const decls = sels.length ? darkDecls(body) : [];
      if (decls.length) out += `${sels.map(s => `html.dark ${s}`).join(',')}{${decls.join(';')}}\n`;
    }
    i = j;
  }
  return out;
}
const head = `/* GERADO por tools/gen-dark.js a partir de style.css — não edite à mão (ajustes manuais ficam no fim, em "retoques") */
html.dark{--bg:#12161d;--panel:#232a36;--ink:#e6ebf2;--ink2:#98a3b4;--line:#3a4352;--shadow:0 6px 18px rgba(0,0,0,.45);--shadow-s:0 3px 8px rgba(0,0,0,.4);color-scheme:dark}
html.dark,html.dark body{background:#0b0e13}
`;
const touch = `
/* retoques */
html.dark .home{background:linear-gradient(#171c24,#12161d)}
html.dark .pips,html.dark .stam-bar .bars i:not(.on){background:#343c4a}html.dark .pips i:not(.on){background:#4a5464}
html.dark .pack-panel{background:linear-gradient(162deg,#5b4a8f 0%,#3f3270 52%,#232a36 52.3%)}html.dark .hg{color:#b9a6ff}
html.dark .inp,html.dark .fi,html.dark .col-search,html.dark textarea{background:#1a2029;color:#e6ebf2;border-color:#3a4352}
html.dark .inp::placeholder,html.dark .fi::placeholder,html.dark .col-search::placeholder{color:#6f7a8b}
html.dark .sec-title,html.dark h1,html.dark h2,html.dark h3,html.dark h4{color:#eef2f7}
html.dark .ov-bg{background:rgba(0,0,0,.6)}
html.dark .btn-main{box-shadow:0 0 0 4px #232a36,0 0 0 6px #2f6f9a,0 8px 20px rgba(0,0,0,.4)}
html.dark .btn-next{background:#232a36;color:#e6ebf2;box-shadow:0 0 0 3px #1e6f69,0 0 14px #1e6f69}
html.dark .nav-btn.on{color:#fff}html.dark .nav-btn.on .i{fill:#3a4455}
html.dark .divider{background:linear-gradient(90deg,transparent,#3a4352,transparent)}
html.dark .soc-bub{background:#2a3240}html.dark .soc-post.mine{background:#1c2b2a}
html.dark .miss-prog{background:#2a3240}
html.dark .chips button.on,html.dark .dev-tabs button.on{background:#2fc6b8;color:#06302c}
html.dark .prog-head,html.dark .psel-bg{filter:brightness(.8)}
html.dark .sum,html.dark .rv-scr,html.dark .open-scr{filter:brightness(.85)}
`;
fs.writeFileSync(path.join(root, 'css/dark.css'), head + walk(css) + touch);
console.log('css/dark.css gerado (' + (head + walk(css)).split('\n').length + ' linhas)');
