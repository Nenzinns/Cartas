# Regras de balanceamento das cartas

Regra em vigor desde dezembro de 2026. As habilidades são **criadas à mão** no Editor; a fórmula de Traços saiu, e a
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
- **O efeito é o que ele faz, não um nome.** A carta diz "Alvo: −3 de vida por 2 turnos". Se isso é veneno, fogo ou
  choque, quem conta é o nome da habilidade e a arte. Dois efeitos que fazem a mesma coisa são o mesmo efeito.
- **O texto é seu.** No Editor, escreva a frase como quiser ("Causa 15 de dano e deixa o alvo envenenado (−3 de vida por 2
  turnos)."). O que está entre parênteses é o efeito de verdade: pegue no menu ☰ Efeitos ou escreva, e mude os números ali mesmo.
- **Raça, Classe e Elemento.** Um efeito pode valer **só para** um grupo ("Seus Bestiais ganham +6 de dano causado"), e o golpe
  pode causar **dano a mais se o alvo for** de um grupo. A passiva "Os outros causam mais dano" também aceita. Custa metade.
- **Repetir o efeito** em quem já tem não soma: fica a maior força e o maior número de turnos.
- **Turnos:** "1 turno" vale um turno inteiro de uso. Causar mais dano, receber mais dano, ganhar vida ao acertar, ignorar
  defesa e atingir a fila, quando dados por um **ataque**, contam a partir do próximo turno de quem atacou, porque atacar
  encerra o turno. Em Suporte e em itens, usados antes de atacar, contam já neste turno.
- **Sem reações:** os efeitos não reagem entre si nem com o Elemento.
- O custo de uma habilidade é a soma dos efeitos dela, pelas tabelas abaixo.

## 1. Número de habilidades por raridade

| Raridade | Habilidades |
|---|---|
| Bronze | 1 |
| Prata | 1 ou 2 |
| Ouro | 2 ou 3 |
| Colorido | 3 |

## 2. Vida: a base do cálculo

Todo personagem começa com a Vida base da raridade, e o que ele tem desconta Vida.

| Raridade | Vida base |
|---|---|
| Bronze | 55 |
| Prata | 60 |
| Ouro | 65 |
| Colorido | 70 |

## 3. O que desconta Vida

**Só a habilidade mais cara é cobrada. As outras não são.** Também descontam:

**Custo por dano:**
- 3 de ataque (o que está escrito na carta) = −1 de Vida.
- 1 de cura = −1 de Vida.

**Custo por distância** (de cada habilidade; soma depois do grau):

| Alcance | Custo |
|---|---|
| (1) Corpo a corpo | 0 |
| (2) Meia distância | −3 |
| (3) À distância | −6 |

Imagine a mesa como uma grade de 3 colunas por 4 fileiras (a de trás e a da frente de cada jogador). O alcance é quantas
fileiras à frente a habilidade acerta: 1 = a fileira logo à frente, 2 = até duas, 3 = até três. Da sua fileira da frente,
a frente do adversário está a 1 e a fileira de trás dele a 2; da sua fileira de trás, some 1. Se uma fileira da frente
estiver vazia, a de trás conta como frente. Assim, da frente: corpo a corpo acerta a frente do adversário e meia distância
ou distância acertam qualquer um; de trás: corpo a corpo não alcança ninguém, meia distância acerta a frente e distância
acerta qualquer um. O alcance vale para todas as áreas: quem está fora dele não é atingido (ex.: "todos" corpo a corpo
atinge só a linha de frente do adversário). Suporte segue a mesma regra nos aliados: a própria fileira está a 1 e a outra
fileira a 2 (corpo a corpo só alcança aliados na mesma fileira).

**Custo da área:**

| Área | Custo |
|---|---|
| Alvo único | −1 |
| Fila | −2 |
| Linha de frente | −3 |
| Todos | −6 |

**Custo da cura:** num aliado **−4** (no próprio personagem conta como alvo único) · fila **−5** · linha de frente
**−6** · todos **−12**.

