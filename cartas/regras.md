# Regras do jogo e de balanceamento

Documento único das regras: como se joga (parte 1), como montar uma habilidade (parte 2) e quanto cada coisa custa de Vida
(parte 3). Atualizado em 21 de dezembro de 2026.

- No jogo, as regras de batalha aparecem em **Menu → Regras** (`showRules` em js/app.js) e são aplicadas pelo motor
  (js/engine.js). Os números ficam em `RULES` (js/data.js) e `E.TAC` (js/engine.js).
- O Editor calcula a Vida pela regra (`hpRule` em js/forge.js) e avisa quando a carta foge dela: é uma sugestão, não uma
  trava. As cartas já feitas não mudam sozinhas.
- `node tools/lab-balanceamento.js` confere os custos com milhares de partidas de robô contra robô. Uma carta balanceada
  vence perto de **50%** delas.

---

# Parte 1 — Regras da batalha

## Mesa, baralho e cartas

- **Baralho:** de 20 a 30 cartas, com até 3 cópias de cada (editável na Área do desenvolvedor → Economia).
- **Mão:** você começa com 5 cartas, sempre com pelo menos 1 personagem de 1 estrela (se o baralho tiver), e compra 1 por turno.
- **Mesa:** os dois jogadores dividem um tabuleiro de **4 colunas × 5 filas**. A sua primeira fila fica embaixo, a do
  adversário em cima, e a fila do meio é neutra.
- **Tipos de carta:** Personagens, Itens, Terrenos e Histórias. Colocar cartas, equipar Runas, usar Consumíveis e jogar
  Terrenos e Contos é grátis: não gasta pontos de ação.

## Colocar personagens

- Personagens e Missões entram numa casa vazia da **sua primeira fila**, **de costas**. Até desvirar, no seu próximo
  turno, nada deles conta (passivas e Runas) e eles não andam nem agem, mas podem ser atacados. O adversário não vê qual
  carta é.
- **Limite em campo:** o tabuleiro começa vazio, e o limite é o número do turno da partida, até 6. Quem começa joga os
  turnos 1, 3, 5… (1, 3, 5 personagens); o outro, os turnos 2, 4, 6… Não dá para passar a vez sem nenhuma carta sua na mesa.

## Estrelas e evolução

- Cada personagem tem de **1 a 3 estrelas**, no canto de cima da arte. A raridade (a estrela do rodapé:
  bronze, prata, ouro ou colorida) só muda a arte.
- A carta de **2 estrelas** aponta, no Editor ("Evolui de"), a de 1 estrela de quem ela evolui; a de **3 estrelas** aponta
  a de 2. Ela só entra em jogo **no lugar** dessa carta, se ela estiver em campo virada para cima: fica na mesma casa, com
  o dano, os estados e a Runa da outra (que vai para o descarte).
- Evoluir não gasta ponto de ação nem conta no limite de personagens em campo.

## Turno e pontos de ação

- A cada turno você tem **3 pontos de ação**. **Andar**, **atacar**, **curar** e **usar bônus** custam 1 ponto cada.
- Um personagem pode gastar todos os pontos sozinho, mas cada habilidade só pode ser usada uma vez por turno. A **Ação
  extra** dá mais 1 ponto.
- Sem pontos (ou sem nada que dê para fazer), a vez passa sozinha; o botão **Passar** encerra antes.
- Cada turno tem **60 segundos**. Deixar o tempo acabar 3 vezes seguidas numa partida online é derrota.

## Andar

- O **pé** na faixa da carta diz até quantas casas ela anda numa ação, por 1 ponto de ação, seja qual for a distância.
- Cada passo vai para uma das 8 casas em volta (pode fazer curva). Não dá para entrar numa casa ocupada nem passar por
  cima de ninguém. Missões não andam.

## Habilidades

