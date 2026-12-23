/* Teste do modo Tático em js/engine.js (tabuleiro 4 × 5, 3 pontos de ação, cartas de costas, terrenos na primeira fila).
   Rode com:  node tests/tatico-test.js
   Casas: número = fila × 4 + coluna. A primeira fila de 'me' é a de baixo (16 a 19); a de 'op', a de cima (0 a 3);
   a fila do meio (8 a 11) é neutra. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON };
vm.createContext(ctx);
const load = f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f });
load('js/data.js'); load('tests/test-cards.js'); load('js/cards-core.js');
vm.runInContext('var CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));', ctx);
load('js/engine.js');
const { E, CARD, buildDeck, normalizeDef, customToCard } = vm.runInContext('({ E, CARD, buildDeck, normalizeDef, customToCard })', ctx);
E.setCards(id => CARD[id]);
const fails = [];
const ok = (name, cond, info) => { if (!cond) fails.push(name + (info !== undefined ? ' ' + JSON.stringify(info) : '')); };

/* ---------------- cartas de teste ---------------- */
const atk = (o = {}) => ({ name: 'Golpe', lvl: 1, pa: 1, dmg: 10, area: 'single', fx: {}, support: false, range: 'melee', ...o });
const ch = (id, attacks, o = {}) => (CARD[id] = { id, kind: 'criatura', name: id, type: 'fogo', race: '', cls: '', hp: 60, passives: [], rarity: 1, attacks, ...o });
ch('__perto', [atk({ name: 'Soco' }), atk({ name: 'Chute', dmg: 5 })]);                  // corpo a corpo, duas habilidades
ch('__longe', [atk({ name: 'Flecha', range: 'ranged' })]);                                 // distância (3 casas)
ch('__meio', [atk({ name: 'Lança', range: 'mid' })]);                                      // meia distância (2 casas)
ch('__fila', [atk({ name: 'Rajada', area: 'line', range: 'ranged' })]);
ch('__linha', [atk({ name: 'Onda', area: 'front', range: 'ranged' })]);
ch('__empurra', [atk({ name: 'Empurrão', fx: { act: ['empurrar', 0, 1] } })]);
ch('__cura', [atk({ name: 'Cura', support: true, dmg: 0, fx: { mend: 10 } })]);
ch('__forte', [atk()], { passives: [{ k: 'couraca', n: 4 }] });                           // Couraça 4: recebe −4 de dano
ch('__alvo', [atk({ dmg: 0, name: 'Nada' })], { hp: 30 });
CARD.__mis = customToCard(normalizeDef({ id: '__mis', kind: 'historia', hist: { sub: 'missao', mis: { k: 'derrotar', n: 9 }, rew: [{ k: 'forca', n: 2 }] }, look: { cardTitle: 'Missão', hp: '20' }, abil: [] }));
CARD.__ter = { id: '__ter', kind: 'terreno', name: 'Mapa', hp: 20, aura: { st: 'escudo', who: 'own', n: 6 }, text: '' };
for (const ar of ['r2', 'col', 'row']) CARD['__ter_' + ar] = { id: '__ter_' + ar, kind: 'terreno', name: 'Mapa ' + ar, hp: 20, aura: { st: 'escudo', who: 'own', n: 6, area: ar }, text: '' };
CARD.__base = customToCard(normalizeDef({ id: '__base', kind: 'terreno', ter: { st: 'base', area: 'r1' }, look: { cardTitle: 'Acampamento', hp: '20' }, abil: [] }));
CARD.__pot = customToCard(normalizeDef({ id: '__pot', kind: 'item', effect: 'heal', effN: 20, look: { cardTitle: 'Poção' }, abil: [] }));

/* ---------------- mesa montada à mão ---------------- */
function setup(seed = 7) {
  const g = E.create({ seed, mode: 'tatico', me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } });
  g.me.field.fill(null); g.op.field.fill(null); g.me.hand = []; g.op.hand = [];
  g.cur = 'me'; g.phase = 'main'; g.turn = 6; g.me.ap = g.op.ap = E.TAC.ap;
  const put = (w, id, sq) => (g[w].field[sq] = { uid: g.uid++, id, dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 });
  const hand = (w, id) => { g[w].hand.push({ uid: g.uid++, id, dmg: 0, st: {}, sv: {}, cd: {}, used: [] }); return g[w].hand.length - 1; };
  return { g, put, hand };
}
const ai = (g, w, sq, name) => (E.card(g[w].field[sq]).attacks || []).findIndex(a => a.name === name);

// a partida nova
{ const g = E.create({ seed: 2, mode: 'tatico', me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } });
  ok('cria: tabuleiro de 20 casas', g.me.field.length === 20 && g.op.field.length === 20 && E.isTac(g));
  ok('cria: 3 pontos de ação para quem começa', E.TAC.ap === 3 && g[g.first].ap === 3, g[g.first].ap);
  const n = E.create({ seed: 2, me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } });
  ok('modo de hoje: 6 espaços', n.me.field.length === 6 && !E.isTac(n)); }

