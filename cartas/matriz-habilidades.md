# Matriz de Traços: Raça + Classe + Elemento

Em vigor desde dezembro de 2026. Base: `matriz_habilidades_tcg-v2.xlsx`. No jogo, os Traços estão em `TRACOS`
(js/data.js) e são montados por `traitAbil` (js/cards-core.js), que confere as regras de combinação. Ordem de trabalho:

1. **Matriz de Traços** (este documento): cada Traço traduzido para as peças que o jogo entende, com o preço.
2. **Regra de balanceamento**: `cartas/regras-de-balanceamento.md`.
3. **Implementação**: tudo de uma vez (mecânicas novas, regras de combinação e gerador no Editor).
4. **Remontar as cartas** com Traços e medir no simulador.

**Coluna "Preço":** quanto o Traço desconta de Vida no padrão (alvo único, 1 turno, força padrão, grau 1, dano da
base). Numa habilidade, somam-se os 3 Traços; depois divide-se pelo grau e soma-se o alcance (não há custo extra por
estados somados). Os estados de Raça e Elemento numa habilidade em área
custam pela área (ver a regra nova).

## Como uma habilidade é montada

**Traço** é cada pedaço de texto com uma função que vem da Raça, da Classe ou do Elemento da carta (na planilha,
"fragmento"). Toda habilidade junta três Traços: um de cada.

| Passo | Vem de | O que define |
|---|---|---|
| 1. Postura | Raça (10 Traços) | um estado em si, nos aliados ou no alvo, uma ação ou um modificador |
| 2. Ação | Classe (10 Traços) | o tipo (Ataque ou Suporte), a área e a parte principal |
| 3. Efeito final | Elemento (6 Traços) | um estado no alvo, em si ou uma ação |

**Estado** é o que fica no personagem por alguns turnos, com ícone (Queimado, Fúria, Escudo…: a lista `STATUS`).
Ação (Empurrar, Banir…) e modificador (Ignora escudos, área, condição de dano) não são estados: valem só na hora.

**Vocabulário da planilha → jogo**

| Na planilha | No jogo |
|---|---|
| fileira, fileira frontal, linha | **Linha de frente** (ou a fileira de trás) |
| coluna, "o alvo atrás", "entre fileiras" | **Fila** (o alvo e quem está atrás dele) |
| N dano | o Ataque escrito na habilidade |
| +N Atq | Fúria (+N de dano) |
| −N Atq, −N atributos | Enfraquecido (−N de dano) |
| +N Def, escudo, escudo místico | Escudo (−N de dano recebido) |
| −N Def, Exposto, marca | Exposto (+N de dano recebido) |
| ignora escudos / Def | Ignora defesa e bloqueio (Perfurar) |
| imune a debuffs / controle | Abençoado |
| impede curas | Amaldiçoado |
| silencia, sela habilidades | Isolado |
| paralisa, soterra, derruba | Atordoado |
| atrasa ação, reduz velocidade | Congelado (recarga 1 turno mais longa) |
| devolve / reflete dano | Espinhos |
| drena PV | Drenar vida (recupera metade do dano causado) |
| anula / dissipa / remove bônus | Tirar estados positivos |
| purifica debuffs | Tirar estados negativos |

**Peças de uma habilidade** (coluna "Peça" das tabelas): `dano` · `área` · `alvo:` estado no alvo · `si:` estado
neste personagem · `aliados:` estado em todos os seus personagens · `ação:` ação na hora · `perfurar` · `cura si` ·
`cura todos` · no Suporte: `sup cura`, `sup dá:` estado no aliado, `sup custo:` estado negativo no aliado, `sup ação:`.

**Situação**

| Marca | Significa |
|---|---|
| ✅ | já existe no jogo, igual |
| 🟡 | existe com outro nome ou pede um ajuste pequeno (escrito na observação) |
| ❌ | precisa de mecânica nova (código N, lista mais abaixo) |
| 🔁 | sugiro trocar o Traço (repetido, contraditório ou sem efeito no jogo); a troca já está na coluna "No jogo" |

**Resumo**

| Aba | ✅ | 🟡 | 🔁 | ❌ | ✨ novo |
|---|---|---|---|---|---|
| Raças (70) | 17 | 20 | 7 | 26 | |
| Classes (70) | 36 | 11 | 7 | 16 | |
| Elementos (42) | 17 | 12 | 3 | 3 | 7 (Poder do elemento) |
| **Total (182)** | **70** | **43** | **17** | **45** | **7** |

---

## Raças (postura)

### Arcanos

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | Amplifica +N no efeito seguinte | Este personagem fica com Fúria (+N de dano, 1 turno). | si: Fúria | 🟡 | 2 | "efeito seguinte" vira Fúria em si |
| 2 | Ignora escudos | Ignora defesa e bloqueio. | perfurar | ✅ | 3 |  |
| 3 | Reduz em N a recarga | As habilidades deste personagem ficam prontas para usar. | ação: Recarregar (em si) | 🟡 | 3 | hoje Recarregar só existe no Suporte |
| 4 | Troca de posição com 1 aliado | Troca de lugar com um personagem seu. | ação: Mudar de lugar (em si) | 🟡 | 3 | hoje só itens mudam de lugar |
| 5 | Marca runa (+N dano no próximo turno) | Deixa o alvo Exposto (+N de dano recebido, 1 turno). | alvo: Exposto | 🟡 | 2 |  |
| 6 | Reflete N dano mágico | Este personagem fica com Espinhos (N de dano em quem o atacar). | si: Espinhos | 🟡 | 2 | o jogo não separa dano mágico |
| 7 | Anula bônus do alvo | Tira os estados positivos do alvo. | ação: Dissipar | ✅ | 3 |  |
| 8 | Atinge toda a fileira | A habilidade atinge a linha de frente. | área → linha de frente | 🟡 | 1 (e os estados passam a contar a área) | modificador de área (regra C2) |
| 9 | Duplica efeito se alvo tiver debuff | +N de dano se o alvo tiver algum estado negativo. | condição | ❌ | 1 (+6 de dano na condição) | N3 |
| 10 | +N escudo místico (N turnos) | Este personagem fica com Escudo (−N de dano recebido). | si: Escudo | 🟡 | 2 |  |

### Abissais

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | Fica Oculto (N turnos) | Este personagem fica com Oculto. | si: Oculto | ✅ | 2 |  |
| 2 | Deixa Exposto | Deixa o alvo Exposto (+N de dano recebido). | alvo: Exposto | ✅ | 2 |  |
| 3 | −N Atq nos inimigos da área | Deixa os atingidos Enfraquecido (−N de dano). | alvo: Enfraquecido | ✅ | 2 |  |
| 4 | Drena N PV do alvo | Este personagem recupera metade do dano causado. | ação: Drenar | 🟡 | 3 | no jogo é metade do dano, não N |
| 5 | Impede curas (N turnos) | Deixa o alvo Amaldiçoado. | alvo: Amaldiçoado | ✅ | 2 |  |
| 6 | −N Def no alvo (N turnos) | Este personagem fica com Vampirismo (+N PV a cada ataque que acertar). | si: Vampirismo | 🔁 | 2 | era igual ao 2 (Exposto); Vampirismo não aparece na matriz |
| 7 | Consome 1 bônus e ganha +N dano | Tira os estados positivos do alvo. | ação: Dissipar | 🟡 | 3 | o "+N dano" fica no número de dano |
| 8 | −N PV máximo do alvo | O alvo perde N de Vida máxima. | ação nova | ❌ | 2 | N6 |
| 9 | Transfere debuffs próprios ao alvo | Passa os estados negativos deste personagem para o alvo. | ação nova | ❌ | 3 | N9 |
| 10 | Sobrevive a golpe fatal com 1 PV | Este personagem fica com Inabalável. | si: estado novo | ❌ | 4 | N7 |

