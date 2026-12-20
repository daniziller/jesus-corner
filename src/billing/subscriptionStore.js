import { supabase } from '../lib/supabaseClient'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { apiUrl } from '../lib/apiUrl'
import { findTierByGooglePlayProductId } from './storeTiers'

// A linha de subscriptions do usuário logado — RLS já filtra pra só a
// própria linha (user_id é a PK, ver supabase/migrations/0016_subscriptions.sql),
// então um select sem filtro nenhum já devolve exatamente isso. null se a
// pessoa nunca assinou (nenhuma linha ainda).
export async function getMySubscription() {
  // Uma falha de rede aqui virava "nunca assinou" e quem paga ficava no
  // grátis até recarregar: tenta de novo antes de desistir.
  for (let attempt = 0; ; attempt++) {
    const { data, error } = await supabase.from('subscriptions').select('*').maybeSingle()
    if (!error) return data
    console.error('Failed to fetch subscription', error)
    if (attempt >= 2) return null
    await new Promise(r => setTimeout(r, 600 * (attempt + 1)))
  }
}

export function isPremiumActive(subscription, nowMs = Date.now()) {
  if (!subscription) return false
  // Grátis e vitalício não têm ciclo de cobrança — uma vez ativados, ficam
  // ativos pra sempre (não existe "trialing"/"past_due" pra esses tipos).
  if (subscription.access_type === 'free' || subscription.access_type === 'lifetime') {
    return subscription.status === 'active'
  }
  // Cancelada valendo até o fim do período: o Premium vai até a data e
  // depois para, mesmo que o aviso de expiração do provedor atrase — a
  // mesma regra de api/_lib/entitlement.js (2026-11-19).
  if (isCancelScheduled(subscription) && subscription.current_period_end && Date.parse(subscription.current_period_end) <= nowMs) return false
  return subscription.status === 'active' || subscription.status === 'trialing'
}

// Assinatura recorrente cancelada pela pessoa que ainda vale até
// current_period_end (renovação desligada no Stripe, no Play ou na Apple).
export function isCancelScheduled(subscription) {
  return !!subscription && subscription.access_type === 'recurring' && subscription.cancel_at_period_end === true
}

// Respostas da verificação da Apple que não mudam tentando de novo: a
// compra não vai valer, então não adianta mostrar "confirmando".
const APPLE_FINAL_ERRORS = new Set(['sandbox_not_allowed', 'unknown_product'])

// Assinatura ativa por OUTRA loja: comprar de novo aqui cobraria nas duas
// (o servidor só consegue cancelar o Stripe). Mesmo aviso do checkout.
async function refuseIfOtherStoreActive(store) {
  const sub = await getMySubscription()
  const provider = sub?.billing_provider
  if (sub?.access_type === 'recurring' && provider && provider !== store && provider !== 'stripe' && isPremiumActive(sub)) {
    throw new Error('other_provider_active')
  }
}

async function authorizedPost(path, body) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('not_authenticated')
  const res = await fetch(apiUrl(path), {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  })
  if (!res.ok) {
    // Bug real (varredura geral, 2026-09-19): descartava o corpo da
    // resposta de erro inteiro — todo endpoint de billing que devolvia um
    // `{ error: 'codigo_especifico' }` (ex: create-checkout-session.js)
    // virava só "request_failed_403" genérico pra quem chamava, sem
    // nenhum jeito de distinguir os motivos de falha.
    const errBody = await res.json().catch(() => ({}))
    throw new Error(errBody?.error || `request_failed_${res.status}`)
  }
  return res.json()
}

// Devolve a URL do Stripe Checkout — quem chamar é responsável por
// redirecionar (window.location.href = url), já que isso sai do domínio do
// app. interval: 'month' ou 'year' (ver PAID_PLANS em storeTiers.js).
// currency: 'brl' ou 'usd', escolhida
// pela pessoa na tela — não dá pra confiar só na geolocalização por IP pra
// isso (cartão de banco brasileiro usado fora do Brasil, ou vice-versa,
// quebra a cobrança na moeda errada). O preço em si é sempre fixo,
// calculado no servidor (ver FIXED_PRICES_CENTS em
// api/create-checkout-session.js) — nunca mandado daqui.
export async function startCheckout({ currency, interval = 'month' }) {
  const { url } = await authorizedPost('/api/create-checkout-session', { currency, interval })
  return url
}

