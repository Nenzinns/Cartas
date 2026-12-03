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
   Cada personagem tem um de cada. Nas três listas, quem vem antes é mais forte que os próximos:
   1 posição à frente = ±3, 2 posições = ±2, 3 posições = ±1 (o ciclo fecha: o último vence o primeiro).
   Ex.: Fogo contra Ar: +3 no dano · Suporte contra Conjuradores: -2 no dano.
   Quem ataca soma Elemento + Raça + Classe no dano (pode ficar negativo). */
const ELEMENTS = ['fogo', 'ar', 'eletricidade', 'agua', 'planta', 'terra', 'vazio'];
const RACES = {
  arcanos:'Arcanos', abissais:'Abissais', elementares:'Elementares', titanicos:'Titânicos',
  bestiais:'Bestiais', fauna:'Fauna', terrenos:'Terrenos',
};
const CLASSES = {
  vanguarda:'Vanguarda', furtivos:'Furtivos', atiradores:'Atiradores', conjuradores:'Conjuradores',
  canalizadores:'Canalizadores', suporte:'Suporte', artifices:'Artífices',
};
const AFFINITY = [0, 3, 2, 1]; // bônus por distância no ciclo (1, 2 e 3 posições)
const AXES = [
  { k:'type', n:'Elemento', list: ELEMENTS,             name: k => TYPES[k].n },
  { k:'race', n:'Raça',     list: Object.keys(RACES),   name: k => RACES[k] },
  { k:'cls',  n:'Classe',   list: Object.keys(CLASSES), name: k => CLASSES[k] },
];
// +3..-3: quanto `a` ganha contra `b` numa lista em ciclo
function affinity(list, a, b) {
  const i = list.indexOf(a), j = list.indexOf(b), n = list.length;
  if (i < 0 || j < 0 || i === j) return 0;
  const f = (j - i + n) % n;
  return f <= 3 ? AFFINITY[f] || 0 : -(AFFINITY[n - f] || 0);
}
// bônus total de dano de `a` atacando `d` (e o detalhe de cada eixo)
function matchup(a, d) {
  const parts = AXES.map(x => ({ n: x.n, v: affinity(x.list, a[x.k], d[x.k]) }));
  return { parts, total: parts.reduce((s, p) => s + p.v, 0) };
}
// quem cada valor vence/perde (para dicas na tela)
function beatsOf(list, k) {
  const i = list.indexOf(k), n = list.length; if (i < 0) return { win: [], lose: [] };
  const at = f => list[(i + f + n) % n];
  return { win: [1, 2, 3].map(at), lose: [-1, -2, -3].map(at) };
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
  paBase: 0,        // Pontos de Ação do jogador no início de cada turno…
  paPerCard: 1,     // …mais este tanto por personagem dele em campo (colocar um personagem no turno também dá +1)
  hand: 5,          // cartas na mão inicial
  fieldMax: 6,      // limite de personagens em campo: 1 na preparação e no 1º turno, +1 a cada turno seu, até fieldMax
  turnSeconds: 60,  // partidas online: tempo de cada turno (e da preparação)
  strikesToLose: 3, // partidas online: quem deixar o tempo acabar tantas vezes seguidas perde
};

/* Efeitos de status. Negativos acabam no fim do turno de quem sofre;
   positivos acabam no início do próximo turno de quem recebeu (protegem durante o turno do oponente).
   Numa habilidade o efeito é [chave, turnos, força, chance]. `pow` é a força quando a carta não diz outra
   (sem `pow` = efeito sem número) e `lbl` o nome dela no Editor; `val` é como ela aparece no texto da carta.
   tick = PV por turno · out/inc = dano causado/recebido · pa = PA do jogador (sinal × força)
   spread = chance (%) sugerida de passar para um aliado vizinho · blocks = efeito que não pega (e que é apagado)
   weak = elemento que causa mais dano em quem está com o efeito */
