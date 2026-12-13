/* Texto das habilidades no Editor: a frase é escrita à mão e os efeitos ficam entre parênteses.
   "Causa 15 de dano e deixa o alvo envenenado (−3 de vida por 2 turnos)." já é a habilidade inteira: mudar um número no
   texto muda o que acontece no jogo. Dentro da carta o texto continua guardado com as marcas {dano}, {cura}, {moeda} e
   {efeito N} (ver TEXTO LIVRE em js/cards-core.js): skillText escreve as marcas por extenso e readSkill faz o caminho de volta. */
const wrapped = s => (s.split('(').length > s.split(')').length);   // o fim deste trecho está dentro de parênteses?
const DMG_RE = /(^|[^\d+−–{-])(\d+)(\s*(?:pontos\s+)?de\s+dano)(?!\s+(?:causado|recebido|a mais|a menos|a quem))/i;
const HEAL_RE = /((?:^|[^\p{L}])(?:cura|recupera|restaura)\s+)(\d+)(?!\d)(?!\s+(?:deste personagem|de todos os seus))/iu;
const fxPhrase = (e, a, item) => flatPar(rowText(e, a, item));   // o efeito como fica dentro dos parênteses

// a habilidade -> o texto que se edita
function skillText(a, item) {
  let s = hasTxt(a) ? String(a.txt) : txtTemplate(a, item);
  if (hasTxt(a)) {   // nada do que a habilidade faz fica de fora do texto
    const cited = new Set([...s.matchAll(TOKEN)].map(m => m[1].toLowerCase() + (m[1].toLowerCase() === 'efeito' ? +m[2] || 1 : ''))), low = nrm(s), sup = a.kind === 'support';
    if (!sup && a.area !== 'none' && +a.dmg && !cited.has('dano') && !DMG_RE.test(s)) s += ' {dano} de dano.';
    if (sup && +a.mend && !cited.has('cura') && !HEAL_RE.test(s)) s += ' Cura {cura}.';
    if (a.coin && !cited.has('moeda')) s += ' ({moeda})';
    rowsOf(a, item).forEach((e, i) => { if (!cited.has('efeito' + (i + 1)) && !low.includes(nrm(rowText(e, a, item))) && !low.includes(nrm(fxPhrase(e, a, item)))) s += ` ({efeito ${i + 1}})`; });
  }
  if (String(a.note || '').trim()) s += ' ' + String(a.note).trim();
  return s.replace(TOKEN, (m, k, n, at) => { k = k.toLowerCase();
    if (k === 'dano' || k === 'cura') return tokText(a, item, k);
    const e = rowsOf(a, item)[(+n || 1) - 1], t = k === 'moeda' ? coinText(a) : e ? fxPhrase(e, a, item) : ''; if (!t) return '';
    return wrapped(s.slice(0, at)) ? t : `(${t})`; }).trim();
}

/* Todas as frases que o banco de efeitos escreve, como padrões: os números viram (\d+). A frase muda um pouco com a área e a
   mira ("do alvo", "dos atingidos"), e todas as formas valem em qualquer habilidade (a frase se acerta sozinha ao trocar a área). */
const PHRASES = {};
function phraseList(item) {
  if (PHRASES[+!!item]) return PHRASES[+!!item];
  const seen = new Set(), out = [];
  for (const k of FX_LIST) { const x = fxInfo(k), ws = x.group ? ['race', 'cls', 'type'].flatMap(g => AXES.find(a => a.k === g).list.map(v => `${g}:${v}`)) : [''];
    for (const w of ws) for (const kind of ['attack', 'support']) for (const area of Object.keys(AREAS)) {
      const p = nrm(fxPhrase({ k, t: 888, n: x.num ? 777 : 0, c: 0, w }, { kind, area }, item)), id = k + '|' + w + '|' + p; if (seen.has(id)) continue; seen.add(id);
      const g = []; const re = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\+/g, '\\+?\\s*').replace(/−/g, '[-−–]\\s*').replace(/777 cartas/, '777 cartas?').replace(/888 turnos/, '888 turnos?')
        .replace(/777|888/g, m => { g.push(m === '777' ? 'n' : 't'); return '(\\d+)'; }).replace(/ /g, '\\s+');
      out.push({ k, w, g, re: new RegExp(`^${re}$`) });
    } }
  return (PHRASES[+!!item] = out);
}
const GROUP_BY_NAME = Object.fromEntries(AXES.flatMap(A2 => A2.list.map(k => [nrm(A2.name(k)), `${A2.k}:${k}`])));
// uma frase -> os efeitos que ela pode ser (a mesma frase serve para "em si" e "em todos os seus"); [] = não é um efeito
function readPhrase(t, item) {
  const put = String(t).match(/^\u0001(.+)\u0001$/); if (put) return [{ ...newFx(put[1]), put: true }];   // posto agora pela tabela
  let s = nrm(t).replace(/\.$/, ''), w = '', c = 0;
  const g = s.match(/,?\s*so\s+([^,]+)$/); if (g && GROUP_BY_NAME[g[1].trim()]) { w = GROUP_BY_NAME[g[1].trim()]; s = s.slice(0, g.index).trim(); }
  const v = s.match(/,?\s*(\d+)\s*% de passar a um vizinho$/); if (v) { c = +v[1]; s = s.slice(0, v.index).trim(); }
  const out = [];
  phraseList(item).forEach(p => { const m = s.match(p.re); if (!m || out.some(e => e.k === p.k)) return;
    const x = fxInfo(p.k); if ((w && (!x.only || x.group)) || (c && !x.sp)) return;
    const e = { k: p.k, t: x.t || 1, n: x.num ? x.num[1] : 0, c }; p.g.forEach((f, i) => { e[f] = +m[i + 1]; }); if (w || p.w) e.w = w || p.w;
    out.push(e); });
  return out;
}
const COIN_RE = /^jogue uma moeda\b|^moeda$|^moeda\b.*\bcoroa\b/;
// o que está entre um par de parênteses -> [{ t: trecho, c: efeitos possíveis }] (dois efeitos juntos: "… e …" ou "…; …"); null = só texto
function readPar(t, item) {
  if (COIN_RE.test(nrm(t))) return [{ t, coin: true }];
  const c = readPhrase(t, item); if (c.length) return [{ t, c }];
  for (const m of t.matchAll(/\s+e\s+|\s*;\s*/g)) { const L = readPhrase(t.slice(0, m.index), item); if (!L.length) continue;
    const R = readPar(t.slice(m.index + m[0].length), item); if (R) return [{ t: t.slice(0, m.index), c: L, sep: m[0] }, ...R]; }
  return null;
}
/* o texto editado -> os campos da habilidade: { txt, kind, dmg, mend, coin, fxs, bad }. a = a habilidade como estava (área,
   mira e quem recebia cada efeito); mem = quem recebia cada estado, para não se perder enquanto um número é apagado e
   escrito de novo. bad = [{ t, why }]: o que parece um efeito e não vale. */
