# Pendências da varredura de dezembro de 2026

Varredura final de bugs e código morto, feita no branch `claude/practical-carson-ym5r5g`. O que foi corrigido está nos commits do branch. Este arquivo lista só o que **ainda depende de alguém**: um passo seu num painel, uma decisão de produto ou um trabalho de código que ficou para depois.

Cada item foi conferido contra o código atual depois das correções. Os itens já resolvidos ou que perderam o sentido foram tirados. O código entre parênteses no título (ex.: A1, C4) é o identificador do achado na varredura.

Nada disto foi testado com uma conta logada no navegador. Vale um teste à mão antes de publicar: entrar, sair, entrar com outra conta, comprar e resgatar um convite.

## 1. Antes de publicar

Passos que precisam acontecer no deploy desta versão, ou logo depois dele.

### ~~Aplicar a migração 0089 (correções da Comunidade) no Supabase de produção (C1)~~ Feito

Aplicada em produção em 8/12/2026, pelo conector do Supabase. A conferência (`ok_c1` e `ok_c14`) deu true nas duas colunas.

### Publicar o servidor todo de uma vez

A correção dos convites de desconto mudou `api/create-checkout-session.js` e `api/stripe-webhook.js` juntos. Se só um deles for publicado, o convite pode ficar marcado como usado sem a pessoa ter pago, ou o desconto pode não ser aplicado.

**O que fazer:** Publicar o branch inteiro num único deploy da Vercel. Depois do deploy, fazer uma compra de teste com um convite de desconto, em modo de teste do Stripe.

**Arquivos:** `api/create-checkout-session.js`, `api/stripe-webhook.js`

### Conferir na Vercel se todas as variáveis do .env.example estão preenchidas

O arquivo .env.example agora lista todas as variáveis que o servidor usa. Se alguma faltar em produção, a falha não aparece para ninguém. Sem CRON_SECRET, os lembretes de leitura, os lembretes de contribuição e os alertas do painel recusam rodar. Sem as chaves VAPID, as notificações não chegam. Sem os segredos do Stripe ou do Google Play, as compras não são confirmadas.

**O que fazer:** Na Vercel, abra o projeto, vá em Settings > Environment Variables (ambiente Production) e confira se cada nome do .env.example existe e está preenchido. Atenção especial a: CRON_SECRET, VAPID_PRIVATE_KEY, VITE_VAPID_PUBLIC_KEY, VAPID_SUBJECT, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRODUCT_ID, GOOGLE_PLAY_SERVICE_ACCOUNT_JSON, GOOGLE_PLAY_RTDN_SECRET, UNSUBSCRIBE_SECRET, RESEND_API_KEY, SEND_EMAIL_HOOK_SECRET e as APPLE_*. API_BIBLE_KEY não precisa estar lá (só serve para scripts locais), e ADMIN_REQUIRE_MFA pode ficar vazia.

**Arquivos:** `.env.example`, `vercel.json`

### ~~E-mail de confirmação de cadastro: conferir o modelo no Supabase (A14)~~ Feito

Conferido em 8/12/2026: o "Send Email Hook" está ligado no Supabase, então o e-mail sai pelo servidor do app, já corrigido. Não precisa colar o modelo reserva.

### Testar entrada, cadastro e consentimento num aparelho de verdade

As mudanças de login, cadastro, recuperação de senha, mensagens de erro, tela de aceite dos termos e privacidade no Perfil do celular foram verificadas só com testes automáticos. Ninguém abriu o app para conferir.

**O que fazer:** Depois do deploy, no celular: crie uma conta nova e confirme pelo e-mail (deve vir só o botão); tente cadastrar um e-mail que já tem conta (deve aparecer a tela "confirme seu e-mail", sem erro); erre a senha no login (mensagem no idioma certo); abra Perfil > Privacidade e ligue e desligue cada opção; peça a redefinição de senha e use o código.

**Arquivos:** `src/screens/LoginScreen.jsx`, `src/screens/SignupScreen.jsx`, `src/screens/ForgotPasswordScreen.jsx`, `src/screens/ConsentRefreshScreen.jsx`, `src/screens/ProfileSheet.jsx`

## 2. Conferências e limpezas em produção

Consultas e verificações nos painéis (Supabase, Stripe, lojas). Nenhuma impede o deploy, mas algumas podem envolver dinheiro de alguém.

### Convite vitalício por cima de assinatura paga: conferir casos antigos (A1)

Já corrigido no código: quem paga pelo Stripe e resgata um convite gratuito tem a assinatura cancelada na hora. Quem assina pela loja recebe uma mensagem pedindo que cancele lá primeiro, e o convite continua valendo. Avisos atrasados da loja também não desligam mais o vitalício. Faltam duas coisas suas: quem ganhou o vitalício antes da correção pode continuar sendo cobrado, ou pode ter perdido o acesso por causa de um aviso da loja. E o cancelamento no Stripe é imediato, sem devolver o valor do período que ainda não foi usado.

**O que fazer:** Decida se quer devolver ou ratear o valor não usado (no Stripe: Clientes > a pessoa > pagamento > Reembolsar). Depois rode no SQL Editor do Supabase: `SELECT user_id, status, billing_provider, stripe_subscription_id FROM subscriptions WHERE access_type = 'lifetime' AND stripe_subscription_id IS NOT NULL;` procure cada stripe_subscription_id no Stripe (Cobranças > Assinaturas) e cancele as que ainda estiverem ativas. Para achar quem perdeu o vitalício: `SELECT user_id, status, billing_provider FROM subscriptions WHERE access_type = 'lifetime' AND status <> 'active';` e, para cada caso confirmado: `UPDATE subscriptions SET status = 'active', updated_at = now() WHERE user_id = '<user_id>' AND access_type = 'lifetime';`

