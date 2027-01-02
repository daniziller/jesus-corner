// Linha "Minha assinatura" do Perfil (folha do celular e tela do desktop):
// quando o toque abre o gerenciamento do provedor (portal do Stripe, página
// de assinaturas do Play/App Store) e quando leva pra tela de assinar.
import { isCancelScheduled, isIOSApp } from '../billing/subscriptionStore'
import { formatAmount } from '../billing/formatAmount'
import { t } from '../i18n'

// Recorrente que ainda tem o que gerenciar: ativa, em teste, ou com
// pagamento pendente (past_due/unpaid/incomplete — quem precisa trocar o
// cartão tem que chegar no portal, não num checkout novo). Assinatura já
// encerrada (status 'canceled' — a linha continua 'recurring' depois do fim)
// ou cancelada com o período vencido ia pro portal, que não tem nada pra
// mostrar, enquanto a própria linha dizia "Conhecer o Premium".
const MANAGEABLE_STATUSES = ['active', 'trialing', 'past_due', 'unpaid', 'incomplete']

export function canManageSubscription(subscription, nowMs = Date.now()) {
  if (subscription?.access_type !== 'recurring') return false
  if (!MANAGEABLE_STATUSES.includes(subscription.status)) return false
  if (isCancelScheduled(subscription) && subscription.current_period_end && Date.parse(subscription.current_period_end) <= nowMs) return false
  return true
}

// O texto embaixo de "Minha assinatura". Ficava copiado nas duas telas e
// as cópias já divergiram: a folha do celular seguia mostrando o valor
// mensal de uma assinatura cancelada (2026-11-19).
export function subscriptionSub(subscription, hasPremium, lang, trial = null) {
  if (subscription?.access_type === 'free') return t('billing.subscriptionFreeSub', undefined, lang)
  if (subscription?.access_type === 'lifetime') return t('billing.subscriptionLifetimeSub', undefined, lang)
  if (!hasPremium) return t('billing.subscriptionUpgradeSub', undefined, lang)
  const tierName = t('billing.tiers.premiumFull', undefined, lang)
  // No teste grátis não há assinatura para gerenciar: o Perfil diz o mesmo
  // que o aviso do Hoje.
  if (trial && !subscription) {
    const date = trial.endsAt ? new Date(trial.endsAt).toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', { day: 'numeric', month: 'short' }) : ''
    // No app de iPhone não se fala em teste grátis (ver trialTextKey).
    const key = isIOSApp() ? 'trial.ios.profileSub' : 'billing.subscriptionTrialSub'
    return date ? t(key, { date }, lang) : t(`${key}NoDate`, undefined, lang)
  }
  // Cancelada, valendo até o fim do período.
  if (isCancelScheduled(subscription) && subscription.current_period_end) {
    const date = new Date(subscription.current_period_end).toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', { day: 'numeric', month: 'short' })
    return t('billing.subscriptionCanceledSub', { date }, lang)
  }
  if (subscription?.access_type === 'recurring' && subscription.amount_cents != null && subscription.currency) {
    const key = subscription.plan === 'annual' ? 'billing.subscriptionRecurringAnnualSub' : 'billing.subscriptionRecurringSub'
    return `${tierName} · ${t(key, { amount: formatAmount(subscription.amount_cents, subscription.currency) }, lang)}`
  }
  return `${tierName} · ${t('billing.subscriptionActiveSub', undefined, lang)}`
}
