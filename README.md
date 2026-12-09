# Jesus' Corner

App de leitura bíblica, oração e reflexão. É um PWA (React + Vite) que também
roda dentro de um shell iOS (Capacitor) e de um TWA no Android.

## Stack

| Camada          | Tecnologia                                              |
|-----------------|---------------------------------------------------------|
| UI              | React 18, sem biblioteca de rotas (a navegação é estado em `src/App.jsx`) |
| Build           | Vite 5 + `vite-plugin-pwa` (service worker em `src/sw.js`) |
| Estilo          | CSS variables em `src/index.css` + estilos inline; fonte Manrope auto-hospedada em `public/fonts` |
| Backend         | Supabase (Postgres + Auth + RLS) — `supabase/migrations/` |
| Funções         | Vercel Functions em `api/` (IA, cobrança, e-mails, crons, painel admin) |
| Cobrança        | Stripe (web), StoreKit (iOS), Google Play Billing (TWA)  |
| Idiomas         | pt e en — `src/i18n/translations.js`, via `t('namespace.chave')` |

## Rodar localmente

```bash
npm install
```

```bash
npm run dev
```

O app abre em `http://localhost:5173`. Antes, copie `.env.example` para `.env`
e preencha pelo menos `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` — sem
elas o app não inicia. As demais variáveis só são necessárias para os fluxos
que as usam (cobrança, e-mail, IA, push, crons); cada uma está comentada no
próprio `.env.example`.

Outros comandos:

```bash
npm test
```

```bash
npm run build
```

```bash
npm run preview
```

`npm test` roda todos os `scripts/test-*.mjs` (regras puras, sem navegador nem
banco). `npm run preview` serve o build de produção, com o service worker.

## Estrutura

```
src/
├── App.jsx            estado global, navegação e ligação entre as telas
├── main.jsx           ponto de entrada
├── sw.js              service worker (precache, cache do texto bíblico, push)
├── index.css          variáveis de cor/tipografia e classes globais
├── screens/           uma tela por arquivo
├── components/        componentes por área (hoje, passos, biblia, comunidade…)
├── i18n/              t(), idioma atual e o dicionário pt/en
├── data/              blocos e livros da Bíblia, estudos, conquistas
├── backend/           linha `user_data` do usuário e modo convidado
└── <área>/            regras e acesso a dados de cada área
                       (hoje, meuPlano, routine, timer, pedidos, biblia,
                        biblioteca, anotar, busca, groups, friends,
                        gamification, billing, privacy, auth…)

api/                   funções da Vercel; `api/_lib` é código compartilhado,
                       `api/admin` é o painel do Master
supabase/migrations/   esquema, políticas de RLS e RPCs, em ordem numérica
scripts/               testes (`test-*.mjs`) e geradores (texto bíblico,
                       índice de busca, fontes, capturas do site)
public/bible-text/     texto bíblico por versão e o índice de busca
ios/, android-twa/     shells nativos
fastlane/              ficha e capturas das lojas
brand/                 geometria da marca e gerador dos ícones
docs/                  LGPD, plano de incidente, plano do agente de IA
```

As regras de cada área ficam em arquivos `*Math.js` puros (sem React e sem
sessão), que é o que os testes exercitam; os arquivos `*Store.js` falam com o
Supabase.

## Banco de dados

As migrações em `supabase/migrations/` são aplicadas em ordem numérica no
projeto Supabase. Toda tabela tem RLS; o cliente fala direto com o Postgres
usando a chave anon mais o JWT do usuário, então as políticas e as funções
`security definer` são o controle de acesso de verdade. Os endpoints em `api/`
usam a service role e conferem a identidade pelo JWT recebido.

## Texto bíblico

O texto (NVT e NTLH em português, NLT em inglês) é gerado por
`scripts/build-bible-text.mjs` a partir da API.Bible (precisa de
`API_BIBLE_KEY`; `--only=pt-ntlh` refaz uma versão só) e versionado em
`public/bible-text/`. Depois de regenerar, rode
`scripts/build-bible-search-index.mjs` e `scripts/build-verse-counts.mjs`,
que só reprocessam o que já está no disco, e troque o número de
`BIBLE_TEXT_CACHE` em `src/sw.js` para quem já tem o app aberto receber os
arquivos novos.

As versões ficam em `src/data/bibleVersions.js`, separadas pelo idioma do
texto. Qualquer pessoa escolhe qualquer versão, de qualquer idioma, e pode
comparar duas: a segunda aparece embaixo de cada parágrafo da primeira
(`BibleVersionChip.jsx` e `BibleTextPanel` em `ReadingBlockView.jsx`). Ouvir
e buscar usam a versão escolhida só quando ela é do idioma do app; se não
for, usam a padrão do idioma (`getVersionIdInLanguage`). Quando a tradução
junta versículos num texto só (a NTLH faz isso cerca de 300 vezes), o
arquivo guarda o texto no primeiro número e `spans` diz até onde ele vai, e a
leitura mostra "9-10".

## Áudio

A leitura em voz alta em português (o "Ouvir o capítulo" e o modo "Prefiro
só ouvir") toca a gravação da Nova Almeida Atualizada, da API.Bible:
`api/bible-audio.js` devolve o link temporário do MP3 de cada capítulo (precisa
de `API_BIBLE_KEY` na Vercel) e `src/audio/recordedBible.js` toca. Em inglês,
ou se a gravação falhar, o texto é lido pela voz de audiolivro (Premium,
`api/tts.js`) ou pela voz do aparelho. O modo "Prefiro só ouvir"
(`HandsFreeScreen.jsx`) conduz oração, leitura e reflexão sem toque: um som
de aviso (`src/audio/chime.js`) e a voz anunciam cada troca, a voz lê a
orientação de cada etapa, e os botões do fone e do carro pausam e pulam.

## Deploy

A Vercel faz o build (`npm run build`) e publica `dist/` junto com as funções
de `api/`. Os crons e os limites de duração das funções estão em `vercel.json`;
os crons exigem `CRON_SECRET`. Para as lojas, veja `fastlane/README.md`.
