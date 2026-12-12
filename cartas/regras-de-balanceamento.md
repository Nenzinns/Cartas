# Regras de balanceamento das cartas

Regra em vigor desde dezembro de 2026 (versão com Traços). Os Traços e o preço padrão de cada um estão em
`cartas/matriz-habilidades.md` (Matriz de Traços); no jogo, em `TRACOS` (js/data.js), montados por `traitAbil`
(js/cards-core.js). O Editor calcula a Vida pela regra (`hpRule` em js/forge.js) e avisa quando a carta foge dela.
Uma carta balanceada vence perto de **50%** das partidas simuladas.

## 0. Traços

- Toda habilidade junta **3 Traços**: 1 da Raça, 1 da Classe e 1 do Elemento da carta.
- O Traço da Classe decide o tipo (Ataque ou Suporte), a área e a parte principal.
- O alcance é livre: o Editor sugere o da Classe, mas cada habilidade pode ter outro e paga o custo de distância.
- Cartas com 2 ou 3 habilidades usam Traços diferentes em cada uma (o mesmo Traço não aparece duas vezes na carta).
- Um Traço dá um **estado** (Queimado, Fúria, Escudo…: fica no personagem por alguns turnos, com ícone), uma **ação**
  na hora (Empurrar, Banir, Drenar…), um **modificador** do golpe (Ignora escudos, área maior, +dano com condição) ou cura.
- **Duas faces:** no Suporte, a Raça e o Elemento usam a **face de Suporte** de cada Traço (estado negativo no alvo vira
  estado positivo no aliado, ação no inimigo vira ação no aliado, modificador do golpe vira cura). Assim todo Traço
  serve nos dois modos. A lista está na Matriz de Traços ("Faces de Suporte").
