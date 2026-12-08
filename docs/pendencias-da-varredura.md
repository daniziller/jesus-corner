# Pendências da varredura de dezembro de 2026

Varredura final de bugs e código morto, feita no branch `claude/practical-carson-ym5r5g`. O que foi corrigido está nos commits do branch. Este arquivo lista só o que **ainda depende de alguém**: um passo seu num painel, uma decisão de produto ou um trabalho de código que ficou para depois.

Cada item foi conferido contra o código atual depois das correções. Os itens já resolvidos ou que perderam o sentido foram tirados. O código entre parênteses no título (ex.: A1, C4) é o identificador do achado na varredura.

Nada disto foi testado com uma conta logada no navegador. Vale um teste à mão antes de publicar: entrar, sair, entrar com outra conta, comprar e resgatar um convite.

## 1. Antes de publicar

Passos que precisam acontecer no deploy desta versão, ou logo depois dele.

### Aplicar a migração 0089 (correções da Comunidade) no Supabase de produção (C1)

Hoje, em produção, qualquer membro comum de um grupo consegue se declarar "moderador que está saindo" e passar a moderação para outra pessoa chamando o banco direto. A correção está pronta na migração 0089, junto com outras da Comunidade (C2 parte a, C6, C9, C10, C12, C14), mas nenhuma vale até a 0089 ser aplicada.

**O que fazer:** No painel do Supabase, abra SQL Editor > New query, cole todo o conteúdo de `supabase/migrations/0089_varredura_comunidade.sql` e clique em Run (ou rode `supabase db push`). Para conferir, rode: `select pg_get_functiondef('public.leave_group_with_new_moderator(uuid,uuid)'::regprocedure) ilike '%not_a_moderator%' as ok_c1, exists(select 1 from pg_proc where proname = 'get_group_plan_accepted_counts') as ok_c14;` as duas colunas devem vir true.

**Arquivos:** `supabase/migrations/0089_varredura_comunidade.sql`

### Publicar o servidor todo de uma vez

A correção dos convites de desconto mudou `api/create-checkout-session.js` e `api/stripe-webhook.js` juntos. Se só um deles for publicado, o convite pode ficar marcado como usado sem a pessoa ter pago, ou o desconto pode não ser aplicado.

**O que fazer:** Publicar o branch inteiro num único deploy da Vercel. Depois do deploy, fazer uma compra de teste com um convite de desconto, em modo de teste do Stripe.

**Arquivos:** `api/create-checkout-session.js`, `api/stripe-webhook.js`

### Conferir na Vercel se todas as variáveis do .env.example estão preenchidas

O arquivo .env.example agora lista todas as variáveis que o servidor usa. Se alguma faltar em produção, a falha não aparece para ninguém. Sem CRON_SECRET, os lembretes de leitura, os lembretes de contribuição e os alertas do painel recusam rodar. Sem as chaves VAPID, as notificações não chegam. Sem os segredos do Stripe ou do Google Play, as compras não são confirmadas.

**O que fazer:** Na Vercel, abra o projeto, vá em Settings > Environment Variables (ambiente Production) e confira se cada nome do .env.example existe e está preenchido. Atenção especial a: CRON_SECRET, VAPID_PRIVATE_KEY, VITE_VAPID_PUBLIC_KEY, VAPID_SUBJECT, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRODUCT_ID, GOOGLE_PLAY_SERVICE_ACCOUNT_JSON, GOOGLE_PLAY_RTDN_SECRET, UNSUBSCRIBE_SECRET, RESEND_API_KEY, SEND_EMAIL_HOOK_SECRET e as APPLE_*. API_BIBLE_KEY não precisa estar lá (só serve para scripts locais), e ADMIN_REQUIRE_MFA pode ficar vazia.

**Arquivos:** `.env.example`, `vercel.json`

### E-mail de confirmação de cadastro: conferir o modelo no Supabase (A14)

