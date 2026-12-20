# Open TCG — protótipo de jogo de cartas

Uma mecânica simples para uma vastidão de personagens: Elemento, Raça e Classe, Vida, habilidades e passivas.

Protótipo para navegador (HTML/CSS/JS puro, sem dependências).

## Como rodar

```bash
python -m http.server 8123
```

Depois abra http://localhost:8123 (de preferência no modo celular do DevTools).

## Aplicativo (PWA)

O site pode ser instalado no PC (Chrome/Edge) e no celular (Android e iPhone): **Menu → Instalar aplicativo**, ou o botão na tela de entrar.

- `manifest.webmanifest` — nome, cores e ícones. Os ícones em `icons/` saem de `node tools/gen-icons.js`.
- `sw.js` — guarda os arquivos do jogo e as artes no aparelho. A lista sai do `index.html`; contas, saves e partidas nunca são guardados.
- `js/pwa.js` — botão de instalar, tela "Sem conexão", aviso de versão nova e o botão Voltar do Android.

**A cada publicação, suba o `?v=` do `index.html`**: é por ele que o aplicativo aberto percebe que há versão nova.
No localhost o cache fica desligado; para testar, abra http://localhost:8123/?sw=1.

## Usar suas cartas

Em `js/data.js`, cada carta tem o campo `img: null`. Coloque o caminho da imagem
(ex.: `img: 'cartas/brasinho.png'`) e a arte substitui o retângulo preto.
Nomes, PV, ataques, custos e raridades também ficam nesse arquivo.

## Editor de Cartas (contas de desenvolvedor)

Contas marcadas como desenvolvedor no servidor (tabela `devs`, ver "Online" abaixo) veem o **Editor de Cartas**
no Menu e o botão "＋ Editor" na Coleção. Cartas publicadas pelo Editor vão para todos os jogadores.

Tudo num só lugar, dentro do jogo (sem programas à parte). O formulário segue esta ordem:

1. **Tipo de carta**: Personagem, Item (Consumível ou Runa), Terreno ou História. Numa carta nova dá para **começar de um modelo** (uma carta de teste).
2. **Carta**: nome, subtítulo, Raça • Classe • Elemento (botões, na ordem do ciclo), tintas (cor),
   formato **Padrão** ou **Full art** (a arte ocupa a carta inteira, com qualquer borda; escolha a faixa do nome e o fundo do texto), borda,
   brilho (independente da borda).
3. **Números** (personagem): ❤ Pontos de Vida (no escudo à direita do nome, em torno de 50).
   "Usar em todas as habilidades" preenche o alcance de todas as habilidades pela classe (`CLASS_RANGE`).
4. **Habilidades** (personagem): nome, grau automático pelo número de efeitos (1, 2 ou 3 = recarga em turnos; o dano conta como um; dá para escolher uma recarga maior, e todo ataque de Titânicos é de 3 turnos, com mais Vida e mais dano), alcance (corpo a corpo, meia distância
   ou distância), área (alvo único, fila, linha de frente ou todos) e o **texto**, que é a habilidade inteira: escreva a frase como
   quiser, com os efeitos **dentro dela** — "Causa 15 de dano e aplica Silenciado.". Mudar o texto muda o jogo.
   Estado: verbo (aplica = alvo, concede = aliado, ganha = este personagem, todos ganham) + nome + força + turnos + grupo: "aplica Envenenado −6 por 3 turnos (só Bestiais)". Sem força e sem turnos valem os padrões (`STATUS.pow` e 2 turnos, `STD_T`).
   O menu **☰ Efeitos**, logo abaixo, é a tabela de todos os efeitos: tocar num deles põe a frase onde está o cursor. Entre os dois, o Editor mostra o que entendeu
   (quem recebe e, se quiser, só para qual Raça, Classe ou Elemento) e avisa do que não é um efeito. Se a habilidade mira inimigos ou aliados sai do próprio texto.
   Vale também para os itens. Quem lê e escreve a frase é `js/skill-text.js`; na carta o texto fica guardado com marcas
   (`txt`: "Causa {dano} de dano e {efeito 1}."). O ícone de cada habilidade mostra o nível pela cor, o alcance pela forma
   (hexágono = corpo a corpo, losango = meia distância, círculo = distância) e a área pelos pontos; a passiva é um círculo cinza sem ponto. **＋ Passiva** adiciona uma habilidade passiva (`PASSIVES` em `js/data.js`):
   receber menos dano, devolver dano, ganhar vida por turno ou os outros causarem mais dano, com valor e nome opcional
   (sem nome, a carta mostra "Passiva").
