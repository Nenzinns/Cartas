// @ts-nocheck
// GERADO por supabase/build-function.js a partir de js/data.js, js/cards-core.js, js/engine.js e supabase/function-handler.js.
// Não edite à mão: mude os arquivos do jogo e gere de novo. (tamanho das regras: 63568)
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

// ===== js/data.js =====
/* =========================================================
   DADOS DO PROTÓTIPO
   Para usar a arte das suas cartas, preencha o campo `img`
   de cada carta com o caminho da imagem, ex.: img:'cartas/brasinho.png'
   Quando `img` está vazio, a carta aparece como retângulo preto.
   ========================================================= */

/* Elementos (a ordem é a do ciclo de afinidades, ver AFFINITY abaixo).
   `neutro` fica fora do ciclo: só aparece em cartas do editor cujo elemento não foi reconhecido. */
const TYPES = {
  fogo:         { n:'Fogo',         c:'#f0643a', p:'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z' },
  ar:           { n:'Ar',           c:'#7fcfe0', p:'M3 4h18v2.6H3zM5 9h14v2.6H5zM8 14h10v2.6H8zM10 19h6v2.6h-6z' },
  eletricidade: { n:'Eletricidade', c:'#f2c230', p:'M13 2L4 14h7l-1 8 9-12h-7z' },
  agua:         { n:'Água',         c:'#3a9bef', p:'M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13z' },
  planta:       { n:'Planta',       c:'#4cbf5a', p:'M5 20C4 10 10 4 20 4c0 10-6 16-15 16z' },
  terra:        { n:'Terra',        c:'#b27a40', p:'M2 20L9 7l4 6 3-4 6 11z' },
  vazio:        { n:'Vazio',        c:'#6a4fa3', p:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10z' },
  neutro:       { n:'Neutro',       c:'#d9dce2', p:'M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.2l7.1-.6z' },
};
// nomes dos tipos antigos (saves e cartas do editor feitas antes) -> elemento novo
const TYPE_ALIAS = { raio:'eletricidade', psiquico:'ar', luta:'terra', sombra:'vazio' };
const typeKey = t => TYPES[t] ? t : TYPE_ALIAS[t] || 'neutro';

/* ---------------- Elemento, Raça e Classe ----------------
   Cada personagem tem um de cada. Nas três listas, o bônus de dano depende de quantas posições o alvo está
   depois de quem ataca (o ciclo fecha: depois do último vem o primeiro): 1 posição = +7, 2 = +6, 3 = +5,
   4 = +4, 5 = +3, 6 = +2 e o mesmo valor = +1. Nunca há penalidade nem defesa por Raça, Classe ou Elemento.
   Ex.: Fogo contra Ar: +7 · Fogo contra Vazio (6 posições depois): +2 · Fogo contra Fogo: +1.
   Quem ataca soma Elemento + Raça + Classe no dano (de +3 a +21). */
const ELEMENTS = ['fogo', 'ar', 'eletricidade', 'agua', 'planta', 'terra', 'vazio'];
const RACES = {
  arcanos:'Arcanos', abissais:'Abissais', elementares:'Elementares', titanicos:'Titânicos',
  bestiais:'Bestiais', fauna:'Fauna', terrenos:'Terrenos',
};
const CLASSES = {
  vanguarda:'Vanguarda', furtivos:'Furtivos', atiradores:'Atiradores', conjuradores:'Conjuradores',
  canalizadores:'Canalizadores', suporte:'Suporte', artifices:'Artífices',
};
const AFFINITY = [1, 7, 6, 5, 4, 3, 2]; // bônus pela distância no ciclo: [mesmo valor, 1 posição depois, 2, …, 6]
const AXES = [
  { k:'type', n:'Elemento', list: ELEMENTS,             name: k => TYPES[k].n },
  { k:'race', n:'Raça',     list: Object.keys(RACES),   name: k => RACES[k] },
  { k:'cls',  n:'Classe',   list: Object.keys(CLASSES), name: k => CLASSES[k] },
];
// +7..+1: quanto `a` ganha contra `b` numa lista em ciclo (0 quando um dos dois não está na lista)
function affinity(list, a, b) {
  const i = list.indexOf(a), j = list.indexOf(b), n = list.length;
  if (i < 0 || j < 0) return 0;
  return AFFINITY[(j - i + n) % n] || 0;
}
// bônus total de dano de `a` atacando `d` (e o detalhe de cada eixo)
function matchup(a, d) {
  const parts = AXES.map(x => ({ n: x.n, v: affinity(x.list, a[x.k], d[x.k]) }));
  return { parts, total: parts.reduce((s, p) => s + p.v, 0) };
}
// texto livre ("Arcano", "Suportes", "artifice") -> chave da lista
function axisKey(map, txt) {
  const t = String(txt || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  if (!t) return '';
  if (map[t]) return t;
  const stem = w => w.replace(/ais$/, 'al').replace(/(es|s)$/, '').replace(/e$/, ''); // Canalizadores = Canalizador
  return Object.keys(map).find(k => stem(k) === stem(t)) || '';
}

/* Contas de desenvolvedor (Editor de Cartas): definidas no servidor, na tabela `devs` (ver supabase/cards.sql). */

/* ---------------- regras da batalha (números para balancear) ---------------- */
const RULES = {
  actionsPerTurn: 1, // habilidades por turno: só 1 personagem age por turno (colocar personagens e usar itens é à vontade)
  endTurnOnAct: true, // usar a habilidade encerra o turno: primeiro colocar personagens e usar itens, por último agir
  hand: 5,          // cartas na mão inicial
  fieldMax: 6,      // limite de personagens em campo: 1 na preparação e no 1º turno, +1 a cada turno seu, até fieldMax
  turnSeconds: 30,  // partidas online: tempo de cada turno (e da preparação)
  strikesToLose: 3, // partidas online: quem deixar o tempo acabar tantas vezes seguidas perde
};

/* Efeitos de status. Negativos acabam no fim do turno de quem sofre;
   positivos acabam no início do próximo turno de quem recebeu (protegem durante o turno do oponente).
   Numa habilidade o efeito é [chave, turnos, força, chance]. `pow` é a força quando a carta não diz outra
   (sem `pow` = efeito sem número) e `lbl` o nome dela no Editor; `val` é como ela aparece no texto da carta.
   tick = PV por turno · out/inc = dano causado/recebido · freeze = as habilidades não recarregam
   spread = chance (%) sugerida de passar para um aliado vizinho · blocks = efeito que não pega (e que é apagado)
   weak = elemento que causa mais dano em quem está com o efeito */
const STATUS = {
  veneno:    { n:'Envenenado', ic:'☠', neg:true,  pow:4, tick:-1, lbl:'Dano por turno', val: n => `−${n} PV`, d:'perde PV no início de cada turno seu' },
  queimado:  { n:'Queimado',   ic:'🔥', neg:true,  pow:5, tick:-1, spread:30, lbl:'Dano por turno', val: n => `−${n} PV`, d:'perde PV no início de cada turno seu e pode passar o fogo para um aliado vizinho' },
  molhado:   { n:'Molhado',    ic:'💧', neg:true,  pow:6, blocks:'queimado', weak:'eletricidade', lbl:'Dano elétrico +', val: n => `+${n} de dano elétrico`, d:'não pega fogo (e apaga o que tiver), mas recebe mais dano de personagens de Eletricidade' },
  enlameado: { n:'Enlameado',  ic:'🟤', neg:true,  freeze:true, d:'as habilidades dele não recarregam' },
  atordoado: { n:'Atordoado',  ic:'💫', neg:true,  stun:true, d:'não pode atacar' },
  fraco:     { n:'Enfraquecido', ic:'⬇', neg:true, pow:6, out:-1, lbl:'Dano a menos', val: n => `−${n} de dano`, d:'causa menos dano' },
  exposto:   { n:'Exposto',    ic:'🎯', neg:true,  pow:6, inc:+1, lbl:'Dano a mais', val: n => `+${n} de dano recebido`, d:'recebe mais dano' },
  furia:     { n:'Fúria',      ic:'⚔', neg:false, pow:6, out:+1, lbl:'Dano a mais', val: n => `+${n} de dano`, d:'causa mais dano' },
  escudo:    { n:'Escudo',     ic:'🛡', neg:false, pow:6, inc:-1, lbl:'Dano a menos', val: n => `−${n} de dano recebido`, d:'recebe menos dano' },
  regen:     { n:'Regeneração', ic:'✚', neg:false, pow:8, tick:+1, lbl:'Cura', val: n => `+${n} PV`, d:'recupera PV no início de cada turno seu' },
};

/* Áreas das habilidades: single = alvo único, line = fila (o alvo e quem está atrás/à frente dele),
   front = todos da linha de frente, all = todos. Ataque mira o oponente; Suporte mira os seus personagens.
   none = sem alvo (só cartas antigas). */
const AREAS = {
  single: { n:'Alvo único',  cells:[1] },
  line:   { n:'Fila',        cells:[1,4] },
  front:  { n:'Linha de frente', cells:[0,1,2] },
  all:    { n:'Todos',       cells:[0,1,2,3,4,5] },
  none:   { n:'Suporte',     cells:[] },
};
/* Níveis das habilidades (cor dos quadrinhos na grade). O nível é a recarga: depois de usada, a habilidade
   volta daqui a tantos turnos do jogador (Emerald 1 = todo turno, Amber 2 = um sim, um não, Ruby 3 = a cada 3). */
const LEVELS = { 1:{ n:'Emerald', c:'#2fbf71' }, 2:{ n:'Amber', c:'#f2b51c' }, 3:{ n:'Ruby', c:'#e0435f' } };

const turns = n => n === 1 ? '1 turno' : n + ' turnos';
// "Queimado (−2 PV, 30% de espalhar, 2 turnos)"
const stText = ([k, t, n, c]) => { const s = STATUS[k];
  return `${s.n} (${[s.pow && s.val(n || s.pow), s.spread && c && `${c}% de espalhar`, turns(t)].filter(Boolean).join(', ')})`; };
/* Texto dos efeitos. A área não é escrita: a grade antes do nome já mostra os alvos (e a cor, o nível). */
function fxText(area, fx, support) {
  const t = [];
  if (support) {
    const one = area === 'single', to = one ? 'ao aliado' : 'aos aliados', of = one ? 'do aliado' : 'dos aliados';
    if (fx.coin) t.push('Jogue uma moeda: se sair coroa, não faz efeito.');
    if (fx.mend && fx.aid) t.push(`Cura ${fx.mend} e dá ${stText(fx.aid)} ${to}.`);
    else if (fx.mend) t.push(`Cura ${fx.mend} ${of}.`);
    else if (fx.aid) t.push(`Dá ${stText(fx.aid)} ${to}.`);
    return t.join(' ');
  }
  if (fx.coin) t.push('Jogue uma moeda: se sair coroa, não causa dano.');
  if (fx.hit) t.push(`Deixa ${area === 'single' ? 'o alvo' : 'os atingidos'} ${stText(fx.hit)}.`);
  if (fx.self) t.push(`Este personagem fica com ${stText(fx.self)}.`);
  if (fx.allies) t.push(`Seus personagens ficam com ${stText(fx.allies)}.`);
  if (fx.heal) t.push(`Cura ${fx.heal} deste personagem.`);
  if (fx.healAll) t.push(`Cura ${fx.healAll} de todos os seus personagens.`);
  return t.join(' ');
}
/* A(nome, nível, dano, área, efeitos) = ataque · Sp(nome, nível, área, efeitos) = suporte nos seus personagens
   (efeitos de suporte: mend = cura, aid = [efeito positivo, turnos]). O nível (1 a 3) é a recarga, ver LEVELS. */
const A  = (name, pa, dmg, area, fx, support) => ({ name, pa, dmg: support ? 0 : dmg, area, fx: fx || {}, support: !!support, text: fxText(area, fx || {}, support) });
const Sp = (name, pa, area, fx) => A(name, pa, 0, area, fx, true);
/* Dois tipos de carta: Personagens (cr) e Itens, as cartas utilizáveis (it). Ainda não existem evoluções.
   cr(id, nome, 'elemento/raça/classe', PV, alcance 'melee'|'ranged', habilidades, raridade, pacote, passivas)
   Não há mais ataque básico nem defesa própria: o personagem age só pelas habilidades. */
/* alcance sugerido pela classe (usado no Editor) */
const CLASS_RANGE = { vanguarda:'melee', furtivos:'melee', atiradores:'ranged', conjuradores:'ranged', canalizadores:'ranged', suporte:'ranged', artifices:'melee' };
const cr = (id, name, erc, hp, range, attacks, rarity, pack, passives) => {
  const [type, race, cls] = erc.split('/');
  return { id, name, kind:'criatura', type, race, cls, hp, range, attacks, rarity, pack, passives: passives || [], img: null };
};
const atksOf = c => c.kind !== 'criatura' ? [] : c.attacks;
/* Habilidades passivas: valem o tempo todo, sem gastar a ação do turno. Na carta: { k, n, name }. */
const PASSIVES = {
  couraca:  { n:'Couraça',   def:3, text: n => `Recebe ${n} de dano a menos de cada ataque.` },
  espinhos: { n:'Espinhos',  def:4, text: n => `Quem atacar este personagem recebe ${n} de dano.` },
  vigor:    { n:'Vigor',     def:4, text: n => `Recupera ${n} PV no início de cada turno seu.` },
  lider:    { n:'Liderança', def:3, text: n => `Seus outros personagens causam +${n} de dano.` },
};
const passiveText = p => (PASSIVES[p.k] || PASSIVES.couraca).text(+p.n || 0);
/* Itens (cartas utilizáveis): efeito + quantidade. O texto da carta sai do efeito. */
const ITEM_FX = {
  draw:    { n:'Comprar cartas',            def:2, text: n => `Compre ${n} ${n === 1 ? 'carta' : 'cartas'}.` },
  heal:    { n:'Curar um personagem',       def:15, text: n => `Cure ${n} de dano de um dos seus personagens.` },
  cleanse: { n:'Remover efeitos negativos',        text: () => 'Remova todos os efeitos negativos de um dos seus personagens.' },
  buff:    { n:'Mais dano neste turno',     def:6, text: n => `Durante este turno, os ataques dos seus personagens causam +${n} de dano.` },
  ready:   { n:'Recarregar habilidades',          text: () => 'As habilidades de um dos seus personagens ficam prontas para usar.' },
  seek:    { n:'Buscar personagem',                text: () => 'Coloque 1 personagem aleatório do seu baralho na sua mão.' },
};
const ITEM_LEGACY = { draw2:['draw', 2], heal50:['heal', 25], heal20:['heal', 10], buff20:['buff', 6], pa2:['ready', 0], pa:['ready', 0], cleanse:['cleanse', 0], seekBasic:['seek', 0] };
const itemText = (e, n) => (ITEM_FX[e] || ITEM_FX.draw).text(+n || 0);
const it = (id, name, effect, n, rarity) =>
  ({ id, name, kind:'item', effect, n, text: itemText(effect, n), rarity, pack:'todos', img: null });
const M = 'melee', R = 'ranged';

const CARDS = [
  // ---------- FOGO ----------
  cr('brasinho','Brasinho','fogo/elementares/canalizadores',45,R,[A('Brasa',1,2,'single')],1,'dragao'),
  cr('salamandra','Salamandra Ígnea','fogo/bestiais/canalizadores',50,R,[A('Labareda',2,3,'single',{hit:['queimado',2]})],2,'dragao'),
  cr('dragao_rubro','Dragão Rubro','fogo/titanicos/vanguarda',65,R,[A('Mordida Ardente',2,5,'single'),A('Sopro Infernal',4,5,'front',{hit:['queimado',1]})],3,'dragao'),
  cr('fenix','Fênix Cinzenta','fogo/arcanos/suporte',60,R,[A('Asa Flamejante',2,4,'single'),Sp('Renascer',3,'all',{mend:15})],4,'dragao'),
  // ---------- TERRA ----------
  cr('recruta','Recruta','terra/terrenos/vanguarda',45,M,[A('Golpe',1,2,'single')],1,'dragao'),
  cr('gladiador','Gladiador','terra/terrenos/vanguarda',55,M,[A('Investida',2,5,'single'),Sp('Grito de Guerra',1,'all',{aid:['furia',2]})],2,'dragao'),
  cr('golem','Golem de Pedra','terra/elementares/artifices',50,M,[A('Punho Rochoso',2,4,'single'),Sp('Muralha',1,'single',{aid:['escudo',2]})],2,'dragao'),
  // ---------- VAZIO ----------
  cr('ladino','Ladino','vazio/terrenos/furtivos',45,M,[A('Punhalada',1,2,'single')],1,'pacto'),
  cr('assassino','Assassino Noturno','vazio/abissais/furtivos',50,R,[A('Lâmina Envenenada',2,3,'single',{hit:['veneno',3]})],2,'pacto'),
  cr('morcego','Morcego Vampiro','vazio/fauna/furtivos',40,R,[A('Sugar Vida',1,2,'single',{heal:5})],1,'pacto'),
  cr('lich','Lich','vazio/abissais/conjuradores',65,R,[A('Toque Gélido',2,3,'single',{hit:['fraco',2]}),A('Ceifar Almas',4,3,'all')],4,'pacto'),
  // ---------- AR ----------
  cr('vidente','Vidente','ar/arcanos/suporte',45,R,[A('Visão Turva',1,1,'single',{hit:['exposto',2]})],1,'pacto'),
  cr('oraculo','Oráculo','ar/arcanos/conjuradores',50,R,[A('Pulso Mental',2,3,'line')],2,'pacto'),
  cr('arquimaga','Arquimaga','ar/arcanos/conjuradores',60,R,[A('Tempestade Astral',4,4,'all'),Sp('Barreira Arcana',2,'all',{aid:['escudo',1]})],3,'pacto'),
  cr('espectro','Espectro Astral','ar/abissais/conjuradores',60,R,[A('Esfera Etérea',2,4,'single'),A('Controle Mental',3,3,'single',{hit:['atordoado',1]})],4,'pacto'),
  // ---------- ELETRICIDADE ----------
  cr('faisca','Faísca','eletricidade/elementares/canalizadores',40,R,[A('Choque',1,2,'single')],1,'tempestade'),
  cr('lobo_tempestade','Lobo Tempestade','eletricidade/bestiais/vanguarda',50,M,[A('Presa Elétrica',2,4,'single'),A('Corrente',3,3,'line',{hit:['atordoado',1]})],2,'tempestade'),
  cr('grifo','Grifo Trovão','eletricidade/bestiais/atiradores',60,R,[A('Garra',1,3,'single'),A('Trovão',4,5,'front')],4,'tempestade'),
  // ---------- ÁGUA ----------
  cr('gota','Gota-Viva','agua/elementares/canalizadores',40,R,[A('Jato',1,2,'single')],1,'tempestade'),
  cr('serpe','Serpe das Marés','agua/fauna/vanguarda',50,M,[A('Onda',2,3,'front')],2,'tempestade'),
  cr('leviata','Leviatã','agua/titanicos/vanguarda',65,M,[A('Mordida Abissal',2,6,'single'),A('Maremoto',4,4,'all')],3,'tempestade'),
  // ---------- PLANTA ----------
  cr('broto','Broto Errante','planta/elementares/suporte',45,M,[A('Chicote',1,2,'single'),A('Esporos',1,0,'single',{hit:['veneno',2]})],1,'tempestade'),
  cr('ent','Ent Jovem','planta/titanicos/suporte',50,M,[A('Raiz Profunda',2,3,'single',{heal:10})],2,'tempestade'),
  cr('guardiao','Guardião Ancestral','planta/titanicos/vanguarda',65,M,[A('Fúria da Floresta',3,6,'line'),Sp('Bênção da Mata',2,'all',{aid:['regen',2]})],3,'tempestade'),
  // ---------- VÁRIOS ELEMENTOS ----------
  cr('corvo','Corvo Mensageiro','ar/fauna/atiradores',40,R,[A('Bicada',1,2,'single')],1,'todos'),
  cr('javali','Javali','terra/fauna/vanguarda',45,M,[A('Arremetida',2,4,'single')],1,'todos'),
  cr('mimico','Mímico','vazio/abissais/artifices',45,M,[A('Mordida Falsa',1,5,'single',{coin:true})],2,'todos'),
  // ---------- ITENS (cartas utilizáveis: podem ser usados à vontade) ----------
  it('estrategista','Estrategista','draw',2,2),
  it('curandeira','Curandeira','heal',25,2),
  it('mestre_armas','Mestre de Armas','buff',6,2),
  it('batedora','Batedora','ready',0,2),
  it('pocao','Poção','heal',10,1),
  it('antidoto','Antídoto','cleanse',0,1),
  it('pergaminho','Pergaminho de Busca','seek',0,1),
];

/* Pacotes, Batalha de Progressão, missões e economia: estes são os PADRÕES. Quando um desenvolvedor publica
   pela Área do desenvolvedor, o jogo baixa a versão do servidor (tabela `content`) e troca estas listas (applyContent).
   Pacote: price = moedas quando não há energia; cards = cartas que podem sair (vazio = as marcadas com o pacote no Editor
   + "Todos os pacotes"); active = false tira da loja sem apagar as cartas de ninguém.
   art = cartas da estampa, a 1ª na frente (até 3; vazio = símbolo do elemento); feat = destaques acima do pacote
   na tela de abrir (até 5; vazio = as mais raras). */
const PACKS = [
  { id:'dragao',     name:'Fúria do Dragão',   lines:['FÚRIA DO','DRAGÃO'],      mascot:'Dragão Rubro',    type:'fogo',     code:'A1', c1:'#ff8a3d', c2:'#b8231f', c3:'#ffd36b', price:12, cards:[], active:true },
  { id:'pacto',      name:'Pacto Sombrio',     lines:['PACTO','SOMBRIO'],        mascot:'Espectro Astral', type:'vazio',    code:'A1', c1:'#9a6bff', c2:'#33238a', c3:'#f0a6ff', price:12, cards:[], active:true },
  { id:'tempestade', name:'Tempestade Arcana', lines:['TEMPESTADE','ARCANA'],    mascot:'Grifo Trovão',    type:'eletricidade', code:'A1', c1:'#33c9dc', c2:'#2051c4', c3:'#ffe45c', price:12, cards:[], active:true },
];
// valores gerais (o servidor usa os mesmos quando nada foi publicado)
const ECONOMY = { giftGold: 6, packGold: 12, winExp: 25, loseExp: 10, pvpWinExp: 25, pvpLoseExp: 10,
  guildGoal: 50, guildGold: 20, guildMax: 20,
  event: null };   // banner de evento da tela inicial: { on, title, text, type, card, to, from, until }

const DECK_TYPES = ELEMENTS;
const DECK_NAMES = { fogo:'Baralho Chamas', ar:'Baralho Ventos', eletricidade:'Baralho Trovão', agua:'Baralho Marés', planta:'Baralho Floresta', terra:'Baralho Rocha', vazio:'Baralho Vazio' };

/* Batalha de Progressão, em ordem (cada um libera o próximo). level = nível mínimo do jogador;
   deck = cartas do oponente (vazio = baralho automático do elemento); expWin/expLose = EXP; firstGold = moedas na 1ª vitória. */
const OPP = (id, name, type, diff, boss, level = 1) => ({ id, name, type, diff, boss, level, deck: [], expWin: 25, expLose: 10, firstGold: 0 });
const OPPONENTS = [
  OPP('o1', 'Baralho Serpe',           'agua',         'Iniciante',     'serpe'),
  OPP('o2', 'Baralho Lobo Tempestade', 'eletricidade', 'Iniciante',     'lobo_tempestade'),
  OPP('o3', 'Baralho Gladiador',       'terra',        'Intermediário', 'gladiador'),
  OPP('o4', 'Baralho Guardião',        'planta',       'Intermediário', 'guardiao'),
  OPP('o5', 'Baralho Fênix',        'fogo',         'Avançado',      'fenix'),
  OPP('o6', 'Baralho Lich',         'vazio',        'Avançado',      'lich'),
  OPP('o7', 'Baralho Espectro',     'ar',           'Especialista',  'espectro'),
];

/* Missões. As diárias, semanais e mensais se renovam sozinhas (dia/semana/mês em UTC; a semana começa na segunda)
   e contam só o que foi feito no período. As conquistas valem uma vez. Moedas de ouro vêm das missões
   (e do presente diário); as batalhas dão só EXP.
   stat: packs = pacotes abertos, wonder = Escolhas Misteriosas, battles = batalhas, wins = vitórias, unique = cartas diferentes */
const MISSIONS = [
  { id:'d_pack',   tab:'dia',       title:'Abrir 1 Pacote',                      stat:'packs',   goal:1,  reward:{ gold:6 } },
  { id:'d_wonder', tab:'dia',       title:'Fazer 1 Escolha Misteriosa',          stat:'wonder',  goal:1,  reward:{ gold:4 } },
  { id:'d_battle', tab:'dia',       title:'Participar de 2 Batalhas',            stat:'battles', goal:2,  reward:{ gold:6 } },
  { id:'d_win',    tab:'dia',       title:'Vencer 1 Batalha',                    stat:'wins',    goal:1,  reward:{ gold:8 } },
  { id:'w_pack',   tab:'semana',    title:'Abrir 7 Pacotes',                     stat:'packs',   goal:7,  reward:{ gold:25 } },
  { id:'w_battle', tab:'semana',    title:'Participar de 10 Batalhas',           stat:'battles', goal:10, reward:{ gold:25 } },
  { id:'w_win',    tab:'semana',    title:'Vencer 5 Batalhas',                   stat:'wins',    goal:5,  reward:{ gold:30 } },
  { id:'m_pack',   tab:'mes',       title:'Abrir 25 Pacotes',                    stat:'packs',   goal:25, reward:{ gold:80 } },
  { id:'m_wonder', tab:'mes',       title:'Fazer 15 Escolhas Misteriosas',       stat:'wonder',  goal:15, reward:{ gold:50 } },
  { id:'m_win',    tab:'mes',       title:'Vencer 20 Batalhas',                  stat:'wins',    goal:20, reward:{ gold:100 } },
  { id:'r_pack3',  tab:'conquista', title:'Abrir 3 Pacotes',                     stat:'packs',   goal:3,  reward:{ gold:12 } },
  { id:'r_win1',   tab:'conquista', title:'Vencer 1 Batalha',                    stat:'wins',    goal:1,  reward:{ gold:12 } },
  { id:'r_win3',   tab:'conquista', title:'Vencer 3 Batalhas',                   stat:'wins',    goal:3,  reward:{ gold:24 } },
  { id:'l_pack10', tab:'conquista', title:'Abrir 10 Pacotes',                    stat:'packs',   goal:10, reward:{ gold:30 } },
  { id:'l_col10',  tab:'conquista', title:'Colecionar 10 cartas diferentes',     stat:'unique',  goal:10, reward:{ gold:12 } },
  { id:'l_col25',  tab:'conquista', title:'Colecionar 25 cartas diferentes',     stat:'unique',  goal:25, reward:{ gold:30 } },
];
// período de cada aba de missões (as conquistas não têm)
const MISSION_PERIOD = { dia: 'day', semana: 'week', mes: 'month' };
// chave do período atual em UTC (igual ao servidor): dia '2026-12-01', semana = segunda-feira, mês '2026-12'
function periodKey(per, t = new Date()) {
  const iso = d => d.toISOString().slice(0, 10);
  if (per === 'day') return iso(t);
  if (per === 'week') { const d = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate())); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return iso(d); }
  if (per === 'month') return iso(t).slice(0, 7);
  return '';
}

