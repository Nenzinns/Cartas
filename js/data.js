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
  { k:'race', n:'Raça',     get list() { return Object.keys(RACES); },   name: k => RACES[k] || axisPretty(k) },
  { k:'cls',  n:'Classe',   get list() { return Object.keys(CLASSES); }, name: k => CLASSES[k] || axisPretty(k) },
];
/* RAÇAS E CLASSES NOVAS: além das 7 de cada lista acima, a carta pode ter uma Raça ou Classe criada no Editor ("+ Nova").
   Não há lista guardada à parte: o jogo aprende os nomes com as próprias cartas de personagem (learnClass, chamado por
   customToCard), no navegador e no servidor. A chave é o nome sem acento e sem espaço ("Dragões" = dragoes). */
const axisSlug = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '');
const axisPretty = k => String(k || '').replace(/^./, c => c.toUpperCase());
function learnAxis(map, txt) {
  const n = String(txt || '').replace(/\s+/g, ' ').trim(); if (!n) return '';
  const k = axisKey(map, n); if (k) return k;
  const s = axisSlug(n); if (s) map[s] = n; return s;
}
function learnClass(cls) {
  const [r = '', c = ''] = String(cls || '').replace(/\{[^}]*\}/g, '').split(/\s*[•·|\/]\s*/);
  learnAxis(RACES, r); learnAxis(CLASSES, c);
}
// +3..−3: quanto `a` ganha (ou perde) contra `b` numa lista em ciclo (0 quando um dos dois não está na lista)
function affinity(list, a, b) {
  const i = list.indexOf(a), j = list.indexOf(b), n = list.length;
  if (i < 0 || j < 0) return 0;
  return AFFINITY[(j - i + n) % n] || 0;
}
// a afinidade pelo ciclo não muda mais o dano (dezembro de 2026). matchup continua para quem ainda pergunta, sempre 0.
function matchup(a, d) { return { parts: [], total: 0 }; }
// efeitos e ações de uma habilidade: um só ([chave, …]) ou uma lista deles (habilidades feitas de Traços)
// porcentagens (Barreira, Refletir…). Nas cartas de antes o número era uma fração 1/n: de 1 a 9 ainda é lido assim (2 = 50%)
const pct = n => (n > 9 ? n : Math.round(100 / Math.max(2, +n || 2)));
const fxL = v => (!v || !v.length ? [] : Array.isArray(v[0]) ? v : [v]);
// "A", "A e B", "A, B e C"
const joinE = l => (l.length < 2 ? l[0] || '' : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1]);
// texto livre ("Arcano", "Suportes", "artifice") -> chave da lista
function axisKey(map, txt) {
  const t = String(txt || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  if (!t) return '';
  if (map[t]) return t;
  const sl = axisSlug(t); if (map[sl]) return sl;   // nome com espaço: "Povo do Mar" = povodomar
  const stem = w => w.replace(/ais$/, 'al').replace(/(es|s)$/, '').replace(/e$/, ''); // Canalizadores = Canalizador
  return Object.keys(map).find(k => stem(k) === stem(t)) || '';
}

/* ---------------- Traços: FORA DE USO (a antiga Matriz de Traços saiu em 21/12/2026; está no histórico do git) ----------------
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
      tr('Tira os bônus', { k:'a', area:'single', act:'dissipar' }), tr('Ataca entre fileiras (perfuração)', { k:'a', area:'line' }),
      tr('Golpe que deixa Exposto', { k:'a', area:'single', hit:'exposto' })],
    atiradores: [tr('Disparo', { k:'a', area:'single' }), tr('Rajada na linha de frente', { k:'a', area:'front' }), tr('Disparo e fica Oculto', { k:'a', area:'single', self:'oculto' }),
      tr('Perfura a coluna (perfuração)', { k:'a', area:'line' }), tr('Dispara e troca de fileira', { k:'a', area:'single', act:'fileira' }),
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
    ar: [tr('Empurra o alvo', { act:'empurrar' }), tr('Esquiva', { self:'esquivo' }), tr('Atinge também quem está atrás (perfuração)', { area:'line' }),
      tr('Atrasa o alvo (Congelado)', { hit:'congelado' }), tr('Dissipa os bônus', { act:'dissipar' }), tr('Poder do Ar (+dano ou +cura)', { power:1 })],
    eletricidade: [tr('Paralisa (Atordoado)', { hit:'atordoado' }), tr('Salta entre alvos (perfuração)', { area:'line' }), tr('Deixa Exposto', { hit:'exposto' }),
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

/* Efeitos que duram (estados). A carta cita o estado pelo nome ("aplica Silenciado") e o que ele faz fica nas regras e na
   legenda. Negativos são como o alvo fica (Silenciado, Exposto); positivos são o que se ganha (Fúria, Escudo).
   Negativos acabam no fim do turno de quem sofre; positivos acabam no início do próximo turno de quem recebeu (protegem
   durante o turno do oponente). Numa habilidade o efeito é [chave, turnos, força, chance].
   n = nome · say(força) = o que faz, para um personagem ("perde 4 de Vida no começo de cada turno") · d = say com a força padrão
   q = estado simples: só soma ou tira dano, Vida ou escudo. Não tem nome na carta, só o número: "+3 de dano", "−3 de Vida" (stName)
   sg = o sinal da força quando ela é escrita na carta ("Fúria +8")
   pow = a força quando a carta não diz outra (sem pow = sem número) e lbl o nome dela no Editor
   tick = Vida por turno · out/inc = dano causado/recebido · freeze = as habilidades não recarregam
   spread = a carta pode dar uma chance (%) de passar para um aliado vizinho · blocks = efeito que não pega (e que é apagado)
   bleed = perde PV ao usar uma habilidade · noheal = não pode ser curado · slow = recarga 1 turno mais longa
   late = só ajuda no turno de quem ataca: vindo de um ataque (que encerra o turno), conta a partir do próximo turno dele
   (o custo de cada estado na regra de Vida fica em HP_ST, js/forge.js)
   thorns = quem acerta recebe dano · ward = não pega estados negativos novos · leech = recupera PV a cada ataque que acerta */
const STATUS = {
  veneno:    { n:'−Vida', q:'Vida', ic:'💔', neg:true,  pow:4, tick:-1, spread:true, lbl:'Vida perdida', sg:'−', say: n => `perde ${n} de Vida no começo de cada turno` },
  sangrando: { n:'Sangrando', ic:'🩸', neg:true,  pow:4, bleed:true, lbl:'Vida perdida', sg:'−', say: n => `perde ${n} de Vida cada vez que usa uma habilidade` },
  fraco:     { n:'−Dano', q:'dano', ic:'⬇', neg:true, pow:3, out:-1, lbl:'Dano a menos', sg:'−', say: n => `causa −${n} de dano` },
  exposto:   { n:'−Escudo', q:'escudo', ic:'🎯', neg:true,  pow:3, late:true, inc:+1, lbl:'Escudo a menos', sg:'−', say: n => `recebe +${n} de dano` },
  amaldicoado: { n:'Amaldiçoado', ic:'🚫', neg:true, noheal:true, say: () => 'não pode ser curado' },
  congelado: { n:'Lento', ic:'⏳', neg:true,  slow:true, say: () => 'as habilidades levam 1 turno a mais para recarregar' },
  enlameado: { n:'Travado', ic:'⏸', neg:true,  freeze:true, say: () => 'as habilidades não recarregam' },
  atordoado: { n:'Silenciado', ic:'💫', neg:true,  stun:true, say: () => 'não usa habilidades' },
  isolado:   { n:'Isolado', ic:'⛓', neg:true,  stun:true, nopas:true, say: () => 'não usa habilidades e perde as passivas' },
  desorientado:{ n:'Desorientado', ic:'😵', neg:true, daze:true, say: () => 'ao atacar, joga uma moeda: se der coroa, erra' },
  rastreado: { n:'Rastreado', ic:'👁', neg:true,  blocks:'oculto', say: () => 'perde Invisibilidade e não pode recebê-la' },
  furia:     { n:'+Dano', q:'dano', ic:'⚔', neg:false, pow:3, late:true, out:+1, lbl:'Dano a mais', sg:'+', say: n => `causa +${n} de dano` },
  escudo:    { n:'+Escudo', q:'escudo', ic:'🛡', neg:false, pow:3, inc:-1, lbl:'Escudo a mais', sg:'+', say: n => `recebe −${n} de dano` },
  protegido: { n:'Barreira', ic:'◐', neg:false, pow:50, half:true, pct:true, lbl:'% do dano que recebe', sg:'', say: n => `recebe só ${pct(n)}% do dano` },
  regen:     { n:'+Vida', q:'Vida', ic:'✚', neg:false, pow:8, tick:+1, lbl:'Vida ganha', sg:'+', say: n => `recupera ${n} de Vida no começo de cada turno` },
  vampirismo:{ n:'Vampirismo', ic:'💞', neg:false, pow:4, late:true, leech:true, lbl:'Vida ganha', sg:'+', say: n => `recupera ${n} de Vida a cada ataque que acerta` },
  absorcao:  { n:'Absorção', ic:'🌀', neg:false, pow:4, absorb:true, lbl:'Vida ganha', sg:'+', say: n => `recupera ${n} de Vida cada vez que é atacado` },
  espinhos:  { n:'Refletir', ic:'↩', neg:false, pow:25, reflect:true, pct:true, lbl:'% do dano que volta', sg:'', say: n => `quem o ataca leva ${pct(n)}% do dano no lugar dele` },
  abencoado: { n:'Bênção', ic:'✨', neg:false, ward:true, say: () => 'não recebe estados negativos' },
  oculto:    { n:'Invisibilidade', ic:'🌫', neg:false, hide:true, say: () => 'não pode ser alvo do adversário' },
  abrigado:  { n:'Abrigo', ic:'☂', neg:false, shelter:true, say: () => 'não pode ser alvo de habilidades à distância' },
  provocando:{ n:'Provocação', ic:'📣', neg:false, taunt:true, say: () => 'o próximo ataque do adversário tem que mirar nele' },
  esquivo:   { n:'Esquiva', ic:'💨', neg:false, dodge:true, say: () => 'o próximo ataque que receber erra' },
  inabalavel:{ n:'Imortalidade', ic:'♾', neg:false, endure:true, say: () => 'a Vida não cai abaixo de 1' },
  firme:     { n:'Firmeza', ic:'⚓', neg:false, firm:true, say: () => 'não pode ser movido' },
  adaptado:  { n:'Adaptação', ic:'🌍', neg:false, noaura:true, say: () => 'ignora o efeito do terreno' },
  afiado:    { n:'Perfuração', ic:'🗡', neg:false, late:true, sharp:true, say: () => 'os ataques ignoram defesa' },
  ampliado:  { n:'Ampliação', ic:'↔', neg:false, late:true, widen:true, say: () => 'o próximo ataque de alvo único atinge a fila (o alvo e quem está atrás dele)' },
};
/* Nomes antigos que faziam a mesma coisa que outro estado: [estado que ficou, força que a carta usava sem dizer]. As cartas
   são convertidas ao abrir (sameSt em js/cards-core.js); aqui ficam só para partidas começadas antes e Traços antigos. */
const STATUS_OLD = { queimado: ['veneno', 5], eletrocutado: ['veneno', 4], molhado: ['exposto', 6], sangrando: ['veneno', 4], absorcao: ['escudo', 4] };
for (const k in STATUS_OLD) STATUS[k] = { ...STATUS[STATUS_OLD[k][0]], pow: STATUS_OLD[k][1], old: true };
for (const k in STATUS) STATUS[k].d = STATUS[k].say(STATUS[k].pow);   // o que faz, com a força padrão
// Perfuração e Ampliação saíram do jogo (dezembro de 2026): ficam só para partidas começadas antes
['afiado', 'ampliado'].forEach(k => { STATUS[k].gone = true; });
const STATUS_KEYS = Object.keys(STATUS).filter(k => !STATUS[k].old && !STATUS[k].gone);
// os estados simples pelo sinal e pelo que mudam: ST_SIMPLE['−vida'] = 'veneno'
const ST_SIMPLE = Object.fromEntries(STATUS_KEYS.filter(k => STATUS[k].q).map(k => [STATUS[k].sg + STATUS[k].q.toLowerCase(), k]));
// como a carta cita um estado: "−3 de Vida", "Silenciado", "Vampirismo +6" (a força padrão dos que têm nome não é escrita)
const stName = (k, n) => { const s = STATUS[k]; n = +n || s.pow; if (s.pct) n = pct(n); return s.q ? `${s.sg}${n} de ${s.q}` : s.n + (s.pow && n !== (STATUS_OLD[k] ? STATUS[STATUS_OLD[k][0]] : s).pow ? ` ${s.sg}${n}${s.pct ? '%' : ''}` : ''); };
const ST_NAMED = { 'Perda de Vida': 'veneno', 'Menos dano': 'fraco', 'Menos escudo': 'exposto', 'Mais dano': 'furia', 'Mais escudo': 'escudo', 'Ganho de Vida': 'regen' };
// nomes de antes (dezembro de 2026): o Editor ainda entende quem escreve "aplica Envenenado"
const ST_ALIAS = { ...ST_NAMED, Envenenado: 'veneno', Sangrando: 'veneno', Enfraquecido: 'fraco', Exposto: 'exposto', 'Fúria': 'furia', Escudo: 'escudo', 'Regeneração': 'regen', 'Absorção': 'escudo', Espinhos: 'espinhos' };   // os que se escolhem no Editor e aparecem nas regras
// efeitos de controle (tiram a vez ou travam o adversário): no máximo um por habilidade feita de Traços (regra C7)
const CONTROL = ['atordoado', 'isolado', 'congelado', 'enlameado', 'desorientado', 'banir', 'devolver', 'empurrar'];

/* Áreas das habilidades: single = alvo único, line = perfuração (todos no caminho até o alvo, ele incluído),
   front = todos da linha de frente, all = todos. Ataque mira o oponente; Suporte mira os seus personagens.
   none = sem alvo (só itens: habilidades sempre têm área). */
const AREAS = {
  single: { n:'Alvo único',  cells:[1] },
  line:   { n:'Perfuração',  cells:[1,4] },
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
// Raça e Classe aceitam qualquer chave (as novas podem ainda não ter sido aprendidas quando a carta que as cita é lida)
const groupOf = w => { const [x, k] = String(w || '').split(':'), A2 = AXES.find(a => a.k === x);
  return A2 && (A2.list.includes(k) || (x !== 'type' && /^[a-z0-9]+$/.test(k || ''))) ? { x, k, axis: A2.n, n: A2.name(k) } : null; };
const isOf = (c, w) => { const G = groupOf(w); return !G || (!!c && c[G.x] === G.k); };
const onlyText = w => { const G = groupOf(w); return G ? ` (só ${G.n})` : ''; };
// um estado explicado: "Envenenado: perde 4 de Vida no começo de cada turno, por 2 turnos (só Bestiais)"
const stText = ([k, t, n, c, w]) => { const s = STATUS[k];
  return `${s.q ? stName(k, n) : s.n}: ${s.say(n || s.pow)}, por ${turns(t)}${s.spread && c ? ` (${c}% de passar a um vizinho)` : ''}${onlyText(w)}`; };
/* AÇÕES: o que acontece na hora (sem durar). Valem igual em habilidades de personagens e em itens.
   on = 'op' (em cada inimigo atingido: só em Ataque) · 'me' (em cada aliado atingido: só em Suporte) · sem on = geral, uma vez.
   def = quantidade sugerida (sem def = sem número) · turns = turnos sugeridos · min2 = só com 2 ou mais personagens do
   adversário em campo · one = só com alvo único · two = num item, pede um 2º alvo (no lado two), porque não há "este personagem".
   item = só em itens · char = só em habilidades (num item não faz sentido: já existe a mesma ação no personagem escolhido).
   No efeito da carta: act = [ação, quantidade, turnos]. say(n, item) = a frase da carta · text(n, turnos, alvo) = a explicação, no menu de efeitos. (n, turnos, alvo) — alvo = { s: 'o alvo', de: 'do alvo' }. */
const cap1 = t => t.charAt(0).toUpperCase() + t.slice(1);
const ACTIONS = {
  banir:       { n:'Banir (vai para o descarte)', on:'op', min2:true, say: (n, item) => 'bane o alvo', text: (n, t, a) => `Manda ${a.s} para o descarte (se o adversário tiver 2 ou mais personagens em campo).` },
  devolver:    { n:'Devolver à mão', on:'op', min2:true, say: (n, item) => 'devolve o alvo à mão', text: (n, t, a) => `Devolve ${a.s} para a mão do adversário (se ele tiver 2 ou mais personagens em campo).` },
  dissipar:    { n:'Tirar estados positivos', on:'op', say: (n, item) => 'remove os estados positivos', text: (n, t, a) => `Tira os estados positivos ${a.de}.` },
  drenar:      { n:'Drenar vida', on:'op', say: (n, item) => item ? 'seu personagem mais ferido recupera 50% do dano causado' : 'recupera 50% do dano causado', text: (n, t, a) => `${a && a.item ? 'O seu personagem mais ferido' : 'Este personagem'} recupera 50% do dano causado.` },
  trocar:      { n:'Trocar a vida', on:'op', one:true, two:'op', say: (n, item) => item ? 'troca a Vida de um personagem seu com a de um do adversário' : 'troca de Vida com o alvo', text: (n, t, a) => a.item
    ? 'Troca a Vida de um personagem seu com a de um personagem do adversário (cada um até a própria Vida máxima).'
    : `Troca a Vida deste personagem com a ${a.de} (cada um até a própria Vida máxima).` },
  limpar:      { n:'Tirar estados negativos', on:'me', say: (n, item) => 'remove os estados negativos', text: (n, t, a) => `Tira os estados negativos ${a.de}.` },
  recarregar:  { n:'Recarregar habilidades', on:'me', say: (n, item) => 'recarrega as habilidades', text: (n, t, a) => `As habilidades ${a.de} ficam prontas para usar.` },
  energia:     { n:'Mais uma habilidade', on:'me', one:true, say: (n, item) => 'concede uma ação extra', text: (n, t, a) => `${cap1(a.s)} pode usar mais uma habilidade neste turno.` },
  mover:       { n:'Mudar de lugar', on:'me', one:true, two:'me', item:true, say: (n, item) => 'muda um personagem seu de lugar', text: () => 'Um personagem seu vai para uma casa livre do tabuleiro ou troca de lugar com outro personagem seu.' },
  comprar:     { n:'Comprar cartas', def:2, say: (n, item) => `compra ${n} ${n === 1 ? 'carta' : 'cartas'}`, text: n => `Compra ${n} ${n === 1 ? 'carta' : 'cartas'}.` },
  buscar:      { n:'Buscar personagem', say: (n, item) => 'busca 1 personagem no baralho', text: () => 'Coloca 1 personagem aleatório do seu baralho na sua mão.' },
  passe:       { n:'Buscar personagem Ouro ou Colorido', say: (n, item) => 'busca 1 personagem Ouro ou Colorido no baralho', text: () => 'Coloca 1 personagem Ouro ou Colorido aleatório do seu baralho na sua mão.' },
  reabastecer: { n:'Reabastecer', def:3, say: (n, item) => `devolve ${n} ${n === 1 ? 'carta' : 'cartas'} do descarte ao baralho e compra 1`, text: n => `Embaralha até ${n} das últimas cartas do seu descarte (menos outros Reabastecimentos) de volta no baralho e compra 1 carta.` },
  efusao:      { n:'Itens de cura voltam', say: (n, item) => 'devolve os itens de cura do descarte ao baralho', text: () => 'Os itens de cura da sua pilha de descarte voltam para o baralho.' },
  limparTudo:  { n:'Encerrar todos os estados', say: (n, item) => 'remove todos os estados em campo', text: () => 'Encerra todos os estados (positivos e negativos) dos personagens em campo.' },
  vampiro:     { n:'Ganhar vida ao causar dano (todos os seus)', turns:2, def:50, pct:true, lbl:'% do dano causado', say: (n, item) => `todos recuperam ${pct(n)}% do dano que causam`, text: (n, t) => `Por ${turns(t)}, seus personagens curam ${pct(n)}% do dano que causam com habilidades.` },
  buff:        { n:'+Dano neste turno', def:3, say: (n, item) => `todos ganham +${n} de dano neste turno`, text: n => `Durante este turno, os ataques dos seus personagens causam +${n} de dano.` },
  // ações dos Traços (fora de uso). self = acontece em quem usa a habilidade
  fileira:     { n:'Recuar 1 casa (este personagem)', char:true, say: (n, item) => 'recua 1 casa', text: () => 'Este personagem recua 1 casa, se ela estiver livre.' },
  empurrar:    { n:'Empurrar 1 casa', on:'op', say: (n, item) => 'empurra o alvo 1 casa', text: (n, t, a) => `Empurra ${a.s} 1 casa para longe ${a.item ? 'do seu lado' : 'de quem usou'}, se ela estiver livre.` },
  ferir:       { n:'Ferir a Vida máxima', on:'op', def:6, say: (n, item) => `−${n} de Vida máxima`, text: (n, t, a) => `${cap1(a.s)} ${/^os /i.test(a.s) ? 'perdem' : 'perde'} ${n} de Vida máxima.` },
  absorver:    { n:'Puxar os estados negativos do aliado', on:'me', one:true, two:'me', say: (n, item) => item ? 'passa os estados negativos de um personagem seu para outro' : 'puxa os estados negativos do aliado', text: (n, t, a) => a.item ? 'Passa os estados negativos de um personagem seu para outro personagem seu.' : `Este personagem puxa para si os estados negativos ${a.de}.` },
  transferir:  { n:'Transferir estados negativos', on:'op', one:true, two:'op', say: (n, item) => item ? 'passa os estados negativos de um personagem seu para um do adversário' : 'passa os próprios estados negativos ao alvo', text: (n, t, a) => a.item ? 'Passa os estados negativos de um personagem seu para um personagem do adversário.' : `Passa os estados negativos deste personagem para ${a.s}.` },
  igualar:     { n:'Igualar a vida', on:'me', one:true, two:'me', say: (n, item) => item ? 'iguala a Vida de dois personagens seus' : 'iguala a Vida com o aliado', text: (n, t, a) => a.item ? 'Dois personagens seus ficam com a média das duas Vidas (cada um até a própria Vida máxima).' : `Este personagem e ${a.s} ficam com a média das duas Vidas (cada um até a própria Vida máxima).` },
  revelar:     { n:'Revelar escondidos', say: (n, item) => 'revela os invisíveis', text: () => 'Todos os personagens do adversário perdem Invisibilidade.' },
  armadilha:   { n:'Armadilha', def:9, say: (n, item) => `arma uma armadilha de ${n} de dano`, text: n => `O próximo personagem que o adversário colocar em campo recebe ${n} de dano.` },
  recarregarSi:{ n:'Recarregar (este personagem)', char:true, say: (n, item) => 'recarrega as próprias habilidades', text: () => 'As outras habilidades deste personagem ficam prontas para usar.' },
  limparSi:    { n:'Tirar estados negativos (este personagem)', char:true, say: (n, item) => 'remove os próprios estados negativos', text: () => 'Tira os estados negativos deste personagem.' },
  energiaSi:   { n:'Mais uma habilidade (este personagem)', char:true, say: (n, item) => 'ganha uma ação extra', text: () => 'Este personagem pode usar mais uma habilidade neste turno.' },
  clonar:      { n:'Clonar habilidade', on:'op', one:true, char:true, say: (n, item) => 'usa uma habilidade do alvo', text: (n, t, a) => `Depois do golpe, este personagem usa na hora uma habilidade ${a.de}, como se fosse dele.` },
  // ações que reorganizam o tabuleiro (feitas para os Contos, valem em qualquer item)
  fileiras:    { n:'Trocar a primeira fila com a segunda', say: (n, item) => 'troca a sua primeira fila com a segunda', text: () => 'Sua primeira fila troca de lugar com a segunda, coluna por coluna (menos onde houver adversário ou terreno).' },
  invocar:     { n:'Trazer personagem do baralho ao campo', only:true, say: (n, item) => 'traz 1 personagem do baralho ao campo', text: () => 'Coloca 1 personagem aleatório do seu baralho numa casa livre da sua primeira fila, de costas.' },
  reviver:     { n:'Trazer personagem do descarte ao campo', only:true, def:50, pct:true, lbl:'% da Vida', say: (n, item) => `traz 1 personagem do descarte ao campo com ${pct(n)}% da Vida`, text: n => `Coloca 1 personagem aleatório do seu descarte numa casa livre da sua primeira fila, de costas, com ${pct(n)}% da Vida.` },
  terreno:     { n:'Trocar o terreno', say: (n, item) => 'troca o terreno', text: () => 'Tira um terreno da mesa (primeiro os do adversário) e põe um terreno do seu baralho numa casa livre da sua primeira fila, se houver.' },
  sacrificio:  { n:'Sacrifício (perde Vida)', cost:true, def:5, say: (n, item) => `perde ${n} de Vida`, text: (n, t, a) => a && a.item ? `Em troca, ${a.one || /^um /i.test(a.s) ? 'ele perde' : 'eles perdem'} ${n} de Vida.` : `Este personagem perde ${n} de Vida.` },
};
/* Condição de dano: +N de dano só quando a condição vale. fx.cond = [condição, N]. user = depende de quem usa a
   habilidade (não existe em item). */
const COND = {
  alvoDe:     { group:true, n:'Alvo de uma Raça, Classe ou Elemento', say: (n, w) => `+${n} de dano VS ${(groupOf(w) || { n: 'Fogo' }).n}`, txt: (n, item, w) => { const G = groupOf(w) || { axis:'Elemento', n:'Fogo' }; return `+${n} de dano se o alvo for ${G.axis === 'Elemento' ? 'do' : 'da'} ${G.axis} ${G.n}.`; } },
  ferido:     { n:'Alvo abaixo de 50% da Vida', say: (n, w) => `+${n} de dano VS alvo com menos de 50% da Vida`, txt: n => `+${n} de dano se o alvo estiver abaixo de 50% da Vida.` },
  maisFerido: { n:'Alvo com menos Vida', say: (n, w) => `+${n} de dano VS quem tem menos Vida`, txt: n => `+${n} de dano se o alvo for o personagem do adversário com menos Vida.` },
  debuff:     { n:'Alvo com estado negativo', say: (n, w) => `+${n} de dano VS alvo com estado negativo`, txt: n => `+${n} de dano se o alvo tiver algum estado negativo.` },
  escudo:     { n:'Alvo recebendo menos dano', say: (n, w) => `+${n} de dano VS alvo com defesa`, txt: n => `+${n} de dano se o alvo estiver com redução de dano.` },
  sozinho:    { n:'Alvo sem ninguém ao lado', say: (n, w) => `+${n} de dano VS alvo sozinho`, txt: n => `+${n} de dano se o alvo não tiver ninguém ao lado.` },
  tras:       { n:'Alvo na primeira fila dele', say: (n, w) => `+${n} de dano VS a primeira fila do adversário`, txt: n => `+${n} de dano se o alvo estiver na primeira fila do lado dele.` },
  vizinhos:   { user:true, n:'Por personagem seu ao lado', only:true, say: (n, w) => `+${n} de dano por aliado ao lado`, txt: (n, item, w) => `+${n} de dano por personagem seu ao lado deste${onlyText(w)}.` },
  aliados:    { n:'Por personagem seu em campo', only:true, say: (n, w) => `+${n} de dano por aliado em campo`, txt: (n, item, w) => `+${n} de dano por ${item ? '' : 'outro '}personagem seu em campo${onlyText(w)}.` },
  perdido:    { user:true, n:'A cada 10 de Vida perdida', say: (n, w) => `+${n} de dano a cada 10 de Vida perdida`, txt: n => `+${n} de dano a cada 10 de Vida que este personagem perdeu.` },
  estreia:    { user:true, n:'Primeira habilidade em campo', say: (n, w) => `+${n} de dano na primeira habilidade`, txt: n => `+${n} de dano na primeira habilidade que este personagem usar em campo.` },
};
/* CONDICIONAIS (22/12/2026): "Se o Alvo tiver menos de 10 de Vida, +3 de dano." Uma fórmula só, montada por peças:
   [quem] [o que se mede] [sinal] [valor] -> [efeitos]. É um efeito da lista: { k:'if', q, do:[efeitos] }, e no motor fx.ifs = [[q, efeitos]].
   q = { a: quem, m: medida, o: '<' | '>' | '=', v: número, '50%' (da Vida máxima) ou 'outro' (a mesma medida do outro) }
     ou { a, o:'vs', w: grupo ('type:fogo') ou efeito ('st:congelado', 'st:neg', 'st:pos') }.
   do = os efeitos da lista e mais dois, que só existem aqui: dmg (+N de dano neste golpe) e cura (+N de Vida: no alvo, num Suporte; em quem usa, num Ataque). */
const CQ_WHO = { alvo: 'o Alvo', carta: 'a Carta', jogador: 'o Jogador', adversario: 'o Adversário' };
const CQ_OTHER = { alvo: 'carta', carta: 'alvo', jogador: 'adversario', adversario: 'jogador' };
const CQ_M = {
  vida:      { n: 'Vida', same: 'a mesma' }, dano: { n: 'dano', same: 'o mesmo' }, escudo: { n: 'escudo', same: 'o mesmo' }, mov: { n: 'movimento', same: 'o mesmo' },
  dist:      { n: 'distância' },
  campo:     { n: 'cartas em campo', c: 'em campo' }, mao: { n: 'cartas na mão', c: 'na mão' }, descarte: { n: 'cartas no descarte', c: 'no descarte' },
  descartou: { n: 'cartas descartadas neste turno', c: 'descartadas neste turno', one: 'descartada neste turno' }, comprou: { n: 'cartas compradas neste turno', c: 'compradas neste turno', one: 'comprada neste turno' },
};
const CQ_OP = { '<': 'menos', '>': 'mais', '=': 'exatamente' };
const cqPct = v => /^\d+%$/.test(v);   // porcentagem da Vida máxima
const cqChar = a => a === 'alvo' || a === 'carta';
// as medidas que valem para cada um: do personagem, ou as contagens de cartas do jogador
const cqMs = a => Object.keys(CQ_M).filter(m => (m === 'dist' ? a === 'alvo' : cqChar(a) === !CQ_M[m].c));
// a condição arrumada, ou null se não vale
function cqFix(q) {
  if (!q || !CQ_WHO[q.a]) return null;
  if (q.o === 'vs') { const w = String(q.w || ''), k = w.slice(3); return cqChar(q.a) && (/^st:/.test(w) ? ['neg', 'pos', ...STATUS_KEYS].includes(k) : groupOf(w)) ? { a: q.a, o: 'vs', w } : null; }
  if (!CQ_OP[q.o] || !cqMs(q.a).includes(q.m)) return null;
  const v = q.v === 'outro' ? (q.m === 'dist' ? null : 'outro') : cqPct(q.v) ? (q.m === 'vida' ? Math.min(100, Math.max(1, parseInt(q.v, 10))) + '%' : null) : Number.isFinite(+q.v) && q.v !== '' ? Math.min(99, Math.max(0, Math.round(+q.v))) : null;
  return v == null ? null : { a: q.a, m: q.m, o: q.o, v };
}
function cqSay(q) {
  const M = CQ_M[q.m], op = CQ_OP[q.o], de = q.o === '=' ? op : op + ' de', S = 'se ' + CQ_WHO[q.a];
  if (q.o === 'vs') { const k = q.w.slice(3), G = groupOf(q.w);
    return S + (/^st:/.test(q.w) ? ' tiver ' + (k === 'neg' ? 'um efeito negativo' : k === 'pos' ? 'um efeito positivo' : 'o efeito ' + STATUS[k].n) : ` for ${G.axis === 'Elemento' ? 'do' : 'da'} ${G.axis} ${G.n}`); }
  if (q.m === 'dist') return `${S} estiver a ${de} ${q.v} ${q.v === 1 ? 'casa' : 'casas'}`;
  if (q.v === 'outro') { const o = CQ_WHO[CQ_OTHER[q.a]]; return `${S} tiver ${M.c ? `${q.o === '=' ? 'a mesma quantidade de' : op} ${M.n}` : `${q.o === '=' ? M.same : op} ${M.n}`} que ${o}`; }
  return `${S} tiver ${de} ${q.v} ${M.c ? (q.v === 1 ? 'carta ' + (M.one || M.c) : M.n) : (cqPct(q.v) ? 'da ' : 'de ') + M.n}`;
}
const ifSay = (e, item) => `${cqSay(e.q)}, ${joinE(e.do.map((d, i) => { const f = d.k.split(':')[0], p = i && e.do[i - 1].k.split(':')[0];
  return d.k === 'dmg' ? `+${d.n} de dano` : d.k === 'cura' ? `+${d.n} de Vida` : fxSay(d, item, f === p && !!FX_PLACES[f]); }))}`;
/* BASE ÚNICA DE EFEITOS: tudo o que uma habilidade ou um item pode fazer além do dano e da cura principais. As
   habilidades e os itens usam estas mesmas peças, montadas por joinFx (js/cards-core.js).
   Um efeito é escrito { k, t: turnos, n: força ou quantidade, c: chance de espalhar }, com k = 'lugar:nome':
   hit (no alvo), aid (no aliado atingido), bane (custo no aliado atingido), self (em si), allies (em todos os seus) + estado ·
   act + ação · cond + condição de dano · e, sem nome, pierce, notaunt, heal (em si) e healAll (em todos os seus).
   w = só para uma Raça, Classe ou Elemento (ver groupOf); serve nos que atingem outros personagens (fxInfo().only). */
const FX_PLACES = { hit:'Estado no alvo', aid:'Estado no aliado', self:'Estado em si mesmo', allies:'Estado em todos os seus', bane:'Custo: estado negativo no aliado' };
const FX_LIST = [
  ...Object.keys(FX_PLACES).flatMap(f => STATUS_KEYS.filter(s => STATUS[s].neg === (f === 'hit' || f === 'bane')).map(s => `${f}:${s}`)),
  ...Object.keys(ACTIONS).map(k => 'act:' + k), 'pierce', 'notaunt', ...Object.keys(COND).map(k => 'cond:' + k), 'heal', 'healAll', 'if',
];
/* Efeitos que saíram do Editor. FX_CONV: o que fica no lugar nas cartas que já os usam ({ k, n, t }: sem n/t, ficam os da carta).
   FX_GONE: os que não têm nada parecido; continuam valendo nas cartas antigas, mas não se escolhem mais. */
const FX_CONV = { 'act:drenar': { k: 'self:vampirismo', n: 4, t: 1 }, 'act:passe': { k: 'act:buscar' }, 'act:buff': { k: 'allies:furia', t: 1 },
  'act:energiaSi': { k: 'act:clonar' }, heal: { k: 'self:regen', t: 1 }, healAll: { k: 'allies:regen', t: 1 } };
// FX_DROP: saíram do jogo; as cartas que os usavam perdem o efeito ao abrir (sameSt, js/cards-core.js)
const FX_DROP = ['act:armadilha', 'act:limparSi', ...['afiado', 'ampliado'].flatMap(x => ['self', 'aid', 'allies'].map(f => `${f}:${x}`))];
const FX_GONE = ['act:sacrificio', ...FX_DROP, ...Object.keys(FX_CONV), ...Object.keys(COND).map(k => 'cond:' + k)];   // as condições de antes viraram a fórmula das CONDICIONAIS
const FX_MISC = { pierce:['Golpe', 'Ignora defesa e bloqueio'], notaunt:['Golpe', 'Ignora quem atrai ataques'], heal:['Cura', 'Cura em si mesmo', 5], healAll:['Cura', 'Cura em todos os seus', 3] };
// um efeito por extenso: { g: grupo, n: nome, t: turnos sugeridos (0 = não usa), num: [rótulo, valor sugerido, máximo] (sem num = sem número), c: chance sugerida, sp: aceita chance de passar a um vizinho }
function fxInfo(k) {
  const [f, x] = k.split(':');
  if (FX_PLACES[f]) { const s = STATUS[x]; return { g: FX_PLACES[f], n: `${s.ic} ${s.n}`, t: STD_T, num: s.pow ? [s.lbl, s.pow, s.pct ? 100 : 20] : null, c: 0, pct: !!s.pct, only: f !== 'self', sp: f === 'hit' && !!s.spread }; }
  if (f === 'act') { const A2 = ACTIONS[x]; return { g:'Ação na hora', n: A2.n, t: A2.turns || 0, num: A2.def != null ? [A2.lbl || 'Quantidade', A2.def, A2.pct ? 100 : 50] : null, c: 0, only: (!!A2.on && !A2.two && !A2.item && x !== 'drenar') || !!A2.only }; }
  if (f === 'cond') return { g:'Dano a mais com condição', n: COND[x].n, t: 0, num: ['Dano a mais', 6, 30], c: 0, only: !!COND[x].only || !!COND[x].group, group: !!COND[x].group };
  if (k === 'if') return { g:'Condicional', n:'Condicional', t: 0, num: null, c: 0 };
  const m = FX_MISC[k]; return { g: m[0], n: m[1], t: 0, num: m[2] ? ['Cura', m[2], 60] : null, c: 0, only: k === 'healAll' };
}
const newFx = k => { if (k === 'if') return { k, t: 1, n: 0, c: 0, q: { a: 'alvo', m: 'vida', o: '<', v: 10 }, do: [{ k: 'dmg', n: 3 }] };
  const i = fxInfo(k); return { k, t: i.t || 1, n: i.num ? i.num[1] : 0, c: i.c, ...(i.group ? { w: 'type:fogo' } : {}) }; };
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
    if (area === 'front' || area === 'line' || area === 'all') { const w = area === 'front' ? 'quem está ao lado dele' : area === 'all' ? 'quem está em volta dele' : 'quem está entre você e ele';
      return { s: `um personagem do adversário e ${w}`, de: `de um personagem do adversário e de ${w}`, a: `a um personagem do adversário e a ${w}`, item }; }
    return { s: 'os personagens do adversário', de: 'dos personagens do adversário', a: 'aos personagens do adversário', item };
  }
  if (support) return one ? { s: 'o aliado', de: 'do aliado' } : { s: 'os aliados', de: 'dos aliados' };
  return one ? { s: 'o alvo', de: 'do alvo' } : { s: 'os atingidos', de: 'dos atingidos' };
}
/* TEXTO DAS HABILIDADES E DOS ITENS: frases curtas, sempre no mesmo padrão. "Causa 15 de dano e aplica Silenciado."
   Um estado é citado pelo nome, com um verbo para cada lugar (FX_VERB). Sem mais nada, ele tem a força padrão (STATUS.pow) e dura
   STD_T turnos; só o que for diferente é escrito: "ganha Vampirismo +6 por 3 turnos". Os simples (dano, Vida e escudo) não têm nome
   e levam sempre o número e os turnos: "aplica −3 de Vida por 2 turnos". e.nm = uma palavra livre antes do número, só de enfeite ("aplica incendiado −5 de Vida"). Sem turnos, "+3 de Vida" é a cura na hora. O que cada nome faz está em STATUS.say,
   nas regras e na legenda ao ampliar a carta. */
