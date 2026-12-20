# Regras de balanceamento das cartas

Regra em vigor desde 13 de dezembro de 2026. As habilidades são **criadas à mão** no Editor; a fórmula de Traços saiu, e a
antiga Matriz (`cartas/matriz-habilidades.md`) ficou só como caderno de ideias. O Editor calcula a Vida pela regra
(`hpRule` em js/forge.js) e avisa quando a carta foge dela: é uma sugestão, não uma trava. Uma carta balanceada vence
perto de **50%** das partidas simuladas.

## 0. Como montar uma habilidade

- Comece por uma frase sobre o personagem ("um golem que fica mais perigoso quanto mais apanha") e escolha um ou dois
  efeitos que contem isso.
- Os efeitos vêm da base única (`FX_LIST` em js/data.js), a mesma dos itens: **estado**, **ação** na hora,
  **modificador** do golpe, dano com condição ou cura.
- O mesmo estado repetido vira um só, com os turnos somados. O Editor avisa quando os efeitos se anulam, se repetem ou
  não servem para nada.
- **Texto curto e sempre igual.** "Causa 15 de dano e aplica Silenciado." O estado aparece pelo nome, com um verbo que diz
  quem recebe: **aplica** (alvo), **concede** (aliado), **ganha** (este personagem), **todos ganham** (todos os seus) e
  **em troca, aplica** (custo no aliado). Negativo é como o alvo fica (Silenciado); positivo é o que se ganha (Fúria).
- **Só o que foge do padrão é escrito.** Sem número, vale a força padrão da tabela e 2 turnos. Diferente disso:
  "aplica Envenenado −6 por 3 turnos", "ganha Fúria por 1 turno (só Bestiais)".
- **O texto é a habilidade.** No Editor, pegue o efeito no menu ☰ Efeitos ou escreva a frase; o resto do texto é livre.
- **Raça, Classe e Elemento.** Um efeito pode valer **só para** um grupo ("todos ganham Fúria (só Bestiais)"), e o golpe
  pode causar **dano a mais se o alvo for** de um grupo. A passiva Liderança também aceita. Custa metade.
- **Repetir o efeito** em quem já tem não soma: fica a maior força e o maior número de turnos.
- **Turnos:** "1 turno" vale um turno inteiro de uso. Causar mais dano, receber mais dano, ganhar vida ao acertar, ignorar
  defesa e atingir a fila, quando dados por um **ataque**, contam a partir do próximo turno de quem atacou, porque atacar
  encerra o turno. Em Suporte e em itens, usados antes de atacar, contam já neste turno.
- **Sem reações:** os efeitos não reagem entre si nem com o Elemento.
- O custo de uma habilidade é a soma do golpe e dos efeitos dela, pelas tabelas abaixo.

## 1. Estrelas: habilidades e evolução

Regra de 19 de dezembro de 2026. Cada personagem tem de 1 a 3 **estrelas**; a raridade ficou só para a arte.

| Estrelas | Habilidades (uma das opções) |
|---|---|
| ★ | 1 ataque básico de grau 1 |
| ★★ | 1 ataque de grau 1 com efeito · ou 1 básico de grau 1 + 1 de grau 2 |
| ★★★ | 1 de grau 1 com efeito + 1 de grau 2 com efeito · ou 1 de grau 1 com efeito + 1 de grau 2 + 1 de grau 3 |

A carta de 2 estrelas aponta (no Editor, "Evolui de") a de 1 estrela de quem ela evolui; a de 3 estrelas aponta a de 2. Ela só
entra em jogo **no lugar** dessa carta, se ela estiver em campo virada para cima: fica na mesma casa, com o dano, os estados e
a Runa da outra (que vai para o descarte). Evoluir não gasta ponto de ação nem conta no limite de campo.

## 2. Vida: a base do cálculo

Regra de 19 de dezembro de 2026. Todo personagem começa com a Vida base das estrelas, e o que ele tem desconta Vida.

| Estrelas | Vida base |
|---|---|
| ★ | 30 |
| ★★ | 40 |
| ★★★ | 50 |

Valores base das habilidades: **ataque 6** (também é o mínimo), **cura 3** e **bônus ±3** (Mais dano, Mais escudo, Menos dano,
Menos escudo e Mais dano neste turno).

