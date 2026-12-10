# Publicar o Jesus' Corner no Google Play — passo a passo

Guia de 10/12/2026 para colocar o app Android (o TWA de `android-twa/`) na
Play Store, com as assinaturas do Premium. As respostas dos formulários
estão em `docs/paineis-das-lojas.md`; aqui fica a ordem dos passos e onde
clicar. Os nomes dos menus do Play Console mudam de vez em quando: se um não
bater, procure pelo assunto.

**A ordem importa.** O Google só deixa criar assinaturas depois que um
`.aab` com a permissão de cobrança foi enviado (fase 2). E a permissão da
conta de serviço (fase 4) pode levar até 36 horas para valer, então comece
cedo.

| Fase | O quê | Quem | Tempo |
| --- | --- | --- | --- |
| 0 | Conta de desenvolvedor e perfil de pagamentos | você | 1–3 dias (verificação) |
| 1 | Criar o app no Play Console | você | 10 min |
| 2 | Enviar o `.aab` para o teste interno | você | 15 min |
| 3 | Criar as duas assinaturas | você | 30 min |
| 4 | Ligar o servidor ao Google (conta de serviço) | você | 30 min + até 36 h |
| 5 | Notificações de renovação/cancelamento (RTDN) | você; o Claude confere | 30 min |
| 6 | Testar uma compra de verdade (sem cobrança) | você; o Claude confere | 20 min |
| 7 | Ficha da loja (textos e imagens) | você | 30 min |
| 8 | Conteúdo do app (formulários de política) | você | 1 h |
| 9 | Teste fechado: 12 pessoas por 14 dias (conta pessoal) | você + testadores | 14 dias |
| 10 | Produção e revisão | você | 1–7 dias de revisão |

---

## Fase 0 — Conta de desenvolvedor e perfil de pagamentos

1. Entre em **play.google.com/console** com a conta Google que vai ser a
   dona do app.
2. Se ainda não tiver conta de desenvolvedor: crie (taxa única de US$ 25),
   escolha **Pessoal** ou **Organização** e faça a verificação de identidade
   (documento + celular). Conta de organização precisa de CNPJ e número
   D-U-N-S, mas não tem a regra dos 12 testadores da fase 9.
3. **Perfil de pagamentos** (sem ele não dá para vender assinatura):
   Play Console → **Configurações** (engrenagem, no menu da esquerda, fora
   de qualquer app) → **Perfil de pagamentos** → crie ou vincule. Preencha
   nome/razão social, endereço, CPF ou CNPJ, e a **conta bancária** para
   receber. O Google faz um depósito de teste em alguns dias; confirme o
   valor quando cair.
4. Em **Monetização** do perfil, confirme os **dados fiscais** do Brasil.
5. **Conta de demonstração para os revisores**: siga a seção 0 de
   `docs/paineis-das-lojas.md` (conta nova no app, cortesia de Premium sem
   prazo pelo admin, um capítulo marcado). Guarde e-mail e senha.

## Fase 1 — Criar o app no Play Console

> Pelo `public/.well-known/assetlinks.json`, que já tem duas impressões
> digitais, o app pode já existir no seu Play Console (versões 1 a 4).
> Se em **Todos os apps** já aparece "Jesus' Corner", pule para a fase 2.

1. **Todos os apps** → **Criar app**.
2. Nome do app: `Jesus' Corner`. Idioma padrão: **Português (Brasil) – pt-BR**.
3. App ou jogo: **App**. Gratuito ou pago: **Gratuito** (as assinaturas são
   compras dentro do app; um app gratuito nunca pode virar pago depois, e
   não precisa).
4. Marque as declarações (políticas do programa e leis de exportação dos
   EUA) → **Criar app**.

## Fase 2 — Enviar o `.aab` para o teste interno

O teste interno não passa por revisão, aceita até 100 pessoas e libera a
criação das assinaturas. É por ele que você testa a compra na fase 6.

1. No app: **Testar e lançar** → **Testes** → **Teste interno** →
   **Criar nova versão**.
2. Se aparecer **Assinatura de apps do Google Play**: aceite a opção
   recomendada (o Google guarda a chave de assinatura final; a sua
   `android.keystore` vira a chave de upload). Se já estava ativa, não
   aparece nada.
3. Arraste o `app-release.aab` (em
   `android-twa/app/build/outputs/bundle/release/`). Versão **5 (1.0.0)**.
4. Nome da versão: `1.0.0 (5)`. Notas da versão (pt-BR):
   `Primeira versão: leitura guiada da Bíblia, plano diário, comunidade e Premium.`
