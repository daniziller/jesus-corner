// test-produto-da-apple.mjs — o plano de uma compra no iPhone é o da
// transação assinada pela Apple, não o que o aparelho informa.
import { readFileSync } from 'node:fs'
import { appleProductIdOf } from '../api/_lib/accessRules.js'
import { findTierByAppleProductId, PAID_PLANS } from '../src/billing/storeTiers.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) { falhas++; console.log('  esperado:', JSON.stringify(expected), '\n  recebido:', JSON.stringify(actual)) }
}
const mensal = PAID_PLANS.month.appleProductId
const anual = PAID_PLANS.year.appleProductId

check('comprou o mensal e disse anual: vale o mensal', appleProductIdOf({ productId: mensal }, anual), mensal)
check('o plano registrado é o da transação', findTierByAppleProductId(appleProductIdOf({ productId: mensal }, anual)).interval, 'month')
check('os dois iguais: o mesmo', appleProductIdOf({ productId: anual }, anual), anual)
check('produto que não é do app na transação: não vira plano', findTierByAppleProductId(appleProductIdOf({ productId: 'com.outro.app.x' }, anual)) ?? null, null)
check('transação sem o campo: usa o informado', [appleProductIdOf({}, mensal), appleProductIdOf(null, mensal), appleProductIdOf({ productId: '' }, mensal)], [mensal, mensal, mensal])
check('nada informado e nada assinado: nulo', [appleProductIdOf({}, undefined), appleProductIdOf({ productId: 5 }, 7)], [null, null])

const api = readFileSync(new URL('../api/verify-apple-purchase.js', import.meta.url), 'utf8')
check('o endpoint decide o produto depois de verificar a assinatura', api.indexOf('await decodeSignedTransaction(jws)') < api.indexOf('appleProductIdOf(decoded, claimedProductId)') && api.indexOf('appleProductIdOf(decoded, claimedProductId)') < api.indexOf('findTierByAppleProductId(productId)'), true)
check('o produto gravado é o verificado', /apple_product_id: productId,/.test(api) && !/findTierByAppleProductId\(claimedProductId\)/.test(api), true)

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
