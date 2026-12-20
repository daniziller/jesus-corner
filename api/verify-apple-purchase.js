// Confirma uma compra feita via StoreKit 2 no app iOS (ver
// startIOSPurchase em src/billing/subscriptionStore.js e o plugin nativo
// em ios/App/App/StoreKitPlugin.swift). Mesmo padrão de
// api/verify-google-play-purchase.js: nunca confia no transactionId/JWS
// sozinho, sempre re-verifica contra a App Store Server API antes de
// liberar acesso.
//
// FLAG: sem Xcode nesta máquina, esta rota nunca foi testada ponta a
// ponta com uma compra Sandbox de verdade — revisar com cuidado antes de
// confiar em produção (ver aviso em api/_lib/apple.js).
import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { getSubscriptionStatuses, decodeSignedTransaction, mapAppleSubscriptionState, appleCancelAtPeriodEnd, findSubscriptionStatus, Environment } from './_lib/apple.js'
import { appleProductIdOf } from './_lib/accessRules.js'
import { sandboxPurchaseAllowed } from './_lib/sandboxRule.js'
import { findTierByAppleProductId } from '../src/billing/storeTiers.js'
import { purchaseOwnerWasDeleted } from './_lib/accountOwner.js'
import { applePurchaseEvent, recordBillingEvents } from './_lib/billingLedger.js'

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

  const { jws, productId: claimedProductId } = req.body ?? {}
  if (!jws || !claimedProductId) {
    return res.status(400).json({ error: 'missing_fields' })
  }

  let decoded
  try {
    decoded = await decodeSignedTransaction(jws)
  } catch (err) {
    console.error('Failed to decode Apple transaction JWS:', err.message)
    return res.status(400).json({ error: 'verification_failed' })
  }

  // O produto é o da transação assinada pela Apple, não o que o aparelho
  // informou (ver appleProductIdOf).
  const productId = appleProductIdOf(decoded, claimedProductId)
  const tier = findTierByAppleProductId(productId)
  if (!tier) {
    return res.status(400).json({ error: 'unknown_product' })
  }

  // appAccountToken foi mandado no momento da compra (ver startIOSPurchase)
  // exatamente pra permitir essa checagem — a compra precisa pertencer a
  // quem está chamando.
  // Comparação sem diferenciar maiúsculas — é um UUID, e a Apple pode
  // devolvê-lo em caixa diferente da que o Supabase usa.
  // Exceção: a conta que comprou foi excluída e a assinatura segue viva na
  // Apple — a compra passa pra conta nova (ver purchaseOwnerWasDeleted).
  if (decoded.appAccountToken && String(decoded.appAccountToken).toLowerCase() !== String(caller.id).toLowerCase()) {
    if (!await purchaseOwnerWasDeleted(supabaseAdmin, decoded.appAccountToken)) {
      return res.status(403).json({ error: 'account_mismatch' })
    }
  }

  const originalTransactionId = decoded.originalTransactionId
  // Ambiente da própria transação (Sandbox em TestFlight/revisão da Apple,
  // Production na loja) — a API de status tem URL própria por ambiente.
  const environment = String(decoded.environment ?? '').toLowerCase() === 'sandbox' ? Environment.SANDBOX : Environment.PRODUCTION
  // Compra de teste só vale para as contas da lista, quando há lista
  // (APPLE_SANDBOX_ALLOWED_EMAILS — ver sandboxRule.js).
  if (!sandboxPurchaseAllowed({ isSandbox: environment === Environment.SANDBOX, email: caller.email })) {
    return res.status(403).json({ error: 'sandbox_not_allowed' })
  }
  let statusResponse
  try {
    statusResponse = await getSubscriptionStatuses(originalTransactionId, environment)
  } catch (err) {
    console.error('Failed to fetch Apple subscription status:', err.message)
    return res.status(400).json({ error: 'verification_failed' })
  }

  const rawStatus = findSubscriptionStatus(statusResponse, originalTransactionId)
  const status = mapAppleSubscriptionState(rawStatus)
  const cancelAtPeriodEnd = status === 'active' && await appleCancelAtPeriodEnd(statusResponse, originalTransactionId, environment)

  const { data: existing } = await supabase
    .from('subscriptions')
    .select('stripe_subscription_id, status, access_type, apple_original_transaction_id')
    .eq('user_id', caller.id)
    .maybeSingle()

  // Vitalício (convite resgatado) não depende de loja: uma compra da Apple
  // não troca essa linha. E uma compra que já não vale (vencida) só
  // atualiza a própria linha — importa no "Restaurar compras", que reenvia
  // o que a conta Apple tem.
  const keepExisting = existing?.access_type === 'lifetime'
    || (status !== 'active' && existing && existing.apple_original_transaction_id !== originalTransactionId)
  if (keepExisting) {
    return res.status(200).json({ ok: true, active: status === 'active', kept: true })
  }

  // Quem já tinha assinatura Stripe ativa e comprou pela Apple não deve
  // continuar sendo cobrado nos dois.
  if (status === 'active' && existing?.stripe_subscription_id && existing.status !== 'canceled') {
    await stripe.subscriptions.cancel(existing.stripe_subscription_id).catch((err) => {
      console.error('Failed to cancel previous Stripe subscription:', err.message)
    })
  }

  // Apple decide a moeda pelo país da conta da App Store, não por escolha
  // manual — decoded.currency (ISO 4217, ex "USD"/"BRL") é o campo mais
  // provável na transação decodificada; CONFERIR o nome exato do campo.
  const currency = (decoded.currency ?? 'USD').toLowerCase()

  // Preço real configurado no App Store Connect (`appleUsd`/`appleBrl` em
  // storeTiers.js) — pode divergir do `usd`/`brl` genérico (preço da Play
  // Billing/Stripe), porque a tabela de preços da Apple não tem um ponto
  // exato pra cada valor e às vezes obriga escolher o mais próximo. Cai
  // pro genérico só se o produto ainda não tiver um preço Apple próprio
  // registrado.
  const applePrice = currency === 'brl' ? (tier.appleBrl ?? tier.brl) : (tier.appleUsd ?? tier.usd)

  // Uma assinatura da Apple pertence a uma conta do app por vez. A mesma
  // conta Apple pode assinar de novo por outra conta do app (ex.: a antiga
  // venceu e a pessoa criou outra); a Apple reaproveita o
  // originalTransactionId. Sem isto ficavam duas linhas com o mesmo id: os
  // avisos da Apple (apple-server-notifications.js) não sabiam qual
  // atualizar e falhavam, e um aviso atrasado podia reativar a conta antiga.
  //
  // Só a conta que ainda é cobrada PELA APPLE perde o acesso. Outra conta
  // que guardou o id antigo mas hoje paga por outro meio (Stripe, Play) ou
  // é vitalícia só solta o id — não pode ser cancelada por isso, e o id
  // precisa sair dela (a coluna é única) para a compra nova ser gravada.
  if (status === 'active') {
    const now = new Date().toISOString()
    let { error: transferErr } = await supabaseAdmin
      .from('subscriptions')
      .update({ apple_original_transaction_id: null, status: 'canceled', cancel_at_period_end: false, updated_at: now })
      .eq('apple_original_transaction_id', originalTransactionId)
      .neq('user_id', caller.id)
      .eq('billing_provider', 'apple')
      .neq('access_type', 'lifetime')
    if (!transferErr) {
      ;({ error: transferErr } = await supabaseAdmin
        .from('subscriptions')
        .update({ apple_original_transaction_id: null, updated_at: now })
        .eq('apple_original_transaction_id', originalTransactionId)
        .neq('user_id', caller.id))
    }
    if (transferErr) {
      console.error('Failed to detach Apple subscription from previous account:', transferErr.message)
      return res.status(500).json({ error: 'save_failed' })
    }
  }

  const { error: upsertErr } = await supabaseAdmin.from('subscriptions').upsert({
    user_id: caller.id,
    billing_provider: 'apple',
    apple_original_transaction_id: originalTransactionId,
    apple_product_id: productId,
    access_type: 'recurring',
    plan: tier.interval === 'year' ? 'annual' : 'monthly',
    tier: tier.tier,
    status,
    cancel_at_period_end: cancelAtPeriodEnd,
    amount_cents: Math.round(applePrice * 100),
    currency,
    current_period_end: decoded.expiresDate ? new Date(decoded.expiresDate).toISOString() : null,
    updated_at: new Date().toISOString(),
  })
  if (upsertErr) {
    console.error('Failed to save Apple subscription:', upsertErr.message)
    return res.status(500).json({ error: 'save_failed' })
  }

  // Livro de pagamentos (relatório de Campanhas): só a primeira transação
  // de uma assinatura conta como nova — ver applePurchaseEvent.
  // Compras de teste (Sandbox: TestFlight e a revisão da Apple) ficam de fora.
  if (status === 'active' && environment !== Environment.SANDBOX) {
    await recordBillingEvents(supabaseAdmin, applePurchaseEvent({
      transaction: decoded,
      sub: { user_id: caller.id, plan: tier.interval === 'year' ? 'annual' : 'monthly', amount_cents: Math.round(applePrice * 100), currency },
    }))
  }

  return res.status(200).json({ ok: true, active: status === 'active' })
}
