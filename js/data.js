/* =========================================================
   DADOS DO PROTÓTIPO
   Para usar a arte das suas cartas, preencha o campo `img`
   de cada carta com o caminho da imagem, ex.: img:'cartas/brasinho.png'
   Quando `img` está vazio, a carta aparece como retângulo preto.
   ========================================================= */

const TYPES = {
  fogo:     { n:'Fogo',     c:'#f0643a', p:'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z' },
  agua:     { n:'Água',     c:'#3a9bef', p:'M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13z' },
  planta:   { n:'Planta',   c:'#4cbf5a', p:'M5 20C4 10 10 4 20 4c0 10-6 16-15 16z' },
  raio:     { n:'Raio',     c:'#f2c230', p:'M13 2L4 14h7l-1 8 9-12h-7z' },
  psiquico: { n:'Psíquico', c:'#a65fd6', p:'M2 12c3-5 7-7 10-7s7 2 10 7c-3 5-7 7-10 7S5 17 2 12zm10 4a4 4 0 1 0 0-8 4 4 0 0 0 0 8z' },
  luta:     { n:'Luta',     c:'#c9773a', p:'M6 10h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM6 5h3v4H6zm4-1h3v5h-3zm4 1h3v4h-3z' },
  sombra:   { n:'Sombra',   c:'#3b4f63', p:'M15 3a9 9 0 1 0 6 15A8 8 0 0 1 15 3z' },
  neutro:   { n:'Neutro',   c:'#d9dce2', p:'M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.2l7.1-.6z' },
};

const WEAK = { fogo:'agua', agua:'raio', planta:'fogo', raio:'luta', psiquico:'sombra', luta:'psiquico', sombra:'luta', neutro:'luta' };

/* Código das contas de desenvolvedor (libera a Oficina de Cartas e o CardStudio no Menu).
   Protótipo local: o código fica no navegador, então não é uma proteção de verdade. */
const DEV_CODE = 'nenzin';

/* ---------------- regras da batalha (números para balancear) ---------------- */
const RULES = {
  pa: 5,            // Pontos de Ação por rodada (fixo)
  hand: 5,          // cartas na mão inicial
  weak: 2,          // dano extra contra a fraqueza (cartas de teste)
};

/* Efeitos de status. `t` = turnos. Negativos acabam no fim do turno de quem sofre;
   positivos acabam no início do próximo turno de quem recebeu (protegem durante o turno do oponente). */
const STATUS = {
  veneno:    { n:'Envenenado', ic:'☠', neg:true,  tick:-1, d:'perde 1 PV no início de cada turno seu' },
  queimado:  { n:'Queimado',   ic:'🔥', neg:true,  tick:-2, d:'perde 2 PV no início de cada turno seu' },
  atordoado: { n:'Atordoado',  ic:'💫', neg:true,  stun:true, d:'não pode atacar' },
  fraco:     { n:'Enfraquecido', ic:'⬇', neg:true, out:-2, d:'causa 2 de dano a menos' },
  exposto:   { n:'Exposto',    ic:'🎯', neg:true,  inc:+2, d:'recebe 2 de dano a mais' },
  furia:     { n:'Fúria',      ic:'⚔', neg:false, out:+2, d:'causa 2 de dano a mais' },
  escudo:    { n:'Escudo',     ic:'🛡', neg:false, inc:-2, d:'recebe 2 de dano a menos' },
  regen:     { n:'Regeneração', ic:'✚', neg:false, tick:+2, d:'recupera 2 PV no início de cada turno seu' },
};

/* Áreas dos ataques: single = alvo único, line = fila (o alvo e quem está atrás/à frente dele),
   front = todos da linha de frente, all = todos do oponente, none = sem alvo (suporte). */
const AREAS = {
  single: { n:'Alvo único',  cells:[1] },
  line:   { n:'Fila',        cells:[1,4] },
  front:  { n:'Linha de frente', cells:[0,1,2] },
  all:    { n:'Todos',       cells:[0,1,2,3,4,5] },
  none:   { n:'Suporte',     cells:[] },
};
/* Níveis das habilidades (cor dos quadrinhos na grade). O nível é o custo em PA do jogador. */
const LEVELS = { 1:{ n:'Emerald', c:'#2fbf71' }, 2:{ n:'Amber', c:'#f2b51c' }, 3:{ n:'Ruby', c:'#e0435f' } };