// colocar: só na primeira fila, de costas, sem gastar a ação de ninguém
{ const { g, hand } = setup();
  const i = hand('me', '__perto');
  ok('colocar: fora da primeira fila não', !E.place(g, 'me', i, 12).ok);
  ok('colocar: na fila do meio não', !E.place(g, 'me', i, 9).ok);
  const r = E.place(g, 'me', i, 17); ok('colocar: na primeira fila', r.ok, r.why);
  const x = g.me.field[17];
  ok('colocar: entra de costas', x && x.down === true);
  ok('colocar: não passa a vez', g.cur === 'me', g.cur);
  ok('de costas: não anda', !E.move(g, 'me', 17, 13).ok && !E.moveTargets(g, 'me', 17).length);
  ok('de costas: não age', !E.canAnyAttack(g, 'me', 17));
  const j = hand('op', '__perto'); g.cur = 'op';
  ok('colocar (op): na primeira fila dele', E.place(g, 'op', j, 2).ok && g.op.field[2]);
  ok('colocar: casa ocupada não', !E.place(g, 'me', hand('me', '__perto'), 17).ok); }

// de costas: nada conta (passivas e equipamentos), mas pode ser atacada
{ const { g, put } = setup();
  const a = put('me', '__perto', 9), d = put('op', '__forte', 5); d.down = true;
  const r = E.attack(g, 'me', 9, ai(g, 'me', 9, 'Soco'), 5);
  ok('de costas: pode ser atacada', r.ok, r.why);
  ok('de costas: a Couraça não conta', d.dmg === 10, d.dmg);
  d.down = false; d.dmg = 0; g.cur = 'me'; g.me.ap = 3; a.used = []; a.cd = {};
  E.attack(g, 'me', 9, ai(g, 'me', 9, 'Soco'), 5);
  ok('desvirada: a Couraça conta', d.dmg === 6, d.dmg); }

// desvira no próximo turno do dono
{ const { g, put } = setup();
  put('me', '__perto', 9).down = true; put('op', '__perto', 1);
  E.endTurn(g, 'me');
  ok('desvira: ainda de costas no turno do adversário', g.me.field[9].down === true);
  E.endTurn(g, 'op');
  ok('desvira: no seu turno seguinte', g.me.field[9].down === false && E.tacLeft(g.me, g.me.field[9]), [g.me.field[9].down, g.me.ap]);
  ok('desvira: e só então age', E.moveTargets(g, 'me', 9).length > 0); }
// de costas: não age (nem com pontos sobrando)
{ const { g, put } = setup();
  put('me', '__perto', 13).down = true; put('op', '__alvo', 9);
  ok('de costas: não ataca', /costas/.test(E.whyNot(g, 'me', 13, 0)), E.whyNot(g, 'me', 13, 0)); }

// andar: 1 casa nas 8 direções, custa 1 ponto de ação; bloqueio e borda
{ const { g, put } = setup();
  put('me', '__perto', 13); put('op', '__perto', 0); put('me', '__perto', 12);
  const tg = E.moveTargets(g, 'me', 13).sort((a, b) => a - b);
  ok('andar: 1 casa em volta, menos as ocupadas', JSON.stringify(tg) === JSON.stringify([8, 9, 10, 14, 16, 17, 18]), tg);
  ok('andar: diagonal', E.move(g, 'me', 13, 8).ok && g.me.field[8] && !g.me.field[13]);
  ok('andar: gasta 1 ponto', g.me.ap === 2 && g.cur === 'me', [g.me.ap, g.cur]);
  put('op', '__perto', 4);
  ok('andar: não entra na casa de outro personagem', !E.move(g, 'me', 8, 4).ok);
  ok('andar: fora do tabuleiro não', !E.move(g, 'me', 12, 11).ok);   // 12 é a coluna 0; 11 é a coluna 3 da fila de cima
  ok('andar: 2 casas de uma vez não', !E.move(g, 'me', 8, 14).ok);
  ok('andar: o mesmo personagem anda de novo', E.move(g, 'me', 8, 9).ok && g.me.ap === 1 && g.cur === 'me', [g.me.ap, g.cur]);
  E.move(g, 'me', 12, 16);
  ok('andar: sem pontos, a vez passa', g.cur === 'op', g.cur); }

// o Movimento antigo (19/12/2026, 'realeza' etc.) vira pé 1: anda só 1 casa
CARD.__m_velho = { ...CARD.__perto, id: '__m_velho', mov: 'realeza' };
{ const { g, put } = setup(); put('me', '__m_velho', 9);
  ok('carta com Movimento antigo anda só 1 casa', E.moveTargets(g, 'me', 9).length === 8, E.moveTargets(g, 'me', 9)); }

// pé: até mov casas numa ação, com curva, sem passar por cima de ninguém; custa 1 ponto de ação
CARD.__pe3 = { ...CARD.__perto, id: '__pe3', mov: 3 };
{ const { g, put } = setup(); put('me', '__pe3', 16);
  const tg = E.moveTargets(g, 'me', 16);
  ok('pé 3: chega a 3 casas', tg.includes(4) && tg.includes(7) && !tg.includes(0), tg.sort((a, b) => a - b));
  ok('pé 3: anda 3 casas por 1 ponto', E.move(g, 'me', 16, 4).ok && g.me.ap === 2, g.me.ap); }
{ const { g, put } = setup(); put('me', '__pe3', 16); put('me', '__perto', 12); put('me', '__perto', 13); put('me', '__perto', 17);
  ok('pé 3: cercado não passa por cima', E.moveTargets(g, 'me', 16).length === 0, E.moveTargets(g, 'me', 16)); }
{ const { g, put } = setup(); put('me', '__pe3', 16); put('me', '__perto', 12); put('me', '__perto', 13);
  const tg = E.moveTargets(g, 'me', 16);
  ok('pé 3: faz a curva por onde está livre', tg.includes(9) && tg.includes(14) && !tg.includes(8), tg.sort((a, b) => a - b)); }