### Elementares

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | +N escudo (N turnos) | Este personagem fica com Escudo (−N de dano recebido). | si: Escudo | ✅ | 2 |  |
| 2 | Pulsa N dano em N adjacentes | A habilidade atinge a linha de frente. | área → linha de frente | 🟡 | 1 (e os estados passam a contar a área) | modificador de área (regra C2) |
| 3 | +N em efeitos elementais | Deixa o alvo Molhado (+N de dano elétrico). | alvo: Molhado | 🔁 | 2 | o original repete a folga dos Elementares (efeito mais longo) |
| 4 | Purifica próprios debuffs | Tira os estados negativos deste personagem. | ação: Limpar (em si) | 🟡 | 3 | hoje Limpar só existe no Suporte |
| 5 | Move-se sem bloqueio | Pode mirar em qualquer um, mesmo com Provocando. | modificador novo | ❌ | 2 | N15 (o "bloqueio" do jogo é o Provocando) |
| 6 | Converte N dano elemental em cura | Este personagem fica com Absorção (+N PV cada vez que recebe dano). | si: estado novo | ❌ | 2 | N8 |
| 7 | Imune a debuffs (N turnos) | Este personagem fica com Abençoado. | si: Abençoado | ✅ | 2 |  |
| 8 | +N dano contra escudos | +N de dano se o alvo tiver Escudo ou Protegido. | condição | ❌ | 1 (+6 de dano na condição) | N3 |
| 9 | +N esquiva (N turnos) | Este personagem fica com Esquivo. | si: estado novo | ❌ | 4 | N1 |
| 10 | +N dano para aliados elementais | Seus personagens ficam com Fúria (+N de dano). | aliados: Fúria | 🟡 | 6 | sem "só do mesmo Elemento" |

### Titânicos

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | Imune a controle (N turnos) | Este personagem fica com Abençoado. | si: Abençoado | 🟡 | 2 |  |
| 2 | Esmaga N alvos (N dano) | A habilidade atinge a linha de frente. | área → linha de frente | 🟡 | 1 (e os estados passam a contar a área) | modificador de área (regra C2) |
| 3 | +N dano bruto | Este personagem fica com Fúria (+N de dano). | si: Fúria | 🔁 | 2 | "+N dano" sozinho não gera texto; vira Fúria |
| 4 | Absorve 50% do dano de 1 aliado | Este personagem fica com Provocando. | si: Provocando | 🟡 | 2 | puxa os ataques para si |
| 5 | +N Def (N turnos) | Este personagem fica com Escudo (−N de dano recebido). | si: Escudo | ✅ | 2 |  |
| 6 | −N Atq na fileira frontal | Deixa os atingidos Enfraquecido (−N de dano). | alvo: Enfraquecido | ✅ | 2 | com área linha de frente, pela Classe |
| 7 | Ignora redução de dano em feridos | +N de dano se o alvo estiver abaixo da metade da Vida. | condição | ❌ | 1 (+6 de dano na condição) | N3 |
| 8 | Bloqueia próximo ataque físico | Este personagem fica com Protegido (1 turno). | si: Protegido | 🟡 | 2 | metade do dano, não bloqueio total |
| 9 | Atrasa ação do alvo (N turnos) | Deixa o alvo Congelado. | alvo: Congelado | 🟡 | 2 |  |
| 10 | Cura N PV ao sofrer ataque | Este personagem fica com Absorção (+N PV cada vez que recebe dano). | si: estado novo | ❌ | 2 | N8 |

### Bestiais

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | Ganha Fúria (+N dano, N turnos) | Este personagem fica com Fúria (+N de dano). | si: Fúria | ✅ | 2 |  |
| 2 | Ignora N Def do alvo | Ignora defesa e bloqueio. | perfurar | ✅ | 3 |  |
| 3 | Revela ocultos (N turnos) | Tira o Oculto de todos os personagens do adversário. | ação nova | ❌ | 3 | N11 |
| 4 | Ataque duplo neste turno | Este personagem pode usar mais uma habilidade neste turno. | ação: Energia (em si) | 🟡 | 3 | hoje Energia só existe no Suporte |
| 5 | +N dano contra alvo mais ferido | +N de dano se o alvo for o mais ferido. | condição | ❌ | 1 (+6 de dano na condição) | N3 |
| 6 | Sangra (−N PV, N turnos) | Deixa o alvo Sangrando (−N PV a cada habilidade usada). | alvo: Sangrando | ✅ | 2 |  |
| 7 | Salta para a retaguarda | Este personagem vai para a fileira de trás. | ação nova | ❌ | 3 | N4 |
| 8 | Imune a paralisia e medo (N turnos) | Este personagem fica com Abençoado. | si: Abençoado | 🟡 | 2 |  |
| 9 | +N dano por PV perdido | +N de dano a cada 10 PV que este personagem perdeu. | condição | ❌ | 1 (+6 de dano na condição) | N3 |
| 10 | Impede alvo de recuar ou ocultar | Deixa o alvo Rastreado. | alvo: estado novo | ❌ | 2 | N11 |

### Fauna

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | +N Def por aliado em campo | +N de dano por outro personagem seu em campo. | condição | ❌ | 1 (+6 de dano na condição) | N3; sem a contagem vira só si: Escudo |
| 2 | Fica Oculto à distância (N turnos) | Este personagem fica com Oculto. | si: Oculto | 🟡 | 2 | sem "à distância" |
| 3 | Age primeiro na rodada | Este personagem pode usar mais uma habilidade neste turno. | ação: Energia (em si) | 🔁 | 3 | "agir primeiro" vira agir de novo; Ímpeto (N12) ficou fora: só faria sentido como passiva |
| 4 | Esquiva do próximo ataque | Este personagem fica com Esquivo. | si: estado novo | ❌ | 4 | N1 |
| 5 | +N dano por aliado adjacente | +N de dano por personagem seu ao lado deste. | condição | ❌ | 1 (+6 de dano na condição) | N3 |
| 6 | Recua sem sofrer contra-ataque | Este personagem vai para a fileira de trás. | ação nova | ❌ | 3 | N4 (o jogo não tem contra-ataque) |
| 7 | −N precisão no alvo (N turnos) | Deixa o alvo Desorientado. | alvo: estado novo | ❌ | 1 | N2 |
| 8 | +N esquiva para aliados próximos | Seus personagens ficam com Esquivo. | aliados: estado novo | ❌ | 12 | N1 |
| 9 | +N dano no 1º turno | +N de dano no primeiro turno deste personagem em campo. | condição | ❌ | 1 (+6 de dano na condição) | N3 |
| 10 | Ignora penalidades de terreno | Este personagem fica com Adaptado. | si: estado novo | ❌ | 1 | N13 |

Nenhum Traço de Fauna cura, e a folga de Fauna hoje é "cura custa 3 a menos" (ver F1).

