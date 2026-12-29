---
name: build-ios
description: Prepara um novo build do app de iPhone do Jesus' Corner para a App Store/TestFlight — sobe o número do build no Xcode, confere se servidor e banco estão prontos, escreve o que entra no build e entrega à pessoa o passo a passo no Mac (build, cap sync, Archive, envio, ficha da loja). Use sempre que falarem em build do iOS/iPhone, TestFlight, mandar para a Apple, App Store Connect, "subir uma versão nova no iPhone", "build 10" — e também para a ficha da loja (capturas, descrição) via fastlane.
---

# Build novo do iPhone

O app de iPhone é o site embutido num projeto Capacitor (`ios/App`), que chama a API
de produção (`https://app.jesuscorner.app/api`). O build sai de um **Mac com Xcode** —
daqui não dá para compilar nem enviar. O trabalho aqui é deixar o repositório pronto,
conferir o que o build depende e entregar à pessoa os passos exatos.

## 1. Número do build

- `ios/App/App.xcodeproj/project.pbxproj` tem `CURRENT_PROJECT_VERSION` **duas vezes**
  (Debug e Release): suba as duas para o próximo número. Cada envio à Apple precisa de
  um número maior que o anterior.
- `MARKETING_VERSION` (hoje `1.2`) é a versão que a loja mostra: só muda numa versão
  nova da ficha (pergunte se é o caso). O Perfil do app mostra os dois números, lidos do
  próprio build: não há número de versão escrito em `src/`.
- Histórico: `git log --oneline -G"CURRENT_PROJECT_VERSION" -- ios/App/App.xcodeproj/project.pbxproj`.

## 2. O que entra neste build

Liste o que mudou desde o commit do build anterior
(`git log --oneline <commit-do-build-anterior>..HEAD`), em linguagem de gente, para a
mensagem do commit e para a nota da versão. Diga também o que **não** entra no
iPhone de propósito (ex.: teste grátis, coisas só da web).

## 3. Conferir antes do Mac

- **Servidor**: o build usa a API de produção. Tudo de que ele depende (funções em
  `api/`, `middleware.js`) precisa estar no deploy de produção da Vercel — confira
  com o MCP da Vercel (`list_deployments`, projeto `jesus-corner`) se o commit está
  no ar.
- **Banco**: migrations que o app novo usa precisam estar aplicadas no Supabase
  (compare `supabase/migrations/` com `list_migrations`). Uma que falte quebra o app
  na mão do revisor.
- **Regras da Apple** já resolvidas que não podem regredir: `npm test` (ex.:
  `scripts/test-iphone-loja.mjs`, restaurar compras, termos, sem citar outra loja nem
  teste grátis). Pontos de revisão: `docs/paineis-das-lojas.md` (seções 3 e 4) e
  `docs/ios-passos-no-xcode.md` ("Pontos de atenção").
- `capacitor.config.json` mudou? Então o `npx cap sync ios` do Mac é obrigatório.

## 4. Commit

Mensagem no padrão dos anteriores: `iOS build N; <o principal que entra>` e, no corpo,
o que o build leva e por que agora (ex.: "A build 8 foi fechada antes de X; a 9 leva o
que já está na web e no Android").

## 5. Passos para a pessoa no Mac

Entregue assim, em blocos de comando separados:

1. Atualizar o código: `git pull` na branch que vai para a loja.
2. Na pasta do projeto: `npm ci`, depois `npm run build` (precisa do `.env` com
   `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`), depois `npx cap sync ios`.
3. `npx cap open ios` (abre `ios/App/App.xcodeproj`; não existe `.xcworkspace`).
4. No Xcode: destino **Any iOS Device (arm64)** → **Product → Archive** → no Organizer,
   **Distribute App → App Store Connect → Upload**.
5. No App Store Connect: esperar o build processar, escolher o build na versão, nota
   da versão (pt-BR e en-US), enviar para revisão ou para o TestFlight.

Se algo falhar no Xcode, o "Se der errado" de cada passo está em
`docs/ios-passos-no-xcode.md`.

## Ficha da loja (capturas e textos)

Não precisa de build: `fastlane/` sobe só metadados e capturas (`bundle exec fastlane
ios upload_store_listing`). Textos em `fastlane/metadata/{pt-BR,en-US}/*.txt` com
limites de caracteres da loja; o fim da descrição tem de ter os três links de termos
(ver `docs/paineis-das-lojas.md` 3.3). Detalhes em `fastlane/README.md`.

## Android

Se a pessoa também quiser o Android: `android-twa/app/build.gradle` (`versionCode`) e
`android-twa/twa-manifest.json` (`appVersionCode`) sobem juntos.
