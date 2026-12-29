# App de iPhone — passos no Xcode e nos painéis

Passo a passo para pôr o app de iPhone do Jesus' Corner para funcionar de
novo (pendência SH4 de `docs/pendencias-da-varredura.md`). Escrito em
2026-12-09.

## O que já foi feito no código

O app de iPhone carrega o site embutido no próprio aparelho. Antes, toda
chamada ao servidor (`/api/...`) ia para o próprio iPhone, onde não existe
servidor, e por isso assinatura, IA e o resto falhavam. Agora:

- **Endereço da API** (`src/lib/apiUrl.js`): no app de iPhone, as chamadas
  vão para `https://app.jesuscorner.app/api/...`. Na web nada muda: o site
  continua chamando `/api` no próprio domínio.
- **Permissão de acesso (CORS)** (`middleware.js`, na raiz): o servidor
  passa a aceitar chamadas vindas do app (`capacitor://localhost`). Só dessa
  origem; nada muda para o site, os webhooks e as tarefas agendadas.
- **Compra pela App Store**: o plugin `ios/App/App/StoreKitPlugin.swift` já
  existia. Foi criado `ios/App/App/MainViewController.swift`, que registra o
  plugin quando o app abre. Falta pôr os dois arquivos no projeto do Xcode
  (passo 3) e trocar a tela principal (passo 4).
- **Entrar com Google/Apple**: no app de iPhone esses botões ficam
  escondidos (veja o passo 7). Entrar com e-mail e senha funciona.
- **Restaurar compras, termos e renovação** (9/12/2026): a tela de
  assinatura do app de iPhone tem o botão "Restaurar compras", os links de
  Termos de uso e Política de privacidade e o aviso de que a assinatura
  renova sozinha. O código de convite fica escondido no iPhone.
- **Lembretes** (9/12/2026): no app de iPhone o lembrete de leitura vira
  notificação local do aparelho (plugin `@capacitor/local-notifications`,
  já incluído no `Package.swift` pelo `npx cap sync ios`). O iPhone pede a
  permissão na tela do lembrete do questionário ou ao ligar em Perfil.

- **Cena da janela** (11/12/2026): o Xcode novo exige o modelo de cenas
  (UIScene); sem ele o app fecha ao abrir com "UIScene life cycle is
  required for apps built with this SDK". O `Info.plist` ganhou
  `UIApplicationSceneManifest`, que abre o `Main.storyboard`, e o
  `AppDelegate.swift` ganhou a classe `SceneDelegate` (no mesmo arquivo, para
  não precisar adicioná-lo ao alvo à mão).

- **Topo da tela** (11/12/2026): o app ocupava a tela inteira e o cabeçalho
  ficava embaixo da barra de status e da Dynamic Island, onde o toque não
  chega ao app. Agora `capacitor.config.json` tem `ios.contentInset:
  "always"` (o conteúdo começa abaixo da barra de status, sem mudar o CSS
  nem o site) e `ios.backgroundColor` na cor de fundo do app; o `Info.plist`
  fixa o modo claro (`UIUserInterfaceStyle: Light`), porque o app não tem
  tema escuro e, no modo escuro do iPhone, o texto da barra de status ficaria
  branco sobre o fundo claro. Depois de mudar o `capacitor.config.json`,
  rode `npx cap sync ios`.

Os dois arquivos Swift **nunca foram compilados**: não havia Mac onde foram
escritos. Se o Xcode apontar erro neles, veja "Se der errado" em cada passo.

## Antes de começar: publicar o servidor

O app de iPhone usa o servidor de produção. Então o código novo
(principalmente o `middleware.js`) precisa estar publicado na Vercel
**antes** de testar o app.

1. Publique a versão nova na Vercel (o deploy de produção normal).
2. No Terminal do Mac, confira se o servidor já aceita o app:

   ```sh
   curl -i -X OPTIONS https://app.jesuscorner.app/api/geo \
     -H "Origin: capacitor://localhost" \
     -H "Access-Control-Request-Method: POST" \
     -H "Access-Control-Request-Headers: authorization,content-type"
   ```

   A resposta deve começar com `HTTP/2 204` e trazer a linha
   `access-control-allow-origin: capacitor://localhost`.

**Se der errado:** se vier `405` ou a linha `access-control-allow-origin`
não aparecer, o `middleware.js` não está no ar. Confira se o deploy de
produção terminou e se é o deploy mais recente. Na Vercel, abra o deploy e
veja se aparece "Middleware" na lista de funções.