- **Poder do elemento:** cada Elemento tem um 6º Traço: +N de dano do elemento da carta no Ataque ("18 de dano de
  Fogo") ou +N de cura no Suporte (padrão 3).
- Os estados se somam: se a Raça deixa o alvo Exposto e o Elemento deixa Queimado, ele fica com os dois.
- O mesmo estado vindo de dois Traços vira um estado só, com os turnos somados e pago por turno (a força não soma).
  Ações repetidas não combinam.
- No máximo um controle por habilidade (Atordoado, Isolado, Congelado, Enlameado, Desorientado, Banir,
  Devolver à mão, Empurrar).
- As regras de combinação estão na Matriz de Traços (C1 a C7).
- O custo de uma habilidade é a soma do que os 3 Traços fazem, pelas tabelas abaixo.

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

**Estados com número** (Fúria, Escudo, Regeneração, Espinhos, Vampirismo, Queimar, Veneno, Eletrocutar, Sangrar,
Exposto, Enfraquecer, Molhado, Atordoar, Isolar, Enlamear, Congelar), e também Protegido, Oculto, Provocando,
Abençoado e Amaldiçoado:

| Área | Custo |
|---|---|
| Num aliado (no próprio personagem conta como alvo único) | −2 × turnos |
| Fila | −3 × turnos |
| Linha de frente | −4 × turnos |
| Todos | −6 × turnos |

Os estados novos:

| Estado | O que faz |
|---|---|
| ⚡ Eletrocutado | Perde PV no começo de cada turno dele (padrão 4); se estiver Molhado, perde o dobro. |
| 🩸 Sangrando | Perde PV cada vez que usa uma habilidade, de ataque ou de suporte (padrão 4). |
| 💀 Amaldiçoado | Não pode ser curado: cura, Regeneração, Vigor e roubo de vida não funcionam nele. |
| ❄ Congelado | As habilidades levam 1 turno a mais para recarregar. Ataque de Fogo ou Queimado derretem o gelo. |
| 🌵 Espinhos | Quem acerta este personagem recebe dano (padrão 3). |
| ✨ Abençoado | Não recebe estados negativos novos (os que já tinha continuam). |
| 🧛 Vampirismo | Recupera PV a cada ataque que acerta (padrão 4). |

**Ações e modificadores**, cobrados por alvo (em área, × alvos em média: fila 1,5 · linha de frente 2,3 ·
todos 3,8):

| Ação | Custo |
|---|---|
| Comprar carta (por carta) | 3 |
| Energia, Trocar, Recarregar, Limpar, Drenar, Dissipar, Mudar de lugar | 3 |
| Perfurar (ignora defesa e bloqueio) | 3 |
| Banir (só em alvo único) | 9 |
| Devolver à mão (só em alvo único) | 9 |

**Mecânicas novas** (dos Traços), no mesmo modelo:

| Mecânica | Entra como | Custo |
|---|---|---|
| Esquivo | estado com número | −4 × turnos num personagem (em área, na mesma proporção: fila 6, linha de frente 8, todos 12) |
| Desorientado | estado com chance | −1 × turnos (metade do −2) |
| Firme, Adaptado | estado com número | −1 × turnos |
| Absorção, Abrigado, Rastreado | estado com número | −2 × turnos (tabela acima) |
| Inabalável | estado com número | −4 × turnos |
| Afiado | estado com número | −3 × turnos |
| Mudar de fileira / Empurrar, Transferir estados, Puxar estados do aliado, Igualar vida, Revelar, Ampliar | ação | 3 por alvo |
| Poder do elemento | dano ou cura | +N de dano: 1 a cada 3 · +N de cura: 1 por ponto |
| Ignorar Provocar | modificador | 2 |
| Ferir vida máxima | custo por dano | 3 pontos = −1 |
| Armadilha | custo por dano + área | como um ataque de alvo único: −1 − 1 a cada 3 |
| Condição de dano (+N de dano só em certa condição) | custo por dano | metade: 6 de dano extra = −1 |
| Sacrifício (este personagem perde N PV) | — | 0 (a perda de PV já é o custo) |
| Modificador de área (Traço que muda a área) | custo da área | a habilidade paga a área nova no dano e nos estados |

**Moeda (chance):** custa metade.

**Passivas** (Couraça, Espinhos, Vigor, Liderança): −1 por ponto. Elas não são Traços.

**Habilidades com várias partes somadas:** não pagam custo extra (o −12 da regra anterior saiu). Com 3 Traços, quase toda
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

- Os itens ficam fora desta regra: continuam com os valores atuais.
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
- **Estado** (Fúria, Escudo, Regeneração, Protegido, Espinhos, Abençoado, Vampirismo, Veneno, Queimado, Eletrocutado, Sangrando, Molhado, Congelado, Enlameado, Amaldiçoado, Fraco ou Exposto), com a força escolhida no Editor. Vale para os personagens de quem jogou, os do adversário ou todos, e pode valer só para um Elemento. Um personagem que já tem o mesmo estado por outra carta fica com o dele.
- **Destruir:** habilidades de ataque de alvo único (de qualquer alcance) podem mirar no terreno, e as de área "todos" também o acertam. Fila e linha de frente não acertam. O terreno destruído vai para o descarte de quem o jogou e o estado sai na hora.
- **Cenário:** enquanto está em jogo, a arte da carta de terreno vira o fundo da batalha; sem terreno (ou sem arte), vale o cenário base (o primeiro da aba Cenários).

## 7. Exemplos

| Carta | Traços | Conta | Vida |
|---|---|---|---|
| Bronze, corpo a corpo | Bestiais 1 (Fúria em si: 2) + Furtivos 2 (15 de dano: 1 + 5, Perfurar: 3) + Fogo 1 (Queimado: 2) | 55 − 13 | **42** |
| Bronze, à distância | Arcanos 5 (Exposto: 2) + Atiradores 1 (15 de dano: 6) + Ar 5 (Dissipar: 3) | 55 − 11 − 6 | **38** |
| Prata, Suporte à distância, grau 2 | Terrenos 1 (Regeneração no aliado: 2) + Suporte 1 (cura 9: 4 + 9) + Terra 2 (Escudo no aliado: 2) | 60 − 17 ÷ 1,25 − 6 | **40** |
| Prata, linha de frente, grau 2 | Titânicos 6 (Enfraquecido: 4) + Vanguarda 10 (12 de dano: 3 + 4) + Terra 3 (Atordoado: 4) | 60 − 15 ÷ 1,25 | **48** |
| Ouro, à distância, grau 3 | Arcanos 1 (Fúria em si: 2) + Conjuradores 10 (15 de dano: 6) + Vazio 1 (Banir: 9) | 65 − 17 ÷ 1,5 − 6 | **48** |

Depois da implementação, as cartas remontadas com Traços passam pelo simulador (robô contra robô) e os custos são
ajustados até as cartas vencerem perto de **50%** das partidas.