/* Vantagens: quem está na lista "vence" o outro. Com vantagem, o Bônus de Ação (punho esquerdo) soma no dano
   de quem ataca; quando é quem defende que tem vantagem, a Reação (punho direito) reduz o dano recebido.
   Ex.: Fogo vence Planta (bônus vale); Fogo contra Água não tem efeito.
   Raça e Classe usam o nome escrito na carta (sem diferenciar maiúsculas), ex.: RACE_ADV = { human:['beast'] }. */
const ADV = { fogo:['planta'], agua:['fogo'], planta:['agua'], raio:['agua'], psiquico:['luta'], luta:['sombra'], sombra:['psiquico'], neutro:[] };
const RACE_ADV = {};
const CLASS_ADV = {};

const turns = n => n === 1 ? '1 turno' : n + ' turnos';
function fxText(area, fx) {
  const t = [];
  if (area === 'line') t.push('Atinge o alvo e quem está na mesma fila.');
  if (area === 'front') t.push('Atinge todos da linha de frente.');
  if (area === 'all') t.push('Atinge todos os personagens do oponente.');
  if (fx.coin) t.push('Jogue uma moeda: se sair coroa, não causa dano.');
  if (fx.hit) t.push(`Deixa ${area === 'single' ? 'o alvo' : 'os atingidos'} ${STATUS[fx.hit[0]].n} (${turns(fx.hit[1])}).`);
  if (fx.self) t.push(`Este personagem fica com ${STATUS[fx.self[0]].n} (${turns(fx.self[1])}).`);
  if (fx.allies) t.push(`Seus personagens ficam com ${STATUS[fx.allies[0]].n} (${turns(fx.allies[1])}).`);
  if (fx.heal) t.push(`Cura ${fx.heal} deste personagem.`);
  if (fx.healAll) t.push(`Cura ${fx.healAll} de todos os seus personagens.`);
  return t.join(' ');
}
/* A(nome, custo em PA, dano, área, efeitos) — nas cartas da Oficina o custo é o nível da habilidade */
const A  = (name, pa, dmg, area, fx) => ({ name, pa, dmg, area, fx: fx || {}, text: fxText(area, fx || {}) });
/* cr(id, nome, tipo, estágio, evolui de, PV, alcance 'melee'|'ranged', ataques, raridade, pacote, ex)
   acts = PA da carta (quantas ações ela faz por turno); act/react = punhos de Ação e Reação */
const cr = (id, name, type, stage, from, hp, range, attacks, rarity, pack, ex) =>
  ({ id, name, kind:'criatura', type, stage, evolvesFrom: from, hp, range, attacks, weak: WEAK[type], rarity, pack, ex: !!ex, img: null, acts: 1, act: 0, react: 0 });
const tr = (id, name, kind, effect, text, rarity) =>
  ({ id, name, kind, effect, text, rarity, pack:'todos', img: null });
const M = 'melee', R = 'ranged';