5. **Coleção** e numeração "003/040 • PT • A2": cada carta guarda o seu número na coleção (`num`), dado ao salvar (o próximo livre) e trocado só se ela mudar de coleção; o total é contado na hora. As cartas originais começam na **Coleção Base** (na ordem de `data.js`). O código no fim é o do pacote (`packCode` em `js/data.js`; TD = todos os pacotes; códigos repetidos ganham o próximo livre).
5. **Efeito do item** (Consumível): área e texto, com os efeitos dentro da frase, como nas habilidades. É a mesma base das habilidades: `FX_LIST` em `js/data.js` (estados, ações, dano com condição, Ignora defesa, cura em todos…), montada por `joinFx` em `js/cards-core.js` e usada pelas habilidades e pelos itens. Um efeito é `{ k, t, n, c, w }` (o que é, turnos, força, chance de espalhar, só para qual Raça, Classe ou Elemento: `race:bestiais`, `cls:furtivos`, `type:fogo`) em `def.use.fxs` ou `def.abil[i].fxs`. Para criar um efeito novo, basta pôr o estado em `STATUS`, a ação em `ACTIONS` ou a condição em `COND` e a regra em `js/engine.js`: ele aparece nos dois lugares. Só ficam fora dos itens os efeitos que falam de "este personagem"; Transferir, Igualar e Puxar estados pedem um segundo alvo, e Drenar cura o seu personagem mais ferido. Os itens antigos (`ITEM_FX`, com `effect` e `effN`) continuam valendo e passam para a lista quando são editados ou em **Converter itens antigos**.
   **Runa** (item com slot `runa`): Ataque, Defesa, Vida ou Cura e o bônus (`RUNES` em `js/data.js`). Equipada num personagem seu, fica nele até ele cair; cada personagem usa uma Runa (outra troca a antiga). Os Equipamentos antigos (slot = parte do corpo) saíram do jogo e viram Runa ao abrir no Editor.
   Logo depois vem o **Flavor** (texto de ambientação, um por carta).
6. **Teste em batalha**: escolha uma carta e veja o dano de cada habilidade contra ela (a passiva que reduz dano já contada), o
   golpe mais forte dela em você e um medidor de **força** comparado com a média das cartas de teste da mesma raridade.
7. **Avisos**: falta de nome, raça/classe/elemento, habilidade sem efeito, nomes repetidos, vida fora do normal…
8. **Arte**: imagem, zoom, posição (arraste na prévia, use a rodinha ou "Preencher a área").
9. **Coleção**: raridade (Bronze, Prata, Ouro ou Colorido: a cor da estrela do rodapé), pacote, coleção e artista. A numeração é automática.

A prévia fica fixa no topo enquanto você rola. Desfazer (Ctrl+Z) e Refazer (Ctrl+Y), ampliar, baixar **PNG** e
**.json**, duplicar. Uma carta nova não salva fica guardada como **rascunho** e volta ao abrir "Nova carta".

**Editar cartas existentes:** a lista do Editor mostra também as cartas originais (as de `js/data.js`), e na Coleção a carta
aberta tem o botão **Editar carta**. O rascunho de uma carta original não muda nada no jogo até **Publicar**; depois vale
para todos, inclusive nas partidas online. **Versão original** recarrega os valores de `js/data.js` (publique para valer).
Uma carta publicada pelo Editor não é mais alterada pelo `catalog.sql` nem por mudanças em `js/data.js`.
Mudar uma carta no meio de uma partida online pode impedir que essa partida continue.

- **Importar .json** aceita os arquivos do CardStudio e os backups do jogo. **Salvar backup** baixa tudo com as artes.
- As cartas ficam no navegador (`localStorage['arcanum-custom-v1']`) e as artes no IndexedDB (banco `arcanum`). Os nomes internos `arcanum-*` vêm do nome antigo do projeto e foram mantidos para não perder os saves.
  Cartas das versões anteriores são convertidas sozinhas ao abrir o jogo (as habilidades escritas à mão viram campos).