### Terrenos

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | +N regeneração (N turnos) | Este personagem fica com Regeneração (+N PV). | si: Regeneração | ✅ | 2 |  |
| 2 | Reduz em N todo dano recebido | Este personagem fica com Escudo (−N de dano recebido). | si: Escudo | ✅ | 2 |  |
| 3 | Bloqueia ataques à distância | Este personagem fica com Abrigado. | si: estado novo | ❌ | 2 | N14 |
| 4 | Soterra alvo (sem agir por N turnos) | Deixa o alvo Atordoado. | alvo: Atordoado | ✅ | 2 |  |
| 5 | Imune a empurrões e quedas | Este personagem fica com Firme. | si: estado novo | ❌ | 1 | N5 (só faz sentido com N4) |
| 6 | Redireciona N dano ao solo | Seus personagens ficam com Escudo (−N de dano recebido). | aliados: Escudo | 🔁 | 6 | era igual ao 2 |
| 7 | Impede avanço inimigo (N turnos) | Deixa o alvo Enlameado. | alvo: Enlameado | 🔁 | 2 | o jogo não tem avanço |
| 8 | Cura N PV ao fim do turno se imóvel | Cura N deste personagem. | cura si | 🔁 | 9 (cura 5) | era igual ao 1 (Regeneração) |
| 9 | Devolve N dano corpo a corpo | Este personagem fica com Espinhos (N de dano em quem o atacar). | si: Espinhos | ✅ | 2 |  |
| 10 | Aliados adjacentes imunes a deslocamento | Seus personagens ficam com Firme. | aliados: estado novo | ❌ | 3 | N5 |

---

## Classes (ação)

### Vanguarda (corpo a corpo)

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | bloqueia N dano na frente | Ataque, alvo único: N de dano. Este personagem fica com Escudo. | dano + si: Escudo | 🟡 | 8 |  |
| 2 | avança na fileira frontal (N dano) | Ataque, alvo único: N de dano. | dano | ✅ | 6 |  |
| 3 | provoca N inimigos (N turnos) | Ataque, alvo único: N de dano. Este personagem fica com Provocando. | dano + si: Provocando | ✅ | 8 |  |
| 4 | impede avanço na linha | Ataque, alvo único: N de dano. Deixa o alvo Enfraquecido. | dano + alvo: Enfraquecido | 🔁 | 8 | o jogo não tem avanço |
| 5 | +N Def aos aliados próximos | Suporte, linha de frente: dá Escudo aos aliados. | sup dá: Escudo | ✅ | 4 |  |
| 6 | empurra alvo (N dano) | Ataque, alvo único: N de dano. Empurra o alvo para a fileira de trás. | dano + ação nova | ❌ | 9 | N4 |
| 7 | intercepta ataque em aliado adjacente | Suporte, alvo único: dá Protegido ao aliado. | sup dá: Protegido | 🟡 | 2 |  |
| 8 | −N Def no alvo e causa N dano | Ataque, alvo único: N de dano. Deixa o alvo Exposto. | dano + alvo: Exposto | ✅ | 8 |  |
| 9 | recupera N escudo por turno | Ataque, alvo único: N de dano. Este personagem fica com Regeneração. | dano + si: Regeneração | 🟡 | 8 |  |
| 10 | varre até N inimigos (N dano) | Ataque, linha de frente: N de dano. | dano (linha de frente) | ✅ | 7 |  |

### Furtivos (corpo a corpo)

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | embosca pelas costas (N dano crítico) | Ataque, alvo único: N de dano (acima da base). | dano | 🟡 | 6 | "crítico" = dano maior, pago na Vida |
| 2 | ignora escudos (N dano) | Ataque, alvo único: N de dano. Ignora defesa e bloqueio. | dano + perfurar | ✅ | 9 |  |
| 3 | causa N dano e fica Oculto | Ataque, alvo único: N de dano. Este personagem fica com Oculto. | dano + si: Oculto | ✅ | 8 |  |
| 4 | atinge alvo mais distante (N dano) | Ataque, alvo único, à distância: N de dano. | dano + alcance | ✅ | 6 (+6 de alcance) |  |
| 5 | +N dano contra alvos isolados | +N de dano se o alvo não tiver ninguém ao lado. | dano + condição | ❌ | 7 (+6 de dano na condição) | N3 |
| 6 | −N Atq no alvo e causa N dano | Ataque, alvo único: N de dano. Deixa o alvo Enfraquecido. | dano + alvo: Enfraquecido | ✅ | 8 |  |
| 7 | +N dano em alvos abaixo de 50% PV | +N de dano se o alvo estiver abaixo da metade da Vida. | dano + condição | ❌ | 7 (+6 de dano na condição) | N3 |
| 8 | remove bônus e causa N dano | Ataque, alvo único: N de dano. Tira os estados positivos do alvo. | dano + ação: Dissipar | ✅ | 9 |  |
| 9 | ataca N alvos entre fileiras (N dano) | Ataque, fila: N de dano. | dano (fila) | ✅ | 6 |  |
| 10 | causa N dano e deixa Exposto | Ataque, alvo único: N de dano. Deixa o alvo Exposto. | dano + alvo: Exposto | ✅ | 8 |  |

### Atiradores (à distância)

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | dispara à distância (N dano) | Ataque, alvo único: N de dano. | dano | ✅ | 6 |  |
| 2 | atinge N alvos (N dano) | Ataque, linha de frente: N de dano. | dano (linha de frente) | 🟡 | 7 |  |
| 3 | ataca sem contra-ataque (N dano) | Ataque, alvo único: N de dano. Este personagem fica com Oculto. | dano + si: Oculto | 🔁 | 8 | o jogo não tem contra-ataque |
| 4 | perfura toda a coluna (N dano) | Ataque, fila: N de dano. | dano (fila) | ✅ | 6 |  |
| 5 | causa N dano e recua | Ataque, alvo único: N de dano. Este personagem vai para a fileira de trás. | dano + ação nova | ❌ | 9 | N4 |
| 6 | disparo perfurante (N dano, ignora Def) | Ataque, alvo único: N de dano. Ignora defesa e bloqueio. | dano + perfurar | ✅ | 9 |  |
| 7 | causa N dano e impede avanço | Ataque, alvo único: N de dano. Deixa o alvo Enlameado. | dano + alvo: Enlameado | 🔁 | 8 | o jogo não tem avanço |
| 8 | causa N dano e ganha +N esquiva | Ataque, alvo único: N de dano. Este personagem fica com Esquivo. | dano + si: estado novo | ❌ | 10 | N1 |
| 9 | +N dano em alvos distantes | +N de dano se o alvo estiver na fileira de trás. | dano + condição | ❌ | 7 (+6 de dano na condição) | N3 |
| 10 | causa N dano e reduz velocidade | Ataque, alvo único: N de dano. Deixa o alvo Congelado. | dano + alvo: Congelado | 🟡 | 8 |  |

### Conjuradores (à distância)

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | detona área (N dano) | Ataque, todos: N de dano. | dano (todos) | ✅ | 9 |  |
| 2 | −N atributos no alvo (N turnos) | Ataque, alvo único: N de dano. Deixa o alvo Enfraquecido. | dano + alvo: Enfraquecido | 🟡 | 8 |  |
| 3 | move N alvos de posição | Ataque, alvo único: N de dano. Empurra o alvo para a outra fileira. | dano + ação nova | ❌ | 9 | N4 |
| 4 | invoca aliado (N PV, N turnos) | Ataque, alvo único: N de dano. Deixa o alvo Desorientado. | dano + alvo: estado novo | 🔁 | 8 | Invocar ficou fora (N16); a ilusão confunde o alvo (N2) |
| 5 | altera fileira inimiga (N turnos) | Ataque, linha de frente: N de dano. Empurra os atingidos para a fileira de trás. | dano + ação nova | ❌ | 14 | N4 |
| 6 | atinge toda a fileira (N dano) | Ataque, linha de frente: N de dano. | dano (linha de frente) | ✅ | 7 |  |
| 7 | sela habilidades (N turnos) e causa N dano | Ataque, alvo único: N de dano. Deixa o alvo Isolado. | dano + alvo: Isolado | ✅ | 8 |  |
| 8 | cria zona de N dano (N turnos) | Ataque, todos: N de dano. Deixa os atingidos Queimado. | dano + alvo: Queimado | 🟡 | 15 | a "zona" vira dano por turno em todos |
| 9 | dissipa escudos e causa N dano | Ataque, alvo único: N de dano. Tira os estados positivos do alvo. | dano + ação: Dissipar | ✅ | 9 |  |
| 10 | raio concentrado (N dano em 1 alvo) | Ataque, alvo único: N de dano. | dano | ✅ | 6 |  |