**Arquivos:** `api/_lib/invites.js`, `api/redeem-invite-code.js`, `api/apply-pending-invite.js`, `api/google-play-rtdn.js`, `api/apple-server-notifications.js`, `src/screens/UpgradeScreen.jsx`

### Convites de desconto gastos por checkouts abandonados (A6)

Já corrigido: o convite de desconto agora só conta como usado quando o pagamento fecha no Stripe. Antes, bastava abrir o checkout e fechar a aba para o desconto sumir do app. Convites gastos assim antes da correção continuam marcados como usados.

**O que fazer:** Se quiser devolver esses convites, rode no SQL Editor do Supabase: `SELECT i.id, i.email, i.code, i.claimed_at FROM admin_invites i LEFT JOIN subscriptions s ON s.user_id = i.claimed_by WHERE i.kind = 'discount' AND i.status = 'claimed' AND (s.user_id IS NULL OR s.billing_provider IS DISTINCT FROM 'stripe');` Confira no Stripe que a pessoa nunca pagou e depois reabra cada convite: `UPDATE admin_invites SET status = 'pending', claimed_by = NULL, claimed_at = NULL WHERE id IN ('<id1>', '<id2>');`

**Arquivos:** `api/create-checkout-session.js`, `api/stripe-webhook.js`

### Cortesias que deveriam ter vencido e continuam valendo (A-x1)

Já corrigido: se a reversão de uma cortesia vencida falhava, ela era marcada como encerrada mesmo assim, e a pessoa ficava com o Premium grátis para sempre. Agora a tarefa diária tenta de novo no dia seguinte. Casos que aconteceram antes da correção continuam com acesso.

**O que fazer:** Rode no SQL Editor do Supabase: `SELECT g.id, g.user_id, g.kind, g.expires_at, g.revoked_at FROM access_grants g JOIN subscriptions s ON s.user_id = g.user_id WHERE g.revoked_at IS NOT NULL AND s.access_type = 'free' AND s.status = 'active' AND NOT EXISTS (SELECT 1 FROM access_grants g2 WHERE g2.user_id = g.user_id AND g2.revoked_at IS NULL AND (g2.expires_at IS NULL OR g2.expires_at > now()));` Para cada caso confirmado: `UPDATE subscriptions SET status = 'none', updated_at = now() WHERE user_id = '<user_id>' AND access_type = 'free';`

**Arquivos:** `api/expire-access-grants.js`

### Conferir no Stripe se existe link de pagamento avulso antes de apagar código (D2)

O servidor ainda tem um trecho que libera acesso para compras avulsas (pagamento único) feitas fora do app. O app não cria esse tipo de compra, mas se houver um 'Payment Link' ativo no Stripe, apagar esse trecho faria quem pagar ficar sem acesso.

**O que fazer:** No Stripe Dashboard, abrir Payment Links (Links de pagamento) e Produtos, e confirmar que não há link ativo nem preço de pagamento único apontando para este app. Se não houver, o trecho upsertFromOneTimeSession em `api/stripe-webhook.js` pode ser removido (trocar por um console.error para compras avulsas inesperadas).

**Arquivos:** `api/stripe-webhook.js`

### Planos antigos 'Premium + IA' ainda podem estar à venda nas lojas (D3)

O app ainda reconhece os produtos antigos premium_ai porque versões antigas do app de iPhone ainda podem comprá-los. Se esses produtos continuarem à venda na App Store e o código for removido, a pessoa paga e não recebe acesso.

**O que fazer:** No App Store Connect: App > Monetização > Assinaturas, abrir com.jesuscorner.app.premium_ai.monthly e .annual e retirar da venda. No Play Console: Monetizar > Produtos > Assinaturas, desativar os planos básicos premium-ai-monthly e premium-ai-annual. Depois de retirados e sem versões antigas em uso, apagar LEGACY_STORE_TIERS em `src/billing/storeTiers.js` e a linha 31 de `scripts/test-assinatura.mjs`. Enquanto isso, corrigir o comentário em storeTiers.js:49-53 (o motivo real são compras novas de versões antigas do iPhone, não renovações).

**Arquivos:** `src/billing/storeTiers.js`, `scripts/test-assinatura.mjs`

### Resumo da leitura e sugestões de pergunta podem gerar IA paga a cada pedido (R-x1)

O resumo da leitura e as sugestões de pergunta foram pensados para serem gerados uma vez por trecho e depois servidos pelo cache da Vercel. Mas o app manda o login da pessoa em cada pedido, e o cache da Vercel pode não guardar respostas a pedidos com login. Nesse caso, cada pessoa que abre o mesmo trecho dispara uma nova chamada de IA paga, que também gasta a cota mensal de IA dela.

**O que fazer:** Teste em produção. Abra o app no navegador do computador com uma conta Premium e abra as ferramentas do desenvolvedor, na aba Rede (Network). Abra duas vezes o resumo do mesmo trecho (de preferência com duas contas) e veja o cabeçalho 'x-vercel-cache' da chamada /api/generate-reading-summary. Se a segunda vez mostrar HIT, está certo e o item pode ser descartado. Se mostrar sempre MISS, decida entre duas opções: (a) pedir um cache no banco, com uma migração nova de duas tabelas que só o servidor grava; ou (b) aceitar o custo e trocar o cabeçalho para um cache privado, só no aparelho.

**Arquivos:** `api/generate-reading-summary.js`, `api/suggest-passage-questions.js`, `src/aiChat/readingSummaryStore.js`, `src/aiChat/passageQuestionStore.js`

### Conferir avisos antigos de 'resumo semanal' não lidos antes de limpar código (X6)

