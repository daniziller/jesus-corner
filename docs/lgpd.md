# LGPD — o que o Jesus' Corner precisa adotar

> **Estado em 18/11/2026.** Houve uma revisão completa de LGPD em duas
> entregas. O resumo está em "Revisão de 18/11/2026", logo abaixo. O texto
> de 10/08/2026 continua depois, como histórico.

## Revisão de 18/11/2026

**Primeira entrega**
- **Exclusão completa:** feita pela função `erase_user_content`, nas
  migrações 0082 e 0084, e por `api/_lib/eraseAccount.js`. A equipe pode
  excluir a pedido pelo painel.
- **Consentimentos por finalidade:** cada um tem a sua caixa (ConsentChoices,
  migração 0083). São eles: 18+, termos, dados sobre a fé, escrita assistida
  (`ai_processing`, conferida no servidor) e novidades. O portão de
  consentimento falha fechado.
- **E-mails:** o resumo semanal só manda o aviso, e os avisos em massa só vão
  para quem consentiu. Todos têm link de descadastro (`api/unsubscribe.js`).
- **Tela Perfil → Privacidade:** liga e desliga os consentimentos opcionais.

**Segunda entrega**
- **Exportação completa:** `api/export-my-data.js`, conferida por
  `scripts/test-exportacao.mjs`.
- **Retenção:** prazos novos em `api/retention.js`. A prova de consentimento
  depois da exclusão fica em `consent_archive` (migração 0084). A exclusão
  também apaga o cliente no Stripe.
- **Painel do admin:** exige verificação em duas etapas (`AdminMfaGate`) e
  registra cada acesso (`admin_access_log`, migração 0085).
- **Moderador:** vê só a leitura do plano do grupo (migração 0087).
- **Amizade por e-mail:** não revela quem tem conta e tem teto diário
  (migração 0086).
- **Logs:** não imprimem mais dados pessoais. As estatísticas de acesso não
  levam o nome de usuário.
- **Incidentes:** o procedimento está em `docs/incidente-de-seguranca.md`.

**O que depende de ação manual**
- **Contratos com fornecedores:** assinar ou confirmar os DPAs com as
  cláusulas-padrão da ANPD (Res. 19/2024) com Vercel, Anthropic, OpenAI,
  Resend e Stripe. O banco de dados (Supabase) fica em São Paulo.
- **TOTP no Supabase:** manter ligado (Authentication → MFA) para o painel
  do admin. A saída de emergência é a variável `ADMIN_REQUIRE_MFA=false`.
  A segunda etapa vale para todas as contas do painel: a lista de
  dispensa (`ADMIN_MFA_EXEMPT_EMAILS`) existiu de 15 a 20/12/2026 e foi
  retirada do código; a variável pode ser apagada na Vercel.
- **Contas de menores antigas:** contas de 12 a 17 anos criadas antes da
  trava de idade estão mantidas no código (`src/privacy/minAge.js`,
  `App.jsx`). Falta decidir se elas são encerradas.
- **Revisão jurídica:** pedir a um advogado de proteção de dados que revise
  a política final.


Levantamento feito a partir do código: migrations em `supabase/`, endpoints em
`api/` e os stores em `src/`. Não é parecer jurídico — eu não sou advogado.
É um mapa técnico do que existe hoje, do que falta, e do que é mais urgente.
Antes de publicar política nova ou mudar base legal, vale revisão de um
advogado de proteção de dados.

---

## 1. O ponto que muda tudo: isto é dado sensível

O artigo 5º, II da LGPD lista **convicção religiosa** como dado pessoal
sensível, no mesmo grupo de origem racial, opinião política e dado de saúde.

Num app de leitura bíblica, **o simples fato de alguém ter conta já revela
convicção religiosa**. Não é o conteúdo de um campo específico — é a base
inteira. Isso não é um detalhe de formulário; muda o regime jurídico de tudo:

- **A base legal não pode ser legítimo interesse.** O art. 11 não oferece essa
  hipótese para dado sensível. Na prática sobra **consentimento específico e
  destacado, para finalidades específicas** (art. 11, I).
- **Consentimento genérico não vale.** O art. 8º, §4º diz que consentimento
  para finalidades genéricas é nulo.
- **Compartilhar dado sensível para obter vantagem econômica é vedado**
  (art. 11, §3º), fora as exceções do próprio artigo.
- O padrão de segurança exigido é mais alto, e um incidente com dado sensível
  tem peso maior na dosimetria de sanção.

Há uma segunda camada de dado sensível no app: os **pedidos de oração**
(`group_prayer_requests`, `user_data.prayer_requests`) são texto livre de até
2.000 caracteres onde as pessoas naturalmente escrevem sobre doença, morte na
família, vício, depressão, conflito conjugal. Isso é **dado de saúde e de vida
íntima**, também sensível, escrito espontaneamente pelo titular.

---

## 2. Inventário — o que o app trata hoje

### Dados identificáveis

| onde | o que |
|---|---|
| `auth.users` (Supabase) | email, senha (hash), metadados de sessão |
| `profiles` | nome, bio, `avatar_url`, `is_public` |
| cadastro (`AuthScreen.jsx:687`) | **data de nascimento** |
| `subscriptions` | IDs de cliente Stripe/Apple/Google, status e valor pago |
| `contact_messages` | nome, email, mensagem livre |
| `onboarding_events` | `session_id`, etapa, `user_id`. O `session_id` é um id aleatório do aparelho, guardado no `localStorage` (`jc_onboarding_device`) antes de qualquer conta; vale 90 dias e depois é trocado por outro (`freshDeviceId`, `api/_lib/onboardingTracking.js`) |
| `user_blocks` (0099) | quem a pessoa bloqueou e quando — só quem bloqueou vê; entra na exportação (só os que ela bloqueou) e some com a exclusão da conta |
| `account_origin.campaign_code` (0103) | o código do anúncio pelo qual a pessoa chegou — **só de quem marcou a autorização no cadastro** (consentimento `campaign_measurement`, opcional e desmarcado). Entra na exportação, some com a exclusão da conta e é apagado quando a pessoa retira a autorização em Privacidade |
| Vercel (edge) | IP de origem, país (`api/geo.js`, `invite-friend.js`) |

Não identificáveis, mas ligados aos anúncios: `campaign_daily` (0103) guarda só
somas por código e por dia — visitas ao site e cadastros —, sem ligação com
conta nenhuma. `campaign_links` são os links que a equipe cria no painel.

### Dados sensíveis

| onde | o que |
|---|---|
| a existência da conta | convicção religiosa |
| `user_data.notes` | reflexões pessoais em texto livre |
| `user_data.prayer_requests` | pedidos privados |
| `user_data.prayer_tags` | as tags que a pessoa cria para separar os pedidos de oração (o nome de cada tag e em qual tag ela pôs cada pedido, dela ou de amigos). Só a própria pessoa lê; quem fez o pedido não vê. Entra na exportação e sai com a conta |
| `group_prayer_requests` · `group_prayer_comments` | pedidos e comentários compartilhados com o grupo — saúde, vida íntima |
| `user_data.completed_keys` · `studies_completed` | padrão de leitura, que revela intensidade da prática |
| `friend_activity` | atividade religiosa exposta a terceiros |
| `study_drafts` | o tema que a pessoa escreveu para montar um estudo e a proposta montada, enquanto ela não decide. Só ela lê. Some quando ela salva, começa ou descarta; o que sobrar sai em **30 dias** (`api/retention.js`). Entra na exportação e sai com a conta (`on delete cascade`) |
| `text_ai_chats` | conversas com a IA sobre o texto bíblico (pergunta e resposta por extenso, pode conter desabafo pessoal) e, das perguntas sobre um trecho, a pergunta escrita; do pedido de oração assistido só marcadores (`[pedido de oração]`/`[rascunho]`), nunca o texto. Guardado por **60 dias** (`api/retention.js`), entra na exportação de dados e sai com a exclusão da conta (`on delete cascade`) |