const STD_T = 2;
const FX_VERB = { hit: 'aplica', aid: 'concede', self: 'ganha', allies: 'todos ganham', bane: 'em troca, aplica' };
const FX_SAY = { pierce: () => 'ignora defesa', notaunt: () => 'ignora Provocação', heal: n => `+${n} de Vida em si mesmo`, healAll: n => `+${n} de Vida em todos os seus` };
// um efeito da lista em texto. bare = só o nome do estado (o verbo já foi dito: "aplica Silenciado e Lento")
function fxSay(e, item, bare) {
  if (e.k === 'if') return ifSay(e, item);
  const [f, x] = e.k.split(':'), i = fxInfo(e.k), n = +e.n || (i.num ? i.num[1] : 0), t = +e.t || STD_T, s = FX_PLACES[f] && STATUS[x], G = !i.group && groupOf(e.w);
  let r = s ? `${bare ? '' : FX_VERB[f] + ' '}${s.q && e.nm ? e.nm + ' ' : ''}${stName(x, n)}` : f === 'act' ? ACTIONS[x].say(n, item) : f === 'cond' ? COND[x].say(n, e.w) : FX_SAY[f](n);
  if (i.t && (t !== STD_T || (s && s.q))) r += ` por ${turns(t)}`;
  const p = [s && s.spread && +e.c ? `${+e.c}% de espalhar` : '', G ? `só ${G.n}` : ''].filter(Boolean);
  return r + (p.length ? ` (${p.join(', ')})` : '');
}
/* No texto guardado, os números e os efeitos são marcas: {dano}, {cura}, {moeda} e {efeito N} (N = posição na lista).
   fillTxt escreve as marcas por extenso. v = { dmg, mend, rows, item }; spans (opcional) recebe [início, fim, N do efeito, tamanho da marca]. */
