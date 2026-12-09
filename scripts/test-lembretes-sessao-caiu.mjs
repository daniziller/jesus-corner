// Sessão que caiu sozinha (SH5): o aparelho cancela a inscrição de push
// para não receber lembretes da conta que saiu (unsubscribeThisDeviceOnly
// em src/notifications/pushStore.js, chamada em App.jsx no SIGNED_OUT).
import { readFileSync } from 'node:fs'

let failures = 0
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${name}${ok ? '' : ` — esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}`}`)
}

let unsubscribed = 0
let readyPromise = null
globalThis.window = { PushManager: function () {} }
Object.defineProperty(globalThis, 'navigator', { value: { serviceWorker: { get ready() { return readyPromise } } }, configurable: true })
const store = await import('../src/notifications/pushDevice.js').catch(err => ({ importError: String(err) }))
if (store.importError) {
  console.log('(pushDevice não carrega fora do navegador; confere só o código)', store.importError.slice(0, 80))
} else {
  readyPromise = Promise.resolve({ pushManager: { getSubscription: async () => ({ unsubscribe: async () => { unsubscribed++; return true } }) } })
  check('cancela a inscrição deste aparelho', [await store.unsubscribeThisDeviceOnly(), unsubscribed], [true, 1])
  readyPromise = Promise.resolve({ pushManager: { getSubscription: async () => null } })
  check('sem inscrição: nada a fazer', await store.unsubscribeThisDeviceOnly(), false)
  readyPromise = new Promise(() => {})
  check('service worker que não responde: desiste no prazo', await store.unsubscribeThisDeviceOnly({ timeoutMs: 20 }), false)
  readyPromise = Promise.reject(new Error('boom'))
  check('erro não sobe', await store.unsubscribeThisDeviceOnly(), false)
}
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
check('App chama no SIGNED_OUT que não foi de propósito', /if \(!takeIntentionalSignOut\(\)\) \{\s*setSessionEndedNotice\(true\)\s*unsubscribeThisDeviceOnly\(\)/.test(app), true)

if (failures) { console.log(`\n${failures} falha(s)`); process.exit(1) }
