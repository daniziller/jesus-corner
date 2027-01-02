// Testes da assinatura (pedido dela, 2026-11-18): só duas versões — grátis
// e o Premium, por mês (R$29,90 no Brasil, US$7,99 fora) ou por ano
// (R$299,90 / US$79,99), preços de 12/12/2026.
// node scripts/test-assinatura.mjs
import { readFileSync } from 'node:fs'
import { PAID_PLANS, STORE_TIERS, paidPlanCents, annualFreeMonths, normalizeInterval, currencyForCountry, findTierByAppleProductId, findTierByGooglePlayBasePlan } from '../src/billing/storeTiers.js'
import { FREE_FEATURES, PREMIUM_FEATURES } from '../src/billing/planFeatures.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// ── O preço ─────────────────────────────────────────────────────────────
check('à venda: o Premium mensal e o anual, um tier só', [Object.keys(STORE_TIERS), Object.values(STORE_TIERS).map(p => [p.tier, p.interval])], [['premium_monthly', 'premium_annual'], [['premium', 'month'], ['premium', 'year']]])
check('mensal: R$29,90 no Brasil, US$7,99 fora', [paidPlanCents('brl'), paidPlanCents('usd'), paidPlanCents('brl', 'month')], [2990, 799, 2990])
check('anual: R$299,90 no Brasil, US$79,99 fora', [paidPlanCents('brl', 'year'), paidPlanCents('usd', 'year'), paidPlanCents('brl', 'annual')], [29990, 7999, 29990])
check('o preço da Apple é o mesmo das outras lojas', Object.values(PAID_PLANS).map(p => [p.appleBrl === p.brl, p.appleUsd === p.usd]), [[true, true], [true, true]])
check('intervalo inválido vira mensal', [normalizeInterval('week'), normalizeInterval(undefined), normalizeInterval('year')], ['month', 'month', 'year'])
check('anual ganha 2 meses nas duas moedas', [annualFreeMonths('brl'), annualFreeMonths('usd')], [2, 2])
check('o anual usa o base plan anual do Play e o produto anual da Apple', [PAID_PLANS.year.googlePlayBasePlan, PAID_PLANS.year.appleProductId], ['premium-yearly', 'com.jesuscorner.app.premium.annual'])
check('moeda desconhecida cai em dólar', paidPlanCents('eur'), 799)
check('Brasil paga em reais; o resto do mundo, em dólar', [currencyForCountry('BR'), currencyForCountry('US'), currencyForCountry('PT'), currencyForCountry('JP', 'pt')], ['brl', 'usd', 'usd', 'usd'])
check('sem país, o idioma decide', [currencyForCountry(null, 'pt'), currencyForCountry(null, 'en'), currencyForCountry('', 'pt')], ['brl', 'usd', 'brl'])

// ── Quem já assinou um plano que não se vende mais ──────────────────────
check('mensal e anual são reconhecidos nas duas lojas', Object.values(PAID_PLANS).map(p => [findTierByAppleProductId(p.appleProductId)?.key, findTierByGooglePlayBasePlan(p.googlePlayBasePlan)?.key]), [['premium_monthly', 'premium_monthly'], ['premium_annual', 'premium_annual']])
check('o antigo "Premium + IA" saiu das lojas (D3)', [findTierByAppleProductId('com.jesuscorner.app.premium_ai.monthly'), findTierByAppleProductId('com.jesuscorner.app.premium_ai.annual'), findTierByGooglePlayBasePlan('premium-ai-monthly'), findTierByGooglePlayBasePlan('premium-ai-annual')], [null, null, null, null])
check('os planos atuais continuam reconhecidos', Object.values(STORE_TIERS).map(tr => [findTierByAppleProductId(tr.appleProductId)?.interval, findTierByGooglePlayBasePlan(tr.googlePlayBasePlan)?.interval]), [['month', 'month'], ['year', 'year']])
check('produto desconhecido continua recusado', [findTierByAppleProductId('x'), findTierByGooglePlayBasePlan('x')], [null, null])