### Operadores e transferência internacional

Todos fora do Brasil:

| terceiro | o que recebe |
|---|---|
| Supabase | a base inteira, incluindo dado sensível |
| Vercel | requisições, IPs, logs, analytics |
| Stripe | email e dados de pagamento |
| Resend | nome e email nos disparos |
| Apple / Google | identificadores de compra |
| API.Bible | requisições de texto bíblico |
| Google Fonts (CDN) | **IP de todo visitante**, a cada carregamento |
| Agência de divulgação (Aurora) | entra no painel com conta própria e segunda etapa e vê só o painel de Marketing (áreas Campanhas e Marketing). **Relatório: nenhum dado pessoal** — somas por anúncio e por dia (visitas, cadastros iniciados e concluídos, primeira abertura, volta no 3º e no 7º dia, testes grátis, assinaturas, renovações, cancelamentos, receita). **Contato publicitário: nome, e-mail e/ou telefone só de quem autorizou esse contato**, pelo canal escolhido (finalidades `ad_contact_email` e `ad_contact_phone`, opcionais e desmarcadas no cadastro; a pessoa desliga em Privacidade e o telefone é apagado). A lista não diz de qual anúncio a pessoa veio e só abre para quem está também em `CAMPAIGN_CONTACT_VIEWER_EMAILS`; cada abertura fica no registro de acessos do painel. Nessa lista a agência atua como operadora, em nome do Jesus' Corner, só para esse contato. O servidor recusa essa conta em todo o resto do painel (`CAMPAIGN_VIEWER_EMAILS`, `scripts/test-painel-agencia.mjs`) |
| Anthropic (pelo Vercel AI Gateway) | trecho lido e o texto que a pessoa manda para a escrita assistida (perguntas, conversas, pedidos), só com o consentimento `ai_processing` |

---

## 3. Lacunas encontradas

Ordenadas por gravidade.

### 🔴 Não existe exclusão de conta

Procurei por qualquer rota, função ou tela de exclusão em `src/`, `api/` e
`supabase/`. **Não há nenhuma.** O art. 18, VI garante ao titular a eliminação
dos dados tratados com base em consentimento — e, como visto no item 1, o
consentimento é justamente a base aplicável aqui.

É a lacuna mais direta e a mais fácil de alguém reclamar na ANPD. Também é
exigência das duas lojas: a App Store pede exclusão dentro do app desde 2022, e
o Google Play exige caminho de exclusão para apps com conta.

### 🔴 O consentimento atual provavelmente não sustenta dado sensível

Em `AuthScreen.jsx:737` há um checkbox único de "concordo com os termos". Para
dado sensível a LGPD pede consentimento **específico e destacado, por
finalidade**. Um aceite único que cobre termos de uso, privacidade e todo o
tratamento tende a não atender.

### 🟠 Avatares num bucket público

`profileStore.js:72` usa `getPublicUrl` no bucket `avatars`. A URL é pública e
permanente — quem tiver o link vê a foto, independente de `is_public` ou de
amizade. Para um app onde ter conta revela religião, uma foto acessível sem
autenticação é exposição desnecessária. URLs assinadas com validade resolvem.

### 🟠 Transferência internacional sem instrumento formal

A Resolução CD/ANPD nº 19/2024 regulamentou os arts. 33 a 36 e aprovou as
cláusulas-padrão contratuais. **O prazo para incorporar essas cláusulas aos
contratos existentes venceu em 23 de agosto de 2025.**

Na prática: verificar se os DPAs de Supabase, Vercel, Stripe e Resend
contemplam as cláusulas-padrão brasileiras (a maioria oferece adendo próprio) e
guardar essa documentação.

### 🟠 Data de nascimento coletada, mas sem porta para menores

