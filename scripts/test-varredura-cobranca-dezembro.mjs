// Varredura de cobrança e servidor (2026-12-20): mensagem de "outra conta"
// por loja, cortesia do painel com registro antes da assinatura e sem
// rastro da loja, compra nova do Google Play com linkedPurchaseToken,
// vencimento de assinatura de loja com 7 dias de tolerância (igual no app
// e no servidor), prazo nas chamadas ao modelo e na busca do texto bíblico,
// e o "Cancelar" da espera do estudo parando o servidor.
import { readFileSync } from 'node:fs'
import { isSubscriptionActive, STORE_GRACE_MS } from '../src/billing/subscriptionMath.js'
import { isActive } from '../api/_lib/entitlement.js'
import { checkoutErrorKey } from '../src/billing/checkoutErrors.js'
import { playRtdnCreateAction } from '../api/_lib/googlePlay.js'
import { AI_CALL_TIMEOUT_MS } from '../api/_lib/ai.js'
import { BIBLE_TEXT_TIMEOUT_MS } from '../api/_lib/bibleText.js'
import { STRINGS } from '../src/i18n/translations.js'

let failed = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) { failed++; console.log('   esperado:', JSON.stringify(expected), '\n   veio:    ', JSON.stringify(actual)) }
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// ── 1. "Outra conta" fala da loja certa ──
check('1 iPhone: account_mismatch → texto da App Store', checkoutErrorKey('account_mismatch', 'apple'), 'billing.appleAccountMismatch')
check('1 Google Play: account_mismatch → texto do Google Play', checkoutErrorKey('account_mismatch', 'google_play'), 'billing.playAccountMismatch')
check('1 outros erros não mudam', [checkoutErrorKey('other_provider_active', 'apple'), checkoutErrorKey('apple_verify_pending', 'apple'), checkoutErrorKey('qualquer', 'stripe')], ['billing.otherProviderActiveError', 'billing.appleVerifyPending', 'billing.checkoutError'])
for (const lang of ['pt', 'en']) {
  const texto = STRINGS[lang].billing.appleAccountMismatch
  check(`1 texto da Apple existe e fala da App Store, sem Google Play (${lang})`, typeof texto === 'string' && texto.includes('App Store') && !texto.includes('Google'), true)
}
check('1 a tela usa a regra com a loja do contexto', src('src/screens/UpgradeScreen.jsx').includes('checkoutErrorKey(err.message, storeContext)'), true)

// ── 2 e 3. Cortesia do painel ──
const acesso = src('api/admin/access.js')
const iGrant = acesso.indexOf(".from('access_grants').insert(")
const iSub = acesso.indexOf(".from('subscriptions').upsert(")
check('2 registro da cortesia gravado ANTES da assinatura', iGrant > 0 && iSub > iGrant, true)
check('2 falha no registro devolve 500 sem gravar a assinatura', /if \(grantError \|\| !grant\) \{[^}]*return res\.status\(500\)/.test(acesso), true)
check('2 falha na assinatura desfaz o registro e devolve 500', /\.from\('access_grants'\)\.delete\(\)\.eq\('id', grant\.id\)/.test(acesso) && /subError[\s\S]{0,400}return res\.status\(500\)\.json\(\{ error: 'grant_failed' \}\)/.test(acesso), true)
const upsertCortesia = acesso.slice(iSub, acesso.indexOf('})', iSub))
check('3 cortesia sem loja: billing_provider none e ids da loja limpos',
  ["billing_provider: 'none'", 'apple_original_transaction_id: null', 'google_play_purchase_token: null'].map(s => upsertCortesia.includes(s)), [true, true, true])
check('3 o banco aceita none em billing_provider', /billing_provider in \('stripe', 'google_play', 'apple', 'none'\)/.test(src('supabase/migrations/0019_store_billing.sql')), true)