5. **Próxima** → **Salvar e publicar**.
6. Aba **Testadores** → crie uma lista ("Equipe") com o seu Gmail e o de
   quem for testar → salve → copie o **link de participação**.
7. **Confira a impressão digital da assinatura do Google**: **Testar e
   lançar** → **Configuração** → **Integridade do app** → **Assinatura do
   app**. As duas impressões SHA-256 (da chave de assinatura e da chave de
   upload) precisam estar no `assetlinks.json`. Hoje ele tem
   `3E:15:C5:D0:…:EA:83` e `64:12:A3:DE:…:3D:7D` (esta é a sua chave de
   upload, conferida em 10/12). Se a de assinatura for diferente de
   `3E:15…`, mande para o Claude atualizar o arquivo; sem isso o app abre
   com uma barra de endereço no topo.

## Fase 3 — Criar as duas assinaturas

No app: **Monetizar com o Google Play** → **Produtos** → **Assinaturas** →
**Criar assinatura**.

> **Importante:** não crie **ofertas** (nem de teste grátis) nas
> assinaturas. O app sempre compra a primeira oferta do produto, e o teste
> de 3 dias é dado pelo nosso servidor, não pelo Google. Os IDs abaixo
> precisam ser exatamente estes (o código procura por eles) e não podem ser
> mudados nem reusados depois de criados.

### 3.1 Mensal

1. **ID do produto:** `premium_monthly` · **Nome:** `Premium mensal` →
   **Criar**.
2. **Detalhes da assinatura**: benefícios (até 4, aparecem na tela de
   compra do Google):
   - `Plano diário guiado: oração, leitura, estudo e reflexão`
   - `Pergunte sobre o texto e veja o contexto de cada capítulo`
   - `Comunidade, grupos e pedidos de oração`
   - `Voz natural e modo mãos-livres`

   Descrição: `Tudo o que o Jesus' Corner faz, num plano só.` → **Salvar**.
3. **Adicionar plano básico**:
   - **ID do plano básico:** `premium-monthly` (com hífen).
   - Tipo: **Renovação automática** · Período: **Mensal**.
   - Período de carência e suspensão de conta: deixe o padrão.
   - Mudança de plano: deixe o padrão.
4. **Preços** → **Definir preços** → selecione **todos os países** →
   preço em **USD 7,00** → o Google converte para cada país → depois edite
   só o **Brasil** para **R$ 27,00** → **Aplicar** → **Salvar**.
5. **Ativar** o plano básico (botão no topo do plano).

### 3.2 Anual

Igual ao mensal, com:

- **ID do produto:** `premium_annual` · **Nome:** `Premium anual`.
- **ID do plano básico:** `premium-annual` · Período: **Anual**.
- Preço: **USD 70,00** para todos, e **R$ 270,00** no Brasil.
- **Ativar**.

### 3.3 Produto antigo