A versão de cabeçalho do sino já foi removida. Ficou de propósito o tratamento do tipo antigo de aviso 'weekly_digest', porque pode haver avisos antigos não lidos em produção. Sem esse código, tocar num deles só o marcaria como lido, sem abrir nada. O app apaga sozinho avisos com mais de 90 dias, e esse tipo não é criado desde antes de outubro de 2026, então a partir de janeiro de 2027 não deve sobrar nenhum.

**O que fazer:** Rodar no Supabase (SQL Editor): `select count(*) from notifications where type = 'weekly_digest' and read = false;` Se der 0, as linhas de weekly_digest em `src/components/NotificationBell.jsx` (47-49 e o trecho do ícone na linha 97) podem ser apagadas. Se der mais que 0, rodar antes: `update notifications set read = true where type = 'weekly_digest' and read = false;` Alternativa: esperar até janeiro de 2027, quando a limpeza automática de 90 dias já terá apagado essas linhas, e então remover o código.

**Arquivos:** `src/components/NotificationBell.jsx`, `api/retention.js`

### Pedidos de oração antigos ainda guardados por extenso no histórico da IA (T-x5)

O app agora guarda só '[pedido de oração]' e '[rascunho]' quando a IA ajuda a escrever um pedido. Registros criados antes da correção ainda têm o texto pessoal completo; eles somem sozinhos em até 60 dias, mas podem ser apagados agora.

**O que fazer:** Opcional, depois que a versão nova estiver publicada na Vercel, no SQL Editor do Supabase: `UPDATE text_ai_chats SET content = '[pedido de oração]' WHERE passage_key = 'prayer_request' AND role = 'user' AND content <> '[pedido de oração]';` `UPDATE text_ai_chats SET content = '[rascunho]' WHERE passage_key = 'prayer_request' AND role = 'assistant' AND content <> '[rascunho]';`

**Arquivos:** `api/compose-prayer-request.js`, `api/retention.js`

### Passos ligados mas sem nenhum dia, salvos antes da correção

Antes, desmarcar o último dia de um passo no Ajustar deixava o passo ligado sem nenhum dia, e ele nunca aparecia. Isso já não acontece, porque agora o passo é desligado. Mas quem já tinha salvo assim continua com esse passo "fantasma".

**O que fazer:** Opcional: veja quantas contas têm esse caso rodando no Supabase (SQL Editor): `select d.user_id, e.k as passo from public.user_data d, jsonb_each(d.step_days) as e(k, v) where jsonb_typeof(d.step_days) = 'object' and jsonb_typeof(e.v) = 'array' and d.routine_modules ? e.k and not exists (select 1 from jsonb_array_elements(e.v) x where x = 'true'::jsonb);` Se forem poucas, a própria pessoa resolve no Ajustar. Se forem muitas, peça um acerto único.

**Arquivos:** `src/meuPlano/ajustarMath.js`, `src/routine/stepDaysStore.js`

## 3. Decisões de produto

Todas decididas em 9/12/2026. O que pedia código foi feito no branch `claude/practical-carson-ym5r5g`. As migrações 0090, 0091 e 0092 ainda precisam ser aplicadas em produção.

| Item | Decisão | Situação |
| --- | --- | --- |
| Sair desconecta todos os aparelhos (SH10) | "Sair" vale só para o aparelho; quando a sessão cai sozinha, a tela de entrar diz "Sua sessão foi encerrada. Entre de novo para continuar." | Feito |
| Abrir sem internet leva para a tela de entrar | Tela "Sem conexão" com "Tentar de novo"; recarrega sozinha quando a internet volta | Feito |
| Sino só no desktop (SH8) | Sino no topo do Hoje no celular | Feito |
| App de iPhone não funciona (SH4) | Site embutido chamando a API de produção (caminho b) | Código feito (helper da API, CORS em `middleware.js`, `MainViewController.swift`). Falta o Xcode: ver `docs/ios-passos-no-xcode.md` |
| Botões "Quem entra" (X12) | Texto fixo explicando como se entra | Feito |
| "Aviso do grupo" sem envio (X13) | Chave escondida até existir o envio | Feito |
| Áudio para ao fechar Ferramentas (R9) | Mini-player acima do rodapé da leitura | Feito |
| Amizade por e-mail revela conta (C4) | Quem pede por e-mail só vê o pedido quando for aceito | Feito; migração 0090 |
| Removido volta por convite de amigo (C12) | Só um moderador traz de volta | Feito; migração 0090 |
| Ordem cronológica sem pagar (A-x5) | Sem Premium segue na ordem bíblica; a escolha volta a valer ao assinar | Feito |
| Novo aceite apaga as opcionais (A-x6) | As caixas vêm marcadas com a escolha anterior | Feito (vale confirmar com quem cuida da LGPD) |
| Bloquear não para a cobrança (S9) | Cancela no Stripe na hora, sem reembolso; loja: o painel avisa que a pessoa cancela pela loja | Feito |
| Validação de data de nascimento parada (D8) | Removida | Feito |
| Recursos de trial no painel (D12) | Removidos (nenhuma assinatura 'trialing' no banco) | Feito; falta conferir "Trialing" no Stripe |
| Resumo semanal sem texto não é refeito | Fica como está | Decidido, nada a fazer |
| Formatos antigos dão erro (N8) | Saíram da tela antiga de criar estudo; "Refazer" manda a duração | Feito |
| Limite de 4 estudos burlável (N14) | Toda geração que deu certo gasta uma vaga | Feito; migração 0091 |
| Anotações antigas não saem da sala (N9) | Fica como está | Decidido, nada a fazer |
| "Guardadas na Biblioteca" (N15) | Texto novo e o toque abre aquele estudo | Feito |
| Meta da semana e Ajustar (T1) | Meta = dias de leitura escolhidos (1 a 7); só estudo conta pelos dias de estudo; Hoje e Meu Plano contam igual; escolhas do cadastro inicial passam para a conta | Feito; migração 0092 |
| Métricas com "Minha ordem" (T7) | A frase fala só dos livros escolhidos | Feito |
| Pastas de handoff (40 MB) | Apagadas | Feito |

