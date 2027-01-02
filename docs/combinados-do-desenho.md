# Combinados do desenho das telas

O que foi decidido enquanto as telas eram desenhadas (páginas "Telas do app em
desenho", do celular, e "Telas do computador em desenho", ver CLAUDE.md) e que só vale quando chegar a vez da tela ou da
montagem. Leia antes de desenhar a tela citada e risque o que já foi feito.

## Para todas as telas do computador

- Ficam na página do computador, com o mesmo número da parte do celular. Botões que ainda não abrem nada lá,
  porque a tela do computador não foi desenhada: a lista completa dos pedidos de oração (Hoje), a leitura de hoje
  (conversa do capítulo para quem ainda não leu) e a Biblioteca do Plano Básico (Premium). Ligar quando forem desenhadas.
- O menu lateral fica sempre visível, também nos passos do plano, na leitura e no
  Premium (hoje `sidebarHidden`, no App.jsx, o esconde na leitura).
- Cada cartão tem a altura do que carrega: nada de esticar até o pé da tela. A
  medida é a da Hoje e do Meu Plano: conteúdo com cerca de 1120px de largura,
  título de cartão entre 26 e 30px, texto entre 15 e 16,5px, botão de 52px, espaço
  de 12px entre cartões. Pode sobrar fundo vazio embaixo.
- As colunas terminam juntas quando isso não cria espaço vazio dentro de um cartão.

## Onde paramos no computador (pausado em 2027-01-02, a pedido)

- Mostrado, sem resposta: Minha leitura (17), Novidades (22). Falta mostrar: entrar num grupo que já está lendo (20).
- Próximas, na ordem: confirmações do grupo (silenciar, tirar, bloquear, encerrar, quem criou e está só), celular e
  computador; do Básico para o Premium; lista completa de pedidos (13); Leitura (8); Biblioteca do Plano Básico.

## Nomes dos planos (decidido em 2027-01-02)

- O plano sem custo se chama **Plano Básico** e o pago, **Plano Premium** (em inglês, Basic plan e Premium plan).
  Onde o espaço é curto (colunas, etiquetas, frases corridas) vale só "Básico" e "Premium". Neste arquivo,
  "grátis" quer dizer Plano Básico.
- Onde o plano é apresentado, fica escrito que ele não custa: "Sem custo" ou "O Plano Básico não tem custo."
- "Grátis" só aparece como oferta ("3 dias grátis", "2 meses grátis"), nunca como nome de plano.
- Quem ganhou acesso pelo painel tem "Plano Premium de presente" (no painel, "Cortesia").
- Já trocado no app (textos pt/en). **Por enquanto, só no app** (decidido): site, termos, política e a ficha das
  lojas continuam com "grátis" até a pessoa pedir.

## Leitura e estudo: nomes iguais em todas as telas (decidido)

As pessoas confundiam o plano de leitura com o estudo, porque o app chamava o estudo
de "plano" e usava a palavra "Estudo" também no botão que explica o capítulo.

- **Leitura da Bíblia** (o passo se chama "Leitura", "A Bíblia aos poucos"): ler a
  Bíblia um pouco por dia, com data para terminar.
- **Estudo por tema** (o passo diz "Um assunto a fundo"): ir mais fundo num assunto,
  por alguns dias. Título da tela: "Estudos por tema". Nunca chamar um estudo de
  "plano", "plano curto" nem "plano de leitura".
- **Meu Plano** é só o dia da pessoa, onde os dois podem entrar.
- **Entender** é o botão e a folha da leitura que explicam o capítulo (antes
  "Estudo"). Assim "estudo" quer dizer uma coisa só.
- "Estudo" sozinho só onde falta espaço e o tema está ao lado, como na legenda do aro
  e em "Estudo, Ansiedade, dia 2 de 7".
- Passo desligado em Ajustar plano: diz o que o passo é (e não "Fora do seu plano"),
  com o botão "Incluir".
- Antes do primeiro estudo, a tela Estudos por tema mostra o cartão "Estudo ou
  leitura?", que compara os dois; ele some depois que a pessoa começa um estudo. Vale
  também no computador (não desenhado à parte).
- Na montagem, trocar os textos de `src/i18n/translations.js` nos dois idiomas
  (`new_study_sub`, `tip_studies_body`, "planos e estudos por tema" e parecidos), os
  do cadastro, das lojas e do site.

## Para a Biblioteca (parte 14, decidida)

- **Conversas guardadas é uma categoria nova da Biblioteca.** Na tela de Perguntar
  (parte 8, Leitura), as perguntas formam uma conversa e o "Guardar" do alto
  guarda a conversa inteira, do capítulo ou do versículo. O nome dela é a
  primeira pergunta. Depois de guardada, o que a pessoa perguntar ali continua
  entrando na mesma conversa. Nasce junto com o novo desenho da Biblioteca.
- Como é hoje, para decidir na hora: a Biblioteca já tem o tipo "Perguntas"
  (`src/screens/PerguntasScreen.jsx`), que lista sozinho as perguntas de
  versículo e fica só no aparelho (`src/aiChat/passageQuestionStore.js`); o
  "Salvar na Biblioteca" da resposta soma o texto à nota do capítulo
  (`saveAnswerToNote`, `src/screens/ReadingBlockView.jsx`). Decidir se a
  categoria nova substitui a "Perguntas" e guardar na conta, para não se perder
  ao trocar de celular.

- Entrada decidida (por partes): busca, um cartão preto, a lista das partes com a
  última coisa guardada em cada uma e "Seus estudos". Nomes: "Notas" vira
  Anotações, "Marcações" vira Versículos marcados, "Aplicações" (as frases do
  dia) entra em Reflexões e frases, junto com os resumos do dia guardados, e
  "Perguntas" vira Conversas guardadas. "Nova" vira "Anotar". Sem zeros.
- Regra do cartão preto: se a pessoa escreveu algo hoje (anotação, reflexão ou
  pregação), ele é "Você anotou hoje", com a mais recente grande e as outras de
  hoje em linhas; tocar abre a anotação. Sem nada escrito hoje, é "Vale a pena
  reler", com algo que a própria pessoa escreveu, a data e "Outra". Só marcar um
  versículo não conta. O que está no cartão não se repete na lista. Antes da
  primeira anotação, ele convida a fazer a primeira, e a lista diz como cada
  parte se enche.

- Telas de dentro (fechadas), todas com o mesmo alto (voltar, nome, quantos,
  procurar): Anotações por data ou por livro, com as etiquetas da pessoa (sem
  etiqueta, a fileira some); Versículos marcados por livro ou por data, com
  filtro pelas quatro cores; Reflexões e frases em três abas (Reflexões, Frases,
  Resumos, que são os resumos do dia guardados), com a frase que está na tela
  Hoje em destaque; Pregações com "Anotar uma pregação" no alto (o filtro por
  tipo só aparece com mais de um tipo); Conversas guardadas, que reabrem e
  continuam de onde pararam. Um versículo marcado abre a Bíblia nele. Enviar e
  Apagar ficam nos três pontos.

- Procurar e perguntar na Biblioteca (fechado): o campo "Procure ou
  pergunte" aparece na entrada e no alto de cada parte; dentro de uma parte, a
  procura já começa só nela. Procurar por palavra é imediato e não gasta
  pergunta. "Perguntar" responde só com o que a pessoa guardou e mostra de onde
  veio, para tocar e ler. Regras: só no Premium (conferir também no servidor);
  entra no mesmo limite de 40 perguntas por dia das perguntas da Bíblia, com o
  aviso a partir de 10 e a tela de limite, em que procurar por palavra continua;
  exige a autorização da escrita assistida; pedidos de oração e o que se escreve
  durante a oração ficam de fora; vale também o limite de gasto do mês. Sem nada
  sobre o assunto, diz que não achou, sem inventar. "Guardar" leva a conversa
  para Conversas guardadas. Na tela, nunca a palavra "IA".

- Anotar a partir da Biblioteca: a folha abre com as escolhas (Uma anotação,
  Sobre um versículo, Uma pregação); decidido. "Uma anotação" decidida: abre só
  com o campo e "Juntar um versículo"; etiquetas e "Quem vê" aparecem depois que
  a pessoa começa a escrever. "Sobre um versículo" decidida: procurar por
  referência ou palavra, os marcados há pouco (some sem marcações) ou pelo livro;
  tocar no versículo já abre para escrever. "Uma pregação" decidida. Anotação sem versículo vai para Anotações
  (hoje o tipo "Livre" cai em Pregações). "Juntar um versículo" liga a anotação a
  ele. "Criar um estudo" sai desta folha, porque já tem o cartão dele na
  Biblioteca. "Continuar de onde parou" só aparece com uma anotação por
  terminar. Pregação: página de escrever com Versículo, Ponto e voz no pé; grava
  sozinha; título, nome e igreja opcionais, para preencher quando quiser;
  "Pronto" leva à pregação aberta.

- O "Anotar" é um só: na Biblioteca e dentro da leitura da Bíblia abrem a mesma
  folha, com as mesmas escolhas e as mesmas telas de escrever (pedido da pessoa;
  montar como um componente só). Na leitura mudam três coisas: a anotação já
  fica ligada ao capítulo aberto, "Sobre um versículo" começa pelos versículos
  dele, e aparece "Você já anotou aqui" quando houver. Tocar num versículo do
  texto continua sendo o atalho. Ao terminar ou voltar, a pessoa volta para onde
  estava (a leitura ou a Biblioteca).

- **O que é grátis e o que é Premium (regra da pessoa, vale para o app todo):**
  no grátis a pessoa marca versículos, escreve anotações e procura por palavra.
  Qualquer uso de IA fica só no Premium, porque gera custo (conferir também no
  servidor). Biblioteca no grátis: Anotações, Versículos marcados e Reflexões
  abertos; com cadeado, perguntar às anotações, perguntar sobre a Bíblia,
  pregações, resumos e estudos. **Anotar pregação é só no Premium** (decisão da
  pessoa): na folha "O que você quer guardar?" ela aparece com cadeado, e o
  botão da Hoje do grátis é "Anotar". Quem deixa o Premium continua lendo tudo o
  que já tinha guardado, inclusive pregações, conversas e resumos.
  **A frase é só do plano, no Premium** (a pessoa lembrou): ela nasce na última
  pergunta da reflexão do plano. No grátis, a Hoje mostra o versículo do dia no
  lugar da frase, a Biblioteca diz só "Reflexões" (sem as abas Frases e Resumos)
  e o caminho do fim do livro não tem o passo "A sua frase". Quem deixa o Premium
  continua lendo as frases antigas na Biblioteca.
  Muda com isso: a Hoje do grátis ganha "Suas anotações"; na Leitura do grátis,
  marcar e Anotar são livres (Estudo, Texto original e Perguntar com cadeado);
  a aba Biblioteca sai de `lockedTabs`; `planFeatures.js` (o "library" do
  Premium passa a ser só as pregações), textos de assinatura, lojas e site; `test-assinatura`.
- No computador: à esquerda, o cartão preto ("Você anotou hoje" ou
  "Vale a pena reler") e "Seus estudos"; à direita, cada parte vira um cartão com a
  quantidade em grande e o último item guardado. Parte vazia não mostra zero: fica
  a frase que explica o que entra ali. Dentro, as partes ficam no alto, a lista à
  esquerda e o item aberto à direita (vale para as cinco partes). Em perguntar, um
  campo só, à esquerda; a resposta e "De onde veio" à direita. "Anotar" abre como
  janela, com as mesmas três opções do celular.

## Tela do Premium (parte 15, decidida)

- Pedido da pessoa: uma tela só, para onde vai quem toca em "Conhecer o Premium"
  ou em qualquer item com cadeado, comparando o grátis com o Premium e com os
  valores. Substitui o comparativo de `UpgradeScreen.jsx`. A pessoa não quer o
  preço em destaque logo de cara: primeiro os benefícios (seis, com uma linha
  cada, e "E mais"), depois a comparação curta (cinco linhas) e só então os
  valores. Escolhida a C, já abrindo com a página inteira.
- Para não precisar descer: o botão fixo embaixo diz "Quero o Premium" e leva
  direto aos valores; ali ele vira "Assinar por R$ 29,90 por mês".
- O botão diz sempre "Conhecer o Premium" (o "Desbloquear" das métricas sai). A
  aba Comunidade, no grátis, também leva até ela. Voltar leva para onde a pessoa
  estava.
- Valores: R$ 29,90 por mês ou R$ 299,90 por ano (R$ 58,90 a menos); fora do
  Brasil US$ 7,99 e US$ 79,99. Na loja, o preço e a conta da economia vêm dela.
  O botão acompanha a escolha.
- No iPhone: sem código de convite, sem moeda e sem citar outra loja; com
  "Restaurar compras", o aviso de renovação, termos e privacidade (regras da
  Apple). No Android, o aviso de renovação do Google Play.
- Quem já assina continua vendo a assinatura atual e como gerenciar.
- A lista sai de `planFeatures.js` (a mesma do onboarding e do fim do teste).

## Estudos (parte 16, decidida)

- Abre pelo cartão "Seus estudos" da Biblioteca. Substitui `AddStudyScreen.jsx`.
  Escolhida a A: cartão preto com o estudo em andamento, depois "Criar um estudo".
- A lista virou cartões coloridos que deslizam para o lado, com o número de dias
  em grande ("o app está muito em lista"). Capas ilustradas foram vistas e
  descartadas: os temas são livres demais para ter um desenho para cada. Em telas
  novas, preferir cartões quando os itens são poucos e têm nome próprio; lista só
  para muitos itens ou para uma ordem.
- Sem estudo em andamento, o cartão preto pergunta "Sobre o que você quer
  aprender?" e leva a procurar; "Criar um estudo" continua logo abaixo. "Os seus
  estudos" só aparece se houver algum.
- Procurar um estudo (decidido): "Sobre o que você quer aprender?" (não
  usar "o que você está vivendo"). A pessoa escreve do jeito dela, e o app acha entre os estudos prontos (da equipe, dos grupos dela,
  públicos) e os dela. Mostra o que mais combina com o motivo em uma frase, até
  dois outros, e "Criar um só sobre isso", que leva o texto junto. Sem nada que
  combine, diz isso e oferece criar. Embaixo, todos os prontos em cartões, com
  filtros, sem gasto nenhum.
  - Só gasta quando a pessoa toca em procurar; palavra que já está no nome de um
    estudo é achada na hora, de graça. Cada procura inteligente conta no mesmo
    limite de 40 perguntas por dia e no limite mensal de gasto; com o limite
    atingido, a busca por palavra continua.
  - A escolha é só entre os estudos da lista enviada, pelo id; o motivo sai do
    resumo do próprio estudo. O que a pessoa escreveu não fica guardado nem vira
    título, e frase de risco à vida mostra primeiro onde pedir ajuda. Nunca a
    palavra "IA" na tela. Só no Premium, conferido também no servidor.
  - Precisa de endpoint novo (`api/`); a busca de hoje
    (`searchPublicStudies`) só acha palavra do título, do resumo ou do tema.
- Criar um estudo: tema ou livro da Bíblia, quantos dias (3, 7, 14, 21, 30) e
  "Deixar outras pessoas usarem" (desligado). Se já existe um pronto sobre o
  tema, ele aparece antes: começar um pronto não gasta a conta do mês. Os
  formatos "Plano temático" e "Tema" viram um só. Num livro, os dias vêm do
  tamanho dele.
- Saem os filtros por origem e o nome "banco público": os estudos da equipe, dos
  grupos e de outras pessoas ficam juntos em "Prontos para começar", cada um
  dizendo de quem é. Sem contagem quando ninguém fez ainda.
- Enquanto monta: a pessoa pode sair, e o estudo espera por ela em Estudos e no
  plano (30 dias, como hoje). As etapas só ganham check se o servidor confirmar
  que passaram; senão, aparecem sem check.
- O estudo montado ("Confira o estudo"): cartão preto com o nome e do que trata,
  o caminho dos dias, e "Começar este estudo" / "Guardar". Tocar num dia abre a
  folha dele: o trecho, uma palavra para observar, as leituras diferentes quando
  houver, e "Trocar este dia" (não conta no limite). "Montar de novo" avisa antes
  que usa mais um do mês. Havendo outro estudo em andamento, um aviso diz que ele
  fica guardado no dia em que parou. Um estudo pronto abre nesta mesma tela, sem
  trocar, montar de novo nem descartar.
- O estudo por dentro ("Ver os 7 dias", decidido em caminho; cartões por dia foram
  vistos e descartados): cartão preto com o dia de hoje e o
  botão, o caminho com todos os dias (sem esconder nenhum), o que a pessoa
  escreveu nos dias feitos e a data dos próximos, pelos dias de estudo do plano.
  Num dia sem estudo no plano, o cartão diz quando é o próximo ("Na quinta, dia
  3 de 7") e o botão deixa adiantar ("Fazer hoje"). Embaixo, "Parar por enquanto"
  e "Trocar de estudo". Um estudo parado abre igual, com "Continuar do dia 3".
- Dia já feito: o que escreveu, com a pergunta; o versículo; ler o trecho de
  novo, ver a explicação e mudar o que escreveu (hoje só dá no fim do dia).
- Estudo terminado: "O caminho das suas respostas" (o texto que já existe hoje,
  com o aviso de que pode ter erros), a frase da pessoa e as respostas de cada
  dia. É a mesma tela no fim do estudo e quando ela volta depois.
- O limite é dito pelo que resta ("Dá para criar mais 3 este mês"), nunca "0 de 4
  usados". Só no Premium.
- Na montagem, continuam existindo: convites de amigos, os que a pessoa publicou
  (e tirar de lá), apagar um estudo, mudar os dias do estudo e o estudo que
  ficou esperando ser revisado.
- No computador: o cartão preto fica parado à esquerda, com
  "Criar um estudo" embaixo, e o que muda fica à direita. Nada desliza: os
  cartões aparecem todos em colunas. Ao procurar, a pergunta continua à esquerda e
  o resultado entra à direita, com os trechos dos dias do estudo que mais combina.
  Em "Ver os 7 dias", hoje, o caminho e o dia tocado ficam lado a lado (abre no
  último dia feito; sem nenhum feito, mostra o de hoje). O estudo montado e o
  terminado usam essa mesma divisão; criar um estudo e a folha de um dia abrem
  como janela sobre a tela.

## Minha leitura (parte 17, decidida)

- Decidido: sem cartões (a versão em cartões ficou poluída) e sem a frase que se montava.
  O app vai perguntando, uma tela por pergunta, com a barra de passos em cima:
  1. "Vamos montar o seu plano de leitura?" com "O que você quer ler?"; 2. "E o que você
  já leu?" (só para quem já leu algo do que escolheu; sem ela são 4 passos); 3. "Em
  quanto tempo?"; 4. "Em que dias?"; 5. "Em que ordem?". Tocar na resposta já passa para
  a próxima; a primeira pergunta e os dias têm "Continuar".
- "O que você quer ler?" é de marcar, pedido da pessoa: em "Leitura individual" escolhe-se
  uma (a Bíblia toda, Antigo Testamento, Novo Testamento ou Escolher os livros; tocar de
  novo desmarca) e, em "Com os seus grupos", um ou mais. Vale só uma parte ou as duas
  juntas; "Continuar" acende com a primeira marcada. Só individual: 5 passos. Só grupos: 2
  (os dias e o resumo). As duas: 5, e no passo dos dias vem uma linha para cada leitura. A
  mesma lista abre em "O que ler" depois de montada.
- Em quanto tempo: "Até o final do ano" vem sempre primeiro e vale 31 de dezembro do ano
  em que a pessoa está montando o plano; depois 6 meses, 1 ano, 2 anos, "Escolher a data"
  (mês e ano; meses em que não cabe ficam apagados) e "Escolher os minutos por dia". No
  fim do ano a Bíblia toda pode não caber até 31 de dezembro (em outubro já dá mais de 80
  min por dia; em novembro, mais do que o app aceita): a linha continua lá, diz que o
  tempo é curto e sugere ler menos livros ou escolher "1 ano".
- Escolher os minutos: não é meta com data. Cada opção mostra a "Previsão para terminar",
  que vem da quantidade de leitura; o resumo diz "Sem data marcada. A previsão é terminar
  em maio de 2028." Ficou um dia sem ler: o tempo por dia continua e a previsão anda.
- Dias: "Em que dias da semana você quer se comprometer a ler?", com "E se eu ficar um dia
  sem ler?": o plano todo é recalculado e a data final continua a mesma (nos planos com
  data).
- Depois de montada: "Mudar", em Seu ritmo (Meu Plano), e "Mudar leitura", em
  Montar o seu plano, abrem Minha leitura com todas as escolhas numa lista: O que ler, O que
  já li, Terminar em, Dias e Ordem (com "Continuar de outro ponto"). Tocar em uma abre só
  ela, numa folha por cima. Ao trocar, a folha diz o efeito ("De 21 para 18 min por dia. Você
  continua terminando em 31 de dezembro de 2027.") e aparece "Salvar"; fechar não muda nada.
  Salvou: vale na hora, as outras escolhas ficam como estavam e dá para "Desfazer". As
  perguntas desde o começo só voltam em "Montar tudo de novo".
  - Lendo com grupos: a lista mostra uma linha por leitura. A de um grupo deixa mudar os
    dias, abrir o grupo ou parar de ler com ele (o que ler e a data são do grupo; a pessoa
    continua no grupo); a "Leitura individual" abre as escolhas dela. No fim, "Somando tudo".
  - Plano por minutos: no lugar de "Terminar em" vem "Tempo por dia", com a previsão.
- Os grupos vêm sempre por último em "O que você quer ler?", cada um com a sua linha (nome, o
  que lê e a data). Sem grupo, a linha é "Ler com um grupo".
  O grupo já decidiu o que ler, a data e a ordem, então só falta uma pergunta, os dias (2
  passos), e vem o resumo: "Todos terminam juntos em 30 de junho." O que já foi lido
  entra de novo, como hoje (`groupRereadOnJoin`). O tempo vem de `groupDayPace`.
  - Em mais de um grupo com leitura: marca um ou vários. Cada grupo mantém a sua leitura, a sua data e a
    sua conta: o que faltou em um se divide só nos próximos dias dele. Capítulo que está em
    duas leituras é lido uma vez e vale para as duas. Cada grupo vê só a leitura dele.
  - Dias e tempo são de cada leitura, pedido da pessoa: uma linha de dias por grupo e uma
    para a leitura individual, cada uma com os seus minutos, e no fim "Somando tudo", com os
    minutos de cada dia da semana e o total por semana. O tempo de um grupo vem da data do
    grupo e dos dias que a pessoa escolhe; o da individual, do prazo ou dos minutos que ela
    escolher. `group_reading_prefs` já guarda os dias por grupo.
  - "Em quanto tempo?" com grupos junto: a pessoa escolhe só o prazo da leitura individual. O
    prazo de cada grupo aparece embaixo, só para consulta ("Com os grupos, o prazo já está
    marcado"). O mesmo vale em "Escolher a data" e "Escolher os minutos por dia". Só com
    grupos, essa pergunta não aparece. Os minutos da individual já descontam o que é lido com
    os grupos.
  - Somente com os grupos: é só deixar a leitura individual sem marcar. O plano dela fica
    guardado para quando quiser voltar.
  - Em Meu Plano, o passo Leitura lista só as leituras que caem naquele dia e fica feito
    quando todas elas estiverem lidas; o botão passa de uma para a outra. O dia só é de
    descanso se nenhuma leitura cair nele. Em Seu ritmo, com dias diferentes, vem o total por
    semana. Na Comunidade, "Hoje você lê com o grupo" e "Ler hoje" aparecem nos dias da
    pessoa com aquele grupo; nos outros, a próxima leitura e o dia dela.
  - Na montagem: hoje o app guarda um grupo por vez (`joinGroupReading`, `withNextGroup`) e
    uma fila de leitura só; ler com vários pede guardar uma lista de grupos e montar o dia
    com a soma das leituras. Conferir se precisa de migration e manter o formato antigo
    para quem está com o app do iPhone sem atualizar.
  - O que é lido com os grupos conta na leitura própria, e o tempo dela já vem sem esses
    capítulos (Bíblia toda até 31/12, de seg a sáb: de 21 para 15 min). Os grupos não veem a
    leitura própria. No resumo e em Meu Plano ela aparece como "Leitura individual".
  - Em Meu Plano, tocar numa das leituras começa por ela; o botão começa pela primeira que
    falta. Ficou alguma para trás: cada uma se recalcula sozinha e mantém a sua data.
  - Grupo que ainda vai começar: "Começa em …", e até lá ele não entra no dia.
  - Sem grupo, ou grupo sem leitura: "Ler com um grupo" abre uma folha
    com "Entrar com um código" e "Criar um grupo". No grátis, "Conhecer o Premium".
  - No resumo, o que o grupo vê: quem modera vê quantos capítulos dessa leitura a pessoa já
    leu e quantas pessoas leram hoje, sem os nomes (texto de hoje, `moderatorSees`).
  - Quem já tinha um plano: ele fica guardado e volta quando a leitura do grupo terminar
    ou a pessoa sair dela; avisar no resumo nesse caso.
  - Em Montar o seu plano saem os botões "Sozinho | Com o grupo": fica o mesmo cartão de
    resumo com "Mudar leitura", mais "Ver a leitura do grupo".
- Voltar: toda pergunta, da segunda em diante, tem "Voltar" embaixo e leva à anterior, com
  a resposta já dada marcada. A pessoa toca em outra para mudar ou em "Continuar" para
  deixar como está. Mudar uma resposta não apaga as seguintes; os minutos e a data se
  recalculam. O X em cima sai da tela sem salvar.
- No fim, o resumo: "A Bíblia toda em 1 ano", minutos por dia, data e uma linha para cada
  escolha. "Mudar leitura" abre direto no resumo, e cada linha abre só a sua pergunta, com
  a resposta atual marcada, e volta para o resumo. "Por onde começar" fica só no resumo.
- "Quer se aprofundar em um tema?" é uma linha no fim da primeira pergunta, que abre uma
  folha com a explicação (no grátis, com "Conhecer o Premium").
- Alguns itens abaixo ainda falam dos cartões antigos; as opções, contas e regras valem.

- Nomes: "Ajustar plano" virou "Montar o seu plano" (botão "Montar" em Meu Plano) e a
  tela da leitura é "Minha leitura" ("Ajustar leitura" e "Montar a sua leitura" não
  ficaram boas). O botão no passo é "Escolher" antes e "Mudar leitura" depois.
- Sem leitura escolhida: o cartão preto diz "Escolha a sua leitura" e a frase vai se
  montando a cada toque; prazo e dias só aparecem depois de escolher o que ler, com os
  dias do plano já marcados. Em Montar o seu plano, "Falta escolher a sua leitura.".

- Tela própria, aberta do passo Leitura em Montar o seu plano. Em cima, a frase da meta
  ("Ler a Bíblia toda em 1 ano"), com minutos e capítulos por dia e a data final.
- O que ler: a Bíblia toda, Antigo Testamento, Novo Testamento ou livros escolhidos
  (com "Escolher todos" em cada bloco). Os prazos oferecidos mudam com o tamanho do
  que foi escolhido. "Até o final do ano" aparece
  sempre (ver acima).
- Em quanto tempo e em que dias: o app calcula os minutos (`computeGoal`). Continua
  valendo "Prefiro escolher o tempo por dia" (`goalFromDailyMinutes`).
- Na primeira tela (antes de escolher), cartão areia "Quer se aprofundar em um tema?":
  um botão só, "Ir para Estudos por tema", que abre a tela de estudos. É do Premium: no grátis o
  cartão tem cadeado e leva a "Conhecer o Premium". A leitura em si continua grátis.
  Nos dois, o cartão explica a diferença (a leitura segue livro por livro; o estudo fica
  em um só assunto), por que é bom e o que vem nele (passagens escolhidas, texto
  explicado e perguntas, de 3 a 30 dias).
- "A ordem dos livros" (e não "ordem da Bíblia"), com a explicação e por onde se começa
  em cada uma: Como na Bíblia; Novo Testamento primeiro (`nt_first`); Antigo e Novo
  juntos; Na ordem dos acontecimentos (Premium, como hoje); Na ordem que você quiser
  (arrastar; quais livros entram se decide em "O que você quer ler?"). A "Ordem livre"
  de hoje não aparece mais para escolher; quem já usa continua com ela até trocar.
- Antigo e Novo juntos: cada dia leva um pouco de cada um, na proporção do que falta, e
  os dois terminam juntos. Só aparece com livros dos dois. Não existe no app hoje: é
  regra nova na divisão da leitura.
- "Por onde começar": de onde parou, Mateus, João, Salmos, Provérbios ou outro ponto. O
  que fica para trás não é marcado como lido e entra no fim (já é assim, `planStart`).
- "O que você já leu" (linha em Minha leitura, só para quem já leu algo do que escolheu),
  com três opções e o tempo por dia de cada uma: "Pular o que já li" (padrão, como hoje);
  "Ler tudo de novo, sem apagar" (o plano passa por tudo, e a estante e a porcentagem
  ficam como estão); "Apagar e começar do zero" (confirma com a senha, ou com a palavra
  para quem entra com Google ou Apple; é a mesma folha de "Reiniciar a leitura do zero").
  Nas três, anotações, marcações e tempo com Deus ficam guardados.
  Na montagem: reler é novo. O plano precisa saber o que foi lido desde que a releitura
  começou, separado do que já estava marcado; provavelmente pede mudança no banco.
  Apagar leva também os livros completos e as medalhas (hoje a pessoa escolhe cada um).
- Dia sem ler: o que faltou se divide sozinho pelos dias que restam e a data continua
  a mesma. Hoje a pessoa precisa salvar a meta de novo; passa a ser automático, sem
  falar em atraso. A combinar: o que oferecer quando o tempo por dia crescer demais.
- No passo Leitura de Montar o seu plano fica só o resumo da escolha, o botão "Mudar
  leitura" e o tempo "Só hoje" (`previewTodayTime`), que não muda a data.
- Vale também no grátis (não usa IA). Lendo com o grupo, a data continua a do grupo.
- **No computador (mostrado, sem resposta ainda)**: as perguntas abrem uma por vez numa janela de 560px no centro,
  sobre o Meu Plano (760px em "Quais livros?"). Depois de montada, é uma página com o menu: à esquerda, o cartão
  preto com o resumo e a lista das escolhas; à direita, a escolha aberta, sem janela. O efeito e o "Salvar" ficam
  numa faixa areia embaixo; sair sem salvar não muda nada. Com grupos, o cartão preto mostra "Somando tudo" e a lista
  tem uma linha por leitura; as escolhas da individual abrem em janela. Montar o seu plano, no computador, ganhou o
  mesmo resumo da leitura do celular ("Mudar leitura" e "Só hoje"), e "Salvar plano" só aparece quando algo muda.

## Comunidade (parte 18, decidida)

- Primeira página, pedido: o perfil da pessoa continua no topo (foto, nome, grupos, amigos,
  semanas na meta e o quanto da Bíblia já leu). Depois "Seus grupos", com um cartão por
  grupo que rola para o lado; o da frente é preto e mostra a leitura de hoje do grupo.
- Página curta, pedido da pessoa: aviso, oração, conversa e estudo sugerido ficam só dentro
  do grupo. No cartão, uma linha diz o que há de novo ("Novo: 1 aviso e 4 mensagens"); sem
  novidade, ela não aparece. Depois dos grupos vêm os convites, os amigos, "Criar um grupo" e
  "Tenho um código".
- Ao lado de "Seus grupos", as iniciais de cada grupo: tocar vai direto a ele, e a bolinha
  diz qual tem novidade. Com mais de quatro, a fileira rola.
- O primeiro cartão é o do grupo com quem a pessoa lê, e "Ler hoje" aparece
  em todos aqueles com quem ela lê. Grupo sem leitura: quem cuida dele vê "Escolher"; os outros, só
  "Abrir o grupo". Um grupo só: um cartão na largura toda, sem as iniciais.
- "5 de 14 pessoas já leram Mateus 1" vem de `getRoomStats` (por capítulo, sem nomes).
- Mensagem de capítulo que a pessoa ainda não leu continua sem mostrar o texto.
- Quem ainda não tem grupo: o perfil continua no topo, só com o que já existe
  (sem "0 grupos"); um cartão preto, "Leia e ore junto com outras pessoas", com "Criar um
  grupo" e "Tenho um código"; "O que vocês fazem juntos" em quatro linhas que só explicam;
  "Adicionar um amigo"; e, no fim, o que os outros veem. Com convite esperando, ele vem antes
  do cartão preto, com "Entrar no grupo" e "Agora não", e passa a ser o botão laranja.

- **No computador (decidido)**: à esquerda ficam o perfil, os convites e os amigos em lista (quem
  leu hoje e "Adicionar um amigo"); à direita, todos os grupos à vista, dois por linha, sem rolar para o lado e sem a
  fileira de iniciais. O do grupo com quem a pessoa lê primeiro é o preto. O último cartão, cor de areia, é "Mais um grupo",
  com "Criar um grupo" e "Tenho um código"; com dois grupos (ou outro número par), ele ocupa a linha toda.
  - Com um grupo só, os dois cartões ficam lado a lado. Sem grupo: o cartão preto e "O que vocês fazem juntos"
    lado a lado; o convite, quando há, vem numa faixa em cima dos dois.

## Dentro do grupo (parte 19)

- Escolhida a A, tudo numa página, nesta ordem: a leitura de hoje (cartão preto, com os dois
  próximos dias e "Ver todos os dias, até 30 de junho"), os avisos do grupo, a oração (o
  pedido mais recente, com "Orei por isso"), a conversa (as duas últimas e o campo de
  escrever) e as pessoas. O título de cada parte abre a parte inteira. Parte vazia some.
- Depois de ler: "Você já leu hoje", a contagem com a pessoa dentro e, no lugar
  de "Ler hoje", "Ver o que acharam de Mateus 1" (a conversa do capítulo, que só abre para quem
  já leu).
- Responder uma mensagem, pedido da pessoa: cada mensagem tem "Responder" à vista, na conversa
  inteira e nas duas últimas da página do grupo. Tocou: a mensagem ganha contorno laranja, o
  campo mostra "Respondendo a Marina" com o trecho e um X para desistir. A resposta entra no
  fim da conversa com o trecho em cima; tocar no trecho leva à mensagem original. Mensagem
  apagada: o trecho vira "Mensagem apagada". Quem recebeu a resposta vê no sininho.
- A conversa fica da mais antiga para a mais nova, com a escrita embaixo (hoje é o contrário).
  Curtir e as três bolinhas (fixar, apagar, denunciar, bloquear) continuam.
- Na montagem: guardar a quem a mensagem responde pede coluna nova nos recados do grupo
  (migration), e o aviso no sininho também é novo.
- "O que acharam de Mateus 1" (decidida; hoje é a "sala" do capítulo). Conversa aberta,
  pedido da pessoa: não prender a uma pergunta só.
  - No alto, os capítulos do dia para trocar e o convite geral "O que você achou de Mateus 1?".
  - Comentários em cartões brancos, com versículo opcional, "Amém" e "Responder"; as respostas
    ficam embaixo do comentário, no mesmo cartão (duas à vista e "Ver mais N respostas").
  - Quem cuida do grupo pode perguntar a qualquer hora, quantas vezes quiser, mesmo com a
    conversa já começada. Tudo o que essa pessoa começa (não as respostas dela) aparece em
    destaque: cartão preto, "Cuida do grupo" e "Responder" em laranja, no lugar do horário em
    que foi escrito. O campo avisa: "O que você começar aqui aparece em destaque". Quem já leu
    o capítulo recebe a pergunta nova no sininho, que abre direto nela.
  - Quem ainda não leu vê quantos comentários há e "Ler Mateus 1", sem os textos.
  - Na montagem: hoje há uma pergunta só por capítulo, separada das respostas; passa a ser
    comentário da liderança (migration, sem perder as perguntas já feitas). Tirar da tela as
    palavras "sala" e "spoiler".
- Pedidos de oração do grupo (escolhida a A, em lista). No alto, pedido da pessoa, um cartão
  preto com o resumo: pedidos ativos, orações na semana (soma das pessoas que oraram em cada
  dia, nunca quem), pedidos que Deus já respondeu (toca e abre a lista), "Hoje você já orou
  por 1 de 2 pedidos" (os dos outros) e "Pedir oração". Número que seria zero não aparece.
  Depois, os pedidos num cartão só, com "Orei por isso" e as mensagens, e o seu em areia com
  "Deus respondeu". "Sem nome" em vez de "Anônimo". "Orei" vale também na lista do dia e na
  Súplica.
- O que abre dali (decidido):
  - um pedido: o texto grande, "Orei por isso" e as mensagens para quem pediu (iguais à
    conversa, com "Responder"); em pedido sem nome, "Mensagens" e "Escrever uma mensagem";
    apagar (liderança) e denunciar ficam nas três bolinhas;
  - "Pedir oração": já vem para este grupo, com "Pedir sem o meu nome" desligado;
  - "Deus respondeu": a folha da parte 13 mais "Contar ao grupo", que começa desligado (pedido
    sem nome é contado sem nome);
  - "Como Deus respondeu" do grupo: só o que cada pessoa contou, com "Amém".
  - Na montagem: "Contar ao grupo" e o "Amém" das respostas são novos (migration).
- Desafios e estudos na página do grupo (escolhida a B): cartão "Para fazer juntos", entre o
  aviso e a oração, com uma linha para cada. Desafio com "Fiz hoje" direto dali (depois,
  "Feito") e só o total de quem já fez; estudo sugerido com "Conhecer". Mostra no máximo dois,
  o do dia primeiro; com mais, entra "Ver tudo". Sem nenhum, o
  cartão some. Só quem cuida do grupo coloca desafio ou estudo ("Colocar", no alto do cartão);
  os outros não sugerem mais.
- O que abre dali (em aprovação):
  - o desafio: dias em bolinhas (feito, hoje, os que vêm; dia que passou sem marcar fica
    apagado, sem X), "Fiz hoje", "Desmarcar hoje", como fazer, só os totais e "Sair do
    desafio". Quem ainda não participa vê "Participar". Desafio de uma vez só: sem as bolinhas
    e com "Já fiz"; de decorar: "Ver o texto", "Treinar" e "Já sei de cor", como hoje;
  - o estudo sugerido: o recado de quem sugeriu, o que vai ler e "Começar o estudo". Quem já
    tem um estudo ativo escolhe entre trocar e guardar este para depois;
  - colocar no grupo (só quem cuida): os cinco tipos de desafio de hoje e um estudo por tema.
    Jejum mantém o aviso de saúde.
- Quem cuida do grupo, os adms (decidido):
  - quem cria o grupo já é adm e pode escolher outros. Os adms deixam entrar, aprovam pedidos
    de oração, moderam, apagam, arquivam conversas, começam desafios, sugerem estudos,
    silenciam, tiram e bloqueiam pessoas. Ninguém tira quem criou o grupo;
  - marca: o círculo do adm é preto com aro laranja e um escudinho, em todo lugar em que fala ou
    faz algo (aviso, conversa, capítulo, oração, desafio, estudo), com "cuida do grupo" ao lado do
    nome. A lista de adms aparece no cartão "Pessoas" da página do grupo e no alto de "Pessoas";
  - denunciar: toda mensagem, comentário e pedido tem (três bolinhas). A mensagem fica escondida
    para o grupo até um adm liberar ou tirar; a pessoa não sabe quem denunciou. Mensagem de adm
    não some sozinha: outro adm decide e, se não houver outro, vai para o painel do Master.
    Liberada uma vez, não some de novo pela mesma razão;
  - pedido de oração do grupo só aparece depois que um adm aprova; mudar o texto manda aprovar de
    novo; o de um adm entra direto. "Não publicar" avisa a pessoa com gentileza e o pedido
    continua na lista dela. Pedido sem nome também chega sem nome ao adm;
  - página do grupo do adm: escudo no alto e "4 esperando você", que some quando não há nada.
    "Cuidar do grupo": o que espera, o que está no grupo agora e os dados do grupo. "Esperando
    você": tudo numa lista só, decidido ali mesmo;
  - arquivar tira a mensagem e as respostas da conversa; ficam em "Conversas arquivadas", de onde
    voltam. Tirar do grupo permite voltar com convite; bloquear, não;
  - na montagem: aprovação de pedidos, esconder ao denunciar, arquivar, bloquear no grupo e
    desfazer adm são novos (migration); hoje a sugestão de membros existe e sai.

- Avisos do grupo (decidido): o cartão se chama "Avisos do grupo", com o ícone de aviso, e não
  leva o nome de quem escreveu (pedido da pessoa), também no alto da conversa. Abre a tela com o
  aviso de agora, quem escreveu e os anteriores.
  - Só quem cuida do grupo escreve. "É um encontro" pede dia, hora e lugar e mostra "Eu vou" a
    todos; quem não vai não precisa responder. O adm toca em "8 pessoas vão" e vê os nomes.
  - O encontro que passou vai sozinho para os anteriores; os outros ficam até o próximo aviso ou
    até alguém tirar. Na montagem: avisos com data e respostas são novos (migration); hoje há só
    um aviso fixado por grupo.
- Outras situações da página do grupo (decidido):
  - acabou de entrar: "Que bom ter você aqui", o convite "Ler com o grupo" e "Agora não";
  - participa, mas não lê junto: a leitura vira uma linha com "Ler junto"; o resto é igual;
  - dia que a pessoa não escolheu: "Hoje é o seu dia de descanso", a próxima leitura e "Adiantar
    a leitura";
  - grupo sem leitura: quem cuida vê o convite "Escolher a leitura" (abre as perguntas 2 e 3 de
    criar); os outros não veem nada no lugar.

- **No computador, a página do grupo (decidida)**: três colunas da mesma altura.
  - Esquerda: a leitura de hoje, os avisos e as pessoas (quem cuida e a fileira das outras).
  - Meio: "Para fazer juntos" e a oração, com até dois pedidos à vista e "Pedir oração".
  - Direita: a conversa inteira, sempre aberta. As mensagens rolam dentro do cartão e o campo fica
    parado embaixo; responder acontece ali mesmo. No computador não há tela separada da conversa.
  - Quem cuida do grupo vê "4 esperando você" no alto do meio, "Colocar" em "Para fazer juntos" e "Cuidar
    do grupo" ao lado de "Convidar". Grupo sem leitura: o convite "Escolher a leitura" no lugar da leitura.
- **No computador, "O que acharam de Mateus 1" (decidida)**: à esquerda ficam parados os capítulos do
  dia, o campo de comentar e o texto do capítulo para reler; tocar num versículo o coloca no comentário.
  À direita rolam os comentários, com os de quem cuida do grupo em preto. Sem comentários ainda, o texto do capítulo ocupa
  a direita. Quem não leu vê só a faixa preta com "Ler Mateus 1".
- **No computador, pedidos de oração do grupo (decidida)**: à esquerda, o resumo com "Pedir oração" e o
  seu pedido; no meio, os pedidos do grupo; à direita, as mensagens do pedido tocado, que no computador não abre outra
  tela (o primeiro já vem aberto). "Pedir oração" e "Deus respondeu" abrem uma janela no centro. "Como Deus
  respondeu" põe as respostas em cartões, dois por linha.
- **No computador, avisos e pessoas (decidida)**: avisos em duas colunas, o de agora no cartão preto e os
  anteriores ao lado; quem cuida do grupo já vê os nomes de quem vai e "Escrever um aviso" no alto, que abre uma janela.
  Pessoas: quem cuida e "Sair do grupo" à esquerda, todas as outras à direita em duas colunas, por ordem alfabética, sem
  "Ver as outras"; as três bolinhas (só para quem cuida) abrem as opções numa janela.
- **No computador, desafio e estudo do grupo (decidida)**: duas colunas. Desafio: cartão preto com os dias e
  "Fiz hoje" à esquerda, "Como fazer" e o total de quem já fez à direita. Estudo: cartão preto e o recado de quem sugeriu
  à esquerda, os dias todos já abertos à direita (sem "Ver os 7 dias"). "Colocar" e o desafio novo abrem uma janela
  sobre a página do grupo, só para quem cuida.
- **No computador, denunciar uma mensagem (decidida)**: as três bolinhas abrem a janela de denúncia sobre a página;
  depois de enviar, o aviso de mensagem denunciada aparece no lugar dela, na própria conversa. Para quem cuida do grupo, as
  três bolinhas abrem fixar, arquivar, apagar e as opções da pessoa.

## Criar e entrar num grupo (parte 20, decidido)

- Mesmo jeito da Minha leitura: uma pergunta por tela, com Voltar. Criar tem três: o nome, o que
  ler (com "Decidir depois", que pula a terceira) e até quando, com os minutos por dia de cada
  prazo e o dia em que começa. Os prazos em meses fecham no fim do mês.
- Depois: "está pronto", com o convite e o código de 6 letras. Quem criou já cuida do grupo.
- O grupo no primeiro dia não mostra partes vazias: a leitura, o convite e "Comece por aqui"
  (aviso, oração, desafio), que some quando o grupo começa a andar.
- Entrar: o código, "É este o grupo?" (nome, leitura, quem cuida) antes de pedir, e o pedido
  enviado. Hoje o app pede para entrar sem mostrar o grupo antes: na montagem, uma consulta por
  código que devolve só isso, com limite de tentativas (migration).
- Grupo é do Premium: no grátis, os dois botões levam ao Premium.
- **No computador (decidido)**: as mesmas perguntas, uma por vez, numa janela de 560px no centro, sobre a
  Comunidade; o botão vem logo abaixo da resposta. O grupo no primeiro dia é página inteira, em três colunas: a leitura,
  o convite e "Comece por aqui".

## Amigos (parte 21)

- "Seus amigos": pedidos para responder em areia, a lista ("Leu hoje" só quando leu; senão, o
  grupo em comum) e os pedidos enviados, com "Cancelar". Nada diz quem não leu.
- Adicionar: enviar o link, procurar pelo e-mail ou escolher nos grupos.
- Página do amigo (decidido: A, "O que vocês têm em comum"): nome, "Mandar um ânimo", o último pedido
  de oração, o último comentário do capítulo e os grupos em comum, com "Chamar para outro grupo".
  - Só entra o que os dois já podem ver num grupo em comum; pedido sem nome nunca aparece aqui.
    Sem pedido ou comentário, o bloco some. A página não mostra leitura nem porcentagem, então o
    perfil fechado fica igual (só não mostra "Leu hoje" na lista). Sai a lista de amigos do amigo.
  - Depois do ânimo, o botão vira "Ânimo enviado hoje" até o dia seguinte.
  - Três bolinhas: desfazer a amizade e bloquear (como na 0099), cada um com confirmação; a outra
    pessoa não recebe aviso.
- "Mandar um ânimo" (ideia nova): quatro frases prontas, sem texto livre, uma por dia para cada
  amigo. Precisa de migration e de aviso no celular.
- **No computador (decidido)**: tudo numa página. À esquerda, o pedido para responder, a lista e os pedidos
  enviados; à direita, a página do amigo tocado (o primeiro já vem aberto). Adicionar, o ânimo e as três bolinhas abrem uma
  janela no centro.

## Novidades, no sininho (parte 22)

- O sininho abre "Novidades" (hoje "Mensagens", só com mensagens dos grupos e pedidos de amizade).
  O cartão "2 convites para responder" da Comunidade abre a mesma tela.
- No alto, em areia, o que espera resposta: convite de grupo ("Ver o grupo" abre o "É este o
  grupo?") e pedido de amizade. Para quem cuida de grupo, também "4 esperando você".
- Depois, por dia: quem respondeu a pessoa, avisos, desafios e estudos novos, quem orou pelos pedidos
  dela, ânimos e convites aceitos. A conversa entra numa linha só por grupo ("4 mensagens na
  conversa"), nunca uma linha por mensagem. Nada sobre quem não leu.
- O que é novo tem a bolinha laranja; sair da tela já marca como visto (saem "marcar como lidas" e as
  abas por grupo). O que passou de 30 dias sai. Na montagem: as novidades precisam de uma lista
  própria no banco (migration).
- **No computador (mostrada, sem resposta ainda)**: o sininho abre um painel de 440px embaixo dele, sobre a página, sem trocar de
  tela; o que não cabe rola dentro do painel. Clicar fora ou no sininho de novo fecha. "2 convites para responder" abre o
  mesmo painel.

## Cuidar do grupo, por dentro (parte 23)

- Leitura do grupo: o que o grupo lê, quantos leem e quantos já leram hoje (só o total, nunca nomes
  de quem não leu). Dá para mudar o que ler, quando termina e escolher a próxima. Mudar não apaga o
  que cada um já leu: o app refaz os minutos por dia e avisa o grupo. Encerrar pede confirmação.
- Quando termina: cada data mostra os minutos por dia antes de confirmar.
- Conversas arquivadas: só os adms veem; devolver à conversa ou apagar (com confirmação).
- Nome, descrição e convite: a descrição aparece no "É este o grupo?" (parte 20). "Trocar o código"
  faz o antigo parar de valer. "Encerrar o grupo" só para quem criou, com confirmação.
- **No computador (decidido)**: uma página só, como o Perfil: à esquerda "4 esperando você", o que está no
  grupo e os dados; à direita, o assunto aberto. Abre no que espera; sem nada esperando, o cartão preto some e abre na leitura.
  Desafio, estudo, avisos e pessoas levam às páginas que já existem. Mudar a data, chamar alguém para cuidar e sair do grupo abrem
  em janela no centro.

### A trilha sai do app; as conquistas vão para a estante (parte 5, decidido em abas)

- Pedido: tirar a trilha na montanha e juntar a gamificação na Minha estante, com medalhas, selos e desafios.
- **Medalhas**: o que se acumula. Cinco tipos com seis degraus cada (dentro do plano, leitura, tempo com
  Deus, oração pelos outros, livros), os mesmos de hoje em `src/data/achievements.js`. Nunca se perdem.
- **Selos**: o que a pessoa ganha ao cumprir um desafio. Pontilhado até cumprir, o pêssego sobe com o andamento,
  como nos livros.
- **Desafios**: um por vez, escolhido pela pessoa; pode trocar. Sem prazo que vence, sem pontos, nível ou ranking.
- **Três abas: Livros, Medalhas e Desafios.** Abre em Livros. Toque numa medalha: folha com o dia em que
  chegou, os seis degraus, quanto falta e "Enviar esta medalha". Toque num desafio: folha com o que é,
  "Escolher este desafio" e "Agora não". O interior das abas está em aprovação.
- Os 12 desafios: 7, 30 e 100 dias dentro do plano (não precisam ser seguidos); orar a semana inteira; um
  Evangelho; todas as cartas de Paulo; todos os Salmos; os cinco livros da Lei; Antigo Testamento; Novo
  Testamento; um estudo por tema; uma leitura em grupo até o fim.
- Trocar de desafio guarda o andamento. Nos de leitura, o que já foi lido conta, e o selo chega mesmo sem ter
  escolhido. Nos de dias, conta a partir de quando a pessoa escolhe.
- Quem está começando vê as medalhas pontilhadas com o que falta, sem zeros, e "Escolha o seu primeiro desafio."
- **Telas de parabéns (em aprovação)**: tela cheia na cor da medalha, medalha pendurada no alto, papel picado
  (no app, cai uma vez e para; parado para quem pediu menos movimento), "Parabéns, Ana", o que foi alcançado, um
  versículo da NVT, a próxima medalha, "Enviar" e "Continuar".
  - Uma por tipo; o primeiro livro e a Bíblia inteira têm texto próprio (a inteira mostra os 66 livros na fila).
  - Aparece depois do "Dia concluído" ou ao sair da leitura, nunca no meio de um passo. Duas ou mais no mesmo dia
    viram uma tela só. Se a medalha chegou sem a pessoa ver, aparece na próxima abertura, uma vez.
  - Selo: "Desafio cumprido", com "Escolher outro desafio".
  - Livro terminado continua com a reflexão do fim do livro; a medalha de livros vem depois dela.
  - Medalhas que a pessoa já tinha quando a novidade chegar entram na estante sem tela de parabéns.
- **Quantas são**: 38 medalhas (cinco tipos x seis etapas = 30, mais uma por prateleira completa = 8).
- **Selos de progresso (decidido)**: cada desafio vira uma cartela; cada dia ou capítulo é um carimbo e
  cada fileira termina num selo. Total de 49 selos, 12 deles o do desafio completo:
  7 dias (3, 5, 7); 30 dias (de 5 em 5); 100 dias (10, 25, 50, 75, 100); orar a semana (3, 5, 7); Evangelho,
  cartas de Paulo e leitura em grupo (um quarto, metade, três quartos, completo); Salmos (de 30 em 30); Lei (um por
  livro); Antigo Testamento (um por prateleira, 5); Novo Testamento (um por prateleira, 3); estudo (metade, completo).
- **Encorajamento todo dia (decidido)**:
  - Depois de cada passo: faixa laranja no alto, que entra e sai sozinha, sem toque. Frases variam.
  - No fim do dia: "Mais um dia, Ana!" com o número e a fileira da cartela; "Continuar" leva ao Dia concluído.
    Sem desafio escolhido, mostra os dias da semana no lugar da cartela.
  - Selo de progresso no lugar da tela do fim do dia (nunca as duas). Medalha no mesmo dia vem na mesma tela.
  - Falta um: "Falta só um dia, Ana!". Depois de três dias ou mais sem abrir: "Que bom ver você de novo", sem
    falar do que não foi feito.
  - Nunca culpa, nunca perde nada, nunca interrompe um passo. No Perfil, dá para desligar o encorajamento.
- **No Hoje, no lugar da trilha (decidido: a estante)**: card areia "Minha estante" com a prateleira em miniatura (o
  livro em leitura enchendo de cor, o próximo, o último completo; duas medalhas; os selos do desafio de agora) e
  embaixo do título quanto falta para o próximo selo. Toque abre a estante. Situações:
  - Começando agora: tudo pontilhado e "O seu primeiro livro começa a ganhar cor aqui".
  - Sem desafio escolhido: três medalhas e "Faltam 8 semanas para a próxima medalha" (a mais perto de chegar).
  - No dia em que ganhou um selo: o selo com cor e "O selo de 15 dias é seu!".
  - No card das métricas, "faltam 9 para o selo" vira "faltam 9 capítulos", porque selo agora é de desafio.
  - No Premium, "a trilha com 48 desafios" vira "a estante com medalhas e desafios".
- **Grátis (decidido: tudo só no Premium)**: livros, medalhas, desafios, selos e telas de parabéns de medalha são do
  Premium. Hoje grátis segue sem o card da estante. Telas do grátis (decididas):
  - Sua Bíblia: "Minha estante / No Premium" abre a tela abaixo; o PDF leva ao Premium.
  - Minha estante: a prateleira com o que a pessoa já tem, o que são livros, medalhas e desafios, e "Conhecer o Premium".
  - Ao terminar um livro: "Você terminou Jonas", com versículo, "Enviar", "Continuar" e "Ver Jonas na minha estante".
  - O app continua contando no grátis; quem assina encontra a estante já preenchida.
  - **Atenção na montagem**: no app atual a Estante e as Conquistas são grátis (só a trilha é Premium). Muda
    `planFeatures.js`, App.jsx (`estante`, `conquistas`, `familia`, `selo`, `novaConquista`), textos das lojas e site.
- **No computador (decidido)**: as três abas ficam no alto, à direita do título; a régua de medalhas saiu
  do cartão preto.
  - Medalhas: a medalha tocada abre à esquerda (sem folha por cima); à direita, seis prateleiras com todas as medalhas,
    pontilhadas até chegar. A sexta é "Prateleiras completas" (8 medalhas; o número é quantos livros ela tem), e entrou
    também na lista do celular.
  - Desafios: o de agora e os cumpridos à esquerda; a cartela e os outros nove à direita. Tocar num desafio abre uma
    janela no meio. No celular, a lista agora mostra os nove.
  - Parabéns: ocupa a tela toda ao lado do menu, na cor da medalha.
- A régua de medalhas de livros sai do card preto (fica na medalha de livros).
- A trilha sai também de: card do Hoje (celular e computador), Perfil (nível e "mostrar aos amigos"), página do
  amigo, parabéns de parada nova, lista do Premium (telas, `planFeatures.js`, textos das lojas e do site).
- Falta decidir: o que entra no lugar da trilha no Hoje; o que já foi cumprido na trilha vira selo; grátis.

### Entrar num grupo que já está lendo (parte 20, mostrado, sem resposta ainda)

- Quem entra com a leitura no meio responde "Por onde você quer começar?": de onde o grupo está
  (já vem marcado) ou desde o início. Cada opção mostra os minutos por dia. Todos terminam na mesma data.
- De onde o grupo está: os capítulos anteriores ficam sem marcar, para ler quando quiser, e não pesam
  no tempo do dia nem na conta do grupo. Desde o início: divide tudo até a data do grupo.
- Se a diferença for menor que 2 min por dia, o app não pergunta e começa do início.
- Hoje o app só tem "desde o início", dividido até a data final. Os números do exemplo são de verdade
  (Novo Testamento de 4/1 a 30/6, entrando em 1/3: 11 e 16 min, de segunda a sábado).

### Um novo adm e sair do grupo (parte 23, decidido)

- "Cuidar do grupo junto", nas opções da pessoa, abre a confirmação com o que ela vai poder. Ela recebe
  um aviso. Só quem criou o grupo desfaz.
- "Sair do grupo" fica no fim de "Pessoas". A folha diz o que continua com a pessoa (o que leu,
  anotações, amizades) e o que sai (a leitura com o grupo no plano, conversa, pedidos, avisos). O que
  ela escreveu fica sem o nome, como já é hoje. O grupo não recebe aviso. O botão laranja é ficar.
- Quem criou escolhe antes quem fica no lugar, com quem já cuida do grupo no alto; essa pessoa passa a poder
  tudo, até encerrar o grupo. Adm que não criou sai como qualquer pessoa. Sozinho no grupo: sair
  encerra o grupo, e a folha avisa.

## Mãos-livres (parte 24, decidido)

- Abre pelo botão "Mãos-livres" do Meu Plano. Antes de começar: os passos do dia na ordem da pessoa,
  ligar ou desligar cada um, minutos da oração e da reflexão, e o tempo total no botão "Começar". A
  leitura mostra os minutos do áudio. O estudo não entra (como hoje); passo já feito ou que não é
  de hoje começa desligado.
- Depois de começar nada pede toque: um passo leva ao outro. A tela é um player de música (opção B,
  decidida; a pessoa chegou a escolher a A e mudou): capa na cor do passo (laranja na oração, clara
  na leitura, marrom na reflexão) com o aro do dia, o nome da parte e a parte; embaixo os passos do
  dia em lista (feito com check, o que toca com as barrinhas; tocar num passo vai para ele); e a
  barra de tempo com voltar, pausar e avançar bem grandes. Voltar e avançar andam de parte em
  parte; no fim do passo, avançar vai para o próximo. Os botões do fone e do carro fazem o mesmo.
- "não deixe o espaço no preto grande": a capa cresce até encostar na lista, também com menos passos.
- Na reflexão a pergunta aparece escrita na capa e o aro fica menor. A voz pergunta e deixa o silêncio.
- Pausado: a capa escurece e o botão do meio vira "tocar", em laranja.
- A setinha de cima não para a voz: a pessoa anda pelo app com a faixa preta acima do rodapé, a
  mesma de ouvir a Bíblia. O X da faixa para.
- No fim, com a mesma capa e a lista: com tudo feito, "O seu dia está completo" e "Ver o meu dia" (Dia concluído). Se um passo foi
  pulado ou o áudio dele não tocou, ele "ficou para depois", não é marcado, e o botão leva a ele.
- No app de hoje não existem: voltar uma parte, continuar tocando fora da tela e seguir a ordem da pessoa.
- **No computador (decidido)**: a escolha abre numa janela sobre o Meu Plano. Depois, o player é uma página
  com o menu ao lado: um cartão preto só, com a capa à esquerda e os passos, o tempo e os botões à direita, sem sobra de preto.
  A barra de espaço pausa e as setas mudam de parte. Voltar não para a voz: a faixa preta fica no pé da página, com o X para parar.

## Perfil e ajustes (parte 25)

- Onde abre (pedido): no celular, no ícone do topo direito do Hoje (e em "Meu perfil", na Comunidade). No computador, no
  **canto de baixo do menu lateral, à esquerda, em todas as telas**: foto, nome e "Perfil e ajustes".
- Primeira tela (decidida, B): por assunto. Quem você é, o plano, Lembretes, Leitura e aparência, Conta e privacidade, Ajuda e
  Sair da conta; cada linha mostra um resumo da escolha atual.
- **Lembretes (decidida)**: "Lembrar do meu plano" com horário e dias; desligado, os dois somem. Regra nova:
  se o dia já estiver completo, o aviso não vem. Embaixo, o resumo da semana por e-mail (sai de Privacidade) e o encorajamento.
- **Leitura e aparência (decidida)**: tamanho da letra com um versículo de exemplo (um tamanho só para a
  leitura e para o app), versão da Bíblia, idioma, frase no Hoje e assistente de leitura (estes dois só no Premium). No
  assistente: respostas curtas, explicadas ou para estudar; contexto antes do capítulo; perguntas na reflexão.
- **Editar, Conta e privacidade (decidida)**:
  - Editar: foto, nome e idade; o e-mail só aparece. Sai a "Mensagem do perfil" (a página nova do amigo não a mostra).
  - Conta: trocar a senha (só para quem tem senha), privacidade, pessoas bloqueadas (a linha só aparece se houver alguém),
    baixar os dados e excluir a conta.
  - Privacidade: "Mostrar quando eu li" (o antigo perfil público), escrita assistida, novidades por e-mail, ofertas por e-mail e
    pelo WhatsApp (ligar este pede o número). "Anúncio pelo qual você chegou" continua, só para quem autorizou.
  - Excluir: antes, oferece baixar os dados; o botão acende quando o e-mail confere. Assinatura da App Store ou do Google Play:
    manter o aviso de cancelar por lá.
  - No computador, privacidade fica aberta na própria página; senha, bloqueadas, dados e excluir abrem em janela.
- **Ajuda (decidida)**: como usar o app, falar com a gente, Instagram, o porquê do nome, termos, política
  e versão. Em "Falar com a gente" quem entrou só escreve a mensagem: nome e e-mail o app já sabe. Mantém o aviso dos 15 dias.
  - Corrigir na montagem: o app mostra Mateus 6:6 como NVT, mas o texto é de outra tradução. O desenho usa o da NVT.
- **Seu plano (decidida)**: preço, renovação, o que a pessoa tem e "Cuidar da assinatura", que abre a página
  de pagamento (no iPhone e no Android, a assinatura na loja; no iPhone continua "Restaurar compras"). Situações: cancelado,
  pagamento não passou e de presente. Faltam o acesso vitalício e os 3 dias (sem falar em teste no iPhone).
- **Perfil no Plano Básico (decidida)**: o card preto diz "Plano Básico, Conhecer o Premium" e leva à tela do
  Premium. Em Lembretes, "Lembrar da leitura" e sem encorajamento; em Leitura e aparência, sem frase e sem assistente.
- No computador: os assuntos à esquerda e o assunto aberto à direita.
- Sai do Perfil o que já tem lugar próprio: métricas (Hoje), conquistas (Minha estante), ordem dos livros e recomeçar a leitura
  (Minha leitura), anotações, estudos e frases (Biblioteca). A trilha sai do app.
- Não perder na montagem: assistente de leitura (Premium), frase no Hoje, pessoas bloqueadas, baixar os dados, excluir a
  conta, perfil visível para os amigos, termos, privacidade e a versão do app. Admin e Marketing só para as contas que têm.

## Para a montagem da Leitura

- Aviso de perguntas: a partir de 10 restantes no dia, com o número caindo; no
  limite, a tela sem o campo de escrever. São 40 por dia, somando capítulo e
  versículo.
- Corrigir `api/ask-about-passage.js`: o dia do limite vira às 21h do Brasil;
  usar a mesma conta de `api/chat-about-text.js` (meia-noite de Brasília).
- Perguntar abre com "Pergunte o que quiser." e o campo grande; as perguntas
  prontas ficam embaixo, discretas ("Se quiser uma ideia").
- Perguntar não tem "Enviar": só "Guardar" (a conversa inteira). O "Enviar" é do
  versículo: imagem ou texto, pela lista do celular, ou texto para a conversa do
  grupo naquele capítulo.
- A pergunta do capítulo passa a conferir os versículos citados, como a do
  versículo.
- Texto original: dizer a língua certa (hebraico, grego ou aramaico; hoje todo o
  Antigo Testamento aparece como hebraico), escrever o contexto curto dos 66
  livros (data, autor, língua; "por volta de" e "segundo a tradição" quando não
  há certeza) e revisar traduções que não combinam com o versículo (em Salmos
  23:4, "tribo" por vara e "arrepender-se" por consolar).

- Leitura no plano grátis (decidido): livres, ler, marcar com as cores, anotar,
  copiar, enviar, tamanho da letra, as duas versões, marcar como lido e escrever uma
  reflexão no fim. Com cadeado, Ouvir, Estudo e, na folha do versículo, uma linha só
  ("Entender melhor este versículo / Texto original e perguntas, no Premium").
  "Uma pregação" também é do Premium. Ao anotar não aparece "Quem vê" (grupo é do
  Premium). No fim do capítulo, em vez de "Entender este capítulo", "Escrever uma
  reflexão". Hoje o app trava marcar e anotar: soltar na tela e conferir as regras do
  banco.
- Ouvindo (decidido): uma tela só de ouvir, porque a voz (Nova Almeida Atualizada) e
  o texto (NVT ou NTLH) não são a mesma versão. Ler e ouvir são dois jeitos
  separados: "Ler o texto" pausa a voz e abre o capítulo. Se um dia houver texto e
  voz na mesma versão, dá para pensar nos dois juntos. Velocidade e "Parar sozinho"
  mostram todas as opções (hoje é um botão que vai trocando). Ouvir sozinho não marca
  o capítulo como lido: a pessoa toca no botão.
- Ouvindo na leitura do plano: o cartão preto tem o mesmo tamanho da tela de ouvir
  por conta própria (não estica para encher a tela); o tempo do plano continua no alto; pausar a voz pausa
  o tempo. A voz termina junto com a leitura de hoje (se forem dois capítulos, segue
  para o segundo) e não há "Parar sozinho". A leitura do plano ganha "Ouvir" no pé,
  e o botão laranja passa a dizer "Concluir".
- Com mais de um capítulo no dia, o cartão mostra o trecho todo ("Gênesis 42 a 45") e
  embaixo "Ouvindo agora, Gênesis 43"; "Capítulos de hoje" mostra cada um (ouvido com
  check, o de agora em laranja) e tocar num deles vai para ele. Muitos capítulos: a
  fila rola para o lado. Dois livros: "Gênesis 50 a Êxodo 2", com o livro no botão. A
  linha do tempo é a do capítulo que está tocando. Com um capítulo só, essa parte
  também aparece, como "Capítulo de hoje", para a pessoa saber que é só um.
- A voz passa sozinha de um capítulo para o outro, sem a pessoa tocar em nada, até o
  último da leitura de hoje (conferir num celular de verdade com a tela apagada). No fim ela para,
  todos ficam com check e a tela diz "Você ouviu toda a leitura de hoje.", com "Ouvir
  de novo"; "Concluir a leitura" marca os capítulos e leva ao próximo passo.
- Ao sair da tela de ouvir, a voz continua e uma faixa preta fica acima do rodapé;
  tocar nela volta para a tela de ouvir. Na tela de leitura a faixa não aparece.
- Parar antes do fim, na leitura do plano (decidido): com mais de um capítulo no
  dia, o fim de cada capítulo mostra "Capítulos de hoje" ("1 de 4") e o botão laranja
  "Ir para Gênesis 43"; no pé, o botão da direita diz "Parar aqui" (branco) enquanto
  faltam capítulos e vira "Concluir" (laranja) no último.
- "Parar aqui" abre "Até onde você leu?": os capítulos do dia, já marcado até o último
  que a pessoa terminou; ela toca no certo e a folha diz "Da próxima vez, Gênesis 43."
  "Concluir a leitura de hoje" deixa o passo feito (como já é hoje, `closesReadingDay`)
  e segue para o próximo passo. "Continuar mais tarde" ("Volte ainda hoje e siga de onde parou.") não fecha o passo e guarda o
  lugar. Sem nenhum capítulo terminado, só aparece "Continuar mais tarde".
- Com um capítulo só: no fim do texto, "Concluir" fecha direto; antes do fim, pergunta
  "Você leu até o fim?". A mesma folha vale para "Concluir a leitura" na tela de ouvir
  quando a voz ainda não terminou. Na montagem: guardar o versículo onde a pessoa
  parou. Lendo com o grupo, o que ficou para depois se reparte pelos dias que restam e
  a data do grupo continua a mesma (já é assim hoje, `groupDailyPlan`).

## Para os passos do plano (partes 9 a 12, decididas)

- Dois tempos sempre à vista, os dois contando para trás e juntos: o do plano no
  alto, com o aro do dia, e o do que a pessoa faz agora no cartão preto (cada
  etapa da oração, o estudo, a reflexão). Na leitura, ele fica embaixo do
  capítulo. Pausar um pausa os dois.
- No último passo os dois são iguais: aparece só o do plano.
- Quando o tempo da etapa acaba, ela não muda sozinha: o lugar do número diz
  "Fique o quanto quiser" e o tempo do plano continua.

- Os passos e a ordem são os da pessoa. Em toda tela, "Passo N de M", o aro, a
  lista e o botão do próximo passo saem da ordem dela, só com os passos ligados
  naquele dia.
- Fim da oração: aro com os minutos do dia até ali, "Você orou por N pedidos"
  (some sem pedidos), a lista com o próximo marcado "agora" e a bênção. O botão
  vai para o próximo passo ainda não feito. Se a oração é o último (ou o único),
  ficam só o aro e a bênção, com "Terminar o dia".

- Dia concluído (fechado): embaixo da frase, um cartão branco com a
  roda da Bíblia, a mesma da tela Hoje (a porcentagem no meio, "51 capítulos
  lidos", "1 deles hoje"; toca e abre Sua Bíblia), a barra do livro e a leitura
  de amanhã. Num dia sem leitura, "deles hoje" some. A roda fica só nestas duas
  telas. Os botões do rodapé ficam fixos embaixo; o resto rola.
- O resumo do dia (fechado): uma linha no Dia concluído, "O resumo do seu dia",
  que abre uma página; o comentário só é escrito quando a pessoa toca. Ele é curto,
  sobre o que a pessoa anotou e marcou na Bíblia no dia, com um versículo, e
  embaixo as anotações (da leitura e da reflexão) e os versículos marcados.
  Pedidos de oração não entram, nem o que é escrito durante a oração. Regras:
  Premium, com a autorização da escrita assistida e dentro do limite do mês; uma
  vez por dia. Nunca fala em nome de Deus. Dia sem anotação nem marcação: a
  linha some. "Guardar" leva para a Biblioteca: decidir o lugar quando formos
  mexer nela.
- Enviar o meu dia: a mesma tela do Enviar do versículo, sem a
  opção de texto. Cor (laranja, areia, preto), Retrato/Quadrado/Story e "O que
  aparece na imagem": Minha frase, Meus tempos, Onde estou na Bíblia, Meu nome.
  Só com a frase, ela ocupa a imagem. Sem frase no dia, a opção some. O que está desligado
  não aparece em lugar nenhum da imagem. Salvar
  imagem e Enviar (lista do próprio celular). Hoje é `DayShareScreen.jsx` +
  `src/routine/dayCompleteImage.js`.
- Reflexão no fim de um livro: uma só com a do dia, com o aviso logo na
  abertura. Ordem: abertura; o livro em resumo; "O que você guardou"; as
  perguntas, uma por vez, cada uma com o campo para responder e um versículo
  "Para lembrar"; e a frase. A abertura tem um cartão preto só, com os números
  do livro e o caminho da reflexão no mesmo desenho do caminho do Meu Plano
  (feito com check, a parte de agora em laranja, as outras vazias); tocar numa
  parte abre nela. Some o que não existe (sem anotações nem marcações, o caminho
  vai do resumo às perguntas).
- Para os 66 livros, em pt e en, falta escrever: o resumo em poucas partes (hoje
  `contextSections` é longo), as perguntas em linguagem mais simples (hoje
  `reflectionQuestions`) e o versículo de cada pergunta.
- No computador (decidido): com o menu lateral. À esquerda, o
  cartão preto, as etapas num cartão branco logo abaixo (feita, agora, as outras) e
  o botão laranja; o que a pessoa faz fica à direita. Na oração, "Se ajudar, comece
  assim" fica embaixo da folha de escrever. Na Súplica, os
  pedidos viram cartões ao lado, e só esse lado rola. No fim, o dia fica à esquerda
  e a bênção, grande, à direita. A página de pedidos aberta pela Hoje usa o mesmo
  desenho do lado direito, com o menu.
- Dia concluído no computador: à esquerda, o cartão preto do dia e
  "Voltar para Hoje"; à direita, a frase, a linha do resumo e a roda da Bíblia ao
  lado do livro. O resumo abre com o comentário à esquerda e o que a pessoa anotou e
  marcou à direita. "Enviar o meu dia" tem a imagem à esquerda e as escolhas à
  direita; como o computador não tem a lista do celular, os botões são "Copiar
  imagem" e "Salvar imagem".
- Estudo no computador: as três partes (Ler, Entender, Responder) ficam no cartão
  branco à esquerda. O trecho aparece em duas colunas quando cabe inteiro; se for maior, uma
  coluna só, que rola. Reflexão: a pergunta no cartão preto, a folha
  ao lado e "O que você marcou" embaixo dela (some sem marcação); a frase de hoje é escrita em
  letra grande. Folha livre, reflexão antes da leitura e fim de um livro seguem a
  mesma divisão.

## Para a montagem dos pedidos de oração (parte 13, fechada)

- Uma lista só, "Para orar hoje": a mesma na Súplica, na página de pedidos e no
  aviso da tela Hoje. "Orei" em um lugar vale nos outros.
- Como a lista do dia se forma (proposta): primeiro os marcados com "Orar todos
  os dias", depois os que têm mais tempo sem oração, meus e do grupo, até 4. Se
  renova a cada dia. "Orar todos os dias" é novo e precisa ser guardado na conta.
- É uma página só. Dentro do plano ela aparece na Súplica, embaixo do cartão da
  etapa, com "Terminar a oração" fixo no pé. Aberta pela tela Hoje, é a mesma
  página sem o alto do passo e sem o cartão, com o título "Pedidos de oração".
- Na Súplica, abrir um pedido, escrever ou ver os respondidos não sai do passo:
  os dois tempos continuam. O cabeçalho, o cartão da Súplica e o botão do pé
  ficam parados; só os pedidos rolam.
- Do grupo, só quantas pessoas oraram, nunca quem.

## Primeiro contato (parte 26, cadastro decidido; montar o plano mostrado, sem resposta ainda)

- Números e pesquisa: `docs/ideias-de-crescimento.md`, "Site e primeiro contato".
- **Regra dada por quem cuida do app: não inventar tela.** A pessoa precisa ter a experiência do app de verdade. A única
  tela nova é a primeira, com os seis cards; todas as outras são cópias exatas das telas já fechadas, na mesma ordem do
  app, trocando só o texto, o tempo e para onde cada toque leva.
- Caminho: 1. seis cards ("O que você busca em Deus hoje?"); 2. Meu Plano já pronto, 5 minutos (Oração 2, Leitura 1,
  Reflexão 2); Oração nas quatro etapas e a bênção; Leitura (com o versículo e o Entender); Reflexão e a frase; Dia
  concluído. Saiu a frase "Sem baixar nada e sem criar conta" e saiu a opção de montar o aro.
- Passagens (NVT, cerca de 1 minuto) e os dias seguintes: Paz, Salmos 23 (Salmos 27, Filipenses 4); Coragem, Josué 1:5-9
  (Salmos 46, Isaías 41); Gratidão, Salmos 100 (Salmos 103, Lucas 17:11-19); Esperança, Lamentações 3:21-26 (Salmos 130,
  Romanos 8:18-30); Direção, Salmos 25:4-10 (Provérbios 3, Tiago 1); Perdão, Salmos 32:1-7 (Lucas 15, Salmos 103). Os dias
  seguintes são sugestão. Cada uma precisa das suas perguntas, escritas uma vez só. Só a Paz está desenhada até o fim.
- Dia concluído: a mesma tela da parte 12, com a roda da Bíblia. O gancho no lugar da barra do livro: "Continue a sua
  leitura. Escolha o que ler, em quanto tempo e em que dias. O app monta o plano com você."; botão "Montar o meu plano".
- **Montar o plano antes da conta (pedido em 2027-01-02):** depois do dia concluído, cópias das telas já fechadas: três das
  cinco perguntas de Minha leitura (o que ler, em quanto tempo, em que dias) e, no fim, Montar o seu plano já pronto, com
  "Salvar o meu plano", que leva ao cadastro. Ficam fora "E o que você já leu?" (a pessoa está começando) e a ordem (vale
  "Como na Bíblia"; muda depois, em Minha leitura).
- No plano pronto, oração e reflexão mantêm os 2 minutos do primeiro dia. Amostra: a Bíblia toda em 1 ano, 22 min de
  segunda a sábado (19 com o domingo), 26 min por dia ao todo, 24 no sábado, 2 h 34 por semana; amanhã, Gênesis 1 a 3.
- Combinar ao montar: quem fecha as perguntas volta ao dia concluído; falta decidir se dá para seguir com o plano do tema
  (os próximos dias que aparecem no Meu Plano) sem montar outro.
- Na roda, o livro da leitura atual aparece com pelo menos um terço da fatia, para o primeiro capítulo não sumir.
- **O presente (pedido em 2027-01-02, decidida: tela preta com selo):** tela chamativa que diz que a pessoa ganhou
  3 dias de Plano Premium. Fica entre "Salvar o meu plano" e o cadastro (sugestão minha, para o presente ser o motivo de
  criar a conta). Em letras menores: "Depois desses 3 dias, se preferir, você segue lendo no Plano Básico, sem custo."
  Decidida a tela preta com a lista do que ganha (textos da tela do Premium). A medalha saiu: no lugar, um selo.
  Selo decidido: redondo recortado, com "Plano Premium • 3 dias" escrito em volta e o 3 no centro.
- Os 3 dias começam a contar quando a conta é criada. Dentro do app do iPhone o presente não existe hoje (regra da Apple,
  ver `trialOffered` em `src/billing/trialStore.js`): lá o plano pronto leva direto ao cadastro. No site e no Android, vale.
- **A palavra "grátis" não é usada em nenhum momento** (2027-01-02), nem como oferta: vale também para os textos do teste
  que já estão no app ("3 dias grátis", `trial.*`, `onb.trial*`), a trocar na montagem. Use "presente", "sem custo".
- **Os 6 temas desenhados até o fim (2027-01-02).** As mesmas telas do Paz; mudam a leitura, o "Entender" (o do app, em
  `public/bible-context`), as perguntas e a frase. A oração é a mesma nos 6: no protótipo, nos outros 5 temas, "Começar"
  vai direto para "Oração feita". A frase é só exemplo: quem escreve é a pessoa.

  | Tema | Leitura (NVT) | Pergunta 1 | Pergunta 2 (texto proposto, sem tela) | Frase de exemplo |
  |---|---|---|---|---|
  | Paz | Salmos 23 | Davi passa pelo vale e diz que Deus está ao lado dele. Onde você precisa se lembrar disso hoje? | O que tira a sua paz nestes dias? | Deus está ao meu lado no vale. |
  | Coragem | Josué 1:5-9 | Deus promete estar com Josué por onde ele andar. Que passo pede coragem de você agora? | O que muda quando você lembra que não vai sem companhia? | Deus vai comigo aonde eu for. |
  | Gratidão | Salmos 100 | O salmo agradece porque o Senhor é bom e o seu amor dura para sempre. O que você quer agradecer hoje? | Quem você pode agradecer hoje também? | O amor de Deus dura sempre. |
  | Esperança | Lamentações 3:21-26 | No meio da dor, o autor escolhe se lembrar da fidelidade de Deus. Do que você quer se lembrar hoje? | O que você está esperando de Deus? | Deus é fiel, hoje também. |
  | Direção | Salmos 25:4-10 | Davi não pede só uma resposta. Ele pede que Deus ensine o caminho. Em que decisão você precisa da direção dele? | O que você já sabe que é o próximo passo certo? | Deus me ensina o caminho. |
  | Perdão | Salmos 32:1-7 | Davi parou de esconder e contou tudo a Deus. O que você quer entregar a ele hoje? | Existe alguém que você também precisa perdoar? | Posso contar tudo a Deus. |
- O **Dia concluído** é o mesmo desenho nos 6 temas (pedido da pessoa: "manter o mesmo layout e design, só mudar as
  informações"). Paz e Gratidão são capítulos inteiros: "0,1%" e "1 capítulo lido / O seu primeiro". Nos trechos, a conta é por
  versículo: "0,02%" e "5 versículos lidos / Os seus primeiros" (5 em Coragem, 6 em Esperança, 7 em Direção e Perdão).
- **Nada de IA no primeiro contato (decidido em 2027-01-02).** "Não pode ter uso de IA nesse teste": as perguntas são guiadas e
  já escolhidas, só para a pessoa ter uma ideia. Na leitura, logo abaixo do versículo marcado, há **um botão preto com uma
  pergunta pronta**; ele abre "Entender" com a **resposta já escrita**, igual para todos, a frase "No app, você toca em qualquer
  versículo e pergunta com as suas palavras." e "Voltar à leitura". Não existe campo para escrever pergunta: no fim do
  "Entender" e ao tocar no versículo, o botão preto é a mesma pergunta pronta ("Veja a resposta."). Ao tocar em outro versículo,
  esse botão não aparece.

  | Tema | Versículo | Pergunta pronta |
  |---|---|---|
  | Paz | Salmos 23:4 | O que é o vale escuro? |
  | Coragem | Josué 1:6 | Por que Deus repete "seja forte"? |
  | Gratidão | Salmos 100:4 | Que portas e pátios são esses? |
  | Esperança | Lamentações 3:24 | O que quer dizer "minha porção"? |
  | Direção | Salmos 25:4 | Como Deus mostra o caminho? |
  | Perdão | Salmos 32:1 | O que é "pecado coberto"? |

  Na montagem, a mesma regra vale para o resto do caminho sem conta: "Outra pergunta" (Reflexão) troca por uma pergunta já
  escrita; "O resumo do seu dia" só junta o que a pessoa marcou e escreveu, sem gerar texto; o áudio usa a gravação ou a voz do
  aparelho; o microfone usa o ditado do aparelho ou não aparece.
- **Cadastro: decidida a B** (2027-01-02), três perguntas na moldura de Minha leitura: nome; e-mail e senha; autorização.
  Depois, "Abra o seu e-mail". A página única (A) e a tela atual saíram do desenho.
- **Baixar o app (decidido em 2027-01-02):** aparece quando a pessoa ativa a conta pelo link do e-mail e está no navegador.
  "O seu plano já está no app", com a tela Meu Plano de verdade dentro de um celular. O botão é o **selo oficial** da loja
  do aparelho (Google Play no Android, App Store no iPhone), sem mudar cor nem desenho, como as lojas pedem; embaixo,
  "Continuar no navegador". Quem já está no app não vê essa tela: vai direto para o plano. Selos em português e inglês:
  `play.google.com/intl/en_us/badges/` e `tools.applemediaservices.com/api/badges/`. O site ainda usa selos próprios.
- No cadastro, todas as caixas nascem desmarcadas (o desenho mostra as obrigatórias já tocadas). Ficam separadas: 18
  anos, termos e privacidade, dados sobre a fé; opcionais: novidades por e-mail e contato da divulgação (o canal se
  escolhe ao marcar). Proposta a confirmar: a autorização da escrita assistida sai do cadastro e aparece na primeira vez
  que a pessoa usar a função. A caixa de campanha continua, só para quem chega por anúncio. Os textos curtos novos das
  autorizações precisam ser conferidos com a política de privacidade antes de montar.
- Google e Apple estão desligados no servidor; o cadastro é só com e-mail e senha.
- Falta desenhar: baixar o app depois da conta, as mensagens de erro do cadastro, a tela de entrar e quando o Premium
  aparece. Falta decidir o que o resumo do dia mostra nesse primeiro dia.
- A conta só no fim muda a regra de 2026-09-07 ("ninguém lê sem conta"): vale só para este primeiro dia, se aprovado.
- Contas da amostra (NVT, 685.331 palavras, 100 por minuto, todos os dias a partir de 2/1/2027): 10 min, nov. 2028;
  15, abr. 2028; 20, dez. 2027; 30, ago. 2027. Salmo 23 tem 105 palavras: 1 minuto.

## Página do site (parte 27, opção D mostrada, sem resposta ainda)

- Pedidos da pessoa (2027-01-02): o site precisa ser informativo; usar o app fica numa **página de teste** separada; a opção C
  saiu por ser "muito poluído e muito grande" (mas ela gostou de ver as telas do app); estudar sites de outros apps, pensar
  em busca do Google e em segurar a pessoa até assinar ou começar os 3 dias; nunca usar "grátis"; fugir do óbvio; animação
  pode; versões de celular e de computador.
- **O site que funciona** (animado, serve para os dois tamanhos): https://claude.ai/artifact/9n91PEok4mTsPVsQtMs7QK . Nas duas
  páginas de desenho a parte 27 mostra a imagem dele; tocar abre o que funciona.
- **Ideia central**: a estante do app que se enche. A pessoa diz quantos minutos tem por dia e os livros são concluídos um a um
  (cerca de 4 segundos), até onde ela chega em meio ano naquele ritmo. Decidido pela pessoa (2027-01-02): **uma prateleira só**;
  **os mesmos desenhos da Minha estante** (completos com a lombada colorida, pelo menos um tortinho, o que está sendo lido em
  pontilhado laranja com o pêssego subindo, os que faltam em pontilhado e **com o nome**); **só alguns livros, misturando Antigo
  e Novo Testamento** (10 no celular, 25 no computador), tudo cabendo na tela; **sem a linha "Julho, 19 de 66 livros"** e sem
  botões embaixo. Mexer nos minutos muda quantos livros ficam completos. A data final usa as palavras reais da NVT e 100
  palavras por minuto. Para quem pede menos movimento, ela já aparece pronta.
- **Logo abaixo da abertura, a primeira tela é o Hoje** com o card do plano inteiro à vista, e o título fala do dia e do
  progresso ("Você abre o app e já sabe o que fazer hoje e o quanto já avançou"); depois Oração, Leitura, Reflexão e
  Dia concluído.
- **Só no site** ("só no site. não mude nada no app"): a Minha estante do app (parte 5) continua como foi aprovada.
- **Ordem**: abertura com a estante; um dia no app (Hoje, oração, leitura, reflexão, dia concluído, com a
  tela trocando); "Não entendeu? Toque no versículo e pergunte." com três respostas prontas da parte 26; seis telas do Premium
  que passam para o lado; os 3 dias em linha do tempo com Básico x Premium; sete perguntas (a última mostra o plano mês a mês); fim com lojas e computador.
- **Botões**: "Montar o meu plano" abre as perguntas do plano (Chegada-monta-oque) e segue para o presente e o cadastro;
  "Experimentar" abre os 6 cards. No celular, "Montar o meu plano" fica fixo embaixo depois da abertura.
- **Para a pessoa voltar**: "Mandar no WhatsApp" leva o plano dela com um link que reabre o site no mesmo ritmo
  (`?min=20`); o site lembra os minutos escolhidos no aparelho.
- Altura no celular: cerca de 6.870 px (a C tinha 11.190 e o site no ar tem 12.180). No computador: 5.350.
- Falta desenhar: o formulário de contato aberto, a versão em inglês e as páginas de busca (abaixo).
- **Ao montar**: título e data calculados no dia; a abertura precisa vir pronta no HTML (não esperar o script); "Contato"
  continua abrindo o formulário em `/#contato`, que é o link de suporte das lojas; o site só descreve o que já estiver no app,
  então vai ao ar junto com as telas novas; Google e Apple não podem ser a única forma de entrar, porque o login do Google é
  recusado dentro do Instagram e do Facebook; no app do iPhone os 3 dias não são oferecidos.