Se existir um produto chamado `premium` (de antes do PR #300), deixe-o
**inativo**. Não apague nada.

## Fase 4 — Ligar o servidor ao Google (conta de serviço)

O servidor (`api/verify-google-play-purchase.js` e `api/google-play-rtdn.js`)
confirma cada compra direto com o Google, usando uma **conta de serviço**.
Sem ela, quem paga não recebe o Premium.

### 4.1 No Google Cloud

1. Abra **console.cloud.google.com** com a mesma conta Google do Play
   Console.
2. No topo, **Selecionar projeto** → **Novo projeto** → nome
   `jesus-corner-play` → **Criar** → selecione o projeto criado.
3. Menu ☰ → **APIs e serviços** → **Biblioteca** → busque
   **Google Play Android Developer API** → **Ativar**.
4. Menu ☰ → **IAM e administrador** → **Contas de serviço** →
   **Criar conta de serviço**:
   - Nome: `play-billing` → **Criar e continuar**.
   - Papel: deixe em branco → **Continuar** → **Concluir**.
5. Clique na conta criada → aba **Chaves** → **Adicionar chave** →
   **Criar nova chave** → **JSON** → **Criar**. Um arquivo `.json` é
   baixado. **Ele é uma senha:** não mande por chat nem e-mail, e não
   coloque no repositório.
6. Copie o e-mail da conta (algo como
   `play-billing@jesus-corner-play.iam.gserviceaccount.com`).

### 4.2 No Play Console

1. **Usuários e permissões** (menu da esquerda, fora de qualquer app) →
   **Convidar novos usuários**.
2. E-mail: o da conta de serviço (passo 4.1.6).
3. Aba **Permissões do app** → **Adicionar app** → Jesus' Corner → marque:
   - **Ver dados financeiros, pedidos e respostas de pesquisas de cancelamento**
   - **Gerenciar pedidos e assinaturas**
4. **Aplicar** → **Convidar usuário** → **Enviar convite**. (Conta de
   serviço não precisa aceitar.)
5. Pode levar **até 36 horas** para o Google reconhecer a permissão. Se a
   compra da fase 6 der erro de permissão, é isso: espere e tente de novo.

### 4.3 Na Vercel

1. **vercel.com** → projeto **jesus-corner** → **Settings** →
   **Environment Variables** → **Add New**.
2. Key: `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`.
3. Value: abra o arquivo `.json` baixado num editor de texto (TextEdit),
   copie **todo** o conteúdo, de `{` até `}`, e cole.
4. Marque **Sensitive**. Environments: **Production** (e Preview).
5. **Save**. Depois, **Deployments** → no deploy mais recente de produção,
   **⋯** → **Redeploy** (variável nova só vale depois de um deploy novo).
6. Guarde o `.json` num lugar seguro (ex.: o gerenciador de senhas) e
   apague dos Downloads.

## Fase 5 — Notificações de renovação e cancelamento (RTDN)

O Google avisa o servidor sempre que uma assinatura renova, é cancelada ou
expira. É assim que o Premium some quando a pessoa cancela.

### 5.1 O segredo do endereço

1. No Terminal do Mac:

   ```bash
   openssl rand -hex 32
   ```

   Copie o resultado (64 letras e números). Ele é uma senha.
2. Vercel → **Settings** → **Environment Variables** → **Add New**:
   Key `GOOGLE_PLAY_RTDN_SECRET`, Value = o segredo, **Sensitive**,
   **Production** → **Save** → **Redeploy** como no passo 4.3.5.

### 5.2 O tópico no Google Cloud

1. **console.cloud.google.com** (projeto `jesus-corner-play`) → busque
   **Pub/Sub** → **Tópicos** → **Criar tópico**.
2. ID do tópico: `play-rtdn`. **Desmarque** "Adicionar uma assinatura
   padrão" → **Criar**.
3. Na página do tópico, painel **Permissões** (à direita; se não aparecer,
   **Mostrar painel de informações**) → **Adicionar principal**:
   - Principal: `google-play-developer-notifications@system.gserviceaccount.com`
   - Papel: **Pub/Sub** → **Publicador do Pub/Sub** → **Salvar**.
4. Ainda no tópico → **Criar assinatura**:
   - ID: `play-rtdn-push`.
   - Tipo de entrega: **Push**.
   - URL do endpoint:
     `https://app.jesuscorner.app/api/google-play-rtdn?token=SEU_SEGREDO`
     (troque `SEU_SEGREDO` pelo valor do passo 5.1.1).
   - O resto no padrão → **Criar**.
5. Copie o **nome do tópico** completo, que aparece no topo da página:
   `projects/jesus-corner-play/topics/play-rtdn`.

### 5.3 No Play Console

1. No app: **Monetizar com o Google Play** → **Configuração de
   monetização** → **Notificações do desenvolvedor em tempo real**.
2. Ative, cole o nome do tópico (passo 5.2.5), escolha receber
   **todas as notificações** → **Salvar**.
3. Clique em **Enviar notificação de teste** e avise o Claude: ele confere
   nos registros da Vercel se a notificação chegou ao servidor.

## Fase 6 — Testar uma compra de verdade (sem cobrança)

1. **Testadores de licença**: Play Console → **Configurações** (fora do
   app) → **Teste de licença** → adicione o seu Gmail (e de quem for
   testar) → Resposta da licença: **RESPOND_NORMALLY** → **Salvar**.
   Compras dessas contas não cobram nada, e a assinatura mensal de teste
   renova a cada 5 minutos (cancela sozinha depois de 6 renovações).
2. No celular Android, com esse Gmail: abra o **link de participação** da
   fase 2.6 → **Aceitar** → **Baixar no Google Play** → instale.
3. Abra o app, entre com uma conta **sem** Premium, vá em **Perfil →
   Assinatura** e assine o **mensal**. A tela do Google deve dizer que é
   um cartão de teste ("Test card, always approves").
4. O Premium deve liberar na hora. Avise o Claude: ele confere no banco que
   a assinatura foi gravada com `billing_provider = google_play` e que as
   renovações de 5 em 5 minutos estão chegando pelas notificações.
5. Cancele pela Play Store (**Pagamentos e assinaturas → Assinaturas**) e
   confirme que o Premium sai quando o período acaba.

## Fase 7 — Ficha da loja

No app: **Crescer usuários** → **Presença na loja** → **Ficha principal da
loja**. Os arquivos estão em `fastlane/metadata/android/pt-BR/`:

| Campo | Arquivo / valor |
| --- | --- |
| Nome do app | `title.txt` — Jesus' Corner |
| Descrição curta (80) | `short_description.txt` |
| Descrição completa (4000) | `full_description.txt` |
| Ícone 512×512 | `images/icon.png` |
| Gráfico de recursos 1024×500 | `images/featureGraphic.png` |
| Capturas de tela do celular | `images/phoneScreenshots/` (todas, na ordem) |

Depois, **Gerenciar traduções** → **Adicionar** → **Inglês (Estados
Unidos) – en-US** e repita com `fastlane/metadata/android/en-US/`.

Em **Configurações da loja**: categoria **Livros e referências**, e-mail de
contato, site `https://jesuscorner.app`. Política de privacidade:
`https://jesuscorner.app/privacidade` (vai em **Conteúdo do app**).

## Fase 8 — Conteúdo do app (formulários de política)

No app: **Monitorar e melhorar** → **Política e programas** → **Conteúdo
do app** (ou o painel **Configurar seu app** na página inicial do app).
Responda cada item com a seção indicada de `docs/paineis-das-lojas.md`:

| Item | Seção |
| --- | --- |
| Política de privacidade | 2.9 (URL) |
| Acesso ao app | 2.1 (conta de demonstração da fase 0) |
| Anúncios | 2.2 — não |
| Classificação do conteúdo (IARC) | 2.4 |
| Público-alvo e conteúdo | 2.5 — 18+ |
| Segurança dos dados | 2.6 |
| ID de publicidade | 2.3 — não |
| Exclusão de conta | 2.7 |
| Apps governamentais, financeiros, de saúde, de notícias | 2.8 — não |

Não cite o teste grátis de 3 dias como "oferta" do Google; ele é nosso.

## Fase 9 — Teste fechado (só conta pessoal criada depois de 13/11/2023)

1. **Testar e lançar** → **Testes** → **Teste fechado** → **Criar
   faixa** (ou use "Alpha") → **Países/regiões**: Brasil (e outros, se
   quiser).
2. **Criar nova versão** → **Adicionar da biblioteca** → escolha a versão
   5 (a mesma do teste interno) → notas → **Salvar** → **Revisar
   versão** → **Iniciar lançamento no teste fechado**. Esta passa por
   revisão do Google (horas a poucos dias).
3. **Testadores**: uma lista com **pelo menos 12 Gmails** (ou um Grupo do
   Google). Mande o link de participação.
4. Cada pessoa precisa **aceitar pelo link, instalar e abrir o app** nos
   14 dias. Conte 14 dias **seguidos** com 12 ou mais pessoas inscritas.
5. Depois dos 14 dias: página inicial do app → **Solicitar acesso à
   produção**. O Google pergunta como foi o teste (quantas pessoas, que
   retorno teve, o que mudou). Resposta em até 7 dias.

Conta de organização: pule esta fase.

## Fase 10 — Produção

1. **Testar e lançar** → **Produção** → aba **Países/regiões** →
   **Adicionar países** → todos (ou Brasil primeiro).
2. **Criar nova versão** → **Adicionar da biblioteca** → versão 5 →
   notas da versão → **Próxima**.
3. Lançamento gradual (opcional): comece com 20% e aumente em poucos
   dias, se quiser margem para achar problemas.
4. **Salvar** → **Ir para a visão geral da publicação** → **Enviar N
   mudanças para revisão**.
5. A primeira revisão leva de algumas horas a 7 dias. Se recusarem,
   mande o e-mail do Google para o Claude.

## Versões seguintes

O Play não aceita o mesmo número de versão duas vezes. Para um `.aab` novo,
peça ao Claude para subir o `versionCode` (hoje 5) e gere de novo:

```bash
cd ~/desktop/jesus-corner/android-twa
```

```bash
export JAVA_HOME=$(/usr/libexec/java_home -v 17)
```

```bash
./gradlew bundleRelease
```

Mudanças só na parte web (telas, textos) **não** precisam de `.aab` novo:
o app Android abre o site, então elas chegam sozinhas com o deploy.
