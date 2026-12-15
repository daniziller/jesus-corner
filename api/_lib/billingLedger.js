// Livro de pagamentos (billing_events, migration 0104): uma linha por
// cobrança, renovação, cancelamento ou reembolso. É o que deixa o relatório
// de Campanhas contar renovações e somar receita — a tabela subscriptions
// só guarda a situação atual de cada assinatura.
//
// Quem chama: api/billing-reconcile.js (Stripe: faturas e reembolsos),
// api/stripe-webhook.js (cancelamentos), api/google-play-rtdn.js,
// api/apple-server-notifications.js e as duas confirmações de compra.
//
// Regra de ouro: gravar aqui NUNCA pode derrubar um pagamento. Por isso
// recordBillingEvents não lança erro — uma falha só fica no log, e a
// cobrança/aviso segue normalmente.
//
// As funções "…Events" são puras (só traduzem o que a origem mandou em
// linhas da tabela) e têm teste em scripts/test-campanhas.mjs.

const PLANS = new Set(['monthly', 'annual'])
const cleanPlan = plan => (PLANS.has(plan) ? plan : null)
const cleanCurrency = c => (/^[a-z]{3}$/i.test(String(c ?? '')) ? String(c).toLowerCase() : null)
const cleanCents = n => (Number.isFinite(Number(n)) && Number(n) > 0 ? Math.round(Number(n)) : 0)
const iso = ms => (Number.isFinite(ms) ? new Date(ms).toISOString() : new Date().toISOString())

function row({ key, userId, provider, kind, plan, amountCents, currency, at }) {
  if (!key || !userId) return null
  return {
    event_key: String(key).slice(0, 200),
    user_id: userId,
    provider,
    kind,
    plan: cleanPlan(plan),
    amount_cents: cleanCents(amountCents),
    currency: cleanCurrency(currency),
    occurred_at: iso(at),
  }
}

// ── Stripe ──────────────────────────────────────────────────────────────

// Mensal ou anual pelo tamanho do período cobrado na fatura.
export function planFromStripeInvoice(invoice) {
  for (const line of invoice?.lines?.data ?? []) {
    const start = line?.period?.start, end = line?.period?.end
    if (Number.isFinite(start) && Number.isFinite(end) && end > start) return (end - start) / 86400 > 300 ? 'annual' : 'monthly'
  }
  return null
}

// A conta dona da fatura, pelo metadata que a assinatura carrega
// (api/create-checkout-session.js grava supabase_user_id nela).
export function userIdFromStripeInvoice(invoice) {
  const fromParent = invoice?.parent?.subscription_details?.metadata?.supabase_user_id
  const fromLegacy = invoice?.subscription_details?.metadata?.supabase_user_id
  const fromLine = (invoice?.lines?.data ?? []).map(l => l?.metadata?.supabase_user_id).find(Boolean)
  return fromParent ?? fromLegacy ?? fromLine ?? null
}

// Uma fatura PAGA de assinatura: a primeira é 'new', as de ciclo são
// 'renewal'. Outras (ajuste manual, troca no meio do ciclo) ficam de fora.
export function stripeInvoiceEvent(invoice, userId) {
  if (!invoice || invoice.status !== 'paid') return null
  const kind = invoice.billing_reason === 'subscription_create' ? 'new' : invoice.billing_reason === 'subscription_cycle' ? 'renewal' : null
  if (!kind) return null
  const paidAt = invoice.status_transitions?.paid_at ?? invoice.created
  return row({
    key: `stripe:invoice:${invoice.id}`, userId, provider: 'stripe', kind,
    plan: planFromStripeInvoice(invoice), amountCents: invoice.amount_paid, currency: invoice.currency, at: paidAt * 1000,
  })
}

// Um reembolso que deu certo. `plan` vem da fatura/assinatura da conta.
export function stripeRefundEvent(refund, { userId, plan }) {
  if (!refund || refund.status !== 'succeeded') return null
  return row({ key: `stripe:refund:${refund.id}`, userId, provider: 'stripe', kind: 'refund', plan, amountCents: refund.amount, currency: refund.currency, at: refund.created * 1000 })
}

// Cancelamento: a assinatura acabou, ou a pessoa desligou a renovação no
// portal (vale a primeira vez — o event_key é o mesmo nas duas).
export function stripeCancelEvent(subscription, { userId, plan, eventCreatedSeconds }) {
  if (!subscription) return null
  const ended = subscription.status === 'canceled'
  const turnedOff = Boolean(subscription.cancel_at_period_end || subscription.cancel_at)
  if (!ended && !turnedOff) return null
  const at = (subscription.canceled_at ?? eventCreatedSeconds ?? Date.now() / 1000) * 1000
  return row({ key: `stripe:cancel:${subscription.id}`, userId, provider: 'stripe', kind: 'cancel', plan, at })
}

// Trocar de plano cancela a assinatura antiga e cria outra: não é a pessoa
// desistindo. O webhook grava esta linha ANTES de cancelar a antiga; ela
// ocupa a chave do cancelamento, então o aviso que chega em seguida não
// vira um 'cancel'. O relatório ignora 'switch'.
export function stripeSwitchEvent(previousSubscriptionId, { userId, eventCreatedSeconds }) {
  if (!previousSubscriptionId || !userId) return null
  return row({ key: `stripe:cancel:${previousSubscriptionId}`, userId, provider: 'stripe', kind: 'switch', plan: null, at: (eventCreatedSeconds ?? Date.now() / 1000) * 1000 })
}

