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
const N = 'neutro';

const A  = (name, cost, dmg, text, fx) => ({ name, cost, dmg, text: text || '', fx: fx || null });
const cr = (id, name, type, stage, from, hp, attacks, retreat, rarity, pack, ex) =>
  ({ id, name, kind:'criatura', type, stage, evolvesFrom: from, hp, attacks, weak: WEAK[type], retreat, rarity, pack, ex: !!ex, img: null });
const tr = (id, name, kind, effect, text, rarity) =>
  ({ id, name, kind, effect, text, rarity, pack:'todos', img: null });

const CARDS = [
  // ---------- FOGO ----------
  cr('brasinho','Brasinho','fogo',0,null,60,[A('Brasa',['fogo'],20)],1,1,'dragao'),
  cr('salamandra','Salamandra Ígnea','fogo',1,'brasinho',90,[A('Labareda',['fogo',N],50)],1,2,'dragao'),
  cr('dragao_rubro','Dragão Rubro','fogo',2,'salamandra',150,[A('Sopro Infernal',['fogo','fogo',N],120,'Descarte 1 Energia deste personagem.',{discard:1})],3,3,'dragao'),
  cr('fenix','Fênix Cinzenta','fogo',0,null,140,[A('Asa Flamejante',['fogo',N],40),A('Renascer',['fogo','fogo',N],90,'Cure 30 de dano deste personagem.',{heal:30})],1,4,'dragao',true),
  // ---------- LUTA ----------
  cr('recruta','Recruta','luta',0,null,70,[A('Golpe',['luta'],20)],1,1,'dragao'),
  cr('gladiador','Gladiador','luta',1,'recruta',110,[A('Investida',['luta','luta'],60)],2,2,'dragao'),
  cr('golem','Golem de Pedra','luta',0,null,100,[A('Punho Rochoso',['luta',N,N],60)],3,2,'dragao'),
  // ---------- SOMBRA ----------
  cr('ladino','Ladino','sombra',0,null,60,[A('Punhalada',['sombra'],20)],1,1,'pacto'),
  cr('assassino','Assassino Noturno','sombra',1,'ladino',100,[A('Golpe Furtivo',['sombra',N],60)],1,2,'pacto'),
  cr('morcego','Morcego Vampiro','sombra',0,null,50,[A('Sugar Vida',['sombra'],20,'Cure 10 de dano deste personagem.',{heal:10})],1,1,'pacto'),
  cr('lich','Lich','sombra',0,null,150,[A('Toque Gélido',['sombra',N],40),A('Ceifar Almas',['sombra','sombra',N,N],130,'Descarte 2 Energias deste personagem.',{discard:2})],2,4,'pacto',true),
  // ---------- PSÍQUICO ----------
  cr('vidente','Vidente','psiquico',0,null,60,[A('Visão Turva',['psiquico'],20)],1,1,'pacto'),
  cr('oraculo','Oráculo','psiquico',1,'vidente',90,[A('Pulso Mental',['psiquico',N],40)],1,2,'pacto'),
  cr('arquimaga','Arquimaga','psiquico',2,'oraculo',130,[A('Tempestade Astral',['psiquico','psiquico',N],100)],2,3,'pacto'),
  cr('espectro','Espectro Astral','psiquico',0,null,140,[A('Esfera Etérea',['psiquico',N],50),A('Controle Mental',['psiquico','psiquico',N,N],150,'Descarte 2 Energias deste personagem.',{discard:2})],2,4,'pacto',true),
  // ---------- RAIO ----------
  cr('faisca','Faísca','raio',0,null,50,[A('Choque',['raio'],20)],1,1,'tempestade'),
  cr('lobo_tempestade','Lobo Tempestade','raio',1,'faisca',100,[A('Presa Elétrica',['raio',N],60)],1,2,'tempestade'),
  cr('grifo','Grifo Trovão','raio',0,null,130,[A('Garra',['raio'],30),A('Trovão',['raio','raio',N],110,'Descarte 1 Energia deste personagem.',{discard:1})],1,4,'tempestade',true),
  // ---------- ÁGUA ----------
  cr('gota','Gota-Viva','agua',0,null,50,[A('Jato',['agua'],20)],1,1,'tempestade'),
  cr('serpe','Serpe das Marés','agua',1,'gota',90,[A('Onda',['agua',N],50)],1,2,'tempestade'),
  cr('leviata','Leviatã','agua',2,'serpe',150,[A('Maremoto',['agua','agua',N],110)],3,3,'tempestade'),
  // ---------- PLANTA ----------
  cr('broto','Broto Errante','planta',0,null,60,[A('Chicote',['planta'],20)],1,1,'tempestade'),
  cr('ent','Ent Jovem','planta',1,'broto',100,[A('Raiz Profunda',['planta',N],40,'Cure 20 de dano deste personagem.',{heal:20})],2,2,'tempestade'),
  cr('guardiao','Guardião Ancestral','planta',2,'ent',160,[A('Fúria da Floresta',['planta','planta',N],100)],3,3,'tempestade'),
  // ---------- NEUTRO ----------
  cr('corvo','Corvo Mensageiro','neutro',0,null,50,[A('Bicada',[N],20)],1,1,'todos'),
  cr('javali','Javali','neutro',0,null,70,[A('Arremetida',[N,N],40)],2,1,'todos'),
  cr('mimico','Mímico','neutro',0,null,60,[A('Mordida Falsa',[N,N],70,'Jogue uma moeda. Se sair coroa, este ataque não causa dano.',{coin:true})],1,2,'todos'),
  // ---------- TREINADORES ----------
  tr('estrategista','Estrategista','apoiador','draw2','Compre 2 cartas.',2),
  tr('curandeira','Curandeira','apoiador','heal50','Cure 50 de dano do seu personagem Ativo.',2),
  tr('mestre_armas','Mestre de Armas','apoiador','buff20','Durante este turno, os ataques do seu personagem Ativo causam +20 de dano.',2),
  tr('batedora','Batedora','apoiador','retreat2','Durante este turno, o custo de Recuo do seu personagem Ativo é 2 a menos.',2),
  tr('pocao','Poção','item','heal20','Cure 20 de dano do seu personagem Ativo.',1),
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
  ['estrategista','pergaminho','pocao','curandeira','javali','corvo','mestre_armas','mimico','batedora']
    .forEach(id => ids.push(id, id));
  return ids.slice(0, 20);
}