Já corrigido: o e-mail de confirmação de cadastro pedia para digitar um código que o app não tinha onde receber. Agora ele traz só o botão de confirmar. Isso vale para o e-mail enviado pelo servidor do app. O modelo reserva, que o Supabase usa se o envio próprio estiver desligado, precisa ser colado à mão.

**O que fazer:** No painel do Supabase, abra Authentication > Hooks e veja se o "Send Email Hook" está ligado. Se estiver, não precisa fazer mais nada. Se não estiver, abra Authentication > Emails (Email Templates) > Confirm signup e cole o conteúdo do arquivo `supabase/email-templates/confirm-signup.html`.

**Arquivos:** `api/auth-email-hook.js`, `supabase/email-templates/confirm-signup.html`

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

O código depende de uma escolha sua. Cada item diz o que muda em cada opção.

### Sair num aparelho desconecta todos os outros, sem nenhum aviso (SH10)

Quando a pessoa toca em "Sair" no celular, o app encerra a sessão em todos os aparelhos da conta (computador, outro celular). Depois da correção da varredura, esses outros aparelhos voltam para a tela de entrar na hora, sem mensagem nenhuma explicando o que aconteceu.

**O que fazer:** Decida duas coisas. 1) Sair deve valer só para aquele aparelho? Se sim, em `src/auth/authStore.js` troque `supabase.auth.signOut()` por `supabase.auth.signOut({ scope: 'local' })`. 2) Quer um aviso do tipo "Sua sessão foi encerrada, entre de novo" quando a sessão cai sozinha? Se sim, defina o texto em português e inglês para ele ser mostrado na tela de entrar.

**Arquivos:** `src/auth/authStore.js`, `src/App.jsx`

### Abrir o app instalado sem internet leva para a tela de entrar

Abrir o app instalado sem internet mostra a tela de entrar em vez do app, e entrar também não funciona sem rede. A conta não se perde: com internet, tudo volta ao normal. Antes da varredura, o app abria nesse caso, mas com os dados vazios de convidado, e podia regravar o progresso real a partir deles; isso foi corrigido. Mesmo assim, quem tenta ler offline vê algo que parece um logout.

**O que fazer:** Decida se quer uma tela própria de "Sem conexão, tente de novo" (com um botão para tentar de novo) no lugar da tela de entrar quando o app abre offline. Se quiser, defina o texto; a mudança de código é no `bootstrap().catch` de `src/App.jsx`.

**Arquivos:** `src/App.jsx`, `src/backend/userDataStore.js`

### No celular não existe sino, e vários avisos nunca aparecem (SH8)

O sino de notificações só aparece na barra lateral do computador ou tablet (tela de 768px ou mais). No celular ficam invisíveis os avisos que só existem no sino: incentivo do grupo, mensagem do moderador, decisões de silenciar, remover ou sobre denúncia, acesso liberado, teste estendido e o aviso de conta vista pelo admin. A versão do sino para celular foi removida na limpeza de código.

**O que fazer:** Decidir onde o sino (ou uma lista de avisos) fica no celular: no topo da tela Hoje ou dentro do Perfil. Não pode ficar só na Comunidade, porque ela exige Premium e 18+. Depois disso, o trabalho de código é: mostrar NotificationBell no cabeçalho de Hoje quando não for desktop (recriando um estilo de botão e um painel para cabeçalho, já que a variante antiga foi apagada) ou montar a lista no ProfileSheet com getUnreadNotifications/markNotificationRead. Por fim, conferir o visual em telas de 360-390px.

**Arquivos:** `src/components/NotificationBell.jsx`, `src/components/Sidebar.jsx`, `src/App.jsx`

### O app de iPhone, como está no repositório, não funciona (SH4)

O app nativo de iPhone carrega o site embutido, mas todas as chamadas ao servidor (/api) apontam para o próprio aparelho, então assinatura, IA e o resto falham. Além disso, o módulo de compra da App Store (StoreKitPlugin) existe como arquivo, mas não está no projeto do Xcode nem registrado, então a compra pela loja não funciona.