- **Grau** é o nível da habilidade (a cor do símbolo: verde 1, amarelo 2, vermelho 3) e é a **recarga**: depois de
  usada, ela volta daqui a tantos turnos seus. Grau 1 = todo turno, grau 2 = a cada 2 turnos, grau 3 = a cada 3.
- **Alcance em casas:** corpo a corpo até 1 casa, meia distância até 2, distância até 3. A diagonal conta 1 casa.
- **Área:** **alvo único**; **perfuração** (todos no caminho entre quem usa e o alvo, o alvo incluído); **linha de frente** (o
  alvo e quem está à esquerda e à direita dele); ou **todos** (o alvo e as 8 casas em volta dele). Só o alvo precisa estar
  ao alcance.
- Habilidades de **Ataque** miram o adversário; as de **Suporte** (cura e estados positivos) miram os seus personagens,
  com a mesma área.
- **Símbolos da habilidade**, sempre na mesma ordem: a **bolinha** na faixa do nome é o grau; ao lado do nome vêm o **dano**, a
  **distância** (o número de casas com a seta curva; sem ela, é corpo a corpo) e a **área** (bolinha com uma ponta de cada lado =
  linha de frente; bolinha, bolinha e ponta da seta = perfuração; centro com setas em volta = todos; sem símbolo, é alvo único).
- O dano escrito na habilidade é o dano que ela causa: não há bônus escondido contra Raças ou Classes.
- **Passivas** valem o tempo todo, sem gastar ponto de ação.
- **Efeitos que duram** (estados) duram 2 turnos, a não ser que a carta diga outro número. Negativos acabam no fim do
  turno de quem sofre; positivos acabam no começo do próximo turno de quem recebeu. A lista está na parte 3.

## Itens

- **Consumíveis** (poções, bombas, pergaminhos…) fazem efeito uma vez e vão para o descarte. São lançados por você: não
  precisam de nenhum personagem. Nos que têm alvo, você escolhe em quem; os que atingem todos não pedem alvo.
- **Runas** você equipa num personagem seu: ficam nele até ele cair (e vão para o descarte junto). Cada etiqueta é um
  **Quando** e um **Efeito**. Cada personagem usa uma Runa: outra troca a antiga.

## Terrenos

- Vão numa casa vazia da sua primeira fila. Cada jogador tem **no máximo 1 terreno** na mesa ao mesmo tempo.
- Dão o efeito deles a quem a carta diz, só na área escrita na carta: as casas vizinhas, até 2 casas ao redor, a fila dele
  (a coluna, de cima a baixo) ou a linha dele (de um lado ao outro).
- O terreno base deixa você colocar personagens e Missões nas casas livres da área dele, e não só na primeira fila.
- Terrenos ocupam a casa, têm Vida e podem ser atacados (por habilidades de alvo único ou que atingem todos). Sem Vida,
  vão para o descarte de quem os jogou.

## Histórias

- **Contos** fazem um efeito uma vez (mover, tirar ou trazer personagens, trocar o terreno, aplicar ou tirar estados) e vão
  para o descarte. Só podem ser jogados com o **pré-requisito** cumprido.
- **Missões** são personagens que não lutam: ocupam uma casa, têm Vida e podem ser atacadas. Cada jogador tem no máximo 1
  Missão na mesa. Concluída a missão, a **recompensa** vale até o fim do jogo e a Missão sai do campo; se ela cair antes, a
  missão se perde.

## Fim da partida

- Personagem com 0 de Vida é nocauteado e sai da mesa.
- **Vence quem deixar o adversário sem cartas na mesa.** Se a partida chegar ao **turno 99**, termina empatada.

---

# Parte 2 — Como montar uma habilidade

As habilidades são **criadas à mão** no Editor. Raça e Classe são listas livres e não têm regras próprias.

- Comece por uma frase sobre o personagem ("um golem que fica mais perigoso quanto mais apanha") e escolha um ou dois
  efeitos que contem isso.
