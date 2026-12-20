// Cliente compartilhado da Google Play Developer API (Android Publisher v3)
// — usado tanto por api/verify-google-play-purchase.js (confirmar uma
// compra na hora) quanto por api/google-play-rtdn.js (re-checar o estado
// real quando chega uma notificação de mudança). Autenticado via service
// account (ver checklist do plano — Google Cloud → IAM → Service Accounts),
// nunca com a conta pessoal de ninguém.
import { google } from 'googleapis'
import { findTierByGooglePlayBasePlan, findTierByGooglePlayProductId } from '../../src/billing/storeTiers.js'

export const PACKAGE_NAME = 'com.jesuscorner.app'

let _authClient = null
function getAuthClient() {
  if (!_authClient) {
    const credentials = JSON.parse(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON)
    _authClient = new google.auth.GoogleAuth({
      credentials,
      scopes: ['https://www.googleapis.com/auth/androidpublisher'],
    })
  }
  return _authClient
}

function getPublisher() {
  return google.androidpublisher({ version: 'v3', auth: getAuthClient() })
}

// Sempre busca o estado direto na fonte (nunca confia no conteúdo de uma
// notificação de webhook sozinho) — mesma filosofia do stripe-webhook.js,
// que sempre re-busca via stripe.subscriptions.retrieve.
export async function getSubscriptionPurchase(purchaseToken) {
  const publisher = getPublisher()
  const { data } = await publisher.purchases.subscriptionsv2.get({
    packageName: PACKAGE_NAME,
    token: purchaseToken,
  })
  return data
}

// Traduz o subscriptionState da Play Developer API v3 (subscriptionsv2)
// pro vocabulário de status que o resto do app já usa (o mesmo que o
// Stripe grava, ver supabase/migrations/0016_subscriptions.sql) — CONFERIR
// contra a documentação atual da Android Publisher API antes de confiar
// cegamente neste mapeamento, esse enum já mudou entre versões da API.
const STATE_MAP = {
  SUBSCRIPTION_STATE_ACTIVE: 'active',
  // Período de carência (A10): o Google garante o acesso enquanto tenta
  // cobrar de novo. Sem cobrança, vira ON_HOLD (sem acesso).
  SUBSCRIPTION_STATE_IN_GRACE_PERIOD: 'active',
  SUBSCRIPTION_STATE_ON_HOLD: 'unpaid',
  SUBSCRIPTION_STATE_CANCELED: 'canceled',
  SUBSCRIPTION_STATE_EXPIRED: 'canceled',
  SUBSCRIPTION_STATE_PAUSED: 'past_due',
  SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED: 'incomplete_expired',
}

export function mapPlaySubscriptionState(subscriptionState) {
  return STATE_MAP[subscriptionState] ?? 'incomplete'
}

// Estado completo de uma compra do Play (2026-11-19). No Play,
// SUBSCRIPTION_STATE_CANCELED quer dizer "a pessoa cancelou, mas o período
// pago ainda não acabou" — o acesso continua até lineItems[].expiryTime, e
// só depois vem EXPIRED. Antes isso virava 'canceled' na hora e a pessoa
// perdia o Premium no mesmo minuto em que cancelava. Agora fica 'active'
// com cancelAtPeriodEnd até a data; a renovação desligada
// (autoRenewEnabled: false) num estado ACTIVE conta igual.
export function playSubscriptionState(purchase, nowMs = Date.now()) {
  const lineItem = purchase?.lineItems?.[0]
  const expiry = lineItem?.expiryTime ? Date.parse(lineItem.expiryTime) : null
  const stillPaid = expiry != null && expiry > nowMs
  const state = purchase?.subscriptionState
  if (state === 'SUBSCRIPTION_STATE_CANCELED') {
    return stillPaid ? { status: 'active', cancelAtPeriodEnd: true } : { status: 'canceled', cancelAtPeriodEnd: false }
  }
  const status = mapPlaySubscriptionState(state)
  const autoRenewOff = lineItem?.autoRenewingPlan?.autoRenewEnabled === false
  return { status, cancelAtPeriodEnd: status === 'active' && autoRenewOff }
}

