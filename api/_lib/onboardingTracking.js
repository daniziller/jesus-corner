// Regras do registro de eventos do funil de entrada
// (api/track-onboarding-event.js e src/analytics/onboardingEvents.js).
// Arquivo sem imports, para ser testado em Node e usado dos dois lados.

// Robôs que abrem o app sem ser gente: buscadores, prévias de link das
// redes, testes de velocidade, navegadores sem tela e scripts. Na análise
// de 2026-12-26, 298 das 466 "aberturas da boas-vindas" vinham de fora do
// Brasil e 98% delas nunca tocaram em nada — o funil precisa deixar isso
// de fora para mostrar o que as pessoas de verdade fazem.
// "(?<!cu)bot": celulares Cubot ("Android 11; CUBOT P50") são gente.
const AUTOMATED_UA = /(?<!cu)bot\b|bot\/|crawl|spider|slurp|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|preview|facebookexternalhit|meta-externalagent|google-inspectiontool|googleother|apis-google|mediapartners|adsbot|bingpreview|petalbot|yandex|baidu|bytespider|python|curl\/|wget|node-fetch|axios|go-http|okhttp|java\/|phantomjs|puppeteer|playwright|selenium/i

export function isAutomatedUserAgent(ua) {
  if (typeof ua !== 'string' || !ua.trim()) return true
  return AUTOMATED_UA.test(ua)
}

// Navegador controlado por programa (Selenium, Playwright, testes
// automáticos de loja): o próprio navegador avisa em navigator.webdriver.
export function isAutomatedClient({ userAgent, webdriver } = {}) {
  return webdriver === true || isAutomatedUserAgent(userAgent)
}

export const PLATFORMS = ['web', 'google_play', 'app_store']

export function normalizePlatform(value) {
  return PLATFORMS.includes(value) ? value : null
}

// Pedido automático de pré-carregamento ou prévia (o navegador do
// Instagram/Facebook busca o link antes do toque; prévias de link): avisa
// num destes cabeçalhos. Não é a pessoa abrindo o link.
export function isPrefetchRequest(headers = {}) {
  const h = name => String(headers?.[name] ?? '').toLowerCase()
  return ['sec-purpose', 'purpose', 'x-purpose', 'x-moz'].some(n => /prefetch|preview|prerender/.test(h(n)))
}

// O id do aparelho no funil vale DEVICE_ID_MAX_DAYS dias (LGPD: não fica
// um identificador fixo para sempre, gravado antes de qualquer conta).
// `raw` é o que está guardado: JSON { id, at } ou, no formato antigo, só o
// id (vale a partir de agora). Devolve { id, at } válido ou null (gerar
// um novo).
export const DEVICE_ID_MAX_DAYS = 90
export function freshDeviceId(raw, nowMs, maxDays = DEVICE_ID_MAX_DAYS) {
  if (typeof raw !== 'string' || !raw) return null
  let parsed = null
  try { parsed = JSON.parse(raw) } catch { parsed = null }
  if (!parsed || typeof parsed !== 'object') return /^[0-9a-f-]{16,}$/i.test(raw) ? { id: raw, at: nowMs } : null
  if (typeof parsed.id !== 'string' || !Number.isFinite(parsed.at)) return null
  return nowMs - parsed.at < maxDays * 86400000 ? { id: parsed.id, at: parsed.at } : null
}
