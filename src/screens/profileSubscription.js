// Linha "Minha assinatura" do Perfil (folha do celular e tela do desktop):
// quando o toque abre o gerenciamento do provedor (portal do Stripe, página
// de assinaturas do Play/App Store) e quando leva pra tela de assinar.
import { isCancelScheduled } from '../billing/subscriptionStore'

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
