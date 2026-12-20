// Quem tem o Premium pela linha de `subscriptions` — regra pura, sem
// Supabase nem React. Usada dos dois lados: isPremiumActive
// (src/billing/subscriptionStore.js, no app) e isActive
// (api/_lib/entitlement.js, no servidor). Mudou aqui, mudou nos dois
// (scripts/test-varredura-cobranca-dezembro.mjs confere).

// Tolerância para assinatura de loja (Apple e Google Play) depois do fim
// do período: a renovação, o período de carência ou o aviso da loja podem
// chegar atrasados. Passado isso sem nenhuma notícia, a linha está parada
// (aviso perdido) e o Premium para. Decisão da dona do app (2026-12-20).
// Stripe fica de fora: tem a reconciliação (api/billing-reconcile.js).
export const STORE_GRACE_MS = 7 * 86400000
const STORE_PROVIDERS = new Set(['apple', 'google_play'])

export function isSubscriptionActive(sub, nowMs = Date.now()) {
  if (!sub) return false
  // Grátis (cortesia) e vitalício não têm ciclo de cobrança: valem com
  // status 'active' (a cortesia com prazo vence pelo cron
  // api/expire-access-grants.js).
  if (sub.access_type === 'free' || sub.access_type === 'lifetime') {
    return sub.status === 'active'
  }
  const end = sub.current_period_end ? Date.parse(sub.current_period_end) : NaN
  // Cancelada valendo até o fim do período: passada a data, não conta
  // mais, mesmo que o aviso de expiração do provedor atrase (2026-11-19).
  if (sub.cancel_at_period_end === true && Number.isFinite(end) && end <= nowMs) return false
  // Loja sem notícia há mais de 7 dias depois do fim do período: vencida.
  if (STORE_PROVIDERS.has(sub.billing_provider) && Number.isFinite(end) && end + STORE_GRACE_MS <= nowMs) return false
  return sub.status === 'active' || sub.status === 'trialing'
}
