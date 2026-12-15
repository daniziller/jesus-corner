// O que a conta pode fazer, derivado da linha de subscriptions — a fonte
// única pra todo gate de recurso no cliente (ver session.hasPremium /
// session.hasAI em App.jsx, PremiumLockCard.jsx, telas).
//
// Duas versões (pedido dela, 2026-11-18):
//   free     — sem assinatura ativa. Leitura da Bíblia (ordem bíblica),
//              plano de leitura com meta, reflexão livre, versículo do
//              dia, lembrete e progresso básico. Sem áudio e sem a etapa
//              de oração (as duas são do Premium).
//   premium  — qualquer assinatura ativa: tudo, IA incluída (plano diário
//              guiado, Bíblia em áudio, voz natural, mãos-livres,
//              cronológico, Biblioteca, estudos, comunidade, trilha e
//              os recursos de IA).
//
// Quem assinou o antigo "Premium" (sem IA) ou um plano anual continua com
// o preço que paga, e passa a ter tudo — não existe mais uma terceira
// versão. `hasAI` continua existindo só porque as telas já o usam; hoje
// ele é sempre igual a `hasPremium`. A lista do que cada versão entrega,
// pra mostrar na tela, mora em planFeatures.js.
//
// A checagem de verdade (que dá acesso) é sempre re-feita no servidor pros
// recursos que custam dinheiro — ver api/_lib/entitlement.js.
//
// Teste grátis (premium_trials, 2026-12-09): 3 dias de Premium completo sem
// assinatura. `onTrial` só é true quando é o teste que libera — quem paga
// nunca vê a faixa de "faltam N dias". `trialOver`: o teste existiu, acabou
// e a pessoa não assinou (abre a tela de "seus 3 dias terminaram").
import { isPremiumActive } from './subscriptionStore'
import { isTrialActive, isTrialOver, trialDaysLeft } from './trialMath'

export function resolveEntitlement(subscription, trial = null, nowMs = Date.now()) {
  if (isPremiumActive(subscription, nowMs)) {
    return { tier: 'premium', hasPremium: true, hasAI: true, onTrial: false, trialOver: false, trialDaysLeft: 0, trialEndsAt: null }
  }
  if (isTrialActive(trial, nowMs)) {
    return { tier: 'premium', hasPremium: true, hasAI: true, onTrial: true, trialOver: false, trialDaysLeft: trialDaysLeft(trial, nowMs), trialEndsAt: trial.ends_at }
  }
  return { tier: 'free', hasPremium: false, hasAI: false, onTrial: false, trialOver: isTrialOver(trial, nowMs), trialDaysLeft: 0, trialEndsAt: trial?.ends_at ?? null }
}
