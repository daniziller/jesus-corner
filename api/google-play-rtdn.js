// Endpoint de push do Cloud Pub/Sub — recebe as Real-time Developer
// Notifications do Google Play sempre que uma assinatura muda de estado
// (renovação, cancelamento, expiração, etc). Papel equivalente ao
// stripe-webhook.js, mas o transporte é bem diferente: aqui é JSON normal
// entregue pelo Pub/Sub (sem HMAC de corpo bruto), então — diferente do
// stripe-webhook.js — NÃO precisa desligar o bodyParser padrão do Vercel.
//
// Autenticação: secret compartilhado via query string (?token=), checado
// contra GOOGLE_PLAY_RTDN_SECRET. Mais simples que validar o cabeçalho
// OIDC assinado que o Pub/Sub também manda — considerar migrar pra isso
// depois, é a opção mais correta.
import { createClient } from '@supabase/supabase-js'
import { getSubscriptionPurchase, playSubscriptionState, playSubscriptionRow, acknowledgeSubscription, playRtdnCreateAction } from './_lib/googlePlay.js'
import { googlePlayEvents, googlePlayVoidedEvent, recordBillingEvents } from './_lib/billingLedger.js'

const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'method_not_allowed' })
  }
  // Falha FECHADA sem o secret configurado — `undefined !== undefined` era
  // false e qualquer POST passava (varredura 2026-10-25).
  if (!process.env.GOOGLE_PLAY_RTDN_SECRET || req.query?.token !== process.env.GOOGLE_PLAY_RTDN_SECRET) {
    return res.status(401).json({ error: 'unauthorized' })
  }

  let notification
  try {
    const raw = Buffer.from(req.body?.message?.data ?? '', 'base64').toString('utf8')
    notification = JSON.parse(raw)
  } catch (err) {
    console.error('Failed to decode Play RTDN payload:', err.message)
    // 200 mesmo em payload ilegível — não é algo que um retry do Pub/Sub
    // vai resolver.
    return res.status(200).json({ received: true })
  }

  // Notificações de teste (enviadas pelo botão "testar" do Play Console) e
  // de produto avulso não têm token de assinatura — só confirma recebimento.
  const purchaseToken = notification.subscriptionNotification?.purchaseToken
  const eventTimeMs = Number(notification.eventTimeMillis) || Date.now()
  if (!purchaseToken) {
    // Compra anulada (reembolso pelo Google ou pelo Console): só anota no
    // livro de pagamentos. productType 1 = assinatura.
    const voided = notification.voidedPurchaseNotification
    if (voided?.purchaseToken && voided.orderId && Number(voided.productType ?? 1) === 1) {
      try {
        const { data: sub } = await supabaseAdmin.from('subscriptions').select('user_id, plan, amount_cents, currency').eq('google_play_purchase_token', voided.purchaseToken).maybeSingle()
        await recordBillingEvents(supabaseAdmin, googlePlayVoidedEvent({ orderId: voided.orderId, sub, eventTimeMs }))
      } catch (err) {
        console.error('Failed to record Play voided purchase:', err?.message ?? err)
      }
    }
    return res.status(200).json({ received: true })
  }
  const notificationType = Number(notification.subscriptionNotification?.notificationType)

  // Nunca confia no tipo da notificação sozinho — sempre re-busca o estado
  // real na API antes de gravar (mesma filosofia do stripe-webhook.js, que
  // sempre re-busca via stripe.subscriptions.retrieve).
  let purchase
  try {
    purchase = await getSubscriptionPurchase(purchaseToken)
  } catch (err) {
    console.error('Failed to re-fetch Play subscription for RTDN:', err.message)
    // Erro transitório de verdade (API fora do ar, etc) — deixa o Pub/Sub
    // tentar de novo.
    return res.status(500).json({ error: 'refetch_failed' })
  }

  const { status, cancelAtPeriodEnd } = playSubscriptionState(purchase)
  const currentPeriodEnd = purchase.lineItems?.[0]?.expiryTime ?? null

  const { data: existing, error: findErr } = await supabaseAdmin
    .from('subscriptions')
    .select('user_id')
    .eq('google_play_purchase_token', purchaseToken)
    .maybeSingle()

  if (findErr) {
    console.error('Failed to look up subscription for Play RTDN:', findErr.message)
    return res.status(500).json({ error: 'lookup_failed' })
  }

  // Sem linha pra esse token: a compra aconteceu, mas o app não chegou a
  // confirmar (fechou no meio, caiu a rede). O Play guarda quem comprou em
  // obfuscatedExternalAccountId (o id da conta, mandado na compra), então
  // dá pra liberar o acesso aqui mesmo — e reconhecer a compra antes que o
  // Google a estorne em 3 dias.
  if (!existing) {
    const created = await createRowFromPurchase(purchase, purchaseToken)
    if (created === 'error') return res.status(500).json({ error: 'create_failed' })
    if (created === 'created') {
      await acknowledgeQuietly(purchase, purchaseToken)
      await recordLedger({ purchaseToken, purchase, notificationType, status, eventTimeMs })
    }
    return res.status(200).json({ received: true })
  }

  const { error: updateErr } = await supabaseAdmin
    .from('subscriptions')
    .update({ status, cancel_at_period_end: cancelAtPeriodEnd, current_period_end: currentPeriodEnd, updated_at: new Date().toISOString() })
    .eq('google_play_purchase_token', purchaseToken)
    // Só enquanto a linha ainda é cobrada pelo Google Play (quem trocou
    // para o Stripe guarda o token antigo).
    .eq('billing_provider', 'google_play')
    // Vitalício (ex: convite resgatado) não depende mais da loja: um evento
    // atrasado — ou a pessoa cancelando lá — não pode desligar o acesso.
    .neq('access_type', 'lifetime')

  if (updateErr) {
    console.error('Failed to update subscription from Play RTDN:', updateErr.message)
    return res.status(500).json({ error: 'update_failed' })
  }

  // Segunda chance do reconhecimento, caso a confirmação do app tenha
  // gravado o acesso mas falhado no acknowledge.
  await acknowledgeQuietly(purchase, purchaseToken)
  await recordLedger({ purchaseToken, purchase, notificationType, status, eventTimeMs })

  return res.status(200).json({ received: true })
}

