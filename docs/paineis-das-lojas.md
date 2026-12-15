# Painéis das lojas — o que preencher no Play Console e no App Store Connect

Respostas prontas para os formulários das duas lojas, tiradas do código do
app em 9/12/2026 (item 4 da lista antes de publicar). Os nomes dos campos
mudam de vez em quando nos painéis; se algum não bater, procure pelo
assunto. Nada aqui é parecer jurídico: o inventário de dados vem de
`docs/lgpd.md`, de `api/export-my-data.js` e da política de privacidade do
site (`jesus-corner-site/src/privacyContent.js`).

## 0. Antes de tudo: uma conta de teste para os revisores

As duas lojas pedem um login para a revisão, e o revisor precisa ver o
Premium (senão não acha metade do app).

1. Crie uma conta nova no app com um e-mail só para isso (ex.: um alias do
   seu e-mail) e uma senha forte. Confirme o e-mail.
2. No painel do admin, abra a pessoa e dê **cortesia de Premium sem prazo**
   (Admin → a pessoa → "Dar acesso grátis"). Assim o revisor vê tudo sem comprar.
3. Entre uma vez com ela, faça o questionário e marque um capítulo como
   lido, para a tela Hoje não ficar vazia.
4. Guarde o e-mail e a senha: vão nos dois painéis (seções 2.1 e 3.4).

A compra de verdade o revisor testa na conta de teste da própria loja
(sandbox da Apple, testador de licença do Google), não nesta.

## 1. Preços

| Plano | Brasil | Resto do mundo | Google Play | App Store |
| --- | --- | --- | --- | --- |
| Mensal | R$29,90 | US$7,99 | produto `premium_monthly`, plano base `premium-monthly` | `com.jesuscorner.app.premium.monthly` |
| Anual | R$299,90 | US$79,99 | produto `premium_annual`, plano base `premium-yearly` (período anual; o `premium-annual` antigo era mensal e foi desativado) | `com.jesuscorner.app.premium.annual` |

- **Google Play:** os dois produtos são novos (desde o PR #300, um produto
  por plano). Crie, ponha os preços, deixe **sem ofertas** e ative. O
  produto antigo `premium` pode ficar inativo.
- **App Store:** confira os dois produtos no mesmo grupo de assinaturas.
  Os preços acima são pontos de preço da tabela da Apple (escolhidos em
  12/12/2026) e valem igual no Google Play e no Stripe. Se um dia mudar o
  preço numa loja, mude nas outras e em `src/billing/storeTiers.js`.
- Os dois painéis aplicam os preços de outros países a partir do preço em
  dólar; confira só se nenhum país ficou com valor estranho.

## 2. Google Play Console

### 2.1 Acesso ao app (Política do app → Acesso ao app)

- "Todas ou algumas funcionalidades são restritas": **sim**.
- Instruções: "Entre com o e-mail e a senha abaixo (Entrar → com e-mail).
  A conta já tem o Premium liberado."
- Nome de usuário e senha: os da conta de teste (seção 0).

### 2.2 Anúncios

- O app tem anúncios? **Não.**

### 2.3 ID de publicidade

- O app usa o ID de publicidade? **Não.** (O manifest do Android só pede a
  permissão de notificações.)

### 2.4 Classificação do conteúdo (questionário IARC)

- Categoria: **Referência, notícias ou educação**.
- Violência, medo, sexualidade, palavrões, drogas, álcool, tabaco,
  jogos de azar, humor ofensivo: **não** em tudo.
- Os usuários podem interagir ou trocar conteúdo? **Sim** (grupos de
  leitura, sala do capítulo, pedidos de oração, amigos).
- O app compartilha a localização do usuário com outros? **Não.**
- O app permite comprar bens digitais? **Sim** (assinatura Premium).
- O app é navegador da web ou mecanismo de busca? **Não.**

O resultado esperado é uma classificação baixa com o aviso "Usuários
interagem" e "Compras no app".

