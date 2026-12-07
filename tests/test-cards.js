/* Cartas e pacotes de TESTE (os 34 originais do protótipo). O jogo começa sem nenhuma carta: elas são criadas
   no Editor e publicadas pela Área do desenvolvedor. Os testes (engine-test, function-test) carregam este arquivo
   depois do js/data.js para ter cartas com que jogar. */
CARDS.push(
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
);
PACKS.push(
  { id:'dragao',     name:'Fúria do Dragão',   lines:['FÚRIA DO','DRAGÃO'],      mascot:'Dragão Rubro',    type:'fogo',     code:'A1', c1:'#ff8a3d', c2:'#b8231f', c3:'#ffd36b', price:12, cards:[], active:true },
  { id:'pacto',      name:'Pacto Sombrio',     lines:['PACTO','SOMBRIO'],        mascot:'Espectro Astral', type:'vazio',    code:'A2', c1:'#9a6bff', c2:'#33238a', c3:'#f0a6ff', price:12, cards:[], active:true },
  { id:'tempestade', name:'Tempestade Arcana', lines:['TEMPESTADE','ARCANA'],    mascot:'Grifo Trovão',    type:'eletricidade', code:'A3', c1:'#33c9dc', c2:'#2051c4', c3:'#ffe45c', price:12, cards:[], active:true },
);