- Os efeitos vêm da base única (`FX_LIST` em js/data.js), a mesma dos itens: **estado**, **ação** na hora, **modificador**
  do golpe, condicional ou cura.
- **Texto curto e sempre igual.** "Causa 6 de dano e aplica Silenciado." O estado aparece pelo nome, com um verbo que diz
  quem recebe: **aplica** (alvo), **concede** (aliado), **ganha** (este personagem), **todos ganham** (todos os seus) e
  **em troca, aplica** (custo no aliado).
- **Só o que foge do padrão é escrito.** Sem número, vale a força padrão da tabela e 2 turnos. Diferente disso: "ganha
  Vampirismo +6 por 3 turnos", "aplica Lento por 1 turno (só Bestiais)".
- **Dano, Vida e escudo são só o número**, com + ou −, sem nome próprio, e levam sempre os turnos: "aplica −3 de Vida por 2
  turnos", "concede +5 de escudo por 1 turno". Na carta aparecem com o ícone. **+3 de Vida sem turnos é a cura na hora**; com
  turnos, a Vida muda no começo de cada turno. Antes do número cabe uma palavra livre, só de enfeite ("aplica incendiado −5
  de Vida por 2 turnos"). **+3 de Vida máxima** aumenta o máximo. Os nomes antigos (Perda de Vida, Mais
  dano, Menos escudo…) ainda são entendidos no Editor.
- **O texto é a habilidade.** No Editor, pegue o efeito no menu ☰ Efeitos ou escreva a frase; o resto do texto é livre.
- **Só para um grupo.** Um efeito pode valer só para uma Raça ou Classe ("todos ganham +3 de dano por 2 turnos (só Bestiais)"), e o golpe
  pode causar dano a mais se o alvo for de um grupo. Custa metade.
- O mesmo estado repetido vira um só, com os turnos somados. **Repetir o efeito** em quem já tem não soma: fica a maior
  força e o maior número de turnos. O Editor avisa quando os efeitos se anulam, se repetem ou não servem para nada.
- **Sem reações:** os efeitos não reagem entre si.

---

# Parte 3 — Balanceamento

## 1. Estrelas: Vida base e habilidades

| Estrelas | Vida base | Habilidades (uma das opções) |
|---|---|---|
| ★ | 40 | 1 ataque básico de grau 1 |
| ★★ | 45 | 1 de grau 1 com efeito · ou 1 básico de grau 1 + 1 de grau 2 |
| ★★★ | 50 | 1 de grau 1 com efeito + 1 de grau 2 com efeito · ou 1 de grau 1 com efeito + 1 de grau 2 + 1 de grau 3 |

Valores base das habilidades: **ataque pelo grau** (veja a seção 2; 6 também é o mínimo), **+3 de Vida** (cura) e **bônus ±3** (de dano ou de
escudo).

## 2. Grau: o nível da habilidade

O grau é escolhido no Editor: **quanto maior o grau, maior o tempo de recarga** (grau 1 todo turno, grau 2 a cada 2 turnos,
grau 3 a cada 3). Em troca, o **dano base** sobe, e esse dano a mais não custa Vida:

| Grau | Recarga | Dano base (sem custo) |
|---|---|---|
| 1 | todo turno | 6 |
| 2 | a cada 2 turnos | 9 |
| 3 | a cada 3 turnos | 12 |

No Editor, ao trocar o grau, o dano que estava na base do grau antigo vai para a base do grau novo.

Alguns efeitos têm **grau mínimo**, porque travariam o jogo se pudessem ser usados todo turno: Banir, Devolver à mão e
Isolado **3**; Silenciado, Mais uma habilidade, Recarregar e Imortalidade **2**.

## 3. O que desconta Vida

**O pé:** −3 de Vida a cada casa acima de 1 (pé 1 0, pé 2 −3, pé 3 −6, pé 4 −9).

