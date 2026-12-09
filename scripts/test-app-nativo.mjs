// Testes do app nativo de iPhone chamando a API de produção (pendência SH4,
// caminho b): o endereço da API (src/lib/apiUrl.js) e o CORS central
// (middleware.js, na raiz).
// node scripts/test-app-nativo.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { apiUrl, apiOrigin, isNativeApp } from '../src/lib/apiUrl.js'
import middleware, { config as middlewareConfig, NATIVE_APP_ORIGINS } from '../middleware.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}

// ── Endereço da API ─────────────────────────────────────────────────────
check('sem window (servidor, testes): caminho sem mudança', apiUrl('/api/tts'), '/api/tts')
globalThis.window = {}
check('navegador comum: não é nativo', isNativeApp(), false)
check('navegador comum: caminho sem mudança', apiUrl('/api/generate-reading-summary?book=Gn&chapter=1'), '/api/generate-reading-summary?book=Gn&chapter=1')
globalThis.window = { Capacitor: { isNativePlatform: () => false } }
check('Capacitor na web (não nativo): caminho sem mudança', apiUrl('/api/geo'), '/api/geo')
globalThis.window = { Capacitor: { isNativePlatform: () => true } }
check('origem padrão é o domínio de produção', apiOrigin(), 'https://app.jesuscorner.app')
check('app nativo: endereço completo de produção', apiUrl('/api/verify-apple-purchase'), 'https://app.jesuscorner.app/api/verify-apple-purchase')
check('app nativo: query string preservada', apiUrl('/api/suggest-passage-questions?ref=Jo%203'), 'https://app.jesuscorner.app/api/suggest-passage-questions?ref=Jo%203')
delete globalThis.window

// ── Nenhuma chamada relativa a /api sobrou em src/ ──────────────────────
function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? walk(full) : /\.(js|jsx)$/.test(name) ? [full] : []
  })
}
const srcDir = new URL('../src', import.meta.url).pathname
const relativeCalls = walk(srcDir).flatMap(file => {
  const text = readFileSync(file, 'utf8')
  const hits = text.match(/(fetch|sendBeacon|new Request|new URL|EventSource)\(\s*['"`]\/api\//g) ?? []
  return hits.map(hit => `${file.slice(srcDir.length + 1)}: ${hit}`)
})
check('nenhum fetch/sendBeacon/new URL com "/api/" relativo em src/ (tudo passa por apiUrl)', relativeCalls, [])
const helpersWithPath = walk(srcDir).filter(file => /await fetch\(path,/.test(readFileSync(file, 'utf8')))
check('helpers authorizedPost/authorized usam apiUrl(path)', helpersWithPath, [])

// ── CORS central (middleware.js) ────────────────────────────────────────
check('middleware só roda nas rotas /api', middlewareConfig.matcher, '/api/:path*')
check('origens liberadas: só a do app nativo, nunca "*"', NATIVE_APP_ORIGINS, ['capacitor://localhost'])

const req = (method, origin) => new Request('https://app.jesuscorner.app/api/tts', {
  method,
  headers: origin ? { origin } : {},
})
check('sem Origin (web na mesma origem, webhooks, crons): passa direto', middleware(req('POST')), undefined)
check('origem desconhecida: passa direto, sem CORS', middleware(req('POST', 'https://evil.example')), undefined)
check('OPTIONS de origem desconhecida: passa direto (a função responde)', middleware(req('OPTIONS', 'https://evil.example')), undefined)
check('site de produção chamando a si mesmo com Origin: passa direto', middleware(req('POST', 'https://app.jesuscorner.app')), undefined)

const preflight = middleware(req('OPTIONS', 'capacitor://localhost'))
check('preflight do app: 204 respondido no próprio middleware', preflight.status, 204)
check('preflight do app: libera a origem certa', preflight.headers.get('access-control-allow-origin'), 'capacitor://localhost')
check('preflight do app: libera Authorization e Content-Type', preflight.headers.get('access-control-allow-headers'), 'Authorization, Content-Type')
check('preflight do app: GET e POST', preflight.headers.get('access-control-allow-methods'), 'GET, POST, OPTIONS')
check('preflight do app: não é repassado à função', preflight.headers.get('x-middleware-next'), null)

const post = middleware(req('POST', 'capacitor://localhost'))
check('POST do app: segue para a função (next)', post.headers.get('x-middleware-next'), '1')
check('POST do app: resposta ganha Access-Control-Allow-Origin', post.headers.get('access-control-allow-origin'), 'capacitor://localhost')
check('POST do app: Vary Origin (respostas guardadas no CDN)', post.headers.get('vary'), 'Origin')
check('nunca libera cookies entre origens', post.headers.get('access-control-allow-credentials'), null)

if (failures) {
  console.log(`\n${failures} falha(s).`)
  process.exit(1)
}
console.log('\nTudo certo.')