## 4. Código que ficou para depois

Correções que não entraram na varredura: são maiores, precisam de migração nova ou de teste num aparelho. Estão em ordem de importância dentro de cada área.

### Compra no Google Play não é confirmada junto ao Google e não tem recuperação (A2)

Quando a compra pelo Play for ligada, o servidor grava a assinatura mas nunca avisa o Google que recebeu a compra (o chamado acknowledge). Sem esse aviso, o Google devolve o dinheiro sozinho em uns 3 dias e a pessoa perde o Premium. Se a verificação falhar no meio do caminho, nada recupera a compra, e o app trata qualquer erro como "a pessoa desistiu", sem mostrar mensagem nenhuma. Hoje isso ainda não acontece: o projeto Android no repositório não tem a biblioteca de cobrança do Play.

**O que fazer:** Antes de ligar a compra pelo Play, falta código: (1) em `api/_lib/googlePlay.js`, criar a função de acknowledge e chamá-la em `api/verify-google-play-purchase.js`, só depois de gravar a assinatura; (2) em `api/google-play-rtdn.js`, fazer o mesmo como reforço e criar a linha da assinatura quando ela não existir, usando o id da pessoa que vem na compra (sem mexer em linha vitalícia); (3) em `src/billing/subscriptionStore.js`, parar de transformar todo erro em 'user_cancelled' e mostrar um aviso em UpgradeScreen.jsx. No Play Console, dar à conta de serviço a permissão "Gerenciar pedidos e assinaturas", gerar o app Android de novo com bubblewrap (para entrar a cobrança do Play) e testar com uma conta de teste de licença.

**Arquivos:** `api/_lib/googlePlay.js`, `api/verify-google-play-purchase.js`, `api/google-play-rtdn.js`, `src/billing/subscriptionStore.js`, `src/screens/UpgradeScreen.jsx`, `android-twa/twa-manifest.json`

### Período de carência da loja tira o Premium antes da hora (A10)

Quando o cartão de quem assina pela App Store ou pelo Google Play falha, a loja dá alguns dias de carência em que a pessoa deveria continuar com acesso. O app trata esse estado como "pagamento atrasado" e corta o Premium na hora. Só acontece de fato se a carência estiver ligada na loja.

**O que fazer:** Falta trocar duas linhas, e a troca é segura mesmo que a carência esteja desligada: em `api/_lib/apple.js`, o status 4 passa a valer 'active'; em `api/_lib/googlePlay.js`, SUBSCRIPTION_STATE_IN_GRACE_PERIOD passa a valer 'active'. Acrescentar esses dois casos em `scripts/test-cancelamento.mjs`. A regra do Stripe (atrasado = sem acesso) continua igual. Para saber se isso já afeta alguém hoje, confira na App Store Connect (App > Assinaturas > Billing Grace Period) e no Play Console (Monetizar > Assinaturas > planos premium-monthly e premium-annual > período de carência).

**Arquivos:** `api/_lib/apple.js`, `api/_lib/googlePlay.js`, `scripts/test-cancelamento.mjs`

### Escolhas e consentimentos de cadastro não confirmado caem na conta de outra pessoa (A5)

Uma parte já foi corrigida: se alguém tenta cadastrar um e-mail que já tem conta, o app não guarda mais nada no aparelho. Falta o outro caso: alguém começa um cadastro com um e-mail novo, não confirma, e depois entra com outra conta no mesmo aparelho. O plano, a ordem de leitura e os minutos do cadastro abandonado são gravados por cima dessa outra conta, e os consentimentos marcados nele (inclusive IA e e-mails de novidades) são registrados como se fossem dela, o que é um risco de LGPD.

**O que fazer:** Falta código: em `src/onboarding/pendingOnboardingChoices.js`, guardar o e-mail do cadastro junto com as escolhas e só aplicá-las quando o e-mail de quem entrou for o mesmo, limpando sempre. Em `src/App.jsx` (linhas 1068 e 2431), passar o e-mail do usuário para applyPendingOnboardingChoices; em `src/screens/SignupScreen.jsx:107`, passar user.email. Fazer o mesmo com os consentimentos pendentes em `src/privacy/consent.js` (chave jc_pending_consents, enviada em App.jsx:1143 e AuthScreen.jsx:62). Dados pendentes antigos sem e-mail devem ser descartados. Decisão opcional sua: hoje, para não revelar quem tem conta, o app não diz que o e-mail já está cadastrado; se preferir avisar, é uma linha em SignupScreen.

**Arquivos:** `src/onboarding/pendingOnboardingChoices.js`, `src/privacy/consent.js`, `src/App.jsx`, `src/screens/SignupScreen.jsx`, `src/screens/AuthScreen.jsx`

### Lembretes da conta antiga continuam chegando se a sessão cair sozinha (SH5)

Ao tocar em Sair, o aparelho já para de receber os lembretes da conta, e a próxima conta consegue ligar os próprios lembretes mesmo que a anterior tenha deixado a inscrição para trás. Falta um caso: quando a sessão cai sozinha (a pessoa saiu em outro aparelho ou o acesso foi revogado), este aparelho continua recebendo os lembretes e o resumo semanal da conta que saiu, até alguém ligar os lembretes de novo. Mudança de comportamento que já vale: sair desliga os lembretes neste aparelho, e quem entrar de novo precisa religá-los em Perfil.

**O que fazer:** Em `src/App.jsx`, no efeito de onAuthEvent (ramo SIGNED_OUT, linhas 1171-1172), cancelar também a inscrição de push no navegador: navigator.serviceWorker.ready → pushManager.getSubscription() → subscription.unsubscribe(), com limite de tempo e ignorando erros. Não tentar apagar a linha no banco, porque já não há sessão; a linha antiga é apagada pelo envio de lembretes quando o serviço de push responder 404/410.

