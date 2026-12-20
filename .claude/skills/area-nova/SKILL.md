---
name: area-nova
description: Monta uma funcionalidade nova (ou uma tela nova) no Jesus' Corner seguindo a arquitetura do app — regras puras em *Math.js com teste, acesso ao Supabase em *Store.js, tela em src/screens ligada no App.jsx, trava Premium, textos pt/en e pré-visualização em dev/. Use sempre que o pedido for criar ou ampliar um recurso do app ("quero que a pessoa possa…", "uma tela de…", "mostrar X no Hoje", "um card novo"), mesmo sem citar arquivos.
---

# Funcionalidade nova no app

O app é React sem roteador e sem biblioteca de estado: o `src/App.jsx` guarda o estado
global e escolhe a tela. A regra do projeto é separar **o que decide** (puro, testável
em Node) de **o que busca e grava** (Supabase) e de **o que desenha** (React). É isso
que deixa os ~100 testes rodarem sem navegador nem banco.

## As peças

1. **Regra pura** — `src/<area>/<area>Math.js` (ex.: `src/pedidos/pedidosMath.js`,
   `src/plan/readingGoalMath.js`). Sem React, sem sessão, sem `fetch`, sem
   `Date.now()` escondido: datas e idioma entram por parâmetro. Aqui ficam contas,
   filtros, o que aparece em cada estado, os textos montados (`tr(lang, ...)`).
2. **Dados** — `src/<area>/<area>Store.js`: lê/grava no Supabase com o cliente de
   `src/lib/supabaseClient.js` ou na linha da pessoa via `src/backend/userDataStore.js`
   (`fetchRow`, `updateRow`, `withRowLock` — use o lock quando duas telas montadas
   podem gravar a mesma coluna; veja `src/pedidos/tagsStore.js`). Pense no modo
   convidado (`src/backend/guestTableStore.js`) se a área funciona sem login.
3. **Banco** — coluna/tabela/RPC nova é migration: use a skill `nova-migration`.
4. **Tela** — `src/screens/<Nome>Screen.jsx`, recebendo `session`, dados e callbacks
   (`onBack`, `onNavigate`) por props. Estilo com as variáveis de `src/index.css` e
   estilos inline, ícones de `lucide-react`. Lembre do layout de laptop (o app tem
   colunas em tela larga).
5. **Ligar no App.jsx** — importe a tela (telas pesadas e raras com `lazy(() =>
   import(...))`) e acrescente a entrada no mapa de telas, perto das parecidas
   (procure `readingGoal:` ou `trilha:`). Navegação: `navigateTo('chave')`,
   `goToTab('chave')`, `goBack`. Comente em uma linha o que é e de onde se chega.
6. **Premium ou grátis** — decida com a pessoa. Se for Premium: na entrada do mapa,
   `hasPremium ? <Tela/> : <PremiumRequired feature="..." .../>` e o recurso em
   `src/billing/planFeatures.js` (que alimenta a tela de assinatura e a ficha das
   lojas). Se a regra também vale no servidor (custo de IA, por exemplo), confira lá
   também — `api/_lib/caller.js` (`needsAI`, `budget`).
7. **Textos** — tudo em pt e en: skill `texto-novo`.
8. **Servidor** (só se precisar de segredo, IA ou service role) — função em `api/`,
   usando `api/_lib/caller.js` para conferir quem chama e `api/_lib/ai.js` para IA.
   Regra do endpoint que dá para testar vai para um arquivo em `api/_lib/`.

## Teste

`scripts/test-<area>.mjs` no padrão dos outros (sem framework, `check(label, actual,
expected)`, `OK`/`FALHOU`, sai com 1 se falhar): os casos da regra pura (incluindo
virada de dia no fuso do aparelho, lista vazia, inglês) e, lendo o código como texto,
o que é estrutural (a tela está ligada no `App.jsx`, a trava Premium existe, a chave de
texto existe nos dois idiomas). Rode `npm test` e `npm run build` (o build falha se um
arquivo JS passar de 4 MiB).

## Ver funcionando

Telas que dependem de conta ou servidor ganham uma pré-visualização em `dev/`
(`dev/<area>.html` + `dev/<area>.jsx`, como `dev/campanhas.jsx`): renderiza a tela real
com dados de exemplo e parâmetros na URL (`?estado=vazio`, `&lang=en`, `&tela=celular`).
Não vai para produção (`vite build` só empacota `index.html`).

## Entregar

Commit em português explicando o que a pessoa ganha e as decisões (grátis/Premium,
onde aparece). Se houver migration, diga que precisa ser aplicada antes do deploy.