O cadastro pede data de nascimento e nada é feito com ela do ponto de vista de
proteção. O art. 14 exige, para **crianças (menores de 12)**, consentimento
específico e em destaque de pelo menos um dos pais. Para adolescentes, o
critério é o melhor interesse.

O dado já está lá — falta decidir a política: ou bloquear menores de 12, ou
construir o fluxo de consentimento parental. Um app devocional atrai
adolescentes; ignorar isso é apostar.

### 🟡 Sem política de retenção

Nenhuma tabela tem prazo de descarte. `contact_messages` e `onboarding_events`
acumulam indefinidamente. O art. 15 manda eliminar quando a finalidade se
esgota.

### 🟡 Google Fonts carregado do CDN

`index.css` e `index.html` importam de `fonts.googleapis.com`, o que envia o IP
de todo visitante ao Google antes de qualquer consentimento. Auto-hospedar as
duas famílias é trivial e elimina um operador do inventário.

### 🟡 Vercel Analytics sem menção

`@vercel/analytics` roda em `App.jsx:635`. Precisa aparecer na política.

### 🟡 Sem canal formal de titular

Existe `ContactScreen`, mas não identificado como canal de exercício de
direitos. Ver item 5.

---

## 4. O que fazer — por prioridade

### Prioridade 1 — exclusão de conta

Uma tela em `ProfileScreen` e um endpoint `api/delete-account.js` com service
role. O `on delete cascade` já está em quase todas as FKs para
`auth.users(id)`, então a maior parte cai sozinha ao remover o usuário. Cuidar
à parte de:

- objetos no bucket `avatars` (Storage não segue cascade do Postgres);
- `contact_messages`, que referencia por email e não por `user_id`;
- assinatura ativa — cancelar no Stripe antes de apagar, ou o cliente continua
  sendo cobrado;
- conteúdo em grupo (`group_comments`, `group_prayer_requests`): decidir entre
  apagar ou anonimizar. Anonimizar preserva a conversa dos outros e é
  defensável, desde que a desvinculação seja real.

Confirmar por email antes de executar, e oferecer também **exportação dos
dados** (art. 18, V) — no seu caso é um JSON de `user_data` + `profiles` +
participações, algo direto de montar.

### Prioridade 2 — consentimento em camadas

No cadastro, separar:

1. Termos de uso e política de privacidade (aceite obrigatório);
2. **Tratamento de dados relacionados à convicção religiosa** para operar o
   app — destacado, com explicação em linguagem simples de por que é
   necessário;
3. Comunicações por email que não sejam transacionais — opcional, desmarcado;
4. Perfil público e atividade visível a amigos — opcional, desmarcado.

Registrar data, hora, versão do texto e IP de cada consentimento. Sem esse
registro, não há como demonstrar conformidade (art. 6º, X).

### Prioridade 3 — política de privacidade específica

A política em `jesuscorner.app/privacidade` precisa cobrir, no mínimo:

- que dados sensíveis são tratados e por quê;
- a lista de operadores da seção 2, nominalmente;
- que há transferência internacional e com qual instrumento;
- prazos de retenção;
- como exercer cada direito do art. 18 e em quanto tempo há resposta;
- o canal do titular.

### Prioridade 4 — retenção

Proposta inicial: `onboarding_events` 12 meses, `contact_messages` 24 meses
após resolução, `friend_activity` 12 meses, conta inativa 24 meses com aviso
prévio por email. Um cron na Vercel resolve — já existe um em `vercel.json`.

### Prioridade 5 — endurecer o que já existe

- URLs assinadas para avatares;
- auto-hospedar Plus Jakarta Sans e Be Vietnam Pro;
- decidir a política de menores e aplicar sobre a data de nascimento;
- montar o ROPA (art. 37) no modelo simplificado da ANPD.

---

## 5. Regime de pequeno porte