// estrelas: a de 2 estrelas entra no lugar da de 1 que ela evolui, com o dano que ela tinha
CARD.__e1 = { ...CARD.__alvo, id: '__e1', name: 'Broto', star: 1 };
CARD.__e2 = { ...CARD.__perto, id: '__e2', name: 'Muda', hp: 40, star: 2, evo: '__e1' };
CARD.__e3 = { ...CARD.__perto, id: '__e3', name: 'Árvore', hp: 50, star: 3, evo: '__e2' };
{ const { g, put, hand } = setup();
  const i2 = hand('me', '__e2');
  ok('evoluir: sem a de 1 estrela em campo não joga', !E.canPlay(g, 'me', i2) && !E.place(g, 'me', i2, 17).ok);
  put('me', '__e1', 17); g.me.field[17].dmg = 10; g.me.field[17].st = { veneno: 2 }; g.me.field[17].down = true;
  ok('evoluir: de costas ainda não', !E.canPlay(g, 'me', i2));
  delete g.me.field[17].down;
  ok('evoluir: casa livre não', !E.place(g, 'me', i2, 18).ok);
  ok('evoluir: só na casa dela', JSON.stringify(E.placeFor(g, 'me', g.me.hand[i2])) === '[17]', E.placeFor(g, 'me', g.me.hand[i2]));
  const ap = g.me.ap, r = E.place(g, 'me', i2, 17), x = g.me.field[17];
  ok('evoluir: entra no lugar', r.ok && x && x.id === '__e2', r.why);
  ok('evoluir: o dano continua', x && x.dmg === 10 && E.hpLeft(x) === 30, x && E.hpLeft(x));
  ok('evoluir: os estados continuam', x && x.st.veneno === 2);
  ok('evoluir: não entra de costas e não gasta ponto', x && !x.down && g.me.ap === ap);
  ok('evoluir: a de 1 estrela vai para o descarte', g.me.discard.some(y => y.id === '__e1' && y.dmg === 0));
  const i3 = hand('me', '__e3');
  ok('3 estrelas: entra no lugar da de 2', E.place(g, 'me', i3, 17).ok && g.me.field[17].id === '__e3' && E.hpLeft(g.me.field[17]) === 40); }
{ const { g, put, hand } = setup(); g.turn = 1;
  put('me', '__perto', 16); put('me', '__e1', 17);
  const i2 = hand('me', '__e2');
  ok('evoluir: não depende do limite de campo', E.place(g, 'me', i2, 17).ok); }
{ const { g, put, hand } = setup(); put('me', '__perto', 17);
  const i2 = hand('me', '__e2');
  ok('evoluir: outra carta de 1 estrela não serve', !E.place(g, 'me', i2, 17).ok); }

// Missões não andam; terreno bloqueia
{ const { g, put, hand } = setup();
  put('me', '__mis', 17); put('me', '__perto', 12);
  ok('Missão: não anda', !E.move(g, 'me', 17, 13).ok);
  const r = E.playTerrain(g, 'me', hand('me', '__ter'), 16);
  ok('terreno: na primeira fila', r.ok, r.why);
  ok('terreno: não gasta ponto', g.me.ap === 3 && g.cur === 'me');
  ok('terreno: bloqueia a casa', !E.freeSq(g, 16) && !E.moveTargets(g, 'me', 12).includes(16), E.moveTargets(g, 'me', 12));
  ok('terreno: fora da primeira fila não', !E.playTerrain(g, 'me', hand('me', '__ter'), 13).ok);
  ok('terreno: na fila do adversário não', !E.playTerrain(g, 'me', hand('me', '__ter'), 0).ok);
  ok('terreno: só 1 por jogador', !E.playTerrain(g, 'me', hand('me', '__ter'), 18).ok && E.terSq(g, 'me').length === 0);
  g.cur = 'op'; ok('terreno: o adversário pode ter o dele', E.playTerrain(g, 'op', hand('op', '__ter'), 1).ok); g.cur = 'me'; }
{ const { g, hand } = setup();
  const r = E.playTerrain(g, 'me', hand('me', '__ter'), 18);
  ok('terreno: no meio da primeira fila também', r.ok, r.why); }

// só 1 Missão de cada jogador na mesa
{ const { g, put, hand } = setup();
  put('me', '__mis', 16);
  const hi = hand('me', '__mis');
  ok('Missão: só 1 na mesa', !E.canPlay(g, 'me', hi) && !E.place(g, 'me', hi, 18).ok);
  ok('Missão: personagem continua entrando', E.place(g, 'me', hand('me', '__perto'), 18).ok); }