const TOKEN = /\{\s*(dano|cura|moeda|efeito)\s*(\d*)\s*\}/gi;
const COIN_TXT = 'joga uma moeda: se der coroa, falha';
function fillTxt(s, v, spans) {
  let out = '', last = 0, place = '';
  for (const m of s.matchAll(TOKEN)) { const gap = s.slice(last, m.index), k = m[1].toLowerCase(), i = (+m[2] || 1) - 1, e = v.rows[i]; out += gap; last = m.index + m[0].length;
    const f = k === 'efeito' && e ? e.k.split(':')[0] : '', same = f && f === place && FX_PLACES[f] && /^(, | e |, e )$/.test(gap);
    const t = k === 'dano' ? String(+v.dmg || 0) : k === 'cura' ? String(+v.mend || 0) : k === 'moeda' ? COIN_TXT : e ? fxSay(e, v.item, same) : '', at = out.length;
    out += /(^|[.!?]\s*)$/.test(out) ? cap1(t) : t; place = f; if (spans) spans.push([at, out.length, f ? i + 1 : 0, m[0].length]); }
  return out + s.slice(last);
}
// o texto automático, com as marcas. o = { sup, area, dmg, mend, coin, rows, item, el }
function autoTxt(o) {
  const none = o.area === 'none', who = whoText(o.area, o.sup, true), aims = o.rows.some(e => { const [f, x] = e.k.split(':'); return ['hit', 'aid', 'bane'].includes(f) || (f === 'act' && ACTIONS[x].on && !ACTIONS[x].two && x !== 'drenar') || (f === 'act' && ACTIONS[x].cost); });
  const main = !o.sup && !none && +o.dmg ? `Causa {dano} de dano${o.el ? ' de ' + o.el : ''}${o.item ? ' ' + who.a : ''}` : o.sup && +o.mend ? `+{cura} de Vida${o.item ? ' em ' + who.s : ''}` : '';
  const l = [main].filter(Boolean), end = [], ifs = [];   // cada condicional é uma frase
  const rank = e => (/^(cond|pierce|notaunt)/.test(e.k) ? 0 : 1);   // o que muda o golpe vem logo depois do dano
  o.rows.map((e, i) => [e, i]).sort((x, y) => rank(x[0]) - rank(y[0])).forEach(([e, i]) => (e.k === 'if' ? ifs : e.k.startsWith('bane:') ? end : l).push(`{efeito ${i + 1}}`));
  const aim = o.item && !main && aims ? ('Em ' + who.s).replace(/^Em os /, 'Nos ') + ': ' : '';   // no item, a carta diz em quem se usa
  return [o.coin ? '{moeda}.' : '', l.length ? aim + joinE(l) + '.' : '', end.length ? (l.length ? '' : aim) + joinE(end) + '.' : '', ...ifs.map(x => x + '.')].filter(Boolean).join(' ');
}
// efeitos do jogo ({ hit: […], act: […] }) -> lista [{ k, t, n, c, w }]
function rowsFx(fx) {
  const l = [];
  Object.keys(FX_PLACES).forEach(f => fxL(fx[f]).forEach(e => l.push({ k: `${f}:${e[0]}`, t: e[1], n: e[2] || 0, c: e[3] || 0, w: e[4] })));
  fxL(fx.act).forEach(x => l.push({ k: 'act:' + x[0], t: actT(x), n: actN(x), c: 0, w: x[3] }));
  if (fx.pierce) l.push({ k: 'pierce' });
  if (fx.notaunt) l.push({ k: 'notaunt' });
  if (fx.cond && COND[fx.cond[0]]) l.push({ k: 'cond:' + fx.cond[0], n: fx.cond[1], w: fx.cond[2] });
  if (fx.heal) l.push({ k: 'heal', n: fx.heal });
  if (fx.healAll) l.push({ k: 'healAll', n: fx.healAll, w: fx.healAllW });
  (fx.ifs || []).forEach(([q, x]) => l.push({ k: 'if', q, do: [...(x.dmg ? [{ k: 'dmg', n: x.dmg }] : []), ...(x.cura ? [{ k: 'cura', n: x.cura }] : []), ...rowsFx(x)] }));
  return l;
}
// o texto do que uma habilidade (ou item) faz, direto dos efeitos do jogo
const fxText = (area, fx, support, item, dmg = 0, el = '') => { const rows = rowsFx(fx); return fillTxt(autoTxt({ sup: support, area, dmg, mend: fx.mend, coin: fx.coin, rows, item, el }), { dmg, mend: fx.mend, rows, item }); };
/* A(nome, nível, dano, área, efeitos) = ataque · Sp(nome, nível, área, efeitos) = suporte nos seus personagens
   (efeitos de suporte: mend = cura, aid = [estado positivo, turnos]). O nível (1 a 3) é a recarga, ver LEVELS. */