const CARDS = [
  // ---------- FOGO ----------
  cr('brasinho','Brasinho','fogo',0,null,6,R,[A('Brasa',1,2,'single')],1,'dragao'),
  cr('salamandra','Salamandra Ígnea','fogo',1,'brasinho',9,R,[A('Labareda',2,3,'single',{hit:['queimado',2]})],2,'dragao'),
  cr('dragao_rubro','Dragão Rubro','fogo',2,'salamandra',15,R,[A('Mordida Ardente',2,5,'single'),A('Sopro Infernal',4,5,'front',{hit:['queimado',1]})],3,'dragao'),
  cr('fenix','Fênix Cinzenta','fogo',0,null,14,R,[A('Asa Flamejante',2,4,'single'),A('Renascer',3,0,'none',{healAll:3})],4,'dragao',true),
  // ---------- LUTA ----------
  cr('recruta','Recruta','luta',0,null,7,M,[A('Golpe',1,2,'single')],1,'dragao'),
  cr('gladiador','Gladiador','luta',1,'recruta',11,M,[A('Investida',2,5,'single'),A('Grito de Guerra',1,0,'none',{allies:['furia',2]})],2,'dragao'),
  cr('golem','Golem de Pedra','luta',0,null,10,M,[A('Punho Rochoso',2,4,'single'),A('Muralha',1,0,'none',{self:['escudo',2]})],2,'dragao'),
  // ---------- SOMBRA ----------
  cr('ladino','Ladino','sombra',0,null,6,M,[A('Punhalada',1,2,'single')],1,'pacto'),
  cr('assassino','Assassino Noturno','sombra',1,'ladino',10,R,[A('Lâmina Envenenada',2,3,'single',{hit:['veneno',3]})],2,'pacto'),
  cr('morcego','Morcego Vampiro','sombra',0,null,5,R,[A('Sugar Vida',1,2,'single',{heal:1})],1,'pacto'),
  cr('lich','Lich','sombra',0,null,15,R,[A('Toque Gélido',2,3,'single',{hit:['fraco',2]}),A('Ceifar Almas',4,3,'all')],4,'pacto',true),
  // ---------- PSÍQUICO ----------
  cr('vidente','Vidente','psiquico',0,null,6,R,[A('Visão Turva',1,1,'single',{hit:['exposto',2]})],1,'pacto'),
  cr('oraculo','Oráculo','psiquico',1,'vidente',9,R,[A('Pulso Mental',2,3,'line')],2,'pacto'),
  cr('arquimaga','Arquimaga','psiquico',2,'oraculo',13,R,[A('Tempestade Astral',4,4,'all'),A('Barreira Arcana',2,0,'none',{allies:['escudo',1]})],3,'pacto'),
  cr('espectro','Espectro Astral','psiquico',0,null,14,R,[A('Esfera Etérea',2,4,'single'),A('Controle Mental',3,3,'single',{hit:['atordoado',1]})],4,'pacto',true),
  // ---------- RAIO ----------
  cr('faisca','Faísca','raio',0,null,5,R,[A('Choque',1,2,'single')],1,'tempestade'),
  cr('lobo_tempestade','Lobo Tempestade','raio',1,'faisca',10,M,[A('Presa Elétrica',2,4,'single'),A('Corrente',3,3,'line',{hit:['atordoado',1]})],2,'tempestade'),
  cr('grifo','Grifo Trovão','raio',0,null,13,R,[A('Garra',1,3,'single'),A('Trovão',4,5,'front')],4,'tempestade',true),
  // ---------- ÁGUA ----------
  cr('gota','Gota-Viva','agua',0,null,5,R,[A('Jato',1,2,'single')],1,'tempestade'),
  cr('serpe','Serpe das Marés','agua',1,'gota',9,M,[A('Onda',2,3,'front')],2,'tempestade'),
  cr('leviata','Leviatã','agua',2,'serpe',15,M,[A('Mordida Abissal',2,6,'single'),A('Maremoto',4,4,'all')],3,'tempestade'),
  // ---------- PLANTA ----------
  cr('broto','Broto Errante','planta',0,null,6,M,[A('Chicote',1,2,'single'),A('Esporos',1,0,'single',{hit:['veneno',2]})],1,'tempestade'),
  cr('ent','Ent Jovem','planta',1,'broto',10,M,[A('Raiz Profunda',2,3,'single',{heal:2})],2,'tempestade'),
  cr('guardiao','Guardião Ancestral','planta',2,'ent',16,M,[A('Fúria da Floresta',3,6,'line'),A('Bênção da Mata',2,0,'none',{allies:['regen',2]})],3,'tempestade'),
  // ---------- NEUTRO ----------
  cr('corvo','Corvo Mensageiro','neutro',0,null,5,R,[A('Bicada',1,2,'single')],1,'todos'),
  cr('javali','Javali','neutro',0,null,7,M,[A('Arremetida',2,4,'single')],1,'todos'),
  cr('mimico','Mímico','neutro',0,null,6,M,[A('Mordida Falsa',1,5,'single',{coin:true})],2,'todos'),
  // ---------- TREINADORES (não custam PA) ----------
  tr('estrategista','Estrategista','apoiador','draw2','Compre 2 cartas.',2),
  tr('curandeira','Curandeira','apoiador','heal50','Cure 5 de dano de um dos seus personagens.',2),
  tr('mestre_armas','Mestre de Armas','apoiador','buff20','Durante este turno, os ataques dos seus personagens causam +2 de dano.',2),
  tr('batedora','Batedora','apoiador','pa2','Ganhe 2 PA neste turno.',2),
  tr('pocao','Poção','item','heal20','Cure 2 de dano de um dos seus personagens.',1),
  tr('antidoto','Antídoto','item','cleanse','Remova todos os efeitos negativos de um dos seus personagens.',1),
  tr('pergaminho','Pergaminho de Busca','item','seekBasic','Coloque 1 personagem Básico aleatório do seu baralho na sua mão.',1),
];

