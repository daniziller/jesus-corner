// Funil de entrada (2026-12-26): robôs fora, um id por aparelho, a
// plataforma de cada evento, a boas-vindas nova e o onboarding curto.
// node scripts/test-funil-de-entrada.mjs
import { readFileSync } from 'node:fs'
import { isAutomatedUserAgent, isAutomatedClient, normalizePlatform } from '../api/_lib/onboardingTracking.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// ── Gente de verdade passa ──────────────────────────────────────────────
const PESSOAS = {
  'Chrome no Android': 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  'app do iPhone (WKWebView)': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  'Safari no iPhone': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  'Chrome no Windows': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Edge no Windows': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  'navegador do Instagram': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0.0',
  'navegador do Facebook no Android': 'Mozilla/5.0 (Linux; Android 13; moto g54) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.0;]',
}
for (const [nome, ua] of Object.entries(PESSOAS)) check(`pessoa: ${nome}`, isAutomatedUserAgent(ua), false)

// ── Robôs ficam de fora ─────────────────────────────────────────────────
const ROBOS = {
  Googlebot: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  'prévia de link do Facebook': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  'robô da Meta': 'meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)',
  'Chrome sem tela': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36',
  Lighthouse: 'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 Chrome-Lighthouse',
  'teste de anúncios do Google': 'AdsBot-Google (+http://www.google.com/adsbot.html)',
  'robô do Bing': 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
  curl: 'curl/8.5.0',
  'script Python': 'python-requests/2.32.3',
  'sem identificação': '',
}
for (const [nome, ua] of Object.entries(ROBOS)) check(`robô: ${nome}`, isAutomatedUserAgent(ua), true)
check('navegador controlado por programa', isAutomatedClient({ userAgent: PESSOAS['Chrome no Windows'], webdriver: true }), true)
check('navegador normal', isAutomatedClient({ userAgent: PESSOAS['Chrome no Windows'], webdriver: false }), false)

// ── Plataforma ──────────────────────────────────────────────────────────
check('plataformas aceitas', ['web', 'google_play', 'app_store', 'android', '', null].map(normalizePlatform), ['web', 'google_play', 'app_store', null, null, null])

// ── Ligações ────────────────────────────────────────────────────────────
const cliente = ler('src/analytics/onboardingEvents.js')
check('um id por aparelho (localStorage), não por abertura', cliente.includes('localStorage.getItem(DEVICE_KEY)') && !cliente.includes('sessionStorage.'), true)
check('cliente não manda evento de robô', /if \(automated\(\)\) return/.test(cliente), true)
check('cliente manda a plataforma', cliente.includes('language, platform })'), true)
const api = ler('api/track-onboarding-event.js')
check('servidor descarta robô', api.includes("isAutomatedUserAgent(req.headers['user-agent'])"), true)
check('servidor grava a plataforma e aguenta banco sem a coluna', api.includes('platform: platformValue') && /\/platform\/i\.test/.test(api), true)
check('passo start é aceito', api.includes("'start'"), true)
const painel = ler('api/admin/onboarding.js')
check('painel lê a plataforma e aguenta banco sem a coluna', painel.includes('language, platform, created_at') && /\/platform\/i\.test/.test(painel), true)
const mig = ler('supabase/migrations/0127_onboarding_por_plataforma.sql')
check('migration: coluna idempotente e valores fechados', mig.includes('add column if not exists platform text') && mig.includes("platform in ('web', 'google_play', 'app_store')"), true)

// ── Boas-vindas e onboarding curto ──────────────────────────────────────
const welcome = ler('src/screens/WelcomeScreen.jsx')
check('boas-vindas mostra a amostra do app', welcome.includes('<TodayPreview L={L} lang={lang} />'), true)
const flow = ler('src/screens/OnboardingFlow.jsx')
check('onboarding sem a pergunta das dificuldades nem a demonstração', /const STEPS = \['time', 'chooseStart', 'plans'\]/.test(flow) && !flow.includes('import OnboardingDemo') && !flow.includes("step === 'pains'"), true)
check('a barra de passos conta as três telas', flow.includes('const TOTAL_QUESTIONS = STEPS.length'), true)
for (const lang of ['pt', 'en']) {
  const w = STRINGS[lang].welcome
  check(`${lang}: textos da amostra`, ['previewLabel', 'previewTitle', 'previewMinutes', 'previewWeek', 'previewAria'].every(k => typeof w[k] === 'string' && w[k]), true)
  check(`${lang}: botão diz que é grátis`, /grátis|free/i.test(w.startBtn), true)
  check(`${lang}: avisa que não pede cartão`, /cartão|card/i.test(w.promise1), true)
}
// A amostra mostra um tempo de verdade: Gênesis 1 e 2 no ritmo do app.
const { getChapterWords } = await import('../src/data/chapterWordCounts.js')
const { WORDS_PER_MINUTE } = await import('../src/data/bibleBlocks.js')
const gn = getChapterWords('Gênesis')
check('amostra: Gênesis 1 e 2 leva o tempo que o cartão mostra', `${Math.round((gn[0] + gn[1]) / WORDS_PER_MINUTE)} min`, STRINGS.pt.welcome.previewMinutes)

console.log(failures ? `\n${failures} falha(s).` : '\nTudo certo.')
process.exit(failures ? 1 : 0)
