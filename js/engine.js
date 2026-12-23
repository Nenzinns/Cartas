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