**Efeitos que duram** (a lista está logo abaixo):

| Área | Custo |
|---|---|
| Num aliado (no próprio personagem conta como alvo único) | −2 × turnos |
| Fila | −3 × turnos |
| Linha de frente | −4 × turnos |
| Todos | −6 × turnos |

**Força:** o custo acima é o da força padrão e acompanha a força escolhida: +6 de dano recebido custa 2, +12 custa 4 e +3
custa 1. **Peso:** alguns efeitos custam mais ou menos que −2 por turno; a coluna "Custo" já mostra (num alvo, por turno,
na força padrão). Em área, aumenta na mesma proporção da tabela acima.

| | Tipo | O que faz | Na carta | Força padrão | Custo |
|---|---|---|---|---|---|
| 💔 | Negativo | Perde vida por turno | −4 de vida | 4 | −2 |
| 🩸 | Negativo | Perde vida ao agir | −4 de vida a cada habilidade usada | 4 | −2 |
| ⬇ | Negativo | Causa menos dano | −6 de dano causado | 6 | −2 |
| 🎯 | Negativo | Recebe mais dano | +6 de dano recebido | 6 | −2 |
| 🚫 | Negativo | Não pode ser curado | sem receber cura | — | −2 |
| ⏳ | Negativo | Recarrega mais devagar | recarga mais lenta | — | −2 |
| ⏸ | Negativo | Não recarrega | recarga parada | — | −2 |
| 💫 | Negativo | Não usa habilidades | sem habilidades | — | −4 |
| ⛓ | Negativo | Não usa habilidades nem passivas | sem habilidades nem passivas | — | −4 |
| 😵 | Negativo | Pode errar o ataque | 50% de chance de errar ataques | — | −1 |
| 👁 | Negativo | Não pode se esconder | sem poder se esconder | — | −2 |
| ⚔ | Positivo | Causa mais dano | +6 de dano causado | 6 | −2 |
| 🛡 | Positivo | Recebe menos dano | −6 de dano recebido | 6 | −2 |
| ◐ | Positivo | Recebe metade do dano | metade do dano recebido | — | −2 |
| ✚ | Positivo | Ganha vida por turno | +8 de vida | 8 | −2 |
| 💞 | Positivo | Ganha vida ao acertar | +4 de vida a cada ataque que acertar | 4 | −2 |
| 🌀 | Positivo | Ganha vida ao ser atingido | +4 de vida a cada ataque recebido | 4 | −2 |
| ↩ | Positivo | Devolve dano | 3 de dano a quem atacar | 3 | −2 |
| ✨ | Positivo | Imune a estados negativos | sem receber estados negativos | — | −2 |
| 🌫 | Positivo | Não pode ser alvo | sem poder ser alvo | — | −2 |
| ☂ | Positivo | Não pode ser alvo à distância | sem poder ser alvo à distância | — | −2 |
| 📣 | Positivo | Atrai os ataques | alvo obrigatório dos ataques | — | −2 |
| 💨 | Positivo | Evita o próximo ataque | próximo ataque recebido erra | — | −4 |
| ♾ | Positivo | Não cai abaixo de 1 de vida | vida não cai abaixo de 1 | — | −4 |
| ⚓ | Positivo | Não muda de lugar | sem mudar de lugar | — | −1 |
| 🌍 | Positivo | Ignora o terreno | sem efeito do terreno | — | −1 |
| 🗡 | Positivo | Ignora defesa | ataques ignoram defesa | — | −3 |
| ↔ | Positivo | Próximo ataque atinge a fila | próximo ataque atinge a fila | — | −3 |

"Perde vida por turno" aceita uma chance de passar a um vizinho, que hoje não custa nada.

**Ações e modificadores**, cobrados por alvo (em área, × alvos em média: fila 1,5 · linha de frente 2,3 ·
todos 3,8):

