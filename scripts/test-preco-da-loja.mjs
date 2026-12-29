// O preço nas telas de assinar é o da loja, e a tela avisa quando a loja
// não responde (src/billing/storePriceMath.js). No iPhone ninguém lê sobre
// teste grátis: lá ele não existe.
// node scripts/test-preco-da-loja.mjs
import { readFileSync } from 'node:fs'
import { planPrice, hasStorePrices, loadPricesWithRetry } from '../src/billing/storePriceMath.js'
import { PAID_PLANS } from '../src/billing/storeTiers.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

const loja = { [PAID_PLANS.month.appleProductId]: { value: '8.99', currency: 'EUR' }, [PAID_PLANS.year.appleProductId]: { value: '89.99', currency: 'EUR' } }
const so = { [PAID_PLANS.month.appleProductId]: loja[PAID_PLANS.month.appleProductId] }
const preco = (interval, storeContext, storePrices) => planPrice({ interval, storeContext, storePrices, currency: 'brl' })
check('na App Store vale o preço e a moeda da loja', preco('month', 'apple', loja), { cents: 899, currency: 'eur', fromStore: true })
check('sem resposta da loja, a tabela serve só de referência', preco('year', 'apple', {}), { cents: 29990, currency: 'brl', fromStore: false })
check('no site vale a tabela', preco('month', 'stripe', loja), { cents: 2990, currency: 'brl', fromStore: false })
check('preço estranho da loja não vira "NaN"', preco('month', 'apple', { [PAID_PLANS.month.appleProductId]: { value: '', currency: 'EUR' } }).fromStore, false)
check('completo só com todos os planos', [hasStorePrices('apple', loja), hasStorePrices('apple', so), hasStorePrices('google_play', loja), hasStorePrices('apple', {})], [true, false, false, false])

const erro = console.error
console.error = () => {}
let vezes = 0
const tenta = async respostas => {
  vezes = 0
  const r = await loadPricesWithRetry(async () => { const x = respostas[vezes++]; if (x instanceof Error) throw x; return x }, 'apple', { waitMs: 0 })
  return [vezes, r.complete]
}
check('falhou uma vez: tenta de novo', await tenta([new Error('rede'), loja]), [2, true])
check('respondeu de primeira: não pergunta de novo', await tenta([loja]), [1, true])
check('falhou nas duas, ou veio vazio: avisa', [await tenta([new Error('rede'), new Error('rede')]), await tenta([{}, {}]), await tenta([so, so])], [[2, false], [2, false], [2, false]])
console.error = erro

const tela = ler('src/screens/UpgradeScreen.jsx')
check('sem o preço da loja: aviso na tela e botão sem valor', [/billing\.storePriceUnavailable\.\$\{storeContext\}/.test(tela), /storePricesUnavailable \? t\('billing\.subscribeBtnPlain'/.test(tela)], [true, true])
for (const l of ['pt', 'en']) {
  const tx = STRINGS[l].billing.storePriceUnavailable
  check(`${l}: o aviso cita só a loja em uso`, [/App Store/.test(tx.apple), /Google/.test(tx.apple), /Google Play/.test(tx.google_play), /Apple|App Store/.test(tx.google_play)], [true, false, true, false])
}

// ── No iPhone, sem "teste grátis" e sem o preço da tabela ───────────────
check('textos do iPhone não falam em teste', ['pt', 'en'].map(l => Object.values(STRINGS[l].trial.ios).filter(x => /teste|trial/i.test(x))), [[], []])
const usadas = ['TrialBanner', 'TrialEndedScreen'].map(a => ler(a === 'TrialBanner' ? `src/components/${a}.jsx` : `src/screens/${a}.jsx`)).concat(tela)
const chaves = [...usadas.join('\n').matchAll(/(?:trialTextKey|\bT)\('(\w+)'/g)].map(m => m[1])
check('todo texto que muda no iPhone existe lá', ['pt', 'en'].map(l => ['bannerKicker', 'bannerTitle', 'bannerTitleLast', 'bannerSub', 'endKicker', 'endTitle', 'upgradeLabel', 'upgradeTitle', 'upgradeSub'].filter(k => !STRINGS[l].trial.ios[k] || !chaves.includes(k))), [[], []])
check('entrada e fim do teste: preço só pela regra comum (priceTexts), nunca direto da tabela', [usadas[1], ler('src/screens/OnboardingPlans.jsx')].map(x => [/priceTexts\(\{ storeContext, storePrices, currency, lang \}\)/.test(x), /paidPlanCents|planPrice\(/.test(x)]), [[true, false], [true, false]])

console.log(failures ? `\n${failures} falha(s).` : '\nTudo certo.')
process.exit(failures ? 1 : 0)