**O que fazer:** Escolher um caminho. (a) O mais simples: o app de iPhone abre o site hospedado, adicionando "server": { "url": "https://app.jesuscorner.app" } em capacitor.config.json (riscos: revisão da Apple e falta de modo offline). (b) Manter o site embutido e mudar o código para chamar https://app.jesuscorner.app/api, com CORS liberado para capacitor://localhost em todas as funções. Nos dois casos, no Xcode: adicionar StoreKitPlugin.swift ao alvo App, registrar o plugin (subclasse de CAPBridgeViewController no Main.storyboard chamando bridge?.registerPluginInstance(StoreKitPlugin())), ligar a capacidade In-App Purchase e testar uma compra no sandbox da Apple. Talvez seja preciso incluir o endereço do app nativo nas URLs de retorno do Supabase Auth.

**Arquivos:** `capacitor.config.json`, `ios/App/App/StoreKitPlugin.swift`, `ios/App/App/Base.lproj/Main.storyboard`, `ios/App/App.xcodeproj/project.pbxproj`, `src/billing/subscriptionStore.js`

### Botões 'Quem entra' ao criar grupo não fazem nada (X12)

Na tela de criar grupo, os botões 'Só com meu convite' e 'Com o código' mudam de cor, mas não salvam nada: todo grupo funciona do mesmo jeito. Quem escolhe uma opção pode achar que ela está valendo.

**O que fazer:** Decidir entre: (1) trocar os dois botões por um texto fixo explicando como se entra (o texto joinHint já existe) e apagar as chaves createGroup.inviteOnly e createGroup.withCode em pt e en; ou (2) fazer a opção valer de verdade, com uma migração nova que adiciona a regra de entrada em reading_groups e a aplica nas funções de entrar no grupo.

**Arquivos:** `src/components/CreateGroupSheet.jsx`, `src/i18n/translations.js`

### A opção 'Aviso do grupo' salva a preferência de um aviso que nunca é enviado (X13)

Em Configurações da IA, quem está num grupo vê a chave 'Aviso do grupo' ("Seu grupo terminou o capítulo de hoje"). Ligar a chave salva a preferência, mas nenhum servidor envia esse aviso, então a pessoa espera algo que nunca chega.

**O que fazer:** Decidir entre esconder a chave até existir o envio (em `src/screens/AiSettingsScreen.jsx`, linhas 100-102, mantendo a coluna e o store) ou implementar o envio do aviso. Não é recomendado apagar do banco a função group_chapter_room_members nem a coluna muted sem essa decisão.

**Arquivos:** `src/screens/AiSettingsScreen.jsx`, `src/groups/groupNoticeStore.js`

### Áudio do capítulo para quando a pessoa fecha o painel Ferramentas (R9)

Na leitura do plano, o player 'Ouvir capítulo' fica dentro do painel Ferramentas. Quando a pessoa fecha o painel, ou toca a seta de voltar dentro dele, o áudio para. Por isso não dá para ouvir o capítulo enquanto lê o texto na tela. A outra parte do problema já foi corrigida: antes, fechar o player enquanto ele carregava fazia o áudio começar sozinho depois.

**O que fazer:** Decida se o áudio deve continuar tocando com o painel fechado. Se sim, peça a mudança no código: um mini-player fixo na tela de leitura, perto do rodapé, que aparece enquanto o áudio toca. A linha 'áudio' das Ferramentas passaria a ser só um atalho para ele. Tirar apenas a parada ao fechar não serve, porque o áudio continuaria sem nenhum botão para pausar. Se o comportamento atual estiver bom, pode descartar este item.

**Arquivos:** `src/components/BibleAudioPlayer.jsx`, `src/screens/ReadingBlockView.jsx`, `src/components/ToolsSheet.jsx`