const A  = (name, pa, dmg, area, fx, support) => ({ name, pa, dmg: support ? 0 : dmg, area, fx: fx || {}, support: !!support, text: fxText(area, fx || {}, support, false, dmg) });
const Sp = (name, pa, area, fx) => A(name, pa, 0, area, fx, true);
/* Dois tipos de carta: Personagens (cr) e Itens, as cartas utilizáveis (it). Ainda não existem evoluções.
   cr(id, nome, 'elemento/raça/classe', PV, alcance 'melee'|'mid'|'ranged', habilidades, raridade, pacote, passivas)
   O alcance é de cada habilidade: o de cr vale para as habilidades que não dizem o seu (a.range).
   Não há mais ataque básico nem defesa própria: o personagem age só pelas habilidades. */
const cr = (id, name, erc, hp, range, attacks, rarity, pack, passives) => {
  const [type, race, cls] = erc.split('/');
  attacks = attacks.map(a => ({ ...a, range: a.range || range }));
  return { id, name, kind:'criatura', type, race, cls, hp, attacks, rarity, pack, passives: passives || [], img: null };
};
const atksOf = c => c.kind !== 'criatura' ? [] : c.attacks;
/* Habilidades passivas: valem o tempo todo, sem gastar a ação do turno. Na carta: { k, n, name }. Como em STATUS, são a ação,
   com as mesmas frases: o nome (name) é livre, e sem ele a carta mostra só "Passiva". */