**Arquivos:** `src/App.jsx`, `src/notifications/pushStore.js`

### Autor de post anônimo ainda pode ser descoberto lendo as tabelas direto (C2)

A lista de "pedidos para orar" já esconde quem fez um pedido anônimo (depende da 0089). Continua aberto: quem chama a API do banco direto (fora do app) consegue ler o id real de quem fez um pedido de oração anônimo e de quem escreveu no mural ou na sala do capítulo e depois saiu do grupo (posts que viram "Anônimo"). No mural e na sala, o próprio app ainda baixa o nome real junto e só o esconde na tela.

**O que fazer:** Criar funções no banco (SECURITY DEFINER) para ler o mural e a sala do capítulo devolvendo autor e nome nulos quando o post é anônimo e não é seu, mais um campo is_mine, e trocar getComments em `src/groups/commentsStore.js` (linha 18) e getRoomPosts em `src/groups/chapterRoomStore.js` (linha 45) para elas. Os pedidos de oração de outros já são lidos por função; falta trocar getMyPrayerRequestIds em `src/groups/prayerRequestsStore.js` (linha 175, que filtra por user_id) por uma função. Só depois tirar o acesso à coluna user_id das três tabelas (revoke select (user_id) ... from authenticated), testando antes cada política que consulta essas tabelas ("orei", apagar de moderador, comentários de oração).

**Arquivos:** `src/groups/commentsStore.js`, `src/groups/chapterRoomStore.js`, `src/groups/prayerRequestsStore.js`, `supabase/migrations/`

### Limite de IA pode ser furado com vários pedidos ao mesmo tempo (S2)

A validação de entrada já foi feita (livro precisa ser válido, perguntas limitadas a 300 caracteres, nome em inglês vem do mapa do servidor). O que falta: o gasto só é registrado depois que a IA responde, então um assinante que dispare muitos pedidos em paralelo pode passar do limite mensal e do limite de 40 mensagens por dia antes de o contador subir. Risco baixo (exige conta paga e abuso intencional).

**O que fazer:** Criar uma função no banco (nova migração), por exemplo reserve_ai_usage(user, month, est_micros, limit), que reserve o custo estimado de forma atômica e devolva falso se passar do limite; meterAi em `api/_lib/aiBudget.js` passa a reservar antes e acertar o valor real no fim. Para o limite diário de 40 do chat (`api/chat-about-text.js`), contar e inserir na mesma função. Opcional: definir maxOutputTokens no wrapper `api/_lib/ai.js`. Depois, aplicar a migração no Supabase.

**Arquivos:** `api/_lib/aiBudget.js`, `api/chat-about-text.js`, `api/_lib/ai.js`, `supabase/migrations/`

### Resumo, sugestões e pergunta da semana são gerados e pagos a cada pessoa (S1)

O resumo da leitura, as sugestões de pergunta e a pergunta da semana são iguais para todo mundo que lê o mesmo trecho, mas o app gera de novo (e paga a IA de novo) para cada assinante, porque o cache da Vercel não funciona em pedidos com login. Isso aumenta o custo e consome o limite mensal de IA de cada pessoa à toa. Além disso, essas respostas (e o contexto do capítulo) são marcadas como 'públicas' para cache, o que é errado para conteúdo que exige login.

**O que fazer:** Criar uma nova migração com uma tabela de cache só para o servidor (ex.: ai_shared_cache com kind, key, lang, payload e unique(kind, key, lang)), no mesmo modelo de chapter_contexts. Em `api/generate-reading-summary.js`, `api/suggest-passage-questions.js` e `api/suggest-weekly-question.js`: procurar no cache antes de chamar a IA, devolver sem cobrar se achar, e gravar (com await) quando gerar. Nesses três e em `api/generate-chapter-context.js`, trocar o cabeçalho 'public, max-age=0, s-maxage=2592000, ...' por 'private'. Depois, aplicar a migração no Supabase.

**Arquivos:** `api/generate-reading-summary.js`, `api/suggest-passage-questions.js`, `api/suggest-weekly-question.js`, `api/generate-chapter-context.js`, `supabase/migrations/`

### O arquivo principal do app está perto do limite do modo offline

O app guarda os arquivos no aparelho para funcionar sem internet, e cada arquivo pode ter no máximo 4 MiB (cerca de 4,19 MB). O arquivo principal do JavaScript já tem cerca de 3,86 MB. Se passar do limite, o build continua saindo, mas esse arquivo deixa de ser guardado e o app instalado para de abrir sem internet.

**O que fazer:** Dividir o código em partes carregadas sob demanda (por exemplo, com import() nas telas pesadas, como o painel admin) para o arquivo principal encolher. Até lá, conferir o tamanho de dist/assets/index-*.js a cada build. Aumentar o limite em vite.config.js é possível, mas deixa a primeira instalação mais pesada.

**Arquivos:** `vite.config.js`, `src/App.jsx`

### Botão Voltar do Android fecha o app em vez de voltar uma tela (SH3)

No Android (app instalado ou navegador), o botão ou gesto Voltar do sistema não leva à tela anterior do app. Ele fecha o app ou, depois de um pagamento ou de um login com Google, volta para a página externa. O app não registra a navegação interna no histórico do navegador.

**O que fazer:** Trabalho de código ainda não começado. Em `src/App.jsx`, só no Android instalado: colocar uma entrada no histórico e tratar o evento popstate com uma rotina de voltar (fechar a folha aberta; senão voltar à tela anterior; senão ir para Hoje; senão deixar o app sair). Essa rotina precisa respeitar o que cada tela faz ao voltar: Reflexão salva a nota (ReflectionScreen.jsx:339), Oração sai do modo guiado (PrayerScreen.jsx:168), e há subtelas internas na Jornada, na Biblioteca e na Comunidade. Depois, testar num aparelho Android real, porque esse comportamento não dá para conferir só pelo código.