### Pedido de amizade por e-mail ainda revela se o e-mail tem conta no app (C4)

Quando alguém pede amizade digitando um e-mail, a resposta é sempre "pedido enviado", mas se o e-mail tem conta o pedido pendente aparece na lista "enviados" de quem pediu, com o nome da pessoa. Assim dá para descobrir se um e-mail está cadastrado no app. Para fechar isso, quem pede deixaria de ver (e de poder cancelar) o pedido feito por e-mail até ele ser aceito. É uma mudança de comportamento que precisa do seu aval.

**O que fazer:** Decidir se aceita essa mudança. Se sim, criar uma nova migração com: `alter table public.friendships add column if not exists hidden_from_requester boolean not null default false;` `drop policy if exists "friendships visiveis pros dois lados" on public.friendships;` `create policy "friendships visiveis pros dois lados" on public.friendships for select using (auth.uid() = addressee_id or (auth.uid() = requester_id and (status = 'accepted' or not hidden_from_requester)));` e copiar o bloco `create or replace function public.request_friend_by_email` de `supabase/migrations/0086_amizade_por_email_sem_enumeracao.sql` (linhas 30-69), trocando só a linha do insert por `insert into public.friendships (requester_id, addressee_id, hidden_from_requester) values (p_caller, v_target, true);` e repetindo as duas linhas de revoke/grant (só service_role).

**Arquivos:** `supabase/migrations/0086_amizade_por_email_sem_enumeracao.sql`, `src/friends/friendsStore.js`, `src/screens/AddFriendsScreen.jsx`

### Decidir se membro removido pode voltar ao grupo por convite de um amigo (C12)

A parte técnica está pronta na 0089: o silêncio continua valendo mesmo se a pessoa sair e for convidada de novo, e quem está silenciado não comenta mais em pedidos de oração do grupo. Falta uma decisão sua: hoje uma pessoa removida do grupo pode voltar se um amigo que é membro a convidar, porque não existe lista de banidos (pelo código de convite ela ainda depende da aprovação de um moderador).

**O que fazer:** Aplicar a 0089 (item C1) e decidir: removido pode ou não ser convidado de novo? Se não puder, é preciso uma nova migração que recrie invite_friend_to_group (hoje a da 0002, linha 407) recusando o convite quando existe em moderation_actions uma linha com action = 'removed_member' para aquele grupo e aquela pessoa. Se puder, nada mais a fazer.

**Arquivos:** `supabase/migrations/0089_varredura_comunidade.sql`, `supabase/migrations/0002_friends_groups_challenges.sql`

### Quem escolhe a ordem cronológica sem pagar fica travado no plano (A-x5)

No cadastro, a pessoa pode escolher a ordem cronológica, marcada como Premium. Se ela não assina, ou se a assinatura acaba, o botão "ler hoje" do plano (na aba Bíblia) leva sempre para a tela de pagamento, e não há como voltar para a ordem bíblica sem pagar. A leitura livre por livro continua funcionando.

**O que fazer:** Decida o comportamento: (a) quem não é Premium segue automaticamente na ordem bíblica, e a escolha cronológica volta a valer se a pessoa assinar (é o que foi proposto); (b) bloquear a opção cronológica no cadastro para quem não paga; ou (c) manter a tela de pagamento, mas com um botão "usar a ordem bíblica". Com a decisão tomada, a mudança é em `src/App.jsx` (buildSession, continueToday e readingChoiceApplies, usando um plano ativo que leva em conta se a pessoa é Premium).

**Arquivos:** `src/App.jsx`, `src/screens/ChooseStartScreen.jsx`

### Aceitar os termos de novo apaga a permissão de IA e de novidades (A-x6)

Quando os termos mudam e o app pede o aceite de novo, as caixas opcionais (escrita assistida por IA e e-mails de novidades) vêm desmarcadas. Quem só aceita os obrigatórios tem essas permissões gravadas como "não", mesmo que antes tivesse dito "sim". A IA pede de novo no próximo uso, mas os e-mails de novidades ficam desligados sem a pessoa perceber. O problema volta a cada nova versão dos termos.

