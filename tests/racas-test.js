/* Teste das Raças e Classes novas (criadas no Editor): o jogo aprende com as cartas e os efeitos "só para" valem para elas.
   Rode com:  node tests/racas-test.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON };
vm.createContext(ctx);
const load = f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f });
load('js/data.js'); load('tests/test-cards.js'); load('js/cards-core.js');
const X = vm.runInContext('({ normalizeDef, customToCard, groupOf, isOf, RACES, CLASSES, AXES, rewText, passiveText })', ctx);
const fails = [];
const ok = (name, cond, info) => { if (!cond) fails.push(name + (info !== undefined ? ' ' + JSON.stringify(info) : '')); };

const pers = (id, cls, pass = []) => X.customToCard(X.normalizeDef({ id, kind: 'criatura', look: { cardTitle: id, cardClass: cls, hp: '40' }, abil: [], pass }));
// a História que cita a Raça nova é lida antes da carta que a tem
const rew = X.normalizeDef({ id: 'h', kind: 'historia', hist: { sub: 'missao', mis: { k: 'dano', n: 20, w: 'race:dragoes' }, rew: [{ k: 'forca', n: 3, w: 'race:dragoes' }] }, look: { cardTitle: 'h' }, abil: [] });
ok('história guarda a raça nova', rew.hist.mis.w === 'race:dragoes' && rew.hist.rew[0].w === 'race:dragoes', rew.hist);

const a = pers('a', 'Dragões • Guardiões', [{ k: 'lider', n: 3, w: 'cls:guardioes' }]);
const b = pers('b', 'Povo do Mar • Vanguarda');
const c = pers('c', 'Bestiais • Vanguarda');
ok('raça nova', a.race === 'dragoes' && X.RACES.dragoes === 'Dragões', a.race);
ok('classe nova', a.cls === 'guardioes' && X.CLASSES.guardioes === 'Guardiões', a.cls);
ok('nome com espaço', b.race === 'povodomar' && X.RACES.povodomar === 'Povo do Mar', b.race);
ok('raças de sempre', c.race === 'bestiais' && c.cls === 'vanguarda');
ok('mesma raça escrita no singular', pers('d', 'Dragão • Guardiões').race !== '' );
ok('aparece nas listas', X.AXES[1].list.includes('dragoes') && X.AXES[2].list.includes('guardioes'));
ok('nome do grupo', (X.groupOf('race:dragoes') || {}).n === 'Dragões');
ok('só para a raça nova', X.isOf(a, 'race:dragoes') && !X.isOf(c, 'race:dragoes'));
ok('passiva só para a classe nova', a.passives[0].w === 'cls:guardioes' && /Guardiões/.test(X.passiveText(a.passives[0])), X.passiveText(a.passives[0]));
ok('texto da recompensa', /Dragões/.test(X.rewText(rew.hist.rew[0])), X.rewText(rew.hist.rew[0]));

if (fails.length) { console.log('FALHAS (' + fails.length + '):\n' + fails.join('\n')); process.exit(1); }
console.log('raças e classes novas: tudo certo');
