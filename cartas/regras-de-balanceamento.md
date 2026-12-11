# Regras de balanceamento das cartas

Regra em vigor desde dezembro de 2026. Medida em partidas simuladas (robô contra robô, baralhos
aleatórios) e testada no jogo. Uma carta balanceada vence perto de **50%** das partidas.

## 1. Atributos de Elemento, Raça e Classe

A afinidade pelo ciclo (dano escondido de −9 a +9 entre Elementos, Raças e Classes) saiu em dezembro de 2026: o dano
escrito na habilidade é o dano que ela causa. No lugar, cada Elemento, Raça e Classe dá uma **folga nesta regra**:
Vida base a mais, ou desconto no custo de alguma parte da habilidade que desconta Vida. A carta mostra exatamente o
que foi digitado no Editor; nada novo aparece no jogo. A característica aparece no desenho das cartas, porque fica
mais barato fazer aquilo que combina com elas. A aba Atributos da Área do desenvolvedor troca a folga e o valor de
cada um; mudar a tabela não mexe nas cartas publicadas, só no aviso de Vida do Editor. A tabela de partida:

| Elemento | Folga | Raça | Folga | Classe | Folga |
|---|---|---|---|---|---|
| Fogo | dano custa 3 a menos | Arcanos | 1 turno de efeito sem custo | Vanguarda | Vida base +8 |
| Ar | paga como 1 grau a mais | Abissais | 1 turno de efeito sem custo | Furtivos | dano em alvo único custa 3 a menos |
| Eletricidade | 1 turno de efeito sem custo | Elementares | 2 turnos de efeito sem custo | Atiradores | alcance custa 4 a menos |
| Água | cura custa 4 a menos | Titânicos | Vida base +8 | Conjuradores | 1 turno de efeito sem custo |
| Planta | Vida base +6 | Bestiais | dano custa 3 a menos | Canalizadores | paga como 1 grau a mais |
| Terra | Vida base +5 | Fauna | cura custa 3 a menos | Suporte | cura custa 4 a menos |
| Vazio | 1 turno de efeito sem custo | Terrenos | Vida base +5 | Artífices | 1 turno de efeito sem custo |

- Os descontos valem na habilidade mais cara (a que desconta Vida) e nunca passam do custo daquela parte.
- "Turno de efeito sem custo" vale em cada efeito de status que a habilidade causa (no alvo, em si e nos aliados).
- "Paga como 1 grau a mais": o grau 1 divide como o grau 2 (×1,25), o grau 2 como o grau 3 (×1,5) e assim por diante
  (×1,75 e ×2); dois desses somam.

## 2. Número de habilidades por raridade

| Raridade | Habilidades |
|---|---|
| Bronze | 1 |
| Prata | 1 ou 2 |
| Ouro | 2 ou 3 |
| Colorido | 3 |

As passivas não contam. O Editor avisa quando a carta foge disso.

## 3. Vida: a base do cálculo

Todo personagem começa com a Vida base da raridade, e o que ele tem desconta Vida.

| Raridade | Vida base |
|---|---|
| Bronze | 55 |
| Prata | 60 |
| Ouro | 65 |
| Colorido | 70 |

## 4. O que desconta Vida

**Só a habilidade mais cara é cobrada. As outras não são.** O custo de cada habilidade já inclui o alcance dela.

**Alcance** (de cada habilidade; é a forma do ícone: círculo, losango ou hexágono): (1) corpo a corpo **0** ·
(2) meia distância **−3** · (3) à distância **−6**. Soma ao custo da habilidade depois do grau (o grau não muda o custo do alcance).
Ex.: uma habilidade à distância que custa −8 custa −14; se ela for a mais cara, a carta perde 14.