function readSkill(a, text, item, mem = {}) {
  const raw = String(text).replace(/[{}]/g, ''), area = a.area, bad = [], bits = [];
  // 1. separa os parênteses e o resto da frase
  let last = 0; for (const m of raw.matchAll(/\(([^()]*)\)/g)) { const r = readPar(m[1].trim(), item);
    if (!r) { if (/\d/.test(m[1]) && !DMG_RE.test(m[1]) && !HEAL_RE.test(m[1])) bad.push({ t: m[1].trim(), why: 'não é um efeito do banco' }); continue; }
    bits.push(raw.slice(last, m.index), r); last = m.index + m[0].length; }
  bits.push(raw.slice(last));
  // 2. o dano e a cura principais: o primeiro "15 de dano" ou "Cura 9" fora dos efeitos
  let dmg = 0, mend = 0;
  const main = (re, f) => { for (let i = 0; i < bits.length; i++) if (typeof bits[i] === 'string' && re.test(bits[i])) { bits[i] = bits[i].replace(re, f); return true; } return false; };
  const all = bits.filter(Array.isArray).flat(), sets = all.filter(x => x.c);
  const hasD = bits.some(b => typeof b === 'string' && DMG_RE.test(b)), hasM = bits.some(b => typeof b === 'string' && HEAL_RE.test(b));
  // 3. a mira sai do texto: dano e efeitos no alvo = inimigos; cura e efeitos no aliado = os seus
  const works = kind => (!hasD || kind === 'attack') && (!hasM || hasD || kind === 'support') && sets.every(x => x.c.some(e => fxFits(e.k, kind, area, item)));
  const now = a.kind === 'support' ? 'support' : 'attack', alt = now === 'support' ? 'attack' : 'support';
  const kind = area === 'none' || works(now) ? now : works(alt) ? alt : hasD ? 'attack' : hasM ? 'support' : now;
  if (hasD && kind === 'attack' && area !== 'none') main(DMG_RE, (m, p, n, r) => { dmg = Math.min(30, +n); return `${p}{dano}${r}`; });
  else if (hasD) bad.push({ t: raw.match(DMG_RE)[0].replace(/^\D+/, ''), why: area === 'none' ? 'escolha uma Área: sem alvo, o dano não acerta ninguém' : 'não combina com efeitos nos seus personagens' });
  if (hasM && kind === 'support' && area !== 'none') main(HEAL_RE, (m, p, n) => { mend = Math.min(60, +n); return `${p}{cura}`; });
  else if (hasM) bad.push({ t: raw.match(HEAL_RE)[0].replace(/^[^\p{L}]+/u, ''), why: area === 'none' ? 'escolha uma Área: sem alvo, a cura não chega a ninguém' : item ? 'não combina com o dano ou com os efeitos no alvo' : 'num ataque, use (cura 5 deste personagem)' });
  // 4. quem recebe cada efeito: o que já estava na habilidade; num efeito novo, o que a frase diz antes dele
  const old = rowsOf(a, item).slice(), fxs = [], name = k => k.split(':')[1] || k, place = k => k.split(':')[0];
  let coin = false, before = '';
  const txt = bits.map(b => { if (typeof b === 'string') { before = b; return b; }
    const out = b.map(x => {
      if (x.coin) { coin = true; return '{moeda}'; }
      const ok = x.c.filter(e => fxFits(e.k, kind, area, item));
      if (!ok.length) { bad.push({ t: x.t.startsWith('\u0001') ? fxInfo(x.c[0].k).n : x.t, why: 'não vale com esta área ou com o resto da habilidade' }); return x.t + (x.sep || ''); }
      const was = x.c[0].put ? -1 : old.findIndex(o => o && ok.some(e => e.k === o.k)); let e = null;
      if (was >= 0) { e = ok.find(y => y.k === old[was].k); old[was] = null; }
      else { const all2 = /(^|[^\p{L}])(todos|seus|suas|aliados)(?![\p{L}])/iu.test(before.split(/[.!?]/).pop()); e = ok.find(y => mem[name(y.k)] === place(y.k)) || (all2 && ok.find(y => place(y.k) === 'allies')) || ok.find(y => place(y.k) !== 'allies') || ok[0]; }
      mem[name(e.k)] = place(e.k); delete e.put; fxs.push(e); return `{efeito ${fxs.length}}${x.sep || ''}`; }).join('');
    return `(${out})`; }).join('');
  return { txt, kind, dmg, mend, coin, fxs: fixFxs(fxs), bad };
}
// põe na habilidade o que foi lido do texto
function setSkill(a, text, item, mem) {
  const { bad, ...r } = readSkill(a, text, item, mem);
  Object.assign(a, noFx(), r, { note: '' }); return bad;
}