/* Monta um baralho de 20 cartas a partir de um tipo */
function buildDeck(type) {
  type = typeKey(type);
  const ids = [];
  CARDS.filter(c => c.kind === 'criatura' && c.type === type).forEach(c => ids.push(c.id, c.id));
  ['estrategista','pergaminho','pocao','curandeira','javali','corvo','mestre_armas','mimico','antidoto','batedora']
    .forEach(id => ids.push(id, id));
  return ids.slice(0, 20);
}

/* Conteúdo publicado pela Área do desenvolvedor: troca as listas acima mantendo os mesmos objetos */
const CONTENT_LISTS = { packs: PACKS, opponents: OPPONENTS, missions: MISSIONS };
function applyContent(key, value) {
  if (key === 'economy') { if (value && typeof value === 'object') Object.assign(ECONOMY, value); return; }
  const list = CONTENT_LISTS[key];
  if (list && Array.isArray(value)) list.splice(0, list.length, ...value);
}
// pacotes à venda (os desativados saem da loja)
const shopPacks = () => PACKS.filter(p => p.active !== false);
const packPrice = pk => Math.max(1, pk && pk.price != null ? +pk.price : ECONOMY.packGold);   // nunca de graça
// cartas que podem sair num pacote
function packPool(pk) {
  if (pk && pk.cards && pk.cards.length) return CARDS.filter(c => pk.cards.includes(c.id) && c.active !== false);
  return CARDS.filter(c => (c.pack === (pk && pk.id) || c.pack === 'todos') && c.active !== false);
}
// cartas da estampa e da fileira de destaques (as que não existem neste aparelho ficam de fora)
const PACK_ART_MAX = 3, PACK_FEAT_MAX = 5;
const packArt = pk => ((pk && pk.art) || []).filter(id => CARD[id]).slice(0, PACK_ART_MAX).map(id => CARD[id]);
function packFeat(pk) {
  const own = ((pk && pk.feat) || []).filter(id => CARD[id]).slice(0, PACK_FEAT_MAX).map(id => CARD[id]);
  return own.length ? own : packPool(pk).sort((a, b) => b.rarity - a.rarity).slice(0, PACK_FEAT_MAX);
}
// baralho do oponente da Batalha de Progressão
const oppDeck = o => (o.deck && o.deck.length ? o.deck.filter(id => typeof CARD === 'undefined' || CARD[id]) : buildDeck(o.type));


