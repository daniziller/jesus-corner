// readingTimes.js — UMA fonte só para os tempos de leitura (pedido dela,
// 2026-12-19: "em cada tela aparece um tempo diferente"). O app tem três
// números e cada tela pegava um:
//
//   • o TRECHO DE HOJE — os minutos da leitura de hoje de verdade (as
//     palavras da sessão ÷ WORDS_PER_MINUTE). É o que toda tela mostra
//     quando fala de HOJE ou de um dia específico: cartão do Hoje, Meu
//     Plano, o relógio da leitura, a Bênção, "Amanhã".
//   • a MÉDIA por dia — o número da meta e do plano ("cerca de 27 min por
//     dia"). É o que toda tela mostra quando fala do PLANO.
//   • o TETO da sessão (coluna reading_minutes) — o dia mais longo. Só
//     aparece como complemento ("até 33 min nos dias mais longos"); é ele
//     que monta as sessões (deriveProgress), nunca o título de uma tela.
//
// Puro, sem I/O — testado em scripts/test-tempos-leitura.mjs.
import { WORDS_PER_MINUTE } from '../data/bibleBlocks.js'
import { getChapterWords } from '../data/chapterWordCounts.js'
import { remainingReading, todayOverride, activeGoal, parseGoalDateKey, goalMonthLabel } from './readingGoalMath.js'
import { computeProjection } from './readingProjection.js'

// Os minutos de um trecho (sessão de leitura com `words`). null quando não
// é uma leitura com palavras contadas (reflexão de fim de livro, convite
// para escolher os textos do plano por tema).
export function passageMinutes(session) {
  return session?.words ? Math.max(1, Math.round(session.words / WORDS_PER_MINUTE)) : null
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
  return Math.max(1, Math.round(left / WORDS_PER_MINUTE))
}

// O título do que FALTA ler de um trecho: "Gênesis 12–18" quando o trecho
// é 10–18 e os capítulos 10 e 11 já foram lidos — o par do tempo acima
// (do primeiro ao último capítulo por ler). Com o trecho inteiro por ler,
// todo lido, ou sem capítulos para conferir, é o título do trecho.
export function unreadPassageTitle(session, completedSet = null, lang = 'pt') {
  const whole = (lang === 'en' ? session?.titleEn : null) || session?.title || ''
  if (!whole || !completedSet || session.type === 'reflection' || !session.book || session.chStart == null || session.chEnd == null) return whole
  let first = null
  let last = null
  for (let ch = session.chStart; ch <= session.chEnd; ch++) {
    if (completedSet.has(`${session.book}:${ch}`)) continue
    if (first == null) first = ch
    last = ch
  }
  if (first == null || (first === session.chStart && last === session.chEnd)) return whole
  const name = (lang === 'en' ? session.bookEn : null) || session.book
  return `${name} ${first === last ? first : `${first}–${last}`}`
}

// Os minutos da leitura de HOJE.
//   dayEntry.readingMinutes — gravado quando a leitura de hoje foi feita
//     (depois disso a "sessão de hoje" já é a de amanhã);
//   todaySession — o trecho que falta ler hoje;
//   fallback — o teto da sessão, para quando não há trecho (sem plano).
//   completedSet — para descontar os capítulos do trecho já lidos.
export function todayReadingMinutes({ todaySession = null, dayEntry = null, fallback = null, completedSet = null } = {}) {
  if (dayEntry?.reading && Number.isFinite(dayEntry.readingMinutes) && dayEntry.readingMinutes > 0) return dayEntry.readingMinutes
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
export function planPace({ cap, goal = null, completedSet, books = null, from = new Date() }) {
  const override = todayOverride(goal, from)
  const longest = override && Number.isFinite(override.others) && override.others > 0 ? override.others : cap
  if (!(longest > 0)) return null
  const left = remainingReading({ minutes: longest, completedSet, books })
  if (left.sessions === 0) return null
  const average = Math.max(1, Math.round(left.words / left.sessions / WORDS_PER_MINUTE))
  return { average: Math.min(average, longest), longest, sessions: left.sessions }
}

// QUANDO a leitura termina — a mesma resposta em toda tela: com meta de
// leitura que ainda vale, a data combinada; sem meta, a projeção das
// sessões (readingProjection.js). Mesmo formato de computeProjection, com
// `byGoal` dizendo de onde veio a data.
export function planFinish({ goal = null, completedSet, readingMinutesPerDay, weeklyDays, lang = 'pt', from = new Date(), books = null }) {
  const proj = computeProjection({ completedSet, readingMinutesPerDay, weeklyDays, lang, from, books })
  const active = activeGoal(goal, from)
  const end = active ? parseGoalDateKey(active.endKey) : null
  if (!end || !proj.chaptersRemaining) return { ...proj, byGoal: false }
  const start = new Date(from)
  start.setHours(0, 0, 0, 0)
  const days = Math.round((end - start) / 86400000) + 1
  return { ...proj, finishDate: end, finishDateLabel: goalMonthLabel(active, lang), monthsRemaining: Math.round(days / 30.44), byGoal: true }
}