### Canalizadores (à distância)

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | transfere N PV próprios a 1 aliado | Suporte, alvo único: cura N do aliado. Este personagem perde N PV. | sup cura + custo novo | ❌ | 13 (cura 9) | N20 (sem o custo, é só cura ✅) |
| 2 | +N dano no próximo ataque aliado | Suporte, alvo único: dá Fúria ao aliado. | sup dá: Fúria | ✅ | 2 |  |
| 3 | drena N energia/dano do alvo | Ataque, alvo único: N de dano. Este personagem recupera metade do dano causado. | dano + ação: Drenar | ✅ | 9 |  |
| 4 | feixe direto (N dano) | Ataque, alvo único: N de dano. | dano | ✅ | 6 |  |
| 5 | concede +N escudo (N turnos) | Suporte, alvo único: dá Escudo ao aliado. | sup dá: Escudo | ✅ | 2 |  |
| 6 | converte N dano sofrido em cura aliada | Suporte, alvo único: dá Absorção ao aliado. | sup dá: estado novo | ❌ | 2 | N8 |
| 7 | iguala PV entre si e 1 aliado | Suporte, alvo único: este personagem e o aliado ficam com a média das Vidas. | sup ação nova | ❌ | 3 | N10 |
| 8 | transfere debuff aliado para inimigo | Ataque, alvo único: N de dano. Passa os estados negativos de um personagem seu para o alvo. | dano + ação nova | ❌ | 9 | N9 |
| 9 | faz habilidade aliada atingir +N alvos | Suporte, alvo único: dá Ampliar ao aliado. | sup dá: estado novo | ❌ | 3 | N18 |
| 10 | drena N PV e cura aliados próximos | Ataque, alvo único: N de dano. Cura N de todos os seus personagens. | dano + cura todos | ✅ | 21 (cura 3) |  |

### Suporte (à distância)

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | cura N PV de 1 aliado | Suporte, alvo único: cura N do aliado. | sup cura | ✅ | 13 (cura 9) |  |
| 2 | dá Escudo a 1 aliado | Suporte, alvo único: dá Escudo ao aliado. | sup dá: Escudo | ✅ | 2 |  |
| 3 | dá Fúria ao grupo | Suporte, todos: dá Fúria aos aliados. | sup dá: Fúria | ✅ | 6 |  |
| 4 | purifica debuffs e cura N PV | Suporte, alvo único: cura N do aliado. Tira os estados negativos do aliado. | sup cura + sup ação: Limpar | ✅ | 16 (cura 9) |  |
| 5 | concede ação extra a 1 aliado | Suporte, alvo único: o aliado pode usar mais uma habilidade neste turno. | sup ação: Energia | ✅ | 3 |  |
| 6 | cura N PV da fileira aliada | Suporte, linha de frente: cura N dos aliados. | sup cura | ✅ | 15 (cura 9) |  |
| 7 | dá imunidade a debuffs (N turnos) | Suporte, alvo único: dá Abençoado ao aliado. | sup dá: Abençoado | ✅ | 2 |  |
| 8 | +N Atq e Def na equipe (N turnos) | Suporte, todos: dá Escudo aos aliados. | sup dá: Escudo | 🔁 | 6 | um Traço dá um estado (regra C1); o 3 já dá Fúria ao grupo |
| 9 | impede aliado de cair abaixo de 1 PV | Suporte, alvo único: dá Inabalável ao aliado. | sup dá: estado novo | ❌ | 4 | N7 |
| 10 | regenera N PV por N turnos no alvo | Suporte, alvo único: dá Regeneração ao aliado. | sup dá: Regeneração | ✅ | 2 |  |

### Artífices (corpo a corpo)

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | constrói barreira (N PV) | Suporte, alvo único: dá Protegido ao aliado. | sup dá: Protegido | 🔁 | 2 | Invocar ficou fora (N16); a barreira vira Protegido |
| 2 | arma armadilha (N dano) | O próximo personagem que o adversário colocar em campo recebe N de dano. | ação nova | ❌ | 6 | N17 |
| 3 | +N Atq e Def em 1 aliado | Suporte, alvo único: dá Escudo ao aliado. | sup dá: Escudo | 🔁 | 2 | um Traço dá um estado (regra C1); o 4 já dá Fúria |
| 4 | dá Fúria a 1 aliado | Suporte, alvo único: dá Fúria ao aliado. | sup dá: Fúria | ✅ | 2 |  |
| 5 | disparo mecânico perfurante (N dano) | Ataque, alvo único: N de dano. Ignora defesa e bloqueio. | dano + perfurar | ✅ | 9 |  |
| 6 | restaura N pontos de escudo/construto | Suporte, alvo único: cura N do aliado. | sup cura | 🟡 | 13 (cura 9) | "construto" não existe; vira cura |
| 7 | gera +N escudo/turno aos aliados | Suporte, todos: dá Escudo aos aliados. | sup dá: Escudo | 🟡 | 6 |  |
| 8 | detona carga (N dano e quebra escudos) | Ataque, linha de frente: N de dano. Tira os estados positivos dos atingidos. | dano + ação: Dissipar | ✅ | 14 |  |
| 9 | bloqueia N dano em área | Suporte, linha de frente: dá Escudo aos aliados. | sup dá: Escudo | 🟡 | 4 |  |
| 10 | ataques aliados ignoram Def (N turnos) | Suporte, alvo único: dá Afiado ao aliado. | sup dá: estado novo | ❌ | 3 | N19 |

---

## Elementos (efeito final)

### Fogo

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | e Queima (−N PV, N turnos) | Deixa o alvo Queimado (−N PV). | alvo: Queimado | ✅ | 2 |  |
| 2 | e causa N dano na fileira | Deixa o alvo Queimado (−N PV, 30% de espalhar). | alvo: Queimado + espalhar | 🟡 | 2 (o espalhar não custa) | o fogo passa para o vizinho |
| 3 | e destrói escudos do alvo | Tira os estados positivos do alvo. | ação: Dissipar | ✅ | 3 |  |
| 4 | e causa N dano em N adjacentes | A habilidade atinge a linha de frente. | área → linha de frente | 🟡 | 1 (e os estados passam a contar a área) | modificador de área (regra C2) |
| 5 | e causa N dano ao fim do turno | Este personagem fica com Fúria (+N de dano). | si: Fúria | 🔁 | 2 | era igual ao 1 (Queimado) |
| 6 | — | +N de dano de Fogo ("18 de dano de Fogo"); no Suporte, cura +N. | poder (padrão 3) | ✨ | 1 a cada 3 de dano (cura: 1 por ponto) | Poder do elemento (novo) |

### Ar

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | e empurra para a fileira de trás | Empurra o alvo para a fileira de trás. | ação nova | ❌ | 3 | N4 |
| 2 | e dá +N esquiva (1 turno) | Este personagem fica com Esquivo (1 turno). | si: estado novo | ❌ | 4 | N1 |
| 3 | e atinge também o alvo atrás | A habilidade atinge a fila. | área → fila | 🟡 | 0 (e os estados passam a contar a área) | modificador de área (regra C2) |
| 4 | e atrasa ação do alvo (N turnos) | Deixa o alvo Congelado. | alvo: Congelado | 🟡 | 2 |  |
| 5 | e dissipa bônus do alvo | Tira os estados positivos do alvo. | ação: Dissipar | ✅ | 3 |  |
| 6 | — | +N de dano de Ar ("18 de dano de Ar"); no Suporte, cura +N. | poder (padrão 3) | ✨ | 1 a cada 3 de dano (cura: 1 por ponto) | Poder do elemento (novo) |

