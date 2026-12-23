// storeRedirect.js — para onde manda o link das lojas (api/baixar.js):
// iPhone/iPad → App Store, Android → Google Play, o resto (computador) →
// o app na web (app.jesuscorner.app). Só contas, sem I/O — testado em scripts/test-link-das-lojas.mjs.
//
// O código do anúncio (?c=VD01) segue junto para cada loja, no formato que
// ela entende: na Play, como UTM no `referrer` (aparece em Aquisição de
// usuários do Play Console); na App Store, como `ct` (campanha). No app na
// web ele segue como ?c=, que o app guarda para o relatório de cadastros.
//
// iPhone com o app ainda fora da App Store (`appleLive` falso — quem
// confere é api/baixar.js, perguntando à Apple): vai para o app na web,
// onde já dá para criar a conta, com o ?c= (que o app guarda para o
// relatório de cadastros). Quando o app sair na loja, o link passa a
// levar à App Store sozinho.
export const PLAY_PACKAGE = 'com.jesuscorner.app'
export const WEB_APP = 'https://app.jesuscorner.app'
const CODE = /^[A-Z0-9]{2,12}$/

export function cleanCode(raw) {
  const code = String(raw ?? '').trim().toUpperCase()
  return CODE.test(code) ? code : ''
}

// 'ios' | 'android' | 'other'. iPad com iPadOS se apresenta como Mac e cai
// no site — de lá ainda chega à App Store.
export function deviceFromUserAgent(ua) {
  const s = String(ua ?? '')
  if (/Android/i.test(s)) return 'android'
  if (/iPhone|iPad|iPod/i.test(s)) return 'ios'
  return 'other'
}

// Resposta da busca da Apple (itunes.apple.com/lookup): o app está na loja?
export function appleLookupLive(json, appleId) {
  const results = Array.isArray(json?.results) ? json.results : []
  return results.some(r => String(r?.trackId) === String(appleId))
}

export function storeUrl({ userAgent, code: rawCode, appleId, appleLive = true }) {
  const code = cleanCode(rawCode)
  const device = deviceFromUserAgent(userAgent)
  if (device === 'android') {
    const referrer = code ? `utm_source=anuncio&utm_medium=paid&utm_campaign=${code}&utm_content=${code}` : 'utm_source=anuncio&utm_medium=paid'
    return { device, url: `https://play.google.com/store/apps/details?id=${PLAY_PACKAGE}&referrer=${encodeURIComponent(referrer)}` }
  }
  const id = String(appleId ?? '').trim()
  if (device === 'ios') {
    if (appleLive && /^\d{6,12}$/.test(id)) {
      return { device, url: `https://apps.apple.com/app/id${id}${code ? `?ct=${code}` : ''}` }
    }
    // Ainda não está na App Store (ou sem o ID): o app na web.
    return { device, url: code ? `${WEB_APP}/?c=${code}` : `${WEB_APP}/` }
  }
  // Computador: o app na web, onde já dá para criar a conta.
  return { device, url: code ? `${WEB_APP}/?c=${code}` : `${WEB_APP}/` }
}