// ===== js/cards-core.js =====
/* =========================================================
   REGRAS DAS CARTAS (sem navegador)
   Como uma carta do Editor (def) vira carta do jogo: Vida, Raça • Classe • Elemento, habilidades,
   passivas e itens. Também ajusta as cartas de teste (nível = recarga). Não usa armazenamento nem tela,
   então roda igual no navegador e no servidor (supabase/functions/pvp-move).
   Depende de js/data.js. O armazenamento das cartas do Editor fica em js/custom.js.
   ========================================================= */
const nrm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/* ---------------- desenho padrão ----------------
   O desenho (`look`) guarda o que aparece na carta: a Vida (hp) fica ao lado do nome.
   `char` = personagem (mostra a Vida). */
const INK_OF_TYPE = { fogo: 'ruby', ar: 'sapphire', eletricidade: 'amber', agua: 'sapphire', planta: 'emerald', terra: 'steel', vazio: 'amethyst', neutro: 'steel' };
const LEVEL_INK = { 1: 'emerald', 2: 'amber', 3: 'ruby' };
const AREA_TAG = { single: 'alvo', line: 'coluna', front: 'fileira', all: 'todos', none: 'alvo' };
const RARITY_LOOK = { 1: 'triangle-bronze', 2: 'diamond-silver', 3: 'pentagon-gold', 4: 'hexagon-rainbow' };
function defaultLook() {
  return {
    activeInks: ['ruby'], borderStyle: 'default', cardTitle: 'NOVA CARTA', cardSubtitle: '', cardClass: '',
    char: true, hp: '50', rulesText: '', flavorText: '', artistName: '', setInfo: '',
    rarityType: RARITY_LOOK[1], artSrc: '', artZoom: 100, artX: 0, artY: 0,
    chkSubtitle: true, chkFlavor: true, chkArtist: true, chkArt: true,
  };
}
// desenhos do CardStudio e das versões anteriores -> campos atuais (o que o jogo não usa sai)
const LOOK_OLD = ['inkCost', 'loreCount', 'diceStat1', 'diceStat1Val', 'diceStat2', 'diceStat2Val', 'statMove', 'locationPlusGrid', 'cardLayout',
  'inkable', 'chkCostType', 'chkCost', 'chkLore', 'chkDice1', 'chkDice2', 'chkMove', 'chkGrid', 'chkRules', 'chkClass', 'chkTitle', 'chkSet', 'chkRarity', 'chkBorder'];