### Eletricidade

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | e paralisa (N turnos) | Deixa o alvo Atordoado. | alvo: Atordoado | ✅ | 2 |  |
| 2 | e salta em N alvos (N dano) | A habilidade atinge a fila. | área → fila | 🟡 | 0 (e os estados passam a contar a área) | modificador de área (regra C2) |
| 3 | e deixa Exposto (+N dano recebido) | Deixa o alvo Exposto. | alvo: Exposto | ✅ | 2 |  |
| 4 | e reduz Def em N (N turnos) | Deixa o alvo Eletrocutado (−N PV por turno, o dobro se Molhado). | alvo: Eletrocutado | 🔁 | 2 | era igual ao 3; Eletrocutado é o estado da Eletricidade e faltava na matriz |
| 5 | e interrompe canalizações | Deixa o alvo Enlameado. | alvo: Enlameado | 🟡 | 2 | "canalização" não existe; Enlameado impede a recarga |
| 6 | — | +N de dano de Eletricidade ("18 de dano de Eletricidade"); no Suporte, cura +N. | poder (padrão 3) | ✨ | 1 a cada 3 de dano (cura: 1 por ponto) | Poder do elemento (novo) |

### Água

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | e Encharca (+N dano elétrico/gélido) | Deixa o alvo Molhado (+N de dano elétrico). | alvo: Molhado | ✅ | 2 | não existe dano gélido |
| 2 | e purifica debuffs curando N PV | Cura N deste personagem e tira os estados negativos dele. | cura si + ação: Limpar (em si) | 🟡 | 12 (cura 5) | no Suporte: no aliado (✅) |
| 3 | e reduz Atq em N (N turnos) | Deixa o alvo Enfraquecido. | alvo: Enfraquecido | ✅ | 2 |  |
| 4 | e congela (sem atacar por N turnos) | Deixa o alvo Congelado. | alvo: Congelado | 🟡 | 2 | no jogo Congelado alonga a recarga; "sem atacar" seria Atordoado |
| 5 | e cura N PV no aliado mais ferido | Cura N de todos os seus personagens. | cura todos | 🟡 | 15 (cura 3) | sem "o mais ferido" |
| 6 | — | +N de dano de Água ("18 de dano de Água"); no Suporte, cura +N. | poder (padrão 3) | ✨ | 1 a cada 3 de dano (cura: 1 por ponto) | Poder do elemento (novo) |

### Planta

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | e Envenena (−N PV, N turnos) | Deixa o alvo Envenenado (−N PV). | alvo: Veneno | ✅ | 2 |  |
| 2 | e imobiliza (N turnos) | Deixa o alvo Atordoado. | alvo: Atordoado | 🟡 | 2 | o jogo não tem movimento; "imobilizado" vira sem atacar |
| 3 | e drena N PV para si | Este personagem recupera metade do dano causado. | ação: Drenar | ✅ | 3 |  |
| 4 | e deixa Enlameado (N turnos) | Deixa o alvo Enlameado. | alvo: Enlameado | ✅ | 2 |  |
| 5 | e devolve N dano ao atacante | Este personagem fica com Espinhos. | si: Espinhos | ✅ | 2 |  |
| 6 | — | +N de dano de Planta ("18 de dano de Planta"); no Suporte, cura +N. | poder (padrão 3) | ✨ | 1 a cada 3 de dano (cura: 1 por ponto) | Poder do elemento (novo) |

### Terra

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | e imobiliza no chão (N turnos) | Deixa o alvo Enlameado. | alvo: Enlameado | 🟡 | 2 |  |
| 2 | e ganha Escudo (−N dano, N turnos) | Este personagem fica com Escudo. | si: Escudo | ✅ | 2 |  |
| 3 | e derruba anulando postura (N turnos) | Deixa o alvo Atordoado. | alvo: Atordoado | ✅ | 2 |  |
| 4 | e reduz Def em N | Deixa o alvo Exposto. | alvo: Exposto | ✅ | 2 |  |
| 5 | e ganha +N Def (1 turno) | Este personagem fica com Provocando (1 turno). | si: Provocando | 🔁 | 2 | era igual ao 2 (Escudo) |
| 6 | — | +N de dano de Terra ("18 de dano de Terra"); no Suporte, cura +N. | poder (padrão 3) | ✨ | 1 a cada 3 de dano (cura: 1 por ponto) | Poder do elemento (novo) |

### Vazio

| # | Planilha | No jogo | Peça | Sit. | Preço | Observação |
|---|---|---|---|---|---|---|
| 1 | e bane do campo (N turnos) | Manda o alvo para o descarte (se o adversário tiver 2 ou mais personagens em campo). | ação: Banir | 🟡 | 9 | no jogo Banir é para sempre, não por N turnos |
| 2 | e anula bônus e escudos | Tira os estados positivos do alvo. | ação: Dissipar | ✅ | 3 |  |
| 3 | e silencia habilidades (N turnos) | Deixa o alvo Isolado. | alvo: Isolado | ✅ | 2 |  |
| 4 | e consome N PV máximo | O alvo perde N de Vida máxima. | ação nova | ❌ | 2 | N6 |
| 5 | e fica Oculto (N turnos) | Este personagem fica com Oculto. | si: Oculto | ✅ | 2 |  |
| 6 | — | +N de dano de Vazio ("18 de dano de Vazio"); no Suporte, cura +N. | poder (padrão 3) | ✨ | 1 a cada 3 de dano (cura: 1 por ponto) | Poder do elemento (novo) |

---

## Mecânicas novas (❌)

Entram 18 das 21 (N12, N16 e N21 ficaram fora, com os Traços trocados). Cada uma é uma peça nova no jogo (motor, servidor do PvP, Editor e texto da carta). Complexidade: **B** baixa
(segue um estado que já existe) · **M** média · **A** alta (mexe no campo ou cria cartas).

