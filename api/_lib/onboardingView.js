// "Onde as pessoas param no onboarding" (painel do admin, seção
// Onboarding). Recebe os eventos de onboarding_events (um por tela vista,
// por sessão anônima do navegador/app) e devolve o funil tela a tela.
//
// Cada pessoa conta uma vez, pela tela mais adiantada a que chegou: quem
// apareceu no cadastro passou pelas telas anteriores, mesmo que um evento
// do meio tenha se perdido. Passos de versões antigas do onboarding são
// encaixados na etapa equivalente de hoje (OLD_STEP_STAGE).
import { brazilDayKey, brazilDayStart } from './activityView.js'
import { PLATFORMS } from './onboardingTracking.js'

// Telas do fluxo de hoje, na ordem (WelcomeScreen → OnboardingFlow STEPS
// → SignupScreen). 'start' = tocou em "Começar grátis" (2026-12-26).
export const STAGES = ['welcome', 'start', 'time', 'chooseStart', 'plans', 'signup', 'signup_completed']
const OLD_STEP_STAGE = {
  // Perguntas que saíram em 2026-12-26: quem chegou nelas já tinha tocado
  // em começar.
  history: 'start', pains: 'start', demo: 'start',
  minutes: 'time', days: 'time', reminder: 'time',
  result: 'plans', // gravado ao sair da tela de planos
}
const STAGE_INDEX = Object.fromEntries(STAGES.map((s, i) => [s, i]))
const QUIZ_LAST = STAGE_INDEX.plans
const CHART_DAYS = 14
const DAY = 86400000

function stageOf(step) {
  const stage = OLD_STEP_STAGE[step] ?? step
  return STAGE_INDEX[stage] ?? -1
}

function funnelFor(sessions) {
  const total = sessions.length
  const stoppedAt = STAGES.map(() => 0)
  let wentToLogin = 0
  let checkout = 0
  for (const s of sessions) {
    if (s.checkout) checkout++
    // Quem tocou em "Já tenho conta" na boas-vindas não desistiu: saiu
    // para entrar na conta que já tem.
    if (s.furthest === 0 && s.login) { wentToLogin++; continue }
    stoppedAt[s.furthest]++
  }
  const newPeople = total - wentToLogin
  let reached = newPeople
  const stages = STAGES.map((stage, i) => {
    const row = { stage, reached, stopped: stoppedAt[i] }
    reached -= stoppedAt[i]
    return row
  })
  const last = stages.length - 1
  stages.forEach((row, i) => {
    row.pctOfStart = newPeople ? Math.round((row.reached / newPeople) * 100) : 0
    row.pctOfPrev = i === 0 ? 100 : (stages[i - 1].reached ? Math.round((row.reached / stages[i - 1].reached) * 100) : 0)
    // Na última etapa (conta criada) ninguém "parou": chegou ao fim.
    row.stoppedPct = i === last ? 0 : (row.reached ? Math.round((row.stopped / row.reached) * 100) : 0)
    if (i === last) row.stopped = 0
  })
  let biggestDrop = null
  for (const row of stages.slice(0, last)) {
    if (row.stopped > 0 && (!biggestDrop || row.stopped > biggestDrop.stopped)) biggestDrop = { stage: row.stage, stopped: row.stopped, stoppedPct: row.stoppedPct }
  }
  const completed = stages[last].reached
  return {
    sessions: total, wentToLogin, started: newPeople,
    passedWelcome: stages[1].reached,
    completed, completedPct: newPeople ? Math.round((completed / newPeople) * 100) : 0,
    checkout, biggestDrop, stages,
  }
}

export function buildOnboardingView({ events = [], now = new Date(), days = 30 } = {}) {
  const nowMs = now.getTime()
  const sinceMs = brazilDayStart(nowMs) - (days - 1) * DAY

  const bySession = new Map()
  for (const e of events) {
    if (!e?.session_id) continue
    const at = Date.parse(e.created_at)
    if (!Number.isFinite(at)) continue
    let s = bySession.get(e.session_id)
    if (!s) { s = { firstAt: at, furthest: -1, quiz: false, login: false, checkout: false, lang: null, platform: null }; bySession.set(e.session_id, s) }
    if (at < s.firstAt) s.firstAt = at
    if (!s.lang && e.language) s.lang = e.language === 'en' ? 'en' : 'pt'
    if (!s.platform && PLATFORMS.includes(e.platform)) s.platform = e.platform
    if (e.step === 'login') { s.login = true; continue }
    if (e.step === 'checkout_started') { s.checkout = true; continue }
    const idx = stageOf(e.step)
    if (idx < 0) continue
    if (idx > s.furthest) s.furthest = idx
    if (idx <= QUIZ_LAST) s.quiz = true
  }

  const inFunnel = []
  let directSignup = 0
  for (const s of bySession.values()) {
    if (s.firstAt < sinceMs || s.firstAt > nowMs) continue
    if (s.furthest < 0) continue // só "iniciou compra": conta que já existia
    // Chegou ao cadastro sem passar pela boas-vindas nem pelas perguntas
    // (veio da tela de entrar): não é o caminho do onboarding.
    if (!s.quiz) { directSignup++; continue }
    inFunnel.push(s)
  }

  const chartStart = brazilDayStart(nowMs) - (CHART_DAYS - 1) * DAY
  const dayMap = new Map()
  for (let i = 0; i < CHART_DAYS; i++) dayMap.set(brazilDayKey(chartStart + i * DAY), { started: 0, advanced: 0 })
  for (const s of bySession.values()) {
    if (!s.quiz || s.firstAt > nowMs) continue
    const d = dayMap.get(brazilDayKey(s.firstAt))
    if (!d) continue
    d.started++
    if (s.furthest > 0) d.advanced++
  }

  // Idioma × plataforma (2026-12-26): `all`/`pt`/`en` continuam sendo o
  // funil de todas as plataformas; `byPlatform[plataforma][idioma]` filtra
  // também por onde a pessoa abriu. Eventos de antes da migration 0127 não
  // dizem a plataforma: só entram em "todas".
  const byLang = {
    all: inFunnel,
    pt: inFunnel.filter(s => s.lang !== 'en'),
    en: inFunnel.filter(s => s.lang === 'en'),
  }
  const byPlatform = Object.fromEntries(PLATFORMS.map(p => [p, Object.fromEntries(
    Object.entries(byLang).map(([lang, list]) => [lang, funnelFor(list.filter(s => s.platform === p))])
  )]))
  return {
    generatedAt: now.toISOString(),
    days,
    directSignup,
    all: funnelFor(byLang.all),
    pt: funnelFor(byLang.pt),
    en: funnelFor(byLang.en),
    byPlatform,
    byDay: [...dayMap].map(([day, v]) => ({ day, ...v })),
  }
}