// escolhas opcionais do desenho: só são guardadas quando saem do padrão (assim as cartas já publicadas não aparecem como alteradas)
//   layout: 'full' = full art · nameStyle e textStyle: faixa do nome e fundo do texto na full art · foil: brilho ('' = o da borda)
const LOOK_OPT = { layout: ['full'], nameStyle: ['ink', 'glass'], textStyle: ['light', 'parch', 'none'],
  foil: ['none', 'holo', 'reverse', 'textured', 'confetti', 'cracked', 'prism', 'radiant', 'gallery', 'gold'] };
function normalizeLook(look) {
  const L = { ...defaultLook(), ...(look || {}) };
  if (/enchanted/.test(L.cardLayout || '')) L.layout = 'full';   // "Arte cheia" do CardStudio
  if ('inkCost' in L) L.hp = String(L.inkCost);
  if ('diceStat1Val' in L) L.act = String(L.diceStat1Val);   // ✊ antigo: só serve para converter "somar o ✊" (ver normalizeDef)
  LOOK_OLD.forEach(k => delete L[k]);
  if (!Array.isArray(L.activeInks) || !L.activeInks.length) L.activeInks = ['steel'];
  return L;
}

/* ---------------- Raça • Classe • Elemento ---------------- */
const CLASS_TYPE = [[/fire|fogo|flame|chama/i, 'fogo'], [/eletric|electric|storm|thunder|raio|trov/i, 'eletricidade'], [/water|agua|água|sea|mar\b|ocean/i, 'agua'],
  [/nature|plant|planta|forest|floresta/i, 'planta'], [/earth|terra|stone|pedra|rocha|luta/i, 'terra'], [/void|vazio|shadow|dark|sombra|trevas/i, 'vazio'],
  [/\bair\b|\bar\b|wind|vento|psychic|ps[ií]q/i, 'ar'], [/neutr/i, 'neutro']];
function parseClass(cls) {
  const clean = String(cls || '').replace(/\{[^}]*\}/g, '').trim();
  const [race = '', klass = '', elem = ''] = clean.split(/\s*[•·|\/]\s*/);
  const type = (CLASS_TYPE.find(([re]) => re.test(elem)) || CLASS_TYPE.find(([re]) => re.test(clean)) || [])[1] || 'neutro';
  return { race: race.trim(), cls: klass.trim(), elemText: elem.trim(), type,
    raceKey: axisKey(RACES, race), clsKey: axisKey(CLASSES, klass) };
}

/* ---------------- habilidades ----------------
   Cada habilidade é guardada em campos (def.abil) e o texto da carta é gerado a partir deles,
   então o que está escrito é sempre o que acontece no jogo. */
const INK_LEVEL = Object.fromEntries(Object.entries(LEVELS).map(([k, l]) => [l.n.toLowerCase(), +k]));
const FX_KEYS = ['hit', 'hitT', 'hitN', 'hitC', 'self', 'selfT', 'selfN', 'allies', 'alliesT', 'alliesN', 'heal', 'healAll', 'coin', 'aid', 'aidT', 'aidN', 'mend'];
// de cada efeito: T = turnos, N = força (0 = a padrão do efeito, STATUS.pow), C = chance de espalhar (%)
// ataque: hit (no alvo), self e heal (em quem usa) · suporte: aid (efeito positivo) e mend (cura) nos aliados da área
const noFx = () => ({ hit: '', hitT: 2, hitN: 0, hitC: 0, self: '', selfT: 1, selfN: 0, allies: '', alliesT: 1, alliesN: 0, heal: 0, healAll: 0, coin: false, aid: '', aidT: 2, aidN: 0, mend: 0 });
const newAbility = () => ({ name: 'Habilidade', kind: 'attack', lvl: 1, area: 'single', dmg: 2, ...noFx(), note: '' });
const newPassive = () => ({ k: 'couraca', n: PASSIVES.couraca.def, name: '' });
function normalizePassive(p) {
  p = { ...newPassive(), ...(p || {}) };
  if (!PASSIVES[p.k]) p.k = 'couraca';
  p.n = Math.min(30, Math.max(0, Math.round(+p.n || 0)));
  p.name = String(p.name || '').trim();
  return p;
}
// habilidades antigas "de suporte" (área sem alvo) viram Suporte com área: em si mesmo = alvo único, aliados = todos
function normalizeAbil(a) {
  a = { ...noFx(), note: '', ...a };
  if (a.area === 'none') {
    a.kind = 'support';
    a.area = a.allies || +a.healAll ? 'all' : 'single';
    if (!a.aid) { a.aid = a.allies || a.self || ''; a.aidT = a.allies ? a.alliesT : a.selfT; a.aidN = a.allies ? a.alliesN : a.selfN; }
    if (!+a.mend) a.mend = +a.healAll || +a.heal || 0;
    Object.assign(a, { self: '', allies: '', heal: 0, healAll: 0, hit: '', dmg: 0 });
  }
  if (a.kind !== 'support') a.kind = 'attack';
  if (!AREAS[a.area] || a.area === 'none') a.area = 'single';
  return a;
}
// campos do editor -> [efeito, turnos, força, chance] (o que é padrão fica de fora)
function stFx(a, f) {
  const k = a[f], s = STATUS[k] || {}, int = (v, max) => Math.min(max, Math.max(0, Math.round(+v || 0)));
  const r = [k, Math.max(1, int(a[f + 'T'], 9))], n = s.pow ? int(a[f + 'N'], 20) : 0, c = s.spread ? int(a[f + 'C'], 100) : 0;
  if (n || c) r.push(n || s.pow);
  if (c) r.push(c);
  return r;
}
function abilFx(a) {
  const fx = {};
  if (a.kind === 'support') {
    if (a.aid) fx.aid = stFx(a, 'aid');
    if (+a.mend) fx.mend = +a.mend;
    if (a.coin) fx.coin = true;
    return fx;
  }
  if (a.hit) fx.hit = stFx(a, 'hit');
  if (a.self) fx.self = stFx(a, 'self');
  if (a.allies) fx.allies = stFx(a, 'allies');
  if (+a.heal) fx.heal = +a.heal;
  if (+a.healAll) fx.healAll = +a.healAll;
  if (a.coin) fx.coin = true;
  return fx;
}
// efeitos do jogo ({hit:[…]}) -> campos do editor
const flatFx = fx => ({ ...noFx(), hit: fx.hit ? fx.hit[0] : '', hitT: fx.hit ? fx.hit[1] : 2, hitN: (fx.hit && fx.hit[2]) || 0, hitC: (fx.hit && fx.hit[3]) || 0, self: fx.self ? fx.self[0] : '', selfT: fx.self ? fx.self[1] : 1, selfN: (fx.self && fx.self[2]) || 0,
  allies: fx.allies ? fx.allies[0] : '', alliesT: fx.allies ? fx.allies[1] : 1, alliesN: (fx.allies && fx.allies[2]) || 0, heal: fx.heal || 0, healAll: fx.healAll || 0, coin: !!fx.coin,
  aid: fx.aid ? fx.aid[0] : '', aidT: fx.aid ? fx.aid[1] : 2, aidN: (fx.aid && fx.aid[2]) || 0, mend: fx.mend || 0 });
// habilidade de uma carta do jogo -> campos do editor
const abilFromAtk = a => normalizeAbil({ name: a.name, kind: a.support ? 'support' : 'attack', lvl: a.lvl, area: a.area, dmg: a.dmg, ...flatFx(a.fx), note: '' });
// linha do texto da carta: "[{alvo emerald}Nome] 2 de dano. Deixa o alvo Queimado (2 turnos)."
function abilityLine(a) {
  const ink = LEVEL_INK[a.lvl] || 'emerald', dmg = +a.dmg || 0, parts = [], sup = a.kind === 'support';
  const tag = a.area === 'none' ? `{${ink}}` : `{${AREA_TAG[a.area] || 'alvo'} ${ink}}`;
  if (!sup && a.area !== 'none' && dmg) parts.push(`${dmg} de dano.`);
  const t = fxText(a.area, abilFx(a), sup); if (t) parts.push(t);
  if (String(a.note || '').trim()) parts.push(String(a.note).trim());
  return `[${tag}${String(a.name || 'Habilidade').trim() || 'Habilidade'}] ${parts.join(' ')}`.trim();
}
// linha de uma passiva: "[{passiva}Couraça] Recebe 3 de dano a menos de cada ataque."
const passiveLine = p => `[{passiva}${p.name || (PASSIVES[p.k] || PASSIVES.couraca).n}] ${passiveText(p)}`;
// só para cartas antigas, que tinham as habilidades escritas à mão: "[{alvo emerald}Nome] 6 de dano…"
function parseAbility(line) {
  const m = line.match(/^\s*\[\{\s*([^\s}]*)\s*([^}]*)\}\s*([^\]]*)\]\s*(.*)$/) || line.match(/^\s*\[([^\]]*)\]\s*(.*)$/);
  if (!m) return null;
  const [tag, color, name, text] = m.length === 5 ? [m[1], m[2], m[3], m[4]] : ['', '', m[1], m[2]];
  const t = nrm(text), tg = nrm(tag), a = { name: name.trim(), ...noFx(), note: '' };
  a.area = /colun|fila/.test(tg) ? 'line' : /fileir|linha|frente/.test(tg) ? 'front' : /todos|tudo|area/.test(tg) ? 'all' : 'single';
  const dm = t.match(/(\+\s*)?(\d+)\s*(de\s*)?dano/);
  a.dmg = dm ? +dm[2] : 0;
  a.plus = !!(dm && dm[1]);
  a.lvl = INK_LEVEL[nrm(color)] || INK_LEVEL[tg] || 1;
  if (/chama|queim/.test(t)) a.hit = 'queimado';
  else if (/venen/.test(t)) a.hit = 'veneno';
  else if (/atordo|paralis/.test(t)) { a.hit = 'atordoado'; a.hitT = 1; }
  else if (/enfraquec/.test(t)) a.hit = 'fraco';
  else if (/expost|vulner/.test(t)) a.hit = 'exposto';
  if (/recupera|cura/.test(t)) { const hv = +((t.match(/(\d+)\s*(de\s*)?(pv|vida)/) || [])[1] || 2); if (/todos|aliad/.test(t)) a.healAll = hv; else a.heal = hv; }
  if (/bloqueia|escudo|protege|defesa/.test(t)) { if (a.area === 'single' && !/aliad|todos/.test(t)) a.self = 'escudo'; else a.allies = 'escudo'; }
  if (/furia|fortalec/.test(t)) a.self = 'furia';
  if (/regener/.test(t)) a.allies = 'regen';
  if (/moeda/.test(t)) a.coin = true;
  if (!a.dmg && !a.plus && !a.hit) a.area = 'none';
  return a;
}