// área do efeito do terreno: até 2 casas, a fila (coluna) e a linha
{ const { g, put, hand } = setup();
  const a = put('me', '__perto', 9), b = put('me', '__perto', 6), c = put('me', '__perto', 19);
  E.playTerrain(g, 'me', hand('me', '__ter_r2'), 17);
  ok('área até 2 casas: pega a 2 casas', !!a.st.escudo && !!c.st.escudo, [a.st, c.st]);
  ok('área até 2 casas: não pega a 3', !b.st.escudo, b.st); }
{ const { g, put, hand } = setup();
  const a = put('me', '__perto', 1), b = put('me', '__perto', 18);
  E.playTerrain(g, 'me', hand('me', '__ter_col'), 17);
  ok('área fila: a coluna inteira, até o outro lado', !!a.st.escudo && !b.st.escudo, [a.st, b.st]); }
{ const { g, put, hand } = setup();
  const a = put('me', '__perto', 19), b = put('me', '__perto', 12);
  E.playTerrain(g, 'me', hand('me', '__ter_row'), 16);
  ok('área linha: a linha inteira e só ela', !!a.st.escudo && !b.st.escudo, [a.st, b.st]); }

// Posto avançado: coloca personagens nas casas livres da área dele
{ const { g, put, hand } = setup();
  ok('Posto avançado: o texto', /colocar personagens e Missões nas casas livres vizinhas/.test(E.card({ id: '__base' }).text), E.card({ id: '__base' }).text);
  E.playTerrain(g, 'me', hand('me', '__base'), 17);
  const ps = E.placeSq(g, 'me');
  ok('Posto avançado: abre as casas vizinhas', [12, 13, 14].every(q => ps.includes(q)) && !ps.includes(9), ps);
  const r = E.place(g, 'me', hand('me', '__perto'), 13);
  ok('Posto avançado: coloca na casa da frente', r.ok && g.me.field[13] && g.me.field[13].down, r.why);
  ok('sem Posto: fora da primeira fila não', !E.place(g, 'me', hand('me', '__perto'), 9).ok);
  g.cur = 'op'; ok('Posto do adversário não serve para mim', !E.placeSq(g, 'op').includes(13) && !E.placeSq(g, 'op').some(q => E.sqR(q) === 3)); }

// efeito do terreno só nas casas vizinhas
{ const { g, put, hand } = setup();
  const perto = put('me', '__perto', 12), longe = put('me', '__perto', 14);
  E.playTerrain(g, 'me', hand('me', '__ter'), 16);
  ok('terreno: vale na casa vizinha', !!perto.st.escudo, perto.st);
  ok('terreno: não vale longe', !longe.st.escudo, longe.st);
  E.move(g, 'me', 12, 8);
  ok('terreno: quem se afasta perde o efeito', !perto.st.escudo, perto.st); }

// terreno pode ser atacado e, sem Vida, vai para o descarte de quem jogou
{ const { g, put, hand } = setup();
  g.cur = 'op'; E.playTerrain(g, 'op', hand('op', '__ter'), 3); g.cur = 'me';
  put('me', '__longe', 15); put('op', '__alvo', 1);
  const ter = E.terAt(g, 3);
  ok('terreno: é alvo de alvo único', (E.clickTargets(g, 'me', 15, 0) || []).includes(3), E.clickTargets(g, 'me', 15, 0));
  ter.dmg = 15; const r = E.attack(g, 'me', 15, 0, 3);
  ok('terreno: sem Vida sai', r.ok && !E.terAt(g, 3) && g.op.discard.some(x => x.id === '__ter'), r.why); }

// alcance em casas (a diagonal conta 1)
{ const { g, put } = setup();
  put('me', '__perto', 13); put('op', '__alvo', 8); put('op', '__alvo', 6);
  const ct = E.clickTargets(g, 'me', 13, 0);
  ok('alcance: corpo a corpo acerta a diagonal', ct.includes(8), ct);
  ok('alcance: corpo a corpo não acerta a 2 casas', !ct.includes(6), ct);
  put('me', '__meio', 17); put('me', '__longe', 19);
  // de 17 (fila 4, coluna 1): a casa 8 (fila 2, coluna 0) fica a 2 casas; a 6 (fila 1, coluna 2), a 3
  ok('alcance: meia distância acerta a 2 casas', E.clickTargets(g, 'me', 17, 0).includes(8), E.clickTargets(g, 'me', 17, 0));
  ok('alcance: meia distância não acerta a 3', !E.clickTargets(g, 'me', 17, 0).includes(6), E.clickTargets(g, 'me', 17, 0));
  put('op', '__alvo', 1);   // de 19 (fila 4, coluna 3): a 6 fica a 3 casas; a 1 (fila 0, coluna 1), a 4
  ok('alcance: distância acerta a 3 casas', E.clickTargets(g, 'me', 19, 0).includes(6), E.clickTargets(g, 'me', 19, 0));
  ok('alcance: distância não acerta a 4', !E.clickTargets(g, 'me', 19, 0).includes(1), E.clickTargets(g, 'me', 19, 0)); }