// ── 4. Google Play: compra nova com linkedPurchaseToken ──
const linhaPlay = { status: 'active', access_type: 'recurring', billing_provider: 'google_play', google_play_purchase_token: 'antigo' }
check('4 token novo ligado ao da linha: troca o token', playRtdnCreateAction(linhaPlay, { linkedPurchaseToken: 'antigo' }), 'replace_linked')
check('4 sem ligação, linha ativa: deixa pro app', playRtdnCreateAction(linhaPlay, {}), 'skip')
check('4 ligação com outro token: deixa pro app', playRtdnCreateAction(linhaPlay, { linkedPurchaseToken: 'outro' }), 'skip')
check('4 vitalício nunca é trocado', playRtdnCreateAction({ ...linhaPlay, access_type: 'lifetime' }, { linkedPurchaseToken: 'antigo' }), 'skip')
check('4 linha do Stripe com o token antigo guardado: não troca', playRtdnCreateAction({ ...linhaPlay, billing_provider: 'stripe' }, { linkedPurchaseToken: 'antigo' }), 'skip')
check('4 sem linha ou linha vencida: cria', [playRtdnCreateAction(null, {}), playRtdnCreateAction({ ...linhaPlay, status: 'canceled' }, {})], ['create', 'create'])
const rtdn = src('api/google-play-rtdn.js')
check('4 o aviso usa a regra e lê o token da linha', rtdn.includes('playRtdnCreateAction(current, purchase)') && rtdn.includes("'status, access_type, billing_provider, google_play_purchase_token'"), true)
check('4 troca grava e reconhece a compra (created → acknowledge)', /if \(created === 'created'\) \{\s*await acknowledgeQuietly\(purchase, purchaseToken\)/.test(rtdn), true)
check('4 a regra olha linkedPurchaseToken', src('api/_lib/googlePlay.js').includes('purchase?.linkedPurchaseToken'), true)

// ── 5. Vencimento com tolerância: a mesma regra no app e no servidor ──
const agora = Date.UTC(2026, 11, 20, 12)
const dias = n => new Date(agora - n * 86400000).toISOString()
const casos = [
  ['Apple 3 dias depois do fim: ainda vale', { access_type: 'recurring', status: 'active', billing_provider: 'apple', current_period_end: dias(3) }, true],
  ['Apple 8 dias depois do fim: vencida', { access_type: 'recurring', status: 'active', billing_provider: 'apple', current_period_end: dias(8) }, false],
  ['Google Play 6 dias depois: ainda vale', { access_type: 'recurring', status: 'active', billing_provider: 'google_play', current_period_end: dias(6) }, true],
  ['Google Play 7 dias depois: vencida', { access_type: 'recurring', status: 'active', billing_provider: 'google_play', current_period_end: dias(7) }, false],
  ['Stripe 30 dias depois: fica pra reconciliação', { access_type: 'recurring', status: 'active', billing_provider: 'stripe', current_period_end: dias(30) }, true],
  ['loja sem data: não vence pela data', { access_type: 'recurring', status: 'active', billing_provider: 'apple', current_period_end: null }, true],
  ['vitalício com data velha: vale', { access_type: 'lifetime', status: 'active', billing_provider: 'apple', current_period_end: dias(90) }, true],
  ['cortesia sem data: vale', { access_type: 'free', status: 'active', billing_provider: 'none', current_period_end: null }, true],
  ['cancelada com o período passado: para na hora', { access_type: 'recurring', status: 'active', billing_provider: 'google_play', cancel_at_period_end: true, current_period_end: dias(1) }, false],
  ['status cancelado: não vale', { access_type: 'recurring', status: 'canceled', billing_provider: 'apple', current_period_end: dias(-10) }, false],
]
for (const [label, sub, esperado] of casos) check(`5 ${label}`, isSubscriptionActive(sub, agora), esperado)
check('5 tolerância é de 7 dias', STORE_GRACE_MS, 7 * 86400000)
check('5 servidor (isActive) dá o mesmo que a regra em todos os casos', casos.map(([, sub]) => isActive(sub, agora)), casos.map(([, sub]) => isSubscriptionActive(sub, agora)))
const loja = src('src/billing/subscriptionStore.js')
check('5 app (isPremiumActive) chama a mesma regra', /export function isPremiumActive\(subscription, nowMs = Date\.now\(\)\) \{\s*return isSubscriptionActive\(subscription, nowMs\)\s*\}/.test(loja) && loja.includes("from './subscriptionMath'"), true)
check('5 servidor lê billing_provider para aplicar a regra', src('api/_lib/entitlement.js').includes('current_period_end, billing_provider'), true)
const checkout = src('api/create-checkout-session.js')
check('5 checkout: 409 da outra loja usa isActive, não o status cru', /'apple'\) &&\s*isActive\(existing\)/.test(checkout) && !/existing\.status === 'active' \|\| existing\.status === 'trialing'/.test(checkout) && /current_period_end'\)/.test(checkout), true)

// ── 6. Prazo nas chamadas ao modelo e na busca do texto ──
const ai = src('api/_lib/ai.js')
const exportadas = [...ai.matchAll(/export async function (\w+)\(/g)].map(m => m[1])
const semPrazo = exportadas.filter(nome => {
  const ini = ai.indexOf(`export async function ${nome}(`)
  const fim = ai.indexOf('\nexport ', ini + 10)
  const corpo = ai.slice(ini, fim === -1 ? undefined : fim)
  if (!corpo.includes('generateText(')) return nome !== 'findThemePassages'
  return !/\.\.\.deadline\(AI_CALL_TIMEOUT_MS\.\w+\)|\.\.\.callLimit\(/.test(corpo)
})
check('6 toda função que chama o modelo tem prazo', semPrazo, [])
check('6 plano por tema segue com o prazo próprio (callLimit)', (ai.match(/\.\.\.callLimit\(timeoutMs, signal\)/g) ?? []).length, 2)
const vercel = JSON.parse(src('vercel.json'))
const maxDe = f => vercel.functions?.[f]?.maxDuration ?? 300
const quemChama = {
  regenerateThemePassage: ['api/regenerate-theme-passage.js', 1], generateStudy: ['api/generate-study.js', 1],
  generateGroupChallenge: ['api/generate-group-challenge.js', 1], answerTextQuestion: ['api/chat-about-text.js', 1],
  answerAboutPassage: ['api/ask-about-passage.js', 1], generateChapterContext: ['api/generate-chapter-context.js', 1],
  generateReflectionQuestionPair: ['api/generate-reflection-question-pair.js', 1], generateStudyDayContent: ['api/generate-study-day.js', 1],
  generateStudySynthesis: ['api/generate-study-synthesis.js', 1], generateSermonSummary: ['api/generate-sermon-summary.js', 2],
  generateReadingSummary: ['api/generate-reading-summary.js', 2], suggestPassageQuestions: ['api/suggest-passage-questions.js', 1],
  composePrayerRequest: ['api/compose-prayer-request.js', 1], suggestWeeklyQuestion: ['api/suggest-weekly-question.js', 1],
}
const naoCabe = Object.entries(quemChama).filter(([fn, [arq, tentativas]]) => !(AI_CALL_TIMEOUT_MS[fn] * tentativas + BIBLE_TEXT_TIMEOUT_MS + 5_000 <= maxDe(arq) * 1000))
check('6 cada prazo cabe no maxDuration da function (com a busca do texto)', naoCabe, [])
check('6 resumo semanal: prazo curto por pessoa', AI_CALL_TIMEOUT_MS.generateWeeklySummaryText <= 30_000, true)
const biblia = src('api/_lib/bibleText.js')
check('6 busca do texto bíblico com AbortController e 10 s', BIBLE_TEXT_TIMEOUT_MS === 10_000 && /new AbortController\(\)/.test(biblia) && /signal: controller\.signal/.test(biblia) && /tempo esgotado/.test(biblia), true)
check('6 cópias locais sem prazo removidas (dia do estudo, trocar passagem)',
  ['api/generate-study-day.js', 'api/regenerate-theme-passage.js'].map(f => [src(f).includes("from './_lib/bibleText.js'"), /async function fetchBookChapters/.test(src(f))]), [[true, false], [true, false]])

// ── 7. Cancelar a espera do estudo para o servidor ──
const store = src('src/themePlans/themePlansStore.js')
check('7 generateThemePlan aceita signal opcional', store.includes('export async function generateThemePlan(scope, paceId, lang, days, { signal, draft } = {})'), true)
check('7 o sinal aborta o fetch e vira erro cancelled', /signal\?\.addEventListener\?\.\('abort', onCancel/.test(store) && /err\.code = 'cancelled'/.test(store) && /if \(cancelled\) throw cancelledError\(\)/.test(store), true)
const plano = src('api/generate-theme-plan.js')
// Desde 2026-12-29 isso vale só sem study_drafts (app antigo): com a linha,
// a conexão cair não cancela mais (scripts/test-estudo-guardado.mjs).
check('7 servidor percebe a desconexão e passa o sinal ao modelo', /res\.on\?\.\('close', onClientGone\)/.test(plano) && /if \(!res\.writableEnded\) clientGone\.abort\(\)/.test(plano) && plano.includes('{ signal: clientGone.signal }'), true)
const iCancel = plano.indexOf('if (clientGone.signal.aborted)')
const iConta = plano.indexOf('await recordStudyGeneration(')
check('7 cancelado antes do fim: sai sem contar a vaga', iCancel > 0 && iConta > iCancel && !plano.slice(iCancel, plano.indexOf('return aiFailureResponse', iCancel)).includes('await recordStudyGeneration'), true)
check('7 o modelo recebe o sinal no plano por tema', /findThemePassages\(scope, canonicalBooks, lang, targetWords = 0, days = 7, \{ signal \} = \{\}\)/.test(ai) && /AbortSignal\.any\(\[timeout, signal\]\)/.test(ai), true)

if (failed) { console.log(`\n${failed} verificação(ões) falharam.`); process.exit(1) }
console.log('\nTudo certo.')
