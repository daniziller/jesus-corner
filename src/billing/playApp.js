// Aberto pelo app da Play Store? (caso real, 2026-12-11: a versão da Play
// que estava publicada, versionCode 4, é anterior à cobrança do Google — sem
// o Digital Goods API, a tela de assinatura caía no Stripe, o que o Google
// não permite dentro de app da Play.)
//
// O app da Play (TWA) abre a página com referrer
// android-app://com.jesuscorner.app. O referrer só existe na primeira
// página; depois de qualquer navegação interna ele some — por isso fica
// guardado em sessionStorage, que dura enquanto o app estiver aberto. Só o
// nosso pacote conta: um link aberto pelo Gmail chega com
// android-app://com.google.android.gm e é navegador comum.
export const PLAY_APP_PACKAGE = 'com.jesuscorner.app'
export const PLAY_STORE_URL = `https://play.google.com/store/apps/details?id=${PLAY_APP_PACKAGE}`
const STORAGE_KEY = 'jc_play_app'

function fromPlayReferrer(win) {
  const ref = win?.document?.referrer ?? ''
  return ref === `android-app://${PLAY_APP_PACKAGE}` || ref.startsWith(`android-app://${PLAY_APP_PACKAGE}/`)
}

// Chamado uma vez ao abrir (main.jsx), antes de qualquer navegação.
export function rememberPlayAppLaunch(win = typeof window !== 'undefined' ? window : null) {
  if (!win || !fromPlayReferrer(win)) return
  try { win.sessionStorage?.setItem(STORAGE_KEY, '1') } catch { /* modo privado etc. */ }
}

export function isPlayApp(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return false
  if (fromPlayReferrer(win)) return true
  try { return win.sessionStorage?.getItem(STORAGE_KEY) === '1' } catch { return false }
}
