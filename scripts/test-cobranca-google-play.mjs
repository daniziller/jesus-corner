// Cobrança pelo Google Play dentro do app Android (A2, 2026-12-09): o
// projeto Android tem a biblioteca de cobrança, o servidor reconhece a
// compra (acknowledge) e recupera compra não confirmada, e o app mostra o
// erro certo.
// node scripts/test-cobranca-google-play.mjs
import { readFileSync } from 'node:fs'
import { needsAcknowledge, playSubscriptionRow } from '../api/_lib/googlePlay.js'
import { PAID_PLANS, GOOGLE_PLAY_PRODUCT_IDS, findTierByGooglePlayProductId } from '../src/billing/storeTiers.js'

let failures = 0
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${name}${ok ? '' : ` — esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// ── Projeto Android ─────────────────────────────────────────────────────
const manifest = ler('android-twa/app/src/main/AndroidManifest.xml')
check('manifest: PaymentActivity com a ação de pagamento do Chrome', [/playbilling\.provider\.PaymentActivity/.test(manifest), /org\.chromium\.intent\.action\.PAY/.test(manifest), /https:\/\/play\.google\.com\/billing/.test(manifest)], [true, true, true])
check('manifest: PaymentService (IS_READY_TO_PAY)', [/playbilling\.provider\.PaymentService/.test(manifest), /IS_READY_TO_PAY/.test(manifest)], [true, true])
check('gradle: biblioteca de cobrança do androidbrowserhelper', /com\.google\.androidbrowserhelper:billing:/.test(ler('android-twa/app/build.gradle')), true)
check('DelegationService registra o Digital Goods', /registerExtraCommandHandler\(\s*new DigitalGoodsRequestHandler/.test(ler('android-twa/app/src/main/java/com/jesuscorner/app/DelegationService.java')), true)
const versionCode = Number(ler('android-twa/app/build.gradle').match(/versionCode (\d+)/)?.[1])
check('versionCode igual no gradle e no twa-manifest', JSON.parse(ler('android-twa/twa-manifest.json')).appVersionCode, versionCode)

// ── Um produto por plano ────────────────────────────────────────────────
check('productIds do Play, um por plano', GOOGLE_PLAY_PRODUCT_IDS, ['premium_monthly', 'premium_annual'])
check('base plans ativos no Play Console (o anual é premium-yearly desde 12/12/2026)', Object.values(PAID_PLANS).map(p => p.googlePlayBasePlan), ['premium-monthly', 'premium-yearly'])
check('productId → plano', GOOGLE_PLAY_PRODUCT_IDS.map(id => findTierByGooglePlayProductId(id)?.interval), ['month', 'year'])
const tela = ler('src/screens/UpgradeScreen.jsx')
check('a tela compra o produto do plano escolhido', /startPlayBillingPurchase\(\{ sku: plan\.googlePlayProductId/.test(tela), true)
check('a tela pede o preço dos dois produtos', [/useStorePrices\(storeContext\)/.test(tela), /getPlaySkuDetails\(GOOGLE_PLAY_PRODUCT_IDS\)/.test(ler('src/billing/useStorePrices.js'))], [true, true])
check('o produto único antigo saiu do código', /GOOGLE_PLAY_SUBSCRIPTION_ID/.test(tela + ler('src/billing/storeTiers.js') + ler('src/billing/subscriptionStore.js')), false)

// ── Acknowledge ─────────────────────────────────────────────────────────
const compra = extra => ({
  subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
  acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
  regionCode: 'BR',
  latestOrderId: 'GPA.1',
  lineItems: [{ productId: 'premium_annual', expiryTime: '2027-12-09T00:00:00Z', offerDetails: { basePlanId: 'premium-yearly' }, autoRenewingPlan: { autoRenewEnabled: true } }],
  ...extra,
})
check('pendente e ativa: reconhece', needsAcknowledge(compra()), true)
check('pendente na carência: reconhece', needsAcknowledge(compra({ subscriptionState: 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD' })), true)
check('já reconhecida: não reconhece de novo', needsAcknowledge(compra({ acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' })), false)
check('pagamento pendente / vencida: não reconhece', [needsAcknowledge(compra({ subscriptionState: 'SUBSCRIPTION_STATE_PENDING' })), needsAcknowledge(compra({ subscriptionState: 'SUBSCRIPTION_STATE_EXPIRED' }))], [false, false])
const verify = ler('api/verify-google-play-purchase.js')
check('compra: reconhece depois de gravar', verify.indexOf("upsert(row)") > 0 && verify.indexOf('acknowledgeSubscription(purchase, purchaseToken)') > verify.indexOf("upsert(row)"), true)
check('compra: acknowledge usa o productId do item', /subscriptionId: productId/.test(ler('api/_lib/googlePlay.js')), true)

// ── A linha da assinatura ───────────────────────────────────────────────
const agora = Date.UTC(2026, 11, 9, 12)
const linha = playSubscriptionRow({ userId: 'u1', purchase: compra(), purchaseToken: 'tok', nowMs: agora })
check('linha: plano, preço e moeda vêm da compra', [linha.plan, linha.tier, linha.amount_cents, linha.currency, linha.status, linha.google_play_product_id], ['annual', 'premium', 29990, 'brl', 'active', 'premium-yearly'])
check('linha: compra no base plan anual antigo (premium-annual, desativado) ainda vira o anual', playSubscriptionRow({ userId: 'u1', purchase: compra({ lineItems: [{ ...compra().lineItems[0], offerDetails: { basePlanId: 'premium-annual' } }] }), purchaseToken: 'tok', nowMs: agora })?.plan, 'annual')
check('linha: cancelamento no fim do período', playSubscriptionRow({ userId: 'u1', purchase: compra({ lineItems: [{ ...compra().lineItems[0], autoRenewingPlan: { autoRenewEnabled: false } }] }), purchaseToken: 'tok', nowMs: agora }).cancel_at_period_end, true)
check('linha: base plan desconhecido cai no productId', playSubscriptionRow({ userId: 'u1', purchase: compra({ regionCode: 'US', lineItems: [{ productId: 'premium_monthly', expiryTime: '2027-01-09T00:00:00Z', offerDetails: { basePlanId: 'outro' } }] }), purchaseToken: 'tok', nowMs: agora })?.amount_cents, 799)
check('linha: plano que não é nosso → nada', playSubscriptionRow({ userId: 'u1', purchase: compra({ lineItems: [{ productId: 'x', offerDetails: { basePlanId: 'y' } }] }), purchaseToken: 'tok', nowMs: agora }), null)
check('compra: cancelamento gravado (via playSubscriptionRow)', /cancel_at_period_end: cancelAtPeriodEnd/.test(ler('api/_lib/googlePlay.js')) && /playSubscriptionRow\(/.test(verify), true)
check('compra: vitalício não é trocado; compra vencida não apaga outra assinatura', [/existing\?\.access_type === 'lifetime'/.test(verify), /row\.status !== 'active' && existing && existing\.google_play_purchase_token !== purchaseToken/.test(verify)], [true, true])
check('compra: só cancela o Stripe se a compra do Play vale', /row\.status === 'active' && existing\?\.stripe_subscription_id/.test(verify), true)

// ── Aviso do Play (RTDN) ────────────────────────────────────────────────
const rtdn = ler('api/google-play-rtdn.js')
check('aviso: sem linha, cria pela conta que vem na compra', [/createRowFromPurchase\(purchase, purchaseToken\)/.test(rtdn), /obfuscatedExternalAccountId/.test(rtdn)], [true, true])
// A regra saiu para playRtdnCreateAction (api/_lib/googlePlay.js, 2026-12-20),
// que também troca o token quando a compra nova traz linkedPurchaseToken.
const gp = ler('api/_lib/googlePlay.js')
check('aviso: não cria por cima de vitalício ou de outro acesso ativo', [/if \(current\.access_type === 'lifetime'\) return 'skip'/.test(gp), /if \(current\.status === 'active' \|\| current\.status === 'trialing'\) return 'skip'/.test(gp), rtdn.includes("if (action === 'skip')")], [true, true, true])
check('aviso: só cria compra que vale', /row\.status !== 'active'/.test(rtdn), true)
check('aviso: reconhece como reforço', (rtdn.match(/await acknowledgeQuietly\(purchase, purchaseToken\)/g) ?? []).length, 2)
check('aviso: atualização continua sem mexer em vitalício', /\.neq\('access_type', 'lifetime'\)/.test(rtdn), true)

// ── App: erros e recuperação ────────────────────────────────────────────
const store = ler('src/billing/subscriptionStore.js')
check('só AbortError é "a pessoa fechou"', /err\?\.name === 'AbortError' \? 'user_cancelled' : 'play_payment_failed'/.test(store), true)
check('confirmação que falha depois de pagar vira "pendente"', /throw new Error\('play_verify_pending'\)/.test(store), true)
check('recuperação lista as compras do Play e confere no servidor', [/service\.listPurchases\(\)/.test(store), /verifyPlayPurchase\(p\.purchaseToken/.test(store)], [true, true])
check('a tela recupera ao abrir sem Premium, no Play e na Apple', /storeContext !== 'google_play' && storeContext !== 'apple'\) \|\| premiumNow\) return[\s\S]{0,160}recoverIOSPurchases : restorePlayPurchases/.test(tela), true)
check('Apple: confirmação que falha depois de pagar vira "pendente"', /throw new Error\('apple_verify_pending'\)/.test(store), true)
check('Apple: recuperação silenciosa não sincroniza com a App Store', /StoreKitPlugin\.pendingPurchases\(\)/.test(store), true)
const tr = ler('src/i18n/translations.js')
check('textos dos erros em PT e EN', ['playPaymentError', 'playVerifyPending', 'playAccountMismatch'].map(k => (tr.match(new RegExp(`${k}:`, 'g')) ?? []).length), [2, 2, 2])
// O mapa saiu da tela para src/billing/checkoutErrors.js (account_mismatch
// agora depende da loja — ver scripts/test-varredura-cobranca-dezembro.mjs).
const errosDaCompra = ler('src/billing/checkoutErrors.js')
check('a tela mapeia cada erro para o texto', ["play_payment_failed: 'billing.playPaymentError'", "play_verify_pending: 'billing.playVerifyPending'", "'billing.playAccountMismatch'"].map(s => errosDaCompra.includes(s)).concat(tela.includes('checkoutErrorKey(err.message, storeContext)')), [true, true, true, true])

console.log(failures ? `\n${failures} falha(s).` : '\nTudo certo.')
if (failures) process.exit(1)