const PASSIVES = {
  couraca:  { n:'+Escudo', def:3, text: n => `+${n} de escudo.` },
  espinhos: { n:'Refletir', def:4, text: n => `Quem o ataca recebe ${n} de dano.` },
  vigor:    { n:'+Vida por turno', def:4, text: n => `+${n} de Vida por turno.` },
  lider:    { n:'+Dano nos seus outros', def:3, only:true, text: (n, w) => `Seus outros personagens${onlyText(w)}: +${n} de dano.` },
  forca:    { n:'+Dano', def:3, text: n => `+${n} de dano.` },
  fragil:   { n:'−Escudo', def:2, text: n => `−${n} de escudo.` },
};
/* Itens: Consumíveis (fazem o efeito uma vez e vão para o descarte) ou Runas. A Runa fica num personagem até ele cair e
   dá a ele o bônus dela enquanto estiver nele. Uma por personagem: uma nova troca a antiga (que vai para o descarte).
   Na carta: slot 'runa' e pass = as etiquetas da Runa (Quando + Efeito; RUNE_Q, RUNE_FX). Os Equipamentos saíram do jogo. */
/* Histórias: Contos e Missões, com uma narrativa (o texto de ambientação).
   Conto: faz um efeito uma vez (como um Consumível: o efeito é um `use` de item) e vai para o descarte. Só pode ser
   jogado com o pré-requisito cumprido (CONTO_REQ).
   Missão: um personagem que não luta (tem Vida, pode ser atacado, não tem habilidades). Pede que algo aconteça;
   concluída, entrega a recompensa até o fim do jogo e sai do campo. Se cair antes, a missão se perde.
   A missão só conta o que acontece depois que ela entra e depende só das cartas de quem joga.
   Missão = { k, n, w (grupo: "type:fogo"), ter / tn (o terreno, o "mapa": id e nome), id / cn (uma carta: id e nome) }.
   end = conta no fim do seu turno · one = feita ou não (n = 1) · w = aceita grupo · ter = pede um mapa · card = aceita uma carta */