| Cód. | Nome | Tipo | Como funciona | Usado por | Compl. |
|---|---|---|---|---|---|
| N1 | Esquivo | estado positivo | o próximo ataque que ele receber erra; o estado some depois disso | Elementares 9, Fauna 4 e 8, Atiradores 8, Ar 2 | B |
| N2 | Desorientado | estado negativo | ao atacar, joga uma moeda: se sair coroa, erra | Fauna 7, Conjuradores 4 | B |
| N3 | Condição de dano | modificador | +N de dano só quando a condição vale. Condições: alvo abaixo da metade da Vida · alvo mais ferido · alvo com estado negativo · alvo com Escudo ou Protegido · alvo sem ninguém ao lado · alvo na fileira de trás · por personagem seu ao lado · por personagem seu em campo · a cada 10 PV perdidos · primeiro turno em campo | Arcanos 9, Elementares 8, Titânicos 7, Bestiais 5 e 9, Fauna 1, 5 e 9, Furtivos 5 e 7, Atiradores 9 | M |
| N4 | Mudar de fileira / Empurrar | ação | manda um personagem para a outra fileira (frente ↔ trás), se houver lugar livre; em si ou no alvo | Bestiais 7, Fauna 6, Vanguarda 6, Atiradores 5, Conjuradores 3 e 5, Ar 1 | A |
| N5 | Firme | estado positivo | não pode ser empurrado nem mudado de lugar (só faz sentido com N4) | Terrenos 5 e 10 | B |
| N6 | Ferir vida máxima | ação | o alvo perde N de Vida máxima (e a Vida atual, se passar do novo máximo) | Abissais 8, Vazio 4 | M |
| N7 | Inabalável | estado positivo | não cai abaixo de 1 PV enquanto durar | Abissais 10, Suporte 9 | B |
| N8 | Absorção | estado positivo | recupera N PV cada vez que recebe dano | Elementares 6, Titânicos 10, Canalizadores 6 | B |
| N9 | Transferir estados | ação | passa os estados negativos deste personagem (ou de um aliado) para o alvo | Abissais 9, Canalizadores 8 | M |
| N10 | Igualar vida | ação | este personagem e o aliado ficam com a média das duas Vidas (cada um até a própria Vida máxima) | Canalizadores 7 | B |
| N11 | Revelar / Rastreado | ação + estado negativo | Revelar tira o Oculto de todos os adversários; Rastreado não pode ficar Oculto | Bestiais 3 e 10 | B |
| N12 | Ímpeto | estado positivo ou passiva | pode agir no turno em que entra em campo | — | **Fora**: só funciona como passiva, e Traço é parte de habilidade; Fauna 3 foi trocado |
| N13 | Adaptado | estado positivo | o estado do terreno não vale para ele | Fauna 10 | B |
| N14 | Abrigado | estado positivo | não pode ser alvo de habilidades à distância | Terrenos 3 | B |
| N15 | Ignorar Provocar | modificador | a habilidade pode mirar em qualquer um, mesmo com Provocando | Elementares 5 | B |
| N16 | Invocar | ação | coloca no seu campo um personagem temporário (N PV, some depois de N turnos); a barreira não tem habilidades | — | **Fora**: cria personagens temporários no campo e no PvP; muito trabalho para 2 Traços, que foram trocados |
| N17 | Armadilha | ação | o próximo personagem que o adversário colocar em campo recebe N de dano | Artífices 2 | M |
| N18 | Ampliar | estado positivo | a próxima habilidade de alvo único do aliado atinge a fila | Canalizadores 9 | M |
| N19 | Afiado | estado positivo | os ataques dele ignoram defesa e bloqueio enquanto durar | Artífices 10 | B |
| N20 | Sacrifício | custo | este personagem perde N PV ao usar a habilidade | Canalizadores 1 | B |
| N21 | Dois estados no Suporte | regra | o Suporte pode dar dois estados positivos de uma vez (ex.: Fúria e Escudo) | — | **Fora**: um Traço dá um estado só (regra C1); os 2 Traços foram trocados |

**Ajustes pequenos (🟡) que também pedem código:**

- **Ações em si numa habilidade de ataque:** Recarregar (Arcanos 3), Limpar (Elementares 4, Água 2), Energia
  (Bestiais 4) e Mudar de lugar (Arcanos 4). Hoje só existem no Suporte ou em itens.
- **Mais de um estado por habilidade:** no alvo, em si e nos aliados (regra C1). Hoje a habilidade guarda um de cada.
- **Modificador de área:** Raça ou Elemento muda a área da habilidade (Arcanos 8, Elementares 2, Titânicos 2, Fogo 4,
  Ar 3, Eletricidade 2). Ver regra C2.

---

## Regras de combinação

- **C1. Um Traço de cada.** Toda habilidade é feita de exatamente 3 Traços: 1 da Raça, 1 da Classe e 1 do
  Elemento da carta. Assim, olhando a habilidade, dá para ver de onde veio cada parte. Os estados podem se somar no
  mesmo personagem: Abissais 2 (Exposto no alvo) com Fogo 1 (Queimado no alvo) deixa o alvo Exposto **e** Queimado.
  Na implementação, a habilidade passa a aceitar mais de um estado no alvo, em si e nos aliados (hoje aceita um de cada).
- **C2. A área é da Classe.** Um modificador de área (Raça ou Elemento) só vale quando a Classe é de alvo único, e
  só um por habilidade. Ex.: Arcanos 8 ("atinge a linha de frente") com Conjuradores 10 ("raio em 1 alvo") não combina.
  O tipo (Ataque ou Suporte) também é da Classe. O **alcance é livre**: o Editor sugere o da Classe (corpo a corpo:
  Vanguarda, Furtivos, Artífices; à distância: Atiradores, Conjuradores, Canalizadores, Suporte), mas cada habilidade
  pode ter outro e paga o custo do alcance (0, 3 ou 6). O modificador de área vale também no Suporte (a cura ou o
  estado pega mais aliados).
- **C3. Estado repetido vira um só, com os turnos somados.** Se dois Traços dão o mesmo estado, a habilidade
  escreve um estado só, com os turnos dos dois somados (a força não soma: fica a do padrão ou a escolhida). Ex.:
  Abissais 2 (Exposto, 1 turno) com Eletricidade 3 (Exposto, 1 turno) = "Deixa o alvo Exposto (2 turnos)", custo
  −2 × 2 = −4. **Ações repetidas não combinam** (fazer a mesma coisa duas vezes não acrescenta nada): ex.: Arcanos 2
  com Furtivos 2, ambos Perfurar; Arcanos 7 com Vazio 2, ambos Tirar estados positivos.
- **C4. No Suporte vale a face de Suporte.** Quando a Classe dá uma habilidade de Suporte, cada Traço da Raça e do
  Elemento usa a sua face de Suporte (lista em "Faces de Suporte"): estado negativo no alvo vira estado positivo no
  aliado, ação no inimigo vira ação no aliado, modificador do golpe vira cura. Os Traços que já são bons para o aliado
  (Escudo, Fúria, Regeneração, Oculto, cura…) ficam como estão. O único negativo permitido é o custo de Suporte
  (`sup custo:`), de propósito.
- **C5. Ataque pode ser só de estados.** Estado no alvo (debuff) só entra numa habilidade de Ataque, mas o Ataque
  não precisa ter dano: num Traço de Classe "dano + estado", o dano pode ficar em 0, e sobra o estado. Ex.: Abissais 5
  (Amaldiçoado) + Conjuradores 2 sem dano (Enfraquecido) + Eletricidade 3 (Exposto) = "Deixa o alvo Amaldiçoado,
  Enfraquecido e Exposto", custo 2 + 2 + 2 = −6. Continua sendo Ataque: mira o adversário e encerra o turno. Traços
  de Classe que são só dano (ex.: Conjuradores 10) precisam de dano.
- **C6. Grau mínimo para o que trava o adversário** (na regra nova): Banir, Devolver e
  Isolado só em grau 3; Atordoado, Energia, Recarregar e Inabalável em grau 2 ou mais. As cartas atuais já seguem isso.
- **C7. No máximo um controle por habilidade.** Controle é o que tira a vez ou trava o adversário:
  Atordoado, Isolado, Congelado, Enlameado, Desorientado, Banir, Devolver à mão e Empurrar. Ex.: Terrenos 4
  (Atordoado) com Vazio 3 (Isolado) não combina. Pela C3, o mesmo controle vindo de dois Traços vira um só, com os
  turnos somados (ex.: Terrenos 4 com Terra 3 = Atordoado 2 turnos).

## Folgas

As folgas (Vida base a mais ou desconto por Raça, Classe e Elemento) **saem** na regra nova: a identidade da carta agora
vem dos Traços, escritos no texto. O preço de cada Traço está na coluna "Preço" das tabelas.

## Faces de Suporte