// Toda assinatura do Play precisa ser reconhecida (acknowledge) em até 3
// dias, senão o Google estorna a compra e tira o acesso da pessoa. A
// Digital Goods API dentro do TWA não reconhece sozinha — quem reconhece
// é o servidor, depois de gravar a assinatura. Só faz algo quando a compra
// ainda está pendente e paga; erro aqui não derruba a compra (a notificação
// do Play, em api/google-play-rtdn.js, tenta de novo).
// Aviso do Play (google-play-rtdn.js) de um token que nenhuma linha
// conhece: o que fazer com a linha da conta (`current`, a linha de
// subscriptions de quem comprou, ou null). 'create' grava a compra;
// 'replace_linked' troca o token antigo pelo novo — compra nova feita
// direto na Play Store (reassinatura, troca de plano) chega com
// linkedPurchaseToken apontando o token que a linha guarda, e antes era
// ignorada enquanto a linha ainda parecia ativa pelo token antigo;
// 'skip' deixa como está (vitalício, ou outro acesso ativo que a linha
// apagaria — quem resolve é a confirmação do app).
export function playRtdnCreateAction(current, purchase) {
  if (!current) return 'create'
  if (current.access_type === 'lifetime') return 'skip'
  const linked = purchase?.linkedPurchaseToken
  if (linked && current.billing_provider === 'google_play' && current.google_play_purchase_token === linked) return 'replace_linked'
  if (current.status === 'active' || current.status === 'trialing') return 'skip'
  return 'create'
}

export function needsAcknowledge(purchase) {
  if (purchase?.acknowledgementState !== 'ACKNOWLEDGEMENT_STATE_PENDING') return false
  return purchase?.subscriptionState === 'SUBSCRIPTION_STATE_ACTIVE'
    || purchase?.subscriptionState === 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD'
}

export async function acknowledgeSubscription(purchase, purchaseToken) {
  if (!needsAcknowledge(purchase)) return false
  const productId = purchase.lineItems?.[0]?.productId
  if (!productId) return false
  const publisher = getPublisher()
  await publisher.purchases.subscriptions.acknowledge({
    packageName: PACKAGE_NAME,
    subscriptionId: productId,
    token: purchaseToken,
    requestBody: {},
  })
  return true
}

// A linha de `subscriptions` de uma compra do Play — a mesma na compra
// (api/verify-google-play-purchase.js) e no aviso do Play que chega antes
// dela ou sem ela (api/google-play-rtdn.js). O plano vem da resposta da
// API, nunca do cliente (o basePlanId do cliente é só o último recurso).
// Devolve null quando o plano não é um dos nossos.
export function playSubscriptionRow({ userId, purchase, purchaseToken, fallbackBasePlanId = null, nowMs = Date.now() }) {
  const lineItem = purchase?.lineItems?.[0]
  // Base plan primeiro; o productId (um por plano desde 9/12/2026) cobre
  // um base plan com outro nome no Console.
  const tier = findTierByGooglePlayBasePlan(lineItem?.offerDetails?.basePlanId)
    ?? findTierByGooglePlayProductId(lineItem?.productId)
    ?? findTierByGooglePlayBasePlan(fallbackBasePlanId)
  if (!tier) return null
  const basePlanId = tier.googlePlayBasePlan
  const { status, cancelAtPeriodEnd } = playSubscriptionState(purchase, nowMs)
  // Play decide a moeda pelo país da conta de quem compra — regionCode é o
  // melhor sinal que a subscriptionsv2.get dá.
  const currency = purchase?.regionCode === 'BR' ? 'brl' : 'usd'
  return {
    user_id: userId,
    billing_provider: 'google_play',
    google_play_purchase_token: purchaseToken,
    google_play_product_id: basePlanId,
    google_play_order_id: purchase?.latestOrderId ?? null,
    access_type: 'recurring',
    plan: tier.interval === 'year' ? 'annual' : 'monthly',
    tier: tier.tier,
    status,
    cancel_at_period_end: cancelAtPeriodEnd,
    amount_cents: Math.round(tier[currency] * 100),
    currency,
    current_period_end: lineItem?.expiryTime ?? null,
    updated_at: new Date(nowMs).toISOString(),
  }
}