**O que fazer:** Decida, junto com quem cuida da LGPD, uma de duas regras: (a) caixa opcional desmarcada no novo aceite mantém a escolha anterior; ou (b) as caixas já vêm marcadas com o que a pessoa escolheu antes (a tela já lê as escolhas atuais). Depois falta o código: para a regra (a), em `src/privacy/ConsentChoices.jsx`, uma variante de consentRecords que só grava as opcionais quando marcadas, usada em ConsentRefreshScreen.jsx:54 e LoginScreen.jsx:66; nesse caso ajuste também o teste `scripts/test-consentimento-lgpd.mjs:114`.

**Arquivos:** `src/privacy/ConsentChoices.jsx`, `src/screens/ConsentRefreshScreen.jsx`, `src/screens/LoginScreen.jsx`, `scripts/test-consentimento-lgpd.mjs`

### Bloquear uma conta não para a cobrança da assinatura (S9)

O bloqueio de conta já impede bloquear a si mesmo e não grava nada se o bloqueio falhar. Fica uma decisão: quando a equipe bloqueia alguém que paga, a assinatura continua sendo cobrada (no Stripe; nas lojas Apple/Google o servidor nem consegue cancelar).

**O que fazer:** Decidir se bloquear deve cancelar ou pausar a cobrança no Stripe (e se haverá reembolso). Se decidir que sim, isso vira uma alteração em `api/admin/person.js` (blockAccount) e em `api/admin/moderation.js` (decisão 'bloquear conta' de uma denúncia), chamando o Stripe; para assinaturas de loja, a pessoa precisa cancelar pela loja. A parte de 'estender trial' fica junto do item D12.

**Arquivos:** `api/admin/person.js`, `api/admin/moderation.js`

### Validação de data de nascimento no cadastro não é mais usada (D8)

A tela de cadastro só pede a confirmação de 18+ e não envia mais data de nascimento, mas a função de cadastro ainda tem a validação da data. Não afeta quem usa o app; é só código parado que serve de rede de segurança.

**O que fazer:** Decidir se quer remover. Se sim: em `src/auth/authStore.js` (signup), apagar o parâmetro birthdate e a validação das linhas 148-160, manter o erro quando ageConfirmed não vier, manter birthdate: null e o registro age_confirmed_at nos dados do cadastro. isUnderMinAge continua usado em ProfileScreen e ProfileSheet, então não apagar `src/privacy/minAge.js`.

**Arquivos:** `src/auth/authStore.js`, `src/screens/SignupScreen.jsx`

### Painel mostra recursos de 'trial' que o app nunca cria (D12)

O app não oferece período de teste, mas o painel ainda tem o filtro 'Trial vence em 48 h', o número 'Trials estendidos' (sempre 0), o botão de estender trial e o filtro de alertas 'técnico' (nada gera esse tipo de alerta). A limpeza segura já foi feita (indicador de conversão removido, estudo simplificado).

**O que fazer:** Primeiro, no Stripe Dashboard > Assinaturas, filtrar por status 'Trialing' e, no SQL Editor do Supabase, rodar: `select count(*) from subscriptions where status = 'trialing';` — os dois devem dar zero. Depois decidir: remover essas partes do painel (preset em AdminScreen.jsx:707 e `api/admin/broadcast.js:43`, contador em `api/admin/access.js:66` e AdminScreen.jsx:1828, extendTrial em `api/admin/person.js` e o botão em AdminMobileShell.jsx:661-666, pílula 'tecnico' em AdminMobileShell.jsx:212 e :297) ou mantê-las. Não mexer na regra do banco que aceita 'tecnico'.

**Arquivos:** `src/screens/AdminScreen.jsx`, `src/screens/AdminMobileShell.jsx`, `api/admin/access.js`, `api/admin/person.js`, `api/admin/broadcast.js`