/* ---------------- carta do editor (def) ----------------
   def = { id, kind: 'criatura'|'item', look, abil: [...], pass: [...], effect, effN, range, rarity, pack, collection }
   v5 = Vida em torno de 50, sem PA, punhos, Ações e carta ex (as versões 2 a 4 são convertidas abaixo). */
// força padrão dos efeitos até a v4 (para converter a força escrita nas cartas antigas)
const OLD_POW = { veneno: 1, queimado: 2, molhado: 2, fraco: 2, exposto: 2, furia: 2, escudo: 2, regen: 2 };
function upgradeV5(d) {
  const L = d.look, act = Math.max(0, parseInt(L.act) || 0);
  L.hp = String(Math.max(1, parseInt(L.hp) || 1) * 5);
  const pw = (a, f) => { const k = a[f]; if (+a[f + 'N'] && OLD_POW[k] && STATUS[k] && STATUS[k].pow) a[f + 'N'] = Math.round(+a[f + 'N'] * STATUS[k].pow / OLD_POW[k]); };
  d.abil.forEach(a => {
    if (a.plus) a.dmg = (+a.dmg || 0) + act;   // "somar o ✊": o ✊ da carta entra no dano
    ['mend', 'heal', 'healAll'].forEach(k => { if (+a[k]) a[k] = +a[k] * 5; });
    ['hit', 'self', 'allies', 'aid'].forEach(f => pw(a, f));
  });
  if (d.effect === 'heal') d.effN = (+d.effN || 0) * 5;
  if (d.effect === 'buff') d.effN = (+d.effN || 0) * 3;
}
function normalizeDef(d) {
  const upgrade = typeof d.v === 'number' && d.v >= 2 && d.v < 5;
  d.look = normalizeLook(d.look);
  d.kind = d.kind === 'item' || d.kind === 'apoiador' ? 'item' : 'criatura';
  // Elemento/Raça/Classe que antes eram escolhidos fora do texto passam para o texto da carta
  if (d.elem || d.raceK || d.clsK) {
    const parts = String(d.look.cardClass || '').split(/\s*•\s*/); while (parts.length < 3) parts.push('');
    if (RACES[d.raceK]) parts[0] = RACES[d.raceK];
    if (d.clsK === 'elementais') d.clsK = 'canalizadores';
    if (CLASSES[d.clsK]) parts[1] = CLASSES[d.clsK];
    if (d.elem && TYPES[typeKey(d.elem)]) parts[2] = TYPES[typeKey(d.elem)].n;
    d.look.cardClass = parts.join(' • ');
  }
  delete d.elem; delete d.raceK; delete d.clsK;
  if (!Array.isArray(d.abil)) d.abil = String(d.look.rulesText || '').split(/\n+/).map(parseAbility).filter(Boolean).map(a => {
    const o = d.fx && d.fx[nrm(a.name)];
    return o ? { ...a, ...Object.fromEntries(FX_KEYS.filter(k => k in o).map(k => [k, o[k]])) } : a;
  });
  delete d.fx;
  d.abil = d.abil.map(normalizeAbil);
  if (upgrade) upgradeV5(d);
  d.abil.forEach(a => delete a.plus);
  ['acts', 'act', 'react'].forEach(k => delete d.look[k]);
  d.pass = (Array.isArray(d.pass) ? d.pass : []).map(normalizePassive);
  delete d.ex;
  const old = ITEM_LEGACY[d.effect]; if (old) { d.effect = old[0]; d.effN = old[1]; }
  if (!ITEM_FX[d.effect]) d.effect = 'draw';
  if (d.effN == null || d.effN === '') d.effN = ITEM_FX[d.effect].def || 0;
  d.rarity = Math.min(4, Math.max(1, +d.rarity || 1));
  d.range = d.range === 'melee' ? 'melee' : 'ranged';
  d.pack = d.pack || 'todos';
  d.v = 5;
  return syncLook(d);
}
// o que o desenho mostra e vem de outro lugar: texto das regras, raridade e se é personagem
function syncLook(d) {
  const L = d.look, cr = d.kind === 'criatura';
  L.char = cr;
  Object.keys(LOOK_OPT).forEach(k => { if (!LOOK_OPT[k].includes(L[k])) delete L[k]; });
  // a classe Elementais virou Canalizadores: cartas do Editor feitas antes trocam o texto sozinhas
  L.cardClass = String(L.cardClass || '').replace(/^([^•]*•\s*)elementa(?:is|l)(?=\s*(?:•|$))/i, '$1Canalizadores');
  L.rulesText = cr ? [...(d.pass || []).map(passiveLine), ...d.abil.map(abilityLine)].join('\n') : itemText(d.effect, d.effN);
  L.rarityType = RARITY_LOOK[d.rarity] || RARITY_LOOK[1];
  return d;
}
// numeração automática dentro da coleção: "003/012 • PT • A1"
// tudo o que o jogo precisa saber de uma carta
function cardInfo(d) {
  const L = d.look, pc = parseClass(L.cardClass);
  return {
    name: String(L.cardTitle || 'Sem nome').trim() || 'Sem nome',
    hp: Math.max(1, parseInt(L.hp) || 1),
    race: pc.raceKey, cls: pc.clsKey, type: pc.type, abilities: d.abil || [], passives: d.pass || [],
  };
}

/* ---------------- carta do jogo ---------------- */
function customToCard(d) {
  const I = cardInfo(d), cr = d.kind === 'criatura';
  // numeração: no navegador vem da posição na coleção (setInfoOf em js/custom.js); no servidor, a gravada na carta
  const studio = { ...d.look, cardClass: cr ? d.look.cardClass : 'Utilizável', setInfo: typeof setInfoOf === 'function' ? setInfoOf(d) : (d.look.setInfo || '') };
  const base = { id: d.id, name: I.name, rarity: +d.rarity || 1, pack: d.pack || 'todos', img: null, custom: !BASE_CARDS[d.id], studio, studioOv: null };
  if (!cr) return { ...base, kind: 'item', effect: d.effect, n: +d.effN || 0, text: itemText(d.effect, d.effN) };
  return { ...base, kind: 'criatura', type: I.type,
    hp: I.hp, range: d.range === 'melee' ? 'melee' : 'ranged', weak: null, race: I.race, cls: I.cls,
    passives: I.passives.map(p => ({ k: p.k, n: +p.n || 0, name: p.name || PASSIVES[p.k].n })),
    attacks: I.abilities.map(a => {
      // o nível da habilidade (cor) é a sua recarga
      const sup = a.kind === 'support', area = AREAS[a.area] ? a.area : 'single';
      const dmg = sup || area === 'none' ? 0 : Math.max(0, +a.dmg || 0);
      return { ...A(a.name || 'Habilidade', a.lvl, dmg, area, abilFx(a), sup), lvl: a.lvl };
    }) };
}


/* ---------------- cartas de teste no modelo do Editor ----------------
   As cartas de data.js ganham o mesmo desenho das cartas do Editor.
   Como no Editor, o nível de cada habilidade (tinta) é a recarga: Emerald 1, Amber 2, Ruby 3. */
function lookFromCard(c, num, total) {
  const cr = c.kind === 'criatura', pack = PACKS.find(p => p.id === c.pack);
  return { ...defaultLook(),
    activeInks: [cr ? INK_OF_TYPE[c.type] || 'steel' : 'steel'], borderStyle: 'default',
    cardTitle: c.name, cardSubtitle: cr ? 'Personagem' : 'Item',
    cardClass: cr ? [RACES[c.race], CLASSES[c.cls], TYPES[c.type].n].join(' • ') : 'Utilizável',
    char: cr, hp: String(c.hp || ''),
    rulesText: cr ? [...(c.passives || []).map(passiveLine), ...c.attacks.map(a => abilityLine(abilFromAtk(a)))].join('\n') : c.text,
    setInfo: `${String(num).padStart(3, '0')}/${total} • PT • ${pack ? pack.code : 'A1'}`,
    rarityType: RARITY_LOOK[c.rarity] || RARITY_LOOK[1], chkFlavor: false, chkArtist: false };
}
CARDS.forEach((c, i, all) => {
  if (c.kind === 'criatura') c.attacks.forEach(a => { a.lvl = Math.min(3, Math.max(1, a.pa)); a.pa = a.lvl; });
  c.studio = lookFromCard(c, i + 1, all.length); c.studioOv = null;
});
// as cartas originais como vieram de data.js (uma versão publicada pelo Editor troca a de CARDS, não esta)
const BASE_CARDS = Object.fromEntries(CARDS.map(c => [c.id, c]));



// ===== js/engine.js =====
/* =========================================================
   MOTOR DA BATALHA — só as regras, sem tela
   - O estado da partida (`g`) é um objeto simples (dá para guardar em JSON e mandar pela rede).
   - Cada jogada é uma função E.xxx(g, …) que confere se é válida, muda o estado e devolve uma
     lista de acontecimentos (events) para a tela animar. Jogada inválida: { ok: false, why }.
   - Os sorteios usam uma semente guardada no estado: a mesma partida com as mesmas jogadas dá
     sempre o mesmo resultado (no seu aparelho, no do oponente e no servidor).
   Depende só de js/data.js (RULES, STATUS, PASSIVES, matchup, atksOf…). Funciona no navegador e no Node.
   Campo de cada lado: índices 0-2 = linha de frente, 3-5 = linha de trás (índice % 3 = a fila).
   Por turno o jogador coloca personagens e usa itens à vontade, mas só 1 personagem age (RULES.actionsPerTurn
   habilidades) e, com RULES.endTurnOnAct, agir encerra o turno. Depois de usada, a habilidade recarrega por tantos turnos do jogador quanto o seu nível (x.cd).
   ========================================================= */