- O desenho da carta é feito por `js/studio-card.js` + `css/studio-card.css`; o editor fica em `js/forge.js` e os
  dados/artes em `js/custom.js`. A exportação em PNG usa `js/vendor/html-to-image.js` (licença MIT, ao lado).

## Telas

Título · Início (banners, resumo da Loja, Missões) · Loja (pacotes, Escolha Misteriosa, presente diário) · Abertura de pacote
(arraste pela linha) · Revelação e resumo · Minhas Cartas (abas Coleção, Baralhos e Favoritas;
busca instantânea; até 10 baralhos de até 30 cartas, e você escolhe qual usar antes de cada batalha) · Espaço Social ·
Batalha (Solo / Contra) · Progressão · Tabuleiro de batalha com IA · Resultado · Menu.

## Batalha

As regras ficam no **motor** `js/engine.js`: só regras, sem tela. O estado da partida é um objeto simples (cabe em JSON),
cada jogada é uma função (`E.place`, `E.useItem`, `E.attack`, `E.endTurn`, `E.start`, `E.concede`) que confere se é
válida e devolve os acontecimentos para a tela animar, e os sorteios usam uma semente: a mesma partida com as mesmas
jogadas dá sempre o mesmo resultado (base para a batalha online). `js/battle.js` é só a tela e a IA.
Teste do motor: `node tests/engine-test.js` (60 partidas de robô contra robô, mesma semente = mesmo resultado).


**Baralho:** de 20 a 30 cartas, com até 3 cópias de uma mesma carta (`ECONOMY.deckMin`, `deckMax`, `copiesMax`, editáveis na
Área do desenvolvedor → Economia; `deckProblem` em js/app.js confere antes de batalhar, contra a IA e online).

Cada lado tem 2 linhas de 3 espaços. **Por turno só 1 personagem ataca**, usando 1 habilidade de ataque (`RULES.actionsPerTurn`);
colocar personagens, usar itens e habilidades de **cura, defesa e suporte** (suporte ou sem alvo: `E.isOffense` falso) é à vontade
e não passa a vez, mas **atacar encerra o turno** (`RULES.endTurnOnAct`). O botão "Encerrar turno" fica no lado direito
durante todo o seu turno; o turno também passa quando o tempo acaba ou quando não sobra nada para fazer. Vale igual contra a IA e online. Não há mais PA, ✊ Ação, ✋ Reação, Ações nem carta ex.
O **nível** da habilidade é a recarga: depois de usada, ela volta daqui a tantos turnos do jogador (nível 1 = todo turno). O nível, ou grau, é o número de efeitos dela, até 3 (`grauOf` em js/forge.js).
**Limite de personagens em campo** (`RULES.fieldMax` = 6): 1 na preparação e no 1º turno do jogador, +1 a cada
turno dele, até 6 — evita derrotas muito rápidas. Na preparação, tocar num personagem colocado abre a carta com
"Devolver à mão" (antes devolvia direto).
**Elemento, Raça e Classe** — todo personagem tem um de cada (`ELEMENTS`, `RACES`, `CLASSES` em `js/data.js`):

- Elementos: Fogo → Ar → Eletricidade → Água → Planta → Terra → Vazio
- Raças: Arcanos → Abissais → Elementares → Titânicos → Bestiais → Fauna → Terrenos
- Classes: Vanguarda → Furtivos → Atiradores → Conjuradores → Canalizadores → Suporte → Artífices