### Resumo semanal sem texto quando a IA falha não é refeito depois

Agora, se a IA falhar ao escrever o texto do resumo semanal de um assinante, ele recebe o resumo só com os números. Como a semana fica gravada, uma nova execução no mesmo domingo não tenta escrever o texto de novo (antes, nada era gravado e a nova execução podia gerar o texto).

**O que fazer:** Decidir se isso é aceitável. Se preferir tentar de novo, a mudança seria em `api/send-weekly-digest.js`: na nova execução, não pular quem tem a semana gravada com summary null e é assinante com IA (cuidando para não reenviar o e-mail).

**Arquivos:** `api/send-weekly-digest.js`

### Formatos antigos "Temático" e "Referências cruzadas" sempre dão erro (N8)

Os botões "Salvar" e "Começar" da proposta de estudo já não gravam duas vezes, mostram aviso quando falham, e a proposta na tela troca quando chega uma nova. Falta uma coisa: na tela antiga "Criar estudo", aberta pelo painel do moderador do grupo, os formatos Temático e Referências cruzadas sempre mostram o erro genérico. O motivo é que o servidor exige o número de dias e essa tela não manda. O "Refazer" dessa proposta antiga também falha pelo mesmo motivo.

**O que fazer:** Decida: reativar esses dois formatos (aí o código passa a mandar a duração, como a tela nova de criar estudo já faz) ou tirá-los da tela antiga. Depois da decisão, a mudança é em `src/screens/CreateStudyScreen.jsx` e em refazerGeneratedStudy, em `src/App.jsx`.

**Arquivos:** `src/screens/CreateStudyScreen.jsx`, `src/screens/StudyProposalScreen.jsx`, `api/generate-theme-plan.js`, `src/App.jsx`, `src/screens/GroupAdminScreen.jsx`

### Limite de 4 estudos por mês pode ser burlado apagando e recriando (N14)

O servidor conta os estudos criados no mês olhando a lista salva da própria pessoa. Quem apaga um estudo e cria outro ganha a vaga de volta, então o limite de 4 por mês não segura. O custo de IA continua preso ao teto mensal por pessoa, então o risco fica só na regra do produto.

**O que fazer:** Primeiro decida o que gasta uma vaga: toda geração que deu certo (aí "Refazer" e propostas não salvas também contam) ou só a primeira geração de cada proposta. Depois disso falta código novo: uma migração com uma tabela que conta por pessoa e por mês, no mesmo modelo de `supabase/migrations/0079_limite_ia.sql`. Aí `api/generate-theme-plan.js` e `api/generate-study.js` passam a ler e somar nessa tabela.

**Arquivos:** `api/generate-theme-plan.js`, `api/generate-study.js`, `src/studies/estudosStore.js`, `supabase/migrations/0079_limite_ia.sql`

### Anotações levadas ao grupo antes da correção não saem da sala (N9)

Já corrigido: tirar um grupo de "Quem vê" numa anotação longa agora apaga a publicação da sala, e a nota de versículo só fica marcada para o grupo se a publicação deu certo. Sobra um caso: as anotações longas compartilhadas antes desta versão não guardaram o número da publicação. Se a pessoa tirar o grupo de uma delas, o post antigo continua na sala.

**O que fazer:** Decida entre duas opções. (1) Aceitar como está: o caso some com o tempo e não há nada a fazer. (2) Pedir que o código procure esses posts antigos pelo conteúdo (grupo, livro, capítulo, autor e texto), com o risco de apagar o post errado.

**Arquivos:** `src/anotar/guardadaMath.js`, `src/screens/AnotacaoGuardadaScreen.jsx`, `src/screens/PaginaDeAnotacao.jsx`, `src/anotar/useNotaDeVersiculo.js`

### "Guardadas na Biblioteca" não é verdade, e estudo na Biblioteca abre a lista (N15)