const STATUS = {
  veneno:    { n:'Envenenado', ic:'☠', neg:true,  pow:1, tick:-1, lbl:'Dano por turno', val: n => `−${n} PV`, d:'perde PV no início de cada turno seu' },
  queimado:  { n:'Queimado',   ic:'🔥', neg:true,  pow:2, tick:-1, spread:30, lbl:'Dano por turno', val: n => `−${n} PV`, d:'perde PV no início de cada turno seu e pode passar o fogo para um aliado vizinho' },
  molhado:   { n:'Molhado',    ic:'💧', neg:true,  pow:2, blocks:'queimado', weak:'eletricidade', lbl:'Dano elétrico +', val: n => `+${n} de dano elétrico`, d:'não pega fogo (e apaga o que tiver), mas recebe mais dano de personagens de Eletricidade' },
  enlameado: { n:'Enlameado',  ic:'🟤', neg:true,  pow:1, pa:-1, lbl:'PA a menos', val: n => `−${n} PA`, d:'o jogador dele recebe menos PA no início do turno' },
  atordoado: { n:'Atordoado',  ic:'💫', neg:true,  stun:true, d:'não pode atacar' },
  fraco:     { n:'Enfraquecido', ic:'⬇', neg:true, pow:2, out:-1, lbl:'Dano a menos', val: n => `−${n} de dano`, d:'causa menos dano' },
  exposto:   { n:'Exposto',    ic:'🎯', neg:true,  pow:2, inc:+1, lbl:'Dano a mais', val: n => `+${n} de dano recebido`, d:'recebe mais dano' },
  furia:     { n:'Fúria',      ic:'⚔', neg:false, pow:2, out:+1, lbl:'Dano a mais', val: n => `+${n} de dano`, d:'causa mais dano' },
  escudo:    { n:'Escudo',     ic:'🛡', neg:false, pow:2, inc:-1, lbl:'Dano a menos', val: n => `−${n} de dano recebido`, d:'recebe menos dano' },
  regen:     { n:'Regeneração', ic:'✚', neg:false, pow:2, tick:+1, lbl:'Cura', val: n => `+${n} PV`, d:'recupera PV no início de cada turno seu' },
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
/* Níveis das habilidades (cor dos quadrinhos na grade). O nível é o custo em PA do jogador. */
const LEVELS = { 1:{ n:'Emerald', c:'#2fbf71' }, 2:{ n:'Amber', c:'#f2b51c' }, 3:{ n:'Ruby', c:'#e0435f' } };

const turns = n => n === 1 ? '1 turno' : n + ' turnos';
// "Queimado (−2 PV, 30% de espalhar, 2 turnos)"
const stText = ([k, t, n, c]) => { const s = STATUS[k];
  return `${s.n} (${[s.pow && s.val(n || s.pow), s.spread && c && `${c}% de espalhar`, turns(t)].filter(Boolean).join(', ')})`; };
/* Texto dos efeitos. A área não é escrita: a grade antes do nome já mostra os alvos (e a cor, o custo em PA). */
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
/* A(nome, custo em PA, dano, área, efeitos) = ataque · Sp(nome, custo, área, efeitos) = suporte nos seus personagens
   (efeitos de suporte: mend = cura, aid = [efeito positivo, turnos]). Nas cartas do Editor o custo é o nível. */
const A  = (name, pa, dmg, area, fx, support) => ({ name, pa, dmg: support ? 0 : dmg, area, fx: fx || {}, support: !!support, text: fxText(area, fx || {}, support) });
const Sp = (name, pa, area, fx) => A(name, pa, 0, area, fx, true);
/* Dois tipos de carta: Personagens (cr) e Itens, as cartas utilizáveis (it). Ainda não existem evoluções.
   cr(id, nome, 'elemento/raça/classe', PV, alcance 'melee'|'ranged', ataques, raridade, pacote, ex)
   acts = Ações da carta (quantas vezes ela age por turno); act/react = punhos ✊ Ação e ✋ Reação */
/* punhos sugeridos pela classe [✊ Ação, ✋ Reação] e alcance sugerido (usados nas cartas de teste e no Editor) */
const CLASS_FISTS = { vanguarda:[2,2], furtivos:[3,0], atiradores:[2,1], conjuradores:[1,1], canalizadores:[2,1], suporte:[1,1], artifices:[1,2] };
const CLASS_RANGE = { vanguarda:'melee', furtivos:'melee', atiradores:'ranged', conjuradores:'ranged', canalizadores:'ranged', suporte:'ranged', artifices:'melee' };
const cr = (id, name, erc, hp, range, attacks, rarity, pack, ex) => {
  const [type, race, cls] = erc.split('/'), [act, react] = CLASS_FISTS[cls] || [1, 0];
  return { id, name, kind:'criatura', type, race, cls, hp, range, attacks, rarity, pack, ex: !!ex, img: null, acts: 1, act, react };
};
/* ✊ Ação: toda carta com ✊ > 0 pode atacar causando ✊ de dano. Custa 0 PA do jogador, gasta 1 das Ações da carta e
   pode repetir no turno (as habilidades escritas só 1 vez). Habilidades com "+n de dano" causam ✊ + n.
   ✋ Reação: o personagem sempre recebe ✋ de dano a menos. */
const BASIC_ATK = new WeakMap();
const basicAtk = c => { let b = BASIC_ATK.get(c);
  if (!b || b.dmg !== c.act) BASIC_ATK.set(c, b = { name:'Ação', pa:0, dmg:c.act, area:'single', fx:{}, text:'', basic:true });
  return b; };
const atksOf = c => c.kind !== 'criatura' ? [] : c.act > 0 ? [basicAtk(c), ...c.attacks] : c.attacks;
/* Itens (cartas utilizáveis): efeito + quantidade. O texto da carta sai do efeito. */
const ITEM_FX = {
  draw:    { n:'Comprar cartas',            def:2, text: n => `Compre ${n} ${n === 1 ? 'carta' : 'cartas'}.` },
  heal:    { n:'Curar um personagem',       def:3, text: n => `Cure ${n} de dano de um dos seus personagens.` },
  cleanse: { n:'Remover efeitos negativos',        text: () => 'Remova todos os efeitos negativos de um dos seus personagens.' },
  buff:    { n:'Mais dano neste turno',     def:2, text: n => `Durante este turno, os ataques dos seus personagens causam +${n} de dano.` },
  pa:      { n:'Ganhar PA',                 def:2, text: n => `Ganhe ${n} PA neste turno.` },
  seek:    { n:'Buscar personagem',                text: () => 'Coloque 1 personagem aleatório do seu baralho na sua mão.' },
};
const ITEM_LEGACY = { draw2:['draw', 2], heal50:['heal', 5], heal20:['heal', 2], buff20:['buff', 2], pa2:['pa', 2], cleanse:['cleanse', 0], seekBasic:['seek', 0] };
const itemText = (e, n) => (ITEM_FX[e] || ITEM_FX.draw).text(+n || 0);
const it = (id, name, effect, n, rarity) =>
  ({ id, name, kind:'item', effect, n, text: itemText(effect, n), rarity, pack:'todos', img: null });
const M = 'melee', R = 'ranged';

const CARDS = [
  // ---------- FOGO ----------
  cr('brasinho','Brasinho','fogo/elementares/canalizadores',9,R,[A('Brasa',1,2,'single')],1,'dragao'),
  cr('salamandra','Salamandra Ígnea','fogo/bestiais/canalizadores',10,R,[A('Labareda',2,3,'single',{hit:['queimado',2]})],2,'dragao'),
  cr('dragao_rubro','Dragão Rubro','fogo/titanicos/vanguarda',13,R,[A('Mordida Ardente',2,5,'single'),A('Sopro Infernal',4,5,'front',{hit:['queimado',1]})],3,'dragao'),
  cr('fenix','Fênix Cinzenta','fogo/arcanos/suporte',12,R,[A('Asa Flamejante',2,4,'single'),Sp('Renascer',3,'all',{mend:3})],4,'dragao',true),
  // ---------- TERRA ----------
  cr('recruta','Recruta','terra/terrenos/vanguarda',9,M,[A('Golpe',1,2,'single')],1,'dragao'),
  cr('gladiador','Gladiador','terra/terrenos/vanguarda',11,M,[A('Investida',2,5,'single'),Sp('Grito de Guerra',1,'all',{aid:['furia',2]})],2,'dragao'),
  cr('golem','Golem de Pedra','terra/elementares/artifices',10,M,[A('Punho Rochoso',2,4,'single'),Sp('Muralha',1,'single',{aid:['escudo',2]})],2,'dragao'),
  // ---------- VAZIO ----------
  cr('ladino','Ladino','vazio/terrenos/furtivos',9,M,[A('Punhalada',1,2,'single')],1,'pacto'),
  cr('assassino','Assassino Noturno','vazio/abissais/furtivos',10,R,[A('Lâmina Envenenada',2,3,'single',{hit:['veneno',3]})],2,'pacto'),
  cr('morcego','Morcego Vampiro','vazio/fauna/furtivos',8,R,[A('Sugar Vida',1,2,'single',{heal:1})],1,'pacto'),
  cr('lich','Lich','vazio/abissais/conjuradores',13,R,[A('Toque Gélido',2,3,'single',{hit:['fraco',2]}),A('Ceifar Almas',4,3,'all')],4,'pacto',true),
  // ---------- AR ----------
  cr('vidente','Vidente','ar/arcanos/suporte',9,R,[A('Visão Turva',1,1,'single',{hit:['exposto',2]})],1,'pacto'),
  cr('oraculo','Oráculo','ar/arcanos/conjuradores',10,R,[A('Pulso Mental',2,3,'line')],2,'pacto'),
  cr('arquimaga','Arquimaga','ar/arcanos/conjuradores',12,R,[A('Tempestade Astral',4,4,'all'),Sp('Barreira Arcana',2,'all',{aid:['escudo',1]})],3,'pacto'),
  cr('espectro','Espectro Astral','ar/abissais/conjuradores',12,R,[A('Esfera Etérea',2,4,'single'),A('Controle Mental',3,3,'single',{hit:['atordoado',1]})],4,'pacto',true),
  // ---------- ELETRICIDADE ----------
  cr('faisca','Faísca','eletricidade/elementares/canalizadores',8,R,[A('Choque',1,2,'single')],1,'tempestade'),
  cr('lobo_tempestade','Lobo Tempestade','eletricidade/bestiais/vanguarda',10,M,[A('Presa Elétrica',2,4,'single'),A('Corrente',3,3,'line',{hit:['atordoado',1]})],2,'tempestade'),
  cr('grifo','Grifo Trovão','eletricidade/bestiais/atiradores',12,R,[A('Garra',1,3,'single'),A('Trovão',4,5,'front')],4,'tempestade',true),
  // ---------- ÁGUA ----------
  cr('gota','Gota-Viva','agua/elementares/canalizadores',8,R,[A('Jato',1,2,'single')],1,'tempestade'),
  cr('serpe','Serpe das Marés','agua/fauna/vanguarda',10,M,[A('Onda',2,3,'front')],2,'tempestade'),
  cr('leviata','Leviatã','agua/titanicos/vanguarda',13,M,[A('Mordida Abissal',2,6,'single'),A('Maremoto',4,4,'all')],3,'tempestade'),
  // ---------- PLANTA ----------
  cr('broto','Broto Errante','planta/elementares/suporte',9,M,[A('Chicote',1,2,'single'),A('Esporos',1,0,'single',{hit:['veneno',2]})],1,'tempestade'),
  cr('ent','Ent Jovem','planta/titanicos/suporte',10,M,[A('Raiz Profunda',2,3,'single',{heal:2})],2,'tempestade'),
  cr('guardiao','Guardião Ancestral','planta/titanicos/vanguarda',13,M,[A('Fúria da Floresta',3,6,'line'),Sp('Bênção da Mata',2,'all',{aid:['regen',2]})],3,'tempestade'),
  // ---------- VÁRIOS ELEMENTOS ----------
  cr('corvo','Corvo Mensageiro','ar/fauna/atiradores',8,R,[A('Bicada',1,2,'single')],1,'todos'),
  cr('javali','Javali','terra/fauna/vanguarda',9,M,[A('Arremetida',2,4,'single')],1,'todos'),
  cr('mimico','Mímico','vazio/abissais/artifices',9,M,[A('Mordida Falsa',1,5,'single',{coin:true})],2,'todos'),
  // ---------- ITENS (cartas utilizáveis: não custam PA) ----------
  it('estrategista','Estrategista','draw',2,2),
  it('curandeira','Curandeira','heal',5,2),
  it('mestre_armas','Mestre de Armas','buff',2,2),
  it('batedora','Batedora','pa',2,2),
  it('pocao','Poção','heal',2,1),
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
  OPP('o5', 'Baralho Fênix ex',        'fogo',         'Avançado',      'fenix'),
  OPP('o6', 'Baralho Lich ex',         'vazio',        'Avançado',      'lich'),
  OPP('o7', 'Baralho Espectro ex',     'ar',           'Especialista',  'espectro'),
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