const grpText = w => { const G = groupOf(w); return G ? ` ${G.x === 'type' ? 'de ' : ''}${G.n}` : ''; };
const HIST_MIS = {
  derrotar:  { n:'Derrotar personagens', def:3, text: n => `Derrote ${n} ${n === 1 ? 'personagem' : 'personagens'} do adversário.` },
  perder:    { n:'Personagens seus derrotados ou sacrificados', def:2, w:true,
               text: (n, m) => `${n} ${n === 1 ? 'personagem' : 'personagens'}${grpText(m.w)} ${n === 1 ? 'seu' : 'seus'} ${n === 1 ? 'deve ser derrotado ou sacrificado' : 'devem ser derrotados ou sacrificados'}.` },
  dano:      { n:'Causar dano', def:40, w:true, text: (n, m) => `Cause ${n} de dano${m.w ? ` com personagens${grpText(m.w)}` : ''}.` },
  cura:      { n:'Curar Vida', def:25, text: n => `Cure ${n} de Vida dos seus personagens.` },
  equipar:   { n:'Equipar Runas', def:3, text: n => `Equipe ${n} ${n === 1 ? 'Runa' : 'Runas'} nos seus personagens.` },
  consumir:  { n:'Usar Consumíveis', def:3, text: n => `Use ${n} ${n === 1 ? 'Consumível' : 'Consumíveis'}.` },
  semPerder: { n:'Turnos seguidos sem perder personagens', def:3, end:true, text: n => `Passe ${n} turnos seguidos sem perder personagens.` },
  sacrificar:{ n:'Sacrificar personagens', def:1, w:true,
               text: (n, m) => `Sacrifique ${n} ${n === 1 ? 'personagem seu' : 'personagens seus'}${grpText(m.w)}: toque na Missão e escolha quem vai para o descarte.` },
  campo:     { n:'Personagens em campo', def:5, text: n => `Tenha ${n} personagens em campo.` },
  elementos: { n:'Elementos diferentes em campo', def:3, text: n => `Tenha em campo personagens de ${n} Elementos diferentes.` },
  frente:    { n:'Formação: segunda fila cheia', def:1, one:true, end:true, text: () => 'Termine o seu turno com a sua segunda fila inteira ocupada por personagens que lutam.' },
  levar:     { n:'Levar um personagem ao mapa', def:1, one:true, w:true, ter:true, card:true,
               text: (n, m) => `Leve ${m.cn ? m.cn : `um personagem${grpText(m.w)}`} até uma casa vizinha do mapa ${m.tn || '…'}.` },
  mapa:      { n:'Turnos no mapa', def:3, end:true, ter:true, text: (n, m) => `Passe ${n} ${n === 1 ? 'turno' : 'turnos'} com o mapa ${m.tn || '…'} no tabuleiro.` },
};
const misText = m => (HIST_MIS[m.k] || HIST_MIS.derrotar).text(+m.n || 1, m);
/* recompensas: as passivas (para todos os seus personagens ou só os de um grupo) e os recursos */
const REWARDS = {
  forca:    { n:'+Dano', def:2, w:true, text: (n, w) => `Seus personagens${grpText(w)}: +${n} de dano.` },
  couraca:  { n:'+Escudo', def:2, w:true, text: (n, w) => `Seus personagens${grpText(w)}: +${n} de escudo.` },
  vigor:    { n:'+Vida por turno', def:2, w:true, text: (n, w) => `Seus personagens${grpText(w)}: +${n} de Vida por turno.` },
  espinhos: { n:'Refletir', def:2, w:true, text: (n, w) => `Quem ataca seus personagens${grpText(w)} recebe ${n} de dano.` },
  vidaMax:  { n:'+Vida máxima', def:5, w:true, text: (n, w) => `Seus personagens${grpText(w)}: +${n} de Vida máxima.` },
  compra:   { n:'Comprar cartas', def:1, text: n => `Compre +${n} ${n === 1 ? 'carta' : 'cartas'} por turno.` },
  campo:    { n:'Limite em campo', def:1, text: n => `+${n} no limite de personagens em campo.` },
};
const rewText = r => (REWARDS[r.k] || REWARDS.forca).text(+r.n || 0, r.w);
// pré-requisitos dos Contos ({ k, n, w, ter / tn })
const CONTO_REQ = {
  meus:      { n:'Personagens seus em campo', def:3, w:true, text: (n, r) => `Ter ${n} ${n === 1 ? 'personagem seu' : 'personagens seus'} em campo${onlyText(r.w)}.` },
  deles:     { n:'Personagens do adversário em campo', def:3, text: n => `O adversário ter ${n} ${n === 1 ? 'personagem' : 'personagens'} em campo.` },
  terreno:   { n:'Terreno em jogo', def:1, one:true, ter:true, text: (n, r) => r.ter ? `Ter o terreno ${r.tn || '…'} em jogo.` : 'Ter um terreno em jogo.' },
  descarte:  { n:'Cartas no seu descarte', def:4, text: n => `Ter ${n} ${n === 1 ? 'carta' : 'cartas'} no seu descarte.` },
  negativos: { n:'Personagens seus com estados negativos', def:2, text: n => `Ter ${n} ${n === 1 ? 'personagem seu' : 'personagens seus'} com estados negativos.` },
};
const reqText = r => (CONTO_REQ[r.k] || CONTO_REQ.meus).text(+r.n || 1, r);
/* Estrelas (19/12/2026): cada personagem tem de 1 a 3 estrelas. A de 2 estrelas só entra no lugar da de 1 estrela que ela evolui
   (c.evo = id da carta anterior), na mesma casa e com o dano que a outra já tinha levado; a de 3 estrelas, no lugar da de 2.
   Pé (c.mov): até quantas casas o personagem anda numa ação de andar (1 ponto de ação, seja qual for a distância). */
const STAR_MAX = 3, MOV_MAX = 4;
const starOf = c => Math.min(STAR_MAX, Math.max(1, Math.round(+(c && c.star)) || 1));
const movOf = c => Math.min(MOV_MAX, Math.max(1, Math.round(+(c && c.mov)) || 1));
const EQUIP_SLOTS = { runa: 'Runa' };
// as Runas: k = a passiva que dão a quem as usa (vidaMax = Vida máxima a mais, contada em hpMax no motor)
/* Runas por etiquetas: cada Runa tem até RUNE_MAX etiquetas { q, k, n, s, t, qn } = Quando (q) + Efeito (k).
   q: RUNE_Q (quando vale) · k: RUNE_FX (o que faz) · n = quanto · s = o estado (nos efeitos de estado) · t = turnos ·
   qn = os N turnos de "Após N turnos sem atacar". O texto da carta sai das etiquetas (runeText). */
