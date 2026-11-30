# Arcanum — protótipo de jogo de cartas

Protótipo para navegador (HTML/CSS/JS puro, sem dependências).

## Como rodar

```bash
python -m http.server 8123
```

Depois abra http://localhost:8123 (de preferência no modo celular do DevTools).

## Usar suas cartas

Em `js/data.js`, cada carta tem o campo `img: null`. Coloque o caminho da imagem
(ex.: `img: 'cartas/brasinho.png'`) e a arte substitui o retângulo preto.
Nomes, PV, ataques, custos e raridades também ficam nesse arquivo.

## Editor de Cartas (contas de desenvolvedor)

Menu → **Desenvolvedor** → digite o código (`DEV_CODE` em `js/data.js`). Isso libera o **Editor de Cartas**
(Menu e "＋ Editor" na Coleção). É um protótipo local: o código fica no navegador, não é proteção de verdade.

Tudo num só lugar, dentro do jogo (sem programas à parte):

- **Desenho** no layout do CardStudio: tintas, layout, borda/efeito, nome, subtítulo, Raça • Classe • Elemento,
  ❤ Pontos de Vida (hexágono), ✦ Pontos de Ação, ✊ Ação e ✋ Reação (punhos/dados), movimento, grade, regras,
  texto de ambientação, arte (enviar imagem, zoom, posição; arraste na prévia e use a rodinha para dar zoom),
  artista, numeração, símbolo de raridade e coleção. Desfazer (Ctrl+Z), ampliar, baixar **PNG** e **.json**, duplicar.
- **No jogo**: os números saem do próprio desenho. Cada linha das regras no formato `[{área tinta}Nome] texto` vira uma
  habilidade: **nível** pela tinta (Emerald 1, Amber 2, Ruby 3) = custo em PA, **área** (`alvo`, `coluna`, `fileira`,
  `todos`) e o dano escrito ("6 de dano"). Os efeitos são lidos do texto (Em Chamas = Queimado, Recupera PV = cura,
  Bloqueia = Escudo…) e podem ser ajustados habilidade por habilidade. Também: categoria, elemento (automático
  pela classificação ou escolhido), alcance, estágio/evolução, raridade no jogo e pacote.
- **Importar .json** aceita os arquivos do CardStudio e os backups do jogo; importar de novo a mesma carta atualiza o
  desenho e mantém os efeitos ajustados. **Salvar backup** baixa tudo com as artes.
- As cartas ficam no navegador (`localStorage['arcanum-custom-v1']`) e as artes no IndexedDB (banco `arcanum`).
  Cartas das versões anteriores (Oficina + CardStudio separado) são convertidas sozinhas ao abrir o jogo.
- O desenho da carta é feito por `js/studio-card.js` + `css/studio-card.css`; o editor fica em `js/forge.js` e os
  dados/artes em `js/custom.js`. A exportação em PNG usa `js/vendor/html-to-image.js` (licença MIT, ao lado).

## Telas

Título · Início (pacotes, Escolha Misteriosa, Loja, Missões) · Abertura de pacote
(arraste pela linha) · Revelação e resumo · Minhas Cartas (abas Coleção, Baralhos e Favoritas;
busca instantânea; o baralho do jogador tem até 30 cartas e é o usado na batalha) · Espaço Social ·
Batalha (Solo / Contra) · Progressão · Tabuleiro de batalha com IA · Resultado · Menu.

## Batalha

Cada lado tem 2 linhas de 3 espaços. O jogador tem **5 PA por turno** (`RULES.pa`) para todas as cartas:
cada habilidade custa PA igual ao seu **nível**. Cada carta tem o **seu PA** = quantas habilidades ela pode usar
no turno, e cada habilidade só pode ser usada 1 vez por turno.
**✊ Ação** soma no dano e **✋ Reação** reduz o dano recebido, só quando a carta tem **vantagem** de elemento,
raça ou classe sobre a outra (tabelas `ADV`, `RACE_ADV` e `CLASS_ADV` em `js/data.js`; ex.: Fogo vence Planta).
Corpo a corpo só acerta a linha de frente; à distância acerta qualquer um.
Áreas: alvo único, fila, linha de frente, todos. Efeitos em `STATUS`, níveis em `LEVELS`, números em `RULES`.
Os números do jogo estão na mesma escala das suas cartas (PV de um dígito; as cartas de teste foram divididas por 10).

O progresso fica salvo no `localStorage` do navegador (Menu → Redefinir dados para apagar).
