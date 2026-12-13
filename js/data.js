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
   Cada personagem tem um de cada. Nas três listas, a afinidade depende de quantas posições o alvo está
   depois de quem ataca (o ciclo fecha: depois do último vem o primeiro): 1 posição = +3, 2 = +2, 3 = +1,
   4 = −1, 5 = −2, 6 = −3 (as três de antes resistem) e o mesmo valor = 0.
   Ex.: Fogo contra Ar: +3 · Fogo contra Vazio (6 posições depois, ou seja, 1 antes): −3 · Fogo contra Fogo: 0.
   Quem ataca soma Elemento + Raça + Classe no dano (de −9 a +9). */
const ELEMENTS = ['fogo', 'ar', 'eletricidade', 'agua', 'planta', 'terra', 'vazio'];
const RACES = {
  arcanos:'Arcanos', abissais:'Abissais', elementares:'Elementares', titanicos:'Titânicos',
  bestiais:'Bestiais', fauna:'Fauna', terrenos:'Terrenos',
};
const CLASSES = {
  vanguarda:'Vanguarda', furtivos:'Furtivos', atiradores:'Atiradores', conjuradores:'Conjuradores',
  canalizadores:'Canalizadores', suporte:'Suporte', artifices:'Artífices',
};
const AFFINITY = [0, 3, 2, 1, -1, -2, -3]; // afinidade pela distância no ciclo: [mesmo valor, 1 posição depois, 2, …, 6]
const AXES = [
  { k:'type', n:'Elemento', list: ELEMENTS,             name: k => TYPES[k].n },
  { k:'race', n:'Raça',     list: Object.keys(RACES),   name: k => RACES[k] },
  { k:'cls',  n:'Classe',   list: Object.keys(CLASSES), name: k => CLASSES[k] },
];
// +3..−3: quanto `a` ganha (ou perde) contra `b` numa lista em ciclo (0 quando um dos dois não está na lista)
function affinity(list, a, b) {
  const i = list.indexOf(a), j = list.indexOf(b), n = list.length;
  if (i < 0 || j < 0) return 0;
  return AFFINITY[(j - i + n) % n] || 0;
}
// a afinidade pelo ciclo não muda mais o dano (dezembro de 2026). matchup continua para quem ainda pergunta, sempre 0.
function matchup(a, d) { return { parts: [], total: 0 }; }
// efeitos e ações de uma habilidade: um só ([chave, …]) ou uma lista deles (habilidades feitas de Traços)
const fxL = v => (!v ? [] : Array.isArray(v[0]) ? v : [v]);
// "A", "A e B", "A, B e C"
const joinE = l => (l.length < 2 ? l[0] || '' : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1]);
// texto livre ("Arcano", "Suportes", "artifice") -> chave da lista
function axisKey(map, txt) {
  const t = String(txt || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  if (!t) return '';
  if (map[t]) return t;
  const stem = w => w.replace(/ais$/, 'al').replace(/(es|s)$/, '').replace(/e$/, ''); // Canalizadores = Canalizador
  return Object.keys(map).find(k => stem(k) === stem(t)) || '';
}

/* ---------------- Traços: FORA DE USO (cartas/matriz-habilidades.md) ----------------
   As habilidades agora são montadas à mão no Editor, com a base única de efeitos (FX_LIST). Esta lista só serve para abrir
   cartas feitas com Traços: normalizeDef (js/cards-core.js) passa cada habilidade para a lista de efeitos, igual no jogo.
   Toda habilidade feita de Traços junta 3: 1 da Raça, 1 da Classe e 1 do Elemento da carta (def.abil[i].tr = [r, c, e],
   a posição de cada um na lista abaixo). O Traço da Classe dá o tipo (a: Ataque, s: Suporte), a área e o efeito principal.
   Peças: self/hit/allies/aid = efeito em si, no alvo, em todos os seus, no aliado · act = ação · pierce · cond = condição
   de dano · area = muda a área (Raça ou Elemento: só sobre alvo único) · range = alcance obrigatório · notaunt · heal /
   healAll = cura em si / em todos · mend = cura do Suporte · spread = chance de o Queimado espalhar. Ver traitAbil em js/cards-core.js. */
const tr = (t, p) => ({ t, p });
const TRACOS = {
  race: {
    arcanos: [tr('Amplifica o efeito seguinte (Fúria em si)', { self:'furia' }), tr('Ignora escudos', { pierce:1 }), tr('Reduz a recarga', { act:'recarregarSi' }),
      tr('Troca de posição com um aliado', { act:'fileira' }), tr('Marca runa (Exposto)', { hit:'exposto' }), tr('Reflete dano (Espinhos)', { self:'espinhos' }),
      tr('Anula bônus do alvo', { act:'dissipar' }), tr('Atinge toda a fileira', { area:'front' }), tr('Explora fraquezas (+dano se o alvo tiver estado negativo)', { cond:'debuff' }),
      tr('Escudo místico', { self:'escudo' })],
    abissais: [tr('Fica Oculto', { self:'oculto' }), tr('Deixa Exposto', { hit:'exposto' }), tr('Enfraquece o alvo', { hit:'fraco' }), tr('Drena vida', { act:'drenar' }),
      tr('Impede curas (Amaldiçoado)', { hit:'amaldicoado' }), tr('Vampirismo', { self:'vampirismo' }), tr('Consome os bônus do alvo', { act:'dissipar' }),
      tr('Corrói a Vida máxima', { act:'ferir' }), tr('Transfere os próprios estados negativos', { act:'transferir' }), tr('Sobrevive a golpe fatal (Inabalável)', { self:'inabalavel' })],
    elementares: [tr('Escudo', { self:'escudo' }), tr('Pulsa nos vizinhos (linha de frente)', { area:'front' }), tr('Encharca (Molhado)', { hit:'molhado' }),
      tr('Purifica os próprios estados negativos', { act:'limparSi' }), tr('Passa por cima do bloqueio (ignora Provocando)', { notaunt:1 }),
      tr('Converte dano em cura (Absorção)', { self:'absorcao' }), tr('Imune a estados negativos (Abençoado)', { self:'abencoado' }),
      tr('+dano contra Escudo ou Protegido', { cond:'escudo' }), tr('Esquiva', { self:'esquivo' }), tr('Fúria nos aliados', { allies:'furia' })],
    titanicos: [tr('Imune a controle (Abençoado)', { self:'abencoado' }), tr('Esmaga a linha de frente', { area:'front' }), tr('Dano bruto (Fúria em si)', { self:'furia' }),
      tr('Absorve os golpes (Provocando)', { self:'provocando' }), tr('Defesa (Escudo)', { self:'escudo' }), tr('Enfraquece o alvo', { hit:'fraco' }),
      tr('+dano em feridos (abaixo da metade da Vida)', { cond:'ferido' }), tr('Bloqueia o próximo golpe (Protegido)', { self:'protegido' }),
      tr('Atrasa o alvo (Congelado)', { hit:'congelado' }), tr('Cura ao sofrer ataque (Absorção)', { self:'absorcao' })],
    bestiais: [tr('Ganha Fúria', { self:'furia' }), tr('Ignora a defesa', { pierce:1 }), tr('Revela ocultos', { act:'revelar' }), tr('Ataque duplo (mais uma habilidade)', { act:'energiaSi' }),
      tr('+dano no alvo com menos Vida', { cond:'maisFerido' }), tr('Sangra o alvo', { hit:'sangrando' }), tr('Salta para a outra fileira', { act:'fileira' }),
      tr('Imune a paralisia e medo (Abençoado)', { self:'abencoado' }), tr('+dano por Vida perdida', { cond:'perdido' }), tr('Rastreia o alvo', { hit:'rastreado' })],
    fauna: [tr('+dano por aliado em campo', { cond:'aliados' }), tr('Fica Oculto', { self:'oculto' }), tr('Age de novo (mais uma habilidade)', { act:'energiaSi' }),
      tr('Esquiva do próximo ataque', { self:'esquivo' }), tr('+dano por aliado ao lado', { cond:'vizinhos' }), tr('Recua para a outra fileira', { act:'fileira' }),
      tr('Desorienta o alvo', { hit:'desorientado' }), tr('Esquiva para os aliados', { allies:'esquivo' }), tr('+dano na estreia', { cond:'estreia' }),
      tr('Ignora o terreno (Adaptado)', { self:'adaptado' })],
    terrenos: [tr('Regeneração', { self:'regen' }), tr('Reduz o dano recebido (Escudo)', { self:'escudo' }), tr('Bloqueia ataques à distância (Abrigado)', { self:'abrigado' }),
      tr('Soterra o alvo (Atordoado)', { hit:'atordoado' }), tr('Imune a empurrões (Firme)', { self:'firme' }), tr('Escudo nos aliados', { allies:'escudo' }),
      tr('Impede o avanço (Enlameado)', { hit:'enlameado' }), tr('Cura a si mesmo', { heal:1 }), tr('Devolve dano (Espinhos)', { self:'espinhos' }),
      tr('Aliados firmes no lugar', { allies:'firme' })],
  },
  cls: {
    vanguarda: [tr('Golpe com escudo', { k:'a', area:'single', self:'escudo' }), tr('Avanço', { k:'a', area:'single' }), tr('Provoca', { k:'a', area:'single', self:'provocando' }),
      tr('Golpe que enfraquece', { k:'a', area:'single', hit:'fraco' }), tr('Escudo na linha de frente', { k:'s', area:'front', aid:'escudo' }),
      tr('Empurra o alvo', { k:'a', area:'single', act:'empurrar' }), tr('Intercepta (Protegido no aliado)', { k:'s', area:'single', aid:'protegido' }),
      tr('Quebra a defesa (Exposto)', { k:'a', area:'single', hit:'exposto' }), tr('Golpe com Regeneração', { k:'a', area:'single', self:'regen' }),
      tr('Varre a linha de frente', { k:'a', area:'front' })],
    furtivos: [tr('Emboscada', { k:'a', area:'single' }), tr('Ignora escudos', { k:'a', area:'single', pierce:1 }), tr('Golpe e fica Oculto', { k:'a', area:'single', self:'oculto' }),
      tr('Atinge o alvo mais distante', { k:'a', area:'single', range:'ranged' }), tr('+dano em alvo sozinho', { k:'a', area:'single', cond:'sozinho' }),
      tr('Golpe que enfraquece', { k:'a', area:'single', hit:'fraco' }), tr('+dano em alvo ferido', { k:'a', area:'single', cond:'ferido' }),
      tr('Tira os bônus', { k:'a', area:'single', act:'dissipar' }), tr('Ataca entre fileiras (fila)', { k:'a', area:'line' }),
      tr('Golpe que deixa Exposto', { k:'a', area:'single', hit:'exposto' })],
    atiradores: [tr('Disparo', { k:'a', area:'single' }), tr('Rajada na linha de frente', { k:'a', area:'front' }), tr('Disparo e fica Oculto', { k:'a', area:'single', self:'oculto' }),
      tr('Perfura a coluna (fila)', { k:'a', area:'line' }), tr('Dispara e troca de fileira', { k:'a', area:'single', act:'fileira' }),
      tr('Disparo perfurante', { k:'a', area:'single', pierce:1 }), tr('Disparo que prende (Enlameado)', { k:'a', area:'single', hit:'enlameado' }),
      tr('Disparo e Esquiva', { k:'a', area:'single', self:'esquivo' }), tr('+dano na fileira de trás', { k:'a', area:'single', cond:'tras' }),
      tr('Disparo que atrasa (Congelado)', { k:'a', area:'single', hit:'congelado' })],
    conjuradores: [tr('Detona tudo', { k:'a', area:'all' }), tr('Maldição (Enfraquecido)', { k:'a', area:'single', hit:'fraco' }), tr('Move o alvo de fileira', { k:'a', area:'single', act:'empurrar' }),
      tr('Ilusão (Desorientado)', { k:'a', area:'single', hit:'desorientado' }), tr('Empurra a linha de frente', { k:'a', area:'front', act:'empurrar' }),
      tr('Atinge a linha de frente', { k:'a', area:'front' }), tr('Sela habilidades (Isolado)', { k:'a', area:'single', hit:'isolado' }),
      tr('Zona de fogo (todos Queimado)', { k:'a', area:'all', hit:'queimado' }), tr('Dissipa os bônus', { k:'a', area:'single', act:'dissipar' }),
      tr('Raio concentrado', { k:'a', area:'single' })],
    canalizadores: [tr('Transfere a própria vida (cura e Sacrifício)', { k:'s', area:'single', mend:1, act:'sacrificio' }), tr('Fúria no aliado', { k:'s', area:'single', aid:'furia' }),
      tr('Drena o alvo', { k:'a', area:'single', act:'drenar' }), tr('Feixe direto', { k:'a', area:'single' }), tr('Escudo no aliado', { k:'s', area:'single', aid:'escudo' }),
      tr('Absorção no aliado', { k:'s', area:'single', aid:'absorcao' }), tr('Iguala a vida com o aliado', { k:'s', area:'single', act:'igualar' }),
      tr('Transfere os estados negativos ao alvo', { k:'a', area:'single', act:'transferir' }), tr('Amplia o aliado', { k:'s', area:'single', aid:'ampliado' }),
      tr('Drena e cura todos', { k:'a', area:'single', healAll:1 })],
    suporte: [tr('Cura', { k:'s', area:'single', mend:1 }), tr('Escudo', { k:'s', area:'single', aid:'escudo' }), tr('Fúria no grupo', { k:'s', area:'all', aid:'furia' }),
      tr('Purifica e cura', { k:'s', area:'single', mend:1, act:'limpar' }), tr('Ação extra', { k:'s', area:'single', act:'energia' }),
      tr('Cura a linha de frente', { k:'s', area:'front', mend:1 }), tr('Imunidade (Abençoado)', { k:'s', area:'single', aid:'abencoado' }),
      tr('Escudo no grupo', { k:'s', area:'all', aid:'escudo' }), tr('Impede de cair (Inabalável)', { k:'s', area:'single', aid:'inabalavel' }),
      tr('Regeneração', { k:'s', area:'single', aid:'regen' })],
    artifices: [tr('Barreira (Protegido)', { k:'s', area:'single', aid:'protegido' }), tr('Armadilha', { k:'s', area:'single', act:'armadilha' }), tr('Reforço (Escudo)', { k:'s', area:'single', aid:'escudo' }),
      tr('Fúria no aliado', { k:'s', area:'single', aid:'furia' }), tr('Disparo mecânico perfurante', { k:'a', area:'single', pierce:1 }),
      tr('Restaura (cura)', { k:'s', area:'single', mend:1 }), tr('Escudo em todos', { k:'s', area:'all', aid:'escudo' }),
      tr('Detona carga (tira os bônus)', { k:'a', area:'front', act:'dissipar' }), tr('Bloqueio em área (Escudo na linha de frente)', { k:'s', area:'front', aid:'escudo' }),
      tr('Armas afiadas (Afiado)', { k:'s', area:'single', aid:'afiado' })],
  },
  type: {
    fogo: [tr('Queima', { hit:'queimado' }), tr('Fogo que espalha', { hit:'queimado', spread:30 }), tr('Destrói escudos', { act:'dissipar' }),
      tr('Explosão na linha de frente', { area:'front' }), tr('Fúria', { self:'furia' }), tr('Poder do Fogo (+dano ou +cura)', { power:1 })],
    ar: [tr('Empurra o alvo', { act:'empurrar' }), tr('Esquiva', { self:'esquivo' }), tr('Atinge também quem está atrás (fila)', { area:'line' }),
      tr('Atrasa o alvo (Congelado)', { hit:'congelado' }), tr('Dissipa os bônus', { act:'dissipar' }), tr('Poder do Ar (+dano ou +cura)', { power:1 })],
    eletricidade: [tr('Paralisa (Atordoado)', { hit:'atordoado' }), tr('Salta entre alvos (fila)', { area:'line' }), tr('Deixa Exposto', { hit:'exposto' }),
      tr('Eletrocuta', { hit:'eletrocutado' }), tr('Interrompe (Enlameado)', { hit:'enlameado' }), tr('Poder da Eletricidade (+dano ou +cura)', { power:1 })],
    agua: [tr('Encharca (Molhado)', { hit:'molhado' }), tr('Purifica e cura a si', { heal:1, act:'limparSi' }), tr('Enfraquece o alvo', { hit:'fraco' }),
      tr('Congela', { hit:'congelado' }), tr('Cura todos os seus', { healAll:1 }), tr('Poder da Água (+dano ou +cura)', { power:1 })],
    planta: [tr('Envenena', { hit:'veneno' }), tr('Imobiliza (Atordoado)', { hit:'atordoado' }), tr('Drena vida', { act:'drenar' }),
      tr('Enlameia', { hit:'enlameado' }), tr('Devolve dano (Espinhos)', { self:'espinhos' }), tr('Poder da Planta (+dano ou +cura)', { power:1 })],
    terra: [tr('Prende no chão (Enlameado)', { hit:'enlameado' }), tr('Escudo', { self:'escudo' }), tr('Derruba (Atordoado)', { hit:'atordoado' }),
      tr('Deixa Exposto', { hit:'exposto' }), tr('Provoca', { self:'provocando' }), tr('Poder da Terra (+dano ou +cura)', { power:1 })],
    vazio: [tr('Bane do campo', { act:'banir' }), tr('Anula bônus e escudos', { act:'dissipar' }), tr('Silencia (Isolado)', { hit:'isolado' }),
      tr('Consome a Vida máxima', { act:'ferir' }), tr('Fica Oculto', { self:'oculto' }), tr('Poder do Vazio (+dano ou +cura)', { power:1 })],
  },
};
// os 3 eixos dos Traços (a ordem de def.abil[i].tr) e de onde vem cada um na carta
const TR_AXES = [{ k:'race', n:'Raça' }, { k:'cls', n:'Classe' }, { k:'type', n:'Elemento' }];

/* Contas de desenvolvedor (Editor de Cartas): definidas no servidor, na tabela `devs` (ver supabase/cards.sql). */

/* ---------------- regras da batalha (números para balancear) ---------------- */
const RULES = {
  actionsPerTurn: 1, // ataques por turno: só 1 personagem ataca por turno (colocar personagens, usar itens e habilidades de cura/defesa é à vontade)
  endTurnOnAct: true, // atacar encerra o turno (cura, defesa e outros suportes não): primeiro colocar, usar itens e suportes, por último atacar
  hand: 5,          // cartas na mão inicial
  fieldMax: 6,      // limite de personagens em campo = número do turno da partida (quem começa: 1, 3, 5…; o outro: 2, 4, 6…), até fieldMax. Não há preparação: o campo começa vazio
  waitOnEnter: true, // quem entra em campo só age no seu turno seguinte
  turnSeconds: 60,  // tempo de cada turno; acabou, a vez passa para o outro jogador
  strikesToLose: 3, // partidas online: quem deixar o tempo acabar tantas vezes seguidas perde
};

/* Efeitos que duram (estados). Cada um é definido pelo que FAZ, não por um nome: "−3 de vida por 2 turnos" pode ser veneno,
   fogo, choque… O nome fica livre para a carta. A chave (veneno, furia…) só existe no código.
   Negativos acabam no fim do turno de quem sofre; positivos acabam no início do próximo turno de quem recebeu (protegem
   durante o turno do oponente). Numa habilidade o efeito é [chave, turnos, força, chance].
   n = a ação, para as listas e avisos · say(força) = a frase da carta, que continua com "por N turnos" e serve para um ou
   vários ("Alvo: …", "Aliados: …") · d = explicação
   pow = a força quando a carta não diz outra (sem pow = sem número) e lbl o nome dela no Editor
   tick = PV por turno · out/inc = dano causado/recebido · freeze = as habilidades não recarregam
   spread = a carta pode dar uma chance (%) de passar para um aliado vizinho · blocks = efeito que não pega (e que é apagado)
   bleed = perde PV ao usar uma habilidade · noheal = não pode ser curado · slow = recarga 1 turno mais longa
   late = só ajuda no turno de quem ataca: vindo de um ataque (que encerra o turno), conta a partir do próximo turno dele
   hp = quanto o estado pesa na regra de Vida (sem hp = 1, o normal)
   thorns = quem acerta recebe dano · ward = não pega estados negativos novos · leech = recupera PV a cada ataque que acerta */
const STATUS = {
  veneno:    { n:'Perde vida por turno', ic:'💔', neg:true,  pow:4, tick:-1, spread:true, lbl:'Vida perdida', say: n => `−${n} de vida`, d:'perde vida no início de cada turno seu' },
  sangrando: { n:'Perde vida ao agir', ic:'🩸', neg:true,  pow:4, bleed:true, lbl:'Vida perdida', say: n => `−${n} de vida a cada habilidade usada`, d:'perde vida cada vez que usa uma habilidade' },
  fraco:     { n:'Causa menos dano', ic:'⬇', neg:true, pow:6, out:-1, lbl:'Dano a menos', say: n => `−${n} de dano causado`, d:'os ataques dele causam menos dano' },
  exposto:   { n:'Recebe mais dano', ic:'🎯', neg:true,  pow:6, late:true, inc:+1, lbl:'Dano a mais', say: n => `+${n} de dano recebido`, d:'recebe mais dano dos ataques' },
  amaldicoado: { n:'Não pode ser curado', ic:'🚫', neg:true, noheal:true, say: () => 'sem receber cura', d:'nenhuma cura funciona nele' },
  congelado: { n:'Recarrega mais devagar', ic:'⏳', neg:true,  slow:true, say: () => 'recarga mais lenta', d:'as habilidades que usar levam 1 turno a mais para recarregar' },
  enlameado: { n:'Não recarrega', ic:'⏸', neg:true,  freeze:true, say: () => 'recarga parada', d:'as habilidades dele não recarregam' },
  atordoado: { n:'Não usa habilidades', ic:'💫', neg:true,  stun:true, hp:2, say: () => 'sem habilidades', d:'não usa habilidades (as passivas continuam valendo)' },
  isolado:   { n:'Não usa habilidades nem passivas', ic:'⛓', neg:true,  stun:true, nopas:true, hp:2, say: () => 'sem habilidades nem passivas', d:'não usa habilidades e as passivas dele não valem' },
  desorientado:{ n:'Pode errar o ataque', ic:'😵', neg:true, daze:true, hp:.5, say: () => '50% de chance de errar ataques', d:'ao atacar, joga uma moeda: se sair coroa, erra' },
  rastreado: { n:'Não pode se esconder', ic:'👁', neg:true,  blocks:'oculto', say: () => 'sem poder se esconder', d:'perde e não recebe o efeito "não pode ser alvo"' },
  furia:     { n:'Causa mais dano', ic:'⚔', neg:false, pow:6, late:true, out:+1, lbl:'Dano a mais', say: n => `+${n} de dano causado`, d:'os ataques dele causam mais dano' },
  escudo:    { n:'Recebe menos dano', ic:'🛡', neg:false, pow:6, inc:-1, lbl:'Dano a menos', say: n => `−${n} de dano recebido`, d:'recebe menos dano dos ataques' },
  protegido: { n:'Recebe metade do dano', ic:'◐', neg:false, half:true, say: () => 'metade do dano recebido', d:'recebe só metade do dano dos ataques' },
  regen:     { n:'Ganha vida por turno', ic:'✚', neg:false, pow:8, tick:+1, lbl:'Vida ganha', say: n => `+${n} de vida`, d:'recupera vida no início de cada turno seu' },
  vampirismo:{ n:'Ganha vida ao acertar', ic:'💞', neg:false, pow:4, late:true, leech:true, lbl:'Vida ganha', say: n => `+${n} de vida a cada ataque que acertar`, d:'recupera vida a cada ataque que acerta' },
  absorcao:  { n:'Ganha vida ao ser atingido', ic:'🌀', neg:false, pow:4, absorb:true, lbl:'Vida ganha', say: n => `+${n} de vida a cada ataque recebido`, d:'recupera vida cada vez que é atingido por um ataque' },
  espinhos:  { n:'Devolve dano', ic:'↩', neg:false, pow:3, thorns:true, lbl:'Dano de volta', say: n => `${n} de dano a quem atacar`, d:'quem ataca este personagem recebe dano' },
  abencoado: { n:'Imune a estados negativos', ic:'✨', neg:false, ward:true, say: () => 'sem receber estados negativos', d:'não recebe estados negativos novos' },
  oculto:    { n:'Não pode ser alvo', ic:'🌫', neg:false, hide:true, say: () => 'sem poder ser alvo', d:'não pode ser alvo de ataques nem de efeitos do adversário' },
  abrigado:  { n:'Não pode ser alvo à distância', ic:'☂', neg:false, shelter:true, say: () => 'sem poder ser alvo à distância', d:'não pode ser alvo de habilidades à distância' },
  provocando:{ n:'Atrai os ataques', ic:'📣', neg:false, taunt:true, say: () => 'alvo obrigatório dos ataques', d:'os ataques e itens de alvo único ou de fila do adversário só podem mirar nele (quando ele está ao alcance)' },
  esquivo:   { n:'Evita o próximo ataque', ic:'💨', neg:false, dodge:true, hp:2, say: () => 'próximo ataque recebido erra', d:'o próximo ataque que receber erra (e o efeito acaba)' },
  inabalavel:{ n:'Não cai abaixo de 1 de vida', ic:'♾', neg:false, endure:true, hp:2, say: () => 'vida não cai abaixo de 1', d:'nenhum dano derruba o personagem enquanto durar' },
  firme:     { n:'Não muda de lugar', ic:'⚓', neg:false, firm:true, hp:.5, say: () => 'sem mudar de lugar', d:'não pode ser empurrado nem mudar de lugar' },
  adaptado:  { n:'Ignora o terreno', ic:'🌍', neg:false, noaura:true, hp:.5, say: () => 'sem efeito do terreno', d:'o estado do terreno não vale para ele' },
  afiado:    { n:'Ignora defesa', ic:'🗡', neg:false, late:true, sharp:true, hp:1.5, say: () => 'ataques ignoram defesa', d:'os ataques dele ignoram reduções de dano' },
  ampliado:  { n:'Próximo ataque atinge a fila', ic:'↔', neg:false, late:true, widen:true, hp:1.5, say: () => 'próximo ataque atinge a fila', d:'o próximo ataque de alvo único dele atinge a fila (e o efeito acaba)' },
};
/* Nomes antigos que faziam a mesma coisa que outro estado: [estado que ficou, força que a carta usava sem dizer]. As cartas
   são convertidas ao abrir (sameSt em js/cards-core.js); aqui ficam só para partidas começadas antes e Traços antigos. */
const STATUS_OLD = { queimado: ['veneno', 5], eletrocutado: ['veneno', 4], molhado: ['exposto', 6] };
for (const k in STATUS_OLD) STATUS[k] = { ...STATUS[STATUS_OLD[k][0]], pow: STATUS_OLD[k][1], old: true };
const STATUS_KEYS = Object.keys(STATUS).filter(k => !STATUS[k].old);   // os que se escolhem no Editor e aparecem nas regras
// efeitos de controle (tiram a vez ou travam o adversário): no máximo um por habilidade feita de Traços (regra C7)
const CONTROL = ['atordoado', 'isolado', 'congelado', 'enlameado', 'desorientado', 'banir', 'devolver', 'empurrar'];

/* Áreas das habilidades: single = alvo único, line = fila (o alvo e quem está atrás/à frente dele),
   front = todos da linha de frente, all = todos. Ataque mira o oponente; Suporte mira os seus personagens.
   none = sem alvo (só itens: habilidades sempre têm área). */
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
/* "Só para": um efeito pode valer só para uma Raça, Classe ou Elemento. w = 'race:bestiais', 'cls:furtivos' ou 'type:fogo'
   ('' = todos). isOf: a carta c é desse grupo? */
const groupOf = w => { const [x, k] = String(w || '').split(':'), A2 = AXES.find(a => a.k === x); return A2 && A2.list.includes(k) ? { x, k, axis: A2.n, n: A2.name(k) } : null; };
const isOf = (c, w) => { const G = groupOf(w); return !G || (!!c && c[G.x] === G.k); };
const onlyText = w => { const G = groupOf(w); return G ? ` (só ${G.n})` : ''; };
// "−3 de vida por 2 turnos (30% de passar a um vizinho) (só Bestiais)"
const stText = ([k, t, n, c, w]) => { const s = STATUS[k];
  return `${s.say(n || s.pow)} por ${turns(t)}${s.spread && c ? ` (${c}% de passar a um vizinho)` : ''}${onlyText(w)}`; };
/* AÇÕES: o que acontece na hora (sem durar). Valem igual em habilidades de personagens e em itens.
   on = 'op' (em cada inimigo atingido: só em Ataque) · 'me' (em cada aliado atingido: só em Suporte) · sem on = geral, uma vez.
   def = quantidade sugerida (sem def = sem número) · turns = turnos sugeridos · min2 = só com 2 ou mais personagens do
   adversário em campo · one = só com alvo único · two = num item, pede um 2º alvo (no lado two), porque não há "este personagem".
   item = só em itens · char = só em habilidades (num item não faz sentido: já existe a mesma ação no personagem escolhido).
   No efeito da carta: act = [ação, quantidade, turnos]. text(n, turnos, alvo) — alvo = { s: 'o alvo', de: 'do alvo' }. */
const cap1 = t => t.charAt(0).toUpperCase() + t.slice(1);
const ACTIONS = {
  banir:       { n:'Banir (vai para o descarte)', on:'op', min2:true, text: (n, t, a) => `Manda ${a.s} para o descarte (se o adversário tiver 2 ou mais personagens em campo).` },
  devolver:    { n:'Devolver à mão', on:'op', min2:true, text: (n, t, a) => `Devolve ${a.s} para a mão do adversário (se ele tiver 2 ou mais personagens em campo).` },
  dissipar:    { n:'Tirar estados positivos', on:'op', text: (n, t, a) => `Tira os estados positivos ${a.de}.` },
  drenar:      { n:'Drenar vida', on:'op', text: (n, t, a) => `${a && a.item ? 'O seu personagem mais ferido' : 'Este personagem'} recupera metade do dano causado.` },
  trocar:      { n:'Trocar a vida', on:'op', one:true, two:'op', text: (n, t, a) => a.item
    ? 'Troca a vida de um personagem seu com a de um personagem do adversário (cada um até a própria vida máxima).'
    : `Troca a vida deste personagem com a ${a.de} (cada um até a própria vida máxima).` },
  limpar:      { n:'Tirar estados negativos', on:'me', text: (n, t, a) => `Tira os estados negativos ${a.de}.` },
  recarregar:  { n:'Recarregar habilidades', on:'me', text: (n, t, a) => `As habilidades ${a.de} ficam prontas para usar.` },
  energia:     { n:'Mais uma habilidade', on:'me', one:true, text: (n, t, a) => `${cap1(a.s)} pode usar mais uma habilidade neste turno.` },
  mover:       { n:'Mudar de lugar', on:'me', one:true, two:'me', item:true, text: () => 'Um personagem seu muda de lugar no campo ou troca de lugar com outro personagem seu.' },
  comprar:     { n:'Comprar cartas', def:2, text: n => `Compra ${n} ${n === 1 ? 'carta' : 'cartas'}.` },
  buscar:      { n:'Buscar personagem', text: () => 'Coloca 1 personagem aleatório do seu baralho na sua mão.' },
  passe:       { n:'Buscar personagem Ouro ou Colorido', text: () => 'Coloca 1 personagem Ouro ou Colorido aleatório do seu baralho na sua mão.' },
  reabastecer: { n:'Reabastecer', def:3, text: n => `Embaralha até ${n} das últimas cartas do seu descarte (menos outros Reabastecimentos) de volta no baralho e compra 1 carta.` },
  efusao:      { n:'Itens de cura voltam', text: () => 'Os itens de cura da sua pilha de descarte voltam para o baralho.' },
  limparTudo:  { n:'Encerrar todos os estados', text: () => 'Encerra todos os estados (positivos e negativos) dos personagens em campo.' },
  vampiro:     { n:'Ganhar vida ao causar dano (todos os seus)', turns:2, text: (n, t) => `Por ${turns(t)}, seus personagens curam metade do dano que causam com habilidades.` },
  buff:        { n:'Mais dano neste turno', def:6, text: n => `Durante este turno, os ataques dos seus personagens causam +${n} de dano.` },
  // ações dos Traços (cartas/matriz-habilidades.md). self = acontece em quem usa a habilidade
  fileira:     { n:'Trocar de fileira (este personagem)', char:true, text: () => 'Este personagem troca de fileira (se houver alguém no lugar, os dois trocam).' },
  empurrar:    { n:'Empurrar para a outra fileira', on:'op', text: (n, t, a) => `Empurra ${a.s} para a outra fileira (se houver lugar).` },
  ferir:       { n:'Ferir a Vida máxima', on:'op', def:6, text: (n, t, a) => `${cap1(a.s)} ${a.one ? 'perde' : 'perdem'} ${n} de Vida máxima.` },
  absorver:    { n:'Puxar os estados negativos do aliado', on:'me', one:true, two:'me', text: (n, t, a) => a.item ? 'Passa os estados negativos de um personagem seu para outro personagem seu.' : `Este personagem puxa para si os estados negativos ${a.de}.` },
  transferir:  { n:'Transferir estados negativos', on:'op', one:true, two:'op', text: (n, t, a) => a.item ? 'Passa os estados negativos de um personagem seu para um personagem do adversário.' : `Passa os estados negativos deste personagem para ${a.s}.` },
  igualar:     { n:'Igualar a vida', on:'me', one:true, two:'me', text: (n, t, a) => a.item ? 'Dois personagens seus ficam com a média das duas Vidas (cada um até a própria Vida máxima).' : `Este personagem e ${a.s} ficam com a média das duas Vidas (cada um até a própria Vida máxima).` },
  revelar:     { n:'Revelar escondidos', text: () => 'Todos os personagens do adversário voltam a poder ser alvo.' },
  armadilha:   { n:'Armadilha', def:9, text: n => `O próximo personagem que o adversário colocar em campo recebe ${n} de dano.` },
  recarregarSi:{ n:'Recarregar (este personagem)', char:true, text: () => 'As outras habilidades deste personagem ficam prontas para usar.' },
  limparSi:    { n:'Tirar estados negativos (este personagem)', char:true, text: () => 'Tira os estados negativos deste personagem.' },
  energiaSi:   { n:'Mais uma habilidade (este personagem)', char:true, text: () => 'Este personagem pode usar mais uma habilidade neste turno.' },
  sacrificio:  { n:'Sacrifício (perde PV)', cost:true, def:5, text: (n, t, a) => a && a.item ? `Em troca, ${a.one ? 'ele perde' : 'eles perdem'} ${n} PV.` : `Este personagem perde ${n} PV.` },
};
/* Condição de dano: +N de dano só quando a condição vale. fx.cond = [condição, N]. user = depende de quem usa a
   habilidade (não existe em item). */
const COND = {
  alvoDe:     { group:true, n:'Alvo de uma Raça, Classe ou Elemento', txt: (n, item, w) => { const G = groupOf(w) || { axis:'Elemento', n:'Fogo' }; return `+${n} de dano se o alvo for ${G.axis === 'Elemento' ? 'do' : 'da'} ${G.axis} ${G.n}.`; } },
  ferido:     { n:'Alvo abaixo da metade da Vida', txt: n => `+${n} de dano se o alvo estiver abaixo da metade da Vida.` },
  maisFerido: { n:'Alvo com menos Vida', txt: n => `+${n} de dano se o alvo for o personagem do adversário com menos Vida.` },
  debuff:     { n:'Alvo com estado negativo', txt: n => `+${n} de dano se o alvo tiver algum estado negativo.` },
  escudo:     { n:'Alvo recebendo menos dano', txt: n => `+${n} de dano se o alvo estiver com redução de dano.` },
  sozinho:    { n:'Alvo sem ninguém ao lado', txt: n => `+${n} de dano se o alvo não tiver ninguém ao lado.` },
  tras:       { n:'Alvo na fileira de trás', txt: n => `+${n} de dano se o alvo estiver na fileira de trás.` },
  vizinhos:   { user:true, n:'Por personagem seu ao lado', only:true, txt: (n, item, w) => `+${n} de dano por personagem seu ao lado deste${onlyText(w)}.` },
  aliados:    { n:'Por personagem seu em campo', only:true, txt: (n, item, w) => `+${n} de dano por ${item ? '' : 'outro '}personagem seu em campo${onlyText(w)}.` },
  perdido:    { user:true, n:'A cada 10 PV perdidos', txt: n => `+${n} de dano a cada 10 PV que este personagem perdeu.` },
  estreia:    { user:true, n:'Primeira habilidade em campo', txt: n => `+${n} de dano na primeira habilidade que este personagem usar em campo.` },
};
/* BASE ÚNICA DE EFEITOS: tudo o que uma habilidade ou um item pode fazer além do dano e da cura principais. As
   habilidades e os itens usam estas mesmas peças, montadas por joinFx (js/cards-core.js).
   Um efeito é escrito { k, t: turnos, n: força ou quantidade, c: chance de espalhar }, com k = 'lugar:nome':
   hit (no alvo), aid (no aliado atingido), bane (custo no aliado atingido), self (em si), allies (em todos os seus) + estado ·
   act + ação · cond + condição de dano · e, sem nome, pierce, notaunt, heal (em si) e healAll (em todos os seus).
   w = só para uma Raça, Classe ou Elemento (ver groupOf); serve nos que atingem outros personagens (fxInfo().only). */
const FX_PLACES = { hit:'Estado no alvo', aid:'Estado no aliado', self:'Estado em si mesmo', allies:'Estado em todos os seus', bane:'Custo: estado negativo no aliado' };
const FX_LIST = [
  ...Object.keys(FX_PLACES).flatMap(f => STATUS_KEYS.filter(s => STATUS[s].neg === (f === 'hit' || f === 'bane')).map(s => `${f}:${s}`)),
  ...Object.keys(ACTIONS).map(k => 'act:' + k), 'pierce', 'notaunt', ...Object.keys(COND).map(k => 'cond:' + k), 'heal', 'healAll',
];
const FX_MISC = { pierce:['Golpe', 'Ignora defesa e bloqueio'], notaunt:['Golpe', 'Ignora quem atrai ataques'], heal:['Cura', 'Cura em si mesmo', 5], healAll:['Cura', 'Cura em todos os seus', 3] };
// um efeito por extenso: { g: grupo, n: nome, t: turnos sugeridos (0 = não usa), num: [rótulo, valor sugerido, máximo] (sem num = sem número), c: chance sugerida, sp: aceita chance de passar a um vizinho }
function fxInfo(k) {
  const [f, x] = k.split(':');
  if (FX_PLACES[f]) { const s = STATUS[x]; return { g: FX_PLACES[f], n: `${s.ic} ${s.n}`, t: f === 'hit' || f === 'aid' ? 2 : 1, num: s.pow ? [s.lbl, s.pow, 20] : null, c: 0, only: f !== 'self', sp: f === 'hit' && !!s.spread, d: cap1(s.d) }; }
  if (f === 'act') { const A2 = ACTIONS[x]; return { g:'Ação na hora', n: A2.n, t: A2.turns || 0, num: A2.def != null ? ['Quantidade', A2.def, 50] : null, c: 0, only: !!A2.on && !A2.two && !A2.item && x !== 'drenar' }; }
  if (f === 'cond') return { g:'Dano a mais com condição', n: COND[x].n, t: 0, num: ['Dano a mais', 6, 30], c: 0, only: !!COND[x].only || !!COND[x].group, group: !!COND[x].group };
  const m = FX_MISC[k]; return { g: m[0], n: m[1], t: 0, num: m[2] ? ['Cura', m[2], 60] : null, c: 0, only: k === 'healAll' };
}
const newFx = k => { const i = fxInfo(k); return { k, t: i.t || 1, n: i.num ? i.num[1] : 0, c: i.c, ...(i.group ? { w: 'type:fogo' } : {}) }; };
// quantidade e turnos de uma ação (os da carta ou os sugeridos)
const actN = a => (a ? +a[1] || (ACTIONS[a[0]] || {}).def || 0 : 0);
const actT = a => (a ? Math.max(1, +a[2] || (ACTIONS[a[0]] || {}).turns || 1) : 1);
const actText = (a, who) => { const A2 = a && ACTIONS[a[0]]; return A2 ? A2.text(actN(a), actT(a), who).replace(/\.$/, onlyText(a[3]) + '.') : ''; };
// como o texto chama quem é atingido (habilidade de personagem ou item; um alvo ou vários)
function whoText(area, support, item) {
  const one = area === 'single';
  if (item) {
    if (support) return one ? { s: 'um personagem seu', de: 'de um personagem seu', a: 'a um personagem seu', item } : { s: 'seus personagens', de: 'dos seus personagens', a: 'aos seus personagens', item };
    if (one) return { s: 'um personagem do adversário', de: 'de um personagem do adversário', a: 'a um personagem do adversário', item };
    const w = area === 'front' ? 'da linha de frente do adversário' : area === 'line' ? 'de uma fila do adversário' : 'do adversário';
    return { s: `os personagens ${w}`, de: `dos personagens ${w}`, a: `aos personagens ${w}`, item };
  }
  if (support) return one ? { s: 'o aliado', de: 'do aliado' } : { s: 'os aliados', de: 'dos aliados' };
  return one ? { s: 'o alvo', de: 'do alvo' } : { s: 'os atingidos', de: 'dos atingidos' };
}
// "o alvo" -> "Alvo", para começar a frase ("Alvo: −3 de vida por 2 turnos.")
const noArt = t => cap1(t.replace(/^(o|os) /, ''));
/* Texto dos efeitos. A área não é escrita: a grade antes do nome já mostra os alvos (e a cor, o nível).
   item = texto de item (não há "este personagem": quem usa é o jogador) */
function fxText(area, fx, support, item) {
  const t = [], one = area === 'single', sts = v => joinE(fxL(v).map(stText));
  // num item, quem é atingido é dito por extenso uma vez ("um personagem do adversário"); depois vira "o alvo" ou "o aliado"
  // (item = 'named': o texto do dano já disse)
  const long = { ...whoText(area, support, item), one }, short = { ...whoText(area, support), a: one ? 'ao aliado' : 'aos aliados', item, one };
  let w = item === 'named' ? short : long;
  const put = f => { const x = f(w); if (x) t.push(x); if (item && [long.s, long.de, long.a].some(y => y && (x || '').toLowerCase().includes(y))) w = short; };
  const acts = () => fxL(fx.act).forEach(a => put(o => actText(a, o)));
  if (support) {
    if (!item) long.a = short.a;
    if (fx.coin) t.push('Jogue uma moeda: se sair coroa, não faz efeito.');
    if (fx.mend) put(o => `Cura ${fx.mend} ${o.de}.`);
    if (fx.aid) put(o => `${noArt(o.s)}: ${sts(fx.aid)}.`);
    if (fx.allies) t.push(`Seus personagens: ${sts(fx.allies)}.`);
    if (fx.healAll) t.push(`Cura ${fx.healAll} de todos os seus personagens${onlyText(fx.healAllW)}.`);
    if (fx.bane) put(o => `Em troca, ${o.s}: ${sts(fx.bane)}.`);
    acts();
    return t.join(' ');
  }
  if (fx.coin) t.push(area === 'none' ? 'Jogue uma moeda: se sair coroa, não faz efeito.' : 'Jogue uma moeda: se sair coroa, não causa dano.');
  if (fx.cond && COND[fx.cond[0]]) t.push(COND[fx.cond[0]].txt(fx.cond[1], item, fx.cond[2]));
  if (fx.pierce) t.push('Ignora defesa e bloqueio.');
  if (fx.notaunt) t.push('Pode mirar em qualquer um, mesmo se alguém atrair os ataques.');
  if (fx.hit) put(o => `${noArt(o.s)}: ${sts(fx.hit)}.`);
  acts();
  if (fx.self) t.push(`Este personagem: ${sts(fx.self)}.`);
  if (fx.allies) t.push(`Seus personagens: ${sts(fx.allies)}.`);
  if (fx.heal) t.push(`Cura ${fx.heal} deste personagem.`);
  if (fx.healAll) t.push(`Cura ${fx.healAll} de todos os seus personagens${onlyText(fx.healAllW)}.`);
  return t.join(' ');
}
/* A(nome, nível, dano, área, efeitos) = ataque · Sp(nome, nível, área, efeitos) = suporte nos seus personagens
   (efeitos de suporte: mend = cura, aid = [estado positivo, turnos]). O nível (1 a 3) é a recarga, ver LEVELS. */
const A  = (name, pa, dmg, area, fx, support) => ({ name, pa, dmg: support ? 0 : dmg, area, fx: fx || {}, support: !!support, text: fxText(area, fx || {}, support) });
const Sp = (name, pa, area, fx) => A(name, pa, 0, area, fx, true);
/* Dois tipos de carta: Personagens (cr) e Itens, as cartas utilizáveis (it). Ainda não existem evoluções.
   cr(id, nome, 'elemento/raça/classe', PV, alcance 'melee'|'mid'|'ranged', habilidades, raridade, pacote, passivas)
   O alcance é de cada habilidade: o de cr vale para as habilidades que não dizem o seu (a.range).
   Não há mais ataque básico nem defesa própria: o personagem age só pelas habilidades. */
/* alcance sugerido pela classe (usado no Editor) */
const CLASS_RANGE = { vanguarda:'melee', furtivos:'melee', atiradores:'ranged', conjuradores:'ranged', canalizadores:'ranged', suporte:'ranged', artifices:'melee' };
const cr = (id, name, erc, hp, range, attacks, rarity, pack, passives) => {
  const [type, race, cls] = erc.split('/');
  attacks = attacks.map(a => ({ ...a, range: a.range || range }));
  return { id, name, kind:'criatura', type, race, cls, hp, attacks, rarity, pack, passives: passives || [], img: null };
};
const atksOf = c => c.kind !== 'criatura' ? [] : c.attacks;
/* Habilidades passivas: valem o tempo todo, sem gastar a ação do turno. Na carta: { k, n, name }. Como em STATUS, são a ação,
   com as mesmas frases: o nome (name) é livre, e sem ele a carta mostra só "Passiva". */
const PASSIVES = {
  couraca:  { n:'Recebe menos dano', def:3, text: n => `−${n} de dano recebido.` },
  espinhos: { n:'Devolve dano', def:4, text: n => `${n} de dano a quem atacar.` },
  vigor:    { n:'Ganha vida por turno', def:4, text: n => `+${n} de vida por turno.` },
  lider:    { n:'Os outros causam mais dano', def:3, only:true, text: (n, w) => `Seus outros personagens${onlyText(w)}: +${n} de dano causado.` },
};
const passiveText = p => (PASSIVES[p.k] || PASSIVES.couraca).text(+p.n || 0, p.w);
/* Itens (cartas utilizáveis): efeito + quantidade. O texto da carta sai do efeito.
   aim = em quem se usa ('me' = um personagem seu, 'op' = um do adversário, sem aim = sem escolher alvo);
   two = segundo alvo ('me' = um espaço do seu campo, 'op' = um personagem do adversário).
   turns = turnos sugeridos (o efeito que dura; no Editor dá para mudar). text(n, turnos) */
const half = n => Math.ceil(n / 2);
const thisTurn = t => (t > 1 ? `por ${turns(t)}` : 'neste turno'), untilNext = t => (t > 1 ? `por ${turns(t)}` : 'até o seu próximo turno');
const ITEM_FX = {
  espada:     { n:'Espada',             def:7,  aim:'me', turns:1, text: (n, t) => `Um personagem seu ganha +${n} de ataque ${thisTurn(t)}.` },
  adaga:      { n:'Adaga',              def:7,  aim:'op', text: n => `Cause ${n} de dano direto a um personagem do adversário.` },
  machado:    { n:'Machado',            def:14, aim:'me', turns:1, text: (n, t) => `Um personagem seu ganha +${n} de ataque ${thisTurn(t)} e −${half(n)} de defesa ${t > 1 ? `por ${turns(t + 1)}` : 'até o fim do seu próximo turno'}.` },
  arco:       { n:'Arco',               def:7,  aim:'op', text: n => `Cause ${n} de dano a um personagem do adversário, ignorando defesa e bloqueio.` },
  bomba:      { n:'Bomba',              def:7,             text: n => `Cause ${n} de dano a todos os personagens do adversário.` },
  capacete:   { n:'Capacete',           def:7,  aim:'me', turns:2, text: (n, t) => `Um personagem seu ganha +${n} de defesa ${untilNext(t)}.` },
  armadura:   { n:'Armadura',           def:7,  aim:'me', turns:2, text: (n, t) => `Um personagem seu ganha +${n} de defesa ${untilNext(t)}.` },
  bota:       { n:'Bota',                       aim:'me', two:'me', text: () => 'Um personagem seu muda de lugar no campo ou troca de lugar com outro personagem seu.' },
  escudo:     { n:'Escudo',                     aim:'me', turns:1, text: (n, t) => `Um personagem seu recebe só metade do dano dos ataques ${untilNext(t)}.` },
  manto:      { n:'Manto',                      aim:'me', turns:1, text: (n, t) => `Um personagem seu não pode ser alvo de ataques nem de efeitos do adversário ${untilNext(t)}.` },
  heal:       { n:'Poção (curar)',      def:21, aim:'me', text: n => `Cure ${n} de dano de um dos seus personagens.` },
  cleanse:    { n:'Elixir (remover estados negativos)', aim:'me', text: () => 'Remova todos os estados negativos de um dos seus personagens.' },
  veneno:     { n:'Pote de Veneno',     def:7,  aim:'op', turns:2, text: (n, t) => `Um personagem do adversário: −${n} de vida por ${turns(t)}.` },
  energia:    { n:'Pote de Energia',            aim:'me', text: () => 'Um personagem seu pode usar mais uma habilidade neste turno.' },
  seek:       { n:'Pergaminho (buscar personagem)',     text: () => 'Coloque 1 personagem aleatório do seu baralho na sua mão.' },
  amuleto:    { n:'Amuleto',                    aim:'op', text: () => 'Envie um personagem do adversário do campo para o descarte (ele precisa ter pelo menos 2 em campo).' },
  anel:       { n:'Anel',                       aim:'me', two:'op', text: () => 'Troque a vida de um personagem seu com a de um personagem do adversário (cada um até a própria vida máxima).' },
  ampulheta:  { n:'Ampulheta',                          text: () => 'Encerre todos os estados (positivos e negativos) dos personagens em campo.' },
  efusao:     { n:'Efusão de cura',                     text: () => 'Os itens de cura da sua pilha de descarte voltam para o baralho.' },
  reabastecer:{ n:'Reabastecimento',    def:3,           text: n => `Embaralhe até ${n} das últimas cartas do seu descarte (menos outros Reabastecimentos) de volta no baralho e compre 1 carta.` },
  retirada:   { n:'Retirada Forçada',           aim:'op', text: () => 'Devolva um personagem do adversário do campo para a mão dele (ele precisa ter pelo menos 2 em campo).' },
  isolamento: { n:'Isolamento',                 aim:'op', turns:2, text: (n, t) => `Um personagem do adversário não pode usar habilidades e perde as passivas por ${turns(t)}.` },
  vampiro:    { n:'Presa de vampiro',           turns:2, text: (n, t) => `Por ${turns(t)}, seus personagens curam metade do dano que causam com habilidades.` },
  passe:      { n:'Passe de Batalha',                   text: () => 'Coloque 1 personagem Ouro ou Colorido aleatório do seu baralho na sua mão.' },
  draw:       { n:'Comprar cartas',     def:2,           text: n => `Compre ${n} ${n === 1 ? 'carta' : 'cartas'}.` },
  buff:       { n:'Mais dano neste turno', def:6,        text: n => `Durante este turno, os ataques dos seus personagens causam +${n} de dano.` },
  ready:      { n:'Recarregar habilidades', aim:'me',    text: () => 'As habilidades de um dos seus personagens ficam prontas para usar.' },
};
/* Os efeitos de item acima nas peças comuns (as mesmas das habilidades): { support, area, dmg, fx }.
   Itens antigos (só com `effect`) jogam assim; o texto continua o de ITEM_FX. */
function itemUse(effect, n, t) {
  n = +n || 0; t = Math.max(1, +t || (ITEM_FX[effect] || {}).turns || 1);
  const U = (support, area, dmg, fx) => ({ support, area, dmg, fx }), me = fx => U(true, 'single', 0, fx), op = (dmg, fx = {}) => U(false, 'single', dmg, fx);
  const gen = (k, x = 0, y = 0) => U(false, 'none', 0, { act: [k, x, y] });
  switch (effect) {
    case 'espada':    return me({ aid: ['furia', t, n] });
    case 'machado':   return me({ aid: ['furia', t, n], bane: ['exposto', t + 1, half(n)] });
    case 'capacete': case 'armadura': return me({ aid: ['escudo', t, n] });
    case 'escudo':    return me({ aid: ['protegido', t] });
    case 'manto':     return me({ aid: ['oculto', t] });
    case 'heal':      return me({ mend: n });
    case 'cleanse':   return me({ act: ['limpar'] });
    case 'energia':   return me({ act: ['energia'] });
    case 'ready':     return me({ act: ['recarregar'] });
    case 'bota':      return me({ act: ['mover'] });
    case 'adaga':     return op(n);
    case 'arco':      return op(n, { pierce: true });
    case 'bomba':     return U(false, 'all', n, {});
    case 'veneno':    return op(0, { hit: ['veneno', t, n] });
    case 'isolamento':return op(0, { hit: ['isolado', t] });
    case 'amuleto':   return op(0, { act: ['banir'] });
    case 'retirada':  return op(0, { act: ['devolver'] });
    case 'anel':      return op(0, { act: ['trocar'] });
    case 'ampulheta': return gen('limparTudo');
    case 'vampiro':   return gen('vampiro', 0, t);
    case 'efusao':    return gen('efusao');
    case 'reabastecer': return gen('reabastecer', n);
    case 'seek':      return gen('buscar');
    case 'passe':     return gen('passe');
    case 'buff':      return gen('buff', n);
    default:          return gen('comprar', n || 2);
  }
}
const ITEM_LEGACY = { draw2:['draw', 2], heal50:['heal', 25], heal20:['heal', 10], buff20:['buff', 6], pa2:['ready', 0], pa:['ready', 0], cleanse:['cleanse', 0], seekBasic:['seek', 0] };
const itemText = (e, n, t) => { const f = ITEM_FX[e] || ITEM_FX.draw; return f.text(+n || 0, +t || f.turns || 1); };
const it = (id, name, effect, n, rarity, t) =>
  ({ id, name, kind:'item', effect, n, t: t || (ITEM_FX[effect] || {}).turns || 0, use: itemUse(effect, n, t), text: itemText(effect, n, t), rarity, pack:'todos', img: null });
const M = 'melee', R = 'ranged';

/* Cartas do jogo: começa vazio. As cartas são criadas no Editor e publicadas pela Área do desenvolvedor
   (tabela cards no servidor); o jogo as baixa ao entrar (loadOfficial). Cartas de teste: tests/test-cards.js. */
const CARDS = [];

/* Pacotes, Batalha de Progressão, missões e economia: estes são os PADRÕES. Quando um desenvolvedor publica
   pela Área do desenvolvedor, o jogo baixa a versão do servidor (tabela `content`) e troca estas listas (applyContent).
   Pacote: price = moedas quando não há energia; cards = cartas que podem sair (vazio = as marcadas com o pacote no Editor
   + "Todos os pacotes"); active = false tira da loja sem apagar as cartas de ninguém.
   art = cartas da estampa, a 1ª na frente (até 3; vazio = símbolo do elemento); feat = destaques acima do pacote
   na tela de abrir (até 5; vazio = as mais raras). */
const PACKS = [];   // os pacotes são criados e publicados na Área do desenvolvedor → Pacotes
/* código do pacote no rodapé da carta ("003/040 • PT • A2"). Carta de todos os pacotes = TD.
   Se dois pacotes têm o mesmo código (ou nenhum), o que vem depois ganha o próximo livre (A1, A2…). */
function packCodes() {
  const used = new Set(), out = {};
  PACKS.forEach(p => { let c = String(p.code || '').trim().toUpperCase(); if (!c || used.has(c)) { let n = 1; while (used.has('A' + n)) n++; c = 'A' + n; } used.add(c); out[p.id] = c; });
  return out;
}
const packCode = id => (!id || id === 'todos' ? 'TD' : packCodes()[id] || 'TD');
const nextPackCode = list => { let n = 1; while ((list || PACKS).some(p => String(p.code || '').toUpperCase() === 'A' + n)) n++; return 'A' + n; };
// valores gerais (o servidor usa os mesmos quando nada foi publicado)
const ECONOMY = { giftGold: 6, packGold: 12, winExp: 25, loseExp: 10, pvpWinExp: 25, pvpLoseExp: 10,
  guildGoal: 50, guildGold: 20, guildMax: 20,
  deckMin: 20, deckMax: 20, copiesMax: 3,   // baralho do jogador: mínimo e máximo de cartas, cópias de uma mesma carta
  event: null };   // banner de evento da tela inicial: { on, title, text, type, card, to, from, until }

const DECK_TYPES = ELEMENTS;
const DECK_NAMES = { fogo:'Baralho Chamas', ar:'Baralho Ventos', eletricidade:'Baralho Trovão', agua:'Baralho Marés', planta:'Baralho Floresta', terra:'Baralho Rocha', vazio:'Baralho Vazio' };

/* Batalha de Progressão, em ordem (cada um libera o próximo). level = nível mínimo do jogador;
   deck = cartas do oponente (vazio = baralho automático do elemento); expWin/expLose = EXP; firstGold = moedas na 1ª vitória. */
const OPP = (id, name, type, diff, boss, level = 1) => ({ id, name, type, diff, boss, level, deck: [], expWin: 25, expLose: 10, firstGold: 0 });
const OPPONENTS = [
  OPP('o1', 'Baralho Serpe',           'agua',         'Iniciante',     ''),
  OPP('o2', 'Baralho Lobo Tempestade', 'eletricidade', 'Iniciante',     ''),
  OPP('o3', 'Baralho Gladiador',       'terra',        'Intermediário', ''),
  OPP('o4', 'Baralho Guardião',        'planta',       'Intermediário', ''),
  OPP('o5', 'Baralho Fênix',        'fogo',         'Avançado',      ''),
  OPP('o6', 'Baralho Lich',         'vazio',        'Avançado',      ''),
  OPP('o7', 'Baralho Espectro',     'ar',           'Especialista',  ''),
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
/* Outros "stat" (contados no servidor): friends = amigos adicionados, guild_join = entrar numa guilda,
   friend_battles/friend_wins = partidas/vitórias com amigos, ranked/ranked_wins = partidas/vitórias na Ranqueada,
   rank_pos = chegar ao top N da Ranqueada (melhor posição no período; temporada = o mês),
   prog_battles/prog_wins = batalhas/vitórias na Progressão; prog_wins com opp = vitórias contra aquele oponente. */
// estatística que a missão conta (vitórias contra um oponente escolhido = 'pw:<id>', igual ao servidor)
const missionKey = m => (m.stat === 'prog_wins' && m.opp ? 'pw:' + m.opp : m.stat);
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

/* Monta um baralho de 20 cartas a partir de um tipo: os personagens do tipo, os itens e, se faltar, outros
   personagens (2 cópias de cada). Sem cartas no jogo, o baralho sai vazio. */
function buildDeck(type) {
  type = typeKey(type);
  const ids = [], put = c => { if (ids.length < 20) ids.push(c.id, c.id); };
  const live = CARDS.filter(c => c.active !== false);
  live.filter(c => c.kind === 'criatura' && c.type === type).forEach(put);
  live.filter(c => c.kind !== 'criatura').forEach(put);
  live.filter(c => c.kind === 'criatura' && c.type !== type).forEach(put);
  return ids.slice(0, 20);
}

/* Cenários de batalha. Cada oponente da Progressão escolhe o seu (campo arena); sem escolha = o primeiro.
   scene = tipo do cenário (SCENES): o desenho que cobre a tela inteira da batalha (sem círculo no meio)
   ground/ground2 = chão e detalhes do chão · accent/accent2 = o elemento do tipo (árvores, rochas, água, tapete…)
   light = cor da luz · fx = animação (folhas, água correndo, tochas, neve, brasas)
   img = imagem de fundo (cobre a tela toda, no lugar do desenho; vazio = o desenho do tipo) */
const SCENES = {
  floresta: { n:'Floresta',         ground:'#6f9a4a', ground2:'#3f6a2c', accent:'#2f6b2a', accent2:'#1d4520', light:'#fff2b0',
              lbl:{ ground:'Grama', ground2:'Grama escura', accent:'Copas das árvores', accent2:'Sombra das copas' } },
  canion:   { n:'Cânion',           ground:'#d59a5c', ground2:'#a8683a', accent:'#b05a2f', accent2:'#6e3219', light:'#ffd9a0',
              lbl:{ ground:'Areia', ground2:'Manchas da areia', accent:'Paredões', accent2:'Fendas e sombras' } },
  rio:      { n:'Rio',              ground:'#79a856', ground2:'#c8b07a', accent:'#3d9ad1', accent2:'#1f5f9a', light:'#ffffff',
              lbl:{ ground:'Margens (grama)', ground2:'Areia da margem', accent:'Água', accent2:'Fundo do rio' } },
  castelo:  { n:'Castelo',          ground:'#8a8f99', ground2:'#5d626c', accent:'#9c2a2a', accent2:'#e0b44a', light:'#ffb050',
              lbl:{ ground:'Piso de pedra', ground2:'Juntas e muralhas', accent:'Tapete e estandartes', accent2:'Dourado' } },
  gelo:     { n:'Montanha gelada',  ground:'#e6f2fa', ground2:'#b4d2e6', accent:'#8cc6e8', accent2:'#2f5a6e', light:'#d8f4ff',
              lbl:{ ground:'Neve', ground2:'Sombras da neve', accent:'Gelo', accent2:'Pinheiros' } },
  vulcao:   { n:'Vulcão',           ground:'#3a2a26', ground2:'#1e1513', accent:'#ff6a1a', accent2:'#ffcf4a', light:'#ff8a3a',
              lbl:{ ground:'Rocha', ground2:'Rocha escura', accent:'Lava', accent2:'Brilho da lava' } },
};
const SCENE_COLORS = ['ground', 'ground2', 'accent', 'accent2', 'light'];
const scenePreset = (scene, o = {}) => { const S0 = SCENES[scene] || SCENES.floresta; return { scene: SCENES[scene] ? scene : 'floresta', ...Object.fromEntries(SCENE_COLORS.map(f => [f, S0[f]])), fx: true, img: '', ...o }; };
const ARENAS = [
  { id:'floresta', name:'Floresta',        ...scenePreset('floresta') },
  { id:'canion',   name:'Cânion',          ...scenePreset('canion') },
  { id:'rio',      name:'Rio',             ...scenePreset('rio') },
  { id:'castelo',  name:'Castelo',         ...scenePreset('castelo') },
  { id:'gelo',     name:'Montanha gelada', ...scenePreset('gelo') },
  { id:'vulcao',   name:'Vulcão',          ...scenePreset('vulcao') },
];
// valores de um cenário novo
const ARENAS_DEFAULT = { id: '', name: '', ...scenePreset('floresta') };
// cenário pronto para desenhar: tipo válido e cores (os cenários antigos, de arena redonda, viram um tipo novo)
function arenaFix(a) {
  a = a || {};
  const old = { coliseu: 'castelo', gelo: 'gelo', clareira: 'floresta' };
  const scene = SCENES[a.scene] ? a.scene : old[a.id] || 'castelo', S0 = SCENES[scene];
  const hex = v => /^#[0-9a-f]{6}$/i.test(v || '');
  return { ...a, scene, ...Object.fromEntries(SCENE_COLORS.map(f => [f, a.scene && hex(a[f]) ? a[f] : S0[f]])), fx: a.fx !== false };
}
const arenaOf = id => arenaFix(ARENAS.find(a => a.id === id) || ARENAS[0]);

/* Mapa da campanha (Progressão): cada oponente tem posição x, y (0 a 100, em % do mapa) e caminhos (next = ids).
   Um oponente libera quando nenhum caminho chega nele (é um começo) ou quando quem tem caminho até ele foi vencido
   (e o nível do jogador basta). Sem nenhum caminho no mapa, vale a ordem da lista. MAP = fundo do mapa. */
const MAP = { color:'#4f8a4c', img:'' };
// posições e caminhos que valem (os que faltam são preenchidos em zigue-zague, na ordem da lista)
function mapNodes(list = OPPONENTS) {
  const n = list.length, linked = list.some(o => Array.isArray(o.next) && o.next.length);
  return list.map((o, i) => ({ o, i,
    x: o.x != null && o.x !== '' ? Math.min(96, Math.max(4, +o.x)) : [24, 62, 78, 46, 18, 40, 74][i % 7],
    y: o.y != null && o.y !== '' ? Math.min(97, Math.max(3, +o.y)) : Math.round(92 - (n > 1 ? i * 84 / (n - 1) : 0)),
    next: linked ? (o.next || []).filter(id => list.some(x => x.id === id && x.id !== o.id)) : (i < n - 1 ? [list[i + 1].id] : []) }));
}
// o oponente está liberado? (beaten = ids vencidos; level = nível do jogador)
function oppOpen(o, beaten, level, list = OPPONENTS) {
  if (level < (o.level || 1)) return false;
  const from = mapNodes(list).filter(nd => nd.next.includes(o.id));
  return !from.length || from.some(nd => beaten[nd.o.id]);
}

/* Conteúdo publicado pela Área do desenvolvedor: troca as listas acima mantendo os mesmos objetos */
const CONTENT_LISTS = { packs: PACKS, opponents: OPPONENTS, missions: MISSIONS, arenas: ARENAS };
function applyContent(key, value) {
  if (key === 'economy') { if (value && typeof value === 'object') Object.assign(ECONOMY, value); return; }
  if (key === 'map') { if (value && typeof value === 'object') Object.assign(MAP, value); return; }
  if (key === 'traits') return;   // as folgas de Raça, Classe e Elemento saíram (dezembro de 2026): conteúdo antigo é ignorado
  const list = CONTENT_LISTS[key];
  if (list && Array.isArray(value)) list.splice(0, list.length, ...value);
}
// pacotes à venda (os desativados saem da loja)
const shopPacks = () => PACKS.filter(p => p.active !== false);
const packPrice = pk => Math.max(1, pk && pk.price != null ? +pk.price : ECONOMY.packGold);   // nunca de graça
// cartas que podem sair num pacote
// a carta pode sair neste pacote? (as escolhidas no pacote; sem escolha, as marcadas com ele no Editor e as de "Todos os pacotes")
const packHas = (pk, c) => (pk && pk.cards && pk.cards.length ? pk.cards.includes(c.id) : c.pack === (pk && pk.id) || c.pack === 'todos');
function packPool(pk) { return CARDS.filter(c => c.active !== false && packHas(pk, c)); }
// a carta tem imagem?
const hasArt = c => !!(c && (c.img || (c.studio && c.studio.chkArt && c.studio.artSrc)));
// cartas da estampa e da fileira de destaques (as que não existem neste aparelho ficam de fora)
const PACK_ART_MAX = 3, PACK_FEAT_MAX = 5;
const packArt = pk => ((pk && pk.art) || []).filter(id => CARD[id]).slice(0, PACK_ART_MAX).map(id => CARD[id]);
function packFeat(pk) {
  const own = ((pk && pk.feat) || []).filter(id => CARD[id]).slice(0, PACK_FEAT_MAX).map(id => CARD[id]);
  return own.length ? own : packPool(pk).sort((a, b) => b.rarity - a.rarity).slice(0, PACK_FEAT_MAX);
}
// baralho do oponente da Batalha de Progressão
const oppDeck = o => (o.deck && o.deck.length ? o.deck.filter(id => typeof CARD === 'undefined' || CARD[id]) : buildDeck(o.type));
