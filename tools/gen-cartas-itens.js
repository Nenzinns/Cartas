/* Gera cartas/itens-1.json: as cartas de Itens aprovadas (cartas/itens-proposta.md),
   no formato que o Editor importa (Editor de Cartas → Importar .json).
   O Frasco de Veneno não está aqui: é o rascunho "Veneno" que já existia, renomeado no Editor.
   Rode com:  node tools/gen-cartas-itens.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(read('js/data.js') + '\n' + read('js/cards-core.js') + '\n;this.__ = { normalizeDef, customToCard, ITEM_FX };', ctx);
const { normalizeDef, customToCard, ITEM_FX } = ctx.__;

const COL = 'Coleção Principal';
// cor da carta pelo grupo do item
const GRUPO = { ataque: 'ruby', reforco: 'amber', defesa: 'steel', cura: 'emerald', controle: 'amethyst', cartas: 'sapphire' };
// [nome, grupo, efeito, valor, turnos, raridade]
const LISTA = [
  ['Adaga Enferrujada', 'ataque', 'adaga', 7, 0, 1],
  ['Arco Élfico', 'ataque', 'arco', 7, 0, 2],
  ['Bomba de Pólvora', 'ataque', 'bomba', 5, 0, 2],
  ['Espada Curta', 'reforco', 'espada', 7, 1, 1],
  ['Machado de Guerra', 'reforco', 'machado', 14, 1, 2],
  ['Tambor de Guerra', 'reforco', 'buff', 6, 0, 2],
  ['Capacete de Ferro', 'defesa', 'capacete', 5, 2, 1],
  ['Armadura de Placas', 'defesa', 'armadura', 10, 2, 2],
  ['Escudo de Torre', 'defesa', 'escudo', 0, 1, 2],
  ['Manto das Sombras', 'defesa', 'manto', 0, 1, 3],
  ['Poção de Cura', 'cura', 'heal', 20, 0, 1],
  ['Elixir Purificador', 'cura', 'cleanse', 0, 0, 1],
  ['Presa de Vampiro', 'cura', 'vampiro', 0, 2, 3],
  ['Efusão de Cura', 'cura', 'efusao', 0, 0, 2],
  ['Botas Ligeiras', 'controle', 'bota', 0, 0, 1],
  ['Correntes do Silêncio', 'controle', 'isolamento', 0, 2, 3],
  ['Ordem de Retirada', 'controle', 'retirada', 0, 0, 3],
  ['Amuleto do Exílio', 'controle', 'amuleto', 0, 0, 4],
  ['Anel da Troca', 'controle', 'anel', 0, 0, 4],
  ['Ampulheta do Tempo', 'controle', 'ampulheta', 0, 0, 3],
  ['Mochila do Aventureiro', 'cartas', 'draw', 2, 0, 1],
  ['Pergaminho de Convocação', 'cartas', 'seek', 0, 0, 2],
  ['Saco de Reabastecimento', 'cartas', 'reabastecer', 3, 0, 1],
  ['Pote de Energia', 'cartas', 'energia', 0, 0, 3],
  ['Cristal de Recarga', 'cartas', 'ready', 0, 0, 2],
  ['Passe de Batalha', 'cartas', 'seek', 0, 0, 3],   // busca um personagem qualquer (pedido: não só Ouro ou Colorido)
];

// equipamentos: ficam no personagem e dão estas passivas ([parte, [[passiva, valor], ...]]); os outros são Consumíveis
const EQUIP = { 'Espada Curta': ['arma', [['forca', 3]]], 'Adaga Enferrujada': ['arma', [['forca', 2]]], 'Arco Élfico': ['arma', [['forca', 3]]],
  'Machado de Guerra': ['arma', [['forca', 5], ['fragil', 2]]], 'Escudo de Torre': ['escudo', [['couraca', 3]]], 'Capacete de Ferro': ['cabeca', [['couraca', 2]]],
  'Armadura de Placas': ['corpo', [['couraca', 4]]], 'Botas Ligeiras': ['pes', [['vigor', 2]]] };
// código aceito pelo servidor: "u_" + 4 a 40 letras minúsculas ou números, sem "_" (igual ao cleanCardId de js/custom.js)
const slug = s => { let x = s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 40); while (x.length < 4) x += '0'; return x; };
const now = new Date().toISOString();
const cards = LISTA.map(([nome, grupo, effect, n, t, rarity]) => {
  if (!ITEM_FX[effect]) throw new Error(`${nome}: efeito ${effect} não existe`);
  const d = normalizeDef({
    id: 'u_' + slug(nome), kind: 'item', collection: COL, num: 0, range: 'ranged', rarity, pack: 'todos',
    effect, effN: n, effT: t || undefined, review: true, updatedAt: now, abil: [],
    ...(EQUIP[nome] ? { slot: EQUIP[nome][0], pass: EQUIP[nome][1].map(([k, v]) => ({ k, n: v, name: '' })) } : { pass: [] }),
    look: { activeInks: [GRUPO[grupo]], cardTitle: nome, cardSubtitle: 'Item', cardClass: '', flavorText: '', chkFlavor: false, artistName: '', chkArtist: false },
  });
  customToCard(d);   // confere se o jogo entende a carta
  return d;
});

const out = path.join(__dirname, '..', 'cartas', 'itens-1.json');
fs.writeFileSync(out, JSON.stringify({ app: 'OpenTCG', exportType: 'cards', version: 3, cards }, null, 2));
console.log(`${path.relative(process.cwd(), out)}: ${cards.length} itens`);
cards.forEach(d => console.log(`- ${d.look.cardTitle} (raridade ${d.rarity}): ${d.look.rulesText}`));