**Arquivos:** `src/App.jsx`, `src/screens/ReflectionScreen.jsx`, `src/screens/PrayerScreen.jsx`

### Releitura de capítulo já marcado não conta no desafio do grupo (C7)

Quem entra num desafio de grupo e relê um capítulo que já tinha marcado como lido antes não vê esse capítulo contar no desafio. O app só registra no desafio os capítulos que viram "lidos" pela primeira vez, e para um capítulo já marcado a tela de leitura não registra nada ao concluir.

**O que fazer:** Em `src/App.jsx`, passar para recordChallengeProgressForNewlyDoneKeys todos os capítulos marcados na ação (não só os novos) em toggleSession (~linha 2965), na marcação de capítulo (~linha 3012) e em markChaptersManuallyFor (~linha 3042); gravar de novo é seguro, porque recordChallengeProgress junta sem duplicar. Em `src/screens/ReadingBlockView.jsx` (linhas 406 e 425, que só chamam onToggleSession se o trecho não estiver concluído), registrar o progresso do desafio também quando o capítulo já estava marcado e faz parte de um desafio ativo.

**Arquivos:** `src/App.jsx`, `src/screens/ReadingBlockView.jsx`, `src/groups/challengesStore.js`

### Abrir link de amigo envia pedido de amizade sem avisar a pessoa (SH7)

Quem abre um link /d/usuario já logado (ou entra logo depois) envia automaticamente um pedido de amizade para o dono do link. Nenhuma mensagem na tela diz que o pedido foi enviado ou que falhou. Assim, a pessoa pode mandar um pedido sem saber.

**O que fazer:** Em `src/App.jsx`, nos dois lugares que chamam redeemPendingFriendUsername (linhas 1104 e 2460), usar o resultado. Se deu certo, mostrar 'Pedido enviado.' (o texto já existe em translations.js, addFriends.requestSent) ou abrir Comunidade na seção de amigos. Se falhou, mostrar um aviso curto (texto novo em pt e en). Decisão opcional sua: pedir confirmação antes de enviar ('Adicionar @fulano?').

**Arquivos:** `src/App.jsx`, `src/friends/inviteLinkStore.js`, `src/i18n/translations.js`

### Denúncia mostra a hora errada e ainda há erros técnicos crus em telas do grupo (C15)

Já corrigido: frases prontas do desafio traduzidas, plurais ("1 mensagem", "Quer te acompanhar"), fim do desafio às 23:59 e erros traduzidos em membros e denúncias. Falta: na tela de denúncia, a linha "no mural · {quando}" mostra a hora da denúncia, não da mensagem, e diz "mural" mesmo quando a mensagem é da sala do capítulo; se a denúncia não carrega, a tela fica em branco. E três pontos ainda mostram o texto técnico do banco, inclusive para o membro silenciado que tenta comentar num pedido de oração depois da 0089.

**O que fazer:** Em `src/screens/ReportedMessageScreen.jsx:132`, trocar o rótulo para "denunciada {quando}" (ou buscar o created_at da mensagem em getGroupReportDetail pelo message_kind/message_id) e escolher o texto pelo message_kind. Em `src/groups/reportsStore.js:58`, lançar o erro em vez de devolver null, para a tela mostrar groupReport.loadError. Em `src/screens/PrayerRequestDetailScreen.jsx:89` e `src/screens/GroupAdminScreen.jsx:135` e :155, mostrar uma mensagem traduzida e deixar err.message só no console.error.

**Arquivos:** `src/screens/ReportedMessageScreen.jsx`, `src/groups/reportsStore.js`, `src/screens/PrayerRequestDetailScreen.jsx`, `src/screens/GroupAdminScreen.jsx`

### Grupo que não existe mais deixa a tela do celular sem botão de voltar (C-x1)

O "tem certeza?" antes de tornar alguém admin já foi feito. Falta: se o app tenta abrir um grupo que não está mais na lista da pessoa (foi removida, abriu por uma notificação antiga ou o carregamento falhou), no celular aparece só a tela vazia "nenhum grupo", sem botão de voltar.

**O que fazer:** Em `src/screens/GroupsScreen.jsx`, perto da linha 76, adicionar um efeito que limpa o grupo aberto quando a lista já carregou e o grupo não está nela, por exemplo useEffect(() => { if (loaded && openGroupId && !openGroup) setOpenGroupId(null) }, [loaded, openGroupId, openGroup]). Cuidado: loaded não volta a false no reload, então é preciso não fechar o grupo recém-criado (handleCreateGroup, linha 91) antes do recarregamento terminar; a alternativa mais simples é passar onBack={() => setOpenGroupId(null)} para GroupsEmptyState (linha 154) com um botão de voltar visível no celular.

**Arquivos:** `src/screens/GroupsScreen.jsx`, `src/screens/GroupMembersScreen.jsx`

### Cartão do plano do grupo diz "1 pessoas fazendo" (plural errado) (C14)

A contagem real de quem aceitou o plano do grupo já está pronta (passa a valer com a 0089; até lá a tela mostra 1 sem quebrar). Falta o ajuste de texto: quando só uma pessoa aceitou, o cartão mostra "1 pessoas fazendo" / "1 people doing it", o que acontece sempre antes da 0089 e com frequência depois.

**O que fazer:** Em `src/i18n/translations.js`, criar authorByGroupOne ('{author} · 1 pessoa fazendo' / '{author} · 1 person doing it') ao lado de authorByGroup (linhas 2306 e 5847), e em `src/screens/AddStudyScreen.jsx:326` usar a versão One quando acceptedCount for 1.

