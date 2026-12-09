// CORS do app nativo de iPhone (pendência SH4, caminho b).
//
// O app de iPhone (Capacitor) carrega o site embutido no próprio aparelho,
// na origem capacitor://localhost, e chama a API de produção
// (https://app.jesuscorner.app/api/..., ver src/lib/apiUrl.js). Para o
// navegador do aparelho (WKWebView) isso é uma chamada entre origens
// diferentes: sem os cabeçalhos de CORS, a resposta é bloqueada. E como
// quase toda chamada manda o cabeçalho Authorization, antes dela o WebView
// faz uma pergunta prévia (OPTIONS, o "preflight") — que hoje todas as
// funções de api/ respondem com 405, o que também bloqueia.
//
// Em vez de mexer nas mais de sessenta funções, este Routing Middleware da
// Vercel fica na frente de todas as rotas /api/* (funciona em projeto sem
// Next, como este Vite — o arquivo middleware.js na raiz basta; ver
// https://vercel.com/docs/routing-middleware/getting-started e
// https://vercel.com/docs/routing-middleware/js-reference):
//   - OPTIONS vindo da origem do app: responde 204 aqui mesmo, com os
//     cabeçalhos de CORS, sem chegar na função;
//   - qualquer outro método vindo da origem do app: segue para a função
//     normalmente (next) e acrescenta os cabeçalhos de CORS na resposta;
//   - qualquer outra origem, ou nenhuma (o site na web, que chama a API na
//     mesma origem; webhooks da Stripe, Apple, Google e Supabase; crons da
//     Vercel): passa direto, sem nenhum cabeçalho a mais. Nada muda para
//     eles.
//
// A lista é fechada de propósito: CORS nunca aberto para qualquer origem
// ("*"). ionic://localhost não entra — é o esquema antigo do Ionic, só
// usado se capacitor.config.json definir server.iosScheme, e não define.
import { next } from '@vercel/functions/middleware'

export const config = {
  matcher: '/api/:path*',
}

export const NATIVE_APP_ORIGINS = ['capacitor://localhost']

const PREFLIGHT_MAX_AGE_SECONDS = 86400

export default function middleware(request) {
  const origin = request.headers.get('origin')
  if (!origin || !NATIVE_APP_ORIGINS.includes(origin)) return undefined

  const cors = {
    'Access-Control-Allow-Origin': origin,
    // O CDN guarda algumas respostas (ex.: generate-chapter-context); Vary
    // impede que uma resposta com o cabeçalho do app seja servida à web, e
    // vice-versa.
    Vary: 'Origin',
  }

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        ...cors,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Max-Age': String(PREFLIGHT_MAX_AGE_SECONDS),
      },
    })
  }

  return next({ headers: cors })
}
