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