const PACKS = [
  { id:'dragao',     name:'Fúria do Dragão',   lines:['FÚRIA DO','DRAGÃO'],      mascot:'Dragão Rubro',    type:'fogo',     code:'A1', c1:'#ff8a3d', c2:'#b8231f', c3:'#ffd36b' },
  { id:'pacto',      name:'Pacto Sombrio',     lines:['PACTO','SOMBRIO'],        mascot:'Espectro Astral', type:'psiquico', code:'A1', c1:'#9a6bff', c2:'#33238a', c3:'#f0a6ff' },
  { id:'tempestade', name:'Tempestade Arcana', lines:['TEMPESTADE','ARCANA'],    mascot:'Grifo Trovão',    type:'raio',     code:'A1', c1:'#33c9dc', c2:'#2051c4', c3:'#ffe45c' },
];

const DECK_TYPES = ['psiquico','fogo','sombra','raio','agua','planta','luta'];
const DECK_NAMES = { psiquico:'Baralho Arcano', fogo:'Baralho Chamas', sombra:'Baralho Sombras', raio:'Baralho Trovão', agua:'Baralho Marés', planta:'Baralho Floresta', luta:'Baralho Arena' };

const OPPONENTS = [
  { id:'o1', name:'Baralho Serpe',           type:'agua',     diff:'Iniciante',     boss:'serpe' },
  { id:'o2', name:'Baralho Lobo Tempestade', type:'raio',     diff:'Iniciante',     boss:'lobo_tempestade' },
  { id:'o3', name:'Baralho Gladiador',       type:'luta',     diff:'Intermediário', boss:'gladiador' },
  { id:'o4', name:'Baralho Guardião',        type:'planta',   diff:'Intermediário', boss:'guardiao' },
  { id:'o5', name:'Baralho Fênix ex',        type:'fogo',     diff:'Avançado',      boss:'fenix' },
  { id:'o6', name:'Baralho Lich ex',         type:'sombra',   diff:'Avançado',      boss:'lich' },
  { id:'o7', name:'Baralho Espectro ex',     type:'psiquico', diff:'Especialista',  boss:'espectro' },
];

const MISSIONS = [
  { id:'d_pack',   tab:'diaria',  title:'Abrir 1 Pacote',                         stat:'packs',   goal:1,  reward:{ hourglass:6 } },
  { id:'d_wonder', tab:'diaria',  title:'Realizar uma Escolha Misteriosa 1 vez',  stat:'wonder',  goal:1,  reward:{ hourglass:3 } },
  { id:'d_battle', tab:'diaria',  title:'Participar de 1 Batalha',                stat:'battles', goal:1,  reward:{ exp:20 } },
  { id:'r_pack3',  tab:'retorno', title:'Abrir 3 Pacotes',                        stat:'packs',   goal:3,  reward:{ hourglass:12 } },
  { id:'r_win1',   tab:'retorno', title:'Vencer 1 Batalha',                       stat:'wins',    goal:1,  reward:{ hourglass:12 } },
  { id:'r_win3',   tab:'retorno', title:'Vencer 3 Batalhas',                      stat:'wins',    goal:3,  reward:{ hourglass:24 } },
  { id:'l_col10',  tab:'lista',   title:'Colecionar 10 cartas diferentes',        stat:'unique',  goal:10, reward:{ hourglass:12 } },
  { id:'l_col25',  tab:'lista',   title:'Colecionar 25 cartas diferentes',        stat:'unique',  goal:25, reward:{ hourglass:30 } },
  { id:'l_pack10', tab:'lista',   title:'Abrir 10 Pacotes',                       stat:'packs',   goal:10, reward:{ hourglass:30 } },
];

/* Monta um baralho de 20 cartas a partir de um tipo */
function buildDeck(type) {
  const ids = [];
  CARDS.filter(c => c.kind === 'criatura' && c.type === type).forEach(c => ids.push(c.id, c.id));
  ['estrategista','pergaminho','pocao','curandeira','javali','corvo','mestre_armas','mimico','antidoto','batedora']
    .forEach(id => ids.push(id, id));
  return ids.slice(0, 20);
}