const RUNE_MAX = 2;
const RUNE_Q = {
  sempre:  { n:'Sempre',                     say: '',                          fx: ['forca', 'couraca', 'vidaMax', 'vigor', 'espinhos'] },
  inicio:  { n:'No início do seu turno',     say: 'No início do seu turno',    fx: ['self', 'cura', 'compra'] },
  atacar:  { n:'Ao atacar',                  say: 'Ao atacar',                 fx: ['hit', 'self', 'cura'] },
  atacado: { n:'Ao ser atacado',             say: 'Ao ser atacado',            fx: ['hit', 'dano', 'self'] },
  calmo:   { n:'Após N turnos sem atacar',   qn: 2, say: n => `Após ${n} ${n === 1 ? 'turno' : 'turnos'} sem atacar`, fx: ['self', 'cura'] },
  cair:    { n:'Ao cair',                    say: 'Ao cair',                   fx: ['compra', 'allies'] },
};
const nTurns = t => `${t} ${t === 1 ? 'turno' : 'turnos'}`;
// st = efeito de estado ('pos' ou 'neg'); def = quanto sugerido; say(n, tag) = o pedaço da frase
const stPart = (x, tg) => { const S = STATUS[x.s] || {}; return `${S.q ? stName(x.s, x.n) : (S.n || '…') + (S.pow && +x.n && +x.n !== S.pow ? ` (${+x.n})` : '')}${tg.q === 'calmo' ? ' até voltar a atacar' : ` por ${nTurns(Math.max(1, +x.t || 1))}`}`; };
const RUNE_FX = {
  forca:    { n:'+Dano',                def:3,  ic:'furia', say: x => `+${x.n} de dano` },
  couraca:  { n:'+Escudo',              def:3,  ic:'escudo', say: x => `+${x.n} de escudo` },
  vidaMax:  { n:'+Vida máxima',         def:10, ic:'vidaMax', say: x => `+${x.n} de Vida máxima` },
  vigor:    { n:'+Vida por turno',      def:4,  ic:'regen',  say: x => `+${x.n} de Vida por turno` },
  espinhos: { n:'Espinhos',             def:3,  ic:'galho', say: x => `quem o ataca recebe ${x.n} de dano` },
  self:     { n:'Estado em si',         st:'pos', s:'protegido', ic:'emSi', say: x => `ganha ${stPart(x, x)}` },
  hit:      { n:'Estado no outro',      st:'neg', s:'veneno', ic:'noOutro', say: x => `aplica ${stPart(x, x)} ${x.q === 'atacado' ? 'em quem atacou' : 'no alvo'}` },
  allies:   { n:'Estado nos seus',      st:'pos', s:'escudo', ic:'nosSeus', say: x => `seus personagens ganham ${stPart(x, x)}` },
  cura:     { n:'+Vida',                def:5,  ic:'vida',  say: x => `+${x.n} de Vida` },
  dano:     { n:'Dano em quem atacou',  def:4,  ic:'revide', say: x => `quem atacou recebe ${x.n} de dano` },
  compra:   { n:'Comprar cartas',       def:1,  ic:'cartas', say: x => `compre ${x.n} ${+x.n === 1 ? 'carta' : 'cartas'}` },
};
// modelos prontos (as Runas de sempre), para começar uma Runa no Editor
const RUNE_PRESETS = {
  ataque: { n:'Ataque', tag: { q:'sempre', k:'forca', n:3 } },
  defesa: { n:'Defesa', tag: { q:'sempre', k:'couraca', n:3 } },
  vida:   { n:'Vida',   tag: { q:'sempre', k:'vidaMax', n:10 } },
  cura:   { n:'Cura',   tag: { q:'sempre', k:'vigor', n:4 } },
  sombra: { n:'Sombra', tag: { q:'calmo', qn:2, k:'self', s:'oculto', t:1 } },
};
// etiqueta arrumada: Quando e Efeito que combinam, números no limite; as Runas antigas ({ k, n }) viram etiqueta
function normalizeTag(x) {
  x = { ...(x || {}) };
  if (x.k === 'sombra') x = { q:'calmo', qn: +x.n || 2, k:'self', s:'oculto', t:1 };   // a Runa de Sombra antiga
  if (!RUNE_Q[x.q]) x.q = 'sempre';
  const Q = RUNE_Q[x.q]; if (!Q.fx.includes(x.k)) x.k = Q.fx[0];
  const F = RUNE_FX[x.k], out = { q: x.q, k: x.k };
  if (Q.qn) out.qn = Math.min(9, Math.max(1, Math.round(+x.qn || Q.qn)));
  if (F.st) { const ok = k => STATUS_KEYS.includes(k) && !STATUS[k].neg === (F.st === 'pos');
    out.s = ok(x.s) ? x.s : F.s; if (STATUS[out.s].pow) out.n = Math.min(99, Math.max(1, Math.round(+x.n || STATUS[out.s].pow)));
    if (x.q !== 'calmo') out.t = Math.min(9, Math.max(1, Math.round(+x.t || 1))); }
  else out.n = Math.min(99, Math.max(0, Math.round(x.n == null || x.n === '' ? F.def : +x.n)));
  return out;
}
const runeText = x => { x = normalizeTag(x); const Q = RUNE_Q[x.q], w = RUNE_FX[x.k].say(x), q = typeof Q.say === 'function' ? Q.say(x.qn) : Q.say;
  return q ? `${q}: ${w}.` : `${cap1(w)}.`; };
// ícone do efeito da Runa (FX_ICON, em js/studio-card.js); a que dá um estado usa o ícone dele
const runeIc = x => (x.s && STATUS[x.s] ? stIcon(x.s) : fxIcon(RUNE_FX[normalizeTag(x).k].ic));
/* lê o texto da Runa (Editor, opção "frase"): cada frase é uma etiqueta, "Quando: efeito." (sem Quando = Sempre).
   Devolve { tags, bad: [{ t, why }] } — as frases que o jogo não entendeu ficam em bad; mais de RUNE_MAX etiquetas também. */
const rnorm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–]/g, '-').replace(/\s+/g, ' ').trim();
const RUNE_WHEN = [[/^ao ser atacad[oa]\s*[:,]?\s*/, 'atacado'], [/^ao atacar\s*[:,]?\s*/, 'atacar'], [/^(no )?(inicio|comeco) do (seu )?turno\s*[:,]?\s*/, 'inicio'],
  [/^apos (\d+) turnos? sem atacar\s*[:,]?\s*/, 'calmo'], [/^ao cair\s*[:,]?\s*/, 'cair'], [/^sempre\s*[:,]?\s*/, 'sempre']];
const runeStatus = t => { const m = t.match(/ganham? \+\s?\d+ de (dano|vida|escudo)(?! maxima)/) || t.match(/aplica -\s?\d+ de (dano|vida|escudo)(?! maxima)/);
  return m ? ST_SIMPLE[(m[0].includes('+') ? '+' : '−') + m[1]] : runeNamed(t); };
const runeNamed = t => [...STATUS_KEYS.filter(k => !STATUS[k].q).map(k => [k, rnorm(STATUS[k].n)]), ...Object.entries(ST_NAMED).map(([n, k]) => [k, rnorm(n)])].filter(([, n]) => t.includes(n)).sort((a, b) => b[1].length - a[1].length).map(x => x[0])[0];
function parseRune(text) {
  const tags = [], bad = [];
  String(text || '').split(/\n+|(?<=\.)\s+/).map(x => x.trim()).filter(x => x.replace(/[.\s]/g, '')).forEach(raw => {
    let t = rnorm(raw).replace(/\.+$/, ''), q = 'sempre', qn;
    for (const [re, k] of RUNE_WHEN) { const m = t.match(re); if (m) { q = k; if (k === 'calmo') qn = +m[1]; t = t.slice(m[0].length); break; } }
    const num = re => { const m = t.match(re); return m ? +m[m.length - 1] : undefined; };
    const st = runeStatus(t), turns = num(/por (\d+) turnos?/), pw = num(/\((\d+)\)/) || num(/(?:ganham?|aplica) [+-]\s?(\d+) de/);
    let x = null;
    if (/quem (o |a )?atac(a|ou) recebe (\d+) de dano/.test(t)) x = { k: q === 'sempre' ? 'espinhos' : 'dano', n: num(/recebe (\d+) de dano/) };
    else if (st && /\baplica\b/.test(t)) x = { k: 'hit', s: st, t: turns, n: pw };
    else if (st && /seus personagens ganham/.test(t)) x = { k: 'allies', s: st, t: turns, n: pw };
    else if (/(\d+) de vida maxima/.test(t)) x = { k: 'vidaMax', n: num(/(\d+) de vida maxima/) };
    else if (st && /\bganha\b/.test(t)) x = { k: 'self', s: st, t: turns, n: pw };
    else if (/(recupera |\+\s?)(\d+) de vida por turno/.test(t)) x = { k: 'vigor', n: num(/(\d+) de vida por turno/) };
    else if (/\+\s?\d+ de vida|(recupera|cura) \d+/.test(t)) x = { k: 'cura', n: num(/(\d+)/) };
    else if (/\+\s?\d+ de escudo|recebe -\d+ de dano/.test(t)) x = { k: 'couraca', n: num(/(\d+)/) };
    else if (/^(causa )?\+?\s?\d+ de dano$/.test(t)) x = { k: 'forca', n: num(/(\d+)/) };
    else if (/compr\w* (\d+) cartas?/.test(t)) x = { k: 'compra', n: num(/compr\w* (\d+)/) };
    if (!x) { bad.push({ t: raw, why: 'não entendi o efeito' }); return; }
    if (!RUNE_Q[q].fx.includes(x.k)) { bad.push({ t: raw, why: `“${RUNE_FX[x.k].n}” não combina com “${RUNE_Q[q].n}”` }); return; }
    if (RUNE_FX[x.k].st && STATUS[x.s].neg !== (RUNE_FX[x.k].st === 'neg')) { bad.push({ t: raw, why: `${STATUS[x.s].n} é um estado ${STATUS[x.s].neg ? 'negativo' : 'positivo'}` }); return; }
    if (tags.length >= RUNE_MAX) { bad.push({ t: raw, why: `a Runa tem no máximo ${RUNE_MAX} etiquetas` }); return; }
    tags.push(normalizeTag({ q, qn, ...x }));
  });
  return { tags, bad };
}
// o nome curto da Runa (faixa da carta): o do modelo, se for um; senão, o efeito da primeira etiqueta
const runeName = tags => { const t = normalizeTag((tags || [])[0]);
  const P = Object.values(RUNE_PRESETS).find(p => (tags || []).length === 1 && JSON.stringify(normalizeTag(p.tag)) === JSON.stringify(t));
  return P ? P.n : RUNE_FX[t.k].st ? STATUS[t.s].n : RUNE_FX[t.k].n; };
