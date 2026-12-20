// O texto de "Minha assinatura" mora num lugar só (profileSubscription.js)
// e as duas telas do Perfil (celular e computador) o usam. As cópias já
// divergiram uma vez: a folha mostrava o valor mensal de uma assinatura
// cancelada.
// node scripts/test-assinatura-perfil.mjs
import { readFileSync } from 'node:fs'

let failures = 0
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failures++
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${ok ? '' : `\n     got:  ${JSON.stringify(got)}\n     want: ${JSON.stringify(want)}`}`)
}
const read = p => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')

const shared = read('screens/profileSubscription.js')
check('a função mora em profileSubscription.js', /export function subscriptionSub\(subscription, hasPremium, lang, trial = null\)/.test(shared), true)
check('cancelada vem antes do valor mensal', shared.indexOf('subscriptionCanceledSub') < shared.indexOf('subscriptionRecurringSub'), true)
for (const screen of ['screens/ProfileScreen.jsx', 'screens/ProfileSheet.jsx']) {
  const src = read(screen)
  check(`${screen}: sem cópia própria`, /function subscriptionSub\(/.test(src), false)
  check(`${screen}: usa a compartilhada`, [/import \{[^}]*subscriptionSub[^}]*\} from '\.\/profileSubscription'/.test(src), src.includes('sub={subscriptionSub(subscription, session.hasPremium, lang, session.trial)}')], [true, true])
}

console.log(failures === 0 ? '\nTudo certo.' : `\n${failures} falha(s).`)
if (failures) process.exit(1)
