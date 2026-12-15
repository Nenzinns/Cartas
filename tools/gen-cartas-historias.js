/* Gera cartas/historias-1.json: as cartas de História (12 Missões e 8 Contos), no formato que o Editor importa
   (Editor de Cartas → Importar .json). A narrativa é o texto de ambientação.
   Missão: personagem que não luta, com Vida pela raridade (como os terrenos: 15 + 5 × raridade).
   Conto: pré-requisito e um efeito de item. Os mapas são os terrenos publicados (id e nome da carta de terreno).
   Rode com:  node tools/gen-cartas-historias.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(read('js/data.js') + '\n' + read('js/cards-core.js') + '\n;this.__ = { normalizeDef, customToCard, newFx };', ctx);
const { normalizeDef, customToCard, newFx } = ctx.__;

const COL = 'Coleção Principal';
const VULCANO = { ter: 'u_mxias3bxkr8l', tn: 'Vulcano' }, CAMPINA = { ter: 'u_mxi9qawkuaph', tn: 'Campina tranquila' }, LAGO = { ter: 'u_mxiamb4ds2gs', tn: 'Lago dos desejos' };
const fx = (k, o = {}) => ({ ...newFx(k), ...o });
// [nome, raridade, cor, narrativa, missão, recompensas]
const LISTA = [
  ['A Grande Caçada', 1, 'ruby', 'As trompas soam ao amanhecer. Quem voltar com mais troféus será lembrado nas canções.',
    { k: 'derrotar', n: 3 }, [{ k: 'forca', n: 2 }]],
  ['O Sacrifício das Feras', 2, 'ruby', 'A matilha sabe que nem todos voltarão. Cada uivo perdido acende a fúria das que ficam.',
    { k: 'perder', n: 2, w: 'race:bestiais' }, [{ k: 'forca', n: 3, w: 'race:bestiais' }]],
  ['A Fúria do Vulcão', 2, 'ruby', 'Do fundo da montanha, uma voz de brasa pede que o mundo arda em seu nome.',
    { k: 'dano', n: 40, w: 'type:fogo' }, [{ k: 'forca', n: 3, w: 'type:fogo' }]],
  ['O Juramento da Curandeira', 1, 'emerald', 'Ela jurou não deixar ninguém para trás. Enquanto houver fôlego, haverá cura.',
    { k: 'cura', n: 25 }, [{ k: 'vigor', n: 2 }]],
  ['O Arsenal do Ferreiro', 2, 'amber', 'O velho ferreiro abriu as portas da forja: cada lâmina entregue fortalece o exército inteiro.',
    { k: 'equipar', n: 3 }, [{ k: 'couraca', n: 1 }, { k: 'forca', n: 1 }]],
  ['A Biblioteca Proibida', 3, 'sapphire', 'Frascos, pós e pergaminhos esquecidos. Quem usar o que encontrou ali aprenderá a ler o futuro.',
    { k: 'consumir', n: 3 }, [{ k: 'compra', n: 1 }]],
  ['O Cerco ao Castelo', 3, 'steel', 'As muralhas precisam aguentar. Três noites sem perder um único soldado, e a lenda nasce.',
    { k: 'semPerder', n: 3 }, [{ k: 'vidaMax', n: 5 }]],
  ['O Exército Reunido', 3, 'amber', 'Bandeiras de todos os cantos se erguem juntas. Um exército assim sempre tem lugar para mais um.',
    { k: 'campo', n: 4 }, [{ k: 'campo', n: 1 }]],
  ['A Expedição ao Vulcão', 2, 'sapphire', 'Só a água pode acalmar o Vulcano. Alguém precisa levá-la até o coração da lava.',
    { k: 'levar', n: 1, w: 'type:agua', ...VULCANO }, [{ k: 'couraca', n: 3, w: 'type:agua' }]],
  ['A Vigília na Campina', 1, 'emerald', 'Na Campina tranquila, quem guarda o descanso dos outros aprende a se curar sozinho.',
    { k: 'mapa', n: 3, ...CAMPINA }, [{ k: 'vigor', n: 2 }]],
  ['A Formação do Falcão', 2, 'steel', 'Todos à frente, ninguém atrás: assim o falcão ataca, e assim ele se defende.',
    { k: 'frente', n: 1 }, [{ k: 'espinhos', n: 2 }]],
  ['A Convergência', 4, 'amethyst', 'Quando três elementos dividem o mesmo campo, o mundo inteiro presta atenção.',
    { k: 'elementos', n: 3 }, [{ k: 'forca', n: 1 }, { k: 'couraca', n: 1 }]],
];
// Contos: [nome, raridade, cor, narrativa, pré-requisito, efeito (use de item)]
const CONTOS = [
  ['A Retirada Estratégica', 1, 'steel', 'Um passo atrás, dois à frente. Quem recua no momento certo vence a guerra.',
    { k: 'meus', n: 3 }, { kind: 'support', area: 'none', fxs: [fx('act:fileiras')] }],
  ['O Vendaval', 2, 'sapphire', 'O vento uivou por três dias, e nenhum exército ficou de pé onde estava.',
    { k: 'deles', n: 3 }, { kind: 'attack', area: 'all', dmg: 0, fxs: [fx('act:empurrar')] }],
  ['O Chamado da Matilha', 2, 'emerald', 'Um uivo na colina, e as sombras da floresta respondem.',
    { k: 'meus', n: 1, w: 'race:bestiais' }, { kind: 'support', area: 'none', fxs: [fx('act:invocar', { w: 'race:bestiais' })] }],
  ['O Retorno dos Heróis', 3, 'amber', 'Os caídos ouviram o tambor de guerra, e alguns decidiram voltar.',
    { k: 'descarte', n: 4 }, { kind: 'support', area: 'none', fxs: [fx('act:reviver')] }],
  ['A Névoa do Esquecimento', 2, 'amethyst', 'Quando a névoa baixou, um dos guerreiros já não lembrava por que lutava.',
    { k: 'deles', n: 4 }, { kind: 'attack', area: 'single', dmg: 0, fxs: [fx('act:devolver')] }],
  ['A Bênção da Aurora', 1, 'emerald', 'A primeira luz do dia lava o veneno, o medo e a dor.',
    { k: 'negativos', n: 2 }, { kind: 'support', area: 'all', fxs: [fx('act:limpar')] }],
  ['A Maldição do Lago', 3, 'amethyst', 'Quem bebe do Lago dos desejos sem pedir licença paga com o próprio sangue.',
    { k: 'terreno', n: 1, ...LAGO }, { kind: 'attack', area: 'all', dmg: 0, fxs: [fx('hit:veneno', { n: 3, t: 2 })] }],
  ['O Desmoronamento', 2, 'ruby', 'A terra tremeu, e o mundo que conhecíamos desabou para dar lugar a outro.',
    { k: 'terreno', n: 1 }, { kind: 'support', area: 'none', fxs: [fx('act:terreno')] }],
];
// código aceito pelo servidor: "u_" + 4 a 40 letras minúsculas ou números (igual ao cleanCardId de js/custom.js)
const slug = s => { let x = s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 40); while (x.length < 4) x += '0'; return x; };
const now = new Date().toISOString();
const look = (nome, ink, lore, sub, hp) => ({ activeInks: [ink], cardTitle: nome, cardSubtitle: sub, cardClass: '', flavorText: lore, chkFlavor: true, artistName: '', chkArtist: false, ...(hp ? { hp: String(hp) } : {}) });
const missoes = LISTA.map(([nome, rarity, ink, lore, mis, rew]) => {
  const d = normalizeDef({
    id: 'u_' + slug(nome), kind: 'historia', collection: COL, num: 0, rarity, pack: 'todos', review: true, updatedAt: now, abil: [], pass: [],
    hist: { sub: 'missao', mis, rew }, look: look(nome, ink, lore, 'Missão', 15 + 5 * rarity),
  });
  const c = customToCard(d);   // confere se o jogo entende a carta
  if (c.sub !== 'missao' || c.mis.k !== mis.k || c.rew.length !== rew.length || c.hp !== 15 + 5 * rarity) throw new Error(nome + ': missão inválida');
  return d;
});
const contos = CONTOS.map(([nome, rarity, ink, lore, req, use]) => {
  const d = normalizeDef({
    id: 'u_' + slug(nome), kind: 'historia', collection: COL, num: 0, rarity, pack: 'todos', review: true, updatedAt: now, abil: [], pass: [],
    hist: { sub: 'conto', req }, use, look: look(nome, ink, lore, 'Conto'),
  });
  const c = customToCard(d);
  if (c.sub !== 'conto' || c.req.k !== req.k || !c.use) throw new Error(nome + ': conto inválido');
  return d;
});
const cards = [...missoes, ...contos];

const out = path.join(__dirname, '..', 'cartas', 'historias-1.json');
fs.writeFileSync(out, JSON.stringify({ app: 'OpenTCG', exportType: 'cards', version: 3, cards }, null, 2));
console.log(`${path.relative(process.cwd(), out)}: ${missoes.length} Missões e ${contos.length} Contos`);
cards.forEach(d => console.log(`- ${d.look.cardTitle} (${d.rarity}): ${d.look.rulesText.replace(/\n/g, ' | ')}`));