// ── Acesso: qualquer assinatura ativa dá tudo ───────────────────────────
const { fetchEntitlement } = await import('../api/_lib/entitlement.js')
const fakeDb = sub => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: sub }) }) }) }) })
const ent = async sub => (({ hasPremium, hasAI }) => [hasPremium, hasAI])(await fetchEntitlement(fakeDb(sub), 'u'))
check('servidor: sem assinatura, nada', await ent(null), [false, false])
check('servidor: o antigo "Premium" (sem IA) agora tem IA', await ent({ status: 'active', access_type: 'recurring', tier: 'premium' }), [true, true])
check('servidor: assinatura nova, tudo', await ent({ status: 'active', access_type: 'recurring', tier: 'premium' }), [true, true])
check('servidor: cancelada, nada', await ent({ status: 'canceled', access_type: 'recurring', tier: 'premium_ai' }), [false, false])
const entCliente = ler('src/billing/entitlement.js')
check('cliente: assinatura ativa dá Premium e IA juntos', /return \{ tier: 'premium', hasPremium: true, hasAI: true,/.test(entCliente), true)

// ── O checkout do site cobra o preço da tabela, só mensal ───────────────
const checkout = ler('api/create-checkout-session.js')
check('checkout cobra da tabela, por moeda e intervalo, e ignora o tier do cliente', [/paidPlanCents\(currency, interval\)/.test(checkout), /const interval = normalizeInterval\(requestedInterval\)/.test(checkout), /const tier = TIER/.test(checkout), /FIXED_PRICES_CENTS/.test(checkout)], [true, true, true, false])
check('o app manda moeda e intervalo', /authorizedPost\('\/api\/create-checkout-session', \{ currency, interval \}\)/.test(ler('src/billing/subscriptionStore.js')), true)

// ── A tela de assinatura ────────────────────────────────────────────────
const tela = ler('src/screens/UpgradeScreen.jsx')
check('um tier só, com escolha de mensal ou anual', [/selectedTier|premium_ai|getStoreTier/.test(tela), /\['month', 'year'\]\.map/.test(tela), /startCheckout\(\{ currency, interval \}\)/.test(tela)], [false, true, true])
check('a tela compara pela mesma lista do onboarding', [/FREE_FEATURES/.test(tela), /PREMIUM_FEATURES/.test(tela)], [true, true])

// ── A lista do que cada versão entrega ──────────────────────────────────
const todas = [...FREE_FEATURES, ...PREMIUM_FEATURES]
check('nenhum recurso nas duas listas', todas.length, new Set(todas).size)
check('o plano de leitura com meta é grátis; o plano guiado, Premium', [FREE_FEATURES.includes('goal'), PREMIUM_FEATURES.includes('guided'), PREMIUM_FEATURES.includes('goal')], [true, true, false])
check('áudio é só do Premium: o grátis não promete ouvir', [FREE_FEATURES.includes('listen'), !!STRINGS.pt.billing.features.listen, !!STRINGS.en.billing.features.listen, /áudio/i.test(STRINGS.pt.billing.features.voice)], [false, false, false, true])
check('a assinatura explica o plano em cada versão', [/billing\.planCompareLabel/.test(tela), !!STRINGS.pt.billing.planFreeBody, !!STRINGS.en.billing.planPremiumBody], [true, true, true])
check('todo recurso tem texto em pt e en', todas.filter(k => !STRINGS.pt.billing.features[k] || !STRINGS.en.billing.features[k]), [])
check('as mesmas chaves de assinatura nos dois idiomas', Object.keys(STRINGS.pt.billing).sort(), Object.keys(STRINGS.en.billing).sort())
check('nenhum texto do app fala em "Premium + IA"', JSON.stringify(STRINGS).match(/Premium \+ (IA|AI)/g), null)

// ── O onboarding diz o que é grátis e o que é Premium ───────────────────
const fluxo = ler('src/screens/OnboardingFlow.jsx')
check('"Grátis e Premium" é a última parada antes do cadastro', /'chooseStart', 'plans'\]/.test(fluxo), true)
check('o passo novo é contado no funil do admin', /'chooseStart', 'plans', 'result'/.test(ler('api/track-onboarding-event.js')), true)
const planos = ler('src/screens/OnboardingPlans.jsx')
check('a tela do onboarding usa a mesma lista e o mesmo preço da assinatura', [/FREE_FEATURES/.test(planos), /PREMIUM_FEATURES/.test(planos), /priceTexts\(\{ storeContext, storePrices, currency, lang \}\)/.test(planos), /currencyForCountry/.test(planos)], [true, true, true, true])
check('as demonstrações de recurso pago dizem "No Premium"', /const premium = kind === 'ask' \|\| kind === 'group'/.test(ler('src/screens/OnboardingDemo.jsx')), true)
check('a ordem cronológica aparece marcada como Premium para quem não assina', /!session\.hasPremium && <span style=\{s\.premiumTag\}>/.test(ler('src/screens/ChooseStartScreen.jsx')), true)
check('a demonstração não promete versões que o app não tem', [/Cinco versões|Five Bible versions/.test(JSON.stringify(STRINGS)), STRINGS.pt.onb.demoReadingBody.includes('NVT'), STRINGS.en.onb.demoReadingBody.includes('NLT')], [false, true, true])
check('o resultado não diz que "Perguntar sobre o texto" vem ligado', [STRINGS.pt.onb.resultAiSuffix.includes('Premium'), STRINGS.en.onb.resultAiSuffix.includes('Premium')], [true, true])
// Os nomes dos planos (pedido de 2027-01-02): "Plano Básico" e "Plano Premium".
// "Grátis" fica só para oferta (dias de teste, meses do anual), nunca como nome.
for (const [l, basico, premium, nome] of [['pt', 'Plano Básico', 'Plano Premium', /\b(no|do|o|plano|versão) gr[áa]tis|conta (volta a ser|vira) gratuita/i], ['en', 'Basic plan', 'Premium plan', /\bFree plan\b|\b(on|to|in) Free\b|free version/]]) {
  const textos = JSON.stringify([STRINGS[l].billing, STRINGS[l].trial, STRINGS[l].onb, STRINGS[l].welcome])
  check(`${l}: os nomes dos planos`, [STRINGS[l].billing.tiers.freeFull, STRINGS[l].billing.tiers.premiumFull, STRINGS[l].onb.plansFreeLabel], [basico, premium, basico])
  check(`${l}: "grátis" não é mais nome de plano`, textos.match(nome)?.[0] ?? null, null)
}
check('boas-vindas: o que é grátis e o que é Premium', [STRINGS.pt.welcome.promise1.includes('grátis'), STRINGS.pt.welcome.promise3.includes('Premium'), STRINGS.en.welcome.promise1.includes('free'), STRINGS.en.welcome.promise3.includes('Premium')], [true, true, true, true])
check('textos novos do onboarding nos dois idiomas', ['plansKicker', 'plansTitle', 'plansSub', 'plansFreeLabel', 'plansFreePrice', 'plansPremiumLead', 'plansNote', 'plansBtn', 'demoPremium', 'resultGuided'].filter(k => !STRINGS.pt.onb[k] || !STRINGS.en.onb[k]), [])

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes da assinatura passaram.')
