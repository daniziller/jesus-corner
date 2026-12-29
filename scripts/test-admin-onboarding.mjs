// "Onboarding" do painel do admin (api/_lib/onboardingView.js): onde as
// pessoas param, tela a tela.
// node scripts/test-admin-onboarding.mjs
import { readFileSync } from 'node:fs'
import { buildOnboardingView, STAGES } from '../api/_lib/onboardingView.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

const now = new Date('2026-12-20T15:00:00Z')
const ev = (session, steps, { at = '2026-12-19T12:00:00Z', language = 'pt', platform } = {}) =>
  steps.map((step, i) => ({ session_id: session, step, language, ...(platform ? { platform } : {}), created_at: new Date(Date.parse(at) + i * 1000).toISOString() }))
const events = [
  ...ev('s1', ['welcome']),
  ...ev('s2', ['welcome'], { language: 'en' }),
  ...ev('s3', ['welcome', 'login']),
  // Fluxo de antes de 2026-12-26: pains/demo contam como "tocou em começar".
  ...ev('s4', ['welcome', 'pains', 'demo']),
  // Fluxo antigo: history/minutes/days/reminder caem nas etapas de hoje.
  ...ev('s5', ['welcome', 'history', 'pains', 'demo', 'minutes', 'days', 'reminder']),
  ...ev('s6', ['welcome', 'pains', 'demo', 'time', 'chooseStart', 'plans', 'result', 'signup', 'signup_completed', 'checkout_started']),
  // Evento do meio perdido: quem chegou ao cadastro passou pelo resto.
  ...ev('s7', ['welcome', 'pains', 'signup'], { language: 'en' }),
  ...ev('s8', ['signup', 'signup_completed']), // veio da tela de entrar
  ...ev('s9', ['checkout_started']), // conta que já existia
  ...ev('s10', ['welcome'], { at: '2026-10-01T12:00:00Z' }), // fora do período
  // Fluxo de hoje, com a plataforma (migration 0127).
  ...ev('s11', ['welcome', 'start', 'time'], { platform: 'google_play' }),
]
const v = buildOnboardingView({ events, now, days: 30 })
const reached = f => Object.fromEntries(f.stages.map(r => [r.stage, r.reached]))
const stopped = f => Object.fromEntries(f.stages.map(r => [r.stage, r.stopped]))

check('etapas na ordem do fluxo', STAGES, ['welcome', 'start', 'time', 'chooseStart', 'plans', 'signup', 'signup_completed'])
check('quem foi para o login sai da conta de chegadas', [v.all.sessions, v.all.wentToLogin, v.all.started], [8, 1, 7])
check('quantos chegaram a cada tela', reached(v.all), { welcome: 7, start: 5, time: 4, chooseStart: 2, plans: 2, signup: 2, signup_completed: 1 })
check('onde cada um parou', stopped(v.all), { welcome: 2, start: 1, time: 2, chooseStart: 0, plans: 0, signup: 1, signup_completed: 0 })
check('pararam + conta criada = chegaram', v.all.stages.reduce((n, r) => n + r.stopped, 0) + v.all.completed, v.all.started)
check('porcentagens da tela de tempo', [v.all.stages[2].pctOfStart, v.all.stages[2].pctOfPrev, v.all.stages[2].stoppedPct], [57, 80, 50])
check('maior perda', v.all.biggestDrop, { stage: 'welcome', stopped: 2, stoppedPct: 29 })
check('conta criada e compra iniciada', [v.all.completed, v.all.completedPct, v.all.checkout, v.all.passedWelcome], [1, 14, 1, 5])
check('direto no cadastro fica fora do funil', v.directSignup, 1)
check('por idioma', [v.pt.started, v.en.started, reached(v.en).signup, v.pt.wentToLogin], [5, 2, 1, 1])
check('por plataforma: só quem disse de onde veio', [v.byPlatform.google_play.all.started, reached(v.byPlatform.google_play.pt).time, v.byPlatform.web.all.started, v.byPlatform.app_store.en.started], [1, 1, 0, 0])
check('gráfico: 14 dias, chegadas e quem avançou', [v.byDay.length, v.byDay[13].day, v.byDay[12]], [14, '2026-12-20', { day: '2026-12-19', started: 8, advanced: 5 }])
const vazio = buildOnboardingView({ events: [], now, days: 7 })
check('sem eventos não quebra', [vazio.all.started, vazio.all.biggestDrop, vazio.all.stages[0].pctOfStart], [0, null, 0])
check('período de 90 dias alcança outubro', buildOnboardingView({ events, now, days: 90 }).all.started, 8)

// Ligações: servidor protegido, passos aceitos, tela ligada e textos.
const api = ler('api/admin/onboarding.js')
check('endpoint exige admin', api.includes('await requireAdmin(req, res'), true)
const track = ler('api/track-onboarding-event.js')
for (const step of [...STAGES, 'login', 'checkout_started']) check(`passo "${step}" é aceito na gravação`, track.includes(`'${step}'`), true)
const welcome = ler('src/screens/WelcomeScreen.jsx')
check('"Começar grátis" grava o passo start', welcome.includes("trackOnboardingEvent('start')") && !welcome.includes('onClick={onStart}'), true)
check('"Já tenho conta" grava o passo login', welcome.includes("trackOnboardingEvent('login')") && !welcome.includes('onClick={onGoLogin}'), true)
check('tela ligada no computador e no celular, dentro de Relatórios', [ler('src/admin/AreaDetalhe.jsx').includes('onboarding: OnboardingSection'), ...['AdminScreen', 'AdminMobileShell'].map(f => ler(`src/screens/${f}.jsx`).includes('<AreaDetalhe section={section}'))], [true, true, true])
for (const lang of ['pt', 'en']) {
  const tx = STRINGS[lang].admin.onboardingView
  check(`${lang}: nome e explicação de cada etapa`, STAGES.every(s => tx[`stage_${s}`] && tx[`hint_${s}`]), true)
  check(`${lang}: nome de cada plataforma`, ['all', 'web', 'google_play', 'app_store'].every(p => tx[`platform_${p}`]) && !!tx.platformLabel, true)
}

console.log(failures ? `\n${failures} falha(s).` : '\nTudo certo.')
process.exit(failures ? 1 : 0)