// Livro de pagamentos (relatório de Campanhas): compra, renovação,
// cancelamento e reembolso. Nunca lança — o acesso já está gravado.
async function recordLedger({ purchaseToken, purchase, notificationType, status, eventTimeMs }) {
  // Compra de teste (testador de licença): não é receita.
  if (purchase?.testPurchase) return
  try {
    const { data: sub } = await supabaseAdmin.from('subscriptions').select('user_id, plan, amount_cents, currency').eq('google_play_purchase_token', purchaseToken).maybeSingle()
    await recordBillingEvents(supabaseAdmin, googlePlayEvents({ notificationType, orderId: purchase?.latestOrderId, paid: status === 'active', sub, eventTimeMs }))
  } catch (err) {
    console.error('Failed to record Play billing event:', err?.message ?? err)
  }
}

async function acknowledgeQuietly(purchase, purchaseToken) {
  try {
    await acknowledgeSubscription(purchase, purchaseToken)
  } catch (err) {
    console.error('Failed to acknowledge Play purchase from RTDN:', err.message)
  }
}

// 'created' | 'skipped' | 'error'. Só cria quando a compra está valendo,
// tem dono conhecido e a conta não tem outro acesso que essa linha
// apagaria (vitalício, ou outra assinatura ativa — nesse caso quem resolve
// é a confirmação do app, que também cancela o Stripe). Exceção: compra
// nova que substitui a da linha (linkedPurchaseToken = token da linha) —
// a linha passa para o token novo, e quem chama reconhece a compra
// (playRtdnCreateAction, em _lib/googlePlay.js).
async function createRowFromPurchase(purchase, purchaseToken) {
  const userId = purchase.externalAccountIdentifiers?.obfuscatedExternalAccountId
  const row = userId ? playSubscriptionRow({ userId, purchase, purchaseToken }) : null
  if (!row || row.status !== 'active') {
    console.warn('No subscription row for Play purchase token and nothing to create, skipping RTDN update')
    return 'skipped'
  }

  const { data: current, error: currentErr } = await supabaseAdmin
    .from('subscriptions')
    .select('status, access_type, billing_provider, google_play_purchase_token')
    .eq('user_id', userId)
    .maybeSingle()
  if (currentErr) {
    console.error('Failed to look up account for Play RTDN:', currentErr.message)
    return 'error'
  }
  const action = playRtdnCreateAction(current, purchase)
  if (action === 'skip') {
    console.warn('Account already has access, leaving Play purchase for the app to confirm')
    return 'skipped'
  }

  const { error: upsertErr } = await supabaseAdmin.from('subscriptions').upsert(row)
  if (upsertErr) {
    // Conta apagada (chave estrangeira) não é algo que um retry resolva.
    if (upsertErr.code === '23503') {
      console.warn('Play purchase belongs to an account that no longer exists')
      return 'skipped'
    }
    console.error('Failed to create subscription from Play RTDN:', upsertErr.message)
    return 'error'
  }
  return 'created'
}