// Devolve a URL do Stripe Billing Portal (cancelar/trocar cartão/ver fatura).
export async function openBillingPortalUrl() {
  const { url } = await authorizedPost('/api/create-portal-session')
  return url
}

// ─── Google Play Billing (dentro do TWA instalado via Play) ───────────────
//
// A Digital Goods API só existe dentro do TWA instalado a partir da Play
// Store — nunca em navegador comum, nem no PWA "adicionar à tela inicial".
// Cacheado em módulo porque a checagem não muda durante a sessão.
let _digitalGoodsPromise = null
export function getDigitalGoodsService() {
  if (!_digitalGoodsPromise) {
    _digitalGoodsPromise = (!('getDigitalGoodsService' in window))
      ? Promise.resolve(null)
      : window.getDigitalGoodsService('https://play.google.com/billing').catch(() => null)
  }
  return _digitalGoodsPromise
}

// Preço localizado de verdade (o que o Play vai cobrar). Passa os
// productIds dos planos (GOOGLE_PLAY_PRODUCT_IDS — um produto por plano);
// o Digital Goods API devolve um item por produto. Chaveado por itemId
// (= productId). Usar isso pra exibir valor, nunca o valor estático de
// storeTiers.js (que é só fallback pré-loja).
export async function getPlaySkuDetails(skus) {
  const service = await getDigitalGoodsService()
  if (!service) return {}
  const details = await service.getDetails(skus)
  return Object.fromEntries(details.map(d => [d.itemId, d.price]))
}

// O que fazer com o erro de request.show(): só AbortError é a pessoa
// fechando a folha do Play. Qualquer outro (Play indisponível, conta sem
// forma de pagamento, produto não encontrado) precisa aparecer na tela —
// antes tudo virava "cancelou" e o botão só voltava, sem explicação.
export function classifyPlayPaymentError(err) {
  return err?.name === 'AbortError' ? 'user_cancelled' : 'play_payment_failed'
}

async function verifyPlayPurchase(purchaseToken, basePlanId) {
  return authorizedPost('/api/verify-google-play-purchase', { purchaseToken, basePlanId })
}

// Inicia uma compra via PaymentRequest + Digital Goods API. Diferente de
// startCheckout, não devolve URL — a compra resolve dentro da própria
// página. obfuscatedAccountId vincula a compra ao usuário logado, pro
// backend confirmar depois (ver api/verify-google-play-purchase.js) que o
// token pertence mesmo a quem está chamando — nunca confiamos no
// purchaseToken sozinho. `sku` é o productId do plano escolhido
// (PAID_PLANS.month/year.googlePlayProductId); `basePlanId`, o base plan
// dele — só um último recurso pro servidor, que lê o plano da API.
// Quem reconhece a compra (acknowledge) é o servidor.
export async function startPlayBillingPurchase({ sku, basePlanId }) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('not_authenticated')
  await refuseIfOtherStoreActive('google_play')

  const methodData = [{
    supportedMethods: 'https://play.google.com/billing',
    data: { sku, obfuscatedAccountId: user.id },
  }]
  const details = { total: { label: 'Total', amount: { currency: 'BRL', value: '0' } } }
  const request = new PaymentRequest(methodData, details)

  let response
  try {
    response = await request.show()
  } catch (err) {
    throw new Error(classifyPlayPaymentError(err))
  }
  const { purchaseToken } = response.details
  await response.complete('success')
  // A cobrança já aconteceu: se a confirmação falhar (rede), tenta mais
  // uma vez; se falhar de novo, a compra fica pra recuperação
  // (restorePlayPurchases, ao abrir a tela de novo) e pro aviso do Play no
  // servidor (google-play-rtdn.js) — a pessoa não paga de novo.
  try {
    return await verifyPlayPurchase(purchaseToken, basePlanId)
  } catch (err) {
    if (err?.message === 'account_mismatch') throw err
    try {
      return await verifyPlayPurchase(purchaseToken, basePlanId)
    } catch (err2) {
      if (err2?.message === 'account_mismatch') throw err2
      throw new Error('play_verify_pending')
    }
  }
}

