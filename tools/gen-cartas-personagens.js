/* Gera cartas/personagens-1.json: as 28 cartas da primeira lista de personagens,
   no formato que o Editor importa (Editor de Cartas → Importar .json).
   As regras vêm do próprio jogo (js/data.js e js/cards-core.js), então o arquivo sai já conferido.
   Grau da habilidade = nível no jogo (1 Emerald, 2 Amber, 3 Ruby = recarga).
   Rode com:  node tools/gen-cartas-personagens.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(read('js/data.js') + '\n' + read('js/cards-core.js') + '\n;this.__ = { normalizeDef, customToCard, newAbility };', ctx);
const { normalizeDef, customToCard, newAbility } = ctx.__;

const COL = 'Coleção Principal';
const INK = { fogo: 'ruby', ar: 'sapphire', eletricidade: 'amber', agua: '#1f3a8a', planta: 'emerald', terra: '#7a4a24', vazio: 'amethyst' };
const ELEM = { Fogo: 'fogo', Ar: 'ar', 'Eletricidade': 'eletricidade', 'Água': 'agua', Planta: 'planta', Terra: 'terra', Vazio: 'vazio' };
// atk(nome, grau, dano, área, extras) · sup(nome, grau, área, extras)
// áreas: single = alvo único, line = o alvo e quem está atrás, front = linha de frente, all = todos
const atk = (name, lvl, dmg, area, x = {}) => ({ ...newAbility(), name, kind: 'attack', lvl, dmg, area, ...x });
const sup = (name, lvl, area, x = {}) => ({ ...newAbility(), name, kind: 'support', lvl, dmg: 0, area, ...x });
const M = 'melee', R = 'ranged';

// [nome, título, raça, classe, elemento, PV, alcance, habilidades]
const LISTA = [
  ['Serafim', 'Arauto Celestial', 'Arcanos', 'Canalizadores', 'Fogo', 51, M, [atk('Lâmina Flamejante', 1, 3, 'single', { hit: 'queimado', hitT: 2, hitN: 3 })]],
  ['Fada', 'Ilusionista de Rua', 'Arcanos', 'Furtivos', 'Ar', 47, R, [atk('Brisa Enganosa', 2, 2, 'single', { hit: 'fraco', hitT: 1 })]],
  ['Oráculo', 'Vidente Estelar', 'Arcanos', 'Conjuradores', 'Eletricidade', 49, R, [
    atk('Centelha Profética', 1, 2, 'single', { hit: 'exposto', hitT: 1 }),
    atk('Tempestade do Destino', 3, 4, 'all', { hit: 'enlameado', hitT: 1 })]],
  ['Astral', 'Caminhante Astral', 'Arcanos', 'Suporte', 'Vazio', 50, R, [sup('Fenda Estabilizadora', 2, 'single', { mend: 10, aid: 'escudo', aidT: 1 })]],
  ['Vampiro', 'Duelista Sombrio', 'Abissais', 'Furtivos', 'Vazio', 50, M, [atk('Estocada Noturna', 1, 3, 'single', { heal: 2 })]],
  ['Cavaleiro da Morte', 'Cavaleiro Negro', 'Abissais', 'Vanguarda', 'Fogo', 53, M, [
    atk('Corte Profanado', 1, 3, 'single'),
    sup('Brasa Infernal', 2, 'single', { aid: 'furia', aidT: 2 })]],
  ['Lich', 'Necromante', 'Abissais', 'Conjuradores', 'Água', 48, R, [atk('Maré Necrótica', 2, 3, 'front', { hit: 'enlameado', hitT: 1 })]],
  ['Dhampir', 'Franco-atirador', 'Abissais', 'Atiradores', 'Ar', 50, R, [atk('Tiro Silencioso', 1, 4, 'single')]],
  ['Elemental de Fogo', 'Mestre do Fogo', 'Elementares', 'Canalizadores', 'Fogo', 50, M, [atk('Golpe Incandescente', 1, 3, 'single', { hit: 'queimado', hitT: 2, hitC: 30 })]],
  ['Autômato', 'Engenheiro Arcano', 'Elementares', 'Artífices', 'Eletricidade', 52, M, [sup('Sobrecarga de Bobina', 2, 'single', { aid: 'furia', aidT: 1 })]],
  ['Ent', 'Guardião', 'Elementares', 'Vanguarda', 'Planta', 55, M, [
    atk('Pancada de Raiz', 1, 3, 'single', { hit: 'enlameado', hitT: 1 }),
    sup('Casca de Carvalho', 2, 'single', { aid: 'escudo', aidT: 2 })]],
  ['Ondina', 'Curandeiro', 'Elementares', 'Suporte', 'Água', 49, R, [sup('Fonte Pura', 1, 'single', { mend: 10 })]],
  ['Gigante', 'Berserker', 'Titânicos', 'Vanguarda', 'Terra', 55, M, [
    atk('Esmagamento Colossal', 1, 3, 'single'),
    atk('Fúria Sísmica', 2, 2, 'front', { hit: 'enlameado', hitT: 1 }),
    atk('Cataclismo de Pedra', 3, 4, 'front', { hit: 'atordoado', hitT: 1 })]],
  ['Draconato', 'Mago de Batalha', 'Titânicos', 'Conjuradores', 'Fogo', 51, R, [atk('Sopro Dracônico', 2, 3, 'front', { hit: 'queimado', hitT: 1 })]],
  ['Ogro', 'Atirador Mecânico', 'Titânicos', 'Atiradores', 'Terra', 53, R, [atk('Disparo de Pedra Pesada', 1, 4, 'single')]],
  ['Troll', 'Alquimista', 'Titânicos', 'Artífices', 'Planta', 52, R, [sup('Seiva Regenerativa', 2, 'single', { aid: 'regen', aidT: 2 })]],
  ['Homem-Lobo', 'Patrulheiro Feral', 'Bestiais', 'Atiradores', 'Ar', 50, R, [atk('Flecha da Alcateia', 2, 3, 'single', { hit: 'exposto', hitT: 2 })]],
  ['Tabaxi', 'Acrobata', 'Bestiais', 'Furtivos', 'Eletricidade', 48, M, [atk('Garra Estática', 1, 3, 'single')]],
  ['Minotauro', 'Gladiador', 'Bestiais', 'Vanguarda', 'Terra', 54, M, [atk('Chifrada Brutal', 1, 3, 'single')]],
  ['Tritão', 'Navegador', 'Bestiais', 'Suporte', 'Água', 50, R, [sup('Correnteza Favorável', 2, 'all', { aid: 'escudo', aidT: 1 })]],
  ['Urso', 'Guardião das Feras', 'Fauna', 'Vanguarda', 'Terra', 54, M, [atk('Patada Pesada', 1, 3, 'single', { hit: 'fraco', hitT: 1 })]],
  ['Corvo', 'Espião', 'Fauna', 'Furtivos', 'Ar', 46, R, [atk('Olhar do Agouro', 2, 1, 'single', { hit: 'exposto', hitT: 2 })]],
  ['Lobo', 'Rastreador', 'Fauna', 'Atiradores', 'Água', 49, R, [atk('Investida Ágil', 1, 3, 'single')]],
  ['Leão', 'Porta-Estandarte', 'Fauna', 'Suporte', 'Fogo', 51, R, [sup('Rugido da Savana', 2, 'all', { aid: 'furia', aidT: 1 })]],
  ['Alto Elfo', 'Cavaleiro Arcano', 'Terrenos', 'Vanguarda', 'Eletricidade', 50, M, [atk('Lâmina Voltaica', 1, 3, 'line')]],
  ['Halfling Pés-Leves', 'Ladrão', 'Terrenos', 'Furtivos', 'Planta', 47, M, [atk('Corte Sorrateiro na Mata', 1, 3, 'single', { self: 'escudo', selfT: 1 })]],
  ['Anão da Montanha', 'Ferreiro', 'Terrenos', 'Artífices', 'Terra', 53, M, [sup('Reforço de Aço e Rocha', 2, 'single', { mend: 5, aid: 'escudo', aidT: 2 })]],
  ['Gnomo das Rochas', 'Inventor', 'Terrenos', 'Artífices', 'Água', 48, R, [
    atk('Dispositivo Hidráulico', 1, 2, 'single', { hit: 'enlameado', hitT: 1 }),
    atk('Engenhoca de Pressão Máxima', 3, 4, 'all')]],
];

// código aceito pelo servidor: "u_" + 4 a 40 letras minúsculas ou números, sem "_" (igual ao cleanCardId de js/custom.js)
const slug = s => { let x = s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 40); while (x.length < 4) x += '0'; return x; };
const now = new Date().toISOString();
const cards = LISTA.map(([nome, titulo, raca, classe, elem, pv, range, abil], i) => {
  const d = normalizeDef({
    id: 'u_' + slug(nome), kind: 'criatura', collection: COL, num: i + 1, range, pack: 'todos',
    rarity: Math.min(3, abil.length),   // raridade pelo número de habilidades (1 = bronze, 2 = prata, 3 = ouro)
    effect: 'draw', review: true, updatedAt: now, abil, pass: [],
    look: { activeInks: [INK[ELEM[elem]]], cardTitle: nome.toUpperCase(), cardSubtitle: titulo, cardClass: `${raca} • ${classe} • ${elem}`,
      hp: String(pv), flavorText: '', chkFlavor: false, artistName: '', chkArtist: false, layout: 'full', nameStyle: 'glass' },
  });
  const g = customToCard(d);   // confere se o jogo entende a carta
  if (!g.race || !g.cls || g.type !== ELEM[elem]) throw new Error(`${nome}: Raça, Classe ou Elemento não reconhecido`);
  return d;
});

const out = path.join(__dirname, '..', 'cartas', 'personagens-1.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ app: 'OpenTCG', exportType: 'cards', version: 3, cards }, null, 2));
console.log(`${path.relative(process.cwd(), out)}: ${cards.length} cartas`);
cards.forEach(d => console.log(`- ${d.look.cardTitle} · ${d.look.cardSubtitle} (${d.look.cardClass}, ${d.look.hp} PV, ${d.range}, raridade ${d.rarity})\n    ${d.look.rulesText.replace(/\n/g, '\n    ')}`));
