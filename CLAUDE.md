# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Jesus' Corner: app de leitura bíblica, oração e reflexão. PWA em React 18 + Vite 5
que também roda num shell iOS (Capacitor, `ios/`) e num TWA Android (`android-twa/`).
Backend em Supabase; funções serverless na Vercel (`api/`). O código, os comentários,
os nomes de testes e as mensagens de commit são em português — mantenha assim.

## Comandos

```bash
npm install
npm run dev            # http://localhost:5173 — exige VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no .env (copie .env.example)
npm test               # roda todos os scripts/test-*.mjs em sequência
node scripts/test-pedidos.mjs   # um teste só: cada script roda sozinho
npm run build          # vite build + scripts/check-bundle-size.mjs
npm run preview        # serve o build com o service worker
```

Não há linter configurado. Os testes não usam framework: cada `scripts/test-*.mjs`
importa funções puras de `src/` ou `api/_lib/`, usa um `check(label, actual, expected)`
local (compara via `JSON.stringify`), imprime `OK`/`FALHOU` e sai com código ≠ 0 se algo
falhar. Muitos também leem o código-fonte como texto (`readFileSync`) para conferir
estrutura, privacidade ou textos. Teste novo = novo `scripts/test-<area>.mjs`; o
`run-tests.mjs` o encontra sozinho.

O build falha se algum JS em `dist/assets` passar de 4 MiB (limite do precache em
`vite.config.js`, `maximumFileSizeToCacheInBytes`); acima disso o app instalado
deixaria de abrir offline. Se mudar o limite, mude também `PRECACHE_LIMIT_BYTES`
em `scripts/check-bundle-size.mjs`.

Pré-visualizações só de desenvolvimento ficam em `dev/` (ex.:
`http://localhost:5173/dev/campanhas.html`): renderizam a tela real com dados de
exemplo, sem servidor. `vite build` só empacota `index.html`, então nada de `dev/`
vai para produção.

## Arquitetura

**Navegação sem roteador.** Não há biblioteca de rotas: `src/App.jsx` (≈4300 linhas)
guarda o estado global (sessão, assinatura, idioma, aba ativa, folhas abertas…) e
decide qual tela de `src/screens/` mostrar. Telas novas são ligadas ali.

**Regras puras vs. acesso a dados.** Cada área (`src/hoje`, `src/pedidos`,
`src/meuPlano`, `src/biblia`, `src/groups`, `src/billing`, …) separa:
- `*Math.js` — regras puras, sem React e sem sessão; é o que os testes exercitam;
- `*Store.js` — conversa com o Supabase.
Coloque lógica nova no `*Math.js` e teste lá. `src/backend/` cuida da linha
`user_data` do usuário e do modo convidado (com merge ao criar conta).

**Segurança está no banco.** O cliente fala direto com o Postgres usando a chave anon
mais o JWT do usuário, então as políticas de RLS e as funções `security definer` em
`supabase/migrations/` são o controle de acesso de verdade. Migrations são numeradas
(`0106_…sql`) e aplicadas em ordem no projeto Supabase — à parte do deploy; ao criar
uma, avise que ainda precisa ser aplicada.

**Funções em `api/`.** Usam a service role e conferem a identidade pelo JWT recebido.
Código compartilhado em `api/_lib/`:
- `caller.js` — autenticação de quem chama; com `needsAI` exige Premium e com
  `budget` exige saldo no limite mensal de IA (`aiBudget.js`), senão 401/403/429.
- `ai.js` — único ponto de chamada a modelos (AI SDK via Vercel AI Gateway; OIDC em
  produção, `AI_GATEWAY_API_KEY` localmente). Registra o uso de tokens no orçamento.
- `entitlement.js`, `apple.js`, `googlePlay.js`, `billingLedger.js` — cobrança
  (Stripe na web, StoreKit no iOS, Google Play Billing no TWA). O cliente tem a
  contraparte em `src/billing/` (`entitlement.js`, `planFeatures.js`).
