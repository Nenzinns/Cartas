# Proposta: cartas de Itens (para analisar)

Lista de 27 itens. **Aprovada:** os 26 itens novos estão em `cartas/itens-1.json` (gerado por `tools/gen-cartas-itens.js`).
O **Frasco de Veneno** é o antigo rascunho "Veneno" renomeado (−7 PV por 2 turnos), e o **Passe de Batalha** busca
um personagem qualquer do baralho. Os prompts das artes estão em `cartas/prompts-gemini-itens.md`.

- **Os textos de "O que faz" vêm do próprio jogo:** cada item usa um dos efeitos que o jogo já sabe fazer, então funciona do jeito que está escrito.
- **Para mudar um item:** você pode trocar o nome, a raridade e os números (dano, cura, defesa, turnos).
- **Para lembrar o tamanho dos números:** um personagem tem 46 a 55 de Vida, e as habilidades causam 2 a 4 de dano, mais 3 a 21 de bônus por Raça, Classe e Elemento.
- **Raridade:** Bronze (comum), Prata, Ouro e Colorida (a mais rara).

### Ataque

| # | Item | Raridade | O que faz | Arte |
|---|---|---|---|---|
| 1 | **Adaga Enferrujada** | Bronze | Cause 7 de dano direto a um personagem do adversário. | Uma adaga velha, lâmina manchada de ferrugem |
| 2 | **Arco Élfico** | Prata | Cause 7 de dano a um personagem do adversário, ignorando defesa e bloqueio. | Arco de madeira clara com runas prateadas |
| 3 | **Bomba de Pólvora** | Prata | Cause 5 de dano a todos os personagens do adversário. | Bomba redonda de ferro com o pavio aceso |
| 4 | **Frasco de Veneno** | Bronze | Envenena um personagem do adversário: −5 PV no início de cada turno dele, por 2 turnos. | Frasco verde com uma caveira no rótulo |

### Reforço

| # | Item | Raridade | O que faz | Arte |
|---|---|---|---|---|
| 5 | **Espada Curta** | Bronze | Um personagem seu ganha +7 de ataque neste turno. | Espada simples de soldado |
| 6 | **Machado de Guerra** | Prata | Um personagem seu ganha +14 de ataque neste turno e −7 de defesa até o fim do seu próximo turno. | Machado pesado de duas lâminas |
| 7 | **Tambor de Guerra** | Prata | Durante este turno, os ataques dos seus personagens causam +6 de dano. | Tambor de couro com baquetas |

### Defesa

| # | Item | Raridade | O que faz | Arte |
|---|---|---|---|---|
| 8 | **Capacete de Ferro** | Bronze | Um personagem seu ganha +5 de defesa por 2 turnos. | Capacete amassado de ferro |
| 9 | **Armadura de Placas** | Prata | Um personagem seu ganha +10 de defesa por 2 turnos. | Peitoral de aço polido |
| 10 | **Escudo de Torre** | Prata | Um personagem seu recebe só metade do dano dos ataques até o seu próximo turno. | Escudo alto, de madeira e ferro |
| 11 | **Manto das Sombras** | Ouro | Um personagem seu não pode ser alvo de ataques nem de efeitos do adversário até o seu próximo turno. | Capa escura que se desfaz em fumaça |

### Cura

| # | Item | Raridade | O que faz | Arte |
|---|---|---|---|---|
| 12 | **Poção de Cura** | Bronze | Cure 20 de dano de um dos seus personagens. | Frasco de vidro com líquido vermelho brilhante |
| 13 | **Elixir Purificador** | Bronze | Remova todos os efeitos negativos de um dos seus personagens. | Frasco azul-claro com luz suave |
| 14 | **Presa de Vampiro** | Ouro | Por 2 turnos, seus personagens curam metade do dano que causam com habilidades. | Presa branca presa num cordão |
| 15 | **Efusão de Cura** | Prata | Os itens de cura da sua pilha de descarte voltam para o baralho. | Cálice dourado transbordando luz verde |

### Controle

| # | Item | Raridade | O que faz | Arte |
|---|---|---|---|---|
| 16 | **Botas Ligeiras** | Bronze | Um personagem seu muda de lugar no campo ou troca de lugar com outro personagem seu. | Botas de couro com asinhas nos calcanhares |
| 17 | **Correntes do Silêncio** | Ouro | Um personagem do adversário não pode usar habilidades e perde as passivas por 2 turnos. | Correntes com cadeados rúnicos |
| 18 | **Ordem de Retirada** | Ouro | Devolva um personagem do adversário do campo para a mão dele (ele precisa ter pelo menos 2 em campo). | Pergaminho com selo de cera vermelho |
| 19 | **Amuleto do Exílio** | Colorida | Envie um personagem do adversário do campo para o descarte (ele precisa ter pelo menos 2 em campo). | Amuleto de pedra negra com um olho entalhado |
| 20 | **Anel da Troca** | Colorida | Troque a vida de um personagem seu com a de um personagem do adversário (cada um até a própria vida máxima). | Anel com duas pedras, uma vermelha e uma azul |
| 21 | **Ampulheta do Tempo** | Ouro | Encerre todos os efeitos (positivos e negativos) dos personagens em campo. | Ampulheta de bronze com areia brilhante |

### Cartas e recursos

| # | Item | Raridade | O que faz | Arte |
|---|---|---|---|---|
| 22 | **Mochila do Aventureiro** | Bronze | Compre 2 cartas. | Mochila de couro cheia de coisas |
| 23 | **Pergaminho de Convocação** | Prata | Coloque 1 personagem aleatório do seu baralho na sua mão. | Pergaminho aberto com um círculo mágico |
| 24 | **Saco de Reabastecimento** | Bronze | Embaralhe até 3 das últimas cartas do seu descarte de volta no baralho e compre 1 carta. | Saco de pano amarrado com corda |
| 25 | **Pote de Energia** | Ouro | Um personagem seu pode usar mais uma habilidade neste turno. | Pote com um raio dourado preso dentro |
| 26 | **Cristal de Recarga** | Prata | As habilidades de um dos seus personagens ficam prontas para usar. | Cristal roxo pulsando de energia |
| 27 | **Passe de Batalha** | Ouro | Coloque 1 personagem Ouro ou Colorido aleatório do seu baralho na sua mão. | Medalha dourada com duas espadas cruzadas |

## Pontos para decidir

1. **Veneno repetido.** Você já tem o rascunho **Veneno** (−7 PV por 2 turnos), com o mesmo efeito do **Frasco de Veneno** (−5 PV). Fique com um só, ou deixe os dois com raridades diferentes.
2. **Capacete e Armadura** têm o mesmo efeito, mudando só o valor (+5 e +10 de defesa). Se preferir, fique com um só.
3. **Bomba de Pólvora** está com 5 de dano em vez do padrão do jogo (7), porque atinge todos os personagens do adversário.
4. **Itens muito fortes:** Amuleto do Exílio, Anel da Troca e Ordem de Retirada mudam uma partida sozinhos. Por isso estão como Colorida e Ouro. Uma opção é deixar só um deles por enquanto.
5. **Passe de Batalha** busca um personagem Ouro ou Colorido. Das 28 cartas de personagens, só o **Gigante** é Ouro e nenhuma é Colorida. Hoje ele quase não teria uso.
6. **Machado de Guerra:** dá muito ataque (+14), mas o personagem fica mais fácil de ferir até o fim do seu próximo turno.

Quando você escolher, eu gero o arquivo para Importar .json no Editor, como fiz com os personagens, e os prompts do Gemini para as artes dos itens.