Imagine a mesa como uma grade de 3 colunas por 4 fileiras (a de trás e a da frente de cada jogador). O alcance é quantas
fileiras à frente a habilidade acerta: 1 = a fileira logo à frente, 2 = até duas, 3 = até três. Da sua fileira da frente,
a frente do adversário está a 1 e a fileira de trás dele a 2; da sua fileira de trás, some 1. Se uma fileira da frente
estiver vazia, a de trás conta como frente. Assim, da frente: corpo a corpo acerta a frente do adversário e meia distância
ou distância acertam qualquer um; de trás: corpo a corpo não alcança ninguém, meia distância acerta a frente e distância
acerta qualquer um. O alcance vale para todas as áreas: quem está fora dele não é atingido (ex.: "todos" corpo a corpo
atinge só a linha de frente do adversário). Suporte segue a mesma regra nos aliados: a própria fileira está a 1 e a outra
fileira a 2 (corpo a corpo só alcança aliados na mesma fileira).

**Dano:** custo da área **+ 1 a cada 3 de Ataque** (o número que está escrito na habilidade). Ex.: Ataque 9 em alvo único = 1 + 3 = **−4**.

| Área | Custo da área |
|---|---|
| Alvo único | −1 |
| Fila | −2 |
| Linha de frente | −3 |
| Todos | −6 |

**Cura:** custo da área da cura **+ 1 por ponto de cura**: num aliado (ou no próprio personagem) **−4** · fila **−5** ·
linha de frente **−6** · todos **−12**. Ex.: cura 9 num aliado = 4 + 9 = **−13**.

**Efeitos com número** (Fúria, Escudo, Regeneração, Espinhos, Vampirismo, Queimar, Veneno, Eletrocutar, Sangrar,
Exposto, Enfraquecer, Molhado, Atordoar, Isolar, Enlamear, Congelar), por turno:

| Área | Vida por turno |
|---|---|
| Num alvo (ou no próprio personagem) | −2 |
| Fila | −3 |
| Linha de frente | −4 |
| Todos | −6 |

O mesmo vale para Protegido, Oculto, Provocar, Abençoado e Amaldiçoado.

Os efeitos novos:

| Efeito | O que faz |
|---|---|
| ⚡ Eletrocutado | Perde PV no começo de cada turno dele (padrão 4); se estiver Molhado, perde o dobro. |
| 🩸 Sangrando | Perde PV cada vez que usa uma habilidade, de ataque ou de suporte (padrão 4). |
| 💀 Amaldiçoado | Não pode ser curado: cura, Regeneração, Vigor e roubo de vida não funcionam nele. |
| ❄ Congelado | As habilidades levam 1 turno a mais para recarregar. Ataque de Fogo ou Queimado derretem o gelo. |
| 🌵 Espinhos | Quem acerta este personagem recebe dano (padrão 3). |
| ✨ Abençoado | Não recebe efeitos negativos novos (os que já tinha continuam). |
| 🧛 Vampirismo | Recupera PV a cada ataque que acerta (padrão 4). |

**Efeitos sem número**, por turno e por alvo (em área, × alvos em média: fila 1,5 · linha de frente 2,3 · todos 3,8):

| Efeito | Custo |
|---|---|
| Comprar carta (por carta) | −3 |
| Energia, Trocar, Recarregar, Limpar, Drenar, Dissipar | −3 |
| Perfurar (ignora defesa e bloqueio) | −3 |
| Banir | −9 |
| Devolver à mão | −9 |

**Efeito com chance (moeda):** custa metade.

**Passivas** (Couraça, Espinhos, Vigor, Liderança): **−1 por ponto**.

**Habilidade com efeitos somados:** **−12** quando a habilidade junta 2 ou mais efeitos além do dano
(cura, efeitos de status, ações, perfurar). Dano com um efeito só não paga este custo. Ex.: cura + Escudo.

## 5. Grau (o tempo de recarga)

O grau não custa Vida a mais: o mesmo custo vale mais. **Grau 2 = ×1,25** e **grau 3 = ×1,5**
(na conta, o custo da habilidade é dividido por 1,25 ou 1,5).

## 6. Base de dano

Toda habilidade de ataque dá o dano da base, pela área e pelo grau (grau 2 = ×1,25, grau 3 = ×1,5, arredondado).
Habilidades em área nunca dão mais que uma de alvo único do mesmo grau. O Editor avisa quando o dano foge da base.

| Área | Grau 1 | Grau 2 | Grau 3 |
|---|---|---|---|
| Alvo único | 15 | 19 | 23 |
| Fila ou linha de frente | 12 | 15 | 18 |
| Todos | 9 | 11 | 14 |