const passiveText = p => p.k === 'vidaMax' ? `+${+p.n || 0} de Vida máxima.` : (PASSIVES[p.k] || PASSIVES.couraca).text(+p.n || 0, p.w);
/* Itens (cartas utilizáveis): efeito + quantidade. O texto da carta sai do efeito.
   aim = em quem se usa ('me' = um personagem seu, 'op' = um do adversário, sem aim = sem escolher alvo);
   two = segundo alvo ('me' = um espaço do seu campo, 'op' = um personagem do adversário).
   turns = turnos sugeridos (o efeito que dura; no Editor dá para mudar). O texto sai dos efeitos (itemUse), como nos outros. */
const half = n => Math.ceil(n / 2);
const ITEM_FX = {
  espada:     { n:'Espada',             def:7,  aim:'me', turns:1 },
  adaga:      { n:'Adaga',              def:7,  aim:'op' },
  machado:    { n:'Machado',            def:14, aim:'me', turns:1 },
  arco:       { n:'Arco',               def:7,  aim:'op' },
  bomba:      { n:'Bomba',              def:7 },
  capacete:   { n:'Capacete',           def:7,  aim:'me', turns:2 },
  armadura:   { n:'Armadura',           def:7,  aim:'me', turns:2 },
  bota:       { n:'Bota',                       aim:'me', two:'me' },
  escudo:     { n:'Escudo',                     aim:'me', turns:1 },
  manto:      { n:'Manto',                      aim:'me', turns:1 },
  heal:       { n:'Poção (curar)',      def:21, aim:'me' },
  cleanse:    { n:'Elixir (remover estados negativos)', aim:'me' },
  veneno:     { n:'Pote de Veneno',     def:7,  aim:'op', turns:2 },
  energia:    { n:'Pote de Energia',            aim:'me' },
  seek:       { n:'Pergaminho (buscar personagem)' },
  amuleto:    { n:'Amuleto',                    aim:'op' },
  anel:       { n:'Anel',                       aim:'me', two:'op' },
  ampulheta:  { n:'Ampulheta' },
  efusao:     { n:'Efusão de cura' },
  reabastecer:{ n:'Reabastecimento',    def:3 },
  retirada:   { n:'Retirada Forçada',           aim:'op' },
  isolamento: { n:'Isolamento',                 aim:'op', turns:2 },
  vampiro:    { n:'Presa de vampiro',           turns:2 },
  passe:      { n:'Passe de Batalha' },
  draw:       { n:'Comprar cartas',     def:2 },
  buff:       { n:'+Dano neste turno', def:3 },
  ready:      { n:'Recarregar habilidades', aim:'me' },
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
const itemText = (e, n, t) => { const u = itemUse(e, n, t); return fxText(u.area, u.fx, u.support, true, u.dmg); };
const it = (id, name, effect, n, rarity, t) =>
  ({ id, name, kind:'item', effect, n, t: t || (ITEM_FX[effect] || {}).turns || 0, use: itemUse(effect, n, t), text: itemText(effect, n, t), rarity, pack:'todos', img: null });
const M = 'melee', R = 'ranged';

/* Cartas do jogo: começa vazio. As cartas são criadas no Editor e publicadas pela Área do desenvolvedor
   (tabela cards no servidor); o jogo as baixa ao entrar (loadOfficial). Cartas de teste: tests/test-cards.js. */
const CARDS = [];

/* Pacotes, Batalha de Progressão, missões e economia: estes são os PADRÕES. Quando um desenvolvedor publica
   pela Área do desenvolvedor, o jogo baixa a versão do servidor (tabela `content`) e troca estas listas (applyContent).
   Pacote: price = essências quando não há energia; cards = cartas que podem sair (vazio = as marcadas com o pacote no Editor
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
const ECONOMY = { giftGold: 6, packGold: 12, winExp: 25, loseExp: 10, pvpWinExp: 25, pvpLoseExp: 10, rankWinPts: 25, rankLosePts: -10,   // EXP do nível ≠ pontos do Ranking (estes têm sinal: positivo dá, negativo tira)
  guildGoal: 50, guildGold: 20, guildMax: 20,
  deckMin: 20, deckMax: 20, copiesMax: 3,   // baralho do jogador: mínimo e máximo de cartas, cópias de uma mesma carta
  // pacotes e Escolha do dia (supabase/economia-taxas-energia-2026-12.sql): chances [Bronze, Prata, Ouro, Colorido] das cartas 1–3,
  // da carta 4 e da carta 5 do pacote e de cada carta da Escolha do dia; energia de pacote máxima, Escolhas guardadas e horas para recarregar 1
  rateLow: [100, 0, 0, 0], rate4: [70, 22, 8, 0], rate5: [0, 55, 31, 14], rateWonder: [45, 30, 17, 8], packEnergy: 2, wonderMax: 5, energyHours: 12,
  levelExp: 100, levelGrow: 25,   // EXP para subir do nível 1; cada nível seguinte pede levelGrow % a mais (arredondado)
  // Ranking (supabase/ranking-premios-2026-12.sql): essências e pacote de prêmio por partida da Fila
  rankWinGold: 0, rankLoseGold: 0, rankWinPack: '', rankWinPackN: 0, rankLosePack: '', rankLosePackN: 0,
  // temporada: último dia (AAAA-MM-DD) e prêmio de cada faixa (c Colorido · o Ouro · p Prata · b Bronze)
  season: { end: '', c: { gold: 0, pack: '', n: 0 }, o: { gold: 0, pack: '', n: 0 }, p: { gold: 0, pack: '', n: 0 }, b: { gold: 0, pack: '', n: 0 } },
  event: null };   // banner de evento da tela inicial: { on, title, text, type, card, to, from, until }
// EXP para subir do nível lv para o seguinte: base × (1 + crescimento)^(lv − 1), arredondado (igual a game.level_need no servidor)
const levelExp = (lv = (typeof S !== 'undefined' && S.level) || 1) => Math.max(1, Math.round(Math.max(1, +ECONOMY.levelExp || 100) * Math.pow(1 + Math.max(0, +ECONOMY.levelGrow || 0) / 100, Math.max(0, lv - 1))));

const DECK_TYPES = ELEMENTS;
const DECK_NAMES = { fogo:'Baralho Chamas', ar:'Baralho Ventos', eletricidade:'Baralho Trovão', agua:'Baralho Marés', planta:'Baralho Floresta', terra:'Baralho Rocha', vazio:'Baralho Vazio' };

/* Batalha de Progressão, em ordem (cada um libera o próximo). level = nível mínimo do jogador;
   deck = cartas do oponente (vazio = não pode ser enfrentado); expWin/expLose = EXP; firstGold = essências na 1ª vitória. */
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
   e contam só o que foi feito no período. As conquistas valem uma vez. Essências vêm das missões
   (e do presente diário); as batalhas dão só EXP.
   stat: packs = pacotes abertos, wonder = Escolhas do dia, battles = batalhas, wins = vitórias, unique = cartas diferentes */
const MISSIONS = [
  { id:'d_pack',   tab:'dia',       title:'Abrir 1 Pacote',                      stat:'packs',   goal:1,  reward:{ gold:6 } },
  { id:'d_wonder', tab:'dia',       title:'Fazer 1 Escolha do dia',          stat:'wonder',  goal:1,  reward:{ gold:4 } },
  { id:'d_battle', tab:'dia',       title:'Participar de 2 Batalhas',            stat:'battles', goal:2,  reward:{ gold:6 } },
  { id:'d_win',    tab:'dia',       title:'Vencer 1 Batalha',                    stat:'wins',    goal:1,  reward:{ gold:8 } },
  { id:'w_pack',   tab:'semana',    title:'Abrir 7 Pacotes',                     stat:'packs',   goal:7,  reward:{ gold:25 } },
  { id:'w_battle', tab:'semana',    title:'Participar de 10 Batalhas',           stat:'battles', goal:10, reward:{ gold:25 } },
  { id:'w_win',    tab:'semana',    title:'Vencer 5 Batalhas',                   stat:'wins',    goal:5,  reward:{ gold:30 } },
  { id:'m_pack',   tab:'mes',       title:'Abrir 25 Pacotes',                    stat:'packs',   goal:25, reward:{ gold:80 } },
  { id:'m_wonder', tab:'mes',       title:'Fazer 15 Escolhas do dia',       stat:'wonder',  goal:15, reward:{ gold:50 } },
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

/* Cenários de batalha. O primeiro é o cenário base; com um terreno em jogo, o fundo é a arte dele.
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
// sem baralho montado o oponente não pode ser enfrentado (o baralho automático por elemento saiu: as cartas não têm mais elemento)
const oppDeck = o => (o.deck || []).filter(id => typeof CARD === 'undefined' || CARD[id]);