### 2.5 Público-alvo e conteúdo

- Faixa etária do público-alvo: **só 18 anos ou mais**. (O app exige 18+ no
  cadastro — `src/privacy/minAge.js` e a caixa obrigatória do cadastro.)
- O app pode atrair crianças sem querer? **Não.**
- Com 18+ só, o app fica fora do programa Família e das regras dele.

### 2.6 Segurança dos dados

Respostas gerais:

- O app coleta ou compartilha algum dos tipos de dados exigidos? **Sim.**
- Todos os dados são criptografados em trânsito? **Sim** (só HTTPS).
- Você oferece um jeito de pedir a exclusão dos dados? **Sim** — dentro do
  app (Perfil → Excluir minha conta) e pela página
  https://jesuscorner.app/excluir-conta.
- Compartilhamento: **nenhum dado é compartilhado**. Os fornecedores que
  processam dados em nome do app (Supabase, Vercel, Stripe, Resend,
  Anthropic e OpenAI pela Vercel, API.Bible) contam como "provedores de
  serviço", que o Google não considera compartilhamento.

Tipos de dados coletados (todos **coletados, não compartilhados**):

| Categoria → tipo | Obrigatório ou opcional | Para quê |
| --- | --- | --- |
| Informações pessoais → Nome | Obrigatório | Funcionalidade do app, Gerenciamento da conta |
| Informações pessoais → Endereço de e-mail | Obrigatório | Funcionalidade do app, Gerenciamento da conta, Comunicações do desenvolvedor |
| Informações pessoais → IDs do usuário | Obrigatório | Funcionalidade do app, Gerenciamento da conta |
| Informações pessoais → Crenças religiosas ou políticas | Obrigatório | Funcionalidade do app |
| Informações financeiras → Histórico de compras | Opcional | Funcionalidade do app, Gerenciamento da conta |
| Fotos e vídeos → Fotos | Opcional | Funcionalidade do app (foto do perfil) |
| Mensagens → Outras mensagens no app | Opcional | Funcionalidade do app (grupos, sala do capítulo, comentários) |
| Atividade no app → Interações com o app | Obrigatório | Funcionalidade do app, Análise |
| Atividade no app → Outros conteúdos gerados pelo usuário | Opcional | Funcionalidade do app (anotações, reflexões, pedidos de oração, perguntas sobre o texto) |
| IDs do dispositivo ou outros IDs | Opcional | Funcionalidade do app (lembretes por notificação) |

Notas:

- **Crenças religiosas:** ter conta num app de leitura bíblica já revela
  isso, e as anotações e pedidos falam de fé. É o tipo certo para declarar.
- **Saúde:** pedidos de oração podem citar doença, mas é texto livre que a
  pessoa escreve; entra em "Outros conteúdos gerados pelo usuário", não em
  dados de saúde (o app não pede nem mede saúde).
- **Localização:** o país sai do endereço IP só para escolher a moeda e não
  é guardado — processamento efêmero, não precisa declarar.
- **Áudio:** o ditado por voz usa o reconhecimento do próprio aparelho e o
  áudio não sai dele; não declarar gravações de voz.
- **Dados de pagamento:** o cartão fica com o Google Play (ou com o Stripe
  na web); o app não recebe número de cartão.
- **Campanhas (quando a área Campanhas for publicada):** quem chega por um
  link de anúncio e marca a autorização no cadastro tem o código daquele
  anúncio guardado na conta. Na linha "Atividade no app → Interações com o
  app", acrescente a finalidade **Publicidade ou marketing** (é opcional
  para a pessoa). Continua **não compartilhado**: a agência vê só totais.