// ── Google Play ─────────────────────────────────────────────────────────
// Tipos do aviso (subscriptionNotification.notificationType):
//   1 RECOVERED  2 RENEWED  3 CANCELED  4 PURCHASED  7 RESTARTED
//   12 REVOKED (acesso tirado com reembolso)  13 EXPIRED
// O pedido de renovação termina em "..0", "..1"…; o primeiro não tem isso.
export const isPlayRenewalOrder = orderId => /\.\.\d+$/.test(String(orderId ?? ''))

// sub: a linha de subscriptions da conta ({ user_id, plan, amount_cents,
// currency }). paid: a assinatura está valendo agora (estado ACTIVE).
export function googlePlayEvents({ notificationType, orderId, paid, sub, eventTimeMs }) {
  if (!sub?.user_id || !orderId) return []
  const base = { userId: sub.user_id, provider: 'google_play', plan: sub.plan, currency: sub.currency, at: eventTimeMs }
  const out = []
  if (paid && [1, 2, 4, 7].includes(notificationType)) {
    out.push(row({ ...base, key: `google:order:${orderId}`, kind: isPlayRenewalOrder(orderId) ? 'renewal' : 'new', amountCents: sub.amount_cents }))
  }
  if (notificationType === 3) out.push(row({ ...base, key: `google:cancel:${orderId}`, kind: 'cancel' }))
  if (notificationType === 12) out.push(row({ ...base, key: `google:refund:${orderId}`, kind: 'refund', amountCents: sub.amount_cents }))
  return out.filter(Boolean)
}

// Aviso de compra anulada (voidedPurchaseNotification): reembolso feito
// pelo Google ou pelo Console. Mesma chave do REVOKED, para não contar duas vezes.
export function googlePlayVoidedEvent({ orderId, sub, eventTimeMs }) {
  if (!sub?.user_id || !orderId) return null
  return row({ key: `google:refund:${orderId}`, userId: sub.user_id, provider: 'google_play', kind: 'refund', plan: sub.plan, amountCents: sub.amount_cents, currency: sub.currency, at: eventTimeMs })
}

// ── Apple ───────────────────────────────────────────────────────────────
// A Apple manda o preço em milésimos (9990 = 9,99); o livro guarda centavos.
export const appleCents = price => (Number.isFinite(Number(price)) ? Math.round(Number(price) / 10) : 0)

// transaction: a transação decodificada do aviso ({ transactionId,
// originalTransactionId, price, currency, purchaseDate, revocationDate }).
export function appleEvents({ notificationType, subtype, transaction, sub, signedDateMs }) {
  if (!sub?.user_id || !transaction?.transactionId) return []
  const amount = transaction.price != null ? appleCents(transaction.price) : sub.amount_cents
  const base = { userId: sub.user_id, provider: 'apple', plan: sub.plan, currency: transaction.currency ?? sub.currency }
  const tx = transaction.transactionId
  if (notificationType === 'SUBSCRIBED') {
    return [row({ ...base, key: `apple:tx:${tx}`, kind: 'new', amountCents: amount, at: transaction.purchaseDate ?? signedDateMs })].filter(Boolean)
  }
  if (notificationType === 'DID_RENEW') {
    return [row({ ...base, key: `apple:tx:${tx}`, kind: 'renewal', amountCents: amount, at: transaction.purchaseDate ?? signedDateMs })].filter(Boolean)
  }
  if (notificationType === 'DID_CHANGE_RENEWAL_STATUS' && subtype === 'AUTO_RENEW_DISABLED') {
    return [row({ ...base, key: `apple:cancel:${tx}`, kind: 'cancel', at: signedDateMs })].filter(Boolean)
  }
  if (notificationType === 'REFUND') {
    return [row({ ...base, key: `apple:refund:${tx}`, kind: 'refund', amountCents: amount, at: transaction.revocationDate ?? signedDateMs })].filter(Boolean)
  }
  return []
}

// A compra confirmada pelo app (api/verify-apple-purchase.js): só a
// PRIMEIRA transação de uma assinatura é 'new' — restaurar compras reenvia
// transações antigas e renovações, que não contam aqui.
export function applePurchaseEvent({ transaction, sub }) {
  if (!sub?.user_id || !transaction?.transactionId) return null
  if (String(transaction.transactionId) !== String(transaction.originalTransactionId)) return null
  const amount = transaction.price != null ? appleCents(transaction.price) : sub.amount_cents
  return row({ key: `apple:tx:${transaction.transactionId}`, userId: sub.user_id, provider: 'apple', kind: 'new', plan: sub.plan, amountCents: amount, currency: transaction.currency ?? sub.currency, at: transaction.purchaseDate ?? Date.now() })
}

// ── Gravar ──────────────────────────────────────────────────────────────

// Grava as linhas (as repetidas são ignoradas pela chave). Nunca lança:
// devolve quantas tentou gravar e loga o que falhar.
export async function recordBillingEvents(supabaseAdmin, rows) {
  const list = (Array.isArray(rows) ? rows : [rows]).filter(Boolean)
  let saved = 0
  for (const r of list) {
    try {
      const { error } = await supabaseAdmin.from('billing_events').upsert(r, { onConflict: 'event_key', ignoreDuplicates: true })
      // 23503: a conta já foi apagada — não há o que ligar.
      if (error && error.code !== '23503') console.error('[billingLedger] não gravou', r.event_key.split(':').slice(0, 2).join(':'), error.message)
      else if (!error) saved += 1
    } catch (err) {
      console.error('[billingLedger] não gravou:', err?.message ?? err)
    }
  }
  return saved
}
