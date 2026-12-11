/* Teste dos atributos de Elemento, Raça e Classe (TRAITS em js/data.js, hpRule em js/forge.js): a carta mostra o que
   foi digitado e a regra de Vida dá a folga. Rode com:  node tests/traits-test.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON };
vm.createContext(ctx);
const load = f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f });
load('js/data.js'); load('tests/test-cards.js'); load('js/cards-core.js');
vm.runInContext("var REACH_NAMES = { melee: 'Corpo a corpo', mid: 'Meia distância', ranged: 'Distância', item: 'Item' };", ctx);
// só a parte da regra de Vida do js/forge.js (o resto precisa da página)
const fg = fs.readFileSync(path.join(__dirname, '..', 'js/forge.js'), 'utf8');
vm.runInContext(fg.slice(fg.indexOf('/* Regra da Vida'), fg.indexOf('function ruleHTML(c)')), ctx, { filename: 'js/forge.js' });
const X = vm.runInContext('({ normalizeDef, customToCard, defaultLook, applyContent, hpRule })', ctx);
const fails = [];
const ok = (name, cond, info) => { if (!cond) fails.push(name + (info !== undefined ? ' ' + JSON.stringify(info) : '')); };

const mk = (cls, abil, hp = 40) => X.customToCard(X.normalizeDef({ id: 'u_' + Math.random(), kind: 'criatura', rarity: 1,
  look: { ...X.defaultLook(), cardTitle: 't', hp: String(hp), cardClass: cls }, abil }));
const ab = (o = {}) => ({ name: 'Golpe', lvl: 1, kind: 'attack', area: 'single', range: 'melee', dmg: 9, ...o });
const R = (cls, abil) => X.hpRule(mk(cls, abil));
const N = 'Fauna • Artífices • Neutro';   // Fauna: cura; Artífices: efeito; Neutro: nada → sem folga num golpe simples

// a carta mostra o que foi digitado
const c = mk('Titânicos • Furtivos • Fogo', [ab()]);
ok('carta: dano e Vida como digitados', c.hp === 40 && c.attacks[0].dmg === 9 && c.studio.hp === '40', [c.hp, c.attacks[0].dmg]);
ok('carta: sem linha nova', !/Atributos/.test(c.studio.rulesText), c.studio.rulesText);

const base = R(N, [ab()]);
// Vida base: Titânicos +8 e Vanguarda +8
ok('vida base: +8 +8', R('Titânicos • Vanguarda • Neutro', [ab()]).hp === base.hp + 16, [base.hp, R('Titânicos • Vanguarda • Neutro', [ab()]).hp]);
// dano: Fogo desconta 3 do custo do dano
ok('dano: Fogo −3', R('Fauna • Artífices • Fogo', [ab()]).hp === base.hp + 3);
// alvo único: Furtivos; numa área não vale
ok('alvo único: Furtivos −3', R('Fauna • Furtivos • Neutro', [ab()]).hp === base.hp + 3);
const baseAll = R(N, [ab({ area: 'all' })]).hp;
ok('alvo único: não vale em área', R('Fauna • Furtivos • Neutro', [ab({ area: 'all' })]).hp === baseAll);
// desconto nunca passa do custo: dano 3 em alvo único custa 1+1 = 2
const tiny = R(N, [ab({ dmg: 3 })]).hp, tinyF = R('Bestiais • Furtivos • Fogo', [ab({ dmg: 3 })]).hp;
ok('desconto não passa do custo', tinyF - tiny === 2, [tiny, tinyF]);
// alcance: Atiradores −4 no alcance à distância
ok('alcance: Atiradores', R('Fauna • Atiradores • Neutro', [ab({ range: 'ranged' })]).hp === R(N, [ab({ range: 'ranged' })]).hp + 4);
// cura: Água (4) num suporte
const sup = [ab({ kind: 'support', dmg: 0, mend: 9 })];
ok('cura: Água −4', R('Titânicos • Artífices • Água', sup).hp === R('Titânicos • Artífices • Neutro', sup).hp + 4);
// efeito: Elementares (2 turnos sem custo) num veneno de 3 turnos
const ven = [ab({ hit: 'veneno', hitT: 3, hitN: 3 })];
const v0 = R('Titânicos • Vanguarda • Neutro', ven).hp, v1 = R('Elementares • Vanguarda • Neutro', ven).hp;
ok('efeito: 2 turnos sem custo', v1 - v0 === -8 + 4, [v0, v1]);   // perde os +8 dos Titânicos, ganha 2 turnos × 2
// grau: Canalizadores pagam como grau a mais (grau 1 custa como grau 2)
ok('grau: Canalizadores', R('Fauna • Canalizadores • Neutro', [ab()]).hp > base.hp);
// tabela publicada troca a folga, sem mudar a carta
X.applyContent('traits', { type: { fogo: { k: 'vida', n: 10 } } });
ok('conteúdo: tabela nova', R('Fauna • Artífices • Fogo', [ab()]).hp === base.hp + 10 && mk('Fauna • Artífices • Fogo', [ab()]).hp === 40);

if (fails.length) { console.log('FALHOU:\n' + fails.join('\n')); process.exit(1); }
console.log('atributos: tudo certo');