## 7. Limites

- Uma habilidade de cura dá no mínimo **9 de cura** (o dano segue a base acima). O Editor avisa.
- **Itens** ficam fora desta regra: continuam com os valores de hoje.

### Exemplos

| Personagem | Habilidade | Vida |
|---|---|---|
| Bronze corpo a corpo | alvo único 15 | 55 − (1 + 5) = **49** |
| Bronze meia distância | alvo único 15 | 55 − 3 − (1 + 5) = **46** |
| Bronze à distância | alvo único 15 | 55 − 6 − (1 + 5) = **43** |
| Prata | linha de frente 12 | 60 − (3 + 4) = **53** |
| Bronze com efeito | alvo único 15 + Queimar 2 turnos | 55 − (1 + 5) − 2 × 2 = **45** |
| Bronze curandeiro à distância | cura 9 num aliado | 55 − 6 − (4 + 9) = **36** |

## Cartas de terreno

O terreno não segue as contas acima: ele não tem habilidades, só um efeito que vale enquanto estiver em jogo.

- **Vida pela raridade:** 15 + 5 por raridade, ou seja Bronze 20, Prata 25, Ouro 30, Colorido 35. O Editor avisa quando a Vida é outra.
- **Um por mesa:** só um terreno fica em jogo, de qualquer jogador. Um novo só entra depois que o atual for destruído; ninguém pode descartar o terreno, nem o próprio.
- **Jogar:** como um item, não passa a vez.
- **Efeito:** um efeito de status (Fúria, Escudo, Regeneração, Protegido, Espinhos, Abençoado, Vampirismo, Veneno, Queimado, Eletrocutado, Sangrando, Molhado, Congelado, Enlameado, Amaldiçoado, Fraco ou Exposto), com a força escolhida no Editor. Vale para os personagens de quem jogou, os do adversário ou todos, e pode valer só para um Elemento. Um personagem que já tem o mesmo efeito por outra carta fica com o dele.
- **Destruir:** habilidades de ataque de alvo único (de qualquer alcance) podem mirar no terreno, e as de área "todos" também o acertam. Fila e linha de frente não acertam. O terreno destruído vai para o descarte de quem o jogou e o efeito sai na hora.
- **Cenário:** enquanto está em jogo, a arte da carta de terreno vira o fundo da batalha; sem terreno (ou sem arte), vale o cenário base (o primeiro da aba Cenários).

## 8. Resultado

> A tabela abaixo é do balanceamento aplicado em dezembro de 2026, antes destas mudanças: só a habilidade
> mais cara desconta Vida, Vida base 50/55/60/65, passivas a 1 por ponto e novos custos de efeitos.

Com as 56 cartas refeitas por esta regra, a diferença entre as cartas caiu de 8,7 para 4,2 pontos
(desvio das vitórias) e as partidas duram ~48 turnos. Antes: de 41% a 90%; agora quase todas entre 44% e 56%.