**Arquivos:** `src/i18n/translations.js`, `src/screens/AddStudyScreen.jsx`, `src/groups/groupPlansStore.js`

### Voltar do cadastro faz a pessoa refazer todo o questionário inicial (A-x4)

Se a pessoa chega ao cadastro e toca em Voltar, o questionário inicial recomeça do zero e todas as respostas se perdem. E se ela tinha escolhido a ordem cronológica e, refazendo, escolhe a bíblica, o plano cronológico antigo continua gravado.

**O que fazer:** Falta código: em `src/App.jsx`, guardar as respostas ao voltar do cadastro e passá-las para o OnboardingFlow como respostas iniciais. Em `src/screens/OnboardingFlow.jsx`, começar cada pergunta com a resposta guardada e abrir direto no último passo. Em finishOnboarding (`src/App.jsx`), chamar persistActiveAltPlan(null, null) quando a escolha não for cronológica.

**Arquivos:** `src/App.jsx`, `src/screens/OnboardingFlow.jsx`

### Bíblia em inglês (NLT): 22 versículos faltando e tabelas de Números embaralhadas (R6)

Quem lê em inglês não vê 22 versículos, porque o texto deles não está no arquivo. Em Números 1 e 2, o texto das tabelas de tribos aparece grudado ou no número de versículo errado. Exemplo: Números 1:6 mostra 'Tribe LeaderReuben Elizur son of Shedeur...'. O português (NVT) está completo. Nada disso mudou desde a varredura.

**O que fazer:** Falta corrigir o script `scripts/build-bible-text.mjs` (função walkBlockItems) em três pontos: guardar o texto de faixas como '20-21' no primeiro versículo, separar as células das tabelas, e avisar em vez de descartar sem aviso texto que vem sem número de versículo. Depois é preciso rodar o script de novo, rodar também o `scripts/build-bible-search-index.mjs`, e trocar em `src/sw.js` o nome do cache de 'bible-text-cache-v2' para 'bible-text-cache-v3', para os aparelhos baixarem os arquivos novos. Para rodar o script, você precisa fornecer a chave API_BIBLE_KEY (conta em api.bible com licença da NLT) e uma máquina com acesso a rest.api.bible.

**Arquivos:** `scripts/build-bible-text.mjs`, `scripts/build-bible-search-index.mjs`, `public/bible-text/en-nlt/numbers.json`, `src/sw.js`

### Resumo semanal: falta agendar novas tentativas no domingo (S4)

O envio do resumo semanal já lê todo mundo em ordem estável, não joga fora a semana se o texto escrito falhar e para sozinho antes do limite de tempo. Mas, se parar no meio (muita gente), quem ficou para trás só recebe se a função rodar de novo no mesmo domingo, e hoje existe um único horário agendado (23:00 UTC).

**O que fazer:** Em vercel.json, dentro de "crons", acrescentar três entradas para o mesmo endereço, com 10 minutos de distância (nunca sobrepostas): {"path": "/api/send-weekly-digest", "schedule": "10 23 * * 0"}, {"path": "/api/send-weekly-digest", "schedule": "20 23 * * 0"} e {"path": "/api/send-weekly-digest", "schedule": "30 23 * * 0"}. Quem já recebeu é pulado automaticamente. Depois, publicar na Vercel.

**Arquivos:** `vercel.json`, `api/send-weekly-digest.js`

### Aviso enviado pelo painel: falha ao carregar aparelhos não aparece na tela (S5)

O cálculo de leitura dos grupos grandes e o envio de push em massa já foram corrigidos, e a tela de grupos mostra '—' quando a leitura não carrega. Falta um detalhe: quando o servidor não consegue carregar a lista de aparelhos de parte dos destinatários, ele avisa (pushError), mas o painel ignora o aviso e mostra só os números, como se tudo tivesse dado certo.

**O que fazer:** Em `src/screens/AdminScreen.jsx`, no resultado do envio (perto da linha 990), mostrar uma linha de alerta quando result.pushError for verdadeiro (ex.: 'Alguns aparelhos não puderam ser carregados; parte das notificações pode não ter saído'). Na tela de envio do celular (AdminMobileShell.jsx, função submit perto da linha 1135), guardar o retorno de sendBroadcast e mostrar o mesmo alerta em vez de só 'enviado'.

**Arquivos:** `src/screens/AdminScreen.jsx`, `src/screens/AdminMobileShell.jsx`, `api/admin/broadcast.js`

### Exportar registro de moderação corta em 1.000 linhas (S6)

As listas grandes do painel, dos lembretes e dos alertas já são lidas por inteiro. Sobrou o botão 'Exportar registro de moderação': ele traz no máximo as 1.000 ações mais recentes, embora o código diga que é o registro completo. O registro fica guardado por 24 meses, então esse número pode ser passado com o tempo e o arquivo sai incompleto sem aviso.

**O que fazer:** Em `api/admin/moderation.js`, na função exportLog, trocar a consulta com .limit(1000) por fetchAllPaged (de `api/_lib/paged.js`) com order ['created_at', 'id'] e inverter a lista no fim (para manter a mais recente primeiro). Se preferir manter o corte, mudar o texto do botão para 'últimas 1.000 ações'.

**Arquivos:** `api/admin/moderation.js`, `src/i18n/translations.js`

### Painel admin carrega as duas versões (computador e celular) ao mesmo tempo (S15)

Já foi feito: a lista de pagamentos pendentes aparece na visão geral, 'grupos ativos' virou 'total de grupos' e o custo de IA do dia está marcado como estimado. Falta: o painel monta a versão de computador e a de celular juntas (só esconde uma pelo visual), então as métricas são buscadas duas vezes e cada abertura do painel aparece duplicada no registro de acesso do admin.