As habilidades são criadas à mão no Editor, com a base única de efeitos (`FX_LIST` em `js/data.js`), a mesma dos itens.
Raça, Classe e Elemento não montam mais a habilidade; cartas antigas feitas com Traços (`abil[i].tr`) são convertidas ao
abrir (`dropTraits` em `js/cards-core.js`). A afinidade pelo ciclo não muda mais o dano.
As regras de balanceamento das cartas estão em `cartas/regras-de-balanceamento.md`; `node tools/lab-balanceamento.js` confere os custos com milhares de partidas simuladas.
**Passivas** (`PASSIVES`): Armadura: recebe −N de dano (`couraca`); Espinhos: devolve N de dano
(`espinhos`); Vigor: recupera N de Vida por turno (`vigor`); Liderança: os outros personagens causam +N (`lider`).
Alcance (de cada habilidade) pela grade da mesa (3 colunas × 4 fileiras): corpo a corpo (1) acerta a fileira logo à frente, meia distância (2) até duas e distância (3) até três; quem está na fileira de trás conta 1 a mais (fileira da frente vazia: a de trás vira frente). Vale para todas as áreas; no suporte, a própria fileira está a 1 e a outra a 2. Ao escolher o alvo, quem está fora do alcance fica escurecido.
Efeitos que duram (`STATUS`): a carta cita pelo nome ("aplica Silenciado"). `n` é o nome e `say` o que ele faz
(menu de efeitos, regras e legenda ao ampliar a carta, `cardTerms`); a chave (`veneno`, `furia`…) só existe no código: `hit: ['veneno', turnos, força, chance]`. Os nomes antigos
que faziam o mesmo (`STATUS_OLD`: Queimado, Eletrocutado e Molhado) são convertidos ao abrir a carta, com a mesma força. Os
efeitos não reagem entre si nem com o Elemento. A lista completa está em `cartas/regras-de-balanceamento.md`.
Áreas: alvo único, fila, linha de frente, todos. Estados em `STATUS`, níveis em `LEVELS`, números em `RULES`.
A vida das cartas de teste fica em torno de 50 (40 a 65). Cartas do Editor salvas antes (v4) são convertidas sozinhas:
Vida, curas e forças ×5 (ou na proporção da força nova), e "somar o ✊" vira dano fixo.
Todas as partidas (contra a IA e online): cada turno tem **60 segundos** (`RULES.turnSeconds`); a linha fina no meio do campo encolhe em direção ao botão "Encerrar turno" e, quando some, o turno passa. Contra a IA quem confere é o próprio aparelho (`battleClock`); online, o servidor.

O progresso fica salvo no `localStorage` do navegador (Menu → Redefinir dados para apagar).

## Online (Supabase)

`js/online.js` liga o jogo ao projeto Supabase. Para jogar é preciso entrar com uma conta (e-mail e senha): a tela de entrar aparece logo depois do título.
**Login rápido:** ao sair, o jogador escolhe "Lembrar e sair"; o perfil fica na tela de entrar e um toque já entra, sem senha. O aparelho guarda a sessão (`otcg_perfis`), nunca a senha; "Sair sem lembrar" ou o ✕ apagam.
Para configurar o banco, rode no **SQL Editor** do Supabase, nesta ordem:

1. `supabase/schema.sql` — tabela `saves` (baralhos, foto, nome… de cada jogador).
2. `supabase/economy.sql` — economia no servidor: tabela `player` (moedas, EXP, energia, coleção, missões…) e as funções
   `open_pack`, `wonder_start`/`wonder_pick`, `claim_mission`, `claim_gift`, `battle_start`/`battle_finish`.
   O jogo só lê `player`; para mudar qualquer coisa ele chama essas funções.
3. `supabase/catalog.sql` — cartas de teste, pacotes e missões. É gerado de `js/data.js` com `node supabase/gen-catalog.js`;
   gere e rode de novo sempre que mudar cartas, pacotes ou missões.

4. `supabase/cards.sql` — cartas oficiais: quem é desenvolvedor (tabela `devs`), cartas publicadas pelo Editor
   (`publish_card`, `set_card_active`) e a pasta pública de artes `card-art` no Storage.
   Se rodar o `economy.sql` de novo, rode o `cards.sql` depois (ele ajusta o sorteio para só usar cartas ativas).

5. `supabase/pvp.sql` — partidas online entre dois jogadores (**Batalha → Contra**): tabelas `matches` e `match_moves`,
   tempo real e as funções `pvp_create`, `pvp_join`, `pvp_move`, `pvp_finish`, `pvp_cancel`.