A Resolução CD/ANPD nº 2/2022 cria regime diferenciado para microempresas,
empresas de pequeno porte e startups. Se o Jesus' Corner se enquadra:

- **dispensa de nomear encarregado** (DPO), desde que exista **canal de
  comunicação** divulgado para o titular;
- ROPA em modelo simplificado, fornecido pela ANPD;
- **prazos em dobro** para responder ao titular e comunicar incidentes;
- procedimento simplificado de notificação de incidente.

O que **não** muda: base legal, consentimento, direitos do titular, segurança,
comunicação de incidente. A flexibilização é de forma e prazo, não de dever.

Ação concreta: identificar o `ContactScreen` como canal do titular e publicar
esse contato na política.

---

## 6. O agente de IA muda o quadro

Quando a Fase 2 do `plano-agente-ia.md` entrar, a Anthropic vira operadora e
passa a receber **o conteúdo das conversas sobre passagens bíblicas** — que é
dado sensível por definição, e pode conter desabafo pessoal.

Antes de ligar para usuário real:

1. Incluir a Anthropic no inventário e na política, com transferência
   internacional declarada;
2. Consentimento próprio ao ativar o recurso, não herdado do cadastro;
3. Verificar a política de retenção e de uso para treinamento da API — e
   deixar isso explícito para o usuário;
4. Definir retenção do histórico das conversas (`text_ai_chats`: 60 dias,
   em `api/retention.js`) e permitir que o usuário apague o histórico (sai
   com a exclusão da conta);
5. Enviar o mínimo: referência do capítulo e a pergunta, sem anexar perfil,
   nome ou histórico de leitura.

O filtro de crise previsto no plano também tem leitura de proteção de dados:
se alguém escrever sobre ideação suicida, isso é dado de saúde, e o app não
deve armazenar mais do que o estritamente necessário.

---

## 7. Resumo executivo

O app tem um problema de enquadramento antes de ter problema de detalhe:
**tudo aqui é dado sensível**, e o consentimento genérico de hoje
provavelmente não sustenta esse regime.

A lacuna mais urgente é objetiva e não depende de interpretação: **não existe
como excluir a conta.** É direito do titular, é exigência das duas lojas, e é
o tipo de coisa que gera reclamação fácil.

Ordem que eu seguiria: exclusão e exportação de conta → consentimento em
camadas com registro → política de privacidade reescrita → retenção → o resto.
E o agente de IA não sobe para usuário real antes dos três primeiros.

---

## 8. Situação atual

### Implementado

| item | onde |
|---|---|
| Exclusão de conta, com anonimização do conteúdo em grupo | `api/delete-account.js`, `ProfileScreen` |
| Exportação de dados em JSON | `api/export-my-data.js` |
| Consentimento em camadas, por finalidade | `AuthScreen`, `src/privacy/consent.js` |
| Registro de consentimento com versão, IP e user-agent | `api/record-consent.js`, tabela `consents` |
| Bloqueio de menores de 12, no cliente e no servidor | `src/privacy/minAge.js`, `authStore.signup` |
| Retenção automática (cron diário às 4h) | `api/retention.js`, `vercel.json` |
| Avatares privados, com URL assinada de 1 hora | migration 0025, `profileStore.resolveAvatarUrl` |
| Canal do titular identificado | `ContactScreen` |
| Fontes não usadas removidas | `index.html` |

Duas armadilhas encontradas no caminho, que motivaram decisões de projeto:

**`profiles` precisou ser solto de `auth.users`.** A cadeia era
`auth.users → profiles → reading_groups.created_by`, toda em cascade. Apagar
um usuário apagaria os grupos criados por ele e, com eles, membros,
comentários e pedidos de oração de terceiros. Um titular exercendo o direito
dele destruiria dado de outras pessoas. Agora a linha de `profiles` sobrevive
como lápide anonimizada, e o cron remove as lápides quando nada mais as
referencia.

