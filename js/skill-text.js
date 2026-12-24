/* Texto das habilidades no Editor: a frase é escrita à mão e os efeitos fazem parte dela.
   "Causa 15 de dano e aplica Silenciado." já é a habilidade inteira: mudar o texto muda o que acontece no jogo. Dentro da
   carta o texto continua guardado com as marcas {dano}, {cura}, {moeda} e {efeito N} (ver TEXTO LIVRE em js/cards-core.js):
   skillText escreve as marcas por extenso (fillTxt, em js/data.js) e readSkill faz o caminho de volta.
   Estado: verbo + nome + força + turnos + (só Grupo). "ganha Vampirismo +6 por 3 turnos (só Bestiais)". Os simples não têm nome:
   "aplica −6 de Vida por 3 turnos". Sem força e sem
   turnos valem os padrões (STATUS.pow e STD_T). Os outros efeitos são as frases de ACTIONS, COND e FX_SAY. */
const DMG_RE = /(^|[^\d+−–{-])(\d+)(\s*(?:pontos\s+)?de\s+dano)(?!\s+(?:causado|recebido|a mais|a menos|a quem))/i;
// a cura na hora: "+9 de Vida" (sem turnos: com turnos é um estado) ou, como antes, "Cura 9"
const HEAL_RE = /((?:^|[^\p{L}])(?:cura|recupera|restaura)\s+|(?:^|[^\p{L}\d])\+\s*(?=\d+\s+de\s+vida(?!\p{L}|\s+m[aá]xima|\s+por\s)))(\d+)(?!\d)/iu;
// minúsculas e sem acento, com o mesmo tamanho do texto (as posições valem nos dois)
const flat = t => t.replace(/[\u00C0-\u024F]/g, c => c.normalize('NFD')[0]).replace(/[-–](?=\s*\d)/g, '−').toLowerCase();

// a habilidade -> o texto com as marcas: nada do que ela faz fica de fora
function skillTokens(a, item) {
  let s = hasTxt(a) ? String(a.txt) : txtTemplate(a, item);
  if (hasTxt(a)) {
    const cited = new Set([...s.matchAll(TOKEN)].map(m => m[1].toLowerCase() + (m[1].toLowerCase() === 'efeito' ? +m[2] || 1 : ''))), sup = a.kind === 'support';
    if (!sup && a.area !== 'none' && +a.dmg && !cited.has('dano') && !DMG_RE.test(s)) s += ' Causa {dano} de dano.';
    if (sup && +a.mend && !cited.has('cura') && !HEAL_RE.test(s)) s += ' +{cura} de Vida.';
    if (a.coin && !cited.has('moeda') && !COIN_RE.test(flat(s))) s = '{moeda}. ' + s;
    rowsOf(a, item).forEach((e, i) => { if (!cited.has('efeito' + (i + 1)) && !flat(s).includes(flat(fxSay(e, item)))) s += ` {efeito ${i + 1}}.`; });
  }
  return (s + ' ' + String(a.note || '').trim()).trim();
}
const skillText = (a, item, spans) => fillTxt(skillTokens(a, item), fillFor(a, item), spans);

/* ---------- ler ---------- */
const COIN_RE = /jog(?:a|ue) uma moeda(?:\s*:\s*se (?:der|sair) coroa, (?:falha|nao causa dano|nao faz efeito))?/;
const rx = t => flat(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
const NAME_ST = Object.fromEntries([...Object.entries(ST_ALIAS).map(([n, k]) => [flat(n), k]), ...STATUS_KEYS.filter(k => !STATUS[k].q).map(k => [flat(STATUS[k].n), k])]);
const VERB_FX = { 'em troca, aplica': 'bane', aplica: 'hit', concede: 'aid', 'todos os seus ganham': 'allies', 'todos ganham': 'allies', ganha: 'self' };
// nome -> grupo ('race:bestiais'); refeito a cada uso porque Raças e Classes novas aparecem com as cartas (learnClass)
const groupByName = () => Object.fromEntries(AXES.flatMap(A2 => A2.list.map(k => [flat(A2.name(k)), `${A2.k}:${k}`])));
const ST_RE = new RegExp(`(?<![\\p{L}\\d])(?:(${Object.keys(VERB_FX).map(rx).join('|')})\\s+)?(${Object.keys(NAME_ST).map(rx).join('|')})(?![\\p{L}])`, 'gu');
// os estados simples: verbo + (uma palavra livre, só de enfeite: "aplica incendiado −5 de Vida") + sinal + número + "de dano", "de Vida" ou "de escudo"
const SIMPLE_RE = new RegExp(`(?<![\\p{L}\\d])(?:(${Object.keys(VERB_FX).map(rx).join('|')})\\s+(?:(?<nm>\\p{L}{3,20})\\s+)?)?(?<sg>[+−])\\s*(?<n>\\d+)\\s+de\\s+(?<q>dano|vida|escudo)(?!\\p{L}|\\s+maxima)`, 'gu');
const OLD_SAY = { 'act:ferir': 'reduz 777 da Vida máxima', heal: 'cura 777 de si mesmo', healAll: 'cura 777 de todos os seus',
  'act:drenar': 'recupera metade do dano causado', 'act:vampiro': 'todos recuperam 1/777 do dano que causam', 'act:reviver': 'traz 1 personagem do descarte ao campo com 1/777 da Vida', 'cond:ferido': '+777 de dano VS alvo com menos de 1/2 da Vida' };   // frases de antes
// os outros efeitos, como padrões (o número vira \d+); num item, algumas frases mudam
const PHRASES = {};
const phraseList = item => PHRASES[+!!item] || (PHRASES[+!!item] = FX_LIST.filter(k => k !== 'if' && !FX_PLACES[k.split(':')[0]]).flatMap(k => {
  const x = fxInfo(k), ws = x.group ? Object.values(groupByName()) : [''];
  return ws.flatMap(w => [fxSay({ k, t: STD_T, n: 777, w }, item), OLD_SAY[k]].filter(Boolean).map(say => ({ k, w, x, re: new RegExp(`(?<![\\p{L}\\d])${rx(say).replace('777\\s+cartas', '777\\s+cartas?').replace('777', '(\\d+)')}(?![\\p{L}\\d])`, 'gu') }))); }));
// o que vem depois do efeito: força, turnos e "(só Grupo, 30% de espalhar)" -> { n, t, c, w, len }
function readTail(s, st, x) {
  const r = { len: 0 }, eat = re => { const m = s.slice(r.len).match(re); if (m) r.len += m[0].length; return m; };
  if (st) { const m = x.pct && eat(/^\s*(\d+)\s*%/) || eat(/^\s*(?:[+\-−–]|1\/)?\s*(\d+)(?!\d|\s*(?:%|turno))/); if (m) { if (x.num) r.n = +m[1]; else r.len -= m[0].length; } }
  if (x.t) { const m = eat(/^\s*(?:por\s+)?(\d+)\s+turnos?(?![\p{L}])/u); if (m) r.t = +m[1]; }
  const p = s.slice(r.len).match(/^\s*\(([^()]*)\)/);
  if (p) { const o = {}, all = p[1].split(',').every(b => { b = b.trim(); let m;
      if (st && x.num && (m = b.match(/^(?:[+\-−–]|1\/)?\s*(\d+)\s*%?$/))) o.n = +m[1];
      else if (x.t && (m = b.match(/^(?:por\s+)?(\d+)\s+turnos?$/))) o.t = +m[1];
      else if (x.sp && (m = b.match(/^(\d+)\s*% de espalhar$/))) o.c = +m[1];
      else if (x.only && !x.group && (m = b.match(/^so\s+(.+)$/)) && groupByName()[m[1].trim()]) o.w = groupByName()[m[1].trim()];
      else return false; return true; });
    if (all) { Object.assign(r, o); r.len += p[0].length; } else if (/^\s*\(\s*so\s|\d/.test(p[0])) r.bad = p[0].trim(); }
  return r;
}
/* CONDICIONAIS: "Se o Alvo tiver menos de 10 de Vida, +3 de dano e aplica Lento." A frase vai até o ponto (ver CQ_WHO, em js/data.js). */
const IF_RE = /(?<![\p{L}\d])se (o alvo|a carta|o jogador|o adversario) (tiver|for|estiver) ([^,.;!?]*),\s*([^.;!?]*)/gu;
const cqKey = (o, t) => Object.keys(o).find(k => flat(o[k].n || o[k]) === t);
const CQ_OPS = { 'menos de': '<', menos: '<', 'mais de': '>', mais: '>' };
function readCond(who, verb, t) {   // t sem acento e em minúsculas -> a condição (ou null)
  const a = cqKey(CQ_WHO, who); let m; t = t.trim().replace(/\s+/g, ' ');
  if (verb === 'for') { const g = groupByName(), n = t.replace(/^d[oa] (elemento|raca|classe) /, ''); return cqFix({ a, o: 'vs', w: g[n] }); }
  if (verb === 'estiver') { m = t.match(/^a (?:(mais de|menos de|exatamente) )?(\d+) casas?$/); return m && cqFix({ a, m: 'dist', o: CQ_OPS[m[1]] || '=', v: +m[2] }); }
  if ((m = t.match(/^um efeito (negativo|positivo)$/))) return cqFix({ a, o: 'vs', w: 'st:' + m[1].slice(0, 3) });
  if ((m = t.match(/^o efeito (.+)$/))) { const n = m[1].replace(/^[-–]/, '−'); return cqFix({ a, o: 'vs', w: 'st:' + (NAME_ST[n] || STATUS_KEYS.find(k => flat(STATUS[k].n) === n)) }); }
  if ((m = t.match(/^(?:(mais de|menos de|exatamente) )?(\d+%?) (.+)$/))) { const o = CQ_OPS[m[1]] || '=', v = m[2].includes('%') ? m[2] : +m[2], r = m[3];
    return cqFix({ a, o, v, m: /^d[ea] /.test(r) ? cqKey(CQ_M, r.slice(3)) : cqKey(CQ_M, r.replace(/^carta /, 'cartas ').replace(/ada neste/, 'adas neste')) }); }
  if ((m = t.match(/^(mais|menos|a mesma quantidade de|a mesma|o mesmo) (.+) que (o alvo|a carta|o jogador|o adversario)$/))) return cqKey(CQ_WHO, m[3]) === CQ_OTHER[a] ? cqFix({ a, o: CQ_OPS[m[1]] || '=', v: 'outro', m: cqKey(CQ_M, m[2]) }) : null;
  return null;
}
// os efeitos depois da vírgula: só efeitos, um atrás do outro
function readDo(raw, item, bad) {
  const s = flat(raw), L = [], own = []; let i = 0;
  const all = findFx(raw, item, own).filter(h => h.e);
  for (const m of s.matchAll(/\+\s*(\d+) de (dano|vida)(?!\p{L}|\s+(?:maxima|por|vs|na|em|a)(?!\p{L}))/gu)) if (!all.some(h => m.index < h.end && m.index + m[0].length > h.at)) all.push({ at: m.index, end: m.index + m[0].length, e: { k: m[2] === 'dano' ? 'dmg' : 'cura', n: +m[1] } });
  all.sort((x, y) => x.at - y.at).forEach(h => { if (i < 0 || !/^\s*(,|e|,\s*e)?\s*$/.test(s.slice(i, h.at))) { i = -1; return; } L.push(h.e); i = h.end; });
  bad.push(...own);
  return i > 0 && !s.slice(i).trim() ? L : null;
}
// todos os efeitos de um texto, na ordem: [{ at, end, e }] (ou { at, end, coin }) · bad = o que parece um efeito e não vale
function findFx(raw, item, bad = []) {
  const s = flat(raw), hits = [], out = [];
  for (const m of s.matchAll(IF_RE)) { const at = m.index, end = at + m[0].length, q = readCond(m[1], m[2], m[3]), own = [], l = q && readDo(raw.slice(end - m[4].length, end), item, own); bad.push(...own);
    if (q && l) hits.push({ at, end, iff: { k: 'if', t: 1, n: 0, c: 0, q, do: l } });
    else { hits.push({ at, end, junk: true }); if (!own.length) bad.push({ t: raw.slice(at, end), why: q ? 'depois da vírgula só cabem efeitos, como "+3 de dano" ou "aplica Lento"' : 'não entendi a condição (monte pelo menu ☰ Efeitos, em Condicional)' }); } }
  const m0 = s.match(COIN_RE); if (m0) hits.push({ at: m0.index, end: m0.index + m0[0].length, coin: true });
  phraseList(item).forEach(p => { for (const m of s.matchAll(p.re)) hits.push({ at: m.index, end: m.index + m[0].length, k: p.k, x: p.x, n: m[1], w: p.w }); });
  for (const m of s.matchAll(ST_RE)) hits.push({ at: m.index, end: m.index + m[0].length, st: NAME_ST[m[2].replace(/\s+/g, ' ')], verb: m[1] && VERB_FX[m[1].replace(/\s+/g, ' ')], cap: raw[m.index + m[0].length - m[2].length] !== s[m.index + m[0].length - m[2].length] });
  for (const m of s.matchAll(SIMPLE_RE)) { const { nm, sg, n, q } = m.groups, end = m.index + m[0].length, at = nm ? s.lastIndexOf(nm, end - 1) : 0; if (nm && NAME_ST[nm] && !STATUS[NAME_ST[nm]].q) continue;   // "aplica Lento −3…": Lento é um estado, não enfeite
    const long = /^\s*(?:por\s+)?\(?\d+\s+turno/.test(s.slice(end)); hits.push({ at: m.index, end, st: ST_SIMPLE[sg + q], pw: +n, nm: nm && raw.slice(at, at + nm.length), verb: m[1] && VERB_FX[m[1].replace(/\s+/g, ' ')], loose: !m[1] && !long, cap: long }); }
  hits.sort((a, b) => a.at - b.at || b.end - a.end);
  let last = 0, place = '';
  for (const h of hits) { if (h.at < last) continue; const cite = raw.slice(h.at, h.end);
    if (h.iff || h.junk) { if (h.iff) h.e = h.iff; out.push(h); last = h.end; place = ''; continue; }
    if (h.coin) { out.push(h); last = h.end; place = ''; continue; }
    if (h.loose) continue;   // "+3 de Vida" sem verbo nem turnos não é um estado: é a cura na hora ou só texto
    if (h.st) {   // "aplica Silenciado e Lento": o segundo usa o verbo do primeiro
      const f = h.verb || (place && /^\s*(,|e|,\s*e)\s+$/.test(s.slice(last, h.at)) ? place : ''), neg = STATUS[h.st].neg;
      if (!f) { if (h.cap) bad.push({ t: cite, why: neg ? `para valer no jogo, escreva "aplica ${stName(h.st, h.pw)}"` : `para valer no jogo, escreva "concede", "ganha" ou "todos ganham ${stName(h.st, h.pw)}"` }); continue; }
      if (neg !== (f === 'hit' || f === 'bane')) { bad.push({ t: cite, why: neg ? 'estado negativo usa "aplica"' : 'estado positivo usa "concede" (aliado), "ganha" (este personagem) ou "todos ganham"' }); continue; }
      h.k = `${f}:${h.st}`; h.x = fxInfo(h.k); place = f;
    } else place = '';
    const t = readTail(s.slice(h.end), !!h.st, h.x), i = h.x; if (t.bad) bad.push({ t: t.bad, why: 'não vale para este efeito' });
    h.e = { k: h.k, t: t.t || i.t || 1, n: i.num ? +(t.n != null ? t.n : h.pw != null ? h.pw : h.n != null ? h.n : i.num[1]) : 0, c: t.c || 0 }; if (h.w || t.w) h.e.w = h.w || t.w; if (h.nm) h.e.nm = h.nm;
    h.end += t.len; last = h.end; out.push(h); }
  return out;
}
/* o texto editado -> os campos da habilidade: { txt, kind, dmg, mend, coin, fxs, bad }. a = a habilidade como estava (área e
   mira). bad = [{ t, why }]: o que parece um efeito e não vale. */
function readSkill(a, text, item) {
  const raw = String(text).normalize('NFC').replace(/[{}]/g, ''), area = a.area, bad = [], bits = [], found = findFx(raw, item, bad);
  // 1. separa os efeitos e o resto da frase
  let last = 0; found.forEach(h => { bits.push(raw.slice(last, h.at), h); last = h.end; }); bits.push(raw.slice(last));
  // 2. o dano e a cura principais: o primeiro "15 de dano" ou "+9 de Vida" fora dos efeitos
  let dmg = 0, mend = 0, coin = false; const fxs = [], isS = b => typeof b === 'string', sets = found.filter(h => h.e);
  const main = (re, f) => { const i = bits.findIndex(b => isS(b) && re.test(b)); if (i >= 0) bits[i] = bits[i].replace(re, f); };
  const hasD = bits.some(b => isS(b) && DMG_RE.test(b)), hasM = bits.some(b => isS(b) && HEAL_RE.test(b)), cite = re => bits.filter(isS).find(b => re.test(b)).match(re)[0];
  // 3. a mira sai do texto: dano e efeitos no alvo = inimigos; cura e efeitos no aliado = os seus
  const works = kind => (!hasD || kind === 'attack') && (!hasM || hasD || kind === 'support') && sets.every(h => fxFits(h.e.k, kind, area, item, h.e));
  const now = a.kind === 'support' ? 'support' : 'attack', alt = now === 'support' ? 'attack' : 'support';
  const kind = area === 'none' || works(now) ? now : works(alt) ? alt : hasD ? 'attack' : hasM ? 'support' : now;
  const dq = hasD && cite(DMG_RE).replace(/^\D+/, ''), mq = hasM && cite(HEAL_RE).replace(/^[^\p{L}]+/u, '');
  if (hasD && kind === 'attack' && area !== 'none') main(DMG_RE, (m, p, n, r) => { dmg = Math.min(30, +n); return `${p}{dano}${r}`; });
  else if (hasD) bad.push({ t: dq, why: area === 'none' ? 'escolha uma Área: sem alvo, o dano não acerta ninguém' : 'não combina com efeitos nos seus personagens' });
  if (hasM && kind === 'support' && area !== 'none') main(HEAL_RE, (m, p, n) => { mend = Math.min(60, +n); return `${p}{cura}`; });
  else if (hasM) bad.push({ t: mq, why: area === 'none' ? 'escolha uma Área: sem alvo, a cura não chega a ninguém' : item ? 'não combina com o dano ou com os efeitos no alvo' : 'num ataque, escreva "ganha +5 de Vida por 1 turno"' });
  // 4. os efeitos viram marcas
  const txt = bits.map((b, i) => { if (isS(b)) return b; if (b.junk) return raw.slice(b.at, b.end); if (b.coin) { coin = true; return '{moeda}'; }
    if (!fxFits(b.e.k, kind, area, item, b.e)) { bad.push({ t: raw.slice(b.at, b.end), why: kind === 'attack' && area !== 'none' && /^(aid|bane):/.test(b.e.k) ? 'não combina com o dano: mude o Alvo para Aliados ou, para dar a quem ataca, escreva "ganha" ou "todos ganham"' : 'não vale com esta área ou com o resto da habilidade' }); return raw.slice(b.at, b.end); }
    fxs.push(b.e); return `{efeito ${fxs.length}}`; }).join('');
  return { txt, kind, dmg, mend, coin, fxs: fixFxs(fxs), bad };
}
// põe na habilidade o que foi lido do texto
function setSkill(a, text, item) {
  const { bad, ...r } = readSkill(a, text, item);
  Object.assign(a, noFx(), r, { note: '' }); return bad;
}
