// todayOptionsMath.js — as opções de "Quanto você lê hoje?" (pedido dela,
// 2026-12-19): em vez de escolher minutos "no máximo" e descobrir depois
// quanto o trecho dá, a pessoa escolhe entre TRECHOS DE VERDADE — curto,
// médio, o que a meta pede, longo — cada um com o tempo exato.
//
// Todo trecho começa onde a pessoa está (o primeiro capítulo por ler do
// livro de hoje) e fecha no fim de um capítulo. Cada opção guarda o `cap`
// (o tamanho de sessão que, com a divisão recomeçando ali, monta exatamente
// aquele trecho — é o que o app grava como tempo de hoje).
//
// Puro, sem I/O — testado em scripts/test-opcoes-de-hoje.mjs.
import { BIBLE_BLOCKS, WORDS_PER_MINUTE } from '../data/bibleBlocks.js'
import { buildBookSessions } from '../data/dynamicSessions.js'
import { getChapterWords } from '../data/chapterWordCounts.js'
import { MAX_READING_MINUTES } from './readingGoalMath.js'
import { unreadPassageMinutes, unreadPassageTitle } from './readingTimes.js'

const ALL_BOOKS = BIBLE_BLOCKS.flatMap(b => b.books)
// Onde ficam a curta, a média e a longa em relação ao que a meta pede.
const SHORT = 0.3
const MEDIUM = 0.65
const LONG = 1.5

const firstUnread = (book, completedSet) => getChapterWords(book).findIndex((_, i) => !completedSet.has(`${book}:${i + 1}`)) + 1
const hasUnread = (s, completedSet) => {
  for (let ch = s.chStart; ch <= s.chEnd; ch++) if (!completedSet.has(`${s.book}:${ch}`)) return true
  return false
}

// Todos os trechos possíveis para hoje, do mais curto ao mais longo:
// { book, chStart, chEnd, minutes, cap, session }. `todayBook`: o livro em
// que a pessoa está; `books`: os livros do plano (null = a Bíblia inteira).
export function todayPassages({ completedSet, books = null, todayBook = null }) {
  const order = books ?? ALL_BOOKS
  const sequence = todayBook && order.includes(todayBook) ? [todayBook, ...order.filter(b => b !== todayBook)] : order
  const book = sequence.find(b => firstUnread(b, completedSet) > 0)
  if (!book) return { book: null, first: 0, passages: [] }
  const first = firstUnread(book, completedSet)
  const words = getChapterWords(book)
  const passages = []
  const seen = new Set()
  let total = 0
  for (let ch = first; ch <= words.length; ch++) {
    total += words[ch - 1] ?? 0
    const cap = Math.max(1, Math.ceil(total / WORDS_PER_MINUTE))
    if (cap > MAX_READING_MINUTES) break
    // A sessão que o app monta de verdade com esse tamanho (um capítulo
    // minúsculo logo depois pode entrar junto).
    const session = buildBookSessions(book, cap * WORDS_PER_MINUTE, 1, first > 1 ? first : null).sessions
      .find(s => s.type !== 'reflection' && hasUnread(s, completedSet))
    if (!session || seen.has(session.chEnd)) continue
    seen.add(session.chEnd)
    passages.push({ book, chStart: first, chEnd: session.chEnd, minutes: unreadPassageMinutes(session, completedSet), cap, session })
  }
  return { book, first, passages }
}

function closest(list, target) {
  let best = null
  for (const p of list) if (!best || Math.abs(p.minutes - target) < Math.abs(best.minutes - target)) best = p
  return best
}

// As opções da folha. `goalChEnd`/`goalMinutes`: o capítulo em que o trecho
// da META termina hoje e o tempo dele (o cartão de hoje, sem troca).
// Devolve { book, split, options } — options na ordem da tela:
//   { id: 'short' | 'medium' | 'goal' | 'long', title, minutes, cap, chEnd }
// Só entram as que existem: com a meta pedindo um capítulo, não há curta;
// no último trecho do livro, não há longa (um trecho não junta dois livros).
export function todayOptions({ completedSet, books = null, todayBook = null, goalChEnd = null, goalMinutes = null, lang = 'pt' }) {
  const { book, first, passages } = todayPassages({ completedSet, books, todayBook })
  if (!book || !passages.length) return { book: null, split: null, options: [] }
  // O trecho da meta: o que termina no capítulo pedido — ou, se a meta
  // pede um ponto fora desses (outro livro), o mais perto do tempo dela.
  const goal = passages.find(p => p.chEnd === goalChEnd) ?? closest(passages, goalMinutes ?? passages[0].minutes)
  const before = passages.filter(p => p.chEnd < goal.chEnd)
  const after = passages.filter(p => p.chEnd > goal.chEnd)
  const short = before.length ? closest(before, goal.minutes * SHORT) : null
  const between = short ? before.filter(p => p.chEnd > short.chEnd) : []
  const medium = between.length ? closest(between, goal.minutes * MEDIUM) : null
  const long = after.length ? closest(after, goal.minutes * LONG) : null
  const make = (id, p) => (p ? { id, title: unreadPassageTitle(p.session, completedSet, lang), minutes: p.minutes, cap: p.cap, chEnd: p.chEnd } : null)
  return {
    book, split: { book, chapter: first },
    options: [make('short', short), make('medium', medium), make('goal', goal), make('long', long)].filter(Boolean),
  }
}

// O desenho da semana: sete dias a partir de hoje. `today`: os minutos de
// hoje (0 = não lê); `others`: a média dos outros dias; dias fora da semana
// de leitura ou em pausa ficam vazios. Cada barra: { isToday, minutes,
// weekdayIdx, height (0–1) }.
export function weekBars({ today, others, weeklyDays, isPaused = () => false, from = new Date() }) {
  const start = new Date(from)
  start.setHours(0, 0, 0, 0)
  const bars = []
  for (let i = 0; i < 7; i++) {
    const d = new Date(start)
    d.setDate(d.getDate() + i)
    const idx = (d.getDay() + 6) % 7
    const minutes = i === 0 ? (today ?? 0) : (weeklyDays?.[idx] && !isPaused(d) ? (others ?? 0) : 0)
    bars.push({ isToday: i === 0, minutes, weekdayIdx: idx })
  }
  const max = Math.max(1, ...bars.map(b => b.minutes))
  return bars.map(b => ({ ...b, height: b.minutes / max }))
}