## Passo 1 — Gerar o site e copiar para o projeto iOS

No Terminal, dentro da pasta do projeto:

```sh
npm install
npm run build
npx cap sync ios
```

O `npm run build` gera o site na pasta `dist`. O `npx cap sync ios` copia
esse site para dentro do projeto do Xcode (`ios/App/App/public`) e atualiza
as dependências do Capacitor.

**Se der errado:**
- `npm run build` falhou: confira se o arquivo `.env` existe e tem
  `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (veja `.env.example`).
  Sem eles o site não abre.
- `npx cap sync ios` reclamou de "webDir" ou "dist": rode `npm run build`
  de novo e veja se a pasta `dist` foi criada.
- Toda vez que mudar algo no site, repita os três comandos antes de rodar
  o app no Xcode. Senão o iPhone mostra a versão antiga.

## Passo 2 — Abrir no Xcode

```sh
npx cap open ios
```

Isso abre `ios/App/App.xcodeproj`. O projeto usa o Swift Package Manager,
então não existe arquivo `.xcworkspace`: abra sempre o `.xcodeproj`. Na
primeira vez, espere o Xcode baixar o pacote do Capacitor. O andamento
aparece no topo da janela.

**Se der errado:**
- Erro "Missing package product 'Capacitor'" ou o download não termina:
  menu **File → Packages → Reset Package Caches**, depois
  **File → Packages → Resolve Package Versions**.
- O comando não abre o Xcode: abra o Xcode e use **File → Open…** na pasta
  `ios/App`, arquivo `App.xcodeproj`.

## Passo 3 — Pôr os dois arquivos Swift no alvo App

**Já feito no projeto.** `StoreKitPlugin.swift`, `MainViewController.swift` e
`AppInfoPlugin.swift` estão no `project.pbxproj`. Só siga este passo se o
Xcode não mostrar algum deles, ou mostrar em vermelho.

1. Na coluna da esquerda (Project navigator), clique com o botão direito na
   pasta amarela **App** (a de dentro, onde está o `AppDelegate.swift`).
2. Escolha **Add Files to "App"…**.
3. Selecione `StoreKitPlugin.swift` e `MainViewController.swift` (segure
   Command para escolher os dois).
4. Na janela de opções:
   - **desmarque** "Copy items if needed" (os arquivos já estão no lugar
     certo);
   - em "Add to targets", **marque App**.
5. Clique em **Add**.

**Se der errado:**
- Para conferir, clique em cada arquivo e abra o painel da direita (File
  inspector). Em **Target Membership**, **App** precisa estar marcado.
- Se os arquivos aparecerem em vermelho, o Xcode não achou o arquivo no
  disco. Apague a referência (botão direito → Delete → **Remove
  Reference**, nunca "Move to Trash") e repita o passo, escolhendo os
  arquivos dentro de `ios/App/App`.
- Se aparecerem duas cópias de um arquivo, remova a referência repetida
  (de novo, **Remove Reference**).
- Erro de compilação dentro do `StoreKitPlugin.swift`: anote a mensagem.
  Normalmente é alguma mudança na API do StoreKit ou do Capacitor. A
  correção é pequena, mas precisa ser feita no código.

## Passo 4 — Trocar a tela principal no Main.storyboard

1. Abra `App → Base.lproj → Main.storyboard`.
2. Na lista de elementos (à esquerda do desenho), clique em **Bridge View
   Controller**.
3. No painel da direita, abra o **Identity inspector** (o ícone de cartão
   de identidade).
4. Em **Custom Class**:
   - **Class:** apague `CAPBridgeViewController` e escreva
     `MainViewController`;
   - **Module:** deixe `App`, ou marque **Inherit Module From Target**.
5. Salve (Command + S).

**Se der errado:**
- Se o app abrir com a tela preta ou fechar sozinho logo no começo,
  procure no console do Xcode a mensagem "Unknown class
  MainViewController in Interface Builder file". Ela quer dizer que o
  Module está errado ou que o arquivo não entrou no alvo App (volte ao
  passo 3).
- Para conferir se o plugin foi registrado: rode o app, abra no Mac o
  **Safari → Desenvolver** (ative o menu em Safari → Ajustes → Avançado),
  escolha o iPhone ou simulador e a página `localhost`. No Console,
  digite:

  ```js
  Capacitor.isPluginAvailable('StoreKitPlugin')
  ```

  A resposta deve ser `true`. Se der `false`, refaça os passos 3 e 4.

## Passo 5 — Ligar a capacidade In-App Purchase

1. Clique no projeto **App** (ícone azul, no topo da coluna da esquerda) e
   escolha o alvo **App**.
2. Aba **Signing & Capabilities**:
   - **Team:** a conta de desenvolvedor da Apple;
   - **Bundle Identifier:** `com.jesuscorner.app` (o mesmo de
     `capacitor.config.json` e do servidor).
3. Clique em **+ Capability** e escolha **In-App Purchase**.

**Se der errado:**
- Erro de assinatura ("No profile", "Failed to register bundle
  identifier"): confira se o Team está certo e se o App ID
  `com.jesuscorner.app` existe em developer.apple.com → Certificates,
  Identifiers & Profiles, com In-App Purchase ligado.
- Se o Bundle Identifier for outro, o servidor recusa a compra: ele espera
  exatamente `com.jesuscorner.app` (`api/_lib/apple.js`).

## Passo 6 — Produtos e compra de teste (sandbox)

### Produtos no App Store Connect

Em App Store Connect → o app → **Monetization → Subscriptions**, num mesmo
grupo de assinaturas, os produtos precisam ter **exatamente** estes IDs (os
de `src/billing/storeTiers.js`):

| Plano   | Product ID                            | Preço (Brasil / EUA) |
| ------- | ------------------------------------- | -------------------- |
| Mensal  | `com.jesuscorner.app.premium.monthly` | R$29,90 / US$7,99    |
| Anual   | `com.jesuscorner.app.premium.annual`  | R$299,90 / US$79,99  |

Se a tabela de preços da Apple não tiver o valor exato, escolha o mais
próximo e avise para atualizar `appleBrl`/`appleUsd` em `storeTiers.js`.
Isso não muda a cobrança, só o valor que o painel administrativo usa nas
contas.

Confira também:
- **Business → Agreements**: o contrato "Paid Apps" assinado e com dados
  bancários e fiscais preenchidos. Sem isso, a Apple não devolve produto
  nenhum.
- Cada produto com nome de exibição, descrição e preço preenchidos (status
  pelo menos "Ready to Submit").

### Avisos da Apple para o servidor

Em App Store Connect → o app → **App Information → App Store Server
Notifications**, preencha as duas URLs (Production e Sandbox) com
`https://app.jesuscorner.app/api/apple-server-notifications`, versão 2. É
por elas que o servidor fica sabendo de renovação, cancelamento e
reembolso.

