/* Gera os ícones do aplicativo (pasta icons/) a partir do desenho abaixo.
   Rode com:  node tools/gen-icons.js   (usa o Chrome instalado para virar PNG; CHROME=caminho se estiver em outro lugar) */
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const out = path.join(__dirname, '..', 'icons');
const CHROME = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(f => fs.existsSync(f));

const card = (rot, fill) => `<g transform="rotate(${rot} 256 430)"><rect x="166" y="112" width="180" height="252" rx="20" fill="${fill}" stroke="#12275c" stroke-width="12"/><rect x="184" y="130" width="144" height="216" rx="8" fill="#fff" fill-opacity=".22"/></g>`;
// round: cantos arredondados (ícone comum); scale: o desenho menor, para caber no recorte do Android (maskable)
const svg = (round, scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fa8ff"/><stop offset="1" stop-color="#2148a8"/></linearGradient>
<linearGradient id="c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cfdcf2"/></linearGradient>
<linearGradient id="y" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe25a"/><stop offset="1" stop-color="#ffb90f"/></linearGradient></defs>
<rect width="512" height="512" rx="${round ? 112 : 0}" fill="url(#b)"/>
<g transform="translate(256 256) scale(${scale}) translate(-256 -246)">
${card(-22, '#2fc6b8')}${card(22, '#e8414b')}
<rect x="154" y="84" width="204" height="286" rx="24" fill="url(#c)" stroke="#12275c" stroke-width="12"/>
<circle cx="256" cy="214" r="58" fill="none" stroke="#12275c" stroke-width="62"/><circle cx="256" cy="214" r="58" fill="none" stroke="url(#y)" stroke-width="38"/>
<path d="M128,312 H384 L364,340 L384,368 H128 L148,340 Z" fill="#e8414b" stroke="#12275c" stroke-width="12" stroke-linejoin="round"/>
<path d="M190,340 H322" stroke="#fff" stroke-width="14" stroke-linecap="round"/>
</g></svg>`;

fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'icon.svg'), svg(true, 1.16));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'icones-'));
[['icon-192', 192, true, 1.16], ['icon-512', 512, true, 1.16], ['maskable-192', 192, false, .92], ['maskable-512', 512, false, .92], ['apple-touch-icon', 180, false, 1.08]].forEach(([name, size, round, scale]) => {
  const html = path.join(tmp, name + '.html');
  fs.writeFileSync(html, `<style>html,body{margin:0;background:transparent;overflow:hidden}svg{display:block;width:${size}px;height:${size}px}</style>${svg(round, scale)}`);
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--default-background-color=00000000', `--user-data-dir=${path.join(tmp, 'p')}`, `--window-size=${size},${size}`, `--screenshot=${path.join(out, name + '.png')}`, require('url').pathToFileURL(html).href], { stdio: 'ignore' });
});
try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
console.log('icons/:', fs.readdirSync(out).join(', '));