// Recupera compras do Play que o app não chegou a confirmar (fechou no
// meio, caiu a rede): o Play lista as assinaturas ativas desta conta Google
// no aparelho e cada token é conferido de novo no servidor, que grava o
// acesso e reconhece a compra. Devolve true se alguma ficou ativa. Nunca
// lança — é um "tentar de novo" silencioso.
export async function restorePlayPurchases() {
  const service = await getDigitalGoodsService()
  if (!service?.listPurchases) return false
  let purchases = []
  try {
    purchases = await service.listPurchases()
  } catch {
    return false
  }
  let restored = false
  for (const p of purchases ?? []) {
    const tier = findTierByGooglePlayProductId(p.itemId)
    if (!tier || !p.purchaseToken) continue
    try {
      const result = await verifyPlayPurchase(p.purchaseToken, tier.googlePlayBasePlan)
      if (result?.active) restored = true
    } catch {
      // De outra conta do app (account_mismatch) ou servidor fora do ar:
      // fica pra próxima.
    }
  }
  return restored
}

// ─── Apple StoreKit (app iOS via Capacitor) ────────────────────────────────
//
// StoreKitPlugin é um plugin Capacitor nativo (ver ios/App/App/StoreKitPlugin.swift)
// — só existe de verdade dentro do app iOS empacotado, nunca no navegador.
export function isIOSApp() {
  return Capacitor.getPlatform() === 'ios'
}

const StoreKitPlugin = registerPlugin('StoreKitPlugin')

// productIds: os produtos da Apple (PAID_PLANS.*.appleProductId, storeTiers.js).
// Devolve preço localizado real (o que a App Store vai cobrar), mesma ideia
// de getPlaySkuDetails.
export async function getIOSProducts(productIds) {
  if (!isIOSApp()) return {}
  const { products } = await StoreKitPlugin.getProducts({ productIds })
  return Object.fromEntries((products ?? []).map(p => [p.productId, { value: p.price, currency: p.currencyCode }]))
}

// Inicia a compra nativa via StoreKit 2. finishTransaction só é chamado
// depois que o backend confirmar a verificação (ver StoreKitPlugin.swift) —
// nunca antes, pra não perder a chance de reentrega se a verificação falhar
// no meio do caminho.
// O servidor só lê jws + productId (plano e intervalo saem do productId);
// transactionId fica aqui pro finishTransaction.
export async function startIOSPurchase({ productId }) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('not_authenticated')
  await refuseIfOtherStoreActive('apple')

  const { transactionId, jws } = await StoreKitPlugin.purchase({ productId, appAccountToken: user.id })
  // A cobrança já aconteceu: se a confirmação falhar (rede, servidor),
  // tenta mais uma vez; se falhar de novo, a transação fica sem finalizar
  // e é recuperada ao abrir a tela de novo (recoverIOSPurchases) ou pelo
  // "Restaurar compras" — a pessoa não paga de novo.
  let result
  try {
    result = await authorizedPost('/api/verify-apple-purchase', { jws, productId })
  } catch (err) {
    if (err?.message === 'account_mismatch') throw err
    if (APPLE_FINAL_ERRORS.has(err?.message)) {
      await StoreKitPlugin.finishTransaction({ transactionId }).catch(() => {})
      throw err
    }
    try {
      await new Promise(resolve => setTimeout(resolve, 1500))
      result = await authorizedPost('/api/verify-apple-purchase', { jws, productId })
    } catch (err2) {
      if (err2?.message === 'account_mismatch' || APPLE_FINAL_ERRORS.has(err2?.message)) throw err2
      throw new Error('apple_verify_pending')
    }
  }
  await StoreKitPlugin.finishTransaction({ transactionId }).catch(err => {
    console.error('Failed to finish StoreKit transaction after verification', err)
  })
  return result
}