**A assinatura precisa ser cancelada antes da exclusão.** Sem isso o Stripe
continuaria cobrando um cliente que já não existe no banco. Compras via
App Store e Google Play só o próprio usuário cancela — a tela avisa isso
antes de confirmar.

### Exige ação manual

1. **Aplicar a migration 0025** no Supabase. Ela torna o bucket `avatars`
   privado: enquanto não rodar, as URLs assinadas do código novo não
   funcionam.
2. **Auto-hospedar as fontes** — `node scripts/fetch-fonts.mjs` (precisa de
   internet), depois trocar o `@import` no topo de `src/index.css`. O script
   imprime a linha exata.
3. **Confirmar `CRON_SECRET`** nas variáveis da Vercel, senão o endpoint de
   retenção fica aberto.
4. **Testar a exclusão numa conta descartável** antes de liberar. É
   irreversível e toca em oito tabelas, no Storage e no Stripe.

### Ainda falta

- **Reescrever a política de privacidade** em `jesuscorner.app/privacidade`.
  Mora em outro repositório (`jesus-corner-site`), fora deste. É a peça que
  falta para o consentimento novo fazer sentido: hoje o app coleta
  consentimento específico para dado sensível, mas a política ainda não
  explica esse tratamento.
- **Cláusulas-padrão de transferência internacional** com Supabase, Vercel,
  Stripe e Resend. Verificar os DPAs de cada um e guardar a documentação.
- **ROPA** no modelo simplificado da ANPD.
- **Reapresentar o consentimento a quem já tem conta.** `needsConsentRefresh()`
  já existe em `src/privacy/consent.js`, mas nada chama ainda — a base atual
  aceitou só o checkbox antigo. Falta um modal no login quando faltar
  consentimento obrigatório ou quando a versão da política mudar.

## Campanhas: o que é medido e como (2026-12-15)

Pedido da agência de divulgação: acompanhar, por anúncio e por dia, o caminho
de quem chega por um link de anúncio até a assinatura.

- **Somas sem ligação com a conta (valem para todo mundo que veio do
  anúncio).** Visitas ao site, cadastros iniciados e concluídos, primeira
  abertura do app, volta no 3º e no 7º dia, teste grátis começado e
  assinatura nova. O código do anúncio fica só no aparelho da pessoa, por até
  30 dias depois do cadastro (`src/analytics/campaignTrack.js`). Quando o app
  abre, o servidor confere na conta de quem chamou o que aconteceu e soma
  "mais 1" no anúncio (`api/campaign-ping.js`, tabela `campaign_daily`). Nada
  é gravado na conta: o servidor não fica sabendo de qual anúncio ela veio.
- **Dados ligados à conta (só para quem autorizou no cadastro).** Renovações,
  cancelamentos, testes que viraram assinatura e receita dependem de saber de
  qual anúncio é a conta — isso só existe para quem marcou a caixa
  `campaign_measurement` (o código fica em `account_origin.campaign_code` e
  sai dali quando a pessoa desliga em Privacidade). O resto aparece no
  relatório como "origem não identificada".
- **Livro de pagamentos (`billing_events`).** Uma linha por cobrança,
  renovação, cancelamento e reembolso, com valor, plano e data. Base legal:
  execução do contrato e obrigação de guardar registro financeiro. Entra na
  exportação de dados da pessoa. Ao excluir a conta, a linha fica sem dono
  (`user_id` nulo): sobra valor, plano e data, sem ligação com ninguém.
- **UTM.** O link do anúncio pode levar o código em `?c=` ou em
  `utm_content`/`utm_campaign`/`utm_id`. Uma UTM só é aceita se o código
  estiver cadastrado no painel (`campaign_code_active`), para a caixa de
  campanhas não aparecer para quem veio de outro lugar.
- **O que não dá para medir.** Instalações (ficam no Play Console, que recebe
  o código pelo link da loja) e a origem de quem instala o app pela loja antes
  de criar a conta ou troca de aparelho: nesses casos o código se perde e a
  conta entra em "origem não identificada".
