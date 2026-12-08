/* Gera cartas/personagens-2.json: o segundo lote de personagens (28 cartas), no formato que o Editor importa
   (Editor de Cartas → Importar .json). Usa as peças novas das habilidades: ações na hora (banir, devolver, drenar,
   tirar efeitos, trocar a vida…), custo no suporte, "ignora defesa" e o efeito Provocando.
   As regras vêm do próprio jogo (js/data.js e js/cards-core.js), então o arquivo sai já conferido.
   O número na coleção fica 0: o Editor dá o próximo número livre ao salvar.
   Rode com:  node tools/gen-cartas-personagens-2.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(read('js/data.js') + '\n' + read('js/cards-core.js') + '\n;this.__ = { normalizeDef, customToCard, newAbility, ACTIONS, STATUS, actFits };', ctx);
const { normalizeDef, customToCard, newAbility, ACTIONS, STATUS, actFits } = ctx.__;

const COL = 'Coleção Principal';
const INK = { fogo: 'ruby', ar: 'sapphire', eletricidade: 'amber', agua: '#1f3a8a', planta: 'emerald', terra: '#7a4a24', vazio: 'amethyst' };
const ELEM = { Fogo: 'fogo', Ar: 'ar', 'Eletricidade': 'eletricidade', 'Água': 'agua', Planta: 'planta', Terra: 'terra', Vazio: 'vazio' };
// atk(nome, grau, dano, área, extras) · sup(nome, grau, área, extras) · grau = nível (recarga: 1 todo turno, 2 a cada 2, 3 a cada 3)
// extras: hit/hitT/hitN (efeito no alvo) · self/selfT (em si mesmo) · pierce (ignora defesa) · act/actN (ação na hora)
//         aid/aidT (efeito nos aliados) · bane/baneT (custo: efeito negativo nos mesmos aliados) · mend (cura)
const atk = (name, lvl, dmg, area, x = {}) => ({ ...newAbility(), name, kind: 'attack', lvl, dmg, area, ...x });
const sup = (name, lvl, area, x = {}) => ({ ...newAbility(), name, kind: 'support', lvl, dmg: 0, area, ...x });
const pas = (k, n) => ({ k, n, name: '' });
const M = 'melee', R = 'ranged';

// [nome, título, raça, classe, elemento, PV, alcance, raridade, habilidades, passivas]
const LISTA = [
  // ---------- Arcanos ----------
  ['Paladino Rúnico', 'Guardião Juramentado', 'Arcanos', 'Vanguarda', 'Terra', 55, M, 2, [
    atk('Golpe do Juramento', 1, 3, 'single', { self: 'provocando', selfT: 1 }),
    sup('Égide Rúnica', 2, 'single', { aid: 'protegido', aidT: 1 })], [pas('couraca', 2)]],
  ['Relojoeiro Arcano', 'Mestre das Engrenagens', 'Arcanos', 'Artífices', 'Eletricidade', 49, R, 2, [
    atk('Faísca Calibrada', 1, 3, 'single', { pierce: true }),
    sup('Engrenagem Acelerada', 2, 'single', { aid: 'furia', aidT: 1, act: 'energia' })]],
  ['Arqueira Lunar', 'Caçadora da Lua', 'Arcanos', 'Atiradores', 'Ar', 48, R, 1, [
    atk('Flecha de Luar', 1, 3, 'single', { pierce: true })]],
  ['Feiticeira do Vazio', 'Banidora de Mundos', 'Arcanos', 'Conjuradores', 'Vazio', 47, R, 3, [
    atk('Toque do Vazio', 1, 2, 'single', { act: 'dissipar' }),
    atk('Exílio Astral', 3, 2, 'single', { act: 'banir' })]],
  // ---------- Abissais ----------
  ['Súcubo', 'Encantadora Infernal', 'Abissais', 'Canalizadores', 'Fogo', 52, R, 2, [
    atk('Beijo Ardente', 1, 4, 'single', { act: 'drenar' }),
    atk('Encanto Profano', 2, 3, 'single', { hit: 'isolado', hitT: 1 })]],
  ['Sacerdote Sombrio', 'Culto da Noite', 'Abissais', 'Suporte', 'Vazio', 49, R, 2, [
    sup('Pacto de Sangue', 1, 'single', { mend: 10, bane: 'exposto', baneT: 1 }),
    sup('Véu das Sombras', 3, 'single', { aid: 'oculto', aidT: 1 })]],
  ['Golem de Ossos', 'Construto Profano', 'Abissais', 'Artífices', 'Terra', 56, M, 1, [
    atk('Punho de Osso', 1, 3, 'single')], [pas('couraca', 2)]],
  ['Banshee', 'Arauto do Lamento', 'Abissais', 'Conjuradores', 'Ar', 47, R, 2, [
    atk('Lamento', 2, 2, 'front', { hit: 'fraco', hitT: 1 }),
    atk('Grito do Além', 3, 3, 'single', { act: 'devolver' })]],
  // ---------- Elementares ----------
  ['Djinn', 'Senhor dos Ventos', 'Elementares', 'Conjuradores', 'Ar', 50, R, 3, [
    atk('Rajada', 1, 2, 'line'),
    atk('Redemoinho', 2, 2, 'single', { act: 'devolver' }),
    sup('Desejo Concedido', 3, 'single', { mend: 10, act: 'recarregar' })]],
  ['Fogo-Fátuo', 'Luz Traiçoeira', 'Elementares', 'Furtivos', 'Fogo', 45, M, 1, [
    atk('Chama Errante', 2, 2, 'single', { hit: 'queimado', hitT: 2, self: 'oculto', selfT: 1 })]],
  ['Golem de Lava', 'Muralha Viva', 'Elementares', 'Atiradores', 'Fogo', 54, R, 2, [
    atk('Cuspe de Magma', 1, 3, 'single', { hit: 'queimado', hitT: 1 })], [pas('espinhos', 1)]],
  ['Elemental da Tempestade', 'Fúria do Céu', 'Elementares', 'Canalizadores', 'Eletricidade', 49, R, 3, [
    atk('Raio Encadeado', 1, 3, 'line'),
    atk('Tempestade Elétrica', 3, 2, 'front', { hit: 'atordoado', hitT: 1 })]],
  // ---------- Titânicos ----------
  ['Ciclope', 'Vigia da Montanha', 'Titânicos', 'Canalizadores', 'Terra', 56, M, 2, [
    atk('Pisão', 1, 2, 'front'),
    atk('Olho Fulminante', 2, 3, 'single', { pierce: true })]],
  ['Gigante Gentil', 'Pastor das Colinas', 'Titânicos', 'Suporte', 'Planta', 56, M, 2, [
    atk('Empurrão', 1, 2, 'single', { self: 'provocando', selfT: 1 }),
    sup('Abraço Protetor', 2, 'single', { mend: 5, aid: 'escudo', aidT: 2 })]],
  ['Kraken', 'Terror das Profundezas', 'Titânicos', 'Furtivos', 'Água', 56, M, 3, [
    atk('Tentáculo', 1, 3, 'line', { hit: 'molhado', hitT: 2 }),
    atk('Arrastar ao Abismo', 3, 3, 'single', { act: 'banir' })], [pas('couraca', 1)]],
  ['Behemoth', 'Fera Primordial', 'Titânicos', 'Vanguarda', 'Vazio', 58, M, 2, [
    atk('Chifrada', 1, 3, 'single'),
    atk('Investida Devastadora', 2, 5, 'single', { hit: 'atordoado', hitT: 1 })], [pas('couraca', 2)]],
  // ---------- Bestiais ----------
  ['Kitsune', 'Raposa de Nove Caudas', 'Bestiais', 'Conjuradores', 'Fogo', 47, R, 3, [
    atk('Fogo de Raposa', 1, 2, 'single', { hit: 'queimado', hitT: 1 }),
    sup('Ilusão', 3, 'single', { aid: 'oculto', aidT: 1 }),
    atk('Nove Caudas', 3, 1, 'front', { hit: 'queimado', hitT: 2 })]],
  ['Homem-Rato', 'Sabotador dos Esgotos', 'Bestiais', 'Artífices', 'Vazio', 46, M, 1, [
    atk('Mordida Pestilenta', 1, 2, 'single', { hit: 'veneno', hitT: 3 })]],
  ['Centauro', 'Xamã das Planícies', 'Bestiais', 'Canalizadores', 'Planta', 52, R, 2, [
    atk('Lança de Vinhas', 1, 3, 'single', { hit: 'fraco', hitT: 1 }),
    sup('Canto da Planície', 2, 'all', { mend: 5, act: 'limpar' })]],
  ['Harpia', 'Ladra dos Céus', 'Bestiais', 'Atiradores', 'Ar', 47, R, 1, [
    atk('Rasante', 1, 3, 'single', { act: 'dissipar' })]],
  // ---------- Fauna ----------
  ['Serpente Coral', 'Veneno Vivo', 'Fauna', 'Canalizadores', 'Planta', 46, M, 1, [
    atk('Picada', 1, 2, 'single', { hit: 'veneno', hitT: 2, hitN: 5 })]],
  ['Coruja', 'Sábia da Noite', 'Fauna', 'Conjuradores', 'Vazio', 46, R, 2, [
    atk('Pio Profético', 1, 2, 'single', { act: 'comprar', actN: 1 }),
    sup('Vigília', 2, 'single', { act: 'recarregar' })]],
  ['Castor', 'Construtor do Rio', 'Fauna', 'Artífices', 'Água', 51, M, 1, [
    sup('Barragem', 2, 'single', { aid: 'protegido', aidT: 1 })]],
  ['Escorpião Gigante', 'Sentinela do Deserto', 'Fauna', 'Vanguarda', 'Terra', 53, M, 2, [
    atk('Ferrão', 1, 3, 'single', { hit: 'veneno', hitT: 2 }),
    atk('Pinça Esmagadora', 2, 5, 'single', { pierce: true })]],
  // ---------- Terrenos ----------
  ['Bardo', 'Menestrel Errante', 'Terrenos', 'Suporte', 'Ar', 48, R, 2, [
    sup('Balada Inspiradora', 2, 'all', { aid: 'furia', aidT: 1 }),
    atk('Canção de Ninar', 2, 0, 'single', { hit: 'atordoado', hitT: 1 })]],
  ['Caçadora de Recompensas', 'Mira Certeira', 'Terrenos', 'Atiradores', 'Fogo', 49, R, 1, [
    atk('Tiro Perfurante', 2, 5, 'single', { pierce: true })]],
  ['Monge', 'Punho Sereno', 'Terrenos', 'Canalizadores', 'Água', 50, M, 2, [
    atk('Sequência de Golpes', 1, 3, 'single'),
    sup('Meditação', 2, 'single', { mend: 12, act: 'limpar' })]],
  ['Alquimista Louco', 'Químico Imprevisível', 'Terrenos', 'Conjuradores', 'Eletricidade', 47, R, 3, [
    atk('Frasco Instável', 1, 4, 'single', { coin: true }),
    atk('Explosão Química', 2, 3, 'front', { hit: 'veneno', hitT: 1 }),
    atk('Transmutação', 3, 0, 'single', { act: 'trocar' })]],
];

// código aceito pelo servidor: "u_" + 4 a 40 letras minúsculas ou números, sem "_" (igual ao cleanCardId de js/custom.js)
const slug = s => { let x = s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 40); while (x.length < 4) x += '0'; return x; };
const now = new Date().toISOString();
const ids = new Set(require('../cartas/personagens-1.json').cards.map(d => d.id));
const cards = LISTA.map(([nome, titulo, raca, classe, elem, pv, range, rarity, abil, pass = []]) => {
  abil.forEach(a => {   // confere se a ação e o efeito existem e cabem nesta habilidade
    if (a.act && !actFits(a.act, a.kind, a.area, false)) throw new Error(`${nome} · ${a.name}: a ação ${a.act} não cabe aqui`);
    ['hit', 'self', 'aid', 'bane'].forEach(f => { if (a[f] && !STATUS[a[f]]) throw new Error(`${nome} · ${a.name}: efeito ${a[f]} não existe`); });
  });
  const d = normalizeDef({
    id: 'u_' + slug(nome), kind: 'criatura', collection: COL, num: 0, range, pack: 'todos', rarity,
    effect: 'draw', review: true, updatedAt: now, abil, pass,
    look: { activeInks: [INK[ELEM[elem]]], cardTitle: nome.toUpperCase(), cardSubtitle: titulo, cardClass: `${raca} • ${classe} • ${elem}`,
      hp: String(pv), flavorText: '', chkFlavor: false, artistName: '', chkArtist: false, layout: 'full', nameStyle: 'glass' },
  });
  if (ids.has(d.id)) throw new Error(`${nome}: o código ${d.id} já existe no primeiro lote`);
  ids.add(d.id);
  const g = customToCard(d);   // confere se o jogo entende a carta
  if (!g.race || !g.cls || g.type !== ELEM[elem]) throw new Error(`${nome}: Raça, Classe ou Elemento não reconhecido`);
  if (g.attacks.length !== abil.length) throw new Error(`${nome}: alguma habilidade não foi entendida`);
  return d;
});

const out = path.join(__dirname, '..', 'cartas', 'personagens-2.json');
fs.writeFileSync(out, JSON.stringify({ app: 'OpenTCG', exportType: 'cards', version: 3, cards }, null, 2));
console.log(`${path.relative(process.cwd(), out)}: ${cards.length} cartas`);
cards.forEach(d => console.log(`- ${d.look.cardTitle} · ${d.look.cardSubtitle} (${d.look.cardClass}, ${d.look.hp} PV, ${d.range}, raridade ${d.rarity})\n    ${d.look.rulesText.replace(/\n/g, '\n    ')}`));
