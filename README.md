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

## Telas

Título · Início (pacotes, Escolha Misteriosa, Loja, Missões) · Abertura de pacote
(arraste pela linha) · Revelação e resumo · Minhas Cartas (abas Coleção, Baralhos e Favoritas;
busca instantânea; o baralho do jogador tem até 30 cartas e é o usado na batalha) · Espaço Social ·
Batalha (Solo / Contra) · Progressão · Tabuleiro de batalha com IA · Resultado · Menu.

O progresso fica salvo no `localStorage` do navegador (Menu → Redefinir dados para apagar).
