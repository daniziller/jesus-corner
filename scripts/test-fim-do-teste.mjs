// A tela do fim do teste grátis: abre uma vez, mostra o que a pessoa fez, as
// vantagens do Premium e o que continua no grátis (pedido de 2026-12-29).
// node scripts/test-fim-do-teste.mjs
import { readFileSync } from 'node:fs'
import { trialRecap } from '../src/billing/trialRecapMath.js'
import { FREE_FEATURES, PREMIUM_FEATURES, PREMIUM_HIGHLIGHTS } from '../src/billing/planFeatures.js'
import { MAX_STUDIES_PER_MONTH } from '../src/studies/studyGenerationQuota.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// ── O que a pessoa fez ──
const em = (d, h = 12) => new Date(2026, 11, d, h).toISOString()
const teste = { started_at: em(20), ends_at: em(23) }
const rotina = {
  '2026-12-19': { prayer: true, planRead: ['Gênesis:1'] }, // antes do teste
  '2026-12-20': { prayer: true, reading: true, planRead: ['Gênesis:2', 'Gênesis:3'] },
  '2026-12-21': { prayer: true, reflection: true, planRead: ['Gênesis:3', 'Gênesis:4'] }, // releu o 3
  '2026-12-24': { prayer: true, reflection: true }, // depois do teste
}
check('conta só os dias do teste, sem repetir capítulo', trialRecap(rotina, teste), [{ key: 'prayers', n: 2 }, { key: 'chapters', n: 3 }, { key: 'reflections', n: 1 }])
check('o que não fez não aparece como zero', trialRecap({ '2026-12-21': { reading: true, planRead: ['Rute:1'] } }, teste), [{ key: 'chapters', n: 1 }])
check('não usou, ou sem datas: nada', [trialRecap({}, teste), trialRecap(null, teste), trialRecap(rotina, null), trialRecap(rotina, { ends_at: em(23) })], [[], [], [], []])

// ── As vantagens ──
const cobertos = PREMIUM_HIGHLIGHTS.flatMap(h => h.covers)
check('os grupos contam todos os recursos do Premium, uma vez cada, e nada do grátis', [[...cobertos].sort(), cobertos.filter(k => FREE_FEATURES.includes(k))], [[...PREMIUM_FEATURES].sort(), []])
const registro = ler('src/icons/AppIcon.jsx').split('const REGISTRY')[1]
check('todo ícone existe', PREMIUM_HIGHLIGHTS.filter(h => !new RegExp(`\\b${h.icon}\\b`).test(registro)), [])
for (const l of ['pt', 'en']) {
  const { trial, billing } = STRINGS[l]
  check(`${l}: título e texto de cada vantagem`, PREMIUM_HIGHLIGHTS.filter(h => !billing.highlights[`${h.key}Title`] || !billing.highlights[`${h.key}Text`]), [])
  check(`${l}: o resumo no singular e no plural`, ['prayers', 'chapters', 'reflections'].flatMap(k => ['One', 'Many'].map(n => trial.recap[k + n])).filter(x => !x), [])
  check(`${l}: o limite de estudos sai da regra, não do texto`, [/\{n\}/.test(billing.highlights.studiesText), MAX_STUDIES_PER_MONTH > 0], [true, true])
  check(`${l}: os textos comuns servem também ao iPhone (sem "teste")`, ['endSub', 'recapLabel', 'endKeepLabel', 'endFreeLabel', 'endFreeText', 'endSubscribe', 'endStayFree', 'endNote'].filter(k => /teste|trial/i.test(trial[k])), [])
}

// ── A ligação ──
const app = ler('src/App.jsx'), assinar = ler('src/screens/UpgradeScreen.jsx')
check('as duas escolhas marcam como vista', (app.match(/markTrialEndSeen\(authUser\.id\); setTrialEndDismissed\(true\)/g) ?? []).length, 2)
check('Assinar abre o pagamento sem o comparativo; em outra visita ele volta', [/setUpgradeDirect\(true\); navigateTo\('upgrade'\)/.test(app), /activeTab !== 'upgrade'\) setUpgradeDirect\(false\)/.test(app), /\{!direct && \(<>/.test(assinar)], [true, true, true])
const camada = Number(ler('src/screens/TrialEndedScreen.jsx').match(/screen: \{[^}]*zIndex: (\d+)/)?.[1])
const menu = Number(ler('src/index.css').split('\n.bottom-nav {')[1].match(/z-index: (\d+)/)?.[1])
check('fica acima do menu de baixo, que cobria "Continuar no grátis"', camada > menu, true)

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nFim do teste grátis ok.')