**Função corpo a corpo:** o personagem com essa função (o atacante da frente, não o tanque nem o assassino) ganha **+3 de Vida**,
porque apanha antes de chegar no alvo. É posto à mão na carta; o Editor aceita até 3 de diferença da regra.

**Só a habilidade mais cara** é cobrada; as outras não custam nada.

| Parte | Custo |
|---|---|
| Alcance corpo a corpo | 0 |
| Alcance meia distância | −6 |
| Alcance à distância | −9 |
| Dano acima da base do grau | −1 a cada 3 de dano |
| +Vida na hora (no alvo, em si ou em todos os seus) | −1 por ponto |
| Bônus (±dano, ±escudo, +dano neste turno) | −1 a cada 3 pontos |

**A área** (igual em todos os graus, no ataque e no Suporte):

| Alvo único | Perfuração | Linha de frente | Todos |
|---|---|---|---|
| 0 | −6 | −6 | −9 |

**Metade:** efeito só para uma Raça ou Classe custa metade. Com **moeda** (cara ou coroa), os efeitos custam metade e o
dano conta como metade.

### Estados

Custo na força padrão, num alvo. A força e os turnos multiplicam: o dobro custa o dobro. Os estados de bônus (±dano e
±escudo) seguem a regra do bônus acima.

| | Tipo | Nome na carta | O que faz | Força padrão | Por turno | 2 turnos | No aliado (2 turnos) | Todos os seus (2 turnos) |
|---|---|---|---|---|---|---|---|---|
| 💔 | Negativo | **−4 de Vida** | perde 4 de Vida no começo de cada turno | 4 | −2,4 | −4,8 | | |
| ⬇ | Negativo | **−3 de dano** | causa −3 de dano | 3 | bônus | | | |
| 🎯 | Negativo | **−3 de escudo** | recebe +3 de dano | 3 | bônus | | | |
| 🚫 | Negativo | **Amaldiçoado** | não pode ser curado | — | −0,4 | −0,8 | | |
| ⏳ | Negativo | **Lento** | as habilidades levam 1 turno a mais para recarregar | — | −0,4 | −0,8 | | |
| ⏸ | Negativo | **Travado** | as habilidades não recarregam | — | −0,6 | −1,2 | | |
| 💫 | Negativo | **Silenciado** | não usa habilidades | — | −1,2 | −2,4 | | |
| ⛓ | Negativo | **Isolado** | não usa habilidades e perde as passivas | — | −1,2 | −2,4 | | |
| 😵 | Negativo | **Desorientado** | ao atacar, joga uma moeda: se der coroa, erra | — | −0,8 | −1,6 | | |
| 👁 | Negativo | **Rastreado** | perde Invisibilidade e não pode recebê-la | — | −0,4 | −0,8 | | |
| ⚔ | Positivo | **+3 de dano** | causa +3 de dano | 3 | bônus | | | |
| 🛡 | Positivo | **+3 de escudo** | recebe −3 de dano | 3 | bônus | | | |
| ◐ | Positivo | **Barreira** | recebe só 50% do dano | 50% | −1,6 | −3,2 | −4,8 | −11,2 |
| ✚ | Positivo | **+8 de Vida** | recupera 8 de Vida no começo de cada turno | 8 | −4 | −8 | −12 | −28 |
| 💞 | Positivo | **Vampirismo** | recupera 4 de Vida a cada ataque que acerta | 4 | −0,6 | −1,2 | −1,8 | −4,2 |
| ↩ | Positivo | **Refletir** | quem o ataca leva 25% do dano no lugar dele | 25% | −1,4 | −2,8 | −4,2 | −9,8 |
| ✨ | Positivo | **Bênção** | não recebe estados negativos | — | −0,4 | −0,8 | −1,2 | −2,8 |
| 🌫 | Positivo | **Invisibilidade** | não pode ser alvo do adversário | — | −7,2 | −14,4 | −21,6 | −50,4 |
| ☂ | Positivo | **Abrigo** | não pode ser alvo de habilidades à distância | — | −1,2 | −2,4 | −3,6 | −8,4 |
| 📣 | Positivo | **Provocação** | o próximo ataque do adversário tem que mirar nele | — | −0,4 | −0,8 | −1,2 | −2,8 |
| 💨 | Positivo | **Esquiva** | o próximo ataque que receber erra | — | −5,2 | −10,4 | −15,6 | −36,4 |
| ♾ | Positivo | **Imortalidade** | a Vida não cai abaixo de 1 | — | −6,8 | −13,6 | −20,4 | −47,6 |
| ⚓ | Positivo | **Firmeza** | não pode ser movido | — | −0,4 | −0,8 | −1,2 | −2,8 |
| 🌍 | Positivo | **Adaptação** | ignora o efeito do terreno | — | −0,4 | −0,8 | −1,2 | −2,8 |