Quase tudo foi corrigido: a lista "Dias 6 e 7", o ditado que para no toque e avisa quando o microfone falha, o aviso quando apagar falha, o formato e o assunto do estudo que não se perdem mais, o "Cancelar" que volta à resposta salva e o tempo anotando que para com o app escondido. Sobram duas escolhas de produto. (1) A tela de estudo concluído diz que as respostas foram "Guardadas na Biblioteca", mas elas não aparecem lá. (2) Na Biblioteca, tocar num estudo (no cartão Estudos ou num resultado da busca) abre a lista geral de estudos, não aquele estudo.

**O que fazer:** Decida (1) se troca o texto studyComplete.savedInLibrary (pt e en, em `src/i18n/translations.js`) por algo verdadeiro, ou se as respostas devem virar itens da Biblioteca. Decida também (2) se tocar num estudo na Biblioteca deve abrir aquele estudo em vez da lista. Com a decisão, a mudança no código é pequena: `src/screens/BibliotecaScreen.jsx` e onOpenStudies em `src/App.jsx`.

**Arquivos:** `src/screens/StudyCompleteScreen.jsx`, `src/i18n/translations.js`, `src/screens/BibliotecaScreen.jsx`, `src/App.jsx`

### Meta da semana no Hoje não acompanha os dias de leitura mudados no Ajustar (T1)

Quando a pessoa muda os dias de leitura em "Ajustar plano", o app só grava os dias de cada passo. A meta semanal antiga (os dias da semana e o número da meta) continua igual. Por isso o Hoje, o resumo semanal, o resumo do mês e o e-mail de domingo podem usar uma meta diferente da que a pessoa escolheu. Além disso, uma conta nova fica com segunda a sexta e meta 5, seja qual for a escolha no cadastro inicial.

**O que fazer:** Antes do código, decida quatro coisas. (1) Qual é a meta com 1 ou 2 dias de leitura: o banco hoje só aceita de 3 a 7, e aceitar de 1 a 7 exige uma migração nova. (2) Qual é a meta de quem desligou a leitura e só faz estudo. (3) Se o "feitos de meta" do Meu Plano (todos os passos) deve bater com o do Hoje (só leitura). (4) Se as escolhas do cadastro inicial devem passar para a conta. Depois, o código muda em saveAdjustedPlan (`src/App.jsx`) e em `src/routine/weeklyDaysStore.js`, com um acerto único para as contas que já estão diferentes.

**Arquivos:** `src/App.jsx`, `src/routine/weeklyDaysStore.js`, `src/routine/stepDaysStore.js`, `supabase/migrations/0043_weekly_goal_days.sql`

### Métricas falam da Bíblia inteira mesmo com plano "Minha ordem" (T7)

A previsão das Métricas já usa os dias de leitura de verdade (os do Ajustar) e bate com o Meu Plano no ritmo. Mas a frase "os N capítulos que faltam levam…" continua contando a Bíblia inteira, mesmo para quem escolheu só alguns livros em "Minha ordem".

**O que fazer:** Opcional: decida se, para quem usa "Minha ordem", essa frase deve falar só dos livros escolhidos. Se sim, a mudança é em `src/screens/MetricsScreen.jsx`: passar os livros do plano para a previsão e usar os capítulos restantes dela. Se a Bíblia inteira estiver bom, não há nada a fazer.

**Arquivos:** `src/screens/MetricsScreen.jsx`

### Cerca de 40 MB de pastas de handoff de design guardadas no repositório

Há 11 pastas handoff-* e mais a design_handoff_jesus_corner na raiz do repositório, somando uns 40 MB. Elas não fazem parte do app publicado, mas deixam o repositório mais pesado para baixar e mais confuso de navegar.

**O que fazer:** Decida se essas pastas ainda servem de referência. Se não servem mais, apague-as (ou mova-as para um Drive ou outro repositório) num commit próprio. Se ainda servem, não precisa fazer nada.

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