**O que fazer:** Em `src/screens/AdminScreen.jsx`, montar só uma das duas versões, escolhida por um matchMedia com o mesmo ponto de quebra do index.css (classes hide-on-mobile/hide-on-desktop), em vez de renderizar as duas e esconder por CSS. Opcional: em `api/admin/metrics.js`, somar ai_usage_monthly.cost_micros do mês atual para mostrar o custo real do mês ao lado do estimado do dia.

**Arquivos:** `src/screens/AdminScreen.jsx`, `src/screens/AdminMobileShell.jsx`, `api/admin/metrics.js`

### Documento de LGPD não cita as conversas com a IA

As conversas com a IA sobre o texto (e os rascunhos de pedido de oração) são conteúdo pessoal guardado por 60 dias, mas o documento de privacidade interno não lista essa tabela; ele ainda fala de tabelas de IA que não existem (ai_conversations e ai_messages).

**O que fazer:** Em `docs/lgpd.md`, acrescentar text_ai_chats na tabela 'Dados sensíveis' (perto da linha 100), com a retenção de 60 dias definida em `api/retention.js`, e na seção 6 trocar ai_conversations/ai_messages por text_ai_chats.

**Arquivos:** `docs/lgpd.md`

### Passagens famosas da busca aparecem em português para quem usa em inglês (N10)

Quase tudo deste item já está traduzido: o botão "Abrir…", o tipo da busca recente, o nome do livro nos estudos e o tipo de pregação na busca da Biblioteca. Falta uma parte. A lista "Passagens mais procuradas" e a busca por nome de passagem (ex.: "O filho pródigo") só têm nomes em português. Quem usa o app em inglês vê esses nomes e precisa digitar em português.

**O que fazer:** Código: acrescentar nomeEn e palavrasEn a cada passagem em `src/data/passagensComNome.js`. Depois usar esses campos quando o idioma for inglês, em `src/screens/BuscaScreen.jsx` (lista de destaque) e em searchPassages, em `src/busca/palavra.js`. Os nomes em inglês são escolhidos a dedo, então você precisa revisar a lista (a lista em português também ainda espera a sua revisão).

**Arquivos:** `src/data/passagensComNome.js`, `src/busca/palavra.js`, `src/screens/BuscaScreen.jsx`

### No iPhone, "Salvar imagem" do dia e PDF das Métricas não salvam (T-x3)

No app do iPhone, o botão "Salvar imagem" da tela de dia concluído e a exportação do PDF das Métricas usam um tipo de download que o iOS ignora. Nada é salvo e nenhum aviso aparece.

**O que fazer:** Código: no iOS, mandar a imagem pela folha de compartilhar do sistema (que tem a opção "Salvar imagem"), como o botão Compartilhar já faz, em `src/routine/dayCompleteImage.js`. Fazer o mesmo com o PDF em `src/metrics/exportMetricsPdf.js`. Depois, você testa num iPhone de verdade. A alternativa nativa (@capacitor/share + @capacitor/filesystem) exige pacotes novos, rodar npx cap sync e enviar uma build nova para a App Store.

**Arquivos:** `src/routine/dayCompleteImage.js`, `src/metrics/exportMetricsPdf.js`, `src/screens/DayShareScreen.jsx`

### Ajustar plano diz "a Bíblia termina em…" para quem usa "Minha ordem"

No rodapé de "Ajustar plano", a frase diz "a Bíblia termina em {data}" mesmo quando a pessoa escolheu só alguns livros. A data já é a dos livros escolhidos, mas o texto fala da Bíblia toda.

**O que fazer:** Código: em weekFooter (`src/meuPlano/ajustarMath.js:222-227`), quando houver livros escolhidos, usar um texto como "seu plano termina em {data}". Isso pede uma chave nova em pt e en em `src/i18n/translations.js`, ao lado de ajBibleEnds (linhas 642 e 4384). A informação de que há livros escolhidos (session.planBooks) deve ser passada a partir de `src/screens/AjustarPlanoScreen.jsx:231`.

**Arquivos:** `src/meuPlano/ajustarMath.js`, `src/screens/AjustarPlanoScreen.jsx`, `src/i18n/translations.js`

### Mudar "Quem vê" e abrir a Bíblia faz a anotação esquecer a mudança

Numa anotação já finalizada, a pessoa pode mudar os grupos em "Quem vê", abrir um versículo na Bíblia e depois voltar. Nesse caso, a página da anotação esquece como estava antes. Ao fechar, os grupos acrescentados não recebem a anotação, e um grupo tirado fica com o post na sala, embora a anotação diga que ele não vê mais.

**O que fazer:** Código: em `src/screens/AnotarScreen.jsx` (openInBible), guardar o retrato de como a anotação estava ao abrir (se já estava finalizada e quais grupos tinha) junto com o 4º argumento que já é passado ao abrir a Bíblia. Ao voltar, reaproveitar esse retrato em vez de tirar um novo (`src/screens/AnotarScreen.jsx:74-77` e o caminho de volta em `src/screens/PaginaDeAnotacao.jsx`).

**Arquivos:** `src/screens/AnotarScreen.jsx`, `src/screens/PaginaDeAnotacao.jsx`

### Texto da linha "Minha assinatura" duplicado em duas telas

O texto que descreve a assinatura no Perfil está copiado em dois lugares (celular e computador). Hoje as duas cópias são iguais, mas já divergiram antes, e uma das telas chegou a mostrar o valor mensal de uma assinatura já cancelada.

**O que fazer:** Mudança pequena e sem urgência: mover a função subscriptionSub para `src/screens/profileSubscription.js` e usá-la em ProfileScreen.jsx e ProfileSheet.jsx.

**Arquivos:** `src/screens/ProfileScreen.jsx`, `src/screens/ProfileSheet.jsx`, `src/screens/profileSubscription.js`