**Partidas online:** quem cria recebe um código de convite; o amigo entra com o código. A partida guarda a semente e os
baralhos, e cada jogada vai para o servidor em ordem. Os dois aparelhos rodam o mesmo motor com a mesma semente e as
mesmas jogadas, então ficam iguais; o tempo real avisa o outro aparelho a cada jogada. Dá para sair e voltar (a partida é
refeita pelas jogadas do servidor). Lados no motor: quem cria = `me`, quem entra = `op`; na tela cada um se vê embaixo.
6. **Função `pvp-move`** (Edge Function) e depois `supabase/pvp-server.sql`: toda jogada online passa pela função, que
   refaz a partida com o motor do jogo e só grava jogadas válidas; o fim e o vencedor também são decididos nela.
   Recompensa online: só EXP (vencer +25, perder +10).
7. `supabase/missions.sql` — **missões diárias, semanais e mensais** (se renovam sozinhas, em UTC; a semana começa na
   segunda) que dão moedas de ouro, e **conquistas** que valem uma vez. O progresso de cada período fica no servidor
   (`player.pstats`). Presente diário: +6 moedas. Batalhas (Solo e online): só EXP. Para um banco novo, o
   `economy.sql`, o `pvp-server.sql` e o `catalog.sql` já têm tudo isso; o `missions.sql` aplica só o que mudou.
   As missões ficam em `MISSIONS` (`js/data.js`); depois de mudar, rode `node supabase/gen-catalog.js` e o `catalog.sql`.
   Gere o arquivo com `node supabase/build-function.js` (junta `js/data.js`, `js/cards-core.js`, `js/engine.js` e
   `supabase/function-handler.js` em `supabase/functions/pvp-move/index.ts`) e publique no painel (Edge Functions).
   **Sempre que mudar regras, cartas de teste ou o motor, gere e publique de novo.**
   Se a função responder "permission denied for table matches", rode `supabase/pvp-grants.sql` (dá à chave de
   serviço acesso às tabelas das partidas; bancos novos já recebem isso pelo `pvp.sql` e `economy.sql`).
Testes: `node tests/engine-test.js` (motor), `node tests/runas-test.js` (Runas), `node tests/tracos-test.js` (conversão das cartas antigas com Traços e regra de Vida), `node tests/efeitos-test.js` (cada efeito num item e numa habilidade, e todas as combinações de Traços), `node supabase/build-function.js && node tests/function-test.mjs`
(a função do servidor com um banco simulado, incluindo jogadas trapaceadas) e `tests/fake-pvp-server.js`
(simula o servidor e o tempo real para testar com duas abas).
SQL do servidor num Postgres de verdade, sem o Supabase: `npm install --no-save @electric-sql/pglite@0.2.17` e
`node tests/sql-test.mjs`. No navegador, `tests/local-db.js` liga o jogo nesse banco local (veja o comentário no arquivo).
8. `supabase/pvp-timer.sql` (antes de publicar a função de novo) — **tempo por turno**: cada turno, e a preparação,
   tem 1 minuto (`RULES.turnSeconds`). Quando o tempo acaba, qualquer um dos dois aparelhos avisa a função, que confere
   o relógio e registra "tempo esgotado" (jogada `timeout` do motor): passa a vez; na preparação, coloca os personagens
   e fica pronto. Quem deixar o tempo acabar 3 vezes seguidas (`RULES.strikesToLose`) perde; encerrar o turno a tempo
   zera a contagem. A partida guarda quem precisa jogar (`waiting_for`), e a tela inicial avisa "É a sua vez".