const E = (() => {
  /* ---------------- cartas ---------------- */
  // de onde vêm as cartas pelo id (no navegador, o mapa CARD de js/app.js)
  let cardOf = id => (typeof CARD !== 'undefined' ? CARD[id] : null);
  const setCards = fn => { cardOf = fn; };
  const C = x => cardOf(x.id);

  /* ---------------- sorteio com semente (mulberry32) ---------------- */
  function rand(g) {
    let t = (g.rng = (g.rng + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(g, a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(g) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const newSeed = () => (Math.random() * 4294967296) >>> 0;

  /* ---------------- consultas ---------------- */
  const other = w => (w === 'me' ? 'op' : 'me');
  const side = (g, w) => g[w];
  const occupied = s => s.field.map((x, i) => (x ? i : -1)).filter(i => i >= 0);
  const frontRow = s => ([0, 1, 2].some(i => s.field[i]) ? [0, 1, 2] : [3, 4, 5]);
  const hpLeft = x => C(x).hp - x.dmg;
  const hasSt = (x, k) => !!(x.st[k] > 0);
  // força do efeito k em x (0 = não tem) e a soma com sinal de um campo ('out' ou 'inc') de todos os efeitos
  const stPow = (x, k) => (hasSt(x, k) ? (x.sv && x.sv[k] && x.sv[k].n) || STATUS[k].pow || 0 : 0);
  const modOf = (x, f) => Object.keys(x.st).reduce((v, k) => v + (STATUS[k][f] || 0) * stPow(x, k), 0);
  // dano a mais por causa do elemento de quem ataca (Molhado: Eletricidade)
  const weakMod = (aCard, d) => Object.keys(d.st).reduce((v, k) => v + (STATUS[k].weak === aCard.type ? stPow(d, k) : 0), 0);
  // o efeito k não pega em x agora? (Molhado: Queimado)
  const immune = (x, k) => Object.keys(x.st).some(j => hasSt(x, j) && STATUS[j].blocks === k);
  // soma das passivas k da carta de x (Couraça, Espinhos, Vigor, Liderança)
  const pasOf = (x, k) => ((C(x) && C(x).passives) || []).reduce((v, p) => v + (p.k === k ? +p.n || 0 : 0), 0);
  // turnos que faltam para a habilidade ai de x recarregar (0 = pronta)
  const cdOf = (x, ai) => (x.cd && x.cd[ai]) || 0;
  const lvlOf = atk => Math.min(3, Math.max(1, +atk.lvl || +atk.pa || 1));
  // espaços vizinhos: os lados na mesma linha e quem está à frente/atrás
  const neighbors = i => [i % 3 > 0 ? i - 1 : -1, i % 3 < 2 ? i + 1 : -1, i < 3 ? i + 3 : i - 3].filter(j => j >= 0);
  const negOf = x => Object.keys(x.st).filter(k => STATUS[k].neg);
  const isChar = x => !!C(x) && C(x).kind === 'criatura';
  // quantos personagens o jogador pode ter em campo agora: 1 na preparação e no 1º turno dele, +1 a cada turno, até RULES.fieldMax
  const fieldLimit = (g, who) => Math.min(RULES.fieldMax || 6, Math.max(1, g[who].turns));
  const canPlaceMore = (g, who) => g[who].field.includes(null) && occupied(g[who]).length < fieldLimit(g, who);
  const atkOf = (x, ai) => atksOf(C(x))[ai];
  // lado que a habilidade mira: ataque = oponente, suporte = os seus personagens
  const aimSide = (g, who, atk) => (atk.support ? g[who] : g[other(who)]);
  // espaços que o jogador pode tocar como alvo (null = sem escolha)
  function clickTargets(g, who, idx, ai) {
    const a = g[who].field[idx]; if (!a) return [];
    const atk = atkOf(a, ai), o = aimSide(g, who, atk);
    if (atk.area !== 'single' && atk.area !== 'line') return null;
    const pool = C(a).range === 'melee' && !atk.support ? frontRow(o) : [0, 1, 2, 3, 4, 5];
    return pool.filter(i => o.field[i]);
  }
  // quem é atingido de fato (no lado `o`, a partir do alvo t)
  function hitsFor(atk, o, t) {
    if (atk.area === 'single') return t == null ? [] : [t];
    if (atk.area === 'line') return t == null ? [] : [t % 3, (t % 3) + 3].filter(i => o.field[i]);
    if (atk.area === 'front') return frontRow(o).filter(i => o.field[i]);
    if (atk.area === 'all') return occupied(o);
    return [];
  }
  // Liderança dos outros personagens do lado de quem ataca
  const leadOf = (s, a) => occupied(s).reduce((v, i) => v + (s.field[i] !== a ? pasOf(s.field[i], 'lider') : 0), 0);
  function calcDmg(g, who, a, atk, d) {
    if (!atk.dmg) return 0;
    let v = atk.dmg + g[who].buff + modOf(a, 'out') + modOf(d, 'inc') + weakMod(C(a), d) + leadOf(g[who], a);
    v += matchup(C(a), C(d)).total;     // Elemento + Raça + Classe (+1 a +7 cada)
    v -= pasOf(d, 'couraca');            // passiva Couraça
    return Math.max(0, v);
  }
  // por que essa habilidade não pode ser usada agora ('' = pode)
  function whyNot(g, who, idx, ai) {
    const s = g[who], a = s.field[idx]; if (!a) return 'Sem personagem';
    const atk = atkOf(a, ai); if (!atk) return 'Habilidade inexistente';
    if (g.phase !== 'main' || g.cur !== who) return 'Não é o seu turno';
    if (s.acted && s.acted !== a.uid) return 'Outro personagem já agiu neste turno';
    if ((s.acts || 0) >= (RULES.actionsPerTurn || 1)) return 'Já agiu neste turno';
    if ((a.used || []).includes(ai)) return 'Já usada neste turno';
    const cd = cdOf(a, ai); if (cd > 0) return `Recarregando (${cd === 1 ? '1 turno' : cd + ' turnos'})`;
    if (hasSt(a, 'atordoado')) return 'Atordoado';
    if (atk.area !== 'none' && !atk.support && !occupied(g[other(who)]).length) return 'Sem alvos';
    const ct = clickTargets(g, who, idx, ai);
    if (ct && !ct.length) return 'Sem alvos ao alcance';
    return '';
  }
  const canAttack = (g, who, idx, ai) => !whyNot(g, who, idx, ai);
  // dano de uma carta em outra, sem partida (para o Editor): habilidade + afinidade − Couraça
  const previewDmg = (aCard, atk, dCard) => (atk.dmg ? Math.max(0, atk.dmg + matchup(aCard, dCard).total - (dCard.passives || []).reduce((v, p) => v + (p.k === 'couraca' ? +p.n || 0 : 0), 0)) : 0);
  const canAnyAttack = (g, who, idx) => !!g[who].field[idx] && atksOf(C(g[who].field[idx])).some((_, ai) => canAttack(g, who, idx, ai));
  // itens: em quem dá para usar (null = sem alvo)
  function itemTargets(s, c) {
    if (c.effect === 'heal') return occupied(s).filter(i => s.field[i].dmg > 0);
    if (c.effect === 'cleanse') return occupied(s).filter(i => negOf(s.field[i]).length);
    if (c.effect === 'ready') return occupied(s).filter(i => Object.values(s.field[i].cd || {}).some(v => v > 0));
    return null;
  }
  function itemOk(s, c) {
    const t = itemTargets(s, c); if (t) return t.length > 0;
    if (c.effect === 'draw') return s.deck.length > 0;
    if (c.effect === 'seek') return s.deck.some(isChar);
    if (c.effect === 'buff') return occupied(s).length > 0;
    return true;
  }
  // ainda dá para fazer alguma coisa no turno? (colocar personagem, usar item ou alguma habilidade)
  const canDoAnything = (g, who) => g.phase === 'main' && g.cur === who &&
    (g[who].hand.some((_, hi) => canPlay(g, who, hi)) || occupied(g[who]).some(idx => canAnyAttack(g, who, idx)));
  function canPlay(g, who, hi) {
    const s = g[who], h = s.hand[hi]; if (!h) return false;
    if (g.phase === 'setup') return isChar(h) && canPlaceMore(g, who) && !(g.ready && g.ready[who]);
    if (g.phase !== 'main' || g.cur !== who) return false;
    return isChar(h) ? canPlaceMore(g, who) : itemOk(s, C(h));
  }

  /* ---------------- criação da partida ---------------- */
  const mkInst = (g, id) => ({ uid: g.uid++, id, dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 });
  function newSide(g, p) {
    return { name: p.name || '', type: p.type || '', deck: shuffle(g, (p.ids || []).filter(id => cardOf(id)).map(id => mkInst(g, id))),
      hand: [], field: Array(6).fill(null), discard: [], turns: 0, acts: 0, acted: null, buff: 0 };
  }
  const drawN = (s, n) => { let k = 0; for (; k < n && s.deck.length; k++) s.hand.push(s.deck.shift()); return k; };
  // mão inicial: garante pelo menos 1 personagem
  function drawOpening(g, s) {
    const bi = s.deck.findIndex(isChar);
    if (bi >= 0) s.hand.push(s.deck.splice(bi, 1)[0]);
    shuffle(g, s.deck); drawN(s, RULES.hand - s.hand.length);
  }
  // { seed, me: { name, type, ids }, op: { name, type, ids } }
  function create(opt) {
    const g = { v: 1, seed: opt.seed != null ? opt.seed >>> 0 : newSeed(), rng: 0, uid: 1, turn: 0, cur: null, phase: 'setup', winner: null };
    g.rng = g.seed;
    g.me = newSide(g, opt.me); g.op = newSide(g, opt.op);
    drawOpening(g, g.me); drawOpening(g, g.op);
    return g;
  }

  /* ---------------- jogadas ---------------- */
  const fail = why => ({ ok: false, why, events: [] });
  const ok = events => ({ ok: true, events });
  // st = turnos que faltam; sv = força (n) e chance de espalhar (c). Repetir o efeito fica com o maior de cada um.
  function addStatus(x, k, t, n, c) {
    if (immune(x, k)) return false;
    const S2 = STATUS[k], old = hasSt(x, k) ? { n: stPow(x, k), c: (x.sv[k] && x.sv[k].c) || 0 } : { n: 0, c: 0 };
    x.st[k] = Math.max(x.st[k] || 0, t);
    if (S2.pow) x.sv[k] = { n: Math.max(old.n, n || S2.pow), c: Math.max(old.c, c || 0) };
    if (S2.blocks) delete x.st[S2.blocks];
    return true;
  }
  // o fogo de quem já estava queimando tenta passar para 1 vizinho; quem pega queima pelos turnos que faltam ao outro
  function spreadStatus(g, s) {
    for (const k in STATUS) {
      if (!STATUS[k].spread) continue;
      occupied(s).filter(i => hasSt(s.field[i], k)).forEach(i => {
        const x = s.field[i], v = x.sv[k]; if (!v || !v.c) return;
        const near = neighbors(i).filter(j => s.field[j] && !hasSt(s.field[j], k) && !immune(s.field[j], k));
        if (near.length && rand(g) * 100 < v.c) addStatus(s.field[near[Math.floor(rand(g) * near.length)]], k, x.st[k], v.n, v.c);
      });
    }
  }

  // colocar personagem da mão num espaço vazio (na preparação ou no seu turno)
  function place(g, who, hi, slot) {
    const s = g[who], h = s.hand[hi];
    if (!h || !isChar(h)) return fail('Só personagens vão para o campo');
    if (!(slot >= 0 && slot < 6) || s.field[slot]) return fail('Espaço ocupado');
    if (g.phase === 'main' && g.cur !== who) return fail('Não é o seu turno');
    if (g.phase !== 'setup' && g.phase !== 'main') return fail('A partida acabou');
    if (g.phase === 'setup' && g.ready && g.ready[who]) return fail('Você já está pronto');
    if (occupied(s).length >= fieldLimit(g, who)) { const n = fieldLimit(g, who); return fail(`Limite de ${n} ${n === 1 ? 'personagem' : 'personagens'} em campo agora (aumenta 1 a cada turno seu, até ${RULES.fieldMax || 6})`); }
    s.hand.splice(hi, 1); s.field[slot] = h; h.played = g.turn; h.used = []; h.cd = {};
    return ok([{ t: 'place', who, uid: h.uid }]);
  }
  // durante a preparação: devolver à mão
  function unplace(g, who, slot) {
    const s = g[who], x = s.field[slot];
    if (g.phase !== 'setup' || !x) return fail('Só na preparação');
    if (g.ready && g.ready[who]) return fail('Você já está pronto');
    s.field[slot] = null; s.hand.push(x);
    return ok([]);
  }
  // fim da preparação: sorteia quem começa e abre o primeiro turno
  function start(g) {
    if (g.phase !== 'setup') return fail('Já começou');
    if (!occupied(g.me).length || !occupied(g.op).length) return fail('Coloque pelo menos 1 personagem');
    const first = rand(g) < 0.5 ? 'me' : 'op';
    g.phase = 'main';
    return ok([{ t: 'first', who: first }, ...beginTurn(g, first)]);
  }
  // "Pronto" de um jogador na preparação. Quando os dois estão prontos, a partida começa (sorteia quem joga primeiro).
  function ready(g, who) {
    if (g.phase !== 'setup') return fail('Já começou');
    if (!occupied(g[who]).length) return fail('Coloque pelo menos 1 personagem');
    g.ready = g.ready || { me: false, op: false };
    if (g.ready[who]) return fail('Você já está pronto');
    g.ready[who] = true;
    if (g.ready.me && g.ready.op) return start(g);
    return ok([{ t: 'ready', who }]);
  }
  // usar item (cartas utilizáveis: à vontade)
  function useItem(g, who, hi, slot) {
    const s = g[who], h = s.hand[hi]; if (!h) return fail('Carta inexistente');
    const c = C(h);
    if (g.phase !== 'main' || g.cur !== who) return fail('Não é o seu turno');
    if (isChar(h) || !itemOk(s, c)) return fail('Não há efeito para usar agora');
    const tt = itemTargets(s, c);
    if (tt && !tt.includes(slot)) return fail('Alvo inválido');
    s.hand.splice(hi, 1); s.discard.push(h);
    const t = tt ? s.field[slot] : null, pops = {};
    switch (c.effect) {
      case 'draw': drawN(s, c.n); break;
      case 'heal': { const v = Math.min(t.dmg, c.n); t.dmg -= v; pops[t.uid] = { txt: `+${v}`, heal: true }; break; }
      case 'cleanse': negOf(t).forEach(k => delete t.st[k]); pops[t.uid] = { txt: 'Curado', heal: true }; break;
      case 'buff': s.buff += c.n; break;
      case 'ready': t.cd = {}; pops[t.uid] = { txt: '↻', heal: true }; break;
      case 'seek': {
        const pool = s.deck.filter(isChar);
        if (pool.length) { const pick = pool[Math.floor(rand(g) * pool.length)]; s.deck.splice(s.deck.indexOf(pick), 1); s.hand.push(pick); shuffle(g, s.deck); }
        break;
      }
    }
    return ok([{ t: 'item', who, name: c.name, pops }]);
  }
  // usar uma habilidade (gasta a ação do turno). t = espaço escolhido como alvo (quando há escolha)
  function attack(g, who, idx, ai, t) {
    const why = whyNot(g, who, idx, ai); if (why) return fail(why);
    const s = g[who], ow = other(who), o = g[ow], a = s.field[idx], atk = atkOf(a, ai);
    const aim = aimSide(g, who, atk), ct = clickTargets(g, who, idx, ai);
    if (ct) { if (t == null) t = ct[0]; if (!ct.includes(t)) return fail('Alvo fora de alcance'); }
    s.acts = (s.acts || 0) + 1; s.acted = a.uid; (a.used = a.used || []).push(ai);
    (a.cd = a.cd || {})[ai] = lvlOf(atk);   // recarga: volta daqui a "nível" turnos do jogador
    const ev = [];
    let land = true;
    if (atk.fx.coin) { land = rand(g) < 0.5; ev.push({ t: 'coin', land }); }
    const hits = atk.area === 'none' ? [] : hitsFor(atk, aim, t);
    ev.push({ t: 'use', who, uid: a.uid, name: atk.name, card: C(a).name });
    const fx = {}, pops = {};
    const heal = (x, n) => { const v = Math.min(x.dmg, n); if (v) { x.dmg -= v; pops[x.uid] = { txt: `+${v}`, heal: true }; } };
    if (atk.support) hits.forEach(i => {   // suporte: cura e efeitos positivos nos seus personagens
      const x = s.field[i]; if (!x) return;
      if (!land) { pops[x.uid] = { txt: 'Errou' }; return; }
      if (atk.fx.aid) { addStatus(x, ...atk.fx.aid); pops[x.uid] = { txt: STATUS[atk.fx.aid[0]].ic, heal: true }; }
      if (atk.fx.mend) heal(x, atk.fx.mend);
    });
    let thorns = 0;
    if (!atk.support) hits.forEach(i => {
      const d = o.field[i]; if (!d) return;
      const dmg = land ? calcDmg(g, who, a, atk, d) : 0;
      d.dmg += dmg;
      if (dmg) thorns += pasOf(d, 'espinhos');   // passiva Espinhos: quem acertou recebe dano de volta
      const stuck = !!(land && atk.fx.hit && addStatus(d, ...atk.fx.hit));
      fx[d.uid] = dmg ? 'shake' : '';
      const mu = matchup(C(a), C(d)).total + weakMod(C(a), d);
      pops[d.uid] = { txt: dmg ? `-${dmg}${mu >= 15 ? '!' : ''}` : (stuck ? STATUS[atk.fx.hit[0]].ic : land && atk.fx.hit ? 'Imune' : 'Errou') };
    });
    if (thorns) a.dmg += thorns;
    if (atk.fx.self) addStatus(a, ...atk.fx.self);
    if (atk.fx.allies) s.field.forEach(x => { if (x) { addStatus(x, ...atk.fx.allies); pops[x.uid] = { txt: STATUS[atk.fx.allies[0]].ic, heal: true }; } });
    if (atk.fx.heal) heal(a, atk.fx.heal);
    if (atk.fx.healAll) s.field.forEach(x => x && heal(x, atk.fx.healAll));
    if (atk.fx.self) pops[a.uid] = pops[a.uid] || { txt: STATUS[atk.fx.self[0]].ic, heal: true };
    if (thorns) { pops[a.uid] = { txt: `-${thorns}` }; fx[a.uid] = 'shake'; }
    ev.push({ t: 'hits', fx, pops });
    ev.push(...removeKOs(g, ow, who));
    if (thorns && g.phase !== 'over') ev.push(...removeKOs(g, who, ow));
    // agir é a última coisa do turno: a vez passa sozinha (e conta como ter jogado a tempo)
    if (RULES.endTurnOnAct && g.phase === 'main') { if (g.strikes) g.strikes[who] = 0; ev.push(...passTurn(g, who)); }
    return ok(ev);
  }
  // tira do campo quem chegou a 0 PV; perde quem ficar sem cartas na mesa
  function removeKOs(g, w, killer) {
    const s = g[w], dead = occupied(s).filter(i => hpLeft(s.field[i]) <= 0);
    if (!dead.length) return [];
    // ghosts: cópia de quem caiu, para a tela mostrar o nocaute antes de tirar do campo
    const ev = [{ t: 'ko', side: w, uids: dead.map(i => s.field[i].uid), names: dead.map(i => C(s.field[i]).name),
      ghosts: dead.map(i => [i, JSON.parse(JSON.stringify(s.field[i]))]) }];
    dead.forEach(i => { s.discard.push(s.field[i]); s.field[i] = null; });
    if (!occupied(s).length) { g.phase = 'over'; g.winner = killer; ev.push({ t: 'empty', side: w }, { t: 'over', winner: killer }); }
    return ev;
  }
  // começo do turno: o fogo se espalha, veneno/queimadura/regeneração/Vigor, efeitos positivos acabam,
  // as habilidades recarregam (menos as de quem está Enlameado) e compra 1 carta
  function beginTurn(g, who) {
    const s = g[who];
    g.cur = who; g.turn++; s.turns++; s.buff = 0; s.acts = 0; s.acted = null;
    s.field.forEach(x => {
      if (!x) return;
      x.used = []; x.cd = x.cd || {};
      if (Object.keys(x.st).some(k => hasSt(x, k) && STATUS[k].freeze)) return;
      for (const ai in x.cd) if (--x.cd[ai] <= 0) delete x.cd[ai];
    });
    const ev = [{ t: 'turn', who }], pops = {};
    spreadStatus(g, s);
    s.field.forEach(x => {
      if (!x) return;
      const hurt = [];
      for (const k in x.st) {
        const S2 = STATUS[k], n = stPow(x, k);
        if (S2.tick < 0) { x.dmg += n; hurt.push(`${S2.ic} -${n}`); pops[x.uid] = { txt: hurt.join(' ') }; }
        if (S2.tick > 0 && x.dmg > 0) { const v = Math.min(x.dmg, n); x.dmg -= v; if (!hurt.length) pops[x.uid] = { txt: `+${v}`, heal: true }; }
        if (!S2.neg && --x.st[k] <= 0) delete x.st[k];
      }
      const vg = pasOf(x, 'vigor');   // passiva Vigor
      if (vg && x.dmg > 0) { const v = Math.min(x.dmg, vg); x.dmg -= v; if (!hurt.length) pops[x.uid] = { txt: `+${v}`, heal: true }; }
    });
    if (Object.keys(pops).length) ev.push({ t: 'ticks', pops });
    ev.push(...removeKOs(g, who, other(who)));
    if (g.phase === 'over') return ev;
    drawN(s, 1);
    return ev;
  }
  // encerrar o turno: efeitos negativos de quem jogou diminuem; vez do outro
  function endTurn(g, who) {
    if (g.phase !== 'main' || g.cur !== who) return fail('Não é o seu turno');
    if (g.strikes) g.strikes[who] = 0;   // encerrou o turno a tempo: zera os tempos esgotados seguidos
    return ok(passTurn(g, who));
  }
  // passa a vez: efeitos negativos de quem jogou diminuem; começa o turno do outro
  function passTurn(g, who) {
    g[who].field.forEach(x => { if (x) for (const k in x.st) if (STATUS[k].neg && --x.st[k] <= 0) delete x.st[k]; });
    return beginTurn(g, other(who));
  }
  // tempo esgotado (partidas online; o servidor confere o relógio antes de aceitar).
  // No turno: passa a vez; quem deixar o tempo acabar RULES.strikesToLose vezes seguidas perde.
  // Na preparação: coloca os personagens da mão e fica pronto (sem nenhum personagem, perde).
  function timeout(g, who) {
    if (g.phase === 'setup') {
      if (g.ready && g.ready[who]) return fail('Já está pronto');
      const s = g[who];
      for (let i = s.hand.length - 1; i >= 0; i--) if (isChar(s.hand[i]) && canPlaceMore(g, who)) place(g, who, i, s.field.indexOf(null));
      if (!occupied(s).length) { g.phase = 'over'; g.winner = other(who); return ok([{ t: 'timeout', who }, { t: 'over', winner: g.winner, abandoned: who }]); }
      const r = ready(g, who);
      return ok([{ t: 'timeout', who }, ...r.events]);
    }
    if (g.phase !== 'main' || g.cur !== who) return fail('Não é o turno dele');
    g.strikes = g.strikes || { me: 0, op: 0 };
    const n = ++g.strikes[who], max = RULES.strikesToLose || 3;
    if (n >= max) { g.phase = 'over'; g.winner = other(who); return ok([{ t: 'timeout', who, n, max }, { t: 'over', winner: g.winner, abandoned: who }]); }
    return ok([{ t: 'timeout', who, n, max }, ...passTurn(g, who)]);
  }
  // quem precisa agir agora (para o relógio e o aviso de "sua vez")
  const waitingFor = g => (g.phase === 'setup' ? ['me', 'op'].filter(w => !(g.ready && g.ready[w])) : g.phase === 'main' ? [g.cur] : []);
  // desistir
  function concede(g, who) {
    if (g.phase === 'over') return fail('A partida acabou');
    g.phase = 'over'; g.winner = other(who);
    return ok([{ t: 'over', winner: g.winner, conceded: who }]);
  }

  return {
    setCards, card: C, rand, shuffle, newSeed,
    other, side, occupied, frontRow, hpLeft, stPow, modOf, weakMod, immune, pasOf, cdOf, lvlOf, hasSt, negOf, isChar, atkOf, aimSide, fieldLimit, canPlaceMore,
    clickTargets, hitsFor, calcDmg, previewDmg, whyNot, canAttack, canAnyAttack, canDoAnything, itemTargets, itemOk, canPlay,
    create, place, unplace, ready, start, useItem, attack, endTurn, timeout, concede, waitingFor,
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = E;


// ===== supabase/function-handler.js =====
/* ---------------- servidor: conferir e registrar uma jogada de partida online ----------------
   Recebe de um jogador logado:
   - { match_id, move: { who, a, args } }: uma jogada dele; ou
   - { match_id, timeout: true }: "o tempo acabou" (qualquer um dos dois pode avisar; o servidor confere o relógio).
   Refaz a partida inteira com o mesmo motor do jogo (mesma semente e jogadas já registradas),
   confere se a jogada é válida e só então grava. Guarda também quem precisa agir agora e quando o turno
   começou (relógio de RULES.turnSeconds). Quando a partida acaba, marca o vencedor e dá a EXP dos dois. */
const MOVES_OK = ['place', 'unplace', 'ready', 'useItem', 'attack', 'endTurn', 'concede'];
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
var CARD = {};
E.setCards(id => CARD[id]);

async function handle(req) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ error: 'metodo' }, 405);
  const admin = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: auth, error: authErr } = await admin.auth.getUser(jwt);
  if (authErr || !auth || !auth.user) return reply({ error: 'precisa_entrar' }, 401);
  const uid = auth.user.id;

  let body;
  try { body = await req.json(); } catch (e) { return reply({ error: 'jogada_invalida' }, 400); }
  const { match_id, move, timeout } = body || {};
  if (!match_id || (!timeout && (!move || !MOVES_OK.includes(move.a) || !Array.isArray(move.args || []) || JSON.stringify(move).length > 2000)))
    return reply({ error: 'jogada_invalida', why: 'Jogada desconhecida' }, 400);

  const { data: m, error: mErr } = await admin.from('matches').select('*').eq('id', match_id).maybeSingle();
  if (mErr) return reply({ error: 'servidor', why: 'A função não conseguiu ler a partida: ' + mErr.message }, 500);
  if (!m) {
    // a partida existe para o jogador mas não para a função? então a função não está com a chave de serviço
    const asUser = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_ANON_KEY'), { auth: { persistSession: false }, global: { headers: { Authorization: 'Bearer ' + jwt } } });
    const { data: seen } = await asUser.from('matches').select('id').eq('id', match_id).maybeSingle();
    return reply({ error: 'sem_partida', why: seen ? 'A função não tem acesso de serviço ao banco (SUPABASE_SERVICE_ROLE_KEY).' : 'Partida não encontrada.' }, 403);
  }
  if (uid !== m.p1 && uid !== m.p2) return reply({ error: 'sem_partida', why: 'Você não está nesta partida.' }, 403);
  if (m.status !== 'playing') return reply({ error: 'partida_encerrada' }, 409);
  const side = uid === m.p1 ? 'me' : 'op';
  if (!timeout && move.who !== side) return reply({ error: 'lado_errado' }, 403);

  // cartas: as originais (BASE_CARDS, cards-core) + as publicadas que estão nos baralhos desta partida (inclusive originais editadas)
  CARD = { ...BASE_CARDS };
  const ids = [...new Set([...(m.p1_deck || []), ...(m.p2_deck || [])])];
  if (ids.length) {
    const { data: rows, error: cErr } = await admin.from('cards').select('id, def').in('id', ids).not('def', 'is', null);
    if (cErr) return reply({ error: 'servidor', why: 'A função não conseguiu ler as cartas: ' + cErr.message }, 500);
    (rows || []).forEach(r => { const d = normalizeDef(JSON.parse(JSON.stringify(r.def))); d.id = r.id; CARD[r.id] = customToCard(d); });
  }

  // refaz a partida com as jogadas já registradas
  const { data: done, error: mvErr } = await admin.from('match_moves').select('n, move').eq('match_id', match_id).order('n');
  if (mvErr) return reply({ error: 'servidor', why: mvErr.message }, 500);
  const g = E.create({ seed: Number(m.seed), me: { name: m.p1_name, ids: m.p1_deck || [] }, op: { name: m.p2_name, ids: m.p2_deck || [] } });
  for (const r of done || []) {
    const x = E[r.move.a] ? E[r.move.a](g, r.move.who, ...(r.move.args || [])) : { ok: false };
    if (!x.ok) {
      // a partida começou com regras antigas e não dá mais para refazer: só dá para desistir dela
      if (!timeout && move.a === 'concede') {
        const n = (done || []).length, now = new Date().toISOString();
        await admin.from('match_moves').insert({ match_id, n, by: uid, move: { who: side, a: 'concede', args: [] } });
        await admin.from('matches').update({ updated_at: now, waiting_for: [], status: 'over', winner: E.other(side) }).eq('id', match_id).eq('status', 'playing');
        await admin.rpc('pvp_reward', { p_match: match_id });
        return reply({ n, over: true, winner: E.other(side) });
      }
      return reply({ error: 'historico_invalido', n: r.n, why: 'Esta partida começou com regras antigas. Desista dela (menu → Desistir) e comece outra.' }, 409);
    }
  }

  // jogadas a gravar: a do jogador, ou "tempo esgotado" de quem estava devendo
  const toSave = [];
  let turnChanged = false;
  if (timeout) {
    const limit = (RULES.turnSeconds || 60) * 1000, since = Date.now() - new Date(m.turn_started || m.updated_at).getTime();
    if (since < limit) return reply({ error: 'cedo', wait: Math.ceil((limit - since) / 1000) }, 409);
    for (const w of E.waitingFor(g)) {
      const res = E.timeout(g, w);
      if (!res.ok) continue;
      toSave.push({ who: w, a: 'timeout', args: [] });
      if (res.events.some(e => e.t === 'turn' || e.t === 'first')) turnChanged = true;
      if (g.phase !== 'setup') break;          // no turno, só quem está na vez
    }
    if (!toSave.length) return reply({ error: 'cedo', wait: 1 }, 409);
  } else {
    const res = E[move.a](g, side, ...(move.args || []));
    if (!res.ok) return reply({ error: 'jogada_invalida', why: res.why }, 422);
    toSave.push({ who: side, a: move.a, args: move.args || [] });
    turnChanged = res.events.some(e => e.t === 'turn' || e.t === 'first');
  }

  // grava (se outra jogada entrou antes, o número já existe e o aparelho tenta de novo)
  let n = (done || []).length;
  for (const mv of toSave) {
    const { error: insErr } = await admin.from('match_moves').insert({ match_id, n, by: uid, move: mv });
    if (insErr) return /duplicate|23505/.test(String(insErr.code) + insErr.message)
      ? reply({ error: 'fora_de_ordem' }, 409)
      : reply({ error: 'servidor', why: 'A função não conseguiu gravar a jogada: ' + insErr.message }, 500);
    n++;
  }

  const now = new Date().toISOString(), upd = { updated_at: now, waiting_for: E.waitingFor(g) };
  if (turnChanged) upd.turn_started = now;       // o relógio recomeça quando o turno muda
  if (g.phase === 'over') {
    await admin.from('matches').update({ ...upd, status: 'over', winner: g.winner }).eq('id', match_id).eq('status', 'playing');
    await admin.rpc('pvp_reward', { p_match: match_id });
  } else {
    await admin.from('matches').update(upd).eq('id', match_id);
  }
  return reply({ n: n - 1, over: g.phase === 'over', winner: g.winner, turn_started: turnChanged ? now : m.turn_started });
}

Deno.serve(req => handle(req).catch(e => reply({ error: 'servidor', why: String((e && e.message) || e) }, 500)));