### Compra de teste

1. Crie uma conta de teste: App Store Connect → **Users and Access →
   Sandbox → Test Accounts** (um e-mail que não seja Apple ID de verdade).
2. Teste num **iPhone de verdade** ligado ao Mac por cabo. No simulador,
   a compra usa um ambiente local do Xcode que o servidor não reconhece.
3. No iPhone: **Ajustes → App Store → Conta Sandbox** (aparece depois de
   rodar o app pelo Xcode uma vez) e entre com a conta de teste.
4. No Xcode, escolha o iPhone no topo e clique em ▶ (Run).
5. No app, entre com uma conta do Jesus' Corner (e-mail e senha), abra a
   tela do Premium e confira se os preços aparecem. Assine o mensal.
6. Depois de confirmar na janela da Apple, o app recarrega e a conta deve
   aparecer como Premium.

**Se der errado:**
- **Os preços não aparecem** (ou aparecem os valores fixos do site): a
  Apple não devolveu os produtos. Confira os Product IDs (uma letra
  diferente já basta para falhar), o contrato Paid Apps e o Bundle
  Identifier. Produto recém-criado pode levar algumas horas para aparecer
  no sandbox.
- **Ao tocar em assinar, aparece erro na hora, sem abrir a janela da
  Apple**: veja no Safari → Desenvolver → Console. A mensagem
  `"StoreKitPlugin" plugin is not implemented on ios` quer dizer que o
  plugin não foi registrado. Refaça os passos 3 e 4.
- **A compra passa na Apple, mas o app mostra erro ao confirmar**: o
  problema está na verificação do servidor. Na Vercel, abra **Logs** e
  filtre por `/api/verify-apple-purchase`:
  - `apple_root_certs_missing` ou `apple_app_apple_id_missing`: falta
    variável (passo 8);
  - `verification_failed`: chave da Apple errada ou de outro app (passo
    8);
  - `unauthorized`: o app não mandou a sessão. Saia e entre de novo;
  - `account_mismatch`: a compra foi feita com outra conta do Jesus'
    Corner no mesmo aparelho.