| Carta | Vida | Vence antes → agora | Habilidades |
|---|---|---|---|
| Serafim | 26 | 44% → 50% | **Lâmina Flamejante** (alvo único, grau 1) 10 de dano. Deixa o alvo Queimado (−7 PV, 2 turnos). |
| Autômato | 39 | 45% → 55% | **Sobrecarga de Bobina** (alvo único, grau 2) Dá Fúria (+7 de dano, 2 turnos) ao aliado. |
| Fada | 23 | 48% → 60% | **Brisa Enganosa** (alvo único, grau 2) 21 de dano. Deixa o alvo Enfraquecido (−3 de dano, 2 turnos). |
| Leão | 16 | 50% → 49% | **Rugido da Savana** (todos, grau 2) Dá Fúria (+6 de dano, 1 turno) aos aliados. |
| Paladino rúnico | 35 | 48% → 54% | **Couraça** (passiva) Recebe 2 de dano a menos de cada ataque.<br>**Golpe do Juramento** (alvo único, grau 1) 9 de dano. Este personagem fica com Provocando (1 turno).<br>**Égide Rúnica** (alvo único, grau 2) Dá Protegido (1 turno) ao aliado. |
| Vampiro | 40 | 45% → 50% | **Estocada Noturna** (alvo único, grau 1) 10 de dano. Cura 3 deste personagem. |
| Gigante | 18 | 72% → 56% | **Esmagamento Colossal** (alvo único, grau 1) 9 de dano.<br>**Fúria Sísmica** (linha de frente, grau 2) 9 de dano. Deixa os atingidos Enlameado (1 turno).<br>**Cataclismo de Pedra** (linha de frente, grau 3) 9 de dano. Deixa os atingidos Atordoado (1 turno). |
| Draconato | 17 | 70% → 51% | **Sopro Dracônico** (linha de frente, grau 2) 9 de dano. Deixa os atingidos Queimado (−3 PV, 1 turno). |
| Troll | 34 | 48% → 57% | **Seiva Regenerativa** (alvo único, grau 2) Dá Regeneração (+7 PV, 2 turnos) ao aliado. |
| Ent | 13 | 52% → 44% | **Pancada de Raiz** (alvo único, grau 1) 9 de dano. Deixa o alvo Enlameado (1 turno).<br>**Casca de Carvalho** (alvo único, grau 2) Dá Escudo (−13 de dano recebido, 2 turnos) ao aliado. |
| Ogro | 33 | 45% → 52% | **Disparo de Pedra Pesada** (alvo único, grau 1) 12 de dano. |
| Lobo | 36 | 43% → 46% | **Investida Ágil** (alvo único, grau 1) 9 de dano. |
| Lich | 12 | 64% → 47% | **Maré Necrótica** (linha de frente, grau 2) 10 de dano. Deixa os atingidos Enlameado (1 turno). |
| Ondina | 13 | 57% → 45% | **Fonte Pura** (alvo único, grau 1) Cura 8 do aliado. |
| Elemental de fogo | 34 | 45% → 52% | **Golpe Incandescente** (alvo único, grau 1) 10 de dano. Deixa o alvo Queimado (−3 PV, 30% de espalhar, 2 turnos). |
| Urso | 37 | 46% → 48% | **Patada Pesada** (alvo único, grau 1) 10 de dano. Deixa o alvo Enfraquecido (−3 de dano, 1 turno). |
| Homem-lobo | 20 | 48% → 54% | **Flecha da Alcateia** (alvo único, grau 2) 21 de dano. Deixa o alvo Exposto (+5 de dano recebido, 2 turnos). |
| Anão da montanha | 13 | 56% → 49% | **Reforço de Aço e Rocha** (alvo único, grau 2) Cura 9 e dá Escudo (−5 de dano recebido, 2 turnos) ao aliado. |
| Tritão | 16 | 48% → 48% | **Correnteza Favorável** (todos, grau 2) Dá Escudo (−6 de dano recebido, 1 turno) aos aliados. |
| Corvo | 26 | 44% → 46% | **Olhar do Agouro** (alvo único, grau 2) 10 de dano. Deixa o alvo Exposto (+7 de dano recebido, 2 turnos). |
| Tabaxi | 38 | 42% → 49% | **Garra Estática** (alvo único, grau 1) 12 de dano. |
| Cavaleiro da morte | 16 | 50% → 56% | **Corte Profanado** (alvo único, grau 1) 12 de dano.<br>**Brasa Infernal** (alvo único, grau 2) Dá Fúria (+14 de dano, 2 turnos) ao aliado. |
| Dhampir | 34 | 43% → 52% | **Tiro Silencioso** (alvo único, grau 1) 11 de dano. |
| Oráculo | 14 | 90% → 44% | **Centelha Profética** (alvo único, grau 1) 9 de dano. Deixa o alvo Exposto (+3 de dano recebido, 1 turno).<br>**Tempestade do Destino** (linha de frente, grau 3) 9 de dano. Deixa os atingidos Enlameado (1 turno). |
| Astral | 14 | 53% → 48% | **Fenda Estabilizadora** (alvo único, grau 2) Cura 8 e dá Escudo (−7 de dano recebido, 1 turno) ao aliado. |
| Halfling pés-leves | 38 | 44% → 50% | **Corte Sorrateiro na Mata** (alvo único, grau 1) 9 de dano. Este personagem fica com Escudo (−3 de dano recebido, 1 turno). |
| Alto elfo | 26 | 58% → 64% | **Lâmina Voltaica** (fila, grau 1) 12 de dano. |
| Gnomo das rochas | 15 | 69% → 51% | **Dispositivo Hidráulico** (alvo único, grau 1) 9 de dano. Deixa o alvo Enlameado (1 turno).<br>**Engenhoca de Pressão Máxima** (linha de frente, grau 3) 9 de dano. |
| Minotauro | 38 | 48% → 49% | **Chifrada Brutal** (alvo único, grau 1) 12 de dano. |
| Feiticeira do vazio | 23 | 46% → 48% | **Toque do Vazio** (alvo único, grau 1) 9 de dano. Tira os efeitos positivos do alvo.<br>**Exílio Astral** (alvo único, grau 3) 9 de dano. Manda o alvo para o descarte (se o adversário tiver 2 ou mais personagens em campo). |
| Relojoeiro arcano | 22 | 44% → 52% | **Faísca Calibrada** (alvo único, grau 1) 9 de dano. Ignora defesa e bloqueio.<br>**Engrenagem Acelerada** (alvo único, grau 2) Dá Fúria (+6 de dano, 1 turno) ao aliado. O aliado pode usar mais uma habilidade neste turno. |
| Súcubo | 25 | 48% → 50% | **Beijo Ardente** (alvo único, grau 1) 9 de dano. Este personagem recupera metade do dano causado.<br>**Encanto Profano** (alvo único, grau 2) 10 de dano. Deixa o alvo Isolado (1 turno). |
| Golem de ossos | 41 | 44% → 49% | **Couraça** (passiva) Recebe 2 de dano a menos de cada ataque.<br>**Punho de Osso** (alvo único, grau 1) 9 de dano. |
| Banshee | 18 | 48% → 47% | **Lamento** (fila, grau 2) 9 de dano. Deixa os atingidos Enfraquecido (−6 de dano, 1 turno).<br>**Grito do Além** (alvo único, grau 3) 9 de dano. Devolve o alvo para a mão do adversário (se ele tiver 2 ou mais personagens em campo). |
| Fogo-fátuo | 32 | 45% → 48% | **Chama Errante** (alvo único, grau 2) 10 de dano. Deixa o alvo Queimado (−5 PV, 2 turnos). Este personagem fica com Oculto (1 turno). |
| Behemoth | 31 | 48% → 48% | **Couraça** (passiva) Recebe 2 de dano a menos de cada ataque.<br>**Chifrada** (alvo único, grau 1) 9 de dano.<br>**Investida Devastadora** (alvo único, grau 2) 10 de dano. Deixa o alvo Atordoado (1 turno). |
| Homem-rato | 29 | 45% → 50% | **Mordida Pestilenta** (alvo único, grau 1) 9 de dano. Deixa o alvo Envenenado (−4 PV, 3 turnos). |
| Ciclope | 16 | 51% → 55% | **Pisão** (linha de frente, grau 1) 9 de dano.<br>**Olho Fulminante** (alvo único, grau 2) 10 de dano. Ignora defesa e bloqueio. |
| Gigante gentil | 12 | 48% → 44% | **Empurrão** (alvo único, grau 1) 9 de dano. Este personagem fica com Provocando (1 turno).<br>**Abraço Protetor** (alvo único, grau 2) Cura 5 e dá Escudo (−6 de dano recebido, 2 turnos) ao aliado. |
| Kraken | 12 | 51% → 47% | **Couraça** (passiva) Recebe 1 de dano a menos de cada ataque.<br>**Tentáculo** (fila, grau 1) 9 de dano. Deixa os atingidos Molhado (+6 de dano elétrico, 1 turno).<br>**Arrastar ao Abismo** (alvo único, grau 3) 9 de dano. Manda o alvo para o descarte (se o adversário tiver 2 ou mais personagens em campo). |
| Centauro | 12 | 52% → 44% | **Lança de Vinhas** (alvo único, grau 1) 9 de dano. Deixa o alvo Enfraquecido (−6 de dano, 1 turno).<br>**Canto da Planície** (todos, grau 3) Cura 4 dos aliados. Tira os efeitos negativos dos aliados. |
| Elemental da tempestade | 15 | 52% → 46% | **Raio Encadeado** (fila, grau 1) 9 de dano.<br>**Tempestade Elétrica** (fila, grau 3) 9 de dano. Deixa os atingidos Atordoado (1 turno). |
| Serpente coral | 31 | 43% → 53% | **Picada** (alvo único, grau 1) 9 de dano. Deixa o alvo Envenenado (−5 PV, 2 turnos). |
| Monge | 13 | 53% → 42% | **Sequência de Golpes** (alvo único, grau 1) 9 de dano.<br>**Meditação** (alvo único, grau 2) Cura 8 do aliado. Tira os efeitos negativos do aliado. |
| Caçadora de recompensas | 34 | 44% → 49% | **Tiro Perfurante** (alvo único, grau 2) 10 de dano. Ignora defesa e bloqueio. |
| Bardo | 13 | 47% → 49% | **Balada Inspiradora** (todos, grau 2) Dá Fúria (+4 de dano, 1 turno) aos aliados.<br>**Canção de Ninar** (alvo único, grau 2) 9 de dano. Deixa o alvo Atordoado (1 turno). |
| Escorpião gigante | 26 | 46% → 48% | **Ferrão** (alvo único, grau 1) 9 de dano. Deixa o alvo Envenenado (−4 PV, 2 turnos).<br>**Pinça Esmagadora** (alvo único, grau 2) 10 de dano. Ignora defesa e bloqueio. |
| Djinn | 12 | 54% → 47% | **Rajada** (fila, grau 1) 9 de dano.<br>**Redemoinho** (alvo único, grau 2) 9 de dano. Devolve o alvo para a mão do adversário (se ele tiver 2 ou mais personagens em campo).<br>**Desejo Concedido** (alvo único, grau 3) Cura 4 do aliado. As habilidades do aliado ficam prontas para usar. |
| Golem de lava | 31 | 44% → 56% | **Espinhos** (passiva) Quem atacar este personagem recebe 1 de dano.<br>**Cuspe de Magma** (alvo único, grau 1) 9 de dano. Deixa o alvo Queimado (−5 PV, 1 turno). |
| Castor | 47 | 43% → 52% | **Barragem** (alvo único, grau 2) Dá Protegido (1 turno) ao aliado. |
| Harpia | 35 | 44% → 49% | **Rasante** (alvo único, grau 1) 9 de dano. Tira os efeitos positivos do alvo. |
| Alquimista louco | 16 | 54% → 51% | **Frasco Instável** (alvo único, grau 1) 9 de dano. Jogue uma moeda: se sair coroa, não causa dano.<br>**Explosão Química** (fila, grau 2) 9 de dano. Deixa os atingidos Envenenado (−3 PV, 1 turno).<br>**Transmutação** (alvo único, grau 3) 9 de dano. Troca a vida deste personagem com a do alvo (cada um até a própria vida máxima). |
| Arqueira lunar | 33 | 41% → 48% | **Flecha de Luar** (alvo único, grau 1) 9 de dano. Ignora defesa e bloqueio. |
| Sacerdote sombrio | 15 | 59% → 57% | **Pacto de Sangue** (alvo único, grau 1) Cura 7 do aliado. Em troca, ele fica Exposto (+6 de dano recebido, 1 turno).<br>**Véu das Sombras** (alvo único, grau 3) Dá Oculto (1 turno) ao aliado. |
| Coruja | 25 | 44% → 44% | **Pio Profético** (alvo único, grau 1) 9 de dano. Compra 1 carta.<br>**Vigília** (alvo único, grau 2) As habilidades do aliado ficam prontas para usar. |
| Kitsune | 19 | 53% → 53% | **Fogo de Raposa** (alvo único, grau 1) 9 de dano. Deixa o alvo Queimado (−3 PV, 1 turno).<br>**Ilusão** (alvo único, grau 3) Dá Oculto (1 turno) ao aliado.<br>**Nove Caudas** (fila, grau 3) 9 de dano. Deixa os atingidos Queimado (−3 PV, 1 turno). |