- **Onde:** no alvo ou em si ×1 · no aliado escolhido (Suporte) ×1,5 · em todos os seus ×3,5.
- **Negativo em área** (no adversário): perfuração ×2 · linha de frente ×4 · todos ×5.
- **Positivo em área** (Suporte): perfuração ×1 · linha de frente ×1,5 · todos ×2.
- Invisibilidade, Imortalidade e Esquiva em todos os seus quase não cabem numa carta: é de propósito, elas param a partida.

### Ações

Custo de uma vez. As que miram personagens multiplicam pela área do Suporte (perfuração ×1, linha de frente ×1,5, todos ×2).

| Ação | Custo |
|---|---|
| Banir (vai para o descarte) | −22 |
| Trocar a vida | −12 |
| Itens de cura voltam | −10 |
| Devolver à mão | −4,8 |
| Mais uma habilidade (este personagem) | −4,8 |
| Mais uma habilidade | −4 |
| Reabastecer | −4 por carta (padrão 3 = −12) |
| Drenar vida | −3,6 |
| Ganhar vida ao causar dano (todos os seus) | −2,4 por turno (padrão 2 = −4,8) |
| Tirar estados positivos | −1,2 |
| Recarregar habilidades | −1,2 |
| Recarregar (este personagem) | −1,2 |
| Comprar cartas | −0,8 por carta (padrão 2 = −1,6) |
| +Dano neste turno | bônus: −1 a cada 3 pontos (padrão 3 = −1) |
| Ferir a Vida máxima | −0,32 por ponto (padrão 6 = −1,9) |
| Armadilha | −0,3 por ponto (padrão 9 = −2,7) |
| Ignorar defesa | −1,2 |
| Ignorar Provocação | −0,4 |
| Sacrifício (perde Vida) | 0 |
| Todas as outras (Mudar de lugar, Empurrar, Tirar estados negativos, Buscar personagem, Clonar habilidade, Trocar o terreno…) | −0,8 |

### Condicionais

Uma fórmula só: **[quem] [o que se mede] [sinal] [valor]**, e depois da vírgula os efeitos. Na carta fica por extenso:
"Se o Alvo tiver menos de 10 de Vida, +3 de dano."

| Peça | Opções |
|---|---|
| Quem | Jogador, Adversário, Carta (a que usa a habilidade), Alvo |
| O que se mede na Carta ou no Alvo | Vida, dano, escudo, movimento; no Alvo também a distância até a Carta |
| O que se mede no Jogador ou no Adversário | cartas em campo, na mão, no descarte, descartadas neste turno, compradas neste turno |
| Sinal | "menos de" (<), "mais de" (>), "exatamente" (=) |
| Valor | um número, uma porcentagem da Vida ("menos de 50% da Vida") ou a mesma medida do outro ("mais Vida que a Carta") |
| VS | "Se o Alvo for do Elemento Fogo", "for da Raça Bestiais", "for da Classe Vanguarda", "tiver um efeito negativo", "tiver o efeito Lento" |
| Efeito | qualquer efeito; +N de dano aumenta o golpe e +N de Vida cura na hora (o alvo, num Suporte; quem usa, num Ataque) |

