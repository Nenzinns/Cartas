// @ts-nocheck
// GERADO por supabase/build-function.js a partir de js/data.js, js/cards-core.js, js/engine.js e supabase/function-handler.js.
// Não edite à mão: mude os arquivos do jogo e gere de novo. (tamanho das regras: 220834)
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
// alcance de cada habilidade (quantas fileiras à frente ela chega, ver js/engine.js): corpo a corpo 1, meia distância 2, distância 3
const RANGES = ['melee', 'mid', 'ranged'];
const RANGE_N = { melee: 1, mid: 2, ranged: 3 };
const rangeKey = r => (RANGES.includes(r) ? r : 'ranged');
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
//   layout: 'full' = full art · nameStyle: faixa do título na full art ('glass' = translúcida, contorno do nome branco) · body: corpo no Padrão ('white' = branco)
//   textStyle: fundo das regras ('' = pergaminho no Padrão, escuro translúcido na full art) · foil: brilho ('' = o da borda)
const LOOK_OPT = { layout: ['full'], nameStyle: ['ink', 'glass'], body: ['white'], textStyle: ['dark', 'light', 'parch', 'none'],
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
const FX_KEYS = ['hit', 'hitT', 'hitN', 'hitC', 'self', 'selfT', 'selfN', 'allies', 'alliesT', 'alliesN', 'heal', 'healAll', 'coin', 'aid', 'aidT', 'aidN', 'mend',
  'bane', 'baneT', 'baneN', 'act', 'actN', 'actT', 'pierce'];
// de cada efeito: T = turnos, N = força (0 = a padrão do efeito, STATUS.pow), C = chance de espalhar (%)
// ataque: hit (no alvo), self e heal (em quem usa), pierce (ignora defesa) · suporte: aid (estado positivo), bane (estado negativo,
// o "custo") e mend (cura) nos aliados da área · os dois: act (ação na hora, ver ACTIONS), actN (quantidade), actT (turnos)
const noFx = () => ({ hit: '', hitT: 2, hitN: 0, hitC: 0, self: '', selfT: 1, selfN: 0, allies: '', alliesT: 1, alliesN: 0, heal: 0, healAll: 0, coin: false, aid: '', aidT: 2, aidN: 0, mend: 0,
  bane: '', baneT: 1, baneN: 0, act: '', actN: 0, actT: 1, pierce: false });
const newAbility = (range = 'melee') => ({ name: 'Habilidade', kind: 'attack', lvl: 1, area: 'single', range, dmg: 2, ...noFx(), note: '' });
const newPassive = () => ({ k: 'couraca', n: PASSIVES.couraca.def, name: '' });
const newRune = (k = 'ataque') => normalizeTag((RUNE_PRESETS[k] || RUNE_PRESETS.ataque).tag);
function normalizePassive(p) {
  p = { ...newPassive(), ...(p || {}) };
  if (!PASSIVES[p.k]) p.k = 'couraca';
  p.n = Math.min(30, Math.max(0, Math.round(+p.n || 0)));
  p.name = String(p.name || '').trim();
  if (!PASSIVES[p.k].only || !groupOf(p.w)) delete p.w;   // só para uma Raça, Classe ou Elemento
  return p;
}
// habilidades antigas "de suporte" (área sem alvo) viram Suporte com área: em si mesmo = alvo único, aliados = todos
function normalizeAbil(a) {
  a = { ...noFx(), note: '', ...a }; newCure(a);
  if (a.area === 'none') {
    a.kind = 'support';
    a.area = a.allies || +a.healAll ? 'all' : 'single';
    if (!a.aid) { a.aid = a.allies || a.self || ''; a.aidT = a.allies ? a.alliesT : a.selfT; a.aidN = a.allies ? a.alliesN : a.selfN; }
    if (!+a.mend) a.mend = +a.healAll || +a.heal || 0;
    Object.assign(a, { self: '', allies: '', heal: 0, healAll: 0, hit: '', dmg: 0 });
  }
  if (a.kind !== 'support') a.kind = 'attack';
  if (!AREAS[a.area] || a.area === 'none') a.area = 'single';
  a.range = rangeKey(a.range);
  if (Array.isArray(a.fxs) && !Array.isArray(a.tr)) a.fxs = fixFxs(a.fxs); else delete a.fxs;
  // habilidade feita de Traços: tr = [Raça, Classe, Elemento] (posição na lista; -1 = nenhum), trT = turnos e trN = força
  // (ou quantidade) do que cada Traço dá. Sem tr, a habilidade é montada à mão pelos campos de sempre.
  if (Array.isArray(a.tr)) {
    const int = (v, lo, hi, d) => { v = Math.round(+v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
    a.tr = [0, 1, 2].map(i => int(a.tr[i], -1, 9, -1));
    a.trT = [0, 1, 2].map(i => int((a.trT || [])[i], 1, 9, 1));
    a.trN = [0, 1, 2].map(i => int((a.trN || [])[i], 0, 30, 0));
  } else { delete a.tr; delete a.trT; delete a.trN; }
  return a;
}
/* Habilidade feita de Traços (fora de uso) -> a mesma habilidade com o tipo, a área e os efeitos
   montados (_fx) e os problemas encontrados (_err). I = { race, cls, type } da carta. Regras de combinação:
   C1 um Traço de cada · C2 a área é da Classe (Raça e Elemento só aumentam alvo único, um por vez) · C3 o mesmo efeito
   de dois Traços vira um só com os turnos somados; ação repetida não combina · C4 Suporte só com Traços bons para o
   aliado · C5 Ataque pode ser só de efeitos (dano 0) · C7 no máximo um controle · C8 partes que se anulam não combinam.
   _tip = partes que não ajudam em nada (não é erro). */
const TR_SUP_ACT = { limparSi: 'limpar', recarregarSi: 'recarregar', energiaSi: 'energia' };   // no Suporte, valem no aliado
/* Face de Suporte: num Suporte, o Traço que só serve para Ataque vira um parecido para o aliado (estado negativo no alvo ->
   estado positivo no aliado; ação no inimigo -> ação no aliado; modificador do golpe -> cura). T.s = face escrita à mão. */
const SUP_HIT = { exposto: 'protegido', fraco: 'furia', amaldicoado: 'abencoado', molhado: 'regen', queimado: 'furia', congelado: 'firme', atordoado: 'inabalavel',
  enlameado: 'firme', desorientado: 'esquivo', isolado: 'abencoado', veneno: 'espinhos', eletrocutado: 'afiado', sangrando: 'vampirismo', rastreado: 'esquivo' };
const SUP_COND = { aliados: { aid: 'escudo' }, vizinhos: { aid: 'protegido' }, perdido: { aid: 'furia' } };   // as outras condições viram cura a mais
const SUP_ACT = { dissipar: { act: 'limpar' }, drenar: { aid: 'vampirismo' }, ferir: { aid: 'absorcao' }, transferir: { act: 'absorver' }, empurrar: { aid: 'abrigado' },
  banir: { aid: 'oculto' }, devolver: { aid: 'oculto' } };
const supOk = p => !p.hit && !p.pierce && !p.notaunt && !p.cond && (!p.act || TR_SUP_ACT[p.act] || !ACTIONS[p.act] || !ACTIONS[p.act].on || ACTIONS[p.act].on === 'me');
function supFace0(T) {
  if (T.s) return T.s;
  if (T.p.power) return { t: T.t.replace(/ \(.*\)$/, '') + ': cura +N', p: T.p, from: T.t };
  if (T.p.self && !T.p.act && supOk(T.p)) return { t: `${STATUS[T.p.self].n} no aliado`, p: T.p, from: T.t };   // "em si" vale no aliado
  if (supOk(T.p) && (TR_SUP_ACT[T.p.act] || T.p.heal) && !T.p.area)   // "em si" (cura, limpar, recarregar…) vale no aliado
    return { t: faceText({ act: TR_SUP_ACT[T.p.act], heal: T.p.heal }, T), p: T.p, from: T.t };
  if (supOk(T.p)) return T;
  const p = { ...T.p }, add = o => Object.assign(p, o);
  if (p.hit) { const k = p.spread ? 'ampliado' : SUP_HIT[p.hit]; delete p.hit; delete p.spread; if (k) add({ aid: k }); }   // o que espalha vira Ampliado
  if (p.act && SUP_ACT[p.act]) { const o = SUP_ACT[p.act]; delete p.act; add(o); }
  if (p.pierce) { delete p.pierce; add({ aid: 'afiado' }); }
  if (p.notaunt) { delete p.notaunt; add({ aid: 'esquivo' }); }
  if (p.cond) { const o = SUP_COND[p.cond] || { heal: 1 }; delete p.cond; add(o); }
  return { t: '', p, from: T.t };
}
// estado do aliado que já existe na mesma lista: troca por um parecido (a lista não repete opções)
const SUP_ALT = { furia: 'afiado', afiado: 'ampliado', ampliado: 'firme', esquivo: 'abrigado', abrigado: 'firme', firme: 'adaptado', adaptado: 'regen', espinhos: 'regen', oculto: 'abrigado',
  protegido: 'escudo', escudo: 'protegido', abencoado: 'protegido', inabalavel: 'firme', vampirismo: 'regen', absorcao: 'regen', regen: 'escudo' };
const faceKey = p => [p.aid || p.self || '', p.act || '', p.heal ? 'h' : '', p.area || ''].join('|');   // o que o aliado recebe
const faceText = (p, T) => [p.aid && `${STATUS[p.aid].n} no aliado`, p.act && (p.act === 'absorver' ? 'Puxa para si os estados negativos do aliado' : cap1(ACTIONS[p.act].text(0, 0, { s: 'o aliado', de: 'do aliado' }).replace(/\.$/, ''))),
  p.heal && 'Cura +N', p.area && AREAS[p.area] && `Atinge ${AREAS[p.area].n.toLowerCase()}`].filter(Boolean).join(' e ') || T.t;
const SF = new Map();   // Traço -> face de Suporte (calculada por lista, na ordem)
[...Object.values(TRACOS.race), ...Object.values(TRACOS.type)].forEach(L => {
  const F = L.map(supFace0), fixed = (f, i) => f === L[i] || f.p === L[i].p || f.p.self || f.p.power, used = new Set(F.filter(fixed).map(f => faceKey(f.p)));
  F.forEach((f, i) => {
    if (fixed(f, i)) { SF.set(L[i], f); return; }
    let p = f.p;
    for (let n = 0; n < 6 && used.has(faceKey(p)) && p.aid && SUP_ALT[p.aid]; n++) p = { ...p, aid: SUP_ALT[p.aid] };
    used.add(faceKey(p)); SF.set(L[i], { t: faceText(p, L[i]), p, from: L[i].t });
  });
});
const supFace = T => SF.get(T) || supFace0(T);
// os 3 Traços escolhidos (num Suporte, já na face de Suporte); sup = a Classe é de Suporte
function traitPieces(a, I) {
  const P = TR_AXES.map((x, i) => { const L = TRACOS[x.k][I[x.k]]; return L && a.tr[i] >= 0 ? L[a.tr[i]] || null : null; });
  return P[1] && P[1].p.k === 's' ? P.map((T, i) => (T && i !== 1 ? supFace(T) : T)) : P;
}
/* Monta uma lista de peças ({ p: peça, t: turnos, n: força ou quantidade, by: quem deu, para os avisos }) nos efeitos que
   o motor usa. É a mesma conta para Traços, habilidades Livres e itens. X = { sup, area, item, dmg, mend }.
   Devolve { fx, power, err: problemas, tip: partes que não ajudam em nada }. */
function joinFx(list, X) {
  const err = [], tip = [], fx = {}, L = { hit: [], self: [], allies: [], aid: [], bane: [] }, acts = [], sup = !!X.sup, none = X.area === 'none';
  let mend = sup ? Math.max(0, +X.mend || 0) : 0, heal = 0, healAll = 0, power = 0;
  const nm = k => (STATUS[k] || ACTIONS[k]).n.split(' (')[0];
  list.forEach(({ p, t, n, w, by }) => {
    t = Math.max(1, +t || 1); n = Math.max(0, +n || 0);
    const bad = w => err.push(`${by} ${w}`), mode = sup ? 'Suporte' : 'Ataque';
    for (const f of ['self', 'allies', 'aid', 'bane', 'hit']) {
      const k = p[f]; if (!k) continue;
      if (sup && f === 'hit') { bad('é negativo e não entra em Suporte.'); continue; }   // C4
      if (!sup && (f === 'aid' || f === 'bane')) { bad('só serve para Suporte.'); continue; }
      if (none && f !== 'allies') { bad('precisa de um alvo.'); continue; }
      if (X.item && f === 'self') { bad('não existe em item (quem usa é o jogador).'); continue; }
      const to = sup && f === 'self' ? 'aid' : f, c = f === 'hit' ? +p.spread || 0 : 0, o = L[to].find(e => e[0] === k && (e[4] || '') === (w || '')), pow = STATUS[k].pow || 0;
      if (o) {   // C3: o mesmo estado vira um só: os turnos somam; a força e a chance de espalhar ficam com a maior
        o[1] += t;
        if (n || c || w) { const n2 = Math.max(o[2] || pow, n || pow), c2 = Math.max(o[3] || 0, c); o.length = 2; o.push(n2); if (c2 || w) o.push(c2); if (w) o.push(w); }
        continue;
      }
      const e = [k, t]; if (n || c || w) e.push(n || pow); if (c || w) e.push(c); if (w) e.push(w); L[to].push(e);
    }
    if (p.act) {
      const k = sup && !X.item && TR_SUP_ACT[p.act] && p.tr ? TR_SUP_ACT[p.act] : p.act, A2 = ACTIONS[k];
      if (acts.some(x => x[0] === k)) bad('repete uma ação que a habilidade já tem.');   // C3
      else if (!actFits(k, sup ? 'support' : 'attack', 'single', X.item) || (none && (A2.on || A2.cost))) bad(`não serve para ${X.item ? 'este item' : mode}.`);   // C4
      else if ((A2.one || A2.min2) && X.area !== 'single') bad('só vale em alvo único.');
      else { const r = [k]; if (A2.def != null || A2.turns) r.push(A2.def != null ? n || A2.def : 0); if (A2.turns) r.push(t); if (w) { while (r.length < 3) r.push(0); r.push(w); } acts.push(r); }
    }
    if (p.pierce || p.notaunt || p.cond) {
      if (sup || none) bad(`não serve para ${sup ? 'Suporte' : 'item sem alvo'}.`);
      else if (p.pierce) { if (fx.pierce) bad('repete Ignora defesa.'); else fx.pierce = true; }
      else if (p.notaunt) fx.notaunt = true;
      else if (X.item && COND[p.cond].user) bad('não existe em item (quem usa é o jogador).');
      else if (fx.cond) bad('não entra: só uma condição de dano por habilidade.');
      else fx.cond = w ? [p.cond, n || 6, w] : [p.cond, n || 6];
    }
    if (p.heal) { if (sup) mend += n || 5; else if (X.item) bad('não existe em item (quem usa é o jogador).'); else heal += n || 5; }
    if (p.healAll) { healAll += n || 3; if (w) fx.healAllW = w; }
    if (p.if) {   // condicional: os efeitos dela são montados à parte
      const E = p.if, X2 = { ...X, mend: 0, coin: false };
      if (!ifFits(E, sup ? 'support' : 'attack', X.area, X.item)) bad('não combina com esta mira, com a área ou com o item.');
      else { const J = joinFx(E.do.filter(d => !DO_NUM[d.k]).map(d => ({ p: fxPiece(d), t: d.t, n: d.n, w: d.w, by: `"${fxInfo(d.k).n}"` })), X2), x = J.fx;
        err.push(...J.err); E.do.forEach(d => { if (DO_NUM[d.k]) x[d.k] = (x[d.k] || 0) + d.n; });
        if (x.dmg && !(+X.dmg > 0)) bad('dá dano a mais, mas a habilidade não causa dano.');
        (fx.ifs = fx.ifs || []).push([E.q, x]); }
    }
    if (p.power) { if (sup) mend += n || 3; else power += n || 3; }   // Poder do elemento: +dano (do elemento da carta) ou +cura
  });
  const dmg = sup || none ? 0 : Math.max(0, +X.dmg || 0) + power, has = f => L[f].map(e => e[0]), ctl = [...has('hit'), ...acts.map(x => x[0])].filter(k => CONTROL.includes(k));
  if (ctl.length > 1) err.push(`Mais de um controle (${ctl.map(nm).join(', ')}): no máximo um por habilidade.`);   // C7
  // C8: partes que se anulam
  for (const f in L) has(f).forEach(k => { const b = STATUS[k].blocks; if (b && has(f).includes(b)) err.push(`"${nm(k)}" e "${nm(b)}" se anulam: um apaga o outro.`); });
  const mine = [...has('self'), ...has('aid'), ...has('allies')];
  if (mine.includes('oculto') && mine.includes('provocando')) err.push('"Não pode ser alvo" e "Atrai os ataques" se anulam.');
  L.allies.filter(e => !e[4]).map(e => e[0]).forEach(k => { if (has('self').includes(k) || has('aid').includes(k)) err.push(`"${nm(k)}" aparece duas vezes: "todos os seus" já inclui este personagem.`); });
  if (!dmg && !sup && !none) {
    if (fx.pierce) err.push('Ignora defesa só faz efeito com dano.');
    if (fx.cond) err.push('A condição de dano só faz efeito com dano.');
    if (acts.some(x => x[0] === 'drenar')) err.push('Drenar vida só faz efeito com dano.');
  }
  if (acts.filter(x => ACTIONS[x[0]].two).length > 1 && X.item) err.push('Só uma ação com dois alvos por item.');
  // não ajuda: quem não usa habilidades não sente estes estados enquanto durar
  const st = L.hit.filter(e => STATUS[e[0]].stun).reduce((v, e) => Math.max(v, e[1]), 0);
  L.hit.forEach(e => { if (st >= e[1] && (STATUS[e[0]].out || STATUS[e[0]].bleed)) tip.push(`"${nm(e[0])}" não muda nada enquanto o alvo não puder usar habilidades: dê mais turnos a ele ou troque.`); });
  Object.entries(L).forEach(([f, l]) => { if (l.length) fx[f] = l; });
  if (acts.length) fx.act = acts;
  if (mend) fx.mend = mend;
  if (heal) fx.heal = heal;
  if (healAll) fx.healAll = healAll;
  if (X.coin) fx.coin = true;
  return { fx, power, err, tip };
}
function traitAbil(a, I) {
  const err = [], P = traitPieces(a, I), C2 = P[1] && P[1].p, sup = !!C2 && C2.k === 's';
  TR_AXES.forEach((x, i) => { if (!P[i]) err.push(`Escolha o Traço de ${x.n}.`); });
  const out = { ...a, kind: sup ? 'support' : 'attack', area: (C2 && C2.area) || a.area, range: (C2 && C2.range) || a.range };
  let wide = false;
  [0, 2].forEach(i => { const T = P[i]; if (!T || !T.p.area) return;   // C2: a área final é decidida antes dos efeitos (no Suporte também)
    if (out.area !== 'single' || wide) err.push(`${TR_AXES[i].n}: "${T.t}" só aumenta a área de uma habilidade de alvo único.`);
    else { out.area = T.p.area; wide = true; } });
  const J = joinFx(P.map((T, i) => T && { p: { ...T.p, tr: 1 }, t: a.trT[i], n: a.trN[i], by: `${TR_AXES[i].n}: "${T.t}"` }).filter(Boolean),
    { sup, area: out.area, dmg: a.dmg, mend: C2 && C2.mend ? a.mend : 0, coin: a.coin });
  err.push(...J.err);
  if (!sup) {
    const dmg = Math.max(0, +a.dmg || 0); out.dmg = dmg + J.power;
    if (J.power) out.dmgEl = I.type;   // o texto diz o elemento: "18 de dano de Fogo"
    const only = C2 && !C2.self && !C2.hit && !C2.act && !C2.pierce && !C2.cond && !C2.healAll;
    if (!dmg && only) err.push('Classe: este Traço é só dano; dê dano à habilidade.');   // C5
    if (!dmg && !J.power && !J.fx.hit && !J.fx.act) err.push('A habilidade não faz nada no alvo: dê dano, um estado ou uma ação.');
  } else {
    out.dmg = 0;
    if (C2.mend && !+a.mend) err.push('Classe: este Traço é de cura; dê o valor da cura.');
  }
  out._fx = J.fx; out._err = err; out._tip = J.tip;
  return out;
}
/* Efeitos em lista (a.fxs): habilidades e itens. As cartas feitas antes têm um campo para cada coisa (hit, self, act…)
   e continuam valendo assim; ao mudar um efeito no Editor, passam para a lista (toFxs). */
// efeito com nome antigo -> o que faz a mesma coisa, com a mesma força (STATUS_OLD em js/data.js)
const sameFx = e => { const cv = e && FX_CONV[e.k]; if (cv) e = { ...e, ...cv };   // efeito que saiu do Editor -> o mais parecido (FX_CONV)
  const [f, x] = String((e || {}).k || '').split(':'), o = STATUS_OLD[x]; return o && FX_PLACES[f] ? { ...e, k: `${f}:${o[0]}`, n: +e.n || o[1] } : e; };
function sameSt(a, item) {
  ['hit', 'self', 'allies', 'aid', 'bane'].forEach(f => { const o = STATUS_OLD[a[f]]; if (o) { a[f] = o[0]; a[f + 'N'] = +a[f + 'N'] || o[1]; } });
  // efeito que saiu do jogo (FX_DROP): sai da lista e do texto ({efeito N} some com o "e" ou a vírgula de antes; os seguintes descem 1)
  if (!Array.isArray(a.fxs) && rowsFx(abilFx(a, item)).some(e => FX_DROP.includes(e.k))) toFxs(a, item);
  if (Array.isArray(a.fxs)) {
    for (let i = a.fxs.length - 1; i >= 0; i--) { if (!FX_DROP.includes((a.fxs[i] || {}).k)) continue;
      a.fxs.splice(i, 1);
      if (a.txt) a.txt = String(a.txt).replace(new RegExp(`(,\\s*e\\s+|,\\s*|\\s+e\\s+)?\\{\\s*efeito\\s*${i + 1}\\s*\\}`, 'i'), '')
        .replace(/\{\s*efeito\s*(\d+)\s*\}/gi, (m, n) => (+n > i + 1 ? `{efeito ${n - 1}}` : m)).replace(/^\s*(e\s+|,\s*)/i, '').replace(/\s+([.,])/g, '$1').replace(/\.{2,}/g, '.').trim(); }
    a.fxs = fixFxs(a.fxs);
  }
  return a;
}
// os efeitos que só existem numa condicional: +N de dano no golpe e +N de Vida na hora
const DO_NUM = { dmg: 30, cura: 60 };
const fixIf = e => { const q = cqFix(e.q), l = (Array.isArray(e.do) ? e.do : []).map(d => DO_NUM[(d || {}).k] ? { k: d.k, n: Math.min(DO_NUM[d.k], Math.max(1, Math.round(+d.n) || 3)) } : d && d.k !== 'if' ? fixFxs([d])[0] : null).filter(Boolean);
  return q && l.length ? { k: 'if', t: 1, n: 0, c: 0, q, do: l } : null; };
// a condicional cabe aqui? Num item não há Carta (quem usa é o jogador); sem alvo, não há Alvo
const doFits = (k, kind, area, item) => (k === 'dmg' ? kind !== 'support' && area !== 'none' : k === 'cura' ? (kind === 'support' ? area !== 'none' : !item)
  : !/^(if|cond|pierce|notaunt|act:clonar)/.test(k) && !FX_GONE.includes(k) && !(k.startsWith('act:') && ACTIONS[k.slice(4)].two && item) && fxFits(k, kind, area, item));
const cqFits = (q, area, item) => !(q.a === 'alvo' && area === 'none') && !(item && (q.a === 'carta' || q.m === 'dist' || (q.a === 'alvo' && q.v === 'outro')));
const ifFits = (e, kind, area, item) => cqFits(e.q, area, item) && e.do.every(d => doFits(d.k, kind, area, item));
const fxPiece = e => { if (e.k === 'if') return { if: e };
  const [f, x] = e.k.split(':'); return x ? { [f]: x, ...(f === 'hit' && +e.c ? { spread: +e.c } : {}) } : { [f]: 1 }; };
const fixFxs = l => l.map(sameFx).filter(e => e && FX_LIST.includes(e.k)).map(e => { if (e.k === 'if') return fixIf(e); const i = fxInfo(e.k), int = (v, lo, hi, d) => { v = Math.round(+v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
  return { k: e.k, t: int(e.t, 1, 9, i.t || 1), n: i.num ? int(e.n, 0, i.num[2], 0) : 0, c: e.k.startsWith('hit:') && STATUS[e.k.slice(4)].spread ? int(e.c, 0, 100, 0) : 0, ...(i.only && groupOf(e.w) ? { w: e.w } : i.group ? { w: 'type:fogo' } : {}), ...(e.nm && (STATUS[e.k.split(':')[1]] || {}).q ? { nm: String(e.nm).replace(/[^\p{L}-]/gu, '').slice(0, 20) } : {}) }; }).filter(Boolean);
// o efeito cabe aqui? (mira, área e se é item)
function fxFits(k, kind, area, item, e) {   // e = o efeito inteiro (só a condicional precisa)
  if (k === 'if') return ifFits(e || newFx('if'), kind, area, item);
  const [f, x] = k.split(':'), sup = kind === 'support', none = area === 'none';
  if (f === 'act') return actFits(x, kind, area, item) && !(ACTIONS[x].min2 && area !== 'single' && !none);
  if (f === 'allies' || f === 'healAll') return true;
  if (none) return false;
  if (f === 'aid' || f === 'bane') return sup;
  if (f === 'self' || f === 'heal') return !sup && !item;
  if (f === 'cond') return !sup && !(item && COND[x].user);
  return !sup;   // hit, pierce, notaunt
}
const joinRows = (a, item) => joinFx(a.fxs.map(e => ({ p: fxPiece(e), t: e.t, n: e.n, w: e.w, by: `"${fxInfo(e.k).n}"` })),
  { sup: a.kind === 'support', area: a.area, item, dmg: a.dmg, mend: a.mend, coin: a.coin });
// efeitos do jogo ({ hit: […], act: […] }) -> lista de efeitos do Editor, sem perder nada
const fxsOf = fx => fixFxs(rowsFx(fx));
// passa uma habilidade Livre ou o efeito de um item para a lista (a mesma coisa no jogo)
function toFxs(a, item) {
  if (Array.isArray(a.fxs)) return a;
  const fxs = fxsOf(abilFx(a, item)), { mend, coin } = a;
  return Object.assign(a, noFx(), { mend: +mend || 0, coin: !!coin, fxs });
}
// habilidade feita de Traços (versão antiga) -> a mesma habilidade com os efeitos em lista
function dropTraits(a, I) {
  if (!Array.isArray(a.tr)) return a;
  const T = traitAbil(a, I), fx = T._fx;
  Object.assign(a, noFx(), { kind: T.kind, area: T.area, range: T.range, dmg: T.dmg, mend: fx.mend || 0, coin: !!fx.coin, fxs: fxsOf(fx) });
  delete a.tr; delete a.trT; delete a.trN;
  return a;
}
// a habilidade como o jogo usa: as feitas de Traços são montadas; as outras ficam como estão
const withTraits = (a, I) => (Array.isArray(a.tr) ? traitAbil(a, I) : a);
// campos do editor -> [efeito, turnos, força, chance] (o que é padrão fica de fora)
function stFx(a, f) {
  const k = a[f], s = STATUS[k] || {}, int = (v, max) => Math.min(max, Math.max(0, Math.round(+v || 0)));
  const r = [k, Math.max(1, int(a[f + 'T'], 9))], n = s.pow ? int(a[f + 'N'], 20) : 0, c = s.spread ? int(a[f + 'C'], 100) : 0;
  if (n || c) r.push(n || s.pow);
  if (c) r.push(c);
  return r;
}
// a ação na hora: [ação, quantidade, turnos] (só o que ela usa)
function actFx(a) {
  const A2 = ACTIONS[a.act]; if (!A2) return null;
  const r = [a.act];
  if (A2.def != null || A2.turns) r.push(A2.def != null ? Math.min(50, Math.max(1, Math.round(+a.actN || A2.def))) : 0);
  if (A2.turns) r.push(Math.min(9, Math.max(1, Math.round(+a.actT || A2.turns))));
  return r;
}
// a ação cabe nesta habilidade? (Ataque: no inimigo ou geral · Suporte: no aliado ou geral · algumas só com alvo único ou só em itens)
const actFits = (k, kind, area, item) => { const A2 = ACTIONS[k]; if (!A2) return false;
  if (A2.item && !item) return false;
  if (A2.cost && item) return kind === 'support' && area !== 'none';   // perder PV: no personagem escolhido
  if (A2.char && item) return false;   // só em habilidades (precisa de quem usa)
  if (area === 'none') return !A2.on;
  if (A2.on && A2.on !== (kind === 'support' ? 'me' : 'op')) return false;
  return !A2.one || area === 'single'; };
function abilFx(a, item) {
  if (a._fx) return a._fx;   // feita de Traços (traitAbil)
  if (Array.isArray(a.fxs)) return joinRows(a, item).fx;   // efeitos em lista
  const fx = {}, act = actFits(a.act, a.kind, a.area, item) ? actFx(a) : null;
  if (a.area === 'none') { if (act) fx.act = act; return fx; }   // sem alvo (item): só uma ação geral
  if (a.kind === 'support') {
    if (a.aid) fx.aid = stFx(a, 'aid');
    if (a.bane) fx.bane = stFx(a, 'bane');
    if (+a.mend) fx.mend = +a.mend;
    if (act) fx.act = act;
    if (a.coin) fx.coin = true;
    return fx;
  }
  if (a.hit) fx.hit = stFx(a, 'hit');
  if (act) fx.act = act;
  if (a.pierce) fx.pierce = true;
  if (a.self) fx.self = stFx(a, 'self');
  if (a.allies) fx.allies = stFx(a, 'allies');
  if (+a.heal) fx.heal = +a.heal;
  if (+a.healAll) fx.healAll = +a.healAll;
  if (a.coin) fx.coin = true;
  return fx;
}
/* Efeito de um item nos mesmos campos de uma habilidade (sem nome, nível nem "em si mesmo": quem usa é o jogador).
   d.use = o que o Editor montou; sem d.use, o item antigo (d.effect) traduzido por itemUse. Área 'none' = sem alvo. */
// o texto guardado que ainda diz "Cura {cura}" passa para "+{cura} de Vida"
const newCure = a => { if (a.txt) a.txt = String(a.txt).replace(/(?<!\p{L})cura \{\s*cura\s*\}(?: de vida)?(?:( )de(?= (?:um|uma|todos)(?!\p{L}))|( )dos(?= seus))?/giu, (m, um, dos) => '+{cura} de Vida' + (um ? ' em' : dos ? ' nos' : '')); };
function normalizeUse(u) {
  u = { ...noFx(), kind: 'attack', area: 'single', dmg: 0, note: '', ...(u || {}) }; newCure(u);
  if (u.kind !== 'support') u.kind = 'attack';
  if (!AREAS[u.area]) u.area = 'single';
  Object.assign(u, { self: '', allies: '', heal: 0, healAll: 0 });
  if (Array.isArray(u.fxs)) u.fxs = fixFxs(u.fxs); else delete u.fxs;
  delete u.name; delete u.lvl;
  return u;
}
const useFromCard = c => normalizeUse({ kind: c.support ? 'support' : 'attack', area: c.area, dmg: c.dmg || 0, mend: (c.fx || {}).mend || 0, coin: !!(c.fx || {}).coin, fxs: fxsOf(c.fx || {}) });
const itemUseOf = d => (d.use ? normalizeUse(d.use) : useFromCard(itemUse(d.effect, d.effN, d.effT)));
// o efeito do item como o jogo usa: { support, area, dmg, fx }
function cardUse(u) {
  const sup = u.kind === 'support';
  return { support: sup, area: u.area, dmg: sup || u.area === 'none' ? 0 : Math.max(0, +u.dmg || 0), fx: abilFx(u, true) };
}
/* TEXTO LIVRE: a.txt é escrito à mão no Editor e guardado com marcas ({dano}, {cura}, {moeda} e {efeito N}), que fillTxt
   (js/data.js) escreve por extenso: "Causa {dano} de dano e {efeito 1}." vira "Causa 15 de dano e aplica Silenciado.". Sem
   a.txt, o texto é automático (autoTxt). */
const rowsOf = (a, item) => (Array.isArray(a.fxs) ? a.fxs : rowsFx(abilFx(a, item)));
const hasTxt = a => !!String(a.txt || '').trim();
const rowText = (e, a, item) => fxSay(e, item);
// um efeito explicado, para o Editor: "Silenciado: não usa habilidades, por 2 turnos"
function fxExplain(e, a, item) {
  if (e.k === 'if') return fxSay(e, item);
  const [f, x] = e.k.split(':'), i = fxInfo(e.k), n = e.n || (i.num ? i.num[1] : 0);
  return FX_PLACES[f] ? stText([x, e.t, e.n, e.c, e.w]) : f === 'act' ? actText([x, n, e.t, e.w], { ...whoText(a.area, a.kind === 'support', item), item }) : f === 'cond' ? COND[x].txt(n, item, e.w) : i.n + onlyText(e.w);
}
const fillFor = (a, item) => ({ dmg: a.kind === 'support' ? 0 : a.dmg, mend: a.mend, rows: rowsOf(a, item), item });
function freeText(a, item) {
  const s = String(a.txt).replace(/\s+/g, ' ').replace(/\[/g, '(').replace(/\]/g, ')').trim();
  return fillTxt(s, fillFor(a, item)).replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
}
// o texto automático, escrito com as marcas: ponto de partida para escrever à mão
const txtTemplate = (a, item) => autoTxt({ sup: a.kind === 'support', area: a.area, dmg: a.dmg, mend: a.mend, coin: a.coin, rows: rowsOf(a, item), item });
// o que a habilidade faz e o texto livre não conta (a marca, ou o mesmo texto escrito à mão, serve)
function txtMissing(a, item) {
  if (!hasTxt(a)) return [];
  const full = freeText(a, item), low = full.toLowerCase(), out = [], num = n => new RegExp(`(^|\\D)${n}(\\D|$)`).test(full), sup = a.kind === 'support';
  const cited = new Set([...String(a.txt).matchAll(TOKEN)].map(m => m[1].toLowerCase() + (m[1].toLowerCase() === 'efeito' ? +m[2] || 1 : '')));
  if (!sup && a.area !== 'none' && +a.dmg && !cited.has('dano') && !num(+a.dmg)) out.push(`${+a.dmg} de dano`);
  if (sup && +a.mend && !cited.has('cura') && !num(+a.mend)) out.push(`+${+a.mend} de Vida`);
  rowsOf(a, item).forEach((e, i) => { if (!cited.has('efeito' + (i + 1)) && !low.includes(fxSay(e, item).toLowerCase())) out.push(fxSay(e, item)); });
  if (a.coin && !/moeda|coroa|\bcara\b/.test(low)) out.push('a moeda');
  return out;
}
// a lista de efeitos mudou: map[i] = nova posição do efeito i (−1 = saiu); as marcas do texto acompanham
const remapTxt = (a, map) => { if (a.txt) a.txt = a.txt.replace(TOKEN, (m, k, n) => { if (k.toLowerCase() !== 'efeito') return m; const j = map[(+n || 1) - 1]; return j == null || j < 0 ? '' : `{efeito ${j + 1}}`; }); };
// texto de um item montado no Editor
function useText(u) {
  if (hasTxt(u)) return [freeText(u, true), String(u.note || '').trim()].filter(Boolean).join(' ');
  const c = cardUse(u), parts = [], t = fxText(c.area, c.fx, c.support, true, c.dmg); if (t) parts.push(t);
  if (String(u.note || '').trim()) parts.push(String(u.note).trim());
  return parts.join(' ') || 'Sem efeito.';
}
// habilidade de uma carta do jogo -> campos do editor
const abilFromAtk = a => normalizeAbil({ name: a.name, kind: a.support ? 'support' : 'attack', lvl: a.lvl, area: a.area, range: a.range, dmg: a.dmg, mend: a.fx.mend || 0, coin: !!a.fx.coin, fxs: fxsOf(a.fx), note: '' });
// linha do texto da carta: "[{alvo emerald 1}Nome] Causa 15 de dano e aplica Silenciado."
// no código do ícone: área (pontos), nível (cor) e alcance (forma: 1 hexágono, 2 losango, 3 círculo)
function abilityLine(a) {
  const ink = LEVEL_INK[a.lvl] || 'emerald', dmg = +a.dmg || 0, parts = [], sup = a.kind === 'support';
  const tag = `{${AREA_TAG[a.area] || 'alvo'} ${ink} ${RANGE_N[rangeKey(a.range)]}}`;
  const t = hasTxt(a) ? freeText(a) : fxText(a.area, abilFx(a), sup, false, dmg, a.dmgEl && TYPES[a.dmgEl] ? TYPES[a.dmgEl].n : ''); if (t) parts.push(t);
  if (String(a.note || '').trim()) parts.push(String(a.note).trim());
  return `[${tag}${String(a.name || 'Habilidade').trim() || 'Habilidade'}] ${parts.join(' ')}`.trim();
}
// linha de uma passiva: "[{passiva}Pele de pedra] +3 de escudo." (sem nome: "Passiva")
const passiveLine = p => `[{passiva}${p.name || 'Passiva'}] ${passiveText(p)}`;
// só para cartas antigas, que tinham as habilidades escritas à mão: "[{alvo emerald}Nome] 6 de dano…"
function parseAbility(line) {
  const m = line.match(/^\s*\[\{\s*([^\s}]*)\s*([^}]*)\}\s*([^\]]*)\]\s*(.*)$/) || line.match(/^\s*\[([^\]]*)\]\s*(.*)$/);
  if (!m) return null;
  const [tag, color, name, text] = m.length === 5 ? [m[1], m[2], m[3], m[4]] : ['', '', m[1], m[2]];
  const t = nrm(text), tg = nrm(tag), a = { name: name.trim(), ...noFx(), note: '' };
  a.area = /colun|fila|perfura/.test(tg) ? 'line' : /fileir|linha|frente/.test(tg) ? 'front' : /todos|tudo|area/.test(tg) ? 'all' : 'single';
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

/* ---------------- terrenos ----------------
   Carta de terreno: vai numa casa da primeira fila de quem joga. Enquanto está em jogo dá um estado (st, força n),
   na área dele (area, ver TER_AREA), a quem ele diz: who = 'own' (personagens de quem jogou), 'opp' (do adversário)
   ou 'all' (todos); el = só os de um Elemento ('' = todos). st = 'base' (Posto avançado) em vez de um estado: quem jogou
   pode colocar cartas nas casas livres da área. Tem Vida e pode ser atacado (ver js/engine.js).
   Os efeitos que impedem de agir ou de ser alvo (não usar habilidades, não poder ser alvo, atrair os ataques) ficam de fora: travariam a partida. */
const TER_STATUS = ['furia', 'escudo', 'regen', 'protegido', 'espinhos', 'abencoado', 'vampirismo',
  'veneno', 'sangrando', 'congelado', 'enlameado', 'amaldicoado', 'fraco', 'exposto'];
const TER_WHO = { own: 'seus personagens', opp: 'os personagens do adversário', all: 'todos os personagens' };
// área do efeito no tabuleiro (a fila é a coluna da carta, de cima a baixo; a linha, de um lado ao outro)
const TER_AREA = { r1: { n: 'Casas vizinhas', say: 'nas casas vizinhas a ele' }, r2: { n: 'Até 2 casas ao redor', say: 'até 2 casas ao redor dele' },
  col: { n: 'A fila inteira', say: 'na fila dele inteira' }, row: { n: 'A linha inteira', say: 'na linha dele inteira' } };
// efeito que não é um estado: base = quem jogou pode colocar personagens e Missões nas casas livres da área
const TER_BASE = { k: 'base', ic: '🏕️', n: 'Posto avançado', d: 'quem jogou pode colocar personagens e Missões nas casas livres da área do terreno' };
const newTer = () => ({ st: 'furia', n: 0, who: 'own', el: '', area: 'r1' });
function normalizeTer(t) {
  t = { ...newTer(), ...(t || {}) };
  const o = STATUS_OLD[t.st]; if (o) { t.st = o[0]; t.n = +t.n || o[1]; }
  if (!TER_STATUS.includes(t.st) && t.st !== 'base') t.st = 'furia';
  if (!TER_AREA[t.area]) t.area = 'r1';
  if (t.st === 'base') { t.n = 0; t.who = 'own'; t.el = ''; }
  t.n = STATUS[t.st] && STATUS[t.st].pow ? Math.min(STATUS[t.st].pct ? 100 : 20, Math.max(0, Math.round(+t.n || 0))) : 0;
  if (!TER_WHO[t.who]) t.who = 'own';
  t.el = '';   // o Elemento saiu das cartas (dez. 2026): o terreno vale para todos de "Quem recebe"
  delete t.scene;
  return t;
}
/* ---------------- Histórias ----------------
   hist = { mis: a missão (ver HIST_MIS em js/data.js), rew: [recompensas] }. A narrativa é o texto de ambientação da carta. */
const newHist = (sub = 'missao') => sub === 'conto' ? { sub, req: { k: 'meus', n: CONTO_REQ.meus.def } }
  : { sub, mis: { k: 'derrotar', n: HIST_MIS.derrotar.def }, rew: [{ k: 'forca', n: REWARDS.forca.def }] };
function normalizeHist(h) {
  h = h || newHist();
  const sub = h.sub === 'conto' ? 'conto' : 'missao';
  if (sub === 'conto') {   // o efeito do Conto fica em d.use (como um item)
    const r0 = h.req || {}, k = CONTO_REQ[r0.k] ? r0.k : 'meus', R = CONTO_REQ[k];
    const req = { k, n: R.one ? 1 : Math.min(20, Math.max(1, Math.round(+r0.n || R.def))) };
    if (k === 'meus' && groupOf(r0.w)) req.w = r0.w;
    if (R.ter && r0.ter) { req.ter = String(r0.ter); req.tn = String(r0.tn || ''); }
    return { sub, req };
  }
  const m0 = h.mis || {}, k = HIST_MIS[m0.k] ? m0.k : 'derrotar', M = HIST_MIS[k];
  const m = { k, n: M.one ? 1 : Math.min(200, Math.max(1, Math.round(+m0.n || M.def))) };
  if (M.w && groupOf(m0.w)) m.w = m0.w;
  if (M.ter && m0.ter) { m.ter = String(m0.ter); m.tn = String(m0.tn || ''); }
  if (M.card && m0.id) { m.id = String(m0.id); m.cn = String(m0.cn || ''); delete m.w; }
  let rew = (Array.isArray(h.rew) ? h.rew : []).filter(r => r && REWARDS[r.k]).slice(0, 3)
    .map(r => ({ k: r.k, n: Math.min(20, Math.max(1, Math.round(+r.n || REWARDS[r.k].def))), ...(REWARDS[r.k].w && groupOf(r.w) ? { w: r.w } : {}) }));
  if (!rew.length) rew = newHist().rew;
  return { sub, mis: m, rew };
}
// efeito padrão de um Conto novo: trocar as suas fileiras
const newContoUse = () => normalizeUse({ kind: 'support', area: 'none', dmg: 0, fxs: [newFx('act:fileiras')] });
const histText = (h, use) => h.sub === 'conto' ? `[Requer] ${reqText(h.req)}\n[Conto] ${useText(use || newContoUse())}`
  : `[Missão] ${misText(h.mis)}\n[Recompensa] ${h.rew.map(rewText).join(' ')}`;
// a faixa da carta: "História • Conto" ou "História • Missão"
const histClass = h => `História • ${h && h.sub === 'conto' ? 'Conto' : 'Missão'}`;

// o efeito como o motor usa (força já resolvida) e o texto da carta
const terAura = t => ({ st: t.st, n: +t.n || (STATUS[t.st] && STATUS[t.st].pow) || 0, who: t.who, el: t.el, area: TER_AREA[t.area] ? t.area : 'r1' });
function terText(t) {
  const ar = (TER_AREA[t.area] || TER_AREA.r1).say;
  if (t.st === 'base') return `Enquanto estiver em jogo, você pode colocar personagens e Missões ${{ r1: 'nas casas livres vizinhas a ele', r2: 'nas casas livres até 2 casas ao redor dele', col: 'nas casas livres da fila dele', row: 'nas casas livres da linha dele' }[t.area] || 'nas casas livres vizinhas a ele'}.`;
  const s = STATUS[t.st], n = +t.n || s.pow;
  return `Enquanto estiver em jogo, ${TER_WHO[t.who]}${t.el && TYPES[t.el] ? ` de ${TYPES[t.el].n}` : ''} ${ar} recebem ${stName(t.st, n)}${s.tick ? ' por turno' : ''}.`;
}

/* ---------------- carta do editor (def) ----------------
   def = { id, kind: 'criatura'|'item'|'terreno', look, abil: [...], pass: [...], effect, effN, effT, ter, rarity, pack, collection, num }
   O alcance é de cada habilidade (abil[i].range); o `range` da carta, das versões anteriores, passa para as habilidades.
   num = número fixo da carta na coleção (ver setInfoOf em js/custom.js)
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
  d.kind = d.kind === 'item' || d.kind === 'apoiador' ? 'item' : ['terreno', 'historia'].includes(d.kind) ? d.kind : 'criatura';
  if (d.kind === 'terreno') { d.ter = normalizeTer(d.ter); d.abil = []; d.pass = []; } else delete d.ter;
  if (d.kind === 'historia') { d.hist = normalizeHist(d.hist); d.abil = []; d.pass = []; if (d.hist.sub === 'conto' && !d.use) d.use = newContoUse(); if (d.hist.sub === 'missao') delete d.use; } else delete d.hist;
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
  // alcance antigo da carta: as habilidades que ainda não têm o próprio ficam com ele
  if ('range' in d) { const r = rangeKey(d.range); d.abil.forEach(a => { if (!RANGES.includes(a.range)) a.range = r; }); delete d.range; }
  d.abil = d.abil.map(normalizeAbil);
  if (upgrade) upgradeV5(d);
  d.abil.forEach(a => delete a.plus);
  ['acts', 'act', 'react'].forEach(k => delete d.look[k]);
  d.pass = Array.isArray(d.pass) ? d.pass : [];
  // item: Runa (slot 'runa'; o bônus em d.pass, um só) ou Consumível (sem slot: faz o efeito uma vez).
  // Os Equipamentos antigos (slot = parte do corpo) viram Runa com a primeira passiva que uma Runa dá.
  if (d.kind === 'item' && d.slot) { d.slot = 'runa';
    const tags = d.pass.filter(x => x && (x.q || x.k === 'sombra' || RUNE_Q.sempre.fx.includes(x.k))).slice(0, RUNE_MAX).map(normalizeTag);
    d.pass = tags.length ? tags : [newRune()]; if (typeof d.rtxt !== 'string') delete d.rtxt; }
  else { delete d.slot; delete d.rtxt; d.pass = d.kind === 'item' ? [] : d.pass.map(normalizePassive); }
  // estrelas, pé e de quem evolui (só personagens; o Movimento antigo, 'soldado' etc., vira pé 1)
  if (d.kind === 'criatura') { d.star = starOf(d); d.mov = movOf(d); if (d.star > 1 && d.evo) d.evo = String(d.evo); else delete d.evo; }
  else { delete d.star; delete d.mov; delete d.evo; }
  delete d.ex;
  if (d.use) d.use = normalizeUse(d.use); else delete d.use;
  const old = ITEM_LEGACY[d.effect]; if (old) { d.effect = old[0]; d.effN = old[1]; }
  if (!ITEM_FX[d.effect]) d.effect = 'draw';
  if (d.effN == null || d.effN === '') d.effN = ITEM_FX[d.effect].def || 0;
  if (ITEM_FX[d.effect].turns) d.effT = Math.max(1, +d.effT || ITEM_FX[d.effect].turns); else delete d.effT;   // turnos do efeito
  d.rarity = Math.min(4, Math.max(1, +d.rarity || 1));
  d.pack = d.pack || 'todos';
  if (d.kind === 'criatura') { const I = cardInfo(d); d.abil.forEach(a => dropTraits(a, I)); }
  d.abil.forEach(a => sameSt(a)); if (d.use) sameSt(d.use, true);
  d.v = 5;
  return syncLook(d);
}
// o que o desenho mostra e vem de outro lugar: texto das regras, raridade e se é personagem
function syncLook(d) {
  const L = d.look, cr = d.kind === 'criatura', ter = d.kind === 'terreno';
  L.char = cr || ter;   // personagem e terreno mostram a Vida
  if (ter) { d.ter = normalizeTer(d.ter); L.cardClass = 'Terreno'; }
  const hi = d.kind === 'historia'; if (hi) { d.hist = normalizeHist(d.hist); L.cardClass = histClass(d.hist); L.char = d.hist.sub === 'missao'; }   // a Missão mostra a Vida
  Object.keys(LOOK_OPT).forEach(k => { if (!LOOK_OPT[k].includes(L[k])) delete L[k]; });
  // a classe Elementais virou Canalizadores: cartas do Editor feitas antes trocam o texto sozinhas
  L.cardClass = String(L.cardClass || '').replace(/^([^•]*•\s*)elementa(?:is|l)(?=\s*(?:•|$))/i, '$1Canalizadores');
  const I = cr ? cardInfo(d) : null;
  L.rulesText = ter ? terText(d.ter) : hi ? histText(d.hist, d.use) : cr ? [...(d.pass || []).map(passiveLine), ...d.abil.map(a => abilityLine(withTraits(a, I)))].join('\n') : d.slot ? equipText(d.pass) : d.use ? useText(d.use) : itemText(d.effect, d.effN, d.effT);
  L.rarityType = RARITY_LOOK[d.rarity] || RARITY_LOOK[1];
  return d;
}
// texto de uma Runa: o que ela dá a quem a usa
const equipText = pass => (pass || []).map(runeText).join('\n');
// a faixa do item: "Runa • Ataque" ou "Consumível"
const itemClass = (slot, pass) => (EQUIP_SLOTS[slot] ? `Runa • ${runeName(pass)}` : 'Consumível');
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
  if (d.kind === 'criatura') learnClass(d.look && d.look.cardClass);   // Raça ou Classe nova: o jogo passa a conhecer
  const I = cardInfo(d), cr = d.kind === 'criatura';
  // numeração: no navegador vem da posição na coleção (setInfoOf em js/custom.js); no servidor, a gravada na carta
  const studio = { ...d.look, cardClass: cr || d.kind === 'terreno' || d.kind === 'historia' ? d.look.cardClass : itemClass(d.slot, d.pass), setInfo: typeof setInfoOf === 'function' ? setInfoOf(d) : (d.look.setInfo || '') };
  const base = { id: d.id, name: I.name, rarity: +d.rarity || 1, pack: d.pack || 'todos', img: null, custom: !BASE_CARDS[d.id], studio, studioOv: null };
  if (d.kind === 'terreno') return { ...base, kind: 'terreno', hp: I.hp, aura: terAura(d.ter), text: terText(d.ter) };
  if (d.kind === 'historia') { const H = normalizeHist(d.hist), lore = String(d.look.flavorText || '');
    if (H.sub === 'conto') { const u = normalizeUse(d.use || newContoUse());
      return { ...base, kind: 'historia', sub: 'conto', req: H.req, lore, effect: '', n: 0, t: 0, use: cardUse(u), text: `Requer: ${reqText(H.req)} ${useText(u)}` }; }
    return { ...base, kind: 'historia', sub: 'missao', hp: I.hp, type: '', race: '', cls: '', attacks: [], passives: [], mis: H.mis, rew: H.rew, lore,
      text: `Missão: ${misText(H.mis)} Recompensa: ${H.rew.map(rewText).join(' ')}` }; }
  if (!cr && d.slot) return { ...base, kind: 'item', effect: '', n: 0, t: 0, use: null, text: equipText(d.pass),
    equip: { slot: d.slot, pass: d.pass.map(normalizeTag) } };
  if (!cr) return { ...base, kind: 'item', effect: d.use ? '' : d.effect, n: +d.effN || 0, t: +d.effT || 0,
    use: d.use ? cardUse(normalizeUse(d.use)) : itemUse(d.effect, d.effN, d.effT), text: d.use ? useText(d.use) : itemText(d.effect, d.effN, d.effT) };
  // habilidades feitas de Traços: Raça, Classe e Elemento da carta montam a habilidade (traitAbil)
  return { ...base, kind: 'criatura', type: I.type,
    hp: I.hp, weak: null, race: I.race, cls: I.cls, star: starOf(d), mov: movOf(d), ...(d.evo && starOf(d) > 1 ? { evo: d.evo } : {}),
    passives: I.passives.map(p => ({ k: p.k, n: +p.n || 0, name: p.name || '', ...(p.w ? { w: p.w } : {}) })),
    attacks: I.abilities.map(a0 => {
      const a = withTraits(a0, I), tr = Array.isArray(a0.tr) ? { tr: a0.tr } : {};
      // o nível da habilidade (cor) é a sua recarga
      const sup = a.kind === 'support', area = AREAS[a.area] ? a.area : 'single';
      const dmg = sup || area === 'none' ? 0 : Math.max(0, +a.dmg || 0);
      return { ...A(a.name || 'Habilidade', a.lvl, dmg, area, abilFx(a), sup), lvl: a.lvl, range: rangeKey(a.range), ...tr, ...(a.dmgEl ? { dmgEl: a.dmgEl } : {}), ...(hasTxt(a) ? { text: freeText(a) } : {}) };
    }) };
}


/* ---------------- cartas de teste no modelo do Editor ----------------
   As cartas de data.js ganham o mesmo desenho das cartas do Editor.
   Como no Editor, o nível de cada habilidade (tinta) é a recarga: Emerald 1, Amber 2, Ruby 3. */
function lookFromCard(c, num, total) {
  const cr = c.kind === 'criatura';
  return { ...defaultLook(),
    activeInks: [cr ? INK_OF_TYPE[c.type] || 'steel' : 'steel'], borderStyle: 'default',
    cardTitle: c.name, cardSubtitle: cr ? 'Personagem' : 'Item',
    cardClass: cr ? [RACES[c.race], CLASSES[c.cls], TYPES[c.type].n].join(' • ') : c.kind === 'terreno' ? 'Terreno' : c.kind === 'historia' ? histClass(c) : itemClass(c.equip && c.equip.slot, c.equip && c.equip.pass),
    char: cr, hp: String(c.hp || ''),
    rulesText: cr ? [...(c.passives || []).map(passiveLine), ...c.attacks.map(a => abilityLine(abilFromAtk(a)))].join('\n') : c.text,
    setInfo: `${String(num).padStart(3, '0')}/${String(total).padStart(3, '0')} • PT • ${packCode(c.pack)}`,
    rarityType: RARITY_LOOK[c.rarity] || RARITY_LOOK[1], chkFlavor: false, chkArtist: false };
}
CARDS.forEach((c, i, all) => {
  if (c.kind === 'criatura') c.attacks.forEach(a => { a.lvl = Math.min(3, Math.max(1, a.pa)); a.pa = a.lvl; });
  c.studio = lookFromCard(c, i + 1, all.length); c.studioOv = null;
});
// as cartas originais como vieram de data.js (uma versão publicada pelo Editor troca a de CARDS, não esta)
const BASE_CARDS = Object.fromEntries(CARDS.map(c => [c.id, c]));
/* Legenda de uma carta: o que fazem os estados que ela cita, com a força que ela usa (ao ampliar a carta e no menu de
   habilidades da batalha). [{ ic, n, d }] */
function cardTerms(c) {
  const out = new Map(), add = (k, n) => { const s = STATUS[k]; if (s) out.set(s.n + (n || s.pow || ''), { k, ic: s.ic, n: s.q ? stName(k, n) : s.n, d: s.say(n || s.pow) }); };
  [...(c.attacks || []), ...(c.use ? [c.use] : [])].flatMap(a => [a.fx || {}, ...((a.fx || {}).ifs || []).map(x => x[1])]).forEach(fx => Object.keys(FX_PLACES).forEach(f => fxL(fx[f]).forEach(e => add(e[0], e[2]))));
  if (c.aura) add(c.aura.st, c.aura.n);
  return [...out.values()];
}


// ===== js/engine.js =====
/* =========================================================
   MOTOR DA BATALHA — só as regras, sem tela
   - O estado da partida (`g`) é um objeto simples (dá para guardar em JSON e mandar pela rede).
   - Cada jogada é uma função E.xxx(g, …) que confere se é válida, muda o estado e devolve uma
     lista de acontecimentos (events) para a tela animar. Jogada inválida: { ok: false, why }.
   - Os sorteios usam uma semente guardada no estado: a mesma partida com as mesmas jogadas dá
     sempre o mesmo resultado (no seu aparelho, no do oponente e no servidor).
   Depende só de js/data.js (RULES, STATUS, PASSIVES, atksOf…). Funciona no navegador e no Node.
   Campo de cada lado: índices 0-2 = linha de frente, 3-5 = linha de trás (índice % 3 = a fila).
   Por turno o jogador coloca personagens e usa itens à vontade, mas só 1 personagem ataca (RULES.actionsPerTurn
   ataques) e, com RULES.endTurnOnAct, atacar encerra o turno. Habilidades que não atacam (cura, defesa, efeitos nos
   seus personagens: suporte ou sem alvo) não gastam o ataque nem passam a vez. Depois de usada, a habilidade recarrega por tantos turnos do jogador quanto o seu nível (x.cd).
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
  /* ---------------- modo Tático ----------------
     Um tabuleiro só, de TAC.cols × TAC.rows casas, dividido pelos dois jogadores. A casa i fica na fila floor(i / cols) e na
     coluna i % cols; as listas s.field dos dois lados usam os mesmos números de casa, cada uma só com as cartas daquele
     jogador. A primeira fila de 'me' é a de baixo (rows − 1); a de 'op', a de cima (0); a do meio é neutra.
     Terrenos: g.ters (cada um com own = quem jogou e sq = a casa), numa casa da primeira fila de quem jogou (até TAC.terMax cada; Missões, até TAC.misMax).
     Pontos de ação: s.ap (TAC.ap por turno). Andar (1 casa) e usar uma habilidade (ataque, cura ou bônus) custam 1;
     um personagem pode gastar todos, mas cada habilidade só uma vez por turno. Ação extra dá +1 ponto. Colocar cartas, usar itens e Contos e equipar Runas não custam. Carta que acabou de entrar fica de costas (x.down) até o próximo turno do
     dono: não anda, não age e nada dela conta. Ao chegar ao turno TAC.lastTurn, a partida termina empatada. */
  const TAC = { cols: 4, rows: 5, ap: 3, lastTurn: 99, terMax: 1, misMax: 1 };   // terMax / misMax = terrenos / Missões de cada jogador na mesa
  const tac = s => !!(s && s.cols);
  const isTac = g => !!g && g.mode === 'tatico';
  const sqR = i => Math.floor(i / TAC.cols), sqC = i => i % TAC.cols;
  const sqOf = (r, c) => (r >= 0 && r < TAC.rows && c >= 0 && c < TAC.cols ? r * TAC.cols + c : -1);
  const sqDist = (a, b) => Math.max(Math.abs(sqR(a) - sqR(b)), Math.abs(sqC(a) - sqC(b)));
  const ALL_SQ = Array.from({ length: TAC.cols * TAC.rows }, (_, i) => i);
  const homeRow = who => (who === 'me' ? TAC.rows - 1 : 0);
  const homeSq = who => ALL_SQ.filter(i => sqR(i) === homeRow(who));
  const cornerSq = who => [sqOf(homeRow(who), 0), sqOf(homeRow(who), TAC.cols - 1)];
  const fwd = who => (who === 'me' ? -1 : 1);   // "para frente" = em direção ao adversário
  const near8 = i => ALL_SQ.filter(j => j !== i && sqDist(i, j) === 1);
  const terAt = (g, i) => ((g && g.ters) || []).find(x => x.sq === i) || null;
  const freeSq = (g, i) => i >= 0 && i < ALL_SQ.length && !g.me.field[i] && !g.op.field[i] && !terAt(g, i);
  // área do efeito de um terreno T: r1 = casas vizinhas, r2 = até 2 casas, col = a fila (coluna) dele, row = a linha dele
  const terIn = (T, i) => { const a = (C(T).aura || {}).area || 'r1';
    return i !== T.sq && (a === 'col' ? sqC(i) === sqC(T.sq) : a === 'row' ? sqR(i) === sqR(T.sq) : sqDist(i, T.sq) <= (a === 'r2' ? 2 : 1)); };
  // onde `who` pode pôr personagens e Missões: casas livres da primeira fila e da área dos seus Postos avançados
  const placeSq = (g, who) => { const out = new Set(homeSq(who).filter(i => freeSq(g, i)));
    ((g && g.ters) || []).forEach(T => { if (T.own === who && (C(T).aura || {}).st === 'base') ALL_SQ.forEach(i => terIn(T, i) && freeSq(g, i) && out.add(i)); });
    return [...out].sort((p, q) => p - q); };
  // no Tático, cada jogador tem no máximo TAC.misMax Missões na mesa
  const misFull = (g, who, h) => isTac(g) && isMis(h) && occupied(g[who]).filter(i => isMis(g[who].field[i])).length >= TAC.misMax;
  // onde `who` pode jogar um terreno: casa livre da primeira fila, até TAC.terMax dele na mesa
  const terSq = (g, who) => (g.ters.filter(x => x.own === who).length >= TAC.terMax ? [] : homeSq(who).filter(i => freeSq(g, i)));
  const sgn = v => (v > 0 ? 1 : v < 0 ? -1 : 0);
  /* Alcance pela grade da mesa (3 colunas × 4 fileiras: trás e frente de cada lado). Distância em fileiras:
     da sua frente até a frente do adversário = 1, até a fileira de trás dele = 2; da sua fileira de trás, +1.
     Fileira de frente vazia: a de trás passa a ser a frente (dos dois lados). Corpo a corpo 1, meia distância 2, distância 3.
     O alcance é de cada habilidade (atk.range). Nos aliados (suporte): a própria fileira está a 1 e a outra fileira a 2. */
  const REACH = { melee: 1, mid: 2, ranged: 3 };
  const reachOf = atk => REACH[atk && atk.range] || 3;
  const rowDist = (s, idx, o, t) => (frontRow(s).includes(idx) ? 1 : 2) + (frontRow(o).includes(t) ? 0 : 1);
  const allyDist = (idx, t) => ((idx < 3) === (t < 3) ? 1 : 2);
  // Vida máxima (Ferir a Vida máxima tira cut dela) e Vida que falta
  // Runa de Vida: Vida máxima a mais enquanto estiver no personagem (vale mesmo com ele sem passivas, para ninguém cair por isso)
  const runeHp = x => Object.values((x && x.eq) || {}).reduce((v, e) => v + ((C(e) && C(e).equip && C(e).equip.pass) || []).reduce((t, p) => t + (p.k === 'vidaMax' && (!p.q || p.q === 'sempre') ? +p.n || 0 : 0), 0), 0);
  const hpMax = x => C(x).hp - (x.cut || 0) + (x.hv || 0) + runeHp(x);   // hv = Vida máxima a mais (recompensa de História)
  const hpLeft = x => hpMax(x) - x.dmg;
  const hasSt = (x, k) => !!(x.st[k] > 0);
  // força do efeito k em x (0 = não tem) e a soma com sinal de um campo ('out' ou 'inc') de todos os estados
  const stPow = (x, k) => (hasSt(x, k) ? (x.sv && x.sv[k] && x.sv[k].n) || STATUS[k].pow || 0 : 0);
  const modOf = (x, f) => Object.keys(x.st).reduce((v, k) => v + (STATUS[k][f] || 0) * stPow(x, k), 0);
  // o efeito k não pega em x agora? (Rastreado: Oculto)
  const immune = (x, k) => Object.keys(x.st).some(j => hasSt(x, j) && STATUS[j].blocks === k);
  // soma das passivas k da carta de x (Couraça, Refletir, Vigor, Liderança)
  const stFlag = (x, f) => Object.keys(x.st).find(k => hasSt(x, k) && STATUS[k] && STATUS[k][f]);
  // os equipamentos que x usa (x.eq = { parte: carta }) e as passivas deles somadas às da carta
  const eqOf = x => (x && x.down ? [] : Object.values((x && x.eq) || {}).filter(e => C(e)));
  const pasList = x => x && x.down ? [] : [...((C(x) && C(x).passives) || []), ...eqOf(x).flatMap(e => (C(e).equip.pass || []).filter(p => !p.q || p.q === 'sempre')), ...(x.hb || [])];   // hb = passivas da História
  const pasOf = (x, k, to) => (stFlag(x, 'nopas') ? 0 : pasList(x).reduce((v, p) => v + (p.k === k && (!p.w || !to || isOf(C(to), p.w)) ? +p.n || 0 : 0), 0));
  /* Runas: as etiquetas de x que valem no momento q (RUNE_Q). Sem passivas (Isolado) ou de costas, nenhuma vale.
     runeDo faz os efeitos que não pedem outro personagem (estado em si, nos seus, cura, comprar); hit e dano ficam no ataque. */
  const tagsOf = (x, q) => (!x || stFlag(x, 'nopas') ? [] : eqOf(x).flatMap(e => C(e).equip.pass || []).filter(p => p.q === q));
  function runeDo(s, x, tg, pops) {
    const st = y => { const had = hasSt(y, tg.s); if (addStatus(y, tg.s, tg.q === 'calmo' ? 1 : +tg.t || 1, tg.n) && !had) pops[y.uid] = { txt: STATUS[tg.s].ic, heal: true }; };
    if (tg.k === 'self') st(x);
    if (tg.k === 'allies') s.field.forEach(y => { if (y && y !== x && isChar(y) && !isMis(y) && hpLeft(y) > 0) st(y); });
    if (tg.k === 'cura') { const v = stFlag(x, 'noheal') ? 0 : Math.min(x.dmg, +tg.n || 0); if (v) { x.dmg -= v; pops[x.uid] = { txt: `+${v}`, heal: true }; } }
    if (tg.k === 'compra') drawN(s, +tg.n || 0);
  }
  // Manto: o adversário não consegue mirar nele
  const fits = (x, w) => !w || isOf(C(x), w);   // o efeito "só para" uma Raça, Classe ou Elemento vale em x?
  const fitFx = (l, x) => fxL(l).filter(e => fits(x, e[4]));
  const hidden = x => !!(x && stFlag(x, 'hide'));
  const visible = o => occupied(o).filter(i => !hidden(o.field[i]));
  // Provocando: entre os alvos possíveis, quem provoca é o único que pode ser mirado
  const taunted = (o, list) => { const t = list.filter(i => o.field[i] && stFlag(o.field[i], 'taunt')); return t.length ? t : list; };
  // turnos que faltam para a habilidade ai de x recarregar (0 = pronta)
  const cdOf = (x, ai) => (x.cd && x.cd[ai]) || 0;
  const lvlOf = atk => Math.min(3, Math.max(1, +atk.lvl || +atk.pa || 1));
  // espaços vizinhos: os lados na mesma linha e quem está à frente/atrás
  const neighbors = (i, s) => tac(s) ? near8(i) : [i % 3 > 0 ? i - 1 : -1, i % 3 < 2 ? i + 1 : -1, i < 3 ? i + 3 : i - 3].filter(j => j >= 0);
  const negOf = x => Object.keys(x.st).filter(k => STATUS[k].neg);
  // Missão: personagem que não luta (kind 'historia', sub 'missao'); Conto: carta de um efeito só (sub 'conto')
  const isMis = x => !!C(x) && C(x).kind === 'historia' && C(x).sub === 'missao';
  const isConto = x => !!C(x) && C(x).kind === 'historia' && C(x).sub === 'conto';
  const isChar = x => !!C(x) && (C(x).kind === 'criatura' || isMis(x));
  const fighter = x => isChar(x) && !isMis(x);   // personagem que luta (as Missões ficam de fora das contas das missões)
  /* terreno: um só na mesa (g.ter = a carta em jogo, com own = quem jogou). Tem Vida e pode ser atacado:
     alvo TER nas habilidades de ataque de alvo único (qualquer alcance) e atingido também pelas de área "todos". */
  const TER = 6;
  const isTer = x => !!C(x) && C(x).kind === 'terreno';
  const terHit = atk => !!atk && !atk.support && (atk.area === 'single' || atk.area === 'all');
  // quantos personagens o jogador pode ter em campo agora: o número do turno da partida, até RULES.fieldMax
  // turnos progressivos: o limite é o número do turno da partida (quem começa: 1, 3, 5…; o outro: 2, 4, 6…), até RULES.fieldMax
  const fieldLimit = (g, who) => Math.min(6, Math.min(RULES.fieldMax || 6, Math.max(1, g.turn)) + rewN(g[who], 'campo'));
  // entrou em campo neste turno (durante a partida): ainda não age
  const justIn = (g, x) => isTac(g) ? !!(x && x.down) : !!(RULES.waitOnEnter && x && x.played && x.played === g.turn);
  // quantos contam no limite de campo: as Missões ficam de fora (os terrenos já ficam fora do campo, em g.ters)
  const fieldCount = s => occupied(s).filter(i => !isMis(s.field[i])).length;
  // h = a carta (uma Missão não depende do limite: só de ter casa livre e de não passar de TAC.misMax na mesa)
  /* Estrelas: a carta de 2 ou 3 estrelas (h) entra no lugar da carta que ela evolui (C(h).evo), se ela estiver em campo e virada para
     cima. evoSq = as casas onde ela pode entrar. Evoluir não conta no limite de campo (a casa já era dela). */
  const evolves = h => !!h && !!C(h) && C(h).kind === 'criatura' && starOf(C(h)) > 1;
  const evoSq = (g, who, h) => !evolves(h) ? [] : occupied(g[who]).filter(i => { const x = g[who].field[i]; return !x.down && fighter(x) && x.id === C(h).evo; });
  const canPlaceMore = (g, who, h) => evolves(h) ? evoSq(g, who, h).length > 0
    : (isTac(g) ? placeSq(g, who).length > 0 : g[who].field.includes(null)) && ((h && isMis(h)) || fieldCount(g[who]) < fieldLimit(g, who));
  // onde a carta h da mão pode entrar: a casa da carta que ela evolui, ou uma casa livre
  const placeFor = (g, who, h) => evolves(h) ? evoSq(g, who, h) : canPlaceMore(g, who, h) ? (isTac(g) ? placeSq(g, who) : g[who].field.map((x, i) => (x ? -1 : i)).filter(i => i >= 0)) : [];
  const atkOf = (x, ai) => atksOf(C(x))[ai];
  // lado que a habilidade mira: ataque = oponente, suporte = os seus personagens
  const aimSide = (g, who, atk) => (atk.support ? g[who] : g[other(who)]);
  // é ataque? (mira o oponente). Suporte e habilidades sem alvo (defesa, cura em si) não são
  const isOffense = atk => !!atk && !atk.support && atk.area !== 'none';
  // espaços ao alcance da habilidade atk de quem está em idx (no lado que ela mira), ocupados ou não
  const inReach = (g, who, idx, atk) => isTac(g) ? ALL_SQ.filter(t => sqDist(idx, t) <= reachOf(atk))
    : [0, 1, 2, 3, 4, 5].filter(t => (atk.support ? allyDist(idx, t) : rowDist(g[who], idx, g[other(who)], t)) <= reachOf(atk));
  // espaços que o jogador pode tocar como alvo (null = sem escolha)
  function clickTargets(g, who, idx, ai) {
    const a = g[who].field[idx]; if (!a) return [];
    const atk = atkOf(a, ai), o = aimSide(g, who, atk);
    if (atk.area !== 'single' && atk.area !== 'line' && !(isTac(g) && (atk.area === 'front' || atk.area === 'all'))) return null;   // no Tático toda área pede o alvo
    const list = inReach(g, who, idx, atk).filter(i => o.field[i] && (atk.support || (!hidden(o.field[i]) && !sheltered(atk, o.field[i]))));
    if (atk.support) return list;
    const l = atk.fx && atk.fx.notaunt ? list : taunted(o, list);   // Ignora Provocando (Traço)
    // no Tático, os terrenos ao alcance também podem ser o alvo (de quem for o terreno)
    if (isTac(g)) return atk.area === 'single' ? [...l, ...g.ters.filter(x => sqDist(idx, x.sq) <= reachOf(atk)).map(x => x.sq)] : l;
    return g.ter && atk.area === 'single' ? [...l, TER] : l;
  }
  // Abrigado: habilidades à distância não miram nem atingem este personagem
  const sheltered = (atk, x) => !!(x && !atk.support && atk.range === 'ranged' && stFlag(x, 'shelter'));
  // quem é atingido de fato (no lado `o`, a partir do alvo t). reach = espaços ao alcance (sem reach = todos: itens)
  function hitsFor(atk, o, t, reach, from) {
    const ok = i => o.field[i] && (atk.support || (!hidden(o.field[i]) && !sheltered(atk, o.field[i]))) && (!reach || reach.includes(i));
    if (tac(o)) {   // Tático: perfuração (line) = todos no caminho até o alvo, o alvo incluído; linha de frente = o alvo e quem está ao lado dele (esquerda e direita);
                    // todos = o alvo e as 8 casas em volta dele. Só o alvo precisa estar ao alcance: quem está ao lado ou em volta dele é atingido junto
      const near = i => o.field[i] && (atk.support || (!hidden(o.field[i]) && !sheltered(atk, o.field[i])));
      if (atk.area === 'single') return t == null ? [] : [t];
      if (atk.area === 'front') { if (t == null) return [];
        return [t, sqOf(sqR(t), sqC(t) - 1), sqOf(sqR(t), sqC(t) + 1)].filter(i => i >= 0 && (i === t ? ok(i) : near(i))); }
      if (atk.area === 'line') { if (t == null) return [];
        // de quem usou até o alvo, uma casa por vez (em reta ou na diagonal); sem quem usou (item): o alvo e a coluna dele até a ponta do lado de quem usa
        const out = [t];
        if (from != null) { let r = sqR(from), c = sqC(from); const tr = sqR(t), tc = sqC(t);
          while (r !== tr || c !== tc) { r += sgn(tr - r); c += sgn(tc - c); out.push(sqOf(r, c)); } }
        else for (let r = sqR(t) + fwd(o.who); sqOf(r, sqC(t)) >= 0; r += fwd(o.who)) out.push(sqOf(r, sqC(t)));
        return [...new Set(out)].filter(i => i >= 0 && ok(i)); }
      if (atk.area === 'all') { if (t == null) return [];
        return [t, ...near8(t)].filter(i => i >= 0 && (i === t ? ok(i) : near(i))); }
      return [];
    }
    if (atk.area === 'single') return t == null ? [] : [t];
    if (atk.area === 'line') return t == null ? [] : [t % 3, (t % 3) + 3].filter(ok);
    if (atk.area === 'front') return frontRow(o).filter(ok);
    if (atk.area === 'all') return occupied(o).filter(ok);
    return [];
  }
  // Liderança dos outros personagens do lado de quem ataca
  const leadOf = (s, a) => occupied(s).reduce((v, i) => v + (s.field[i] !== a ? pasOf(s.field[i], 'lider', a) : 0), 0);
  // a = quem ataca (null = item: sem bônus de quem ataca nem afinidade). fx.pierce = ignora defesa e bloqueio
  // ao lado (na mesma fileira)
  const sideBy = (i, s) => tac(s) ? [sqOf(sqR(i), sqC(i) - 1), sqOf(sqR(i), sqC(i) + 1)].filter(j => j >= 0)
    : [i % 3 > 0 ? i - 1 : -1, i % 3 < 2 ? i + 1 : -1].filter(j => j >= 0);
  // Condição de dano (Traço): +N quando a condição vale (COND em js/data.js)
  function condBonus(g, who, a, atk, d) {
    const c = atk.fx && atk.fx.cond; if (!c || !COND[c[0]] || (!a && COND[c[0]].user)) return 0;   // a = null: item
    const s = g[who], o = g[other(who)], n = +c[1] || 0, di = o.field.indexOf(d), ai = s.field.indexOf(a);
    switch (c[0]) {
      case 'alvoDe': return isChar(d) && fits(d, c[2]) ? n : 0;
      case 'ferido': return hpLeft(d) * 2 < hpMax(d) ? n : 0;
      case 'maisFerido': return di >= 0 && occupied(o).every(i => hpLeft(o.field[i]) >= hpLeft(d)) ? n : 0;
      case 'debuff': return negOf(d).some(k => hasSt(d, k)) ? n : 0;
      case 'escudo': return hasSt(d, 'escudo') || hasSt(d, 'protegido') ? n : 0;
      case 'sozinho': return di >= 0 && !sideBy(di, o).some(j => o.field[j]) ? n : 0;
      case 'tras': return di >= 0 && (tac(o) ? sqR(di) === homeRow(o.who) : di >= 3) ? n : 0;
      case 'vizinhos': return ai >= 0 ? sideBy(ai, s).filter(j => s.field[j] && fits(s.field[j], c[2])).length * n : 0;
      case 'aliados': return occupied(s).filter(i => i !== ai && fits(s.field[i], c[2])).length * n;
      case 'perdido': return Math.floor(a.dmg / 10) * n;
      case 'estreia': return a.fd ? 0 : n;
    }
    return 0;
  }
  /* CONDICIONAIS (CQ_WHO, em js/data.js): q vale agora? a = quem usa (null = item) · d = o Alvo */
  const shieldOf = x => pasOf(x, 'couraca') - pasOf(x, 'fragil') - modOf(x, 'inc');   // o total de escudo: passivas, Runas e estados
  const powOf = (s, x) => { const n = Math.max(0, ...atksOf(C(x)).map(k => (k.support ? 0 : +k.dmg || 0))); return n ? Math.max(0, n + (s.buff || 0) + modOf(x, 'out') + leadOf(s, x) + pasOf(x, 'forca')) : 0; };   // o maior dano que ele causa
  function cqVal(g, who, a, d, side, m) {
    if (side === 'jogador' || side === 'adversario') { const s = g[side === 'jogador' ? who : other(who)];
      return m === 'campo' ? occupied(s).filter(i => fighter(s.field[i])).length : m === 'mao' ? s.hand.length : m === 'descarte' ? s.discard.length : m === 'descartou' ? s.tossed || 0 : s.drew || 0; }
    const x = side === 'carta' ? a : d; if (!x || !fighter(x)) return null;
    const own = y => (g.me.field.includes(y) ? g.me : g.op), at = y => own(y).field.indexOf(y);
    if (m === 'dist') return !a || at(a) < 0 || at(d) < 0 ? null : isTac(g) ? sqDist(at(a), at(d)) : own(a) === own(d) ? allyDist(at(a), at(d)) : rowDist(own(a), at(a), own(d), at(d));
    return m === 'vida' ? hpLeft(x) : m === 'dano' ? powOf(own(x), x) : m === 'escudo' ? shieldOf(x) : movOf(C(x));
  }
  function cqOk(g, who, a, d, q) {
    if (q.o === 'vs') { const x = q.a === 'carta' ? a : d, k = q.w.slice(3); if (!x || !fighter(x)) return false;
      return !/^st:/.test(q.w) ? fits(x, q.w) : k === 'neg' || k === 'pos' ? Object.keys(x.st).some(j => hasSt(x, j) && STATUS[j] && !!STATUS[j].neg === (k === 'neg')) : hasSt(x, k); }
    let l = cqVal(g, who, a, d, q.a, q.m), r = q.v;
    if (r === 'outro') r = cqVal(g, who, a, d, CQ_OTHER[q.a], q.m);
    else if (typeof r === 'string' && l != null) { l *= 100; r = hpMax(q.a === 'carta' ? a : d) * parseInt(r, 10); }
    return l == null || r == null ? false : q.o === '<' ? l < r : q.o === '>' ? l > r : l === r;
  }
  const cqNeedsD = q => q.a === 'alvo' || (q.a === 'carta' && q.v === 'outro');   // depende de cada alvo?
  const ifDmg = (g, who, a, atk, d) => ((atk.fx && atk.fx.ifs) || []).reduce((v, [q, x]) => v + (x.dmg && cqOk(g, who, a, d, q) ? x.dmg : 0), 0);
  function calcDmg(g, who, a, atk, d) {
    if (!atk.dmg) return 0;
    const pierce = !!(atk.fx && atk.fx.pierce) || !!(a && stFlag(a, 'sharp')), inc = modOf(d, 'inc');   // Afiado: ignora defesa
    let v = atk.dmg + (pierce ? Math.max(0, inc) : inc);
    if (a) v += g[who].buff + modOf(a, 'out') + leadOf(g[who], a) + pasOf(a, 'forca', d);   // passiva Força (armas)
    v += pasOf(d, 'fragil');   // passiva Frágil
    v += condBonus(g, who, a, atk, d) + ifDmg(g, who, a, atk, d);
    if (!pierce) v -= pasOf(d, 'couraca');   // passiva Couraça
    v = Math.max(0, v);
    const hk = stFlag(d, 'half'); return hk && !pierce ? Math.ceil(v * pct(stPow(d, hk)) / 100) : v;   // Barreira N%: recebe só N% do dano
  }
  // ação na hora do efeito (ver ACTIONS) e se ela pode ser usada agora
  const actsOf = u => fxL(u && u.fx && u.fx.act).filter(a => ACTIONS[a[0]]);   // todas as ações (Traços podem dar mais de uma)
  const actOf = u => { const l = actsOf(u); return l.length ? ACTIONS[l[0][0]] : null; };
  const twoOf = u => (u && u.area === 'single' && (actsOf(u).find(x => ACTIONS[x[0]].two) || [])[0]) || '';   // num item: a ação que pede um 2º alvo
  const min2Ok = (g, who, u) => !actsOf(u).some(a => ACTIONS[a[0]].min2) || occupied(g[other(who)]).length >= 2;
  // por que essa habilidade não pode ser usada agora ('' = pode)
  function whyNot(g, who, idx, ai) {
    const s = g[who], a = s.field[idx]; if (!a) return 'Sem personagem';
    const atk = atkOf(a, ai); if (!atk) return 'Habilidade inexistente';
    if (g.phase !== 'main' || g.cur !== who) return 'Não é o seu turno';
    if (justIn(g, a)) return isTac(g) ? 'Está de costas: desvira no seu próximo turno' : 'Acabou de entrar: age no próximo turno';
    if (isTac(g) && !tacLeft(s, a)) return 'Sem pontos de ação';
    if (!isTac(g) && isOffense(atk) && s.acted && s.acted !== a.uid) return 'Outro personagem já atacou neste turno';
    if (!isTac(g) && isOffense(atk) && (s.acts || 0) >= actLimit(s, a)) return 'Já atacou neste turno';
    if ((a.used || []).includes(ai)) return 'Já usada neste turno';
    const cd = cdOf(a, ai); if (cd > 0) return `Recarregando (${cd === 1 ? '1 turno' : cd + ' turnos'})`;
    const stun = stFlag(a, 'stun'); if (stun) return STATUS[stun].n;
    const terOk = isTac(g) ? atk.area === 'all' && !atk.support && g.ters.some(x => x.own !== who) : !!g.ter && terHit(atk);
    if (atk.area !== 'none' && !atk.support && !visible(g[other(who)]).length && !terOk) return 'Sem alvos';
    if (!min2Ok(g, who, atk)) return 'O adversário precisa ter 2 ou mais personagens em campo';
    const ct = clickTargets(g, who, idx, ai);
    if (ct && !ct.length) return 'Sem alvos ao alcance';
    if (!ct && atk.area !== 'none' && !hitsFor(atk, aimSide(g, who, atk), null, inReach(g, who, idx, atk), idx).length && !terOk) return 'Sem alvos ao alcance';
    return '';
  }
  const canAttack = (g, who, idx, ai) => !whyNot(g, who, idx, ai);
  // Tático: ainda há ponto de ação para o personagem x agir neste turno? (os pontos são do jogador, não de cada personagem)
  const tacLeft = (s, x) => !!x && (s.ap || 0) > 0;
  // Tático: ainda há pontos e algum personagem seu pode fazer alguma coisa (andar ou usar habilidade)? Se não, a vez passa sozinha
  const tacBusy = (g, who) => occupied(g[who]).some(i => tacLeft(g[who], g[who].field[i]) && (canAnyAttack(g, who, i) || moveTargets(g, who, i).length > 0));
  // habilidades que o personagem a pode usar neste turno (Pote de Energia dá +1 ao personagem escolhido)
  const actLimit = (s, a) => (RULES.actionsPerTurn || 1) + (a && s.extraUid === a.uid ? s.extra || 0 : 0);
  // dano de uma carta em outra, sem partida (para o Editor): habilidade + afinidade − Couraça
  const previewDmg = (aCard, atk, dCard) => (atk.dmg ? Math.max(0, atk.dmg - (dCard.passives || []).reduce((v, p) => v + (p.k === 'couraca' ? +p.n || 0 : 0), 0)) : 0);
  const canAnyAttack = (g, who, idx) => !!g[who].field[idx] && atksOf(C(g[who].field[idx])).some((_, ai) => canAttack(g, who, idx, ai));
  /* itens: o efeito (c.use) tem as mesmas peças de uma habilidade: { support, area, dmg, fx }.
     Em quem dá para usar: itemTargets (null = não escolhe alvo). Ações com dois alvos (Mudar de lugar, Trocar a vida):
     primeiro um personagem seu (itemTargets), depois itemTargets2 no lado itemTwo. */
  const useOf = c => (c && c.use) || { support: false, area: 'none', dmg: 0, fx: {} };
  const isEquip = c => !!(c && c.kind === 'item' && c.equip && EQUIP_SLOTS[c.equip.slot]);
  const itemTwo = c => { const k = twoOf(useOf(c)); return k ? ACTIONS[k].two : null; };
  const itemSide = c => { if (isEquip(c)) return 'me'; const u = useOf(c); return u.area === 'none' ? null : itemTwo(c) || u.support ? 'me' : 'op'; };
  const isHealItem = x => { const c = C(x); return !!c && c.kind === 'item' && ((useOf(c).support && !!useOf(c).fx.mend) || !!useOf(c).fx.healAll); };
  const isRefill = x => { const c = C(x), u = c && c.kind === 'item' && useOf(c); return !!u && actsOf(u).some(x => x[0] === 'reabastecer'); };
  // vale usar o suporte neste aliado? (cura só em quem perdeu vida, tirar efeitos só em quem tem…; com várias peças, basta uma)
  function helps(s, x, u) {
    const f = u.fx, why = [];
    if (f.ifs || f.allies || fitFx(f.aid, x).length || fitFx(f.bane, x).length) return true;
    if (f.aid || f.bane) why.push(false);   // o efeito é só para outra Raça, Classe ou Elemento
    if (f.mend) why.push(x.dmg > 0);
    if (f.healAll) why.push(s.field.some(y => y && y.dmg > 0));
    actsOf(u).forEach(([k, , , w]) => { if (w && !fits(x, w)) return; if (!ACTIONS[k].on && !ACTIONS[k].cost) why.push(true); if (ACTIONS[k].on === 'me') why.push(k === 'limpar' || k === 'absorver' ? negOf(x).length > 0 : k === 'recarregar' ? Object.values(x.cd || {}).some(v => v > 0)
      : k === 'energia' ? (tac(s) || !s.acted || s.acted === x.uid) : true); });
    return why.length ? why.some(Boolean) : true;
  }
  function itemTargets(g, who, c) {
    const s = g[who], o = g[other(who)], u = useOf(c), mine = occupied(s), foes = visible(o), two = itemTwo(c), k2 = twoOf(u);
    if (isEquip(c)) return mine.filter(i => isChar(s.field[i]) && !isMis(s.field[i]));   // Runa: em qualquer personagem seu que luta (troca a que ele usa)
    if (u.area !== 'single' && u.area !== 'line' && !(isTac(g) && (u.area === 'front' || u.area === 'all'))) return null;   // no Tático toda área pede o alvo
    const ill = i => negOf(s.field[i]).length > 0;
    if (two === 'op') return foes.length && min2Ok(g, who, u) ? (k2 === 'transferir' ? mine.filter(ill) : mine) : [];
    const pick = u.fx.notaunt ? foes : taunted(o, foes);
    const loose = i => !stFlag(s.field[i], 'firm');   // Firme não troca de lugar
    if (two === 'me') return (mine.length > 1 || (k2 === 'mover' && (isTac(g) ? ALL_SQ.some(i => freeSq(g, i)) : s.field.includes(null))) ? mine : []).filter(k2 === 'absorver' ? ill : k2 === 'mover' ? loose : () => true);
    if (u.support) return mine.filter(i => helps(s, s.field[i], u));
    return min2Ok(g, who, u) ? pick : [];
  }
  function itemTargets2(g, who, c, first) {
    const two = itemTwo(c), u = useOf(c), o = g[other(who)];
    if (two === 'me') return (isTac(g) ? ALL_SQ.filter(i => g[who].field[i] || freeSq(g, i)) : [0, 1, 2, 3, 4, 5])
      .filter(i => i !== first && (g[who].field[i] ? twoOf(u) !== 'mover' || !stFlag(g[who].field[i], 'firm') : twoOf(u) === 'mover'));
    if (two === 'op') return u.fx.notaunt ? visible(o) : taunted(o, visible(o));
    return null;
  }
  function itemOk(g, who, c) {
    const s = g[who], o = g[other(who)], u = useOf(c), t = itemTargets(g, who, c); if (t) return t.length > 0;
    if (u.area !== 'none') return u.support ? occupied(s).some(i => helps(s, s.field[i], u)) : visible(o).length > 0 && min2Ok(g, who, u);
    // sem alvo: vale usar se alguma das partes faz efeito agora
    if (u.fx.allies && occupied(s).length) return true;
    if (u.fx.healAll && s.field.some(x => x && x.dmg > 0)) return true;
    if ((u.fx.ifs || []).some(([q]) => cqOk(g, who, null, null, q))) return true;
    return actsOf(u).some(([k]) => genOk(g, who, k));
  }
  // a ação geral k faz efeito agora?
  function genOk(g, who, k) {
    const s = g[who];
    switch (k) {
      case 'comprar': return s.deck.length > 0;
      case 'buscar': return s.deck.some(isChar);
      case 'passe': return s.deck.some(x => isChar(x) && +C(x).rarity >= 3);
      case 'buff': case 'vampiro': return occupied(s).length > 0;
      case 'limparTudo': return ['me', 'op'].some(w => g[w].field.some(x => x && Object.keys(x.st).some(k => hasSt(x, k))));
      case 'efusao': return s.discard.some(isHealItem);
      case 'reabastecer': return s.discard.some(x => !isRefill(x));
      case 'revelar': return g[other(who)].field.some(x => x && hasSt(x, 'oculto'));
      case 'fileiras': return occupied(s).length > 0;
      case 'invocar': return s.deck.some(fighter) && room(g, who);
      case 'reviver': return s.discard.some(fighter) && room(g, who);
      case 'terreno': return isTac(g) ? g.ters.length > 0 || (s.deck.some(isTer) && homeSq(who).some(i => freeSq(g, i))) : !!g.ter || s.deck.some(isTer);
    }
    return true;
  }
  // ainda dá para fazer alguma coisa no turno? (colocar personagem, usar item ou alguma habilidade)
  const canDoAnything = (g, who) => g.phase === 'main' && g.cur === who &&
    (g[who].hand.some((_, hi) => canPlay(g, who, hi)) || occupied(g[who]).some(idx => canAnyAttack(g, who, idx) || moveTargets(g, who, idx).length > 0));
  function canPlay(g, who, hi) {
    const s = g[who], h = s.hand[hi]; if (!h) return false;
    if (g.phase !== 'main' || g.cur !== who) return false;
    return isChar(h) ? canPlaceMore(g, who, h) && !misFull(g, who, h) : isTer(h) ? (isTac(g) ? terSq(g, who).length > 0 : !g.ter) : isConto(h) ? reqOk(g, who, C(h)) && itemOk(g, who, C(h)) : itemOk(g, who, C(h));
  }

  /* ---------------- criação da partida ---------------- */
  // cut = Vida máxima perdida (Ferir a Vida máxima) · fd = já usou alguma habilidade em campo (condição "estreia")
  const mkInst = (g, id) => ({ uid: g.uid++, id, dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 });
  function newSide(g, p, who) {
    const s = { name: p.name || '', type: p.type || '', deck: shuffle(g, (p.ids || []).filter(id => cardOf(id)).map(id => mkInst(g, id))),
      hand: [], field: Array(6).fill(null), discard: [], turns: 0, acts: 0, acted: null, buff: 0, extra: 0, extraUid: null, vamp: 0, trap: 0 };
    if (isTac(g)) Object.assign(s, { field: Array(ALL_SQ.length).fill(null), cols: TAC.cols, who, ap: 0 });
    return s;
  }
  const drawN = (s, n) => { let k = 0; for (; k < n && s.deck.length; k++) s.hand.push(s.deck.shift()); s.drew = (s.drew || 0) + k; return k; };   // drew = compradas neste turno (condicionais)
  // cartas que vão para o descarte; tossed = quantas foram neste turno (condicionais)
  const toss = (s, ...l) => { s.discard.push(...l); s.tossed = (s.tossed || 0) + l.length; };
  // personagem ou Missão que entra numa casa vazia (os de 2 e 3 estrelas só entram evoluindo outro)
  const isStarter = h => isChar(h) && !evolves(h);
  // mão inicial: garante pelo menos 1 personagem de 1 estrela (sem nenhum no baralho, uma Missão ou o que houver)
  function drawOpening(g, s) {
    const bi = [h => isStarter(h) && !isMis(h), isStarter, isChar].map(f => s.deck.findIndex(f)).find(i => i >= 0) ?? -1;
    if (bi >= 0) s.hand.push(s.deck.splice(bi, 1)[0]);
    shuffle(g, s.deck); drawN(s, RULES.hand - s.hand.length);
  }
  // { seed, me: { name, type, ids }, op: { name, type, ids } }
  // sem preparação: o campo começa vazio e o turno 1 já abre. Quem começa sai da semente (par: 'me'; ímpar: 'op'),
  // assim o servidor sabe quem joga primeiro sem refazer a partida (supabase/pvp-no-setup.sql faz a mesma conta)
  function create(opt) {
    const g = { v: 2, seed: opt.seed != null ? opt.seed >>> 0 : newSeed(), rng: 0, uid: 1, turn: 0, cur: null, phase: 'main', winner: null, ter: null };
    if (opt.mode === 'tatico') { g.mode = 'tatico'; g.ters = []; }
    g.rng = g.seed;
    g.me = newSide(g, opt.me, 'me'); g.op = newSide(g, opt.op, 'op');
    drawOpening(g, g.me); drawOpening(g, g.op);
    g.first = g.seed % 2 === 0 ? 'me' : 'op';
    beginTurn(g, g.first);
    return g;
  }

  /* ---------------- jogadas ---------------- */
  const fail = why => ({ ok: false, why, events: [] });
  const ok = events => ({ ok: true, events });
  // st = turnos que faltam; sv = força (n) e chance de espalhar (c). Repetir o efeito fica com o maior de cada um.
  function addStatus(x, k, t, n, c) {
    if (immune(x, k) || (STATUS[k].neg && stFlag(x, 'ward'))) return false;
    const S2 = STATUS[k], old = hasSt(x, k) ? { n: stPow(x, k), c: (x.sv[k] && x.sv[k].c) || 0 } : { n: 0, c: 0 };
    x.st[k] = Math.max(x.st[k] || 0, t);
    if (S2.pow) x.sv[k] = { n: S2.half && old.n ? Math.min(pct(old.n), pct(n || S2.pow)) : S2.pct ? Math.max(old.n && pct(old.n), pct(n || S2.pow)) : Math.max(old.n, n || S2.pow), c: Math.max(old.c, c || 0) };
    if (S2.blocks) delete x.st[S2.blocks];
    return true;
  }
  /* estado dado por uma habilidade ou um item. atk = veio de um ataque, que encerra o turno: os estados que só ajudam no
     turno de quem ataca (STATUS.late: Fúria, Exposto…) contam a partir do próximo, senão 1 turno acabaria sem servir.
     Se o terreno dava o mesmo estado, ele deixa de ser do terreno (não sai junto com ele). */
  function giveSt(x, e, atk) {
    const [k, t, n, c] = e;
    if (!addStatus(x, k, t + (atk && STATUS[k].late ? 1 : 0), n, c)) return false;
    if (x.tera === k) delete x.tera;
    return true;
  }
  // o fogo de quem já estava queimando tenta passar para 1 vizinho; quem pega queima pelos turnos que faltam ao outro
  function spreadStatus(g, s) {
    for (const k in STATUS) {
      if (!STATUS[k].spread) continue;
      occupied(s).filter(i => hasSt(s.field[i], k)).forEach(i => {
        const x = s.field[i], v = x.sv[k]; if (!v || !v.c) return;
        const near = neighbors(i, s).filter(j => s.field[j] && !hasSt(s.field[j], k) && !immune(s.field[j], k));
        if (near.length && rand(g) * 100 < v.c) addStatus(s.field[near[Math.floor(rand(g) * near.length)]], k, x.st[k], v.n, v.c);
      });
    }
  }

  /* efeito do terreno: enquanto ele está em jogo, quem ele diz fica com o efeito (renovado a cada começo de turno e
     quando alguém entra em campo). tera = efeito que veio do terreno (sai junto com ele) */
  // ter = o terreno (no Tático, cada um vale só nas casas vizinhas a ele)
  function auraOn(g, w, x, ter = g.ter) {
    const A = ter && C(ter).aura; if (!A || !STATUS[A.st] || !isChar(x)) return false;
    if (stFlag(x, 'noaura') || x.down) return false;   // Adaptado (e, no Tático, quem está de costas)
    if (A.who === 'own' && w !== ter.own) return false;
    if (A.who === 'opp' && w === ter.own) return false;
    if (isTac(g) && !terIn(ter, g[w].field.indexOf(x))) return false;
    return !A.el || C(x).type === A.el;
  }
  function applyAura(g) {
    if (isTac(g)) {   // refaz tudo: quem andou para longe do terreno perde o efeito
      clearAura(g);
      g.ters.forEach(T => { const A = C(T).aura; if (!A || !STATUS[A.st]) return;
        ['me', 'op'].forEach(w => g[w].field.forEach(x => { if (x && auraOn(g, w, x, T) && !hasSt(x, A.st) && addStatus(x, A.st, 1, A.n)) x.tera = A.st; })); });
      return;
    }
    const A = g.ter && C(g.ter).aura; if (!A || !STATUS[A.st]) return;
    ['me', 'op'].forEach(w => g[w].field.forEach(x => {
      if (x && x.tera && stFlag(x, 'noaura')) { delete x.st[x.tera]; delete x.sv[x.tera]; delete x.tera; }   // ficou Adaptado
      if (!x || !auraOn(g, w, x) || (hasSt(x, A.st) && x.tera !== A.st)) return;   // já tem o efeito por outro motivo
      if (addStatus(x, A.st, 1, A.n)) x.tera = A.st;
    }));
  }
  function clearAura(g) {
    ['me', 'op'].forEach(w => g[w].field.forEach(x => { if (x && x.tera) { delete x.st[x.tera]; delete x.sv[x.tera]; delete x.tera; } }));
  }
  // jogar um terreno da mão (no seu turno, como um item: não passa a vez). Só com a mesa sem terreno
  // no Tático, sq = a casa: um canto vazio da sua primeira fila
  function playTerrain(g, who, hi, sq) {
    const s = g[who], h = s.hand[hi];
    if (!h || !isTer(h)) return fail('Só cartas de terreno vão para o terreno da mesa');
    if (g.phase !== 'main') return fail('A partida acabou');
    if (g.cur !== who) return fail('Não é o seu turno');
    if (isTac(g)) {
      if (g.ters.filter(x => x.own === who).length >= TAC.terMax) return fail(`Você já tem ${TAC.terMax} terrenos na mesa`);
      if (sq == null) sq = terSq(g, who)[0];
      if (!homeSq(who).includes(sq) || !freeSq(g, sq)) return fail('O terreno vai numa casa vazia da sua primeira fila');
      s.hand.splice(hi, 1); Object.assign(h, { dmg: 0, st: {}, sv: {}, own: who, sq }); g.ters.push(h);
      applyAura(g);
      return okH(g, [{ t: 'terrain', who, uid: h.uid, name: C(h).name, sq }]);
    }
    if (g.ter) return fail('Já há um terreno em jogo: destrua-o antes de jogar outro');
    s.hand.splice(hi, 1); h.dmg = 0; h.st = {}; h.sv = {}; h.own = who; g.ter = h;
    applyAura(g);
    return okH(g, [{ t: 'terrain', who, uid: h.uid, name: C(h).name }]);
  }
  // terreno sem Vida: vai para o descarte de quem jogou e o efeito acaba
  function terKO(g) {
    if (isTac(g)) {
      const dead = g.ters.filter(x => hpLeft(x) <= 0); if (!dead.length) return [];
      g.ters = g.ters.filter(x => !dead.includes(x)); dead.forEach(x => toss(g[x.own], x)); applyAura(g);
      return dead.map(x => ({ t: 'terko', who: x.own, uid: x.uid, name: C(x).name, ghost: JSON.parse(JSON.stringify(x)) }));
    }
    const x = g.ter; if (!x || hpLeft(x) > 0) return [];
    clearAura(g); g.ter = null; toss(g[x.own], x);
    return [{ t: 'terko', who: x.own, uid: x.uid, name: C(x).name, ghost: JSON.parse(JSON.stringify(x)) }];
  }

  /* ---------------- Histórias: Missões e Contos ----------------
     Missão em campo: x.mp = progresso. Concluída, a recompensa entra em s.rew (vale até o fim do jogo) e a Missão sai do campo.
     A recompensa entra nos personagens que lutam (hb = passivas, hv = Vida máxima). */
  const rewOf = s => s.rew || [];
  const rewN = (s, k) => rewOf(s).reduce((v, r) => v + (r.k === k ? +r.n || 0 : 0), 0);
  function stampRew(s, x) {
    if (isMis(x)) return;
    const l = rewOf(s).filter(r => PASSIVES[r.k] && fits(x, r.w)).map(r => ({ k: r.k, n: +r.n || 0 }));
    if (l.length) x.hb = l; else delete x.hb;
    const was = hpLeft(x), v = rewOf(s).reduce((t, r) => t + (r.k === 'vidaMax' && fits(x, r.w) ? +r.n || 0 : 0), 0);
    if (v) x.hv = v; else delete x.hv;
    if (hpLeft(x) <= 0 && was > 0) x.dmg = hpMax(x) - 1;   // perder a Vida a mais não derruba ninguém
  }
  const stampAll = s => s.field.forEach(x => x && stampRew(s, x));
  const misList = s => occupied(s).map(i => s.field[i]).filter(isMis);
  // as Missões de who andam (k = o que aconteceu, by = o personagem: quem causou o dano, quem caiu)
  function track(g, who, k, n = 1, by) {
    misList(g[who]).forEach(m => {
      const M = C(m).mis; if (!M || M.k !== k) return;
      if (M.w && (!by || !fits(by, M.w))) return;
      m.mp = Math.min(+M.n || 1, (m.mp || 0) + n);
    });
  }
  // confere as Missões de who (end = fim do turno dele): as concluídas entregam a recompensa e saem do campo
  function histCheck(g, who, end) {
    const s = g[who], ev = [], mine = occupied(s).map(i => s.field[i]).filter(fighter);
    misList(s).forEach(m => {
      const M = C(m).mis, n = +M.n || 1, onMap = !!M.ter && (isTac(g) ? g.ters.some(x => x.id === M.ter) : !!g.ter && g.ter.id === M.ter);
      // no Tático, "levar ao mapa" = ter o personagem numa casa vizinha ao terreno
      const nearMap = y => !isTac(g) || g.ters.some(x => x.id === M.ter && sqDist(s.field.indexOf(y), x.sq) <= 1);
      switch (M.k) {
        case 'campo': m.mp = Math.min(n, mine.length); break;
        case 'elementos': m.mp = Math.min(n, new Set(mine.map(x => C(x).type).filter(Boolean)).size); break;
        case 'levar': m.mp = onMap && mine.some(x => (M.id ? x.id === M.id : fits(x, M.w)) && nearMap(x)) ? 1 : 0; break;
        case 'frente': if (end && isTac(g)) { const r = homeRow(who) + fwd(who); m.mp = ALL_SQ.filter(i => sqR(i) === r).every(i => s.field[i] && fighter(s.field[i])) ? 1 : 0; break; }
          if (end) m.mp = [0, 1, 2].every(i => s.field[i] && fighter(s.field[i])) && [3, 4, 5].every(i => !s.field[i] || isMis(s.field[i])) ? 1 : 0; break;
        case 'mapa': if (end && onMap) m.mp = (m.mp || 0) + 1; break;
        case 'semPerder': if (end) m.mp = s.lost ? 0 : (m.mp || 0) + 1; break;
      }
      if ((m.mp || 0) < n) return;
      s.rew = [...rewOf(s), ...(C(m).rew || [])];
      const i = s.field.indexOf(m); s.field[i] = null; dropEq(s, m); toss(s, m);
      ev.push({ t: 'hist', who, uid: m.uid, name: C(m).name, ghost: [i, JSON.parse(JSON.stringify(m))] });
    });
    if (end) s.lost = false;
    if (ev.length) stampAll(s);
    return ev;
  }
  /* Sacrifício (Missão "Sacrificar personagens"): o jogador toca na Missão e escolhe um personagem seu em campo, que vai para o
     descarte. Não custa ação. Conta também como personagem perdido. Nunca leva o último personagem que luta. */
  function sacTargets(g, who, mi) {
    const s = g[who], m = s.field[mi], M = m && isMis(m) && C(m).mis;
    if (g.phase !== 'main' || g.cur !== who || !M || M.k !== 'sacrificar' || (m.mp || 0) >= (+M.n || 1)) return [];
    const l = occupied(s).filter(i => fighter(s.field[i]));
    return l.length < 2 ? [] : l.filter(i => fits(s.field[i], M.w));
  }
  function sacrifice(g, who, mi, slot) {
    if (!sacTargets(g, who, mi).includes(slot)) return fail('Este personagem não pode ser sacrificado agora');
    const s = g[who], x = s.field[slot];
    const ev = [{ t: 'ko', side: who, uids: [x.uid], names: [C(x).name], ghosts: [[slot, JSON.parse(JSON.stringify(x))]], sac: true }];
    track(g, who, 'sacrificar', 1, x); track(g, who, 'perder', 1, x); s.lost = true;
    dropEq(s, x); delete x.hb; delete x.hv; toss(s, x); s.field[slot] = null;
    return okH(g, ev);
  }
  const histAll = g => g.phase === 'main' ? [...histCheck(g, 'me'), ...histCheck(g, 'op')] : [];
  const okH = (g, ev) => ok([...ev, ...histAll(g)]);
  // pré-requisito do Conto c para who
  function reqOk(g, who, c) {
    const r = c && c.req; if (!r) return true;
    const s = g[who], o = g[other(who)], n = +r.n || 1, F = w => occupied(w).map(i => w.field[i]).filter(fighter);
    switch (r.k) {
      case 'meus': return F(s).filter(x => fits(x, r.w)).length >= n;
      case 'deles': return F(o).length >= n;
      case 'terreno': return isTac(g) ? g.ters.some(x => !r.ter || x.id === r.ter) : !!g.ter && (!r.ter || g.ter.id === r.ter);
      case 'descarte': return s.discard.length >= n;
      case 'negativos': return F(s).filter(x => negOf(x).length).length >= n;
    }
    return true;
  }
  const room = (g, who) => canPlaceMore(g, who);

  // colocar personagem da mão num espaço vazio (no seu turno)
  function place(g, who, hi, slot) {
    const s = g[who], h = s.hand[hi];
    if (!h || !isChar(h)) return fail('Só personagens vão para o campo');
    if (evolves(h)) return evolve(g, who, hi, slot);
    if (isTac(g) ? !placeSq(g, who).includes(slot) : !(slot >= 0 && slot < 6) || s.field[slot]) return fail(isTac(g) ? 'Coloque numa casa vazia da sua primeira fila' : 'Espaço ocupado');
    if (g.phase !== 'main') return fail('A partida acabou');
    if (g.cur !== who) return fail('Não é o seu turno');
    if (misFull(g, who, h)) return fail(`Você já tem ${TAC.misMax} Missão na mesa`);
    if (!isMis(h) && fieldCount(s) >= fieldLimit(g, who)) { const n = fieldLimit(g, who); return fail(`Limite de ${n} ${n === 1 ? 'personagem' : 'personagens'} em campo agora (é o número do turno da partida, até ${RULES.fieldMax || 6})`); }
    s.hand.splice(hi, 1); s.field[slot] = h; h.played = g.turn; h.used = []; h.cd = {}; delete h.tera;
    if (isTac(g)) h.down = true;   // entra de costas
    stampRew(s, h);
    applyAura(g);
    const ev = [{ t: 'place', who, uid: h.uid }], foe = g[other(who)];
    track(g, who, 'jogar', 1, h);
    if (foe.trap) {   // Armadilha do adversário: quem entra recebe o dano
      const v = foe.trap; foe.trap = 0; h.dmg += v;
      ev.push({ t: 'hits', fx: { [h.uid]: 'shake' }, pops: { [h.uid]: { txt: `🪤 -${v}` } } }, ...removeKOs(g, who, other(who)));
    }
    return okH(g, ev);
  }
  /* evoluir: a carta h (2 ou 3 estrelas) entra no lugar da carta que ela evolui, na mesma casa. Fica com o dano, os estados, a Runa,
     as recargas e o que já foi usado no turno pela outra (que vai para o descarte); não entra de costas nem cai na Armadilha. */
  function evolve(g, who, hi, slot) {
    const s = g[who], h = s.hand[hi], x = s.field[slot], prev = cardOf(C(h).evo);
    if (g.phase !== 'main') return fail('A partida acabou');
    if (g.cur !== who) return fail('Não é o seu turno');
    if (!evoSq(g, who, h).includes(slot)) return fail(prev ? `${C(h).name} entra no lugar de ${prev.name}: tenha ${prev.name} em campo, virada para cima` : `${C(h).name} não tem de quem evoluir`);
    s.hand.splice(hi, 1);
    ['dmg', 'st', 'sv', 'cd', 'used', 'played', 'cut', 'fd', 'calm', 'hit', 'eq', 'tera'].forEach(k => { if (k in x) h[k] = x[k]; else delete h[k]; });
    delete h.down; delete x.eq; s.field[slot] = h; stampRew(s, h);
    if (s.extraUid === x.uid) s.extraUid = h.uid;
    toss(s, fresh(x));
    applyAura(g);
    track(g, who, 'jogar', 1, h);
    return okH(g, [{ t: 'place', who, uid: h.uid, evo: x.uid, name: C(h).name, from: C(x).name }]);
  }
  // o personagem sai do campo: a Runa dele vai para o descarte
  const dropEq = (s, x) => { eqOf(x).forEach(e => toss(s, e)); delete x.eq; };
  const fresh = x => (delete x.hb, delete x.hv, Object.assign(x, { dmg: 0, st: {}, sv: {}, cd: {}, used: [], cut: 0, fd: 0, calm: 0, hit: 0 }));
  /* aplica uma habilidade ou um item — as mesmas regras para os dois.
     a = personagem que usa (null = item) · u = { support, area, dmg, fx } · t = alvo · t2 = 2º alvo (itens com dois alvos)
     head = acontecimento que vem depois da moeda (o "usou" da habilidade). Devolve { ev, off } (off = foi ataque). */
  function resolve(g, who, a, u0, t, t2, head) {
    const s = g[who], ow = other(who), o = g[ow];
    // Ampliado: o próximo ataque de alvo único de quem usa atinge a fila (e o efeito acaba); no terreno não há fila
    const wk = a && !u0.support && u0.area === 'single' && (isTac(g) ? !terAt(g, t) : t !== TER) ? stFlag(a, 'widen') : '';
    const u = wk ? { ...u0, area: 'line' } : u0;
    if (wk) delete a.st[wk];
    const f = u.fx || {}, aim = u.support ? s : o;
    const AL = actsOf(u), A2 = actOf(u), atk = !!a && isOffense(u0);
    // item com dois alvos: t é sempre um personagem seu; mate = quem faz o papel de "este personagem" nas ações a dois
    const two = a ? '' : twoOf(u), side2 = two ? ACTIONS[two].two : '', mate = a || (side2 === 'op' ? s.field[t] : side2 === 'me' ? s.field[t2] : null);
    const ev = [], fx = {}, pops = {};
    let land = true, selfHurt = false;
    if (f.coin) { land = rand(g) < 0.5; ev.push({ t: 'coin', land }); }
    if (a && land && isOffense(u) && stFlag(a, 'daze')) { land = rand(g) < 0.5; ev.push({ t: 'coin', land }); }   // Desorientado: moeda ao atacar
    if (head) ev.push(head);
    const heal = (x, n) => { const v = stFlag(x, 'noheal') ? 0 : Math.min(x.dmg, n); if (v) { x.dmg -= v; pops[x.uid] = { txt: `+${v}`, heal: true }; if (s.field.includes(x)) track(g, who, 'cura', v); } };
    const swap = (x, d) => { const hx = hpLeft(x), hd = hpLeft(d); x.dmg = hpMax(x) - Math.min(hd, hpMax(x)); d.dmg = hpMax(d) - Math.min(hx, hpMax(d));
      pops[x.uid] = { txt: `${hpLeft(x)} PV`, heal: true }; pops[d.uid] = { txt: `${hpLeft(d)} PV` }; };
    const ics = l => fxL(l).map(e => STATUS[e[0]].ic).join('');
    const from = a ? s.field.indexOf(a) : null;
    const hits = u.area === 'none' ? [] : hitsFor(u, aim, side2 === 'op' ? t2 : t, a ? inReach(g, who, from, u) : null, from);
    const aimed = wk || side2 !== 'op' ? t : t2, main = i => (u0.area === 'single' ? i === aimed : true);   // com Ampliado, as ações de alvo único só valem no alvo escolhido
    // condicionais: vê quais valem antes de qualquer coisa mudar. Em cada alvo (on), ou uma vez só (os efeitos gerais, em quem usa e nos seus: basta 1 alvo)
    const IFS = (land && f.ifs || []).map(([q, x]) => { const L = hits.map(i => aim.field[i]).filter(Boolean), on = new Set(L.filter(y => cqOk(g, who, a, y, q)));
      return { x, on, any: cqNeedsD(q) ? on.size > 0 : cqOk(g, who, a, null, q) }; });
    const plus = (y, k) => IFS.flatMap(c => (c.on.has(y) ? fxL(c.x[k]) : [])), once = k => IFS.flatMap(c => (c.any ? fxL(c.x[k]) : [])), AL1 = [...AL, ...once('act').filter(x => ACTIONS[x[0]])];
    const fSelf = [...fxL(f.self), ...once('self')], fAllies = [...fxL(f.allies), ...once('allies')];
    // suporte: cura, efeitos e ações nos seus personagens
    if (u.support) hits.forEach(i => {
      const x = s.field[i]; if (!x) return;
      if (!land) { pops[x.uid] = { txt: 'Errou' }; return; }
      const got = fitFx([...fxL(f.aid), ...plus(x, 'aid')], x), more = IFS.reduce((v, c) => v + (c.on.has(x) ? c.x.cura || 0 : 0), 0); got.forEach(e => { giveSt(x, e); pops[x.uid] = { txt: ics(got), heal: true }; });
      fitFx([...fxL(f.bane), ...plus(x, 'bane')], x).forEach(e => giveSt(x, e));
      if (f.mend || more) heal(x, (f.mend || 0) + more);
      [...AL, ...plus(x, 'act')].forEach(([k, n, , w]) => {
        if (!fits(x, w)) return;
        if (k === 'sacrificio' && !a) { x.dmg += +n || ACTIONS[k].def; selfHurt = true; pops[x.uid] = { txt: `-${+n || ACTIONS[k].def}` }; }   // item: quem perde PV é o escolhido
        if (ACTIONS[k].on !== 'me') return;
        if (k === 'limpar') { negOf(x).forEach(j => delete x.st[j]); pops[x.uid] = { txt: 'Curado', heal: true }; }
        if (k === 'recarregar') { x.cd = {}; pops[x.uid] = { txt: '↻', heal: true }; }
        if (k === 'absorver' && mate && x !== mate) negOf(x).forEach(j => { addStatus(mate, j, x.st[j], x.sv[j] && x.sv[j].n, x.sv[j] && x.sv[j].c); delete x.st[j]; delete x.sv[j]; pops[x.uid] = { txt: 'Curado', heal: true }; });
        if (k === 'energia') { if (isTac(g)) s.ap = (s.ap || 0) + 1; else { if (s.extraUid !== x.uid) s.extra = 0; s.extraUid = x.uid; s.extra++; } pops[x.uid] = { txt: '+1 ação', heal: true }; }   // Tático: +1 ponto de ação
        if (k === 'igualar' && mate && x !== mate) {   // Igualar a vida: os dois ficam com a média (cada um até a própria Vida máxima)
          const m = Math.floor((hpLeft(mate) + hpLeft(x)) / 2);
          [mate, x].forEach(y => { y.dmg = hpMax(y) - Math.min(m, hpMax(y)); pops[y.uid] = { txt: `${hpLeft(y)} PV`, heal: true }; });
        }
      });
    });
    if (two === 'mover' && land) { const x = s.field[t]; s.field[t] = s.field[t2]; s.field[t2] = x; }   // Mudar de lugar
    // ataque: dano, efeitos no alvo e ações nos inimigos atingidos
    let thorns = 0, dealt = 0;
    const gone = [], pushed = [];
    if (!u.support) hits.forEach(i => {
      const d = o.field[i]; if (!d) return;
      const dk = land ? stFlag(d, 'dodge') : '';
      if (dk) { delete d.st[dk]; fx[d.uid] = ''; pops[d.uid] = { txt: 'Esquivou' }; return; }   // Esquivo: o golpe erra e o efeito acaba
      const dmg = land ? calcDmg(g, who, a, u, d) : 0;
      d.dmg += dmg; dealt += dmg;
      if (a && dmg) thorns += pasOf(d, 'espinhos');   // passiva Refletir: quem acertou recebe dano de volta
      const rk = a && dmg ? stFlag(d, 'reflect') : '';   // Refletir N%: quem acertou leva N% do dano no lugar dele
      if (rk) { const v = Math.round(dmg * pct(stPow(d, rk)) / 100); d.dmg -= v; dealt -= v; thorns += v; }
      if (land && stFlag(d, 'taunt')) Object.keys(d.st).forEach(j => { if (STATUS[j] && STATUS[j].taunt) { delete d.st[j]; delete d.sv[j]; } });   // Provocação: vale só para o próximo ataque
      const stuck = land ? fitFx([...fxL(f.hit), ...plus(d, 'hit')], d).filter(e => giveSt(d, e, atk)) : [];
      if (land && a) tagsOf(a, 'atacar').forEach(tg => { if (tg.k === 'hit' && addStatus(d, tg.s, +tg.t || 1, tg.n)) stuck.push([tg.s]); });   // Runa: Ao atacar
      if (a && dmg) tagsOf(d, 'atacado').forEach(tg => {   // Runa: Ao ser atacado (por um golpe que causou dano)
        if (tg.k === 'dano') thorns += +tg.n || 0;
        if (tg.k === 'hit') addStatus(a, tg.s, (+tg.t || 1) + 1, tg.n);   // +1: o turno de quem atacou acaba já (e os estados negativos dele diminuem)
        if (tg.k === 'self') addStatus(d, tg.s, +tg.t || 1, tg.n);
      });
      fx[d.uid] = dmg ? 'shake' : '';
      pops[d.uid] = { txt: dmg ? `-${dmg}` : (stuck.length ? ics(stuck) : land && f.hit ? 'Imune' : land && A2 ? A2.n : 'Errou') };
      if (!land) return;
      [...AL, ...plus(d, 'act')].forEach(([k, n, , w]) => {
        const B = ACTIONS[k]; if (!fits(d, w) || B.on !== 'op' || ((B.one || B.min2) && !main(i))) return;
        if (k === 'banir' || k === 'devolver') gone.push([i, d, k]);
        if (k === 'dissipar') Object.keys(d.st).forEach(j => { if (!STATUS[j].neg) { delete d.st[j]; delete d.sv[j]; } });
        if (k === 'trocar' && mate && hpLeft(d) > 0) { swap(mate, d); selfHurt = true; }
        if (k === 'empurrar') pushed.push([i, d]);
        if (k === 'ferir') {   // perde Vida máxima; a Vida atual só cai se passar do novo máximo
          const cur = hpLeft(d); d.cut = Math.min(C(d).hp - 1, (d.cut || 0) + (+n || B.def || 0)); d.dmg = Math.max(0, hpMax(d) - Math.min(cur, hpMax(d)));
        }
        if (k === 'transferir' && mate) negOf(mate).forEach(j => { if (hasSt(mate, j)) addStatus(d, j, mate.st[j], mate.sv[j] && mate.sv[j].n, mate.sv[j] && mate.sv[j].c); delete mate.st[j]; delete mate.sv[j]; });
      });
    });
    // banir e devolver: depois do dano (só se o personagem ainda está no campo)
    gone.forEach(([i, d, k]) => { if (o.field[i] !== d || hpLeft(d) <= 0 || occupied(o).length < 2) return;   // nunca esvazia o campo
      o.field[i] = null;
      dropEq(o, d);
      if (k === 'banir') { toss(o, d); pops[d.uid] = { txt: 'Descarte' }; } else { o.hand.push(fresh(d)); pops[d.uid] = { txt: 'Mão' }; } });
    // empurrar: vai para a outra fileira, na mesma coluna, se o lugar estiver livre (Firme não sai do lugar)
    // no Tático: 1 casa para longe de quem usou (item: para longe do seu lado), se a casa estiver livre
    pushed.forEach(([i, d]) => { const j = !isTac(g) ? (i < 3 ? i + 3 : i - 3)
        : from != null ? sqOf(sqR(i) + sgn(sqR(i) - sqR(from)), sqC(i) + sgn(sqC(i) - sqC(from))) : sqOf(sqR(i) + fwd(who), sqC(i));
      if (o.field[i] !== d || hpLeft(d) <= 0 || stFlag(d, 'firm') || (isTac(g) ? !freeSq(g, j) : o.field[j])) return;
      o.field[j] = d; o.field[i] = null; pops[d.uid] = pops[d.uid] || { txt: '⇅' }; });
    // ações gerais (uma vez cada)
    if (land) AL1.forEach(x => {
      const k = x[0], an = actN(x), aT = actT(x); if (ACTIONS[k].on) return;
      switch (k) {
        case 'comprar': drawN(s, an); break;
        case 'buscar': case 'passe': {
          const pool = s.deck.filter(y => isChar(y) && (k === 'buscar' || +C(y).rarity >= 3));
          if (pool.length) { const pick = pool[Math.floor(rand(g) * pool.length)]; s.deck.splice(s.deck.indexOf(pick), 1); s.hand.push(pick); shuffle(g, s.deck); }
          break;
        }
        case 'reabastecer': {   // as últimas cartas do descarte, menos outros Reabastecimentos (dois deles se devolveriam sem fim)
          const back = []; for (let i = s.discard.length - 1; i >= 0 && back.length < an; i--) if (!isRefill(s.discard[i])) back.push(s.discard.splice(i, 1)[0]);
          s.deck.push(...back.reverse()); shuffle(g, s.deck); drawN(s, 1); break; }
        case 'efusao': { const back = s.discard.filter(isHealItem); s.discard = s.discard.filter(y => !back.includes(y)); s.deck.push(...back); shuffle(g, s.deck); break; }
        case 'limparTudo': ['me', 'op'].forEach(w => g[w].field.forEach(y => { if (y && Object.keys(y.st).length) { y.st = {}; y.sv = {}; pops[y.uid] = { txt: '⏳' }; } })); break;
        case 'vampiro': s.vamp = Math.max(s.vamp || 0, aT); s.vampN = pct(an || 50); break;
        case 'buff': s.buff += an; break;
        case 'revelar': o.field.forEach(y => { if (y && hasSt(y, 'oculto')) { delete y.st.oculto; pops[y.uid] = { txt: '👁' }; } }); break;
        case 'armadilha': s.trap = Math.max(s.trap || 0, an); break;
        case 'fileiras': if (isTac(g)) {   // Tático: troca a sua primeira fila com a segunda (coluna por coluna, se não houver adversário nem terreno)
            for (let c = 0; c < TAC.cols; c++) { const p1 = sqOf(homeRow(who), c), p2 = sqOf(homeRow(who) + fwd(who), c);
              if ([p1, p2].some(i => o.field[i] || terAt(g, i))) continue;
              const y = s.field[p1]; s.field[p1] = s.field[p2]; s.field[p2] = y; }
          } else [0, 1, 2].forEach(i => { const y = s.field[i]; s.field[i] = s.field[i + 3]; s.field[i + 3] = y; });
          s.field.forEach(y => { if (y) pops[y.uid] = pops[y.uid] || { txt: '⇅' }; }); break;
        case 'invocar': case 'reviver': {   // do baralho (ou do descarte, com metade da Vida) para o primeiro espaço vazio
          const src = k === 'invocar' ? s.deck : s.discard, pool = src.filter(y => fighter(y) && !evolves(y) && fits(y, x[3])), j = isTac(g) ? placeSq(g, who)[0] : s.field.indexOf(null);
          if (!pool.length || !room(g, who)) break;
          const y = pool[Math.floor(rand(g) * pool.length)]; src.splice(src.indexOf(y), 1);
          Object.assign(y, { dmg: 0, st: {}, sv: {}, cd: {}, used: [], cut: 0, fd: 0, played: g.turn }); delete y.tera;
          s.field[j] = y; if (isTac(g)) y.down = true; stampRew(s, y); if (k === 'reviver') y.dmg = hpMax(y) - Math.ceil(hpMax(y) * pct(an || 50) / 100);   // com N% da Vida
          if (k === 'invocar') shuffle(g, s.deck);
          pops[y.uid] = { txt: '✦', heal: true }; applyAura(g); break; }
        case 'terreno': {   // o terreno da mesa vai para o descarte de quem jogou; entra o primeiro terreno do seu baralho
          if (isTac(g)) {   // Tático: sai um terreno (primeiro os do adversário) e o do baralho vai num canto vazio seu
            const old = g.ters.find(y => y.own !== who) || g.ters[0];
            if (old) { g.ters = g.ters.filter(y => y !== old); toss(g[old.own], old); }
            const ti = s.deck.findIndex(isTer), sq = terSq(g, who)[0];
            if (ti >= 0 && sq != null) { const h = s.deck.splice(ti, 1)[0]; Object.assign(h, { dmg: 0, st: {}, sv: {}, own: who, sq }); g.ters.push(h); }
            applyAura(g); break; }
          const old = g.ter; if (old) { clearAura(g); g.ter = null; toss(g[old.own], old); }
          const ti = s.deck.findIndex(isTer);
          if (ti >= 0) { const h = s.deck.splice(ti, 1)[0]; h.dmg = 0; h.st = {}; h.sv = {}; h.own = who; g.ter = h; }
          applyAura(g); break; }
      }
      if (!a) return;
      const ai = s.field.indexOf(a);
      switch (k) {   // ações em quem usa a habilidade
        case 'fileira': if (isTac(g)) { const j = sqOf(sqR(ai) - fwd(who), sqC(ai));   // Tático: 1 casa para trás, se estiver livre
            if (ai >= 0 && !stFlag(a, 'firm') && freeSq(g, j)) { s.field[j] = a; s.field[ai] = null; pops[a.uid] = { txt: '⇅', heal: true }; } break; }
          if (ai >= 0 && !stFlag(a, 'firm')) { const j = ai < 3 ? ai + 3 : ai - 3, y = s.field[j];
          if (!y || !stFlag(y, 'firm')) { s.field[j] = a; s.field[ai] = y; pops[a.uid] = { txt: '⇅', heal: true }; } } break;
        case 'recarregarSi': a.cd = {}; pops[a.uid] = { txt: '↻', heal: true }; break;
        case 'limparSi': negOf(a).forEach(j => delete a.st[j]); pops[a.uid] = { txt: 'Curado', heal: true }; break;
        case 'energiaSi': if (isTac(g)) { s.ap = (s.ap || 0) + 1; break; } if (s.extraUid !== a.uid) s.extra = 0; s.extraUid = a.uid; s.extra++; break;
        case 'sacrificio': a.dmg += an; selfHurt = true; break;
      }
    });
    // o terreno: alvo escolhido (alvo único) ou atingido junto pelas de área "todos" (só habilidades de personagens)
    const terL = u.support || !a ? [] : isTac(g) ? g.ters.filter(x => (u.area === 'single' && x.sq === t) || (u.area === 'all' && x.own === ow))
      : g.ter && ((u.area === 'single' && t === TER) || u.area === 'all') ? [g.ter] : [];
    const terT = terL.length > 0;
    terL.forEach(x => {
      const dmg = land ? calcDmg(g, who, a, u, x) : 0;
      x.dmg += dmg; dealt += dmg; fx[x.uid] = dmg ? 'shake' : '';
      pops[x.uid] = { txt: dmg ? `-${dmg}` : land ? '0' : 'Errou' };
    });
    if (a && !u.support && land && hits.length) tagsOf(a, 'atacar').forEach(tg => runeDo(s, a, tg, pops));   // Runa: Ao atacar (em si)
    if (thorns) { a.dmg += thorns; selfHurt = true; }
    // Drenar vida (da habilidade) e Presa de vampiro (do item): cura metade do dano causado
    if (land && dealt && AL.some(x => x[0] === 'drenar')) { const x = a || s.field.filter(Boolean).sort((p, q) => q.dmg - p.dmg)[0]; if (x) heal(x, Math.floor(dealt / 2)); }   // item: o mais ferido
    if (a && s.vamp > 0 && dealt) heal(a, Math.floor(dealt * pct(s.vampN || 50) / 100));   // N% do dano causado
    if (a && dealt && hasSt(a, 'vampirismo')) heal(a, stPow(a, 'vampirismo'));   // efeito Vampirismo
    const bleed = a ? Object.keys(a.st).reduce((v, k) => v + (STATUS[k].bleed ? stPow(a, k) : 0), 0) : 0;   // Sangrando: perde PV ao usar a habilidade
    if (bleed) { a.dmg += bleed; selfHurt = true; }
    if (a) fSelf.forEach(e => giveSt(a, e, atk));
    const all = land || atk;   // coroa: Suporte e item sem alvo não fazem nada; um ataque que erra ainda dá o que era para os seus
    if (fAllies.length && all) s.field.forEach(x => { const got = x ? fitFx(fAllies, x) : []; if (got.length) { got.forEach(e => giveSt(x, e, atk)); pops[x.uid] = pops[x.uid] || { txt: ics(got), heal: true }; } });
    if (a && f.heal) heal(a, f.heal);
    if (a && !u.support) { const v = IFS.reduce((n, c) => n + (c.any ? c.x.cura || 0 : 0), 0); if (v) heal(a, v); }   // condicional num ataque: a cura é de quem usa
    if (f.healAll && all) s.field.forEach(x => x && fits(x, f.healAllW) && heal(x, f.healAll));
    if (a && fSelf.length) pops[a.uid] = pops[a.uid] || { txt: ics(fSelf), heal: true };
    if (thorns || bleed) { pops[a.uid] = { txt: `-${thorns + bleed}` }; fx[a.uid] = 'shake'; }
    if (a || Object.keys(pops).length) ev.push({ t: 'hits', fx, pops });
    if (dealt) track(g, who, 'dano', dealt, a);   // missão de dano (com a = null, um item: só nas missões sem grupo)
    if (terT) ev.push(...terKO(g));
    ev.push(...removeKOs(g, ow, who));
    if (selfHurt && g.phase !== 'over') ev.push(...removeKOs(g, who, ow));
    return ev;
  }
  // usar item (cartas utilizáveis: à vontade). slot = alvo; slot2 = segundo alvo (Mudar de lugar: para onde vai; Trocar a vida: o do adversário)
  // itens são lançados pelo próprio jogador (nenhum personagem precisa usá-los); slot/slot2 = alvos escolhidos
  function useItem(g, who, hi, slot, slot2) {
    const s = g[who], h = s.hand[hi]; if (!h) return fail('Carta inexistente');
    const c = C(h);
    if (g.phase !== 'main' || g.cur !== who) return fail('Não é o seu turno');
    if (isChar(h) || isTer(h) || !itemOk(g, who, c)) return fail('Não há efeito para usar agora');
    if (isConto(h) && !reqOk(g, who, c)) return fail(`Falta o pré-requisito: ${reqText(c.req)}`);
    const tt = itemTargets(g, who, c);
    if (tt && !tt.includes(slot)) return fail('Alvo inválido');
    const t2 = tt && itemTargets2(g, who, c, slot);
    if (t2 && !t2.includes(slot2)) return fail('Alvo inválido');
    s.hand.splice(hi, 1);
    if (isEquip(c)) {   // Runa: fica no personagem; a que ele usava vai para o descarte
      const x = s.field[slot], k = c.equip.slot, was = hpLeft(x);
      Object.values(x.eq || {}).forEach(e => toss(s, e));
      x.eq = { [k]: h }; track(g, who, 'equipar');
      if (hpLeft(x) <= 0 && was > 0) x.dmg = hpMax(x) - 1;   // trocar a Runa de Vida não derruba ninguém
      return okH(g, [{ t: 'item', who, name: c.name, pops: { [x.uid]: { txt: EQUIP_SLOTS[k] } } }]);
    }
    const u = useOf(c); if (c.kind === 'item') track(g, who, 'consumir');
    // área sem escolha (linha de frente, todos): o jogo acha os alvos
    const ev = resolve(g, who, null, u, tt ? slot : null, slot2, null);
    toss(s, h);
    return okH(g, [{ t: 'item', who, name: c.name, pops: {} }, ...ev]);
  }
  /* Clonar habilidade: depois do golpe, quem usou usa na hora uma habilidade do alvo, como se fosse dele (a primeira que ele
     puder usar: ataque no mesmo alvo, se ele ainda estiver em campo; suporte em si mesmo). Não clona outro Clonar. */
  function cloneOf(g, who, a, atk, d) {
    const s = g[who], o = g[other(who)];
    if (!d || !actsOf(atk).some(x => x[0] === 'clonar') || g.phase === 'over' || !s.field.includes(a)) return [];
    const ti = o.field.indexOf(d), U = atksOf(C(d)).find(x => !actsOf(x).some(y => y[0] === 'clonar') && (x.support || (x.area !== 'none' && ti >= 0)));
    if (!U) return [];
    return resolve(g, who, a, U, U.support ? s.field.indexOf(a) : ti, null, { t: 'use', who, uid: a.uid, name: U.name, card: C(a).name });
  }
  // usar uma habilidade. Ataque gasta a ação do turno (e passa a vez); cura/defesa não. t = espaço escolhido como alvo (quando há escolha)
  function attack(g, who, idx, ai, t) {
    const why = whyNot(g, who, idx, ai); if (why) return fail(why);
    const s = g[who], a = s.field[idx], atk = atkOf(a, ai), ct = clickTargets(g, who, idx, ai);
    if (ct) { if (t == null) t = ct[0]; if (!ct.includes(t)) return fail('Alvo fora de alcance'); }
    const off = isOffense(atk);
    if (isTac(g)) s.ap--;   // Tático: toda habilidade custa 1 ponto de ação
    else if (off) { s.acts = (s.acts || 0) + 1; s.acted = a.uid; }
    if (off) a.hit = 1;   // atacou neste turno (Runa de Sombra)
    (a.used = a.used || []).push(ai);
    const cd = lvlOf(atk) + (stFlag(a, 'slow') ? 1 : 0);   // recarga: volta daqui a "nível" turnos do jogador (Congelado: 1 a mais)
    const tg = t != null ? g[other(who)].field[t] : null;   // o alvo, antes do golpe (para Clonar habilidade)
    const ev = resolve(g, who, a, atk, t, null, { t: 'use', who, uid: a.uid, name: atk.name, card: C(a).name });
    ev.push(...cloneOf(g, who, a, atk, tg));
    (a.cd = a.cd || {})[ai] = cd;   // depois do efeito: Recarregar não apronta a própria habilidade
    a.fd = 1;
    // atacar é a última coisa do turno: a vez passa sozinha (e conta como ter jogado a tempo). Cura e defesa não passam a vez
    // (com Pote de Energia, o personagem ainda pode atacar de novo: a vez passa depois disso ou se não tiver mais o que usar)
    ev.push(...histAll(g));   // antes de passar a vez (a do adversário é vista no fim do turno dele)
    if (isTac(g)) { if (g.phase === 'main' && !tacBusy(g, who)) { if (g.strikes) g.strikes[who] = 0; ev.push(...passTurn(g, who)); } return ok(ev); }
    if (RULES.endTurnOnAct && off && g.phase === 'main' && (s.acts >= actLimit(s, a) || !s.field.includes(a) || !canAnyAttack(g, who, s.field.indexOf(a)))) { if (g.strikes) g.strikes[who] = 0; ev.push(...passTurn(g, who)); }
    return ok(ev);
  }
  /* Tático: andar custa 1 ponto de ação e vai até o número do pé da carta (movOf) em casas, cada passo para uma das 8 casas em volta
     (pode fazer curva). Só quem luta anda (Missões ficam paradas), ninguém entra numa casa ocupada (personagem ou terreno) nem passa
     por cima dela, e quem está de costas não anda. */
  const moveTargets = (g, who, from) => {
    const x = g[who].field[from]; if (!isTac(g) || !x || !fighter(x) || x.down || !tacLeft(g[who], x)) return [];
    const out = new Set(); let edge = [from];
    for (let k = 0; k < movOf(C(x)); k++) edge = edge.flatMap(i => near8(i).filter(j => j !== from && !out.has(j) && freeSq(g, j)).map(j => (out.add(j), j)));
    return [...out];
  };
  function move(g, who, from, to) {
    if (!isTac(g)) return fail('Só no modo Tático');
    if (g.phase !== 'main' || g.cur !== who) return fail('Não é o seu turno');
    const s = g[who], x = s.field[from];
    if (!x) return fail('Sem personagem');
    if (x.down) return fail('Está de costas: desvira no seu próximo turno');
    if (!fighter(x)) return fail('Missões não andam');
    if (!tacLeft(s, x)) return fail('Sem pontos de ação');
    if (!moveTargets(g, who, from).includes(to)) { const n = movOf(C(x)); return fail(`Anda até ${n} ${n === 1 ? 'casa' : 'casas'}, para uma casa vazia e sem passar por cima de ninguém`); }
    s.field[to] = x; s.field[from] = null; s.ap--;
    applyAura(g);
    const ev = [{ t: 'move', who, uid: x.uid, from, to }, ...histAll(g)];
    if (g.phase === 'main' && !tacBusy(g, who)) { if (g.strikes) g.strikes[who] = 0; ev.push(...passTurn(g, who)); }
    return ok(ev);
  }
  // tira do campo quem chegou a 0 PV; perde quem ficar sem cartas na mesa
  function removeKOs(g, w, killer) {
    const s = g[w];
    occupied(s).forEach(i => { const x = s.field[i]; if (hpLeft(x) <= 0 && stFlag(x, 'endure')) x.dmg = hpMax(x) - 1; });   // Inabalável: fica com 1 PV
    const dead = occupied(s).filter(i => hpLeft(s.field[i]) <= 0);
    if (!dead.length) return [];
    // ghosts: cópia de quem caiu, para a tela mostrar o nocaute antes de tirar do campo
    const ev = [{ t: 'ko', side: w, uids: dead.map(i => s.field[i].uid), names: dead.map(i => C(s.field[i]).name),
      ghosts: dead.map(i => [i, JSON.parse(JSON.stringify(s.field[i]))]) }];
    dead.forEach(i => { const x = s.field[i]; if (!isMis(x)) { track(g, w, 'perder', 1, x); s.lost = true; } track(g, other(w), 'derrotar', 1, x);
      const fall = tagsOf(x, 'cair');   // Runa: Ao cair (depois que ele sai do campo)
      dropEq(s, x); delete x.hb; delete x.hv; toss(s, x); s.field[i] = null;
      fall.forEach(tg => runeDo(s, x, tg, {})); });
    if (!occupied(s).length) { g.phase = 'over'; g.winner = killer; ev.push({ t: 'empty', side: w }, { t: 'over', winner: killer }); }
    return ev;
  }
  // começo do turno: o fogo se espalha, veneno/queimadura/regeneração/Vigor, estados positivos acabam,
  // as habilidades recarregam (menos as de quem está Enlameado) e compra 1 carta
  function beginTurn(g, who) {
    const s = g[who];
    ['me', 'op'].forEach(w => { g[w].drew = 0; g[w].tossed = 0; });   // compradas e descartadas: contam por turno
    g.cur = who; g.turn++; s.turns++; s.buff = 0; s.acts = 0; s.acted = null; s.extra = 0; s.extraUid = null;
    if (isTac(g)) {
      if (g.turn >= TAC.lastTurn) { g.phase = 'over'; g.winner = null; return [{ t: 'over', winner: null, draw: true }]; }   // turno 99: empate
      s.ap = TAC.ap;   // os pontos de ação do turno
      s.field.forEach(x => { if (x && x.down) { x.down = false; stampRew(s, x); } });   // as cartas de costas desviram
    }
    if (s.vamp > 0) s.vamp--;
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
        if (S2.tick > 0 && x.dmg > 0 && !stFlag(x, 'noheal')) { const v = Math.min(x.dmg, n); x.dmg -= v; if (!hurt.length) pops[x.uid] = { txt: `+${v}`, heal: true }; }
        if (!S2.neg && --x.st[k] <= 0) delete x.st[k];
      }
      const vg = pasOf(x, 'vigor');   // passiva Vigor
      if (vg && x.dmg > 0 && !stFlag(x, 'noheal')) { const v = Math.min(x.dmg, vg); x.dmg -= v; if (!hurt.length) pops[x.uid] = { txt: `+${v}`, heal: true }; }
      if (isChar(x) && !isMis(x)) tagsOf(x, 'inicio').forEach(tg => runeDo(s, x, tg, pops));   // Runa: No início do seu turno
    });
    if (Object.keys(pops).length) ev.push({ t: 'ticks', pops });
    ev.push(...removeKOs(g, who, other(who)));
    if (g.phase === 'over') return ev;
    applyAura(g);
    drawN(s, 1 + rewN(s, 'compra'));   // recompensa de História: compra a mais
    return ev;
  }
  // encerrar o turno: estados negativos de quem jogou diminuem; vez do outro
  // o campo não pode ficar vazio: quem ainda não tem personagem em campo precisa colocar um antes de passar a vez
  // (se a mão só tem cartas de 2 e 3 estrelas, não há quem colocar: pode passar)
  const mustPlace = (g, who) => !occupied(g[who]).length && g[who].hand.some(isStarter);
  function endTurn(g, who) {
    if (g.phase !== 'main' || g.cur !== who) return fail('Não é o seu turno');
    if (mustPlace(g, who)) return fail('Coloque pelo menos 1 personagem em campo');
    if (g.strikes) g.strikes[who] = 0;   // encerrou o turno a tempo: zera os tempos esgotados seguidos
    return ok(passTurn(g, who));
  }
  // passa a vez: estados negativos de quem jogou diminuem; começa o turno do outro
  function passTurn(g, who) {
    const hev = histCheck(g, who, true);   // missões que contam no fim do turno
    g[who].field.forEach(x => { if (x) for (const k in x.st) if (STATUS[k].neg && --x.st[k] <= 0) delete x.st[k]; });
    const pops = {};
    g[who].field.forEach(x => {   // Runa "Após N turnos sem atacar": conta os turnos seguidos sem atacar; chegando a N, faz o efeito (de novo a cada turno)
      if (!x || !isChar(x) || isMis(x)) return;
      x.calm = x.hit ? 0 : (x.calm || 0) + 1; delete x.hit;
      tagsOf(x, 'calmo').forEach(tg => { if (x.calm >= (+tg.qn || 1)) runeDo(g[who], x, tg, pops); });
    });
    return [...hev, ...(Object.keys(pops).length ? [{ t: 'ticks', pops }] : []), ...beginTurn(g, other(who))];
  }
  // tempo esgotado (partidas online; o servidor confere o relógio antes de aceitar).
  // No turno: passa a vez; quem deixar o tempo acabar RULES.strikesToLose vezes seguidas perde.
  // Com o campo vazio, antes de passar a vez coloca 1 personagem da mão (sem nenhum para colocar, perde).
  function timeout(g, who) {
    if (g.phase !== 'main' || g.cur !== who) return fail('Não é o turno dele');
    const s = g[who], ev0 = [];
    if (mustPlace(g, who)) { const hi = s.hand.findIndex(isStarter), slot = isTac(g) ? placeSq(g, who)[0] : s.field.indexOf(null);
      ev0.push(...(place(g, who, hi, slot).events || [])); }
    if (!occupied(s).length) { g.phase = 'over'; g.winner = other(who); return ok([{ t: 'timeout', who }, { t: 'over', winner: g.winner, abandoned: who }]); }
    g.strikes = g.strikes || { me: 0, op: 0 };
    const n = ++g.strikes[who], max = RULES.strikesToLose || 3;
    if (n >= max) { g.phase = 'over'; g.winner = other(who); return ok([{ t: 'timeout', who, n, max }, { t: 'over', winner: g.winner, abandoned: who }]); }
    return ok([...ev0, { t: 'timeout', who, n, max }, ...passTurn(g, who)]);
  }
  // quem precisa agir agora (para o relógio e o aviso de "sua vez")
  const waitingFor = g => (g.phase === 'main' ? [g.cur] : []);
  // desistir
  function concede(g, who) {
    if (g.phase === 'over') return fail('A partida acabou');
    g.phase = 'over'; g.winner = other(who);
    return ok([{ t: 'over', winner: g.winner, conceded: who }]);
  }

  return {
    setCards, card: C, rand, shuffle, newSeed,
    other, side, isOffense, occupied, frontRow, rowDist, allyDist, reachOf, inReach, hpLeft, hpMax, actsOf, condBonus, stPow, modOf, immune, pasOf, fits, fitFx, cdOf, lvlOf, hasSt, negOf, isChar, atkOf, aimSide, fieldLimit, canPlaceMore, placeFor, evoSq, evolves, justIn,
    TER, isTer, terHit, auraOn, clickTargets, hitsFor, calcDmg, cqOk, previewDmg, whyNot, canAttack, canAnyAttack, canDoAnything, itemTargets, itemTargets2, itemSide, itemTwo, itemOk, useOf, actOf, twoOf, canPlay, hidden, actLimit,
    TAC, isTac, sqR, sqC, sqOf, sqDist, homeSq, cornerSq, freeSq, terAt, terIn, placeSq, terSq, moveTargets, move, tacLeft, tacBusy,
    create, place, playTerrain, sacrifice, sacTargets, isMis, isConto, fighter, reqOk, misList, rewN, useItem, isEquip, eqOf, pasList, attack, endTurn, timeout, concede, waitingFor,
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = E;


// ===== robô: js/battle.js e js/battle-tac.js (decisões) =====
const C = x => E.card(x);
function aiSlotFor(s, inst) {
  // 2 ou 3 estrelas: entra no lugar da carta que ela evolui
  if (E.evolves(inst)) { const j = s.field.findIndex(x => x && !x.down && x.id === C(inst).evo); return j >= 0 ? j : null; }
  if (E.isMis(inst)) return [4, 3, 5, 1, 0, 2].find(i => !s.field[i]);   // a Missão fica atrás, protegida
  // quem tem algum ataque corpo a corpo vai para a frente (de trás ele não alcança ninguém)
  const pref = atksOf(C(inst)).some(a => !a.support && a.range === 'melee') ? [1, 0, 2, 4, 3, 5] : [4, 3, 5, 1, 0, 2];
  // a linha de frente nunca fica vazia se der para evitar
  if (![0, 1, 2].some(i => s.field[i])) return pref.find(i => i < 3 && !s.field[i]);
  return pref.find(i => !s.field[i]);
}
/* terreno: quanto o efeito do terreno c (jogado por own) ajuda `who` agora: +1 por personagem dele com efeito bom
   ou do adversário com efeito ruim; −1 no contrário */
function terGain(g, who, c, own) {
  const A = c && c.aura; if (!A || !STATUS[A.st]) return 0;
  const good = STATUS[A.st].neg ? -1 : 1;
  let v = 0;
  ['me', 'op'].forEach(w => g[w].field.forEach(x => {
    if (!x || !E.isChar(x) || (A.who === 'own' && w !== own) || (A.who === 'opp' && w === own) || (A.el && C(x).type !== A.el)) return;
    v += w === who ? good : -good;
  }));
  return v;
}
// vale jogar este terreno? (efeito bom nos seus ou ruim nos do adversário; sem ninguém em campo ainda, pelo que ele diz)
const aiTerrainOk = (g, who, c) => { const A = c.aura; if (A.st === 'base') return true;   // Posto avançado: abre casas para colocar
  const neg = STATUS[A.st].neg, v = terGain(g, who, c, who);
  return v > 0 || (v === 0 && A.who !== 'all' && (A.who === 'own') === !neg); };
// quanto vale acertar o terreno em jogo: destruir um terreno que atrapalha (ou abrir lugar para o seu)
function terScore(g, who, dmg) {
  const x = g.ter, left = E.hpLeft(x), harm = -terGain(g, who, C(x), x.own) + (x.own !== who && g[who].hand.some(E.isTer) ? 1 : 0);
  if (harm <= 0) return -Math.min(dmg, left) * .5;
  return Math.min(dmg, left) * .6 + (dmg >= left ? 3 + 2 * harm : 0);
}
// quanto vale usar esta habilidade neste alvo (só estimativa, não muda o estado)
function scoreAttack(g, who, idx, ai, t) {
  const s = g[who], o = g[E.other(who)], a = s.field[idx], atk = E.atkOf(a, ai), reach = E.inReach(g, who, idx, atk);
  let v = 0;
  const p = atk.fx.coin ? .5 : 1;
  const acts = E.actsOf(atk).map(x => x[0]), has = k => acts.includes(k), newSt = (x, l) => E.fitFx(l, x).filter(e => !E.hasSt(x, e[0])).length;
  if (atk.support) {
    E.hitsFor(atk, s, t, reach, idx).forEach(i => { const x = s.field[i]; if (!x) return;
      if (atk.fx.mend) v += Math.min(x.dmg, atk.fx.mend) * p;
      v += newSt(x, atk.fx.aid) * 1.5 * p;
      if (has('limpar')) v += E.negOf(x).length * 1.5 * p;
      if (has('recarregar')) v += Object.values(x.cd || {}).filter(n => n > 0).length * 1.5 * p; });
    if (acts.some(k => !ACTIONS[k].on)) v += 1;
    if (atk.fx.allies) s.field.forEach(x => { if (x) v += newSt(x, atk.fx.allies) * p; });
    if (atk.fx.healAll) s.field.forEach(x => { if (x && E.fits(x, atk.fx.healAllW)) v += Math.min(x.dmg, atk.fx.healAll) * p; });
    return v;
  }
  const hits = atk.area === 'none' ? [] : E.hitsFor(atk, o, t, reach, idx);
  hits.forEach(i => {
    const d = o.field[i]; if (!d) return;
    const dmg = E.calcDmg(g, who, a, atk, d), left = E.hpLeft(d);
    v += Math.min(dmg, left) * p;
    if (dmg >= left) v += 5 * p;
    v += E.fitFx(atk.fx.hit, d).filter(e => !E.hasSt(d, e[0]) && !E.immune(d, e[0])).length * 1.5;
    if ((has('banir') || has('devolver')) && dmg < left) v += Math.min(12, left / 4) * p;   // tirar do campo vale mais em quem tem muita vida
    if (has('drenar')) v += Math.min(Math.floor(Math.min(dmg, left) / 2), a.dmg) * p;
    if (has('dissipar')) v += Object.keys(d.st).filter(k => !STATUS[k].neg).length * 1.5 * p;
    if (has('trocar') && i === hits[0]) v += Math.max(0, Math.min(left, E.hpMax(a)) - E.hpLeft(a)) / 2 * p;
    if (has('ferir') || has('empurrar')) v += 1 * p;
  });
  if (g.ter && ((atk.area === 'single' && t === E.TER) || atk.area === 'all')) v += terScore(g, who, E.calcDmg(g, who, a, atk, g.ter));
  if (acts.some(k => !ACTIONS[k].on)) v += 1;
  v += newSt(a, atk.fx.self) * 1.5;
  if (atk.fx.allies) s.field.forEach(x => { if (x) v += newSt(x, atk.fx.allies); });
  if (atk.fx.heal) v += Math.min(a.dmg, atk.fx.heal);
  if (atk.fx.healAll) s.field.forEach(x => { if (x && E.fits(x, atk.fx.healAllW)) v += Math.min(x.dmg, atk.fx.healAll); });
  return v;
}
/* IA: em quem pôr a Runa. Só em quem ainda não usa Runa; Ataque em quem causa mais dano,
   Cura em quem perdeu mais Vida, Defesa e Vida em quem tem mais Vida (vai durar mais). */
function aiEquip(g, who, c) {
  const s = g[who], free = (E.itemTargets(g, who, c) || []).filter(i => !E.eqOf(s.field[i]).length);
  if (!free.length) return null;
  const has = p => c.equip.pass.some(x => x.k === p), hit = x => Math.max(0, ...atksOf(C(x)).map(a => +a.dmg || 0));
  const score = x => has('forca') ? hit(x) * 100 + E.hpLeft(x) : has('vigor') ? x.dmg : E.hpLeft(x);
  return [free.slice().sort((a, b) => score(s.field[b]) - score(s.field[a]))[0], null];
}
// IA: em quem usar o item ([alvo, segundo alvo]) ou null para guardar a carta. O item tem as peças de uma habilidade (c.use).
function aiItem(g, who, c) {
  if (E.isEquip(c)) return aiEquip(g, who, c);
  const s = g[who], o = g[E.other(who)], tt = E.itemTargets(g, who, c), u = E.useOf(c), f = u.fx, acts = E.actsOf(u).map(x => x[0]), has = (...k) => k.some(x => acts.includes(x));
  const left = x => E.hpLeft(x), lost = x => x.dmg;
  const by = (arr, fn, side) => arr.slice().sort((a, b) => fn(side.field[b]) - fn(side.field[a]))[0];
  const m = bestMove(g, who);
  const two = E.itemTwo(c);
  if (two === 'me') return null;   // mudar de lugar e ações entre dois personagens seus: a IA não usa
  if (two === 'op' && !tt.length) return null;
  if (two === 'op' && E.twoOf(u) === 'transferir') {   // estados negativos: do seu que tem mais para o inimigo mais inteiro
    const a = by(tt, x => E.negOf(x).length, s); return [a, by(E.itemTargets2(g, who, c, a), left, o)];
  }
  if (two === 'op') {               // trocar a vida: o seu mais ferido com o inimigo mais inteiro
    const a = by(tt, x => -left(x), s), d = by(E.itemTargets2(g, who, c, a), left, o);
    return Math.min(left(o.field[d]), C(s.field[a]).hp) - left(s.field[a]) >= 10 ? [a, d] : null;
  }
  if (u.area === 'none') {
    const inc = e => STATUS[e[0]].out > 0 || STATUS[e[0]].leech || STATUS[e[0]].sharp;
    if (f.healAll && !acts.length && !f.allies) return s.field.reduce((v, x) => v + (x ? Math.min(x.dmg, f.healAll) : 0), 0) >= f.healAll ? [null, null] : null;
    if (f.allies && !acts.length && fxL(f.allies).every(inc)) return m ? [null, null] : null;   // mais ataque: só se alguém vai atacar
    if (has('buff', 'vampiro')) return m ? [null, null] : null;
    if (has('limparTudo')) {
      const cnt = (sd, neg) => E.occupied(sd).reduce((v, i) => v + Object.keys(sd.field[i].st).filter(k => !!STATUS[k].neg === neg).length, 0);
      return cnt(s, true) + cnt(o, false) > cnt(s, false) + cnt(o, true) ? [null, null] : null;
    }
    if (has('buscar', 'passe')) return E.canPlaceMore(g, who) ? [null, null] : null;
    return [null, null];
  }
  if (!tt) return [null, null];     // linha de frente ou todos: sem escolher alvo
  if (u.support) {
    if (has('sacrificio')) tt.splice(0, tt.length, ...tt.filter(i => left(s.field[i]) > 10));   // não derruba o próprio personagem
    if (!tt.length) return null;
    if (f.mend && !f.aid && !acts.length) { const i = by(tt, lost, s); return s.field[i].dmg >= Math.max(2, Math.min(4, f.mend - 1)) ? [i, null] : null; }
    if (has('limpar', 'recarregar')) return [tt[0], null];
    const boost = has('energia') || fxL(f.aid).some(e => STATUS[e[0]].late);   // mais ataque: no personagem que vai atacar
    if (boost) return m && tt.includes(m.idx) ? [m.idx, null] : null;
    const i = by(tt, x => -left(x), s); return left(s.field[i]) < C(s.field[i]).hp * .7 ? [i, null] : null;   // defesa: no mais ferido
  }
  // no inimigo: tirar do campo ou isolar o mais forte; dano e veneno no mais fraco
  const strong = has('banir', 'devolver') || fxL(f.hit).some(e => STATUS[e[0]].stun);
  return [by(tt, strong ? left : x => -left(x), o), null];
}
// off = true só ataques, false só cura/defesa (que não passam a vez), undefined = qualquer
function bestMove(g, who, off) {
  const s = g[who];
  let best = null;
  E.occupied(s).forEach(idx => {
    atksOf(C(s.field[idx])).forEach((atk, ai) => {
      if (off != null && E.isOffense(atk) !== off) return;
      if (!E.canAttack(g, who, idx, ai)) return;
      (E.clickTargets(g, who, idx, ai) || [null]).forEach(t => {
        const v = scoreAttack(g, who, idx, ai, t);
        const key = v / (1 + .3 * (E.lvlOf(atk) - 1)) + v * .01;   // recarga longa pesa um pouco
        if (v > 0 && (!best || key > best.key)) best = { idx, ai, t, key };
      });
    });
  });
  return best;
}

/* ---------------- robô do Tático: decisões (não desenham nada; tests/tatico-test.js joga com elas) ----------------
   A cada ponto de ação: usa a habilidade que mais rende (a pontuação do modo de hoje: dano, quem cai, cura, estados)
   ou anda 1 casa, se a casa nova for melhor: mais alvos bons ao alcance, menos perigo dos ataques do adversário
   e mais perto da luta. Quem cairia na casa nova só vai lá se não houver coisa melhor. */
const tacReach = { melee: 1, mid: 2, ranged: 3 };
// pesos: perigo, distância da luta, ganho mínimo para andar (o robô fica mais ousado com o passar dos turnos)
const TAC_AI = { threat: .45, near: .8, min: .5, late: 30 };
const tacOff = x => atksOf(C(x)).map((atk, ai) => [atk, ai]).filter(([atk]) => !atk.support && atk.dmg > 0);
// quanto `x` (do lado who) consegue bater a partir da casa sq: o melhor golpe num inimigo ao alcance (cair vale mais)
function tacHitValue(g, who, x, sq) {
  const o = g[E.other(who)]; let best = 0;
  tacOff(x).forEach(([atk]) => { const r = tacReach[atk.range] || 3;
    E.occupied(o).forEach(i => { if (E.sqDist(sq, i) > r) return; const d = o.field[i], dmg = E.calcDmg(g, who, x, atk, d), left = E.hpLeft(d);
      best = Math.max(best, Math.min(dmg, left) + (dmg >= left ? 6 : 0) + (E.isMis(d) ? 2 : 0)); }); });
  return best;
}
// perigo na casa sq para `x`: o dano que os inimigos dariam nele no próximo turno (andando 1 casa e atacando)
function tacThreat(g, who, x, sq) {
  const ow = E.other(who), o = g[ow]; let sum = 0;
  E.occupied(o).forEach(i => { const e = o.field[i]; if (!E.fighter(e)) return; let m = 0;
    tacOff(e).forEach(([atk]) => { if (E.sqDist(i, sq) <= (tacReach[atk.range] || 3) + 1) m = Math.max(m, E.calcDmg(g, ow, e, atk, x)); });
    sum += m; });
  return sum;
}
// quanto vale `x` estar na casa sq
function tacSpot(g, who, x, sq) {
  const o = g[E.other(who)], foes = E.occupied(o), left = E.hpLeft(x);
  const th = tacThreat(g, who, x, sq), near = foes.length ? Math.min(...foes.map(i => E.sqDist(sq, i))) : 0;
  const bold = Math.min(1, g.turn / TAC_AI.late), dies = th >= left;   // quem cairia ali só vai se não houver jeito
  return tacHitValue(g, who, x, sq) - th * TAC_AI.threat * (1 - .5 * bold) - (dies ? 8 : 0) - near * TAC_AI.near * (1 + bold);
}
// as jogadas possíveis com 1 ponto de ação, da melhor para a pior: [{ v, a: 'attack' | 'move', args }]
// (os bots da Fila usam a lista inteira: supabase/bot-ai.js)
function tacCands(g, who) {
  const s = g[who], cands = [];
  ['off', 'sup'].forEach(k => { const m = bestMove(g, who, k === 'off'); if (m) cands.push({ v: scoreAttack(g, who, m.idx, m.ai, m.t), a: 'attack', args: [m.idx, m.ai, m.t] }); });
  const homeBusy = s.hand.some(h => E.isChar(h) && !E.isMis(h)) && !E.homeSq(who).some(q => E.freeSq(g, q));
  E.occupied(s).forEach(idx => { const x = s.field[idx], mt = E.moveTargets(g, who, idx); if (!mt.length) return;
    const here = tacSpot(g, who, x, idx);
    mt.forEach(q => { let v = tacSpot(g, who, x, q) - here;
      if (homeBusy && E.homeSq(who).includes(idx) && !E.homeSq(who).includes(q)) v += 1.5;   // abre lugar para quem está na mão
      if (v > TAC_AI.min) cands.push({ v: v * .8, a: 'move', args: [idx, q] }); }); });
  return cands.sort((p, q) => q.v - p.v);
}
// a próxima jogada: a melhor da lista, ou null (passar)
function tacNextAct(g, who) { const c = tacCands(g, who); return c.length && c[0].v > 0 ? c[0] : null; }
// onde colocar: quem luta no meio da primeira fila; Missões nas pontas (deixando um canto livre se há terreno na mão)
// quem luta pode entrar mais à frente, na área de um Posto avançado seu (perto do adversário, mas não colado nele)
function tacPlaceSq(g, who, h) {
  // 2 ou 3 estrelas: entra no lugar da carta que ela evolui (a que mais apanhou ganha mais com a Vida a mais)
  if (E.evolves(h)) return E.evoSq(g, who, h).sort((p, q) => E.hpLeft(g[who].field[p]) - E.hpLeft(g[who].field[q]))[0] ?? null;
  const home = E.homeSq(who), cor = E.cornerSq(who), free = home.filter(q => E.freeSq(g, q)), all = E.placeSq(g, who);
  if (!all.length) return null;
  if (E.isMis(h) && E.occupied(g[who]).some(i => E.isMis(g[who].field[i]))) return null;   // só 1 Missão na mesa
  if (E.isMis(h)) { const ter = g[who].hand.some(E.isTer), fc = cor.filter(q => E.freeSq(g, q));
    if (free.length < 2 || (ter && fc.length < 2)) return null;
    return fc.length ? fc[0] : null; }
  const foes = E.occupied(g[E.other(who)]), near = q => (foes.length ? Math.min(...foes.map(f => E.sqDist(q, f))) : 9);
  const fwd = all.filter(q => !home.includes(q) && near(q) >= 2).sort((p, q) => near(p) - near(q));
  if (fwd.length) return fwd[0];
  const mid = free.filter(q => !cor.includes(q));
  return (mid.length ? mid : free)[0] ?? null;
}
// em qual casa pôr o terreno: onde o efeito pega mais gente que ele ajuda (e menos gente que ele atrapalha);
// Posto avançado: onde abre mais casas livres fora da primeira fila. Deixa uma casa livre para quem está na mão
function tacTerSq(g, who, c) {
  const A = c.aura || {}, good = STATUS[A.st] && !STATUS[A.st].neg ? 1 : -1, home = E.homeSq(who);
  const fake = q => ({ sq: q, own: who, id: c.id });
  const score = A.st === 'base' ? q => Array.from({ length: E.TAC.cols * E.TAC.rows }, (_, i) => i).filter(i => !home.includes(i) && E.freeSq(g, i) && E.terIn(fake(q), i)).length
    : q => ['me', 'op'].reduce((v, w) => v + E.occupied(g[w]).filter(i => E.terIn(fake(q), i) && E.fighter(g[w].field[i])
      && !(A.who === 'own' && w !== who) && !(A.who === 'opp' && w === who)).length * (w === who ? good : -good), 0);
  const fc = E.terSq(g, who); if (!fc.length) return null;
  if (fc.length < 2 && g[who].hand.some(h => E.isChar(h) && !E.isMis(h)) && !E.placeSq(g, who).some(q => !home.includes(q))) return null;
  return fc.sort((p, q) => score(q) - score(p) || (E.cornerSq(who).includes(q) ? 1 : 0) - (E.cornerSq(who).includes(p) ? 1 : 0))[0];
}
/* o turno inteiro do robô, uma jogada de cada vez ({ a, args }): quem chama aplica a jogada em g antes de pedir a próxima.
   Não sorteia nada: com a mesma partida, joga sempre igual. A tela (aiPlayTac) e o servidor (supabase/function-handler.js, que refaz
   as partidas contra o computador) usam esta mesma função: se ela mudar, publique a função pvp-move de novo. */
function* tacTurn(g, who) {
  const s = g[who], on = () => g.phase === 'main' && g.cur === who;
  for (const mis of [false, true]) for (let i = s.hand.length - 1; i >= 0 && on(); i--) {
    const h = s.hand[i]; if (!h || !E.isChar(h) || E.isMis(h) !== mis || !E.canPlaceMore(g, who, h)) continue;
    if (mis && !s.field.some(x => x && E.fighter(x))) continue;
    const sq = tacPlaceSq(g, who, h); if (sq != null) yield { a: 'place', args: [i, sq] };
  }
  const ti = s.hand.findIndex(h => E.isTer(h) && aiTerrainOk(g, who, C(h))), tsq = ti >= 0 ? tacTerSq(g, who, C(s.hand[ti])) : null;
  if (on() && tsq != null && E.canPlay(g, who, ti)) yield { a: 'playTerrain', args: [ti, tsq] };
  for (let i = s.hand.length - 1, n = 0; i >= 0 && on() && n < 20; i--) {
    const h = s.hand[i]; if (!h || E.isChar(h) || E.isTer(h) || !E.canPlay(g, who, i)) continue;
    const pick = aiItem(g, who, C(h)); if (!pick) continue;
    yield { a: 'useItem', args: [i, ...pick] };
    i = s.hand.length; n++;
  }
  for (let k = 0; k < 10 && on() && E.tacBusy(g, who); k++) {
    const m = tacNextAct(g, who); if (!m) break;
    yield { a: m.a, args: m.args };
  }
  if (on()) yield { a: 'endTurn', args: [] };
}


// ===== supabase/bot-ai.js =====
/* ---------------- bots da Fila: o servidor joga o turno do bot (supabase/bots-2026-12.sql) ----------------
   Usa as decisões do robô do jogo (js/battle.js e js/battle-tac.js: tacCands, tacPlaceSq, tacTerSq, aiItem, aiTerrainOk).
   botTurn(g, who, diff) joga o turno inteiro no estado g e devolve as jogadas feitas ([{ who, a, args }]), na ordem,
   para a função gravar. A dificuldade muda:
   - err:    chance de, em cada ponto de ação, fazer uma jogada válida qualquer em vez da melhor
   - threat: quanto o perigo pesa na hora de andar (0 = não foge de nada)
   - items:  chance de usar um item ou Conto quando a IA acha que vale
   - look:   Especialista testa as melhores jogadas numa cópia da partida (jogando o resto do turno)
             e escolhe a que deixa a mesa melhor no fim do turno */
const BOT_DIFF = {
  'Iniciante':     { err: .4,  threat: 0,   items: .5,  look: 0 },
  'Intermediário': { err: .15, threat: .25, items: .85, look: 0 },
  'Avançado':      { err: 0,   threat: .45, items: 1,   look: 0 },
  'Especialista':  { err: 0,   threat: .45, items: 1,   look: 4 },
};
// todas as jogadas válidas com 1 ponto de ação (para os erros de propósito)
function botAnyActs(g, who) {
  const s = g[who], l = [];
  E.occupied(s).forEach(idx => {
    atksOf(E.card(s.field[idx])).forEach((_, ai) => { if (!E.canAttack(g, who, idx, ai)) return;
      (E.clickTargets(g, who, idx, ai) || [null]).forEach(t => l.push({ a: 'attack', args: [idx, ai, t] })); });
    E.moveTargets(g, who, idx).forEach(q => l.push({ a: 'move', args: [idx, q] }));
  });
  return l;
}
// como a mesa está para `who`: a Vida de quem está em campo (personagens que lutam valem mais), a dele menos a do adversário
function botEval(g, who) {
  if (g.phase === 'over') return g.winner === who ? 1e6 : g.winner ? -1e6 : 0;
  const side = w => E.occupied(g[w]).reduce((v, i) => { const x = g[w].field[i]; return v + E.hpLeft(x) + (E.isChar(x) && !E.isMis(x) ? 12 : 4); }, 0);
  return side(who) - side(E.other(who)) * 1.2;
}
const botLive = (g, who) => g.phase === 'main' && g.cur === who;
// o resto do turno do jeito simples (a melhor jogada a cada ponto de ação), numa cópia: para o Especialista comparar
function botFinish(g, who) {
  for (let k = 0; k < 10 && botLive(g, who); k++) { const m = tacNextAct(g, who); if (!m || !E[m.a](g, who, ...m.args).ok) break; }
  return botEval(g, who);
}
function botPick(g, who, D, rnd) {
  if (D.err && rnd() < D.err) { const l = botAnyActs(g, who); if (l.length) return l[Math.floor(rnd() * l.length)]; }
  const c = tacCands(g, who).filter(x => x.v > 0);
  if (!c.length) return null;
  if (!D.look || c.length < 2) return c[0];
  let best = null, bv = -Infinity;
  for (const m of c.slice(0, D.look)) {
    const t = JSON.parse(JSON.stringify(g));
    if (!E[m.a](t, who, ...m.args).ok) continue;
    const v = botFinish(t, who);
    if (v > bv) { bv = v; best = m; }
  }
  return best || c[0];
}
function botTurn(g, who, diff, rnd = Math.random) {
  const D = BOT_DIFF[diff] || BOT_DIFF['Intermediário'], s = g[who], out = [];
  const keep = TAC_AI.threat; TAC_AI.threat = D.threat;
  const play = (a, args) => { if (!botLive(g, who)) return false; const r = E[a](g, who, ...args); if (r.ok) out.push({ who, a, args }); return r.ok; };
  try {
    // 1. personagens (primeiro quem luta; Missões só com alguém lutando)
    for (const mis of [false, true]) for (let i = s.hand.length - 1; i >= 0; i--) {
      const h = s.hand[i]; if (!h || !E.isChar(h) || E.isMis(h) !== mis || !E.canPlaceMore(g, who, h)) continue;
      if (mis && !s.field.some(x => x && E.isChar(x) && !E.isMis(x))) continue;
      const q = tacPlaceSq(g, who, h); if (q != null) play('place', [i, q]);
    }
    // 2. terreno
    const ti = s.hand.findIndex(h => E.isTer(h) && aiTerrainOk(g, who, E.card(h))), tq = ti >= 0 ? tacTerSq(g, who, E.card(s.hand[ti])) : null;
    if (tq != null && E.canPlay(g, who, ti) && rnd() < D.items) play('playTerrain', [ti, tq]);
    // 3. itens e Contos
    for (let i = s.hand.length - 1, n = 0; i >= 0 && botLive(g, who) && n < 20; i--) {
      const h = s.hand[i]; if (!h || E.isChar(h) || E.isTer(h) || !E.canPlay(g, who, i)) continue;
      const pk = aiItem(g, who, E.card(h)); if (!pk || rnd() >= D.items) continue;
      if (play('useItem', [i, ...pk])) { i = s.hand.length; n++; }
    }
    // 4. habilidades e andar, um ponto de ação de cada vez
    for (let k = 0; k < 12 && botLive(g, who) && E.tacBusy(g, who); k++) {
      const m = botPick(g, who, D, rnd); if (!m || !play(m.a, m.args)) break;
    }
    if (botLive(g, who)) play('endTurn', []);
  } finally { TAC_AI.threat = keep; }
  return out;
}


// ===== supabase/function-handler.js =====
/* ---------------- servidor: conferir e registrar uma jogada de partida online ----------------
   Recebe de um jogador logado:
   - { match_id, move: { who, a, args } }: uma jogada dele; ou
   - { match_id, timeout: true }: "o tempo acabou" (qualquer um dos dois pode avisar; o servidor confere o relógio).
   - { solo, moves: [{ a, args }] }: fim de uma partida contra o computador (só as jogadas do jogador, ver soloDone).
   Refaz a partida inteira com o mesmo motor do jogo (mesma semente e jogadas já registradas),
   confere se a jogada é válida e só então grava. Guarda também quem precisa agir agora e quando o turno
   começou (relógio de RULES.turnSeconds). Quando a partida acaba, marca o vencedor e dá a EXP dos dois. */
const MOVES_OK = ['place', 'playTerrain', 'useItem', 'attack', 'move', 'sacrifice', 'endTurn', 'concede'];   // sacrifice = Missão de sacrifício   // move = andar 1 casa (modo Tático)
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
var CARD = {};
E.setCards(id => CARD[id]);

// cartas: as originais (BASE_CARDS, cards-core) + as publicadas que estão nestes baralhos (inclusive originais editadas).
// Quem chama põe o resultado em CARD sem nenhum await até terminar de usar o motor: outro pedido pode trocar o CARD no meio.
async function loadCards(admin, ids) {
  const cards = { ...BASE_CARDS };
  if (ids.length) {
    const { data: rows, error } = await admin.from('cards').select('id, def').in('id', [...new Set(ids)]).not('def', 'is', null);
    if (error) throw new Error('A função não conseguiu ler as cartas: ' + error.message);
    (rows || []).forEach(r => { const d = normalizeDef(JSON.parse(JSON.stringify(r.def))); d.id = r.id; cards[r.id] = customToCard(d); });
  }
  return cards;
}

/* fim de uma partida contra o computador (supabase/batalha-servidor-2026-12.sql): refaz a partida com a semente e os baralhos
   guardados no começo. O jogador manda só as jogadas dele; as do oponente são decididas aqui, pelo mesmo robô da tela (tacTurn). */
const SOLO_MAX = 3000;
function soloPlay(b, moves) {
  const g = E.create({ seed: Number(b.seed), mode: 'tatico', me: { name: '', ids: b.deck }, op: { name: '', ids: b.op_deck } });
  const robot = () => { if (g.phase === 'main' && g.cur === 'op') for (const m of tacTurn(g, 'op')) E[m.a](g, 'op', ...m.args); };
  for (const m of moves) {
    if (m.a === 'concede') return { win: false };      // desistir vale a qualquer hora, até no turno do oponente
    robot();
    if (g.phase === 'over' || !E[m.a](g, 'me', ...(m.args || [])).ok) return null;
  }
  robot();
  return g.phase === 'over' ? { win: g.winner === 'me' } : null;
}
async function soloDone(admin, uid, id, moves) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id)) || !Array.isArray(moves) || moves.length > SOLO_MAX
    || moves.some(m => !m || !(m.a === 'timeout' || MOVES_OK.includes(m.a)) || !Array.isArray(m.args || []) || JSON.stringify(m).length > 500))
    return reply({ error: 'jogada_invalida', why: 'Jogada desconhecida' }, 400);
  const { data: b, error } = await admin.from('solo_battles').select('*').eq('id', id).eq('user_id', uid).maybeSingle();
  if (error) return reply({ error: 'servidor', why: error.message }, 500);
  if (!b) return reply({ error: 'batalha_trocada' }, 409);
  let win = !!(b.result && b.result.win);
  if (!b.result) {
    const cards = await loadCards(admin, [...b.deck, ...b.op_deck]);
    CARD = cards;
    let r = null; try { r = soloPlay(b, moves); } catch (e) { r = null; }
    if (!r) return reply({ error: 'batalha_nao_confere' }, 422);
    win = r.win;
  }
  const { data, error: dErr } = await admin.rpc('battle_done', { p_user: uid, p_id: id, p_win: win });
  if (dErr) { const k = (/batalha_\w+|tempo_esgotado/.exec(dErr.message) || [])[0]; return reply(k ? { error: k } : { error: 'servidor', why: dErr.message }, k ? 409 : 500); }
  return reply(data);
}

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
  if (body && body.solo) return soloDone(admin, uid, body.solo, body.moves);
  const { match_id, move, timeout, bot } = body || {};   // bot = só "jogue o turno do bot" (partida contra bot que começa pelo bot)
  if (!match_id || (!timeout && !bot && (!move || !MOVES_OK.includes(move.a) || !Array.isArray(move.args || []) || JSON.stringify(move).length > 2000)))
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
  const botSide = m.bot_diff ? 'op' : null;   // contra bot: o jogador é sempre p1 ('me') e o bot é 'op'
  if (bot && !botSide) return reply({ error: 'jogada_invalida', why: 'Esta partida não tem bot' }, 400);
  if (!timeout && !bot && move.who !== side) return reply({ error: 'lado_errado' }, 403);

  // refaz a partida com as jogadas já registradas
  const { data: done, error: mvErr } = await admin.from('match_moves').select('n, move').eq('match_id', match_id).order('n');
  if (mvErr) return reply({ error: 'servidor', why: mvErr.message }, 500);
  const cards = await loadCards(admin, [...(m.p1_deck || []), ...(m.p2_deck || [])]);
  CARD = cards;   // daqui até gravar, nenhum await (ver loadCards)
  const g = E.create({ seed: Number(m.seed), mode: 'tatico',   // toda partida é no tabuleiro (modo Tático)
    me: { name: m.p1_name, ids: m.p1_deck || [] }, op: { name: m.p2_name, ids: m.p2_deck || [] } });
  for (const r of done || []) {
    const x = E[r.move.a] ? E[r.move.a](g, r.move.who, ...(r.move.args || [])) : { ok: false };
    if (!x.ok) {
      // a partida começou com regras antigas e não dá mais para refazer: só dá para desistir dela
      if (!timeout && move && move.a === 'concede') {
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
      break;                                   // só quem está na vez
    }
    if (!toSave.length) return reply({ error: 'cedo', wait: 1 }, 409);
  } else if (!bot) {
    const res = E[move.a](g, side, ...(move.args || []));
    if (!res.ok) return reply({ error: 'jogada_invalida', why: res.why }, 422);
    toSave.push({ who: side, a: move.a, args: move.args || [] });
    turnChanged = res.events.some(e => e.t === 'turn' || e.t === 'first');
  }

  // contra bot: se agora é a vez dele, o servidor joga o turno inteiro dele (supabase/bot-ai.js)
  if (botSide && g.phase !== 'over' && E.waitingFor(g).includes(botSide)) {
    for (const mv of botTurn(g, botSide, m.bot_diff)) toSave.push(mv);
    turnChanged = true;
  }
  if (bot && !toSave.length) return reply({ n: (done || []).length - 1, over: g.phase === 'over' });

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