9. `supabase/dev-content.sql` — **Área do desenvolvedor** (Menu → Área do desenvolvedor, só para contas na tabela `devs`):
   abas **Cartas** (o Editor), **Pacotes** (criar, editar aparência e preço, escolher as cartas da estampa, os destaques e as cartas que saem, ativar/desativar,
   excluir), **Progressão** (ordem dos oponentes, nível mínimo, baralho, EXP da vitória/derrota, moedas na 1ª vitória e o **mapa da campanha**: arrastar os pontos e tocar em dois para ligar o caminho; vencer um oponente libera os pontos aonde os caminhos dele chegam), **Cenários** (as arenas da batalha: cores do chão, borda, muralha, luz, imagem de fundo, linhas e tochas; o primeiro é o padrão),
   **Missões** e **Economia** (presente diário, preço padrão do pacote, EXP padrão e das partidas online).
   Cada aba edita um rascunho e **Publicar** grava na tabela `content` (função `save_content`); os jogadores recebem
   ao abrir o jogo, e o servidor passa a usar esses valores em `open_pack`, `claim_gift`, `battle_start/finish`,
   `claim_mission` e `pvp_reward`. Sem nada publicado, valem os padrões de `js/data.js` (`PACKS`, `OPPONENTS`,
   `MISSIONS`, `ECONOMY`).
   No PC (janela larga e mouse), a Área do desenvolvedor ocupa a janela inteira e o Editor mostra a prévia ao lado do formulário.
   Duas ou mais abas com alterações: **Publicar tudo** embaixo das abas. Cada aba tem **Salvar backup** / **Importar backup**
   (arquivo .json; importar só põe no rascunho) e **🕘 Versões**; Pacote, Oponente e Missão têm **⧉ Duplicar**. O baralho de cada
   oponente precisa seguir as regras de baralho da Economia (não há mais baralho automático). O **Teste em batalha** do Editor
   simula 40 partidas no modo Tático com a IA dos bots (`supabase/bot-ai.js`, carregado também no jogo), Histórias incluídas.
   - `supabase/economia-taxas-energia-2026-12.sql` (rode depois do `ranking-premios-abrir-2026-12.sql`): as chances dos pacotes
     e da Escolha do dia, a energia máxima e a recarga passam a vir da aba Economia (`rateLow`, `rate4`, `rate5`, `rateWonder`,
     `packEnergy`, `wonderMax`, `energyHours`). Teste: `node tests/economia-taxas-test.mjs`.
   - `supabase/conteudo-versoes-2026-12.sql`: guarda as últimas 30 versões publicadas de cada aba (`content_history`,
     `content_versions`, `content_version`). Teste: `node tests/conteudo-versoes-test.mjs`.
10. `supabase/matchmaking.sql` — **Fila** (Batalha → Fila): "Procurar adversário" (`pvp_queue`) entra na partida de quem já está
   procurando ou entra na fila e espera; a tela avisa a cada 15 s que continua ali (`pvp_queue_ping`) e quem parou de
   avisar há mais de 45 s não é escolhido. Sair da tela tira da fila. O código de convite continua para jogar com amigos.
11. `supabase/ranking.sql` — **Ranking** (Batalha → Ranking): só partidas da fila valem pontos (as por código,
   com amigos, não). Todos começam com 1000; o vencedor ganha e o perdedor perde a mesma quantidade (Elo, entre 4 e 28).
   Faixas: Bronze, Prata 1100, Ouro 1250, Diamante 1400, Mestre 1600. O resultado da partida mostra os pontos.
12. `supabase/social.sql` — **Espaço Social** (aba Social): **Amigos** (adicionar pelo ID de Suporte, aceitar, ver quem está
   online, desafiar para uma partida por convite), **Guilda** (criar ou entrar, aberta ou por pedido ao líder, até 20
   membros, Líder e Membros, mural de recados, missão semanal coletiva que dá moedas a cada membro e ranking de guildas pela
   soma dos pontos) e **Troca** (entre amigos ou da mesma guilda; só cartas repetidas, da mesma raridade, sem limite por dia; o
   servidor faz a troca conferindo tudo). Limites e prêmios na Área do desenvolvedor → Economia.
   Ícone da guilda: emblema pronto ou imagem (Ajustes, só o líder). Mural como uma rede social: curtir / não curtir,
   comentários e respostas, minimizados até tocar em "Ver". Tocar num membro ou amigo abre o perfil dele (foto, nível,
   faixa, cartas de destaque = as de maior raridade) com Adicionar aos amigos, Trocar e Desafiar. A foto do perfil vai
   para o servidor quando muda (`social_avatar`). Para atualizar um banco que já tinha o Social, rode o `social.sql` de novo.
   **Comunidade** (em Troca): Nova troca → Comunidade anuncia uma carta repetida por um preço em moedas e/ou em troca de
   uma carta escolhida (mesma raridade). Qualquer jogador encontra pela busca e compra ou troca na hora (`market_buy`);
   anúncios valem 7 dias, até 10 por jogador, e cada anúncio usa uma cópia repetida.