// pontos de ação: 3 por turno para andar, atacar, curar e usar bônus; um personagem pode gastar todos, cada habilidade uma vez por turno
{ const { g, put } = setup();
  put('me', '__perto', 13); put('me', '__perto', 17); put('op', '__alvo', 9);
  const r1 = E.attack(g, 'me', 13, ai(g, 'me', 13, 'Soco'), 9);
  ok('atacar: gasta 1 ponto e não passa a vez', r1.ok && g.me.ap === 2 && g.cur === 'me', [r1.why, g.me.ap, g.cur]);
  ok('atacar: a mesma habilidade de novo não', E.whyNot(g, 'me', 13, ai(g, 'me', 13, 'Soco')) === 'Já usada neste turno', E.whyNot(g, 'me', 13, ai(g, 'me', 13, 'Soco')));
  ok('atacar: outra habilidade do mesmo personagem sim', E.attack(g, 'me', 13, ai(g, 'me', 13, 'Chute'), 9).ok && g.me.ap === 1, g.me.ap);
  ok('depois de atacar ainda anda', E.move(g, 'me', 13, 14).ok);
  ok('sem pontos: a vez passa', g.cur === 'op' && E.whyNot(g, 'me', 14, 0) !== '', g.cur);
  E.endTurn(g, 'op');
  ok('no turno seguinte: 3 pontos de novo', g.me.ap === 3 && E.canAnyAttack(g, 'me', 14), g.me.ap); }
// Ação extra: +1 ponto de ação
{ const { g, put } = setup();
  ch('__pressa', [atk({ name: 'Pressa', area: 'none', dmg: 0, fx: { act: ['energiaSi', 0, 1] } })]);
  put('me', '__pressa', 13); put('op', '__alvo', 1); g.me.ap = 1;
  const r = E.attack(g, 'me', 13, 0);
  ok('Ação extra: devolve o ponto', r.ok && g.me.ap === 1 && g.cur === 'me', [r.why, g.me.ap, g.cur]); }

// suporte também custa 1 ponto; itens não custam
{ const { g, put, hand } = setup();
  const x = put('me', '__cura', 13); x.dmg = 20; put('me', '__perto', 17);
  const ri = E.useItem(g, 'me', hand('me', '__pot'), 13);
  ok('item: não gasta ponto', ri.ok && g.me.ap === 3 && x.dmg === 0, [ri.why, g.me.ap, x.dmg]);
  x.dmg = 20;
  const r = E.attack(g, 'me', 13, 0, 13);
  ok('suporte: gasta 1 ponto', r.ok && g.me.ap === 2 && x.dmg === 10 && g.cur === 'me', [r.why, g.me.ap, x.dmg, g.cur]); }

// áreas: linha de frente (o alvo e quem está à esquerda e à direita) e fila (todos no caminho até o alvo)
{ const { g, put } = setup();
  put('me', '__linha', 17); const d1 = put('op', '__alvo', 9), d2 = put('op', '__alvo', 8), d3 = put('op', '__alvo', 10), d4 = put('op', '__alvo', 11), d5 = put('op', '__alvo', 5);
  E.attack(g, 'me', 17, 0, 9);
  ok('linha de frente: o alvo e quem está à esquerda e à direita', d1.dmg === 10 && d2.dmg === 10 && d3.dmg === 10 && d4.dmg === 0 && d5.dmg === 0, [d1.dmg, d2.dmg, d3.dmg, d4.dmg, d5.dmg]); }
{ const { g, put } = setup();   // em reta: 17 → 13 → 9 → 5
  put('me', '__fila', 17); const d1 = put('op', '__alvo', 13), d2 = put('op', '__alvo', 9), d3 = put('op', '__alvo', 5), d4 = put('op', '__alvo', 1), d5 = put('op', '__alvo', 10);
  E.attack(g, 'me', 17, 0, 5);
  ok('fila: todos no caminho até o alvo, e só até ele', d1.dmg === 10 && d2.dmg === 10 && d3.dmg === 10 && d4.dmg === 0 && d5.dmg === 0, [d1.dmg, d2.dmg, d3.dmg, d4.dmg, d5.dmg]); }
{ const { g, put } = setup();   // na diagonal: 16 → 13 → 10 → 7
  put('me', '__fila', 16); const d1 = put('op', '__alvo', 13), d2 = put('op', '__alvo', 10), d3 = put('op', '__alvo', 7), d4 = put('op', '__alvo', 9);
  E.attack(g, 'me', 16, 0, 7);
  ok('fila: na diagonal também', d1.dmg === 10 && d2.dmg === 10 && d3.dmg === 10 && d4.dmg === 0, [d1.dmg, d2.dmg, d3.dmg, d4.dmg]); }

{ const { g, put } = setup();   // todos: o alvo (9) e as 8 casas em volta; só o alvo precisa estar ao alcance (4 está a 3 casas de quem usa e é atingido)
  CARD.__todos = { ...CARD.__fila, id: '__todos', attacks: [{ ...CARD.__fila.attacks[0], name: 'Explosão', area: 'all', range: 'mid' }] };
  put('me', '__todos', 17); const d1 = put('op', '__alvo', 9), d2 = put('op', '__alvo', 4), d3 = put('op', '__alvo', 14), d4 = put('op', '__alvo', 11), d5 = put('op', '__alvo', 1);
  const ct = E.clickTargets(g, 'me', 17, 0); E.attack(g, 'me', 17, 0, 9);
  ok('todos: pede o alvo ao alcance', Array.isArray(ct) && ct.includes(9) && !ct.includes(1), ct);
  ok('todos: o alvo e as 8 casas em volta, mesmo fora do alcance', d1.dmg === 10 && d2.dmg === 10 && d3.dmg === 10 && d4.dmg === 0 && d5.dmg === 0, [d1.dmg, d2.dmg, d3.dmg, d4.dmg, d5.dmg]); }

