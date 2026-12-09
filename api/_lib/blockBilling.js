// O que acontece com a cobrança quando a equipe bloqueia uma conta
// (decisão dela, 2026-12-09). Usado pelos dois caminhos de bloqueio:
// api/admin/person.js (blockAccount, direto da tela da pessoa) e
// api/admin/moderation.js (decisão "bloquear conta" de uma denúncia).
//
// - Assinatura do Stripe ainda viva: cancela NA HORA, sem reembolso
//   automático (reembolso, se houver, é manual, no Stripe Dashboard).
// - Assinatura da Apple ou do Google: o servidor não consegue cancelar; o
//   painel avisa que a pessoa precisa cancelar pela loja.
// - Sem assinatura recorrente (grátis, cortesia, vitalício, já cancelada):
//   nada a fazer.
//
// O bloqueio vem antes e vale mesmo se o cancelamento falhar — a resposta
// só conta o que houve, pro painel mostrar. Quem atualiza a linha em
// subscriptions é o webhook (api/stripe-webhook.js, evento
// customer.subscription.deleted, com a trava de ordem dos eventos da
// migração 0073); aqui não se escreve nela, pra não haver dois donos.
//
// Resultado: { billing: 'stripe_canceled' | 'stripe_cancel_failed' |
// 'store' | 'none', provider? }

// Status em que a assinatura já não cobra mais nada.
const ENDED = new Set(['canceled', 'incomplete_expired', 'expired', 'revoked'])

export async function stopBillingOnBlock(userId, { db, stripe }) {
  let sub
  try {
    const { data, error } = await db.from('subscriptions')
      .select('stripe_subscription_id, billing_provider, status, cancel_at_period_end, current_period_end')
      .eq('user_id', userId).maybeSingle()
    if (error) throw error
    sub = data
  } catch (err) {
    // Sem saber se há assinatura, não dá pra afirmar que nada é cobrado.
    console.error('[blockBilling] leitura da assinatura falhou:', err?.message ?? err)
    return { billing: 'stripe_cancel_failed' }
  }
  if (!sub || ENDED.has(sub.status)) return { billing: 'none' }

  if (sub.billing_provider === 'apple' || sub.billing_provider === 'google_play') {
    // Renovação já desligada pela pessoa: a loja não cobra de novo.
    if (sub.cancel_at_period_end) return { billing: 'none' }
    return { billing: 'store', provider: sub.billing_provider }
  }

  if (!sub.stripe_subscription_id) return { billing: 'none' }
  try {
    await stripe.subscriptions.cancel(sub.stripe_subscription_id)
    return { billing: 'stripe_canceled' }
  } catch (err) {
    // Já cancelada do lado do Stripe: nada mais a cobrar.
    if (err?.code === 'resource_missing') return { billing: 'none' }
    console.error('[blockBilling] cancelamento no Stripe falhou:', err?.message ?? err)
    return { billing: 'stripe_cancel_failed' }
  }
}
