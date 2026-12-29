// O preço na tela de assinar — regra pura (scripts/test-preco-da-loja.mjs).
// Na App Store e no Google Play, quem cobra é a loja, na moeda da conta da
// pessoa: o preço mostrado é o que a loja informa. Enquanto ela não
// responde vale a tabela do app, só como referência; se ela não responder,
// a tela diz que o valor final é o da loja e o botão fica sem valor.
import { PAID_PLANS, paidPlanCents } from './storeTiers.js'
import { formatAmount } from './formatAmount.js'
import { tr, trN } from '../i18n/tr.js'

export function storeProductId(storeContext, interval) {
  const plan = PAID_PLANS[interval]
  if (storeContext === 'google_play') return plan.googlePlayProductId
  return storeContext === 'apple' ? plan.appleProductId : null
}

// { cents, currency, fromStore } de um plano ('month' | 'year').
export function planPrice({ interval, storeContext, storePrices, currency }) {
  const id = storeProductId(storeContext, interval)
  const price = id ? storePrices?.[id] : null
  const cents = price ? Math.round(parseFloat(price.value) * 100) : NaN
  if (Number.isFinite(cents) && price.currency) return { cents, currency: price.currency.toLowerCase(), fromStore: true }
  return { cents: paidPlanCents(currency, interval), currency, fromStore: false }
}

// A loja informou o preço de todos os planos?
export function hasStorePrices(storeContext, storePrices) {
  return Object.keys(PAID_PLANS).every(iv => planPrice({ interval: iv, storeContext, storePrices, currency: 'usd' }).fromStore)
}

// Os textos de preço das telas que só mostram o valor (entrada do app e fim
// do teste): { month: 'R$ 29,90', annualLine }. Fora do site só o que a loja
// informou — sem a resposta dela, null, e a tela diz que o preço aparece
// antes de confirmar. Os "meses grátis" saem dos próprios preços mostrados.
export function priceTexts({ storeContext, storePrices, currency, lang = 'pt' }) {
  const [month, year] = ['month', 'year'].map(interval => planPrice({ interval, storeContext, storePrices, currency }))
  if (storeContext !== 'stripe' && !(month.fromStore && year.fromStore)) return null
  const amount = formatAmount(year.cents, year.currency)
  const free = month.currency === year.currency ? Math.round((month.cents * 12 - year.cents) / month.cents) : 0
  return {
    month: formatAmount(month.cents, month.currency),
    annualLine: free > 0
      ? tr(lang, 'onb.plansOrAnnual', { amount, free: trN(lang, 'billing.freeMonths', free) })
      : tr(lang, 'billing.orAnnual', { amount }),
  }
}

// Pergunta os preços à loja, com uma segunda tentativa. Devolve o que a loja
// respondeu ({} se nada) e se está completo. Nunca lança.
export async function loadPricesWithRetry(load, storeContext, { waitMs = 1500, attempts = 2 } = {}) {
  let prices = {}
  for (let i = 0; i < attempts; i++) {
    if (i > 0) await new Promise(resolve => setTimeout(resolve, waitMs))
    try {
      prices = { ...prices, ...await load() }
      if (hasStorePrices(storeContext, prices)) return { prices, complete: true }
    } catch (err) {
      console.error('[billing] a loja não informou os preços:', err?.message ?? err)
    }
  }
  return { prices, complete: false }
}
