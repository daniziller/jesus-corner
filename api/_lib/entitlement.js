// Gate de assinatura compartilhado pelos endpoints que custam dinheiro de
// verdade por chamada (IA e text-to-speech). Antes cada um repetia inline o
// mesmo bloco "isPremium" lendo status+access_type; agora todos passam por
// aqui, que também resolve o `tier` (premium vs premium_ai).
//
// Espelha resolveEntitlement de src/billing/entitlement.js — mantenha os
// dois em sincronia. Desde 2026-11-18 só há uma versão paga: qualquer
// assinatura ativa dá tudo, IA incluída (inclusive a quem assinou o antigo
// "Premium" sem IA). `ai_tier_required` continua sendo o erro de quem não
// assina.
//
// Uso:
//   const ent = await fetchEntitlement(supabase, caller.id)
//   if (!ent.hasAI) { res.status(403).json({ error: 'ai_tier_required' }); return }
//
// Teste grátis de 3 dias (premium_trials, 2026-12-09): enquanto vale, conta
// como Premium completo, IA incluída — o mesmo que o app libera
// (resolveEntitlement). O limite mensal de IA (aiBudget.js) continua valendo.
import { isTrialActive } from '../../src/billing/trialMath.js'
import { isSubscriptionActive } from '../../src/billing/subscriptionMath.js'

// Mesma regra de isPremiumActive (src/billing/subscriptionStore.js): as
// duas chamam isSubscriptionActive (src/billing/subscriptionMath.js) —
// free e vitalício valem com status 'active'; recorrente também em
// 'trialing', até o fim do período se cancelada e, na Apple e no Google
// Play, até 7 dias depois do fim do período sem renovação registrada.
export function isActive(sub, nowMs = Date.now()) {
  return isSubscriptionActive(sub, nowMs)
}

export async function fetchEntitlement(supabase, userId) {
  const [{ data: sub }, { data: trial }] = await Promise.all([
    supabase
      .from('subscriptions')
      .select('status, access_type, tier, cancel_at_period_end, current_period_end, billing_provider')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase.from('premium_trials').select('ends_at').eq('user_id', userId).maybeSingle(),
  ])

  if (!isActive(sub)) {
    if (isTrialActive(trial)) return { active: true, tier: 'premium', hasPremium: true, hasAI: true, trial: true }
    return { active: false, tier: 'free', hasPremium: false, hasAI: false }
  }

  return { active: true, tier: 'premium', hasPremium: true, hasAI: true }
}