Num Suporte, estes Traços trocam de face (os outros já servem para o aliado e ficam iguais). Numa mesma lista as faces não se repetem: quando a face já existe, vira uma parecida (Fúria → Afiado → Ampliado, Oculto → Abrigado, Esquivo → Abrigado…). No jogo: `supFace` em
js/cards-core.js. Estado negativo → estado positivo parecido (Exposto → Protegido, Enfraquecido → Fúria, Sangrando →
Vampirismo, Atordoado → Inabalável, Isolado → Abençoado…); o que espalha → Ampliado; Tirar bônus → Tirar estados
negativos; Drenar → cura; Ferir → Absorção; Banir → Oculto; Empurrar → Abrigado; Transferir → Puxar estados do aliado;
Ignora defesa → Afiado; Ignora Provocando → Esquivo; +dano com condição → cura (por aliado em campo → Escudo, por
aliado ao lado → Protegido, por Vida perdida → Fúria).

### Raças

| Raça | # | No Ataque | No Suporte |
|---|---|---|---|
| Arcanos | 2 | Ignora escudos | Afiado no aliado |
| Arcanos | 5 | Marca runa (Exposto) | Protegido no aliado |
| Arcanos | 7 | Anula bônus do alvo | Tira os estados negativos do aliado |
| Arcanos | 9 | Explora fraquezas (+dano se o alvo tiver estado negativo) | Cura +N |
| Abissais | 2 | Deixa Exposto | Protegido no aliado |
| Abissais | 3 | Enfraquece o alvo | Fúria no aliado |
| Abissais | 4 | Drena vida | Cura +N |
| Abissais | 5 | Impede curas (Amaldiçoado) | Abençoado no aliado |
| Abissais | 7 | Consome os bônus do alvo | Tira os estados negativos do aliado |
| Abissais | 8 | Corrói a Vida máxima | Absorção no aliado |
| Abissais | 9 | Transfere os próprios estados negativos | Este personagem puxa para si os estados negativos do aliado |
| Elementares | 3 | Encharca (Molhado) | Regeneração no aliado |
| Elementares | 5 | Passa por cima do bloqueio (ignora Provocando) | Esquivo no aliado |
| Elementares | 8 | +dano contra Escudo ou Protegido | Cura +N |
| Titânicos | 6 | Enfraquece o alvo | Fúria no aliado |
| Titânicos | 7 | +dano em feridos (abaixo da metade da Vida) | Cura +N |
| Titânicos | 9 | Atrasa o alvo (Congelado) | Firme no aliado |
| Bestiais | 2 | Ignora a defesa | Afiado no aliado |
| Bestiais | 5 | +dano no alvo com menos Vida | Cura +N |
| Bestiais | 6 | Sangra o alvo | Vampirismo no aliado |
| Bestiais | 9 | +dano por Vida perdida | Fúria no aliado |
| Bestiais | 10 | Rastreia o alvo | Esquivo no aliado |
| Fauna | 1 | +dano por aliado em campo | Escudo no aliado |
| Fauna | 5 | +dano por aliado ao lado | Protegido no aliado |
| Fauna | 7 | Desorienta o alvo | Esquivo no aliado |
| Fauna | 9 | +dano na estreia | Cura +N |
| Terrenos | 4 | Soterra o alvo (Atordoado) | Inabalável no aliado |
| Terrenos | 7 | Impede o avanço (Enlameado) | Firme no aliado |

### Elementos

| Elemento | # | No Ataque | No Suporte |
|---|---|---|---|
| Fogo | 1 | Queima | Fúria no aliado |
| Fogo | 2 | Fogo que espalha | Ampliado no aliado |
| Fogo | 3 | Destrói escudos | Tira os estados negativos do aliado |
| Ar | 1 | Empurra o alvo | Abrigado no aliado |
| Ar | 4 | Atrasa o alvo (Congelado) | Firme no aliado |
| Ar | 5 | Dissipa os bônus | Tira os estados negativos do aliado |
| Eletricidade | 1 | Paralisa (Atordoado) | Inabalável no aliado |
| Eletricidade | 3 | Deixa Exposto | Protegido no aliado |
| Eletricidade | 4 | Eletrocuta | Afiado no aliado |
| Eletricidade | 5 | Interrompe (Enlameado) | Firme no aliado |
| Água | 1 | Encharca (Molhado) | Regeneração no aliado |
| Água | 3 | Enfraquece o alvo | Fúria no aliado |
| Água | 4 | Congela | Firme no aliado |
| Planta | 1 | Envenena | Espinhos no aliado |
| Planta | 2 | Imobiliza (Atordoado) | Inabalável no aliado |
| Planta | 3 | Drena vida | Cura +N |
| Planta | 4 | Enlameia | Firme no aliado |
| Terra | 1 | Prende no chão (Enlameado) | Firme no aliado |
| Terra | 3 | Derruba (Atordoado) | Inabalável no aliado |
| Terra | 4 | Deixa Exposto | Protegido no aliado |
| Vazio | 1 | Bane do campo | Oculto no aliado |
| Vazio | 2 | Anula bônus e escudos | Tira os estados negativos do aliado |
| Vazio | 3 | Silencia (Isolado) | Abençoado no aliado |
| Vazio | 4 | Consome a Vida máxima | Absorção no aliado |

## Decisões

1. **Trocas 🔁:** aprovadas.
2. **Mecânicas novas:** entram 18 (N1 a N11, N13 a N15 e N17 a N20). Ficaram fora N12 Ímpeto, N16 Invocar e N21 Dois estados no Suporte.
3. **Regra C1:** cada habilidade tem 1 Traço da Raça, 1 da Classe e 1 do Elemento; os estados podem se somar.
4. **Folgas:** saem na regra nova.
5. **Cartas com várias habilidades:** com 2 ou 3 habilidades (Prata, Ouro e Colorido) seguem a regra C1 em **cada** habilidade,
   escolhendo Traços diferentes em cada uma.
6. **Duas faces (dezembro de 2026):** no Suporte, cada Traço de Raça e Elemento usa a face de Suporte (regra C4).
7. **Poder do elemento:** cada Elemento ganha um 6º Traço (+dano do elemento ou +cura).
### Raças