## 3. Grau: a área

O grau (a recarga em turnos) sai da área da habilidade:

| Área | Grau |
|---|---|
| Alvo único (ataque básico) | 1 (todo turno) |
| Fila ou linha de frente (em linha) | 2 (a cada 2 turnos) |
| Todos (em área) | 3 (a cada 3 turnos) |

Alguns efeitos têm **grau mínimo** mesmo num alvo único, porque travariam o jogo se pudessem ser usados todo turno: Banir,
Devolver à mão e Isolado **3**; Silenciado, ação extra, Recarregar e Imortalidade **2**.

A recarga pode ser **maior** que a do grau (botões Recarga, no Editor), nunca menor. No Suporte, cada turno a mais devolve
**5** de Vida; no ataque, não muda a Vida.

## 4. O que desconta Vida

O **pé** (até quantas casas a carta anda numa ação de andar, por 1 ponto de ação; cada jogador tem 3 pontos por turno)
custa **−3** de Vida a cada casa acima de 1: pé 1 0, pé 2 −3, pé 3 −6, pé 4 −9.

**A habilidade mais cara** (as outras não são cobradas):

| Parte | Custo |
|---|---|
| Corpo a corpo (acerta as casas ao redor) | 0 |
| Meia distância (até 2 casas) | −6 |
| À distância (até 3 casas) | −9 |
| Ataque | −1 a cada 3 de dano |
| Cura | −2 por ponto |
| Bônus (buff e debuff) | −1 a cada 3 pontos |

Exemplo: 1 estrela, pé 1, "Causa 6 de dano" à distância: 30 − 9 − 2 = **19**.

Os outros efeitos (estados que não são bônus, ações, dano com condição, Ignorar defesa e Ignorar Provocação) e as passivas
seguem as tabelas abaixo, que foram medidas na regra antiga (Vida base 55 a 70, dano base 15). **Na regra nova, todo valor
dessas tabelas é multiplicado por 0,4**, o mesmo fator do dano (base 15 → 6). Exemplo: Envenenado por 2 turnos custava 12 e
agora custa 4,8; Liderança 3 custava 36 e agora custa 14,4.

**Estados** (custo na força padrão, num alvo). A força e os turnos multiplicam: o dobro custa o dobro.

| | Tipo | Nome na carta | O que faz | Força padrão | Por turno | 2 turnos | No aliado (2 turnos) | Todos os seus (2 turnos) |
|---|---|---|---|---|---|---|---|---|
| 💔 | Negativo | **Envenenado** | perde 4 de Vida no começo de cada turno | 4 | −6 | −12 |  |  |
| 🩸 | Negativo | **Sangrando** | perde 4 de Vida cada vez que usa uma habilidade | 4 | −1,5 | −3 |  |  |
| ⬇ | Negativo | **Enfraquecido** | causa −3 de dano | 3 | bônus: −1 a cada 3 pontos |  |  |  |
| 🎯 | Negativo | **Exposto** | recebe +3 de dano | 3 | bônus: −1 a cada 3 pontos |  |  |  |
| 🚫 | Negativo | **Amaldiçoado** | não pode ser curado | — | −1 | −2 |  |  |
| ⏳ | Negativo | **Lento** | as habilidades levam 1 turno a mais para recarregar | — | −1 | −2 |  |  |
| ⏸ | Negativo | **Travado** | as habilidades não recarregam | — | −1,5 | −3 |  |  |
| 💫 | Negativo | **Silenciado** | não usa habilidades | — | −3 | −6 |  |  |
| ⛓ | Negativo | **Isolado** | não usa habilidades e perde as passivas | — | −3 | −6 |  |  |
| 😵 | Negativo | **Desorientado** | ao atacar, joga uma moeda: se der coroa, erra | — | −2 | −4 |  |  |
| 👁 | Negativo | **Rastreado** | perde Invisibilidade e não pode recebê-la | — | −1 | −2 |  |  |
| ⚔ | Positivo | **Fúria** | causa +3 de dano | 3 | bônus: −1 a cada 3 pontos |  |  |  |
| 🛡 | Positivo | **Escudo** | recebe −3 de dano | 3 | bônus: −1 a cada 3 pontos |  |  |  |
| ◐ | Positivo | **Barreira** | recebe metade do dano | — | −4 | −8 | −12 | −28 |
| ✚ | Positivo | **Regeneração** | recupera 8 de Vida no começo de cada turno | 8 | −10 | −20 | −30 | −70 |
| 💞 | Positivo | **Vampirismo** | recupera 4 de Vida a cada ataque que acerta | 4 | −1,5 | −3 | −4,5 | −10,5 |
| 🌀 | Positivo | **Absorção** | recupera 4 de Vida cada vez que é atacado | 4 | −5 | −10 | −15 | −35 |
| ↩ | Positivo | **Espinhos** | quem o ataca recebe 3 de dano | 3 | −3,5 | −7 | −10,5 | −24,5 |
| ✨ | Positivo | **Bênção** | não recebe estados negativos | — | −1 | −2 | −3 | −7 |
| 🌫 | Positivo | **Invisibilidade** | não pode ser alvo do adversário | — | −18 | −36 | −54 | −126 |
| ☂ | Positivo | **Abrigo** | não pode ser alvo de habilidades à distância | — | −3 | −6 | −9 | −21 |
| 📣 | Positivo | **Provocação** | os ataques de alvo único e de fila só podem mirar nele | — | −1 | −2 | −3 | −7 |
| 💨 | Positivo | **Esquiva** | o próximo ataque que receber erra | — | −13 | −26 | −39 | −91 |
| ♾ | Positivo | **Imortalidade** | a Vida não cai abaixo de 1 | — | −17 | −34 | −51 | −119 |
| ⚓ | Positivo | **Firmeza** | não pode ser movido | — | −1 | −2 | −3 | −7 |
| 🌍 | Positivo | **Adaptação** | ignora o efeito do terreno | — | −1 | −2 | −3 | −7 |
| 🗡 | Positivo | **Perfuração** | os ataques ignoram defesa | — | −1 | −2 | −3 | −7 |
| ↔ | Positivo | **Ampliação** | o próximo ataque de alvo único atinge a fila | — | −1,5 | −3 | −4,5 | −10,5 |