// item de fila: escolhe o alvo e atinge também quem está entre você e ele, na coluna do alvo
{ const { g, put, hand } = setup();
  CARD.__bomba = customToCard(normalizeDef({ id: '__bomba', kind: 'item', use: { kind: 'attack', area: 'line', dmg: 8, fxs: [] }, look: { cardTitle: 'Bomba' }, abil: [] }));
  put('me', '__perto', 17); const d1 = put('op', '__alvo', 5), d2 = put('op', '__alvo', 9), d3 = put('op', '__alvo', 6), d4 = put('op', '__alvo', 1);
  const hi = hand('me', '__bomba'), tt = E.itemTargets(g, 'me', E.card(g.me.hand[hi]));
  const r = E.useItem(g, 'me', hi, 5);
  ok('item de fila: pede o alvo', Array.isArray(tt) && tt.includes(5), tt);
  ok('item de fila: o alvo e quem está entre você e ele', r.ok && d1.dmg > 0 && d2.dmg > 0 && d3.dmg === 0 && d4.dmg === 0, [r.why, d1.dmg, d2.dmg, d3.dmg, d4.dmg]); }

// empurrar: 1 casa para longe de quem usou
{ const { g, put } = setup();
  put('me', '__empurra', 13); const d = put('op', '__alvo', 9);
  E.attack(g, 'me', 13, 0, 9);
  ok('empurrar: 1 casa para longe', g.op.field[5] === d && !g.op.field[9], g.op.field.map((x, i) => x ? i : -1).filter(i => i >= 0));
  // com a casa de trás ocupada, o empurrado não sai do lugar
  g.cur = 'me'; g.me.ap = 3; g.me.field[13].used = []; g.me.field[13].cd = {}; const d2 = put('op', '__alvo', 9);
  E.attack(g, 'me', 13, 0, 9);
  ok('empurrar: casa ocupada, não sai do lugar', g.op.field[9] === d2); }

// vitória: o adversário sem cartas na mesa
{ const { g, put } = setup();
  put('me', '__perto', 13); const d = put('op', '__alvo', 9); d.dmg = 25;
  E.attack(g, 'me', 13, 0, 9);
  ok('vitória: sem cartas na mesa', g.phase === 'over' && g.winner === 'me', [g.phase, g.winner]); }

// tempo esgotado com o campo vazio: coloca uma carta na primeira fila de quem joga (dos dois lados)
for (const w of ['me', 'op']) { const g = E.create({ seed: 31, mode: 'tatico', me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } });
  if (g.cur !== w) { E.timeout(g, g.cur); }
  const r = E.timeout(g, w);
  ok('tempo esgotado: coloca na primeira fila (' + w + ')', r.ok && g.phase === 'main' && E.occupied(g[w]).every(i => E.homeSq(w).includes(i)) && E.occupied(g[w]).length === 1, [r.why, g.phase, E.occupied(g[w])]); }

// turno 99: empate
{ const { g, put } = setup();
  put('me', '__perto', 17); put('op', '__perto', 1);
  g.turn = 98; E.endTurn(g, 'me');
  ok('turno 99: empate', g.phase === 'over' && g.winner === null, [g.phase, g.winner, g.turn]); }

// limite de personagens em campo continua: o número do turno
{ const { g, hand } = setup();
  g.turn = 1; E.place(g, 'me', hand('me', '__perto'), 16);
  ok('limite: 1 no turno 1', !E.place(g, 'me', hand('me', '__perto'), 17).ok); }
// quem começa: turnos 1, 3, 5, 7 com limite 1, 3, 5, 6; o outro: turnos 2, 4, 6 com 2, 4, 6
{ const { g } = setup();
  const lim = [1, 2, 3, 4, 5, 6, 7].map(t => (g.turn = t, E.fieldLimit(g, 'me')));
  ok('limite: o turno, até 6', JSON.stringify(lim) === '[1,2,3,4,5,6,6]', lim); }

// Conto "trocar as fileiras": a primeira com a segunda
{ const { g, put } = setup();
  const a = put('me', '__perto', 17), b = put('me', '__perto', 14);
  CARD.__fil = customToCard(normalizeDef({ id: '__fil', kind: 'historia', hist: { sub: 'conto', req: { k: 'meus', n: 1 } }, use: { kind: 'support', area: 'none', fxs: [{ k: 'act:fileiras', t: 1, n: 0, c: 0 }] }, look: { cardTitle: 'F' }, abil: [] }));
  g.me.hand.push({ uid: g.uid++, id: '__fil', dmg: 0, st: {}, sv: {} });
  const r = E.useItem(g, 'me', g.me.hand.length - 1, null);
  ok('fileiras: troca a primeira com a segunda', r.ok && g.me.field[13] === a && g.me.field[18] === b, [r.why, g.me.field.map((x, i) => x ? i : -1).filter(i => i >= 0)]); }