| Raça | # | No Ataque | No Suporte |
|---|---|---|---|
| Arcanos | 1 | Amplifica o efeito seguinte (Fúria em si) | Fúria no aliado |
| Arcanos | 2 | Ignora escudos | Afiado no aliado |
| Arcanos | 3 | Reduz a recarga | As habilidades do aliado ficam prontas para usar |
| Arcanos | 5 | Marca runa (Exposto) | Protegido no aliado |
| Arcanos | 6 | Reflete dano (Espinhos) | Espinhos no aliado |
| Arcanos | 7 | Anula bônus do alvo | Tira os estados negativos do aliado |
| Arcanos | 9 | Explora fraquezas (+dano se o alvo tiver estado negativo) | Cura +N |
| Arcanos | 10 | Escudo místico | Escudo no aliado |
| Abissais | 1 | Fica Oculto | Oculto no aliado |
| Abissais | 2 | Deixa Exposto | Protegido no aliado |
| Abissais | 3 | Enfraquece o alvo | Fúria no aliado |
| Abissais | 4 | Drena vida | Cura +N |
| Abissais | 5 | Impede curas (Amaldiçoado) | Abençoado no aliado |
| Abissais | 6 | Vampirismo | Vampirismo no aliado |
| Abissais | 7 | Consome os bônus do alvo | Tira os estados negativos do aliado |
| Abissais | 8 | Corrói a Vida máxima | Absorção no aliado |
| Abissais | 9 | Transfere os próprios estados negativos | Puxa para si os estados negativos do aliado |
| Abissais | 10 | Sobrevive a golpe fatal (Inabalável) | Inabalável no aliado |
| Elementares | 1 | Escudo | Escudo no aliado |
| Elementares | 3 | Encharca (Molhado) | Regeneração no aliado |
| Elementares | 4 | Purifica os próprios estados negativos | Tira os estados negativos do aliado |
| Elementares | 5 | Passa por cima do bloqueio (ignora Provocando) | Abrigado no aliado |
| Elementares | 6 | Converte dano em cura (Absorção) | Absorção no aliado |
| Elementares | 7 | Imune a estados negativos (Abençoado) | Abençoado no aliado |
| Elementares | 8 | +dano contra Escudo ou Protegido | Cura +N |
| Elementares | 9 | Esquiva | Esquivo no aliado |
| Titânicos | 1 | Imune a controle (Abençoado) | Abençoado no aliado |
| Titânicos | 3 | Dano bruto (Fúria em si) | Fúria no aliado |
| Titânicos | 4 | Absorve os golpes (Provocando) | Provocando no aliado |
| Titânicos | 5 | Defesa (Escudo) | Escudo no aliado |
| Titânicos | 6 | Enfraquece o alvo | Afiado no aliado |
| Titânicos | 7 | +dano em feridos (abaixo da metade da Vida) | Cura +N |
| Titânicos | 8 | Bloqueia o próximo golpe (Protegido) | Protegido no aliado |
| Titânicos | 9 | Atrasa o alvo (Congelado) | Firme no aliado |
| Titânicos | 10 | Cura ao sofrer ataque (Absorção) | Absorção no aliado |
| Bestiais | 1 | Ganha Fúria | Fúria no aliado |
| Bestiais | 2 | Ignora a defesa | Afiado no aliado |
| Bestiais | 4 | Ataque duplo (mais uma habilidade) | O aliado pode usar mais uma habilidade neste turno |
| Bestiais | 5 | +dano no alvo com menos Vida | Cura +N |
| Bestiais | 6 | Sangra o alvo | Vampirismo no aliado |
| Bestiais | 8 | Imune a paralisia e medo (Abençoado) | Abençoado no aliado |
| Bestiais | 9 | +dano por Vida perdida | Ampliado no aliado |
| Bestiais | 10 | Rastreia o alvo | Esquivo no aliado |
| Fauna | 1 | +dano por aliado em campo | Escudo no aliado |
| Fauna | 2 | Fica Oculto | Oculto no aliado |
| Fauna | 3 | Age de novo (mais uma habilidade) | O aliado pode usar mais uma habilidade neste turno |
| Fauna | 4 | Esquiva do próximo ataque | Esquivo no aliado |
| Fauna | 5 | +dano por aliado ao lado | Protegido no aliado |
| Fauna | 7 | Desorienta o alvo | Abrigado no aliado |
| Fauna | 9 | +dano na estreia | Cura +N |
| Fauna | 10 | Ignora o terreno (Adaptado) | Adaptado no aliado |
| Terrenos | 1 | Regeneração | Regeneração no aliado |
| Terrenos | 2 | Reduz o dano recebido (Escudo) | Escudo no aliado |
| Terrenos | 3 | Bloqueia ataques à distância (Abrigado) | Abrigado no aliado |
| Terrenos | 4 | Soterra o alvo (Atordoado) | Inabalável no aliado |
| Terrenos | 5 | Imune a empurrões (Firme) | Firme no aliado |
| Terrenos | 7 | Impede o avanço (Enlameado) | Adaptado no aliado |
| Terrenos | 8 | Cura a si mesmo | Cura +N |
| Terrenos | 9 | Devolve dano (Espinhos) | Espinhos no aliado |

### Elementos

| Elemento | # | No Ataque | No Suporte |
|---|---|---|---|
| Fogo | 1 | Queima | Afiado no aliado |
| Fogo | 2 | Fogo que espalha | Ampliado no aliado |
| Fogo | 3 | Destrói escudos | Tira os estados negativos do aliado |
| Fogo | 5 | Fúria | Fúria no aliado |
| Fogo | 6 | Poder do Fogo (+dano ou +cura) | Poder do Fogo: cura +N |
| Ar | 1 | Empurra o alvo | Abrigado no aliado |
| Ar | 2 | Esquiva | Esquivo no aliado |
| Ar | 4 | Atrasa o alvo (Congelado) | Firme no aliado |
| Ar | 5 | Dissipa os bônus | Tira os estados negativos do aliado |
| Ar | 6 | Poder do Ar (+dano ou +cura) | Poder do Ar: cura +N |
| Eletricidade | 1 | Paralisa (Atordoado) | Inabalável no aliado |
| Eletricidade | 3 | Deixa Exposto | Protegido no aliado |
| Eletricidade | 4 | Eletrocuta | Afiado no aliado |
| Eletricidade | 5 | Interrompe (Enlameado) | Firme no aliado |
| Eletricidade | 6 | Poder da Eletricidade (+dano ou +cura) | Poder da Eletricidade: cura +N |
| Água | 1 | Encharca (Molhado) | Regeneração no aliado |
| Água | 2 | Purifica e cura a si | Tira os estados negativos do aliado e Cura +N |
| Água | 3 | Enfraquece o alvo | Fúria no aliado |
| Água | 4 | Congela | Firme no aliado |
| Água | 5 | Cura todos os seus | Cura +N |
| Água | 6 | Poder da Água (+dano ou +cura) | Poder da Água: cura +N |
| Planta | 1 | Envenena | Regeneração no aliado |
| Planta | 2 | Imobiliza (Atordoado) | Inabalável no aliado |
| Planta | 3 | Drena vida | Cura +N |
| Planta | 4 | Enlameia | Firme no aliado |
| Planta | 5 | Devolve dano (Espinhos) | Espinhos no aliado |
| Planta | 6 | Poder da Planta (+dano ou +cura) | Poder da Planta: cura +N |
| Terra | 1 | Prende no chão (Enlameado) | Firme no aliado |
| Terra | 2 | Escudo | Escudo no aliado |
| Terra | 3 | Derruba (Atordoado) | Inabalável no aliado |
| Terra | 4 | Deixa Exposto | Protegido no aliado |
| Terra | 5 | Provoca | Provocando no aliado |
| Terra | 6 | Poder da Terra (+dano ou +cura) | Poder da Terra: cura +N |
| Vazio | 1 | Bane do campo | Abrigado no aliado |
| Vazio | 2 | Anula bônus e escudos | Tira os estados negativos do aliado |
| Vazio | 3 | Silencia (Isolado) | Abençoado no aliado |
| Vazio | 4 | Consome a Vida máxima | Absorção no aliado |
| Vazio | 5 | Fica Oculto | Oculto no aliado |
| Vazio | 6 | Poder do Vazio (+dano ou +cura) | Poder do Vazio: cura +N |

## Decisões

1. **Trocas 🔁:** aprovadas.
2. **Mecânicas novas:** entram 18 (N1 a N11, N13 a N15 e N17 a N20). Ficaram fora N12 Ímpeto, N16 Invocar e N21 Dois estados no Suporte.
3. **Regra C1:** cada habilidade tem 1 Traço da Raça, 1 da Classe e 1 do Elemento; os estados podem se somar.
4. **Folgas:** saem na regra nova.
5. **Cartas com várias habilidades:** com 2 ou 3 habilidades (Prata, Ouro e Colorido) seguem a regra C1 em **cada** habilidade,
   escolhendo Traços diferentes em cada uma.
6. **Duas faces (dezembro de 2026):** no Suporte, cada Traço de Raça e Elemento usa a face de Suporte (regra C4).
7. **Poder do elemento:** cada Elemento ganha um 6º Traço (+dano do elemento ou +cura).