- **Nenhuma chamada ao servidor funciona** (IA, assinatura, idioma): no
  Safari → Desenvolver → Console, procure "Origin capacitor://localhost is
  not allowed". Se aparecer, o `middleware.js` não está no ar (volte a
  "Antes de começar").
- A compra não foi concluída mas ficou cobrada no sandbox: não tem
  problema. O app só confirma a transação para a Apple depois que o
  servidor aceita, e a Apple entrega a transação de novo.

## Passo 7 — Endereços de retorno no Supabase

**Hoje não é preciso incluir nada novo.** Como ficou:

- **Confirmação de e-mail do cadastro:** o link abre no Safari e confirma a
  conta no site (`https://app.jesuscorner.app`). Depois a pessoa volta ao
  app e entra com e-mail e senha. Confira só se, no Supabase, em
  **Authentication → URL Configuration**, o **Site URL** é
  `https://app.jesuscorner.app`.
- **Esqueci a senha:** o app pede o código de 6 dígitos que chega por
  e-mail. Funciona dentro do app, sem endereço de retorno.
- **Entrar com Google/Apple:** escondido no app de iPhone. A volta do
  login cairia em `capacitor://localhost`, que o Safari não consegue
  devolver ao app. Não adianta incluir `capacitor://localhost` nas
  Redirect URLs.

**Para ligar Google/Apple no app no futuro**, é preciso um trabalho próprio:
um esquema de link do app (por exemplo `com.jesuscorner.app://login`) no
Info.plist, esse endereço nas **Redirect URLs** do Supabase, os plugins
`@capacitor/browser` e `@capacitor/app` para abrir o login e receber a
volta, e o fluxo PKCE do Supabase (`exchangeCodeForSession`). Outra opção é
o "Entrar com a Apple" nativo (`signInWithIdToken`). Pela regra da Apple,
se o app oferecer Google, precisa oferecer Apple também.

**Se der errado:** se a pessoa confirmar o e-mail e cair numa página de
erro, confira o Site URL acima e, em **Redirect URLs**, se
`https://app.jesuscorner.app/**` está na lista.

## Passo 8 — Variáveis da Apple na Vercel

Na Vercel → o projeto → **Settings → Environment Variables**, ambiente
**Production**, precisam existir (detalhes em `.env.example` e
`api/_lib/apple.js`):

| Variável                  | O que é                                                        |
| ------------------------- | -------------------------------------------------------------- |
| `APPLE_PRIVATE_KEY`       | conteúdo do arquivo `.p8` da chave "In-App Purchase"           |
| `APPLE_KEY_ID`            | o Key ID dessa chave                                           |
| `APPLE_ISSUER_ID`         | o Issuer ID (mesma tela da chave)                              |
| `APPLE_APP_APPLE_ID`      | o "Apple ID" numérico do app (App Information)                 |
| `APPLE_ROOT_CERTS_BASE64` | opcional, pode ficar vazia: a G3 já vem no código (ver .env.example) |

A chave fica em App Store Connect → **Users and Access → Integrations →
In-App Purchase**. Depois de criar ou trocar uma variável, publique de
novo: a Vercel só lê variáveis novas num deploy novo.

**Se der errado:** os erros do passo 6 dizem qual variável falta. Se o
`APPLE_PRIVATE_KEY` foi colado com as quebras de linha trocadas por `\n`,
tudo bem, o servidor aceita os dois jeitos.

## Pontos de atenção para a revisão da Apple

- **Restaurar compras:** feito. Para testar: assine com a conta sandbox,
  apague o app, instale de novo pelo Xcode, entre com a mesma conta do
  Jesus' Corner e toque em "Restaurar compras" na tela de assinatura. O
  Premium deve voltar sem pedir pagamento.
- **Termos no App Store Connect:** além do link dentro do app, a Apple
  pede o link dos Termos de uso na descrição do app ou no campo "License
  Agreement" (App Information). Use https://jesuscorner.app/termos e,
  em "Privacy Policy URL", https://jesuscorner.app/privacidade.
- **Lembretes:** para testar, ligue o lembrete em Perfil para daqui a 2
  minutos, feche o app e espere a notificação. Se o iPhone não perguntar
  a permissão, confira em Ajustes → Jesus' Corner → Notificações.