- **Dano** é o maior dano entre as habilidades do personagem e **escudo** é o total, os dois já com passivas e efeitos.
- **Cartas em campo** são só os personagens: Terrenos e Missões não contam.
- A condição é vista **antes** do golpe. Em área, vale alvo por alvo; os efeitos que não são no alvo valem uma vez, se pelo menos um alvo cumprir.
- **Custo em Vida:** metade do que o efeito custaria sem a condição (+3 de dano = −0,5; na linha de frente e em todos, o dobro).

### Passivas

Valem o tempo todo; o nome é livre. Passivas são sempre cobradas (não entram na regra da habilidade mais cara).

| Passiva | Na carta | Por ponto | Exemplo |
|---|---|---|---|
| +Escudo | +N de escudo (recebe −N de dano) | −1,2 | 3 = −3,6 |
| Refletir | Quem o ataca recebe N de dano | −1,6 | 4 = −6,4 |
| +Vida | +N de Vida por turno | −1,6 | 4 = −6,4 |
| +Dano | +N de dano | −1,6 | 3 = −4,8 |
| +Dano nos seus outros | Seus outros personagens: +N de dano | −4,8 | 3 = −14,4 |
| −Escudo | −N de escudo (recebe +N de dano) | +1,2 (devolve) | 3 = +3,6 |

## 4. Exemplos

| Carta | Habilidade mais cara | Conta | Vida |
|---|---|---|---|
| ★, pé 1 | 6 de dano, alvo único, à distância, grau 1 | 40 − 9 − 2 | **29** |
| ★, pé 2 | 6 de dano, alvo único, corpo a corpo, grau 1 | 40 − 2 − 3 | **35** |
| ★★, pé 1 | 9 de dano corpo a corpo e aplica −4 de Vida por 2 turnos, grau 1 | 45 − 3 − 4,8 | **37** |
| ★★, pé 1 | Suporte: +6 de Vida em perfuração, meia distância, grau 2 | 45 − 6 − 6 − 6 | **27** |
| ★★★, pé 2 | 12 de dano em todos, à distância, grau 3 (a base do grau 3 é 12) | 50 − 9 − 9 − 3 | **29** |
| ★★★, pé 1 | 12 de dano em todos, à distância, grau 1 (6 acima da base) | 50 − 9 − 4 − 9 | **28** |

## 5. Cartas de terreno

O terreno não segue as contas acima: ele não tem habilidades, só um efeito que vale enquanto estiver em jogo.

- **Vida pela raridade:** Bronze 20, Prata 25, Ouro 30, Colorido 35 (15 + 5 por raridade). O Editor avisa quando a Vida é
  outra.
- **Efeito:** um dos que duram, menos os que travariam a partida (não usar habilidades, não poder ser alvo, atrair os
  ataques), com a força escolhida no Editor. Vale para os personagens de quem jogou, os do adversário ou todos, na área
  escrita na carta. Um personagem que já tem o mesmo estado por outra carta fica com o dele.
- **Cenário:** enquanto está em jogo, a arte da carta de terreno vira o fundo da batalha; sem terreno (ou sem arte), vale o
  cenário base (o primeiro da aba Cenários).

## 6. Limites

- Os itens ficam fora desta regra (sem custo de Vida nem grau), mas usam a mesma base de efeitos das habilidades.
- As tabelas de estados, ações, condições e passivas foram medidas na regra antiga (Vida base 55 a 70, dano base 15) e
  multiplicadas por 0,4, o mesmo fator do dano (15 → 6). Ainda não foram medidas de novo no simulador.
- O robô das partidas simuladas não sabe usar bem algumas ações (Devolver à mão, ação extra, Limpar, Igualar a vida…). O
  custo delas foi escolhido à mão.