// Recupera compra da Apple que o app não chegou a confirmar (caiu a rede
// depois da cobrança, o app fechou no meio): lista o que esta conta Apple
// assina agora, SEM sincronizar com a App Store (não pede senha), e
// confere cada uma no servidor. Devolve true se alguma ficou ativa. Nunca
// lança — é um "tentar de novo" silencioso; num app antigo, sem o método
// nativo, só não faz nada.
export async function recoverIOSPurchases() {
  if (!isIOSApp()) return false
  let transactions = []
  try {
    ;({ transactions = [] } = await StoreKitPlugin.pendingPurchases())
  } catch {
    return false
  }
  let recovered = false
  for (const tx of transactions) {
    try {
      const result = await authorizedPost('/api/verify-apple-purchase', { jws: tx.jws, productId: tx.productId })
      if (result?.active) recovered = true
      await StoreKitPlugin.finishTransaction({ transactionId: tx.transactionId }).catch(() => {})
    } catch (err) {
      // Recusa definitiva (compra de teste fora da lista, produto que o app
      // não conhece): encerra a transação para não tentar a cada abertura.
      if (APPLE_FINAL_ERRORS.has(err?.message)) await StoreKitPlugin.finishTransaction({ transactionId: tx.transactionId }).catch(() => {})
      // De outra conta do app ou servidor fora do ar: fica pra próxima.
    }
  }
  return recovered
}

// "Restaurar compras" (exigido pela Apple, diretriz 3.1.1): a App Store
// devolve as assinaturas ativas desta conta Apple e cada uma é conferida
// no servidor como uma compra nova (que confere também se a compra é desta
// conta do app). 'restored' se alguma ficou ativa, 'none' se não havia
// nada. Lança 'account_mismatch' quando a assinatura é de outra conta do
// app, e 'restore_failed' em qualquer outra falha.
export async function restoreIOSPurchases() {
  if (!isIOSApp()) return 'none'
  let transactions = []
  try {
    ;({ transactions = [] } = await StoreKitPlugin.restorePurchases())
  } catch {
    throw new Error('restore_failed')
  }
  let restored = false
  let mismatch = false
  for (const tx of transactions) {
    try {
      const result = await authorizedPost('/api/verify-apple-purchase', { jws: tx.jws, productId: tx.productId })
      if (result?.active) restored = true
      await StoreKitPlugin.finishTransaction({ transactionId: tx.transactionId }).catch(() => {})
    } catch (err) {
      if (err?.message === 'account_mismatch') mismatch = true
      else if (err?.message === 'sandbox_not_allowed') throw err
      else if (err?.message !== 'unknown_product') throw new Error('restore_failed')
    }
  }
  if (restored) return 'restored'
  if (mismatch) throw new Error('account_mismatch')
  return 'none'
}

// ─── Gerenciar assinatura — provider-aware ─────────────────────────────────
//
// Usado tanto em UpgradeScreen.jsx quanto em ProfileScreen.jsx, pra não
// duplicar a ramificação por billing_provider nos dois lugares. Assinaturas
// via loja não têm portal próprio como o do Stripe — só dá pra gerenciar
// pelo app oficial da loja (Play Store / Ajustes do iOS), não por uma URL
// que o Jesus' Corner controla.
// No app do iPhone, a assinatura da Apple abre a tela nativa de assinaturas
// (AppStore.showManageSubscriptions) por cima do app e a função devolve
// null — quem chama não navega. Essa tela mostra também as assinaturas de
// teste (TestFlight/Sandbox, que é o que o revisor da Apple usa); o link
// apps.apple.com só mostra as da loja de verdade. Se a tela nativa falhar,
// cai no link.
export async function getManageSubscriptionUrl(subscription) {
  if (subscription?.billing_provider === 'google_play') {
    return 'https://play.google.com/store/account/subscriptions?package=com.jesuscorner.app'
  }
  if (subscription?.billing_provider === 'apple') {
    if (isIOSApp()) {
      try {
        await StoreKitPlugin.showManageSubscriptions()
        return null
      } catch (err) {
        console.error('showManageSubscriptions failed, falling back to the App Store link', err)
      }
    }
    return 'https://apps.apple.com/account/subscriptions'
  }
  return openBillingPortalUrl()
}