- **Sem internet:** quem abre o app sem conexão vê "Sem conexão", com
  "Ler a Bíblia sem internet": os textos vão dentro do app. Essa leitura
  não marca progresso. Tudo que fala com o servidor (conta, plano,
  assinatura, áudio gravado) precisa de conexão.

## Áudio com a tela bloqueada

O `Info.plist` pede o modo de áudio em segundo plano
(`UIBackgroundModes` = `audio`) e o `AppDelegate.swift` escolhe o tipo de
som "playback", sem ativar a sessão ao abrir: quem ativa é o próprio
player, quando algo começa a tocar. No Xcode, confira em Signing &
Capabilities do alvo App: deve aparecer **Background Modes**, com "Audio,
AirPlay, and Picture in Picture" marcado.

Teste num iPhone de verdade (o simulador não serve para isto):

1. Toque uma música em outro app e abra o Jesus' Corner. A música
   **continua** até você tocar em ouvir.
2. Na leitura, toque em ouvir e bloqueie a tela. A voz continua, passa
   para o capítulo seguinte e os botões da tela bloqueada funcionam.
3. Repita com a chave lateral no silencioso: a voz continua saindo.
4. Entre no modo mãos-livres ("Prefiro só ouvir"), bloqueie a tela e deixe
   correr oração, leitura e reflexão. As passagens de uma etapa para a
   outra são faladas com a tela bloqueada.
5. Ouça um trecho, pare e dite uma anotação. O ditado escreve o que você
   fala, e depois dele a leitura em voz alta volta a sair pelo alto-falante.
6. Receba uma ligação durante a leitura: depois dela, dá para continuar.

Nota ao revisor (App Store Connect → App Review Information → Notes):

> The app uses the audio background mode to keep playing audible content
> while the screen is locked: recorded Bible chapters read aloud, and a
> hands-free mode that guides the user through prayer, Bible reading and
> reflection with spoken announcements and a chime between steps. To test:
> open a Bible chapter, tap the listen button and lock the screen; the
> narration continues and can be controlled from the lock screen. During the
> timed prayer step of the hands-free mode the app plays a very low sound,
> so that the timer and the next spoken announcement go on with the screen
> locked.

A Apple recusa o modo de áudio quando o app toca silêncio só para seguir
aberto (regra 2.5.4). No modo mãos-livres, durante a oração, o app toca um
som quase inaudível para o relógio da etapa não parar (`keepAwake`, em
`src/audio/playbackWatch.js`). É o ponto que pode gerar pergunta do
revisor, por isso a nota fala dele. Se um dia a oração tiver um som de
fundo suave e audível, troque a última frase da nota.

## Convite de amigo que abre no app

O link `https://app.jesuscorner.app/d/nome` abre direto no app de iPhone.
Três lados precisam concordar: o arquivo do site
(`public/.well-known/apple-app-site-association`, com o Team ID
`XC3ANC4HT4`), o domínio no app (`ios/App/App/App.entitlements`) e a conta
da Apple.

1. O site precisa estar publicado com o arquivo **antes** de instalar o
   build: a Apple o lê na instalação. Confira que
   https://app.jesuscorner.app/.well-known/apple-app-site-association abre
   um JSON, sem redirecionar.
2. No Xcode, alvo App → **Signing & Capabilities**: deve aparecer
   **Associated Domains** com `applinks:app.jesuscorner.app`. Com a
   assinatura automática, o Xcode liga essa capacidade na conta sozinho. Se
   aparecer erro de "provisioning profile", ligue à mão em
   developer.apple.com → Identifiers → com.jesuscorner.app → Associated
   Domains, e volte ao Xcode.
3. Teste no aparelho: mande o link para você mesmo por Mensagens ou Notas e
   toque nele, com o app aberto e com o app fechado. O app abre e pergunta
   se quer adicionar a pessoa. Digitar o endereço no Safari não abre o app:
   é assim em todo iPhone.
4. No navegador, a página do convite tem o botão "Abrir no app". Ele
   funciona a partir deste build; nos anteriores o app abre, mas não faz a
   pergunta.

## Idiomas e versão

- Os motivos das permissões (câmera, fotos, microfone, ditado) ficam em
  `pt-BR.lproj/InfoPlist.strings` e `en.lproj/InfoPlist.strings`. Para
  testar, troque o idioma do iPhone, reinstale o app e use o ditado.
- O Perfil mostra a versão e o build lidos do próprio app
  (`AppInfoPlugin.swift`). Confira se batem com os do Xcode.
