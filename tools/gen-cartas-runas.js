/* Gera cartas/runas-1.json: as Runas (Ataque, Defesa, Vida, Cura e o Manto das Sombras, de Sombra), no formato que o Editor importa
   (Editor de Cartas → Importar .json). As etiquetas vêm dos modelos RUNE_PRESETS em js/data.js; mude no Editor.
   Rode com:  node tools/gen-cartas-runas.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(read('js/data.js') + '\n' + read('js/cards-core.js') + '\n;this.__ = { normalizeDef, customToCard, RUNE_PRESETS };', ctx);
const { normalizeDef, customToCard, RUNE_PRESETS } = ctx.__;

const COL = 'Coleção Principal';
// [modelo (RUNE_PRESETS), cor da carta, raridade, nome (sem nome: "Runa de …")]
const LISTA = [['ataque', 'ruby'], ['defesa', 'steel'], ['vida', 'emerald'], ['cura', 'amber'],
  ['sombra', 'steel', 3, 'Manto das Sombras']];   // era Consumível; mesmo código, então importar troca a carta antiga
// código aceito pelo servidor: "u_" + 4 a 40 letras minúsculas ou números, sem "_" (igual ao cleanCardId de js/custom.js)
const slug = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 40);
const now = new Date().toISOString();
const cards = LISTA.map(([k, ink, rarity = 1, nome = `Runa de ${RUNE_PRESETS[k].n}`]) => {
  const d = normalizeDef({
    id: 'u_' + slug(nome), kind: 'item', collection: COL, num: 0, rarity, pack: 'todos', review: true, updatedAt: now, abil: [],
    slot: 'runa', pass: [{ ...RUNE_PRESETS[k].tag }],
    look: { activeInks: [ink], cardTitle: nome, cardSubtitle: 'Runa', cardClass: '', flavorText: '', chkFlavor: false, artistName: '', chkArtist: false },
  });
  customToCard(d);   // confere se o jogo entende a carta
  return d;
});

const out = path.join(__dirname, '..', 'cartas', 'runas-1.json');
fs.writeFileSync(out, JSON.stringify({ app: 'OpenTCG', exportType: 'cards', version: 3, cards }, null, 2));
console.log(`${path.relative(process.cwd(), out)}: ${cards.length} Runas`);
cards.forEach(d => console.log(`- ${d.look.cardTitle}: ${d.look.rulesText}`));