- **Contato publicitário (2026-12-15):** quem marca, no cadastro ou em
  Privacidade, que aceita contato da equipe de divulgação tem o nome e o
  canal escolhido (e-mail e/ou telefone) repassados à agência que cuida da
  divulgação. No formulário, em "Informações pessoais", marque **Nome**,
  **Endereço de e-mail** e **Número de telefone** com a finalidade
  **Publicidade ou marketing**, como **opcional** e **compartilhado** (só de
  quem autorizou). O telefone passa a ser coletado (antes não era).
  O ID de publicidade continua não sendo usado.

### 2.7 Exclusão de conta

- URL: **https://jesuscorner.app/excluir-conta**
- Dentro do app: Perfil → Excluir minha conta.
- Dados que podem ser mantidos depois da exclusão: a prova do consentimento
  (`consent_archive`) e registros de pagamento que a lei fiscal obriga a
  guardar.

### 2.8 Outras declarações

- App de notícias: **não**. App do governo: **não**. Recursos financeiros:
  **não**. App de saúde: **não**. Rastreamento de contato/COVID: **não**.
- Permissão de notificações (Android 13+): pedida quando a pessoa liga o
  lembrete.

### 2.9 Ficha da loja

- Categoria: **Livros e referências**. Tags sugeridas: Bíblia, devocional,
  religião.
- E-mail de contato: o mesmo que aparece no site.
- Site: https://jesuscorner.app · Política de privacidade:
  https://jesuscorner.app/privacidade
- Textos e imagens: `fastlane/metadata/android/` (sobem com
  `bundle exec fastlane android upload_store_listing`).

### 2.10 Teste fechado (contas pessoais novas)

Se a conta de desenvolvedor do Play for **pessoal** e tiver sido criada
depois de 13/11/2023, o Google exige um **teste fechado com pelo menos 12
testadores, ativos por 14 dias seguidos**, antes de liberar a produção.
Conta de organização (com CNPJ/D-U-N-S) não tem essa regra.

1. Testes → Teste fechado → crie uma faixa e suba a versão 5.
2. Adicione os e-mails (lista de testadores ou um Grupo do Google).
3. Mande o link de inscrição; cada pessoa precisa aceitar e instalar.
4. Depois de 14 dias, peça o acesso à produção (o Google faz umas
   perguntas sobre o teste).

## 3. App Store Connect

### 3.1 Privacidade do app (os "rótulos")

- O app coleta dados? **Sim.** Rastreamento (tracking)? **Não** — nenhum
  dado é usado para anúncios nem cruzado com dados de outras empresas.

| Tipo de dado | Ligado à pessoa? | Para quê |
| --- | --- | --- |
| Informações de contato → Nome | Sim | Funcionalidade do app |
| Informações de contato → Endereço de e-mail | Sim | Funcionalidade do app |
| Informações confidenciais (Sensitive Info) | Sim | Funcionalidade do app (convicção religiosa) |
| Conteúdo do usuário → Fotos ou vídeos | Sim | Funcionalidade do app (foto do perfil) |
| Conteúdo do usuário → Outro conteúdo do usuário | Sim | Funcionalidade do app (anotações, pedidos, mensagens) |
| Conteúdo do usuário → Suporte ao cliente | Sim | Funcionalidade do app (mensagens do Fale Conosco) |
| Identificadores → ID do usuário | Sim | Funcionalidade do app |
| Compras → Histórico de compras | Sim | Funcionalidade do app |
| Dados de uso → Interação com o produto | Não | Análise (páginas visitadas, sem nome nem usuário) |

Campanhas: o app do iPhone não recebe o código de anúncio (ele vem pelo
endereço do site, e o app da loja não abre por esse endereço), então os
rótulos acima não mudam. Continua não havendo rastreamento no sentido da
Apple: o código é de um anúncio do próprio Jesus' Corner e não é cruzado
com dados de outras empresas. Se um dia o app do iPhone passar a receber o
código, declarar "Outros dados", ligado à pessoa, com a finalidade
"Publicidade ou marketing do desenvolvedor".

### 3.2 Classificação etária (questionário novo)

Responda como o app é:

- Violência, sexo, nudez, palavrões, drogas, álcool, jogos de azar,
  terror, temas médicos: **nenhum**.
- Conteúdo gerado pelo usuário: **sim**. Mensagens entre usuários: **sim**.
- Navegação livre na web: **não**. Compras no app: **sim**.
- Controles parentais e verificação de idade: o app pede a confirmação de
  18+ no cadastro.

Com conteúdo gerado pelo usuário a Apple costuma dar 13+ ou mais. Se o
painel oferecer subir a classificação manualmente, escolha 18+, que é o que
os termos de uso dizem.

### 3.3 Informações gerais

- Categoria principal: **Referência**; secundária: **Estilo de vida**.
- URL de suporte: https://jesuscorner.app/#contato
- URL de marketing: https://jesuscorner.app
- URL da política de privacidade: https://jesuscorner.app/privacidade
- Termos de uso: o contrato (License Agreement, em App Information) fica no
  padrão da Apple, e o **fim da descrição**, em cada idioma da página da
  loja, leva estas três linhas. Sem elas a Apple devolve o envio sozinha
  (regra 3.1.2, app com assinatura), antes de alguém avaliar:

  ```
  Termos de uso (EULA): https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
  Termos do Jesus' Corner: https://jesuscorner.app/termos
  Política de privacidade: https://jesuscorner.app/privacidade
  ```
- Criptografia (export compliance): já respondido no app
  (`ITSAppUsesNonExemptEncryption = false` no `Info.plist`; só usa HTTPS).
  O painel não pergunta mais a cada versão.

### 3.4 Informações para a revisão (App Review Information)

- Login: o e-mail e a senha da conta de teste (seção 0).
- Notas para o revisor (pode colar):

  > Jesus' Corner is a Bible reading app. The demo account already has
  > Premium unlocked so you can see every feature. To test the
  > subscription itself, use a Sandbox account: Profile → Subscription.
  > "Restore purchases" is on the same screen. The app is for adults
  > (18+); users confirm their age when they sign up. Community features
  > (reading groups, chapter rooms, prayer requests) only show content
  > from groups and friends the user joined; any message can be reported
  > from its menu, and reports are reviewed within 24 hours. Users can
  > block anyone from a message's menu, from a group's people list or from
  > a friend's profile (blocked users' content disappears for both sides);
  > the list is in Profile → Blocked people. Answers to
  > questions about the text always cite the Bible passage they rely on.
  > Accounts can be deleted in Profile → Delete my account.

### 3.5 Assinaturas

- Cada produto precisa de nome de exibição e descrição (nos dois idiomas)
  e de uma **captura da tela de assinatura** para a revisão: tire no
  iPhone, na tela Assinatura, depois de instalar pelo Xcode.
- A primeira assinatura vai para revisão **junto com a primeira versão do
  app**: marque os dois produtos na página da versão antes de enviar.
- Avisos do servidor (App Store Server Notifications): ver
  `docs/ios-passos-no-xcode.md`, passo 6.

## 4. Pontos de atenção que ainda podem dar recusa

- **Bloquear outra pessoa (Apple 1.2):** resolvido. Dá para bloquear pelo
  "…" de um recado no mural do grupo, pelo "…" de cada pessoa na lista do
  grupo e pelo perfil do amigo; a lista e o "Desbloquear" ficam em Perfil →
  Pessoas bloqueadas. Bloquear esconde o conteúdo dos dois lados, desfaz a
  amizade e impede pedido novo (migração 0099). Antes de enviar para a
  revisão, aplique a migração no banco de produção.
- **Permissões do iPhone:** câmera, fotos, microfone e reconhecimento de
  fala agora têm a frase de motivo no `Info.plist` (sem ela o iOS fecha o
  app ao usar o recurso). Confira ao testar: trocar a foto do perfil e
  ditar uma anotação.
- **Teste grátis:** só existe na web e no Android; não citar na ficha nem
  nas notas da Apple.
