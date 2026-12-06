/* =========================================================
   MOTOR DA BATALHA — só as regras, sem tela
   - O estado da partida (`g`) é um objeto simples (dá para guardar em JSON e mandar pela rede).
   - Cada jogada é uma função E.xxx(g, …) que confere se é válida, muda o estado e devolve uma
     lista de acontecimentos (events) para a tela animar. Jogada inválida: { ok: false, why }.
   - Os sorteios usam uma semente guardada no estado: a mesma partida com as mesmas jogadas dá
     sempre o mesmo resultado (no seu aparelho, no do oponente e no servidor).
   Depende só de js/data.js (RULES, STATUS, PASSIVES, matchup, atksOf…). Funciona no navegador e no Node.
   Campo de cada lado: índices 0-2 = linha de frente, 3-5 = linha de trás (índice % 3 = a fila).
   Por turno o jogador coloca personagens e usa itens à vontade, mas só 1 personagem age (RULES.actionsPerTurn
   habilidades) e, com RULES.endTurnOnAct, agir encerra o turno. Depois de usada, a habilidade recarrega por tantos turnos do jogador quanto o seu nível (x.cd).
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
  const hpLeft = x => C(x).hp - x.dmg;
  const hasSt = (x, k) => !!(x.st[k] > 0);
  // força do efeito k em x (0 = não tem) e a soma com sinal de um campo ('out' ou 'inc') de todos os efeitos
  const stPow = (x, k) => (hasSt(x, k) ? (x.sv && x.sv[k] && x.sv[k].n) || STATUS[k].pow || 0 : 0);
  const modOf = (x, f) => Object.keys(x.st).reduce((v, k) => v + (STATUS[k][f] || 0) * stPow(x, k), 0);
  // dano a mais por causa do elemento de quem ataca (Molhado: Eletricidade)
  const weakMod = (aCard, d) => Object.keys(d.st).reduce((v, k) => v + (STATUS[k].weak === aCard.type ? stPow(d, k) : 0), 0);
  // o efeito k não pega em x agora? (Molhado: Queimado)
  const immune = (x, k) => Object.keys(x.st).some(j => hasSt(x, j) && STATUS[j].blocks === k);
  // soma das passivas k da carta de x (Couraça, Espinhos, Vigor, Liderança)
  const pasOf = (x, k) => ((C(x) && C(x).passives) || []).reduce((v, p) => v + (p.k === k ? +p.n || 0 : 0), 0);
  // turnos que faltam para a habilidade ai de x recarregar (0 = pronta)
  const cdOf = (x, ai) => (x.cd && x.cd[ai]) || 0;
  const lvlOf = atk => Math.min(3, Math.max(1, +atk.lvl || +atk.pa || 1));
  // espaços vizinhos: os lados na mesma linha e quem está à frente/atrás
  const neighbors = i => [i % 3 > 0 ? i - 1 : -1, i % 3 < 2 ? i + 1 : -1, i < 3 ? i + 3 : i - 3].filter(j => j >= 0);
  const negOf = x => Object.keys(x.st).filter(k => STATUS[k].neg);
  const isChar = x => !!C(x) && C(x).kind === 'criatura';
  // quantos personagens o jogador pode ter em campo agora: 1 na preparação e no 1º turno dele, +1 a cada turno, até RULES.fieldMax
  const fieldLimit = (g, who) => Math.min(RULES.fieldMax || 6, Math.max(1, g[who].turns));
  const canPlaceMore = (g, who) => g[who].field.includes(null) && occupied(g[who]).length < fieldLimit(g, who);
  const atkOf = (x, ai) => atksOf(C(x))[ai];
  // lado que a habilidade mira: ataque = oponente, suporte = os seus personagens
  const aimSide = (g, who, atk) => (atk.support ? g[who] : g[other(who)]);
  // espaços que o jogador pode tocar como alvo (null = sem escolha)
  function clickTargets(g, who, idx, ai) {
    const a = g[who].field[idx]; if (!a) return [];
    const atk = atkOf(a, ai), o = aimSide(g, who, atk);
    if (atk.area !== 'single' && atk.area !== 'line') return null;
    const pool = C(a).range === 'melee' && !atk.support ? frontRow(o) : [0, 1, 2, 3, 4, 5];
    return pool.filter(i => o.field[i]);
  }
  // quem é atingido de fato (no lado `o`, a partir do alvo t)
  function hitsFor(atk, o, t) {
    if (atk.area === 'single') return t == null ? [] : [t];
    if (atk.area === 'line') return t == null ? [] : [t % 3, (t % 3) + 3].filter(i => o.field[i]);
    if (atk.area === 'front') return frontRow(o).filter(i => o.field[i]);
    if (atk.area === 'all') return occupied(o);
    return [];
  }
  // Liderança dos outros personagens do lado de quem ataca
  const leadOf = (s, a) => occupied(s).reduce((v, i) => v + (s.field[i] !== a ? pasOf(s.field[i], 'lider') : 0), 0);
  function calcDmg(g, who, a, atk, d) {
    if (!atk.dmg) return 0;
    let v = atk.dmg + g[who].buff + modOf(a, 'out') + modOf(d, 'inc') + weakMod(C(a), d) + leadOf(g[who], a);
    v += matchup(C(a), C(d)).total;     // Elemento + Raça + Classe (+1 a +7 cada)
    v -= pasOf(d, 'couraca');            // passiva Couraça
    return Math.max(0, v);
  }
  // por que essa habilidade não pode ser usada agora ('' = pode)
  function whyNot(g, who, idx, ai) {
    const s = g[who], a = s.field[idx]; if (!a) return 'Sem personagem';
    const atk = atkOf(a, ai); if (!atk) return 'Habilidade inexistente';
    if (g.phase !== 'main' || g.cur !== who) return 'Não é o seu turno';
    if (s.acted && s.acted !== a.uid) return 'Outro personagem já agiu neste turno';
    if ((s.acts || 0) >= (RULES.actionsPerTurn || 1)) return 'Já agiu neste turno';
    if ((a.used || []).includes(ai)) return 'Já usada neste turno';
    const cd = cdOf(a, ai); if (cd > 0) return `Recarregando (${cd === 1 ? '1 turno' : cd + ' turnos'})`;
    if (hasSt(a, 'atordoado')) return 'Atordoado';
    if (atk.area !== 'none' && !atk.support && !occupied(g[other(who)]).length) return 'Sem alvos';
    const ct = clickTargets(g, who, idx, ai);
    if (ct && !ct.length) return 'Sem alvos ao alcance';
    return '';
  }
  const canAttack = (g, who, idx, ai) => !whyNot(g, who, idx, ai);
  // dano de uma carta em outra, sem partida (para o Editor): habilidade + afinidade − Couraça
  const previewDmg = (aCard, atk, dCard) => (atk.dmg ? Math.max(0, atk.dmg + matchup(aCard, dCard).total - (dCard.passives || []).reduce((v, p) => v + (p.k === 'couraca' ? +p.n || 0 : 0), 0)) : 0);
  const canAnyAttack = (g, who, idx) => !!g[who].field[idx] && atksOf(C(g[who].field[idx])).some((_, ai) => canAttack(g, who, idx, ai));
  // itens: em quem dá para usar (null = sem alvo)
  function itemTargets(s, c) {
    if (c.effect === 'heal') return occupied(s).filter(i => s.field[i].dmg > 0);
    if (c.effect === 'cleanse') return occupied(s).filter(i => negOf(s.field[i]).length);
    if (c.effect === 'ready') return occupied(s).filter(i => Object.values(s.field[i].cd || {}).some(v => v > 0));
    return null;
  }
  function itemOk(s, c) {
    const t = itemTargets(s, c); if (t) return t.length > 0;
    if (c.effect === 'draw') return s.deck.length > 0;
    if (c.effect === 'seek') return s.deck.some(isChar);
    if (c.effect === 'buff') return occupied(s).length > 0;
    return true;
  }
  // ainda dá para fazer alguma coisa no turno? (colocar personagem, usar item ou alguma habilidade)
  const canDoAnything = (g, who) => g.phase === 'main' && g.cur === who &&
    (g[who].hand.some((_, hi) => canPlay(g, who, hi)) || occupied(g[who]).some(idx => canAnyAttack(g, who, idx)));
  function canPlay(g, who, hi) {
    const s = g[who], h = s.hand[hi]; if (!h) return false;
    if (g.phase === 'setup') return isChar(h) && canPlaceMore(g, who) && !(g.ready && g.ready[who]);
    if (g.phase !== 'main' || g.cur !== who) return false;
    return isChar(h) ? canPlaceMore(g, who) : itemOk(s, C(h));
  }

  /* ---------------- criação da partida ---------------- */
  const mkInst = (g, id) => ({ uid: g.uid++, id, dmg: 0, st: {}, sv: {}, cd: {}, used: [], played: 0 });
  function newSide(g, p) {
    return { name: p.name || '', type: p.type || '', deck: shuffle(g, (p.ids || []).filter(id => cardOf(id)).map(id => mkInst(g, id))),
      hand: [], field: Array(6).fill(null), discard: [], turns: 0, acts: 0, acted: null, buff: 0 };
  }
  const drawN = (s, n) => { let k = 0; for (; k < n && s.deck.length; k++) s.hand.push(s.deck.shift()); return k; };
  // mão inicial: garante pelo menos 1 personagem
  function drawOpening(g, s) {
    const bi = s.deck.findIndex(isChar);
    if (bi >= 0) s.hand.push(s.deck.splice(bi, 1)[0]);
    shuffle(g, s.deck); drawN(s, RULES.hand - s.hand.length);
  }
  // { seed, me: { name, type, ids }, op: { name, type, ids } }
  function create(opt) {
    const g = { v: 1, seed: opt.seed != null ? opt.seed >>> 0 : newSeed(), rng: 0, uid: 1, turn: 0, cur: null, phase: 'setup', winner: null };
    g.rng = g.seed;
    g.me = newSide(g, opt.me); g.op = newSide(g, opt.op);
    drawOpening(g, g.me); drawOpening(g, g.op);
    return g;
  }

  /* ---------------- jogadas ---------------- */
  const fail = why => ({ ok: false, why, events: [] });
  const ok = events => ({ ok: true, events });
  // st = turnos que faltam; sv = força (n) e chance de espalhar (c). Repetir o efeito fica com o maior de cada um.
  function addStatus(x, k, t, n, c) {
    if (immune(x, k)) return false;
    const S2 = STATUS[k], old = hasSt(x, k) ? { n: stPow(x, k), c: (x.sv[k] && x.sv[k].c) || 0 } : { n: 0, c: 0 };
    x.st[k] = Math.max(x.st[k] || 0, t);
    if (S2.pow) x.sv[k] = { n: Math.max(old.n, n || S2.pow), c: Math.max(old.c, c || 0) };
    if (S2.blocks) delete x.st[S2.blocks];
    return true;
  }
  // o fogo de quem já estava queimando tenta passar para 1 vizinho; quem pega queima pelos turnos que faltam ao outro
  function spreadStatus(g, s) {
    for (const k in STATUS) {
      if (!STATUS[k].spread) continue;
      occupied(s).filter(i => hasSt(s.field[i], k)).forEach(i => {
        const x = s.field[i], v = x.sv[k]; if (!v || !v.c) return;
        const near = neighbors(i).filter(j => s.field[j] && !hasSt(s.field[j], k) && !immune(s.field[j], k));
        if (near.length && rand(g) * 100 < v.c) addStatus(s.field[near[Math.floor(rand(g) * near.length)]], k, x.st[k], v.n, v.c);
      });
    }
  }

  // colocar personagem da mão num espaço vazio (na preparação ou no seu turno)
  function place(g, who, hi, slot) {
    const s = g[who], h = s.hand[hi];
    if (!h || !isChar(h)) return fail('Só personagens vão para o campo');
    if (!(slot >= 0 && slot < 6) || s.field[slot]) return fail('Espaço ocupado');
    if (g.phase === 'main' && g.cur !== who) return fail('Não é o seu turno');
    if (g.phase !== 'setup' && g.phase !== 'main') return fail('A partida acabou');
    if (g.phase === 'setup' && g.ready && g.ready[who]) return fail('Você já está pronto');
    if (occupied(s).length >= fieldLimit(g, who)) { const n = fieldLimit(g, who); return fail(`Limite de ${n} ${n === 1 ? 'personagem' : 'personagens'} em campo agora (aumenta 1 a cada turno seu, até ${RULES.fieldMax || 6})`); }
    s.hand.splice(hi, 1); s.field[slot] = h; h.played = g.turn; h.used = []; h.cd = {};
    return ok([{ t: 'place', who, uid: h.uid }]);
  }
  // durante a preparação: devolver à mão
  function unplace(g, who, slot) {
    const s = g[who], x = s.field[slot];
    if (g.phase !== 'setup' || !x) return fail('Só na preparação');
    if (g.ready && g.ready[who]) return fail('Você já está pronto');
    s.field[slot] = null; s.hand.push(x);
    return ok([]);
  }
  // fim da preparação: sorteia quem começa e abre o primeiro turno
  function start(g) {
    if (g.phase !== 'setup') return fail('Já começou');
    if (!occupied(g.me).length || !occupied(g.op).length) return fail('Coloque pelo menos 1 personagem');
    const first = rand(g) < 0.5 ? 'me' : 'op';
    g.phase = 'main';
    return ok([{ t: 'first', who: first }, ...beginTurn(g, first)]);
  }
  // "Pronto" de um jogador na preparação. Quando os dois estão prontos, a partida começa (sorteia quem joga primeiro).
  function ready(g, who) {
    if (g.phase !== 'setup') return fail('Já começou');
    if (!occupied(g[who]).length) return fail('Coloque pelo menos 1 personagem');
    g.ready = g.ready || { me: false, op: false };
    if (g.ready[who]) return fail('Você já está pronto');
    g.ready[who] = true;
    if (g.ready.me && g.ready.op) return start(g);
    return ok([{ t: 'ready', who }]);
  }
  // usar item (cartas utilizáveis: à vontade)
  function useItem(g, who, hi, slot) {
    const s = g[who], h = s.hand[hi]; if (!h) return fail('Carta inexistente');
    const c = C(h);
    if (g.phase !== 'main' || g.cur !== who) return fail('Não é o seu turno');
    if (isChar(h) || !itemOk(s, c)) return fail('Não há efeito para usar agora');
    const tt = itemTargets(s, c);
    if (tt && !tt.includes(slot)) return fail('Alvo inválido');
    s.hand.splice(hi, 1); s.discard.push(h);
    const t = tt ? s.field[slot] : null, pops = {};
    switch (c.effect) {
      case 'draw': drawN(s, c.n); break;
      case 'heal': { const v = Math.min(t.dmg, c.n); t.dmg -= v; pops[t.uid] = { txt: `+${v}`, heal: true }; break; }
      case 'cleanse': negOf(t).forEach(k => delete t.st[k]); pops[t.uid] = { txt: 'Curado', heal: true }; break;
      case 'buff': s.buff += c.n; break;
      case 'ready': t.cd = {}; pops[t.uid] = { txt: '↻', heal: true }; break;
      case 'seek': {
        const pool = s.deck.filter(isChar);
        if (pool.length) { const pick = pool[Math.floor(rand(g) * pool.length)]; s.deck.splice(s.deck.indexOf(pick), 1); s.hand.push(pick); shuffle(g, s.deck); }
        break;
      }
    }
    return ok([{ t: 'item', who, name: c.name, pops }]);
  }
  // usar uma habilidade (gasta a ação do turno). t = espaço escolhido como alvo (quando há escolha)
  function attack(g, who, idx, ai, t) {
    const why = whyNot(g, who, idx, ai); if (why) return fail(why);
    const s = g[who], ow = other(who), o = g[ow], a = s.field[idx], atk = atkOf(a, ai);
    const aim = aimSide(g, who, atk), ct = clickTargets(g, who, idx, ai);
    if (ct) { if (t == null) t = ct[0]; if (!ct.includes(t)) return fail('Alvo fora de alcance'); }
    s.acts = (s.acts || 0) + 1; s.acted = a.uid; (a.used = a.used || []).push(ai);
    (a.cd = a.cd || {})[ai] = lvlOf(atk);   // recarga: volta daqui a "nível" turnos do jogador
    const ev = [];
    let land = true;
    if (atk.fx.coin) { land = rand(g) < 0.5; ev.push({ t: 'coin', land }); }
    const hits = atk.area === 'none' ? [] : hitsFor(atk, aim, t);
    ev.push({ t: 'use', who, uid: a.uid, name: atk.name, card: C(a).name });
    const fx = {}, pops = {};
    const heal = (x, n) => { const v = Math.min(x.dmg, n); if (v) { x.dmg -= v; pops[x.uid] = { txt: `+${v}`, heal: true }; } };
    if (atk.support) hits.forEach(i => {   // suporte: cura e efeitos positivos nos seus personagens
      const x = s.field[i]; if (!x) return;
      if (!land) { pops[x.uid] = { txt: 'Errou' }; return; }
      if (atk.fx.aid) { addStatus(x, ...atk.fx.aid); pops[x.uid] = { txt: STATUS[atk.fx.aid[0]].ic, heal: true }; }
      if (atk.fx.mend) heal(x, atk.fx.mend);
    });
    let thorns = 0;
    if (!atk.support) hits.forEach(i => {
      const d = o.field[i]; if (!d) return;
      const dmg = land ? calcDmg(g, who, a, atk, d) : 0;
      d.dmg += dmg;
      if (dmg) thorns += pasOf(d, 'espinhos');   // passiva Espinhos: quem acertou recebe dano de volta
      const stuck = !!(land && atk.fx.hit && addStatus(d, ...atk.fx.hit));
      fx[d.uid] = dmg ? 'shake' : '';
      const mu = matchup(C(a), C(d)).total + weakMod(C(a), d);
      pops[d.uid] = { txt: dmg ? `-${dmg}${mu >= 15 ? '!' : ''}` : (stuck ? STATUS[atk.fx.hit[0]].ic : land && atk.fx.hit ? 'Imune' : 'Errou') };
    });
    if (thorns) a.dmg += thorns;
    if (atk.fx.self) addStatus(a, ...atk.fx.self);
    if (atk.fx.allies) s.field.forEach(x => { if (x) { addStatus(x, ...atk.fx.allies); pops[x.uid] = { txt: STATUS[atk.fx.allies[0]].ic, heal: true }; } });
    if (atk.fx.heal) heal(a, atk.fx.heal);
    if (atk.fx.healAll) s.field.forEach(x => x && heal(x, atk.fx.healAll));
    if (atk.fx.self) pops[a.uid] = pops[a.uid] || { txt: STATUS[atk.fx.self[0]].ic, heal: true };
    if (thorns) { pops[a.uid] = { txt: `-${thorns}` }; fx[a.uid] = 'shake'; }
    ev.push({ t: 'hits', fx, pops });
    ev.push(...removeKOs(g, ow, who));
    if (thorns && g.phase !== 'over') ev.push(...removeKOs(g, who, ow));
    // agir é a última coisa do turno: a vez passa sozinha (e conta como ter jogado a tempo)
    if (RULES.endTurnOnAct && g.phase === 'main') { if (g.strikes) g.strikes[who] = 0; ev.push(...passTurn(g, who)); }
    return ok(ev);
  }
  // tira do campo quem chegou a 0 PV; perde quem ficar sem cartas na mesa
  function removeKOs(g, w, killer) {
    const s = g[w], dead = occupied(s).filter(i => hpLeft(s.field[i]) <= 0);
    if (!dead.length) return [];
    // ghosts: cópia de quem caiu, para a tela mostrar o nocaute antes de tirar do campo
    const ev = [{ t: 'ko', side: w, uids: dead.map(i => s.field[i].uid), names: dead.map(i => C(s.field[i]).name),
      ghosts: dead.map(i => [i, JSON.parse(JSON.stringify(s.field[i]))]) }];
    dead.forEach(i => { s.discard.push(s.field[i]); s.field[i] = null; });
    if (!occupied(s).length) { g.phase = 'over'; g.winner = killer; ev.push({ t: 'empty', side: w }, { t: 'over', winner: killer }); }
    return ev;
  }
  // começo do turno: o fogo se espalha, veneno/queimadura/regeneração/Vigor, efeitos positivos acabam,
  // as habilidades recarregam (menos as de quem está Enlameado) e compra 1 carta
  function beginTurn(g, who) {
    const s = g[who];
    g.cur = who; g.turn++; s.turns++; s.buff = 0; s.acts = 0; s.acted = null;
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
        if (S2.tick > 0 && x.dmg > 0) { const v = Math.min(x.dmg, n); x.dmg -= v; if (!hurt.length) pops[x.uid] = { txt: `+${v}`, heal: true }; }
        if (!S2.neg && --x.st[k] <= 0) delete x.st[k];
      }
      const vg = pasOf(x, 'vigor');   // passiva Vigor
      if (vg && x.dmg > 0) { const v = Math.min(x.dmg, vg); x.dmg -= v; if (!hurt.length) pops[x.uid] = { txt: `+${v}`, heal: true }; }
    });
    if (Object.keys(pops).length) ev.push({ t: 'ticks', pops });
    ev.push(...removeKOs(g, who, other(who)));
    if (g.phase === 'over') return ev;
    drawN(s, 1);
    return ev;
  }
  // encerrar o turno: efeitos negativos de quem jogou diminuem; vez do outro
  function endTurn(g, who) {
    if (g.phase !== 'main' || g.cur !== who) return fail('Não é o seu turno');
    if (g.strikes) g.strikes[who] = 0;   // encerrou o turno a tempo: zera os tempos esgotados seguidos
    return ok(passTurn(g, who));
  }
  // passa a vez: efeitos negativos de quem jogou diminuem; começa o turno do outro
  function passTurn(g, who) {
    g[who].field.forEach(x => { if (x) for (const k in x.st) if (STATUS[k].neg && --x.st[k] <= 0) delete x.st[k]; });
    return beginTurn(g, other(who));
  }
  // tempo esgotado (partidas online; o servidor confere o relógio antes de aceitar).
  // No turno: passa a vez; quem deixar o tempo acabar RULES.strikesToLose vezes seguidas perde.
  // Na preparação: coloca os personagens da mão e fica pronto (sem nenhum personagem, perde).
  function timeout(g, who) {
    if (g.phase === 'setup') {
      if (g.ready && g.ready[who]) return fail('Já está pronto');
      const s = g[who];
      for (let i = s.hand.length - 1; i >= 0; i--) if (isChar(s.hand[i]) && canPlaceMore(g, who)) place(g, who, i, s.field.indexOf(null));
      if (!occupied(s).length) { g.phase = 'over'; g.winner = other(who); return ok([{ t: 'timeout', who }, { t: 'over', winner: g.winner, abandoned: who }]); }
      const r = ready(g, who);
      return ok([{ t: 'timeout', who }, ...r.events]);
    }
    if (g.phase !== 'main' || g.cur !== who) return fail('Não é o turno dele');
    g.strikes = g.strikes || { me: 0, op: 0 };
    const n = ++g.strikes[who], max = RULES.strikesToLose || 3;
    if (n >= max) { g.phase = 'over'; g.winner = other(who); return ok([{ t: 'timeout', who, n, max }, { t: 'over', winner: g.winner, abandoned: who }]); }
    return ok([{ t: 'timeout', who, n, max }, ...passTurn(g, who)]);
  }
  // quem precisa agir agora (para o relógio e o aviso de "sua vez")
  const waitingFor = g => (g.phase === 'setup' ? ['me', 'op'].filter(w => !(g.ready && g.ready[w])) : g.phase === 'main' ? [g.cur] : []);
  // desistir
  function concede(g, who) {
    if (g.phase === 'over') return fail('A partida acabou');
    g.phase = 'over'; g.winner = other(who);
    return ok([{ t: 'over', winner: g.winner, conceded: who }]);
  }

  return {
    setCards, card: C, rand, shuffle, newSeed,
    other, side, occupied, frontRow, hpLeft, stPow, modOf, weakMod, immune, pasOf, cdOf, lvlOf, hasSt, negOf, isChar, atkOf, aimSide, fieldLimit, canPlaceMore,
    clickTargets, hitsFor, calcDmg, previewDmg, whyNot, canAttack, canAnyAttack, canDoAnything, itemTargets, itemOk, canPlay,
    create, place, unplace, ready, start, useItem, attack, endTurn, timeout, concede, waitingFor,
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = E;
