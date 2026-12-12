// Única fonte de verdade do preço do plano pago — o mesmo valor cobrado nas
// lojas (Google Play Billing / Apple StoreKit) e no Stripe/web (ver
// api/create-checkout-session.js, que lê PAID_PLANS daqui). `usd`/`brl`
// também alimentam o `amount_cents` gravado em `subscriptions` nas duas
// verificações de compra (verify-apple-purchase.js,
// verify-google-play-purchase.js) — usado no MRR do admin — então precisam
// bater com o preço REAL configurado em cada loja.
//
// Pedido dela (2026-11-18): só duas versões do app — a grátis, com recursos
// limitados, e o Premium, que tem tudo. O Premium se paga por mês (R$29,90
// no Brasil, US$7,99 no resto do mundo) ou por ano (R$299,90 / US$79,99 —
// o anual sai pelo preço de 10 meses, ganha 2). Preços de 12/12/2026: os
// pontos de preço que ela escolheu no App Store Connect, iguais no Google
// Play e no Stripe/web (antes: R$27 / US$7 e R$270 / US$70).
// Acabou o "Premium + IA" separado.
//
// Os dois planos reaproveitam os IDs que já existiam nas lojas (base plan
// `premium-monthly` no Google Play — o anual mudou, ver abaixo; produtos
// `com.jesuscorner.app.premium.monthly` e `...premium.annual` na Apple):
// trocar o preço de um produto existente mantém quem já assina no preço
// antigo e cobra o novo de quem assina daqui pra frente. O preço novo
// precisa ser configurado À MÃO no Play Console e no App Store Connect —
// este arquivo não muda o que as lojas cobram.
//
// GOOGLE PLAY (9/12/2026): um produto de assinatura POR PLANO —
// `premium_monthly` e `premium_annual` — cada um com um único base plan
// ativo (`premium-monthly` / `premium-yearly`) e sem ofertas. Em 12/12/2026
// o base plan anual antigo, `premium-annual`, apareceu com período MENSAL
// (cobraria o preço do ano todo mês; ninguém chegou a assiná-lo): foi
// desativado e trocado por `premium-yearly`, com período anual. O período
// de um base plan ativo não se muda no Play Console, só se troca o plano. Antes era um
// produto `premium` com os dois base plans, mas a cobrança do TWA
// (androidbrowserhelper billing) sempre compra a PRIMEIRA oferta do
// produto: não dá pra escolher o base plan, e quem tocasse no anual podia
// pagar o mensal. googlePlayProductId e googlePlayBasePlan precisam bater
// exatamente com o Product ID e o Base plan ID do Play Console.
//
// APPLE: appleProductId precisa bater com o Product ID cadastrado no App
// Store Connect. `appleUsd`/`appleBrl` são o preço configurado lá — se a
// tabela de pontos de preço da Apple não tiver o valor exato, troque aqui
// pelo ponto escolhido.
export const PAID_PLANS = {
  month: {
    tier: 'premium', interval: 'month',
    brl: 29.9, usd: 7.99,
    googlePlayProductId: 'premium_monthly',
    googlePlayBasePlan: 'premium-monthly',
    appleProductId: 'com.jesuscorner.app.premium.monthly',
    appleUsd: 7.99, appleBrl: 29.9,
  },
  year: {
    tier: 'premium', interval: 'year',
    brl: 299.9, usd: 79.99,
    googlePlayProductId: 'premium_annual',
    googlePlayBasePlan: 'premium-yearly',
    appleProductId: 'com.jesuscorner.app.premium.annual',
    appleUsd: 79.99, appleBrl: 299.9,
  },
}


export const STORE_TIERS = { premium_monthly: PAID_PLANS.month, premium_annual: PAID_PLANS.year }

// O antigo "Premium + IA" saiu: retirado da venda nas duas lojas e, em
// 9/12/2026, sem nenhuma assinatura de loja em produção (D3).
const ALL_TIERS = STORE_TIERS

// Os productIds do Google Play, na ordem mensal, anual — o que a tela pede
// ao Digital Goods API pra mostrar o preço real.
export const GOOGLE_PLAY_PRODUCT_IDS = Object.values(PAID_PLANS).map(p => p.googlePlayProductId)

// 'year' | 'annual' → o plano anual; qualquer outra coisa → o mensal.
export function normalizeInterval(interval) {
  return interval === 'year' || interval === 'annual' ? 'year' : 'month'
}

export function getPaidPlan(interval = 'month') {
  return PAID_PLANS[normalizeInterval(interval)]
}

// O preço do plano pago numa moeda ('brl' | 'usd') e intervalo ('month' |
// 'year'), em centavos.
export function paidPlanCents(currency, interval = 'month') {
  return Math.round(getPaidPlan(interval)[currency === 'brl' ? 'brl' : 'usd'] * 100)
}

// Quantos meses do mensal o anual economiza (12 × mensal − anual), no mês
// inteiro mais próximo. Os preços terminam em ,90/,99, então a conta nunca
// fecha redonda: R$29,90 × 12 = R$358,80 contra R$299,90 → 1,97 mês;
// US$7,99 × 12 = US$95,88 contra US$79,99 → 1,99 mês. Arredondar para baixo
// daria "1 mês", o que esconde a economia de quase 2 meses.
export function annualFreeMonths(currency) {
  const monthly = paidPlanCents(currency, 'month')
  return Math.max(0, Math.round((monthly * 12 - paidPlanCents(currency, 'year')) / monthly))
}

// Brasil paga em reais; o resto do mundo, em dólar. Sem país conhecido, o
// idioma decide (português → reais).
export function currencyForCountry(country, lang = 'pt') {
  if (country) return country === 'BR' ? 'brl' : 'usd'
  return lang === 'en' ? 'usd' : 'brl'
}

export function findTierByGooglePlayBasePlan(basePlanId) {
  for (const key of Object.keys(ALL_TIERS)) {
    if (ALL_TIERS[key].googlePlayBasePlan === basePlanId) return { ...ALL_TIERS[key], key }
  }
  return null
}

export function findTierByGooglePlayProductId(productId) {
  for (const key of Object.keys(ALL_TIERS)) {
    if (ALL_TIERS[key].googlePlayProductId === productId) return { ...ALL_TIERS[key], key }
  }
  return null
}

export function findTierByAppleProductId(productId) {
  for (const key of Object.keys(ALL_TIERS)) {
    if (ALL_TIERS[key].appleProductId === productId) return { ...ALL_TIERS[key], key }
  }
  return null
}
