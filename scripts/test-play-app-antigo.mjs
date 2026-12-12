// App da Play sem a cobrança do Google (versão antiga): a tela de assinatura
// não pode cair no Stripe (src/billing/playApp.js + UpgradeScreen).
// node scripts/test-play-app-antigo.mjs
import { readFileSync } from 'node:fs'
import { rememberPlayAppLaunch, isPlayApp, PLAY_STORE_URL } from '../src/billing/playApp.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}

function fakeWin(referrer, store = {}) {
  return {
    document: { referrer },
    sessionStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v) },
    },
  }
}

check('sem window: não é o app da Play', isPlayApp(null), false)
check('navegador comum: não é o app da Play', isPlayApp(fakeWin('https://www.google.com/')), false)
check('aberto pelo app da Play (com barra)', isPlayApp(fakeWin('android-app://com.jesuscorner.app/')), true)
check('aberto pelo app da Play (sem barra)', isPlayApp(fakeWin('android-app://com.jesuscorner.app')), true)
check('link aberto pelo Gmail não conta', isPlayApp(fakeWin('android-app://com.google.android.gm/')), false)
check('outro pacote com o mesmo começo não conta', isPlayApp(fakeWin('android-app://com.jesuscorner.app.fake/')), false)

// O referrer some depois da primeira navegação: o que vale é o guardado.
const store = {}
rememberPlayAppLaunch(fakeWin('android-app://com.jesuscorner.app/', store))
check('guardado ao abrir', store.jc_play_app, '1')
check('depois de navegar (sem referrer), continua sendo o app da Play', isPlayApp(fakeWin('', store)), true)
const store2 = {}
rememberPlayAppLaunch(fakeWin('https://jesuscorner.app/', store2))
check('navegador comum não guarda nada', store2.jc_play_app, undefined)
const broken = { document: { referrer: 'android-app://com.jesuscorner.app/' }, sessionStorage: { setItem() { throw new Error('quota') }, getItem() { throw new Error('quota') } } }
check('sessionStorage quebrado não derruba o app', (() => { rememberPlayAppLaunch(broken); return isPlayApp(broken) })(), true)
check('link da Play Store do nosso app', PLAY_STORE_URL, 'https://play.google.com/store/apps/details?id=com.jesuscorner.app')

// Tela de assinatura: no app da Play antigo, nada de Stripe.
const upgrade = readFileSync(new URL('../src/screens/UpgradeScreen.jsx', import.meta.url), 'utf8')
check('Upgrade começa no modo "atualize" dentro do app da Play', upgrade.includes("isPlayApp() ? 'google_play_update' : 'stripe'"), true)
check('Upgrade não assina enquanto precisa atualizar', upgrade.includes('if (submitting || needsPlayUpdate) return'), true)
const main = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8')
check('main.jsx guarda o referrer ao abrir', main.includes('rememberPlayAppLaunch()'), true)

const tr = readFileSync(new URL('../src/i18n/translations.js', import.meta.url), 'utf8')
for (const key of ['playUpdateTitle', 'playUpdateBody', 'playUpdateBtn']) {
  check(`texto ${key} em pt e en`, (tr.match(new RegExp(`\\b${key}:`, 'g')) ?? []).length, 2)
}

if (failures) { console.log(`\n${failures} falha(s).`); process.exit(1) }
console.log('\nTudo certo.')