| Ação | Custo |
|---|---|
| Comprar carta (por carta) | 3 |
| Energia, Trocar, Recarregar, Limpar, Drenar, Dissipar, Mudar de lugar | 3 |
| Perfurar (ignora defesa e bloqueio) | 3 |
| Banir (só em alvo único) | 9 |
| Devolver à mão (só em alvo único) | 9 |

**Outras mecânicas**, no mesmo modelo:

| Mecânica | Entra como | Custo |
|---|---|---|
| Mudar de fileira / Empurrar, Transferir estados, Puxar estados do aliado, Igualar vida, Revelar, Ampliar | ação | 3 por alvo |
| Ignorar Provocar | modificador | 2 |
| Ferir vida máxima | custo por dano | 3 pontos = −1 |
| Armadilha | custo por dano + área | como um ataque de alvo único: −1 − 1 a cada 3 |
| Condição de dano (+N de dano só em certa condição) | custo por dano | metade: 6 de dano extra = −1 |
| Sacrifício (este personagem perde N PV) | — | 0 (a perda de PV já é o custo) |

**Moeda (chance):** custa metade.

**Passivas:** −1 por ponto. Valem o tempo todo e também são descritas pela ação; o nome é livre.

| O que faz | Na carta | Valor sugerido |
|---|---|---|
| Recebe menos dano | −3 de dano recebido | 3 |
| Devolve dano | 4 de dano a quem atacar | 4 |
| Ganha vida por turno | +4 de vida por turno | 4 |
| Os outros causam mais dano | Seus outros personagens: +3 de dano causado | 3 |

**Habilidades com várias partes somadas:** não pagam custo extra (o −12 da regra anterior saiu). Quase toda
habilidade junta 2 ou mais partes, então o −12 baixaria a Vida de todas as cartas sem diferenciar nenhuma.

## 4. Grau (o tempo de recarga)

O grau não custa Vida a mais. Ele faz o mesmo custo valer mais: grau 2 = ×1,25 de dano, cura ou estado com número;
grau 3 = ×1,5. Na conta, o custo é dividido por 1,25 ou 1,5 (o alcance soma depois e não é dividido).

**Grau mínimo:**

| Estado ou ação | Grau mínimo |
|---|---|
| Banir, Devolver à mão, Isolar | 3 |
| Atordoar, Energia, Recarregar, Inabalável | 2 |

## 5. Limites

- Os itens ficam fora desta regra (sem custo de Vida), mas usam a mesma base de efeitos das habilidades.
- Uma habilidade de ataque com dano dá no mínimo **9** de dano; uma de cura, no mínimo **9** de cura. Ataque só de
  estados (sem dano) é permitido (Matriz, regra C5).
- Base de dano (grau 2 = ×1,25 e grau 3 = ×1,5, arredondado). Área nunca dá mais que alvo único do mesmo grau.

| Área | Grau 1 | Grau 2 | Grau 3 |
|---|---|---|---|
| Alvo único | 15 | 19 | 23 |
| Fila ou linha de frente | 12 | 15 | 18 |
| Todos | 9 | 11 | 14 |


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
| Bronze, corpo a corpo | 15 de dano (1 + 5), ignora defesa (3), −4 de vida (2), +6 de dano causado em si (2) | 55 − 13 | **42** |
| Bronze, à distância | 15 de dano (6), +6 de dano recebido (2), tira estados positivos (3) | 55 − 11 − 6 | **38** |
| Prata, Suporte à distância, grau 2 | cura 9 (4 + 9), +8 de vida por turno (2), −6 de dano recebido (2) | 60 − 17 ÷ 1,25 − 6 | **40** |
| Prata, linha de frente, grau 2 | 12 de dano (3 + 4), −6 de dano causado (4), sem habilidades (8) | 60 − 19 ÷ 1,25 | **45** |
| Ouro, à distância, grau 3 | 15 de dano (6), Banir (9), +6 de dano causado em si (2) | 65 − 17 ÷ 1,5 − 6 | **48** |

As cartas novas passam pelo simulador (robô contra robô) e os custos são
ajustados até as cartas vencerem perto de **50%** das partidas.
