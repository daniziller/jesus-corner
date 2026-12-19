// Confirma uma compra feita via Google Play Billing (Digital Goods API
// dentro do TWA — ver startPlayBillingPurchase em
// src/billing/subscriptionStore.js). Nunca confia no purchaseToken sozinho:
// sempre re-verifica contra a Play Developer API antes de liberar acesso.
// Mesmo padrão de api/activate-free-access.js — client anon-scoped confirma
// quem é o chamador, depois client service-role grava (a tabela
// subscriptions não libera INSERT/UPDATE pra usuário comum).
import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { getSubscriptionPurchase, playSubscriptionRow, acknowledgeSubscription } from './_lib/googlePlay.js'
import { purchaseOwnerWasDeleted } from './_lib/accountOwner.js'
import { googlePlayEvents, recordBillingEvents } from './_lib/billingLedger.js'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: '2026-06-24.dahlia' })
const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY
const supabaseAdmin = createClient(SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'method_not_allowed' })
  }

  const authHeader = req.headers.authorization
  if (!authHeader) {
    return res.status(401).json({ error: 'unauthorized' })
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data: userData, error: userErr } = await supabase.auth.getUser()
  if (userErr || !userData?.user) {
    return res.status(401).json({ error: 'unauthorized' })
  }
  const caller = userData.user

  const { purchaseToken, basePlanId: clientBasePlanId } = req.body ?? {}
  if (!purchaseToken) {
    return res.status(400).json({ error: 'missing_fields' })
  }

  let purchase
  try {
    purchase = await getSubscriptionPurchase(purchaseToken)
  } catch (err) {
    console.error('Failed to verify Google Play purchase:', err.message)
    return res.status(400).json({ error: 'verification_failed' })
  }

  // Nunca confiar em valor/moeda/plano vindos do cliente — o base plan
  // autoritativo vem da própria resposta da Play Developer API; o valor
  // enviado pelo cliente é só um fallback. Ver playSubscriptionRow.
  const row = playSubscriptionRow({ userId: caller.id, purchase, purchaseToken, fallbackBasePlanId: clientBasePlanId })
  if (!row) {
    return res.status(400).json({ error: 'unknown_base_plan' })
  }

  // A compra precisa ter sido feita por quem está chamando — obfuscatedAccountId
  // foi mandado no momento da compra (ver startPlayBillingPurchase) exatamente
  // pra permitir essa checagem aqui.
  const accountId = purchase.externalAccountIdentifiers?.obfuscatedExternalAccountId
  // Exceção: a conta que comprou foi excluída e a assinatura segue viva no
  // Play — a compra passa pra conta nova (ver purchaseOwnerWasDeleted).
  if (accountId && accountId !== caller.id) {
    if (!await purchaseOwnerWasDeleted(supabaseAdmin, accountId)) {
      return res.status(403).json({ error: 'account_mismatch' })
    }
  }

  const { data: existing } = await supabase
    .from('subscriptions')
    .select('stripe_subscription_id, status, access_type, google_play_purchase_token')
    .eq('user_id', caller.id)
    .maybeSingle()

  // Vitalício (convite resgatado) não depende de loja: uma compra do Play
  // não troca essa linha. A compra ainda é reconhecida lá embaixo, pra não
  // ficar pendente; a pessoa pode pedir o reembolso no Play.
  const keepExisting = existing?.access_type === 'lifetime'
    // Compra que já não vale (vencida, estornada) só atualiza a própria
    // linha — nunca apaga outra assinatura que a pessoa tenha. Isso importa
    // na recuperação de compras, que reenvia tokens guardados no aparelho.
    || (row.status !== 'active' && existing && existing.google_play_purchase_token !== purchaseToken)

  if (!keepExisting) {
    // Quem já tinha assinatura Stripe ativa e comprou pelo Play não deve
    // continuar sendo cobrado nos dois — mesma proteção que
    // activate-free-access.js já aplica.
    if (row.status === 'active' && existing?.stripe_subscription_id && existing.status !== 'canceled') {
      await stripe.subscriptions.cancel(existing.stripe_subscription_id).catch((err) => {
        console.error('Failed to cancel previous Stripe subscription:', err.message)
      })
    }

    const { error: upsertErr } = await supabaseAdmin.from('subscriptions').upsert(row)
    if (upsertErr) {
      console.error('Failed to save Google Play subscription:', upsertErr.message)
      return res.status(500).json({ error: 'save_failed' })
    }
    // Livro de pagamentos (relatório de Campanhas). Tipo 4 = compra; a
    // chave é o pedido, então o aviso do Play para a mesma compra não conta
    // de novo, e restaurar uma compra antiga (pedido de renovação) entra
    // como renovação, nunca como assinatura nova. Compra de teste não entra.
    if (!purchase.testPurchase) await recordBillingEvents(supabaseAdmin, googlePlayEvents({
      notificationType: 4, orderId: purchase.latestOrderId, paid: row.status === 'active',
      sub: { user_id: caller.id, plan: row.plan, amount_cents: row.amount_cents, currency: row.currency },
      eventTimeMs: Date.parse(purchase.startTime ?? '') || Date.now(),
    }))
  }

  // Reconhece a compra só depois de gravar o acesso: sem isso o Google
  // estorna em 3 dias. Uma falha aqui não desfaz a compra — o aviso do
  // Play (google-play-rtdn.js) e a próxima abertura do app tentam de novo.
  let acknowledged = purchase.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'
  try {
    if (await acknowledgeSubscription(purchase, purchaseToken)) acknowledged = true
  } catch (err) {
    console.error('Failed to acknowledge Google Play purchase:', err.message)
  }

  return res.status(200).json({ ok: true, active: row.status === 'active', acknowledged })
}