- **Onde:** no alvo ou em si ×1 · no aliado escolhido (Suporte) ×1,5 · em todos os seus ×3,5.
- **Negativo em área** (no adversário): fila ×2 · linha de frente ×4 · todos ×5.
- **Positivo em área** (Suporte): fila ×1 · linha de frente ×1,5 · todos ×2.
- Invisibilidade, Imortalidade e Esquiva em todos os seus quase não cabem numa carta: é de propósito, elas param a partida.

**Ações.** As que não estão na tabela custam 2.

| Ação | Custo |
|---|---|
| Banir (vai para o descarte) | 55 |
| Devolver à mão | 12 |
| Tirar estados positivos | 3 |
| Drenar vida | 9 |
| Trocar a vida | 30 |
| Recarregar habilidades | 3 |
| Mais uma habilidade | 10 |
| Comprar cartas | 2 por carta (padrão 2 = 4) |
| Reabastecer | 10 por carta (padrão 3 = 30) |
| Itens de cura voltam | 25 |
| Ganhar vida ao causar dano (todos os seus) | 6 por turno (padrão 2 = 12) |
| Mais dano neste turno | bônus: 1 a cada 3 pontos (padrão 3 = 1) |
| Ferir a Vida máxima | 0,8 por ponto (padrão 6 = 4,8) |
| Armadilha | 0,8 por ponto (padrão 9 = 6,8) |
| Recarregar (este personagem) | 3 |
| Mais uma habilidade (este personagem) | 12 |
| Sacrifício (perde Vida) | 0 |
| Ignorar defesa | 3 |
| Ignorar Provocação | 1 |

**Dano a mais com condição** (na linha de frente e em todos, o dobro):

| Condição | Por ponto | +6 de dano |
|---|---|---|
| Alvo de uma Raça, Classe ou Elemento | 0,5 | 3 |
| Alvo abaixo da metade da Vida | 0,7 | 4,2 |
| Alvo com menos Vida | 2 | 12 |
| Alvo com estado negativo | 0,5 | 3 |
| Alvo recebendo menos dano | 0,5 | 3 |
| Alvo sem ninguém ao lado | 0,5 | 3 |
| Alvo na fileira de trás | 1 | 6 |
| Por personagem seu ao lado | 3,5 | 21 |
| Por personagem seu em campo | 11 | 66 |
| A cada 10 de Vida perdida | 3 | 18 |
| Primeira habilidade em campo | 0,8 | 4,8 |

