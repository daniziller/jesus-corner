// Projeção de término da Bíblia (item 6 da seção 5) — usada em 15f, 27a e
// 26d, recalculando a cada toque. Mesma heurística palavras/minuto que
// src/data/chronologicalPlan.js já usa pra dividir sessões (WORDS_PER_MINUTE
// de src/data/bibleBlocks.js), pra não ter duas contas de "quanto dá pra
// ler" com resultados diferentes dentro do mesmo app.
//
// Recebe capítulos já lidos (o completedSet de sempre), minutos de leitura
// por dia e os dias da semana marcados (array de 7 booleanos, ver
// weeklyDaysStore.js) — e devolve capítulos restantes, meses/anos até
// terminar e a data prevista. Pura, sem I/O: fácil de testar (ver
// scripts/test-reading-projection.mjs) e de chamar direto da UI a cada
// toque no +/− sem esperar rede.
import { BIBLE_BLOCKS, SESSIONS_BY_PLAN } from '../data/bibleBlocks.js'
import { sessionKeys } from '../utils/progress.js'
import { remainingReading, daysForReadingDays } from './readingGoalMath.js'

const MONTH_NAMES_PT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const MONTH_NAMES_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

let _allChapterSessions = null
function allChapterSessions() {
  if (_allChapterSessions) return _allChapterSessions
  const sessions = []
  for (const block of BIBLE_BLOCKS) {
    for (const s of SESSIONS_BY_PLAN.free[block.id]) {
      if (s.type !== 'reflection') sessions.push(s)
    }
  }
  _allChapterSessions = sessions
  return sessions
}

export function totalBibleChapters() {
  return allChapterSessions().length
}

// Quantos capítulos de completedSet já foram lidos, restritos a chaves que
// batem com um capítulo de verdade (ignora chaves de reflexão e qualquer
// lixo que não seja "livro:capítulo").
export function countChaptersRead(completedSet) {
  let count = 0
  for (const session of allChapterSessions()) {
    for (const key of sessionKeys(session)) {
      if (completedSet.has(key)) count++
    }
  }
  return count
}

export function countMarkedDays(weeklyDays) {
  return weeklyDays.filter(Boolean).length
}

// { chaptersRemaining, chaptersPerDay, monthsRemaining, finishDate,
//   finishDateLabel } — readingMinutesPerDay <= 0 devolve null em tudo
// (sem leitura, sem projeção possível; a UI mostra "sem plano" nesse caso).
// `from` é o dia de referência pra calcular a data final (default: agora).
// `books`: os livros do plano, quando não é a Bíblia inteira ("minha
// ordem"); null = a Bíblia inteira.
export function computeProjection({ completedSet, readingMinutesPerDay, weeklyDays, lang = 'pt', from = new Date(), books = null }) {
  const daysPerWeek = countMarkedDays(weeklyDays)
  if (!readingMinutesPerDay || readingMinutesPerDay <= 0 || daysPerWeek === 0) {
    return { chaptersRemaining: null, chaptersPerDay: null, monthsRemaining: null, finishDate: null, finishDateLabel: null }
  }

  // A leitura de cada dia é UMA sessão (data/dynamicSessions.js: nunca
  // junta dois livros nem corta um capítulo), então o que decide a data é
  // quantas sessões faltam — a mesma conta da meta de leitura
  // (readingGoalMath.js). Dividir as palavras pelos minutos dava uma data
  // mais cedo do que a pessoa chega de verdade, e diferente da meta.
  const left = remainingReading({ minutes: readingMinutesPerDay, completedSet, books })
  const chaptersRemaining = left.chapters
  const calendarDaysNeeded = daysForReadingDays(left.sessions, weeklyDays, from)

  // O último dia de leitura (hoje conta como o dia 1).
  const finishDate = new Date(from)
  finishDate.setDate(finishDate.getDate() + Math.max(0, calendarDaysNeeded - 1))

  const monthsRemaining = calendarDaysNeeded / 30.44 // média de dias por mês
  const chaptersPerDay = left.sessions > 0 ? left.chapters / left.sessions : 0

  const monthNames = lang === 'en' ? MONTH_NAMES_EN : MONTH_NAMES_PT
  const finishDateLabel = lang === 'en'
    ? `${monthNames[finishDate.getMonth()]} ${finishDate.getFullYear()}`
    : `${monthNames[finishDate.getMonth()]} de ${finishDate.getFullYear()}`

  return {
    chaptersRemaining,
    chaptersPerDay: Math.round(chaptersPerDay * 10) / 10,
    monthsRemaining: Math.round(monthsRemaining),
    finishDate,
    finishDateLabel,
  }
}

// "2 anos e 4 meses" / "2 years and 4 months" — formata monthsRemaining pro
// texto exato que 15f/27a/26d/30b mostram. months <= 0 devolve a versão
// mais curta ("menos de um mês" / "less than a month").
export function formatYearsMonths(months, lang = 'pt') {
  if (months == null || months <= 0) return lang === 'en' ? 'less than a month' : 'menos de um mês'
  const years = Math.floor(months / 12)
  const remMonths = months % 12
  if (lang === 'en') {
    const yearsPart = years > 0 ? `${years} year${years === 1 ? '' : 's'}` : ''
    const monthsPart = remMonths > 0 ? `${remMonths} month${remMonths === 1 ? '' : 's'}` : ''
    return [yearsPart, monthsPart].filter(Boolean).join(' and ') || 'less than a month'
  }
  const yearsPart = years > 0 ? `${years} ano${years === 1 ? '' : 's'}` : ''
  const monthsPart = remMonths > 0 ? `${remMonths} ${remMonths === 1 ? 'mês' : 'meses'}` : ''
  return [yearsPart, monthsPart].filter(Boolean).join(' e ') || 'menos de um mês'
}
