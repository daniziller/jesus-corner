// Testa o link das lojas dos anúncios (/baixar): iPhone → App Store,
// Android → Google Play, computador → site, com o código do anúncio
// seguindo junto (api/_lib/storeRedirect.js), e a ligação no servidor e na
// área Campanhas do painel.
import { readFileSync } from 'node:fs'
import { storeUrl, deviceFromUserAgent, cleanCode, appleLookupLive } from '../api/_lib/storeRedirect.js'
import { storeLink } from '../src/admin/campaignMath.js'
import { STRINGS } from '../src/i18n/translations.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) falhas++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${label}`)
  if (!ok) console.log(`   esperado: ${JSON.stringify(expected)}\n   veio:     ${JSON.stringify(actual)}`)
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0'
const IPHONE_FB = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [FBAN/FBIOS;FBAV/490.0]'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 Instagram 350.0'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

check('aparelho pelo navegador (inclusive dentro do Instagram e do Facebook)', [IPHONE, IPHONE_FB, ANDROID, MAC, WINDOWS, ''].map(deviceFromUserAgent), ['ios', 'ios', 'android', 'other', 'other', 'other'])
check('iPhone → App Store com a campanha', storeUrl({ userAgent: IPHONE, code: 'vd01', appleId: '6741234567' }).url, 'https://apps.apple.com/app/id6741234567?ct=VD01')
check('iPhone sem código', storeUrl({ userAgent: IPHONE, code: '', appleId: '6741234567' }).url, 'https://apps.apple.com/app/id6741234567')
check('iPhone sem o ID do app configurado → app na web', storeUrl({ userAgent: IPHONE, code: 'VD01', appleId: '' }).url, 'https://app.jesuscorner.app/?c=VD01')
check('iPhone com o app ainda fora da App Store → app na web, com o código', storeUrl({ userAgent: IPHONE, code: 'VD01', appleId: '6741234567', appleLive: false }).url, 'https://app.jesuscorner.app/?c=VD01')
check('…e o link genérico', storeUrl({ userAgent: IPHONE, code: '', appleId: '6741234567', appleLive: false }).url, 'https://app.jesuscorner.app/')
check('Android não depende da Apple', storeUrl({ userAgent: ANDROID, code: '', appleLive: false }).url.startsWith('https://play.google.com/'), true)
check('busca da Apple: fora da loja', appleLookupLive({ resultCount: 0, results: [] }, '6741234567'), false)
check('busca da Apple: na loja', appleLookupLive({ resultCount: 1, results: [{ trackId: 6741234567 }] }, '6741234567'), true)
check('busca da Apple: outro app ou resposta estranha', [appleLookupLive({ results: [{ trackId: 1 }] }, '6741234567'), appleLookupLive(null, '6741234567')], [false, false])
check('Android → Google Play com UTM no referrer',
  storeUrl({ userAgent: ANDROID, code: 'VD01' }).url,
  'https://play.google.com/store/apps/details?id=com.jesuscorner.app&referrer=utm_source%3Danuncio%26utm_medium%3Dpaid%26utm_campaign%3DVD01%26utm_content%3DVD01')
check('computador → app na web com o código', storeUrl({ userAgent: WINDOWS, code: 'VD01', appleId: '6741234567' }).url, 'https://app.jesuscorner.app/?c=VD01')
check('código inválido não vai junto', [cleanCode('<script>'), cleanCode('a'), cleanCode(' st03 ')], ['', '', 'ST03'])
check('código inválido: app na web sem ?c=', storeUrl({ userAgent: MAC, code: 'x y' }).url, 'https://app.jesuscorner.app/')

check('link copiado no painel', storeLink('VD01'), 'https://app.jesuscorner.app/baixar?c=VD01')
const vercel = JSON.parse(src('vercel.json'))
check('/baixar vai para a função', vercel.rewrites.some(r => r.source === '/baixar' && r.destination === '/api/baixar'), true)
const api = src('api/baixar.js')
check('a função conta a visita, sem guardar o redirecionamento em cache, e lê o ID do app do servidor',
  [/record_campaign_visit/.test(api), /no-store/.test(api), /Vary', 'User-Agent'/.test(api), /process\.env\.APPLE_APP_APPLE_ID/.test(api), /redirect\(302/.test(api)], [true, true, true, true, true])
check('app na App Store: o iPhone vai direto para a loja, sem consultar a Apple', [/itunes\.apple\.com\/lookup/.test(api), /storeUrl\(\{ userAgent, code, appleId \}\)/.test(api)], [false, true])
const painel = src('src/admin/CampaignsSection.jsx')
check('botão "Lojas" em cada anúncio e no link recém-criado', [(painel.match(/storeLink\(ad\.code\)/g) ?? []).length, /storeLink\(done\.code\)/.test(painel)], [2, true])
for (const lang of ['pt', 'en']) {
  check(`textos (${lang})`, ['storeLabel', 'storeHint', 'copyStore', 'copyStoreAria'].filter(k => typeof STRINGS[lang].admin.campaigns[k] !== 'string'), [])
}

const baixarSrc = readFileSync(new URL('../api/baixar.js', import.meta.url), 'utf8')
check('/baixar?site=1 não conta a visita de novo (o site já contou)', /if \(req\.query\?\.site !== '1' && countable\) await countVisit\(code\)/.test(baixarSrc), true)
check('/baixar não conta robôs, prévias de link, pré-carregamento nem HEAD (mas sempre redireciona)', /req\.method === 'GET' && !isAutomatedUserAgent\(userAgent\) && !isPrefetchRequest\(req\.headers\)/.test(baixarSrc) && /res\.redirect\(302, url\)/.test(baixarSrc), true)
if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
