// O aviso que o painel mostra depois de bloquear uma conta (decisão dela,
// 2026-12-09): bloquear cancela a assinatura do Stripe na hora, sem
// reembolso; assinatura da Apple ou do Google a pessoa cancela pela loja.
// `result` é a resposta de api/admin/person.js (block_account) ou de
// api/admin/moderation.js (decisão 'blocked_account') — o campo `billing`
// vem de api/_lib/blockBilling.js. Devolve { key, vars } de tradução
// (admin.moderation.blockBilling.*), ou null quando não havia cobrança.
export function blockBillingNote(result) {
  const billing = result?.billing
  if (billing === 'stripe_canceled') return { key: 'admin.moderation.blockBilling.stripeCanceled', vars: undefined }
  if (billing === 'stripe_cancel_failed') return { key: 'admin.moderation.blockBilling.stripeFailed', vars: undefined }
  if (billing === 'store') return { key: result.provider === 'apple' ? 'admin.moderation.blockBilling.storeApple' : 'admin.moderation.blockBilling.storeGoogle', vars: undefined }
  return null
}

// Pede ação: falha no Stripe (cancelar à mão no Stripe Dashboard) ou
// assinatura de loja (a pessoa precisa cancelar por lá).
export function blockBillingIsWarning(result) {
  return result?.billing === 'stripe_cancel_failed' || result?.billing === 'store'
}
