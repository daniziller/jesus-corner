// Regras do registro de eventos do funil de entrada
// (api/track-onboarding-event.js e src/analytics/onboardingEvents.js).
// Arquivo sem imports, para ser testado em Node e usado dos dois lados.

// Robôs que abrem o app sem ser gente: buscadores, prévias de link das
// redes, testes de velocidade, navegadores sem tela e scripts. Na análise
// de 2026-12-26, 298 das 466 "aberturas da boas-vindas" vinham de fora do
// Brasil e 98% delas nunca tocaram em nada — o funil precisa deixar isso
// de fora para mostrar o que as pessoas de verdade fazem.
const AUTOMATED_UA = /bot\b|bot\/|crawl|spider|slurp|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|preview|facebookexternalhit|meta-externalagent|google-inspectiontool|googleother|apis-google|mediapartners|adsbot|bingpreview|petalbot|yandex|baidu|bytespider|python|curl\/|wget|node-fetch|axios|go-http|okhttp|java\/|phantomjs|puppeteer|playwright|selenium/i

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