13. `supabase/open-packs.sql` — **abrir vários pacotes de uma vez** (até 10; `open_packs`): na tela do pacote, − e +
   escolhem quantos; usa a energia primeiro e depois as moedas. A revelação mostra o contador e desenha só as próximas
   cartas da pilha. A carta sai para cima com um toque, ou para o lado em que for arrastada; no fim volta para os pacotes
   com o aviso "N cartas · M novas". Cartas novas ganham um ponto vermelho na Coleção até serem abertas.

14. `supabase/wonder.sql` — **energia da Escolha Misteriosa**: até 5 guardadas, recupera 1 a cada 12 h (`player.wonder_ts`), sem a
    recarga infinita do protótipo. Quem sai antes de escolher continua a mesma escolha sem gastar outra. Pacotes também não
    saem mais de graça: o preço mínimo é 1 moeda. Se rodar o `economy.sql` ou o `missions.sql` de novo, rode este por último.

15. `supabase/family.sql` — **login e Família (controle parental)**. Toda conta tem um **login** único e entra com o e-mail
    ou o login (`login_email` confere a senha e devolve o e-mail; 8 erros seguidos bloqueiam por 10 min). Criar conta pede
    login, senha, confirmar senha, e-mail e a confirmação de 18 anos ou mais. Em Menu → Conta → **Família** a conta principal
    cria até 20 logins (login + senha, sem e-mail) para os filhos, troca a senha e apaga. **Emancipar** (só a conta principal) dá e-mail e senha
    próprios a um login da família e o desliga da conta principal. Contas antigas escolhem o login em Menu → Conta.
    **Controles** (Família → Controles, por login): partidas online (liberadas, só com amigos ou bloqueadas), amigos,
    guilda e mural, trocas e Comunidade, nome e foto, tempo por dia e horário (de Brasília). O servidor confere tudo
    (gatilhos nas tabelas `friends`, `guild_*`, `trades`, `market`, `matches` e `player`); conta o tempo jogado pelo aviso
    de "estou jogando" (`kid_play`) e, fora do tempo, o jogo mostra a tela "Tempo esgotado" e o servidor recusa recompensas.
    Precisa também da função **account** (`supabase/functions/account/index.ts`: Edge Functions → account → colar → Deploy),
    que cria, troca a senha, apaga e emancipa com a chave de serviço. Teste: `node tests/family-sql-test.mjs`.

16. `supabase/missions-more.sql` — **mais tipos de missão** (Área do desenvolvedor → Missões → "O que conta"): adicionar
    amigos, entrar em uma guilda, jogar e vencer com amigos (partidas por convite), jogar e vencer na Ranqueada, chegar ao
    top N da Ranqueada (melhor posição no período; a temporada é o mês), jogar na Progressão e vencer na Progressão
    (qualquer oponente ou um escolhido). Amigos, guilda e partidas online contam por gatilhos nas tabelas `friends`,
    `guild_members` e `matches`; refaz `battle_finish`, `claim_mission` e `save_content`. Rode depois do `social.sql`
    e do `wonder.sql` (e de novo se rodar o `dev-content.sql`). Na lista de missões, arraste pelo ⋮⋮ para mudar a ordem.

**Banners da tela inicial** (`BANNERS` em `js/app.js`): até 3, preenchidos sozinhos nesta ordem — evento (Área do desenvolvedor →
Economia, com datas), carta publicada ou editada nos últimos 14 dias, pacote do dia, próximo oponente da Progressão e Ranking.

**Tela (Menu → Tela):** modo noturno (`html.dark`, cores em `css/dark.css`, GERADO por `node tools/gen-dark.js` a partir de
`css/style.css` — rode de novo depois de mudar cores) e filtro de luz azul (camada quente por cima de tudo, 3 intensidades).
As duas opções ficam salvas no aparelho.

As regras das cartas ficam em `js/cards-core.js` (sem navegador, roda também no servidor); `js/custom.js` guarda as
cartas do Editor no navegador.

**Desenvolvedores:** a permissão do Editor vem da conta. Para liberar uma conta, rode no SQL Editor
`insert into public.devs (user_id) select id from auth.users where email = 'email-da-conta';`.
No Editor, **Salvar rascunho** guarda só no aparelho; **Publicar** envia a carta (e a arte) para o servidor e ela passa a
sair nos pacotes de todos. **Tirar dos pacotes** para de sortear a carta sem tirar as cópias de quem já tem.
