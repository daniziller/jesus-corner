// storeRedirect.js — para onde manda o link das lojas (api/baixar.js):
// iPhone/iPad → App Store, Android → Google Play, o resto (computador) →
// o site. Só contas, sem I/O — testado em scripts/test-link-das-lojas.mjs.
//
// O código do anúncio (?c=VD01) segue junto para cada loja, no formato que
// ela entende: na Play, como UTM no `referrer` (aparece em Aquisição de
// usuários do Play Console); na App Store, como `ct` (campanha). No site
// ele segue como ?c=, igual ao link normal da área Campanhas.
export const PLAY_PACKAGE = 'com.jesuscorner.app'
export const SITE = 'https://jesuscorner.app'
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

export function storeUrl({ userAgent, code: rawCode, appleId }) {
  const code = cleanCode(rawCode)
  const device = deviceFromUserAgent(userAgent)
  if (device === 'android') {
    const referrer = code ? `utm_source=anuncio&utm_medium=paid&utm_campaign=${code}&utm_content=${code}` : 'utm_source=anuncio&utm_medium=paid'
    return { device, url: `https://play.google.com/store/apps/details?id=${PLAY_PACKAGE}&referrer=${encodeURIComponent(referrer)}` }
  }
  const id = String(appleId ?? '').trim()
  if (device === 'ios' && /^\d{6,12}$/.test(id)) {
    return { device, url: `https://apps.apple.com/app/id${id}${code ? `?ct=${code}` : ''}` }
  }
  // Computador, ou iPhone sem o ID do app configurado: o site.
  return { device, url: code ? `${SITE}/?c=${code}` : `${SITE}/` }
}