/* ---------------- mão inicial: sempre com alguém de 1 estrela; só com cartas que evoluem, dá para passar a vez ---------------- */
{ ch('__um', [atk()]); ch('__dois', [atk()], { star: 2, evo: '__um' });
  const few = ['__um', ...Array(19).fill('__dois')], none = Array(20).fill('__dois'); let miss = 0;
  for (let k = 0; k < 200; k++) { const g = E.create({ seed: k, mode: 'tatico', me: { ids: few }, op: { ids: few } }); ['me', 'op'].forEach(w => { if (!g[w].hand.some(h => h.id === '__um')) miss++; }); }
  ok('mão inicial: tem um personagem de 1 estrela', !miss, miss);
  const g = E.create({ seed: 2, mode: 'tatico', me: { ids: few }, op: { ids: few } });
  ok('com alguém de 1 estrela na mão e o campo vazio, não passa a vez', !E.endTurn(g, g.cur).ok);
  const h = E.create({ seed: 2, mode: 'tatico', me: { ids: none }, op: { ids: none } }), w = h.cur;
  ok('só cartas que evoluem na mão: passa a vez', E.endTurn(h, w).ok && h.cur !== w && h.phase === 'main'); }

/* ---------------- robô contra robô: só jogadas válidas, o estado sobrevive a JSON e as partidas terminam ---------------- */
{ let done = 0, wins = 0, bad = 0, why = '', turns = 0;
  for (let k = 0; k < 40; k++) {
    const g = E.create({ seed: 900 + k, mode: 'tatico', me: { ids: buildDeck('fogo') }, op: { ids: buildDeck('agua') } });
    for (let t = 0; t < 2000 && g.phase === 'main'; t++) {
      const w = g.cur, s = g[w], o = g[E.other(w)];
      // coloca o que der na primeira fila
      for (let i = s.hand.length - 1; i >= 0; i--) if (E.isChar(s.hand[i]) && E.canPlaceMore(g, w)) {
        const sq = E.homeSq(w).find(q => E.freeSq(g, q)); const r = E.place(g, w, i, sq); if (!r.ok) { bad++; why = 'place ' + r.why; } }
      // ataca se der; senão anda em direção ao adversário mais perto
      let acted = false;
      for (const idx of E.occupied(s)) {
        const atks = E.card(s.field[idx]).attacks || [];
        for (let a = 0; a < atks.length && !acted; a++) {
          if (!E.canAttack(g, w, idx, a)) continue;
          const ct = E.clickTargets(g, w, idx, a), r = E.attack(g, w, idx, a, ct ? ct[(k + t) % ct.length] : null);
          if (!r.ok) { bad++; why = 'attack ' + r.why; } acted = true;
        }
        if (acted) break;
      }
      if (acted || g.phase !== 'main' || g.cur !== w) continue;
      const foes = E.occupied(o); let moved = false;
      for (const idx of E.occupied(s)) {
        const mt = E.moveTargets(g, w, idx); if (!mt.length || !foes.length) continue;
        const best = mt.sort((p, q) => Math.min(...foes.map(f => E.sqDist(p, f))) - Math.min(...foes.map(f => E.sqDist(q, f))))[0];
        if (Math.min(...foes.map(f => E.sqDist(best, f))) >= Math.min(...foes.map(f => E.sqDist(idx, f)))) continue;
        const r = E.move(g, w, idx, best); if (!r.ok) { bad++; why = 'move ' + r.why; } moved = true; break;
      }
      if (!moved && g.phase === 'main' && g.cur === w) { const r = E.endTurn(g, w); if (!r.ok) {
        const ci = s.hand.findIndex(E.isChar); if (ci >= 0) E.place(g, w, ci, E.homeSq(w).find(q => E.freeSq(g, q))); if (!E.endTurn(g, w).ok) { bad++; why = 'end ' + r.why; break; } } }
    }
    JSON.parse(JSON.stringify(g));
    if (g.phase === 'over') { done++; if (g.winner) wins++; turns += g.turn; }
  }
  ok('robô: só jogadas válidas', !bad, [bad, why]);
  ok('robô: as partidas terminam', done === 40, done);
  ok('robô: alguém ganha (não só empates)', wins >= 30, wins);
  var stats = `${done} partidas · ${wins} com vencedor · ${done - wins} empates · ${Math.round(turns / Math.max(1, done))} turnos em média`; }