"Por personagem seu em campo" e "ao lado" contam mais de uma vez no mesmo golpe: comece com +1 ou +2.

**Curas**

| Cura | Custo |
|---|---|
| Suporte num aliado | −4 e 2,5 por ponto |
| Suporte na fila | −5 e 2,5 por ponto |
| Suporte na linha de frente | −6 e 3,5 por ponto |
| Suporte em todos | −12 e 4 por ponto |
| Em si mesmo, junto com o golpe | 2 por ponto |
| Em todos os seus | 6 por ponto |

**Só para uma Raça, Classe ou Elemento:** metade. **Moeda:** metade dos efeitos, e o dano conta como metade.

**Passivas** (valem o tempo todo; o nome é livre):

| Passiva | Na carta | Por ponto | Valor padrão |
|---|---|---|---|
| Armadura | Recebe −3 de dano | 3 | 3 = −9 |
| Espinhos | Quem o ataca recebe 4 de dano | 4 | 4 = −16 |
| Vigor | Recupera 4 de Vida por turno | 4 | 4 = −16 |
| Liderança | Seus outros personagens causam +3 de dano | 12 | 3 = −36 |

## 5. Limites

- Os itens ficam fora desta regra (sem custo de Vida nem grau), mas usam a mesma base de efeitos das habilidades.
- O robô das partidas simuladas não sabe usar bem algumas ações (Devolver à mão, ação extra, Limpar, Igualar a vida…). O custo
  delas foi escolhido à mão.
- **Conhecido:** uma carta com Suporte e ataque vale uns 10 de Vida a mais do que paga, porque o Suporte não gasta a vez e só a
  habilidade mais cara é cobrada.

## 6. Cartas de terreno

O terreno não segue as contas acima: ele não tem habilidades, só um estado que vale enquanto estiver em jogo.

- **Vida pela raridade:** 15 + 5 por raridade, ou seja Bronze 20, Prata 25, Ouro 30, Colorido 35. O Editor avisa quando a Vida é outra.
- **Um por mesa:** só um terreno fica em jogo, de qualquer jogador. Um novo só entra depois que o atual for destruído; ninguém pode descartar o terreno, nem o próprio.
- **Jogar:** como um item, não passa a vez.
- **Efeito:** um dos que duram, menos os que travariam a partida (não usar habilidades, não poder ser alvo, atrair os ataques), com a força escolhida no Editor. Vale para os personagens de quem jogou, os do adversário ou todos, e pode valer só para um Elemento. Um personagem que já tem o mesmo estado por outra carta fica com o dele.
- **Destruir:** habilidades de ataque de alvo único (de qualquer alcance) podem mirar no terreno, e as de área "todos" também o acertam. Fila e linha de frente não acertam. O terreno destruído vai para o descarte de quem o jogou e o estado sai na hora.
- **Cenário:** enquanto está em jogo, a arte da carta de terreno vira o fundo da batalha; sem terreno (ou sem arte), vale o cenário base (o primeiro da aba Cenários).

## 7. Exemplos

| Carta | Habilidade | Conta | Vida |
|---|---|---|---|
| Bronze, corpo a corpo | 15 de dano (1 + 5), ignora defesa (3), aplica Envenenado (2), ganha Fúria (2) | 55 − 13 | **42** |
| Bronze, à distância | 15 de dano (6), aplica Exposto (2), remove estados positivos (3) | 55 − 11 − 6 | **38** |
| Prata, Suporte à distância, grau 2 | cura 9 (4 + 9), concede Regeneração (2) e Escudo (2) | 60 − 17 ÷ 1,25 − 6 | **40** |
| Prata, linha de frente, grau 2 | 12 de dano (3 + 4), aplica Enfraquecido (4) e Silenciado (8) | 60 − 19 ÷ 1,25 | **45** |
| Ouro, à distância, grau 3 | 15 de dano (6), Banir (9), ganha Fúria (2) | 65 − 17 ÷ 1,5 − 6 | **48** |

As cartas novas passam pelo simulador (robô contra robô) e os custos são
ajustados até as cartas vencerem perto de **50%** das partidas.
