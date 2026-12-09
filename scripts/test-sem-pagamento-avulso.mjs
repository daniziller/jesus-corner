// O webhook do Stripe não dá mais acesso vitalício por pagamento único
// (D2): o app só vende assinatura e, conferido no Stripe em 9/12/2026, não
// há link de pagamento avulso. Uma compra assim só fica no log.
// node scripts/test-sem-pagamento-avulso.mjs
import { readFileSync } from 'node:fs'

const src = readFileSync(new URL('../api/stripe-webhook.js', import.meta.url), 'utf8')
const checks = [
  ['sem upsertFromOneTimeSession', !src.includes('upsertFromOneTimeSession')],
  ['sem gravar vitalício pelo webhook', !/access_type: 'lifetime'/.test(src)],
  ['compra avulsa inesperada vai pro log', /session\.mode === 'payment'\) \{[\s\S]*?console\.error\('Unexpected one-time Stripe checkout/.test(src)],
  ['assinatura continua sendo gravada', /if \(session\.subscription\) \{[\s\S]*?upsertFromSubscription\(subscription, event\.created\)/.test(src)],
]
let failures = 0
for (const [name, ok] of checks) { if (!ok) failures++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}`) }
console.log(failures === 0 ? '\nTudo certo.' : `\n${failures} falha(s).`)
if (failures) process.exit(1)