/* ---------------- o robô do Tático (js/battle-tac.js) ganha de um robô que joga ao acaso ---------------- */
{ const rd = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), part = (t, x, y) => t.slice(t.indexOf(x), t.indexOf(y));
  vm.runInContext('const C = x => E.card(x);\n' + part(rd('battle.js'), 'function aiSlotFor', '// a IA joga pelo lado'), ctx, { filename: 'battle.js' });
  vm.runInContext(part(rd('battle-tac.js'), '/* ---------------- robô do Tático: decisões', '// fim das decisões do robô'), ctx, { filename: 'battle-tac.js' });
  const R = vm.runInContext('({ tacNextAct, tacPlaceSq, tacTerSq, aiItem, aiTerrainOk })', ctx);
  let seedR = 1; const rnd = () => (seedR = (seedR * 16807) % 2147483647) / 2147483647, pick = l => l[Math.floor(rnd() * l.length)];
  const smart = (g, w) => { const s = g[w];
    for (const mis of [false, true]) for (let i = s.hand.length - 1; i >= 0; i--) { const h = s.hand[i];
      if (!E.isChar(h) || E.isMis(h) !== mis || !E.canPlaceMore(g, w)) continue; const q = R.tacPlaceSq(g, w, h); if (q != null) E.place(g, w, i, q); }
    const ti = s.hand.findIndex(h => E.isTer(h) && R.aiTerrainOk(g, w, E.card(h))), tq = ti >= 0 ? R.tacTerSq(g, w, E.card(s.hand[ti])) : null;
    if (tq != null) E.playTerrain(g, w, ti, tq);
    for (let i = s.hand.length - 1; i >= 0; i--) { const h = s.hand[i]; if (!h || E.isChar(h) || E.isTer(h) || !E.canPlay(g, w, i)) continue;
      const pk = R.aiItem(g, w, E.card(h)); if (pk && E.useItem(g, w, i, ...pk).ok) i = s.hand.length; }
    for (let k = 0; k < 10 && g.phase === 'main' && g.cur === w; k++) { const m = R.tacNextAct(g, w); if (!m || !E[m.a](g, w, ...m.args).ok) break; } };
  const dumb = (g, w) => { const s = g[w];
    for (let i = s.hand.length - 1; i >= 0; i--) if (E.isChar(s.hand[i]) && E.canPlaceMore(g, w)) E.place(g, w, i, pick(E.homeSq(w).filter(q => E.freeSq(g, q))));
    for (let k = 0; k < 10 && g.phase === 'main' && g.cur === w; k++) {
      const opts = [];
      E.occupied(s).forEach(idx => { (E.card(s.field[idx]).attacks || []).forEach((_, ai) => { if (!E.canAttack(g, w, idx, ai)) return;
        (E.clickTargets(g, w, idx, ai) || [null]).forEach(t => opts.push(['attack', [idx, ai, t]])); });
        E.moveTargets(g, w, idx).forEach(q => opts.push(['move', [idx, q]])); });
      if (!opts.length) break; const [a, args] = pick(opts); if (!E[a](g, w, ...args).ok) break; } };
  let won = 0, lost = 0, draw = 0, bad = 0; const N = 30, TY = ['fogo', 'agua', 'planta', 'terra', 'ar'].filter(t => buildDeck(t).length);
  for (let k = 0; k < N; k++) {
    const sm = k % 2 ? 'op' : 'me', g = E.create({ seed: 700 + k, mode: 'tatico', me: { ids: buildDeck(TY[k % 2 ? (k - 1) / 2 % TY.length : k / 2 % TY.length]) }, op: { ids: buildDeck(TY[k % 2 ? (k - 1) / 2 % TY.length : k / 2 % TY.length]) } });   // o mesmo baralho dos dois lados
    for (let t = 0; t < 400 && g.phase === 'main'; t++) { const w = g.cur;
      (w === sm ? smart : dumb)(g, w);
      if (g.phase === 'main' && g.cur === w && !E.endTurn(g, w).ok) { const ci = g[w].hand.findIndex(E.isChar); const q = E.homeSq(w).find(x => E.freeSq(g, x));
        if (ci >= 0 && q != null) E.place(g, w, ci, q); if (!E.endTurn(g, w).ok) { bad++; break; } } }
    if (g.winner === sm) won++; else if (g.winner) lost++; else draw++;
  }
  // o robô com Postos avançados no baralho: joga o Posto, coloca gente na frente e não trava
  let usedBase = 0, frontPlace = 0, badB = 0;
  for (let k = 0; k < 6; k++) {
    const deck = t => [...buildDeck(t).slice(0, buildDeck(t).length - 3), '__base', '__base', '__base'];
    const g = E.create({ seed: 900 + k, mode: 'tatico', me: { ids: deck('fogo') }, op: { ids: deck('agua') } });
    for (let t = 0; t < 400 && g.phase === 'main'; t++) { const w = g.cur, before = new Set(E.occupied(g[w]));
      smart(g, w);
      if (g.ters.some(x => x.own === w && E.card(x).aura.st === 'base')) usedBase++;
      E.occupied(g[w]).forEach(i => { if (!before.has(i) && g[w].field[i].down && !E.homeSq(w).includes(i)) frontPlace++; });
      if (g.phase === 'main' && g.cur === w && !E.endTurn(g, w).ok) { const ci = g[w].hand.findIndex(E.isChar), q = E.placeSq(g, w)[0];
        if (ci >= 0 && q != null) E.place(g, w, ci, q); if (!E.endTurn(g, w).ok) { badB++; break; } } }
  }
  ok('robô com Posto avançado: joga o Posto e coloca gente na frente, sem travar', usedBase > 0 && frontPlace > 0 && !badB, { usedBase, frontPlace, badB });
  ok('robô do Tático ganha do robô ao acaso na maioria', won >= N * .7, { won, lost, draw });
  ok('robô do Tático: sem travar', !bad, bad);
  var robo = `robô do Tático contra robô ao acaso: ${won} vitórias, ${lost} derrotas, ${draw} empates em ${N}`; }

if (fails.length) { console.log('FALHOU:\n- ' + fails.join('\n- ')); process.exit(1); }
console.log(`Tático: tudo certo (robô contra robô: ${stats})\n${robo}`);
