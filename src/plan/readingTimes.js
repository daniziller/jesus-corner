// readingTimes.js — UMA fonte só para os tempos de leitura (pedido dela,
// 2026-12-19: "em cada tela aparece um tempo diferente"). O app tem três
// números e cada tela pegava um:
//
//   • o TRECHO DE HOJE — os minutos da leitura de hoje de verdade (as
//     palavras da sessão ÷ readingWpm(), readingSpeed.js). É o que toda tela mostra
//     quando fala de HOJE ou de um dia específico: cartão do Hoje, Meu
//     Plano, o relógio da leitura, a Bênção, "Amanhã".
//   • a MÉDIA por dia — o número da meta e do plano ("cerca de 27 min por
//     dia"). É o que toda tela mostra quando fala do PLANO.
//   • o TETO da sessão (coluna reading_minutes) — o dia mais longo. Só
//     aparece como complemento ("até 33 min nos dias mais longos"); é ele
//     que monta as sessões (deriveProgress), nunca o título de uma tela.
//
// Puro, sem I/O — testado em scripts/test-tempos-leitura.mjs.
import { readingWpm } from './readingSpeed.js'
import { getChapterWords } from '../data/chapterWordCounts.js'
import { chapterRunsLabel } from '../data/dynamicSessions.js'
import { keysMinutes, planReadOf } from './dayReadingMath.js'
import { remainingReading, todayOverride, activeGoal, parseGoalDateKey, goalMonthLabel } from './readingGoalMath.js'
import { computeProjection } from './readingProjection.js'
import { groupDayPace } from '../groups/groupPlanMath.js'

// Os minutos de um trecho (sessão de leitura com `words`). null quando não
// é uma leitura com palavras contadas (reflexão de fim de livro, convite
// para escolher os textos do plano por tema).
export function passageMinutes(session) {
  return session?.words ? Math.max(1, Math.round(session.words / readingWpm())) : null
}

// Os minutos do que FALTA ler de um trecho. Quem muda o tamanho da sessão
// no meio de um livro (escolhe a meta, troca o tempo de hoje) pode cair
// num trecho com capítulos já lidos — eles não entram no tempo de hoje. Com
// o trecho inteiro por ler (ou sem capítulos para conferir), é o trecho.
export function unreadPassageMinutes(session, completedSet = null) {
  const whole = passageMinutes(session)
  if (!whole || !completedSet || !session.book || session.chStart == null || session.chEnd == null) return whole
  const words = getChapterWords(session.book)
  let left = 0
  let total = 0
  for (let ch = session.chStart; ch <= session.chEnd; ch++) {
    const w = words?.[ch - 1] ?? 0
    total += w
    if (!completedSet.has(`${session.book}:${ch}`)) left += w
  }
  if (!total || left === 0 || left === total) return whole
  return Math.max(1, Math.round(left / readingWpm()))
}

// Os capítulos que FALTAM ler de um trecho: do primeiro ao último por ler
// (o par do título e do tempo abaixo/acima). Com o trecho inteiro por ler,
// todo lido, ou sem capítulos para conferir, é o trecho inteiro.
export function unreadPassageRange(session, completedSet = null) {
  if (!session || session.chStart == null) return null
  const whole = { chStart: session.chStart, chEnd: session.chEnd ?? session.chStart }
  if (!completedSet || !session.book || session.type === 'reflection') return whole
  let first = null
  let last = null
  for (let ch = whole.chStart; ch <= whole.chEnd; ch++) {
    if (completedSet.has(`${session.book}:${ch}`)) continue
    if (first == null) first = ch
    last = ch
  }
  return first == null ? whole : { chStart: first, chEnd: last }
}

// Os pedaços por ler de um trecho, sem os capítulos já lidos no meio dele:
// [[1, 1], [3, 4]]. Vazio com o trecho todo lido.
export function unreadRuns(session, completedSet = null) {
  const runs = []
  for (let ch = session.chStart; ch <= (session.chEnd ?? session.chStart); ch++) {
    if (completedSet?.has(`${session.book}:${ch}`)) continue
    const last = runs[runs.length - 1]
    if (last && last[1] === ch - 1) last[1] = ch
    else runs.push([ch, ch])
  }
  return runs
}

// A leitura de HOJE como a leitura do dia mostra (pedido dela, 2026-12-24:
// "no mãos-livres a leitura precisa ser exatamente igual à leitura do
// dia"): o trecho com só os capítulos que faltam e os minutos dele, na
// mesma conta do Meu Plano (readingWpm). null quando hoje não há
// trecho para ler (escolher o tema, reflexão de fim de livro). `runs`: os
// pedaços a ler, só quando há capítulo já lido no meio.
export function todayPassage(session, completedSet = null) {
  if (!session || session.needsThemePick || session.type === 'reflection' || session.chStart == null) return null
  const range = unreadPassageRange(session, completedSet)
  const runs = unreadRuns(session, completedSet)
  return { ...range, minutes: unreadPassageMinutes(session, completedSet), ...(runs.length > 1 ? { runs } : {}) }
}

