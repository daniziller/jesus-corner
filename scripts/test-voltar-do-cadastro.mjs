// Voltar do cadastro não refaz o questionário inicial (A-x4 da varredura):
// as respostas voltam para o OnboardingFlow, que reabre na última parada (planos); e uma
// escolha anterior (plano cronológico, livro de início) não sobra quando a
// pessoa muda de ideia.
// node scripts/test-voltar-do-cadastro.mjs
import { readFileSync } from 'node:fs'
import { restoreOnboardingState } from '../src/onboarding/onboardingDraft.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

const REMINDERS = { morning: { hour: 6, minute: 30 }, midday: { hour: 12, minute: 30 }, night: { hour: 21, minute: 30 } }
const WEEKDAYS = { Mon: true, Tue: true, Wed: true, Thu: true, Fri: true, Sat: false, Sun: false }
const DEFAULTS = { prayerMinutes: 10, readingMinutes: 15, reflectionMinutes: 5, reminderKey: 'morning', weeklyDays: WEEKDAYS }

// ── Respostas de volta para cada pergunta ───────────────────────────────
const fimDeSemana = { Mon: false, Tue: false, Wed: false, Thu: false, Fri: false, Sat: true, Sun: true }
const answers = {
  history: 'stopped', pains: ['rhythm', 'alone'], prayerMinutes: 0, readingMinutes: 30, reflectionMinutes: 10,
  reminder: { hour: 21, minute: 30 }, weeklyDays: fimDeSemana, startBook: 'Marcos', startOrder: 'biblical', planId: 'x',
}
check('cada pergunta volta com a resposta dada', restoreOnboardingState(answers, DEFAULTS, REMINDERS), {
  history: 'stopped', pains: ['rhythm', 'alone'], prayerMinutes: 0, readingMinutes: 30, reflectionMinutes: 10,
  reminderKey: 'night', weeklyDays: fimDeSemana, startChoice: { book: 'Marcos', order: 'biblical' }, trial: null, restored: true,
})
check('teste grátis escolhido volta escolhido', restoreOnboardingState({ ...answers, trial: true }, DEFAULTS, REMINDERS).trial, true)
check('"seguir no grátis" volta como grátis', restoreOnboardingState({ ...answers, trial: false }, DEFAULTS, REMINDERS).trial, false)
check('oração zerada continua zerada (não volta ao padrão)', restoreOnboardingState({ ...answers, prayerMinutes: 0 }, DEFAULTS, REMINDERS).prayerMinutes, 0)
check('lembrete pulado continua pulado', restoreOnboardingState({ ...answers, reminder: null }, DEFAULTS, REMINDERS).reminderKey, null)
check('cronológica e "sem plano" voltam escolhidas', [
  restoreOnboardingState({ ...answers, startBook: null, startOrder: 'chrono' }, DEFAULTS, REMINDERS).startChoice,
  restoreOnboardingState({ ...answers, startBook: null, startOrder: 'none' }, DEFAULTS, REMINDERS).startChoice,
], [{ book: null, order: 'chrono' }, { book: null, order: 'none' }])
check('sem respostas: tudo no padrão, abre do começo', restoreOnboardingState(null, DEFAULTS, REMINDERS), { ...DEFAULTS, history: null, pains: [], startChoice: null, trial: null, restored: false })
check('respostas incompletas caem no padrão campo a campo', (r => [r.readingMinutes, r.reminderKey, r.weeklyDays, r.pains])(restoreOnboardingState({ readingMinutes: 'x', reminder: { hour: 3, minute: 0 }, pains: 'x' }, DEFAULTS, REMINDERS)), [15, 'morning', WEEKDAYS, []])

// ── O app guarda as respostas ao voltar e reabre no resultado ───────────
const app = ler('src/App.jsx')
check('Voltar no cadastro guarda as respostas', /onBack=\{\(\) => \{ setOnboardingDraft\(pendingSignupAnswers\); setPendingSignupAnswers\(null\) \}\}/.test(app), true)
check('o questionário recebe as respostas; voltar às boas-vindas descarta', [/initialAnswers=\{onboardingDraft\}/.test(app), /onBack=\{\(\) => \{ setOnboardingDraft\(null\); setWelcomeDone\(false\) \}\}/.test(app)], [true, true])
const flow = ler('src/screens/OnboardingFlow.jsx')
check('com respostas, abre direto na última parada (planos)', /useState\(initial\.restored \? STEPS\.indexOf\('plans'\) : 0\)/.test(flow), true)
check('cada pergunta começa com a resposta guardada', ['pains', 'readingMinutes', 'weeklyDays', 'startChoice'].filter(k => !flow.includes(`useState(initial.${k})`)), [])
check('oração e reflexão guardadas não se perdem', [flow.includes('const prayerMinutes = initial.prayerMinutes'), flow.includes('const reflectionMinutes = initial.reflectionMinutes')], [true, true])
check('a tela de planos tem Voltar para rever as respostas', /<OnboardingPlans .*onBack=\{back\} \/>/.test(flow), true)
check('voltando do cadastro, a parada não é contada de novo no funil', /const skipFirstTrack = useRef\(initial\.restored\)/.test(flow), true)

// ── Escolha anterior não sobra ──────────────────────────────────────────
const finish = app.slice(app.indexOf('async function finishOnboarding'), app.indexOf('async function applyPendingReminder'))
check('não escolheu cronológica: o plano cronológico antigo sai', /if \(answers\.startOrder !== 'chrono'\) await persistActiveAltPlan\(null, null\)/.test(finish), true)
check('sem livro de início: o ponto de partida antigo sai', /if \(answers\.startOrder === 'chrono' \|\| answers\.startOrder === 'none' \|\| !answers\.startBook\) \{\n\s*const position = \{ start: null, free: null \}\n\s*await persistPlanPosition\(position\)/.test(finish), true)
check('a limpeza vem antes de gravar a escolha nova', finish.indexOf('await persistActiveAltPlan(null, null)') < finish.indexOf("await persistActiveAltPlan(null, { type: 'chrono'"), true)

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes de voltar do cadastro passaram.')