- Regras de endpoints extraídas para arquivos testáveis (ex.: `accessRules.js`).
`api/admin/` é o painel do Master (com segunda etapa de autenticação). Crons e
limites de duração ficam em `vercel.json`; crons exigem `CRON_SECRET`.
`middleware.js` adiciona CORS só para `capacitor://localhost` (o app iOS chama a API
de produção de outra origem) — nunca abra para `*`.

**i18n.** Todo texto de interface vai em `src/i18n/translations.js` (`pt` e `en`) e é
lido com `t('namespace.chave', { var })`; `t()` lê o idioma do usuário no momento da
chamada, então componentes não recebem `lang` por prop. Conteúdo bíblico (livros,
sessões, conquistas) tem arquivos bilíngues próprios em `src/data/`.

**Texto bíblico.** NVT e NTLH (pt) e NLT (en) são gerados por
`scripts/build-bible-text.mjs` a partir da API.Bible (`API_BIBLE_KEY`; `--only=pt-ntlh`
refaz uma versão) e versionados em `public/bible-text/`. Depois de regenerar, rode
`scripts/build-bible-search-index.mjs` e `scripts/build-verse-counts.mjs` e
incremente `BIBLE_TEXT_CACHE` em `src/sw.js`. Quando a tradução junta versículos, o
texto fica no primeiro número e `spans` diz até onde vai. Versões em
`src/data/bibleVersions.js`; ouvir/buscar usam a versão escolhida só se for do idioma
do app (`getVersionIdInLanguage`).

**Áudio.** Em português, `api/bible-audio.js` devolve o MP3 temporário da gravação
(API.Bible) e `src/audio/recordedBible.js` toca; senão cai na voz de audiolivro
(Premium, `api/tts.js`) ou na voz do aparelho. `HandsFreeScreen.jsx` conduz o modo
"Prefiro só ouvir".

**Service worker.** `src/sw.js` (via `vite-plugin-pwa`) faz precache, cache do texto
bíblico e push.

**Estilo.** Variáveis CSS e classes globais em `src/index.css` + estilos inline; fonte
Manrope auto-hospedada em `public/fonts`. Ícones de `lucide-react`.

## Desenho de telas

Regra combinada com quem cuida do app: toda tela nova ou redesenhada é trabalhada em
duas páginas, antes de mexer no código:
- **celular**: "Telas do app em desenho" (https://claude.ai/artifact/HSqx9fwQqo9mfZ3UrfqJ17);
- **computador**: "Telas do computador em desenho"
  (https://claude.ai/artifact/KzHyf4TzFcHWwumCZjwqqh). Foi separada porque uma página
  guarda no máximo 512 arquivos.

Nas duas:
- Cada tela do app é uma parte numerada, uma linha da página (1. Hoje, 2. Meu Plano,
  3. Montar o seu plano, 4. Minhas métricas…), com **o mesmo número** no celular e no
  computador. Tela nova entra como a próxima parte; não crie outra página.
- Na página do celular cada parte é uma seção do menu no alto ("1. Página Hoje", "2. Meu
  Plano"…), com até 10 telas por fileira: com todas juntas ela abria a 1% e nada aparecia.
- As opções ficam lado a lado na linha da sua tela, com a letra (A, B…) no começo do
  título e grande em cima do desenho; a versão que já está no app leva "Atual". Quando
  a pessoa escolhe, apague as que eram só opção e deixe a versão decidida com as suas
  situações (antes, no meio, completo, descanso, grátis, computador).
- Os toques entre telas funcionam no protótipo: o que abre outra tela leva até ela.
- O código só muda quando a pessoa pedir para montar no app.
- O que fica combinado para uma tela que ainda não chegou a vez (ou para a montagem) vai
  em `docs/combinados-do-desenho.md`; leia antes de desenhar ou montar a tela.

## Deploy e lojas

A Vercel roda `npm run build` e publica `dist/` com as funções de `api/`. Lojas:
`fastlane/README.md` e `docs/` (passos no Xcode, painéis das lojas, LGPD, plano de
incidente).