// O título do que FALTA ler de um trecho: "Gênesis 12–18" quando o trecho
// é 10–18 e os capítulos 10 e 11 já foram lidos — o par do tempo acima
// (só os capítulos por ler: "Êxodo 1, 3–4" se o 2 já foi lido). Com o trecho
// inteiro por ler, todo lido, ou sem capítulos para conferir, é o título do
// trecho.
export function unreadPassageTitle(session, completedSet = null, lang = 'pt') {
  const whole = (lang === 'en' ? session?.titleEn : null) || session?.title || ''
  if (!whole || !completedSet || session.type === 'reflection' || !session.book || session.chStart == null || session.chEnd == null) return whole
  const runs = unreadRuns(session, completedSet)
  if (!runs.length || (runs.length === 1 && runs[0][0] === session.chStart && runs[0][1] === session.chEnd)) return whole
  const name = (lang === 'en' ? session.bookEn : null) || session.book
  return `${name} ${chapterRunsLabel(runs)}`
}

// A reflexão do fim de um livro: os minutos dela (makeReflection), não o
// tempo de leitura do plano.
export const BOOK_REFLECTION_MINUTES = 10

// Os minutos da leitura de HOJE.
//   dayEntry.planRead — com a leitura de hoje feita (a "sessão de hoje" já
//     é a de amanhã), os minutos de TUDO o que foi lido: quem continua lendo
//     vê o tempo crescer junto com o texto ("Êxodo 1–6");
//   dayEntry.readingMinutes — o gravado ao fechar a leitura, para os dias
//     sem a lista do que foi lido;
//   todaySession — o trecho que falta ler hoje;
//   fallback — o teto da sessão, para quando não há trecho (sem plano).
//   completedSet — para descontar os capítulos do trecho já lidos.
export function todayReadingMinutes({ todaySession = null, dayEntry = null, fallback = null, completedSet = null } = {}) {
  const read = dayEntry?.reading ? keysMinutes(planReadOf(dayEntry)) : null
  if (read) return read
  if (dayEntry?.reading && Number.isFinite(dayEntry.readingMinutes) && dayEntry.readingMinutes > 0) return dayEntry.readingMinutes
  if (!dayEntry?.reading && todaySession?.type === 'reflection') return BOOK_REFLECTION_MINUTES
  return unreadPassageMinutes(todaySession, completedSet) ?? fallback
}

// Os minutos de cada passo de HOJE: os de sempre, com a leitura trocada
// pelo trecho de hoje. `minutes` = resolveMinutes(...) (meuPlanoMath.js);
// `session.todayReadingMinutes` é montado em App.jsx com a conta acima.
export function minutesForToday(minutes, session) {
  const today = session?.todayReadingMinutes
  return today > 0 ? { ...minutes, reading: today } : minutes
}
// Os minutos de cada passo da PRÓXIMA vez (cartão "Amanhã").
export function minutesForNext(minutes, session) {
  const next = session?.nextReadingMinutes
  return next > 0 ? { ...minutes, reading: next } : minutes
}

// Os minutos da PRÓXIMA leitura (cartão "Amanhã"). `upcoming`: as sessões
// de leitura que faltam, na ordem do plano — a primeira é a de hoje
// enquanto a leitura de hoje não foi feita. Num dia sem leitura (descanso)
// a primeira já é a da próxima vez.
export function nextReadingMinutes({ upcoming = null, readingDoneToday = false, readingDayToday = true, fallback = null, completedSet = null } = {}) {
  const next = upcoming?.[readingDoneToday || !readingDayToday ? 0 : 1] ?? null
  return unreadPassageMinutes(next, completedSet) ?? fallback
}

// O ritmo do plano com sessões de até `cap` minutos: a média de um dia
// comum e o dia mais longo. Com o tempo de hoje trocado (goal.today), o
// ritmo que vale é o dos OUTROS dias. null sem nada para ler.
// `groupGoal`: lendo com o grupo, o tempo por dia sai da data do grupo e dos
// dias da semana da pessoa (`weeklyDays`), não do tempo que ela escolheu.
export function planPace({ cap, goal = null, completedSet, books = null, from = new Date(), groupGoal = null, weeklyDays = null, readingDoneToday = false }) {
  const group = groupGoal ? groupDayPace({ goal: groupGoal, weeklyDays, completedSet, books, today: from, readingDoneToday }) : null
  if (group) return { average: group.minutes, longest: group.minutes, sessions: group.days }
  const override = todayOverride(goal, from)
  const longest = override && Number.isFinite(override.others) && override.others > 0 ? override.others : cap
  if (!(longest > 0)) return null
  const left = remainingReading({ minutes: longest, completedSet, books })
  if (left.sessions === 0) return null
  const average = Math.max(1, Math.round(left.words / left.sessions / readingWpm()))
  return { average: Math.min(average, longest), longest, sessions: left.sessions }
}

// QUANDO a leitura termina — a mesma resposta em toda tela: com meta de
// leitura que ainda vale, a data combinada; sem meta, a projeção das
// sessões (readingProjection.js). Mesmo formato de computeProjection, com
// `byGoal` dizendo de onde veio a data.
export function planFinish({ goal = null, completedSet, readingMinutesPerDay, weeklyDays, lang = 'pt', from = new Date(), books = null, readingDoneToday = false, groupGoal = null }) {
  const proj = computeProjection({ completedSet, readingMinutesPerDay, weeklyDays, lang, from, books, readingDoneToday, groupGoal })
  const active = activeGoal(goal, from)
  const end = active ? parseGoalDateKey(active.endKey) : null
  if (!end || !proj.chaptersRemaining) return { ...proj, byGoal: false }
  const start = new Date(from)
  start.setHours(0, 0, 0, 0)
  const days = Math.round((end - start) / 86400000) + 1
  return { ...proj, finishDate: end, finishDateLabel: goalMonthLabel(active, lang), monthsRemaining: Math.round(days / 30.44), byGoal: true }
}
