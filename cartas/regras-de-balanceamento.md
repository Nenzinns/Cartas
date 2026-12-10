# Regras de balanceamento das cartas

Regra em vigor desde dezembro de 2026. Medida em partidas simuladas (robô contra robô, baralhos
aleatórios) e testada no jogo. Uma carta balanceada vence perto de **50%** das partidas.

## 1. Afinidade

Cada eixo (Elemento, Raça e Classe) é um ciclo de 7. Contra quem está 1, 2 ou 3 posições **depois**:
**+3, +2, +1** de dano. Contra quem está 1, 2 ou 3 posições **antes** (o alvo resiste): **−3, −2, −1**.
Mesmo valor: **0**. Os três eixos somam: **de −9 a +9**, média 0.

## 2. Vida: a base do cálculo

Todo personagem começa com uma Vida base, e tudo o que ele tem desconta Vida.

| Raridade | Vida base |
|---|---|
| Bronze | 50 |
| Prata | 55 |
| Ouro | 60 |
| Colorido | 65 |

**Quantas habilidades** (habilidades ativas; as passivas não contam aqui): **Bronze 1 · Prata 1 ou 2 ·
Ouro 2 ou 3 · Colorido 3**. O Editor avisa quando a carta foge disso.

| O personagem tem | Custo em Vida |
|---|---|
| Ataque à distância (em vez de corpo a corpo) | −5 |
| 1 de dano, alvo único | −1 |
| 1 de dano, fila | −2 |
| 1 de dano, linha de frente | −3 |
| 1 de dano, todos | −6 |
| Outras habilidades (a segunda, a terceira) | sem custo: só a mais cara desconta Vida |
| Fúria, Escudo, Regeneração, Queimar, Veneno, Exposto, Enfraquecer | 1 ponto × turnos, com o custo da área (como o dano) |
| 1 de cura, num aliado | −4 |
| 1 de cura, em todos | −12 |
| Passiva (Couraça, Espinhos, Vigor, Liderança) | −1 por ponto |

- **Dano mínimo** de uma habilidade de ataque: **9**.
- **Grau** (nível da habilidade: 1 Emerald, 2 Amber, 3 Ruby) é o tempo de espera. Não custa mais Vida,
  mas o mesmo custo compra mais: **grau 2 = ×1,25** e **grau 3 = ×1,5** de dano, cura ou efeito.
- **A cura é mais cara que o dano** porque cada curandeiro cura todo turno, e só um personagem ataca por turno.
- **Efeitos sem número** (custo em Vida por turno × alvo, dividido pelo grau): **Atordoar 3, Isolar 3,
  Enlamear 3, Comprar carta 3 (por carta), Energia 3, Trocar 3, Recarregar 3, Limpar 3, Perfurar 3, Drenar 3,
  Dissipar 3, Banir 9 e Devolver à mão 9**. Efeito em si mesmo (Provocar, Oculto) 3; Protegido/Oculto/Provocar
  num aliado 8. Em área, multiplique por alvos (fila 1,5 · linha de frente 2,3 · todos 3,8).
- **Itens** não têm Vida: valem os números de hoje.

### Exemplos (Bronze)

| Personagem | Habilidade | Vida |
|---|---|---|
| Atacante corpo a corpo | alvo único 12 | 50 − 12 = **38** |
| Atacante à distância | alvo único 12 | 50 − 5 − 12 = **33** |
| Área | linha de frente 9 (grau 2) | 50 − 5 − 9 × 3 ÷ 1,25 ≈ **23** |
| Efeito | alvo único 10 + Queimar 7 × 2 turnos | 50 − 10 − 14 = **26** |
| Curandeiro | cura 8 num aliado | 50 − 5 − 32 = **13** |

## 3. Resultado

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
