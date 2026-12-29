// readingGoalMath.js — a META de leitura (pedido dela, 2026-12-15): a pessoa
// diz EM QUANTO TEMPO quer ler a Bíblia ("em 1 ano", "em 90 dias", "até tal
// dia") e o app calcula quanto ler por dia. É o caminho inverso de
// readingProjection.js, que parte dos minutos e chega à data.
//
// A conta NÃO divide as palavras que faltam pelos dias (isso daria um
// número bonito e errado): a leitura de cada dia é uma sessão montada por
// buildBookSessions (data/dynamicSessions.js), que nunca junta dois livros
// nem corta um capítulo no meio. Então o que decide a data é QUANTAS
// SESSÕES faltam, uma por dia de leitura. Aqui procuramos o menor número de
// minutos por dia com que as sessões que faltam cabem nos dias de leitura
// até o prazo — quem lê a sessão de cada dia marcado chega no dia certo.
//
// Puro, sem I/O nem React — testado em scripts/test-meta-leitura.mjs.
import { BIBLE_BLOCKS, WORDS_PER_MINUTE } from '../data/bibleBlocks.js'
import { readingWpm } from './readingSpeed.js'
import { buildBookSessions } from '../data/dynamicSessions.js'
import { getChapterWords } from '../data/chapterWordCounts.js'
import { tr, trN } from '../i18n/tr.js'

// As metas prontas da tela. `days` é o prazo em dias corridos.
export const GOAL_PRESETS = [
  { id: 'd90', days: 90 },
  { id: 'm6', days: 183 },
  { id: 'y1', days: 365 },
  { id: 'y2', days: 730 },
]
// "Outro prazo": número + unidade.
export const GOAL_UNITS = { days: 1, months: 30.44, years: 365 }
export const MIN_GOAL_DAYS = 7
export const MAX_GOAL_DAYS = 3650
// Teto de leitura por dia que a conta aceita (10 horas). Acima disso o
// prazo é curto demais: a tela diz qual é o menor prazo possível.
export const MAX_READING_MINUTES = 600

const ALL_BOOKS = BIBLE_BLOCKS.flatMap(b => b.books)
const DAY_MS = 86400000

function startOfDay(date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  return d
}
// Segunda=0 … domingo=6, a convenção de weekly_days/step_days.
function weekdayIdx(date) {
  return (date.getDay() + 6) % 7
}
export function goalDateKey(date) {
  const d = new Date(date)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export function parseGoalDateKey(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return null
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

// O prazo (em dias corridos) de "outro prazo".
export function customGoalDays(amount, unit) {
  const n = Math.floor(Number(amount))
  if (!Number.isFinite(n) || n <= 0 || !GOAL_UNITS[unit]) return null
  return Math.round(n * GOAL_UNITS[unit])
}

// O último dia do prazo: hoje conta como o dia 1.
export function goalEndDate(days, from = new Date()) {
  const end = startOfDay(from)
  end.setDate(end.getDate() + days - 1)
  return end
}

// ── Pausas (férias, viagem) ─────────────────────────────────────────────
// A pessoa marca um intervalo sem leitura: [{ startKey, endKey }] (os dois
// dias contam). Os dias de pausa saem da conta e o que falta é distribuído
// nos outros dias — a data da meta continua a mesma.

// Lista limpa: só intervalos válidos que ainda não acabaram, em ordem, com
// os que se encostam ou se cruzam juntados num só.
export function normalizePauses(pauses, from = new Date()) {
  const today = startOfDay(from)
  const ranges = (Array.isArray(pauses) ? pauses : [])
    .map(p => ({ start: parseGoalDateKey(p?.startKey), end: parseGoalDateKey(p?.endKey) }))
    .filter(r => r.start && r.end && r.end >= r.start && r.end >= today)
    .sort((x, y) => x.start - y.start)
  const merged = []
  for (const r of ranges) {
    const last = merged[merged.length - 1]
    if (last && r.start - last.end <= DAY_MS) { if (r.end > last.end) last.end = r.end }
    else merged.push({ start: r.start, end: r.end })
  }
  return merged.map(r => ({ startKey: goalDateKey(r.start), endKey: goalDateKey(r.end) }))
}

// A pausa que cobre `date`, ou null.
export function pauseOn(pauses, date = new Date()) {
  const day = startOfDay(date)
  for (const p of Array.isArray(pauses) ? pauses : []) {
    const start = parseGoalDateKey(p?.startKey)
    const end = parseGoalDateKey(p?.endKey)
    if (start && end && day >= start && day <= end) return p
  }
  return null
}

// Dias da semana marcados de `start` a `last` (os dois contam), sem pausas.
function markedDaysBetween(start, last, weeklyDays) {
  const total = Math.round((last - start) / DAY_MS) + 1
  if (total <= 0) return 0
  const perWeek = weeklyDays.filter(Boolean).length
  let count = Math.floor(total / 7) * perWeek
  const rest = total % 7
  const first = weekdayIdx(start)
  for (let i = 0; i < rest; i++) if (weeklyDays[(first + i) % 7]) count++
  return count
}

// Quantos dias de leitura existem de `from` até `end` (os dois contam),
// olhando só os dias da semana marcados e pulando as pausas.
export function readingDaysUntil(end, weeklyDays, from = new Date(), pauses = null) {
  const start = startOfDay(from)
  const last = startOfDay(end)
  let count = markedDaysBetween(start, last, weeklyDays)
  for (const p of normalizePauses(pauses, from)) {
    const pStart = parseGoalDateKey(p.startKey)
    const pEnd = parseGoalDateKey(p.endKey)
    count -= markedDaysBetween(pStart < start ? start : pStart, pEnd > last ? last : pEnd, weeklyDays)
  }
  return Math.max(0, count)
}

// Quantas sessões de leitura ainda faltam, com sessões de `minutes` por dia.
// A divisão segue de onde a pessoa está (`completedSet`), igual à do plano;
// de uma sessão que passa por cima de capítulos já lidos, contam só os que
// faltam. `books`: os livros do plano (null = a Bíblia inteira). Também
// devolve capítulos e palavras que faltam.
// `wpm`: a velocidade que monta o plano da pessoa (readingSpeed.js); as
// contas da meta passam a de sempre, igual para todos do grupo.
// `start`: o ponto de partida do plano (planStart). No meio de um livro, o
// plano recomeça a divisão ali, e isso pode dar uma leitura a mais.
export function remainingReading({ minutes, completedSet, books = null, wpm = readingWpm(), start = null }) {
  const targetWords = minutes * wpm
  let sessions = 0
  let chapters = 0
  let words = 0
  let booksLeft = 0
  for (const book of books ?? ALL_BOOKS) {
    const left = buildBookSessions(book, targetWords, 1, start?.book === book && start.chapter > 1 ? start.chapter : null, completedSet).sessions
      .filter(s => s.type !== 'reflection' && !completedSet.has(`${book}:${s.chStart}`))
    if (!left.length) continue
    booksLeft++
    sessions += left.length
    for (const s of left) {
      for (let ch = s.chStart; ch <= s.chEnd; ch++) if (!completedSet.has(`${book}:${ch}`)) chapters++
      words += s.words
    }
  }
  return { sessions, chapters, words, booksLeft }
}

// A conta da meta. Recebe o prazo em dias corridos (`days`) OU a data final
// (`end`), os dias da semana de leitura, as pausas e o que já foi lido.
// Devolve:
//   status 'ok'        — minutes (por dia de leitura), readingDays,
//                        sessions, chapters, chaptersPerDay, end;
//   status 'done'      — não falta nada para ler;
//   status 'noDays'    — nenhum dia da semana marcado;
//   status 'tooShort'  — nem com MAX_READING_MINUTES por dia cabe; `minDays`
//                        diz o menor prazo (em dias corridos) que cabe.
export function computeGoal({ days = null, end = null, weeklyDays, completedSet, books = null, from = new Date(), pauses = null }) {
  const endDate = end ? startOfDay(end) : goalEndDate(days, from)
  const base = { end: endDate, endKey: goalDateKey(endDate) }
  if (!weeklyDays.some(Boolean)) return { status: 'noDays', ...base }
  const atMax = remainingReading({ minutes: MAX_READING_MINUTES, completedSet, books, wpm: WORDS_PER_MINUTE })
  if (atMax.chapters === 0) return { status: 'done', ...base }
  const readingDays = readingDaysUntil(endDate, weeklyDays, from, pauses)
  if (atMax.sessions > readingDays) {
    return { status: 'tooShort', ...base, readingDays, minDays: daysForReadingDays(atMax.sessions, weeklyDays, from, pauses) }
  }
  // Menor número de minutos com que as sessões cabem nos dias de leitura.
  // Mais minutos nunca dão mais sessões, então dá para buscar pela metade.
  let lo = 1
  let hi = MAX_READING_MINUTES
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (remainingReading({ minutes: mid, completedSet, books, wpm: WORDS_PER_MINUTE }).sessions <= readingDays) hi = mid
    else lo = mid + 1
  }
  const at = remainingReading({ minutes: lo, completedSet, books, wpm: WORDS_PER_MINUTE })
  return {
    status: 'ok', ...base,
    // `minutes` é o tamanho da sessão (o dia mais longo); `averageMinutes`,
    // o que a pessoa lê num dia comum — livro curto e fim de livro dão
    // sessões menores.
    minutes: lo, averageMinutes: Math.max(1, Math.round(at.words / at.sessions / WORDS_PER_MINUTE)),
    readingDays, sessions: at.sessions, chapters: at.chapters,
    chaptersPerDay: Math.round((at.chapters / at.sessions) * 10) / 10,
  }
}

// Em quantos dias corridos, a partir de `from`, existem `n` dias de leitura.
export function daysForReadingDays(n, weeklyDays, from = new Date(), pauses = null) {
  if (!weeklyDays.some(Boolean) || n <= 0) return 0
  const start = startOfDay(from)
  const first = weekdayIdx(start)
  const clean = normalizePauses(pauses, from)
  let days = 0
  // (O teto só evita um laço sem fim com uma pausa absurda.)
  for (let left = n; left > 0 && days < 40000; days++) {
    if (!weeklyDays[(first + days) % 7]) continue
    if (clean.length) {
      const d = new Date(start)
      d.setDate(d.getDate() + days)
      if (pauseOn(clean, d)) continue
    }
    left--
  }
  return days
}

// Como a pessoa está em relação à meta guardada: com os minutos de hoje,
// as sessões que faltam cabem nos dias de leitura até a data?
//   'done'   — terminou;  'onTrack' — cabe;  'late' — o prazo já passou;
//   'behind' — não cabe: `daysBehind` = quantos dias de leitura a mais.
export function goalProgress({ goal, minutes, weeklyDays, completedSet, books = null, from = new Date() }) {
  const end = parseGoalDateKey(goal?.endKey)
  if (!end) return null
  const left = remainingReading({ minutes: minutes || 1, completedSet, books, wpm: WORDS_PER_MINUTE })
  if (left.chapters === 0) return { status: 'done', end }
  const readingDays = readingDaysUntil(end, weeklyDays, from, goal.pauses)
  if (startOfDay(from) > end) return { status: 'late', end, sessions: left.sessions }
  if (left.sessions <= readingDays) return { status: 'onTrack', end, sessions: left.sessions, readingDays }
  // Com o tempo de hoje trocado, `minutes` é o de hoje, não o dos outros
  // dias: a conta que vale é a dos minutos guardados na troca (`others`).
  const today = todayOverride(goal, from)
  if (today) {
    const others = Number.isFinite(today.others) && today.others > 0 ? remainingReading({ minutes: today.others, completedSet, books, wpm: WORDS_PER_MINUTE }).sessions : 0
    if (others <= readingDays) return { status: 'onTrack', end, sessions: left.sessions, readingDays }
  }
  return { status: 'behind', end, sessions: left.sessions, readingDays, daysBehind: left.sessions - readingDays }
}

// O que vai na coluna reading_goal (jsonb). `preset`: id de GOAL_PRESETS ou
// 'custom'; `days`: o prazo escolhido; setKey/endKey: dia em que a meta foi
// definida e o último dia do prazo; `pauses`: os intervalos sem leitura.
// `keep`: a meta que já existia, quando a pessoa só mexeu nos dias ou nas
// pausas — o prazo e a data continuam os mesmos (salvar de novo recalcula a
// leitura de cada dia, não empurra a data).
// `perDay`: os minutos por dia de quem escolheu "tenho um tempo por dia"
// (preset 'time') — só para a tela abrir de novo no que a pessoa escolheu.
export function makeGoal({ preset, days, from = new Date(), pauses = null, keep = null, perDay = null }) {
  const base = keep
    ? { preset: keep.preset, days: keep.days, setKey: keep.setKey, endKey: keep.endKey, ...(keep.perDay ? { perDay: keep.perDay } : {}) }
    : { preset, days, setKey: goalDateKey(from), endKey: goalDateKey(goalEndDate(days, from)), ...(preset === 'time' && perDay > 0 ? { perDay } : {}) }
  const clean = normalizePauses(pauses, from)
  return clean.length ? { ...base, pauses: clean } : base
}
// ── Data exata e tempo de hoje (pedido dela, 2026-12-17) ────────────────

// O prazo, em dias corridos, de quem escolhe a DATA de término: hoje conta
// como o dia 1 (o inverso de goalEndDate). null se a data já passou.
export function goalDaysUntil(endKey, from = new Date()) {
  const end = parseGoalDateKey(endKey)
  if (!end) return null
  const days = Math.round((end - startOfDay(from)) / DAY_MS) + 1
  return days > 0 ? days : null
}
// A primeira e a última data que a tela aceita (MIN/MAX_GOAL_DAYS).
export function goalDateBounds(from = new Date()) {
  return { minKey: goalDateKey(goalEndDate(MIN_GOAL_DAYS, from)), maxKey: goalDateKey(goalEndDate(MAX_GOAL_DAYS, from)) }
}

// "Tempo de hoje": a pessoa muda quanto lê SÓ hoje (um dia corrido lê
// menos, um dia livre lê mais) e a data da meta continua a mesma — o que
// sobra ou falta é redistribuído nos outros dias. Fica guardado na própria
// meta: goal.today = { key, minutes, restore, others } (o dia, os minutos de
// hoje, os que a meta pedia antes e os dos outros dias). No dia seguinte o app refaz a conta
// (settleTodayTime) e a troca some.
export const TODAY_MINUTES_STEP = 5
export const TODAY_MINUTES_MIN = 5

export function todayOverride(goal, from = new Date()) {
  const t = goal?.today
  return t && t.key === goalDateKey(from) && Number.isFinite(t.minutes) && t.minutes > 0 ? t : null
}
// Uma troca de outro dia que ficou guardada (o app ainda não refez a conta).
export function staleTodayOverride(goal, from = new Date()) {
  return !!goal?.today && goal.today.key !== goalDateKey(from)
}

// Hoje é dia de leitura da meta? (dia da semana marcado e fora de pausa)
export function isGoalReadingDay(goal, weeklyDays, from = new Date()) {
  return !!weeklyDays?.[weekdayIdx(startOfDay(from))] && !pauseOn(goal?.pauses, from)
}

// O que acontece com os outros dias se hoje a pessoa ler `todayMinutes`.
// Faz de conta que a leitura de hoje (a primeira sessão com capítulo por
// ler, montada com os minutos de hoje — começando por `todayBook`, o livro
// em que a pessoa está) foi lida, e refaz a conta da meta a partir de
// amanhã, com a mesma data. Devolve:
//   status 'ok'       — minutes/averageMinutes dos outros dias, readingDays;
//   status 'done'     — com a leitura de hoje, termina;
//   status 'tooShort' — nem com MAX_READING_MINUTES nos outros dias cabe;
//   status 'noDays'   — nenhum dia de leitura marcado.
// `todayReads`: os minutos de verdade do trecho de hoje (fim de livro e
// livro curto dão menos que o pedido).
export function previewTodayTime({ goal, todayMinutes, weeklyDays, completedSet, books = null, todayBook = null, split = null, from = new Date() }) {
  const end = parseGoalDateKey(goal?.endKey)
  if (!end || !(todayMinutes > 0)) return null
  const order = books ?? ALL_BOOKS
  const sequence = todayBook && order.includes(todayBook) ? [todayBook, ...order.filter(b => b !== todayBook)] : order
  const after = new Set(completedSet)
  let todayReads = 0
  let usedSplit = null
  for (const book of sequence) {
    const chapterWords = getChapterWords(book)
    const first = chapterWords.findIndex((_, i) => !completedSet.has(`${book}:${i + 1}`)) + 1
    if (!first) continue
    // O trecho de hoje começa ONDE A PESSOA ESTÁ (o primeiro capítulo por
    // ler), não numa divisão contada do capítulo 1 — senão "no máximo 35
    // min" podia virar um resto de 8 min. `split` é o ponto já guardado
    // numa troca feita mais cedo hoje (goal.today.split).
    const splitAt = split?.book === book && split.chapter > 0 ? split.chapter : first
    const session = buildBookSessions(book, todayMinutes * WORDS_PER_MINUTE, 1, splitAt > 1 ? splitAt : null).sessions.find(x => {
      if (x.type === 'reflection') return false
      for (let ch = x.chStart; ch <= x.chEnd; ch++) if (!completedSet.has(`${book}:${ch}`)) return true
      return false
    })
    if (!session) continue
    // As palavras dos capítulos que FALTAM — a mesma conta do cartão de
    // hoje (unreadPassageMinutes, readingTimes.js).
    let left = 0
    for (let ch = session.chStart; ch <= session.chEnd; ch++) {
      if (!completedSet.has(`${book}:${ch}`)) left += chapterWords[ch - 1] ?? 0
      after.add(`${book}:${ch}`)
    }
    todayReads = Math.max(1, Math.round(left / WORDS_PER_MINUTE))
    usedSplit = { book, chapter: splitAt }
    break
  }
  const tomorrow = startOfDay(from)
  tomorrow.setDate(tomorrow.getDate() + 1)
  const rest = computeGoal({ end, weeklyDays, completedSet: after, books, from: tomorrow, pauses: goal.pauses })
  return { ...rest, todayMinutes, todayReads, split: usedSplit }
}

// A meta com (ou sem) a troca de hoje.
// `others`: os minutos dos outros dias que a prévia calculou. `split`: o
// capítulo em que o trecho de hoje começa ({ book, chapter }, da prévia).
export function withTodayTime(goal, { minutes, restore, others = null, split = null, from = new Date() }) {
  return { ...goal, today: { key: goalDateKey(from), minutes, restore, ...(others ? { others } : {}), ...(split?.book && split.chapter > 1 ? { split: { book: split.book, chapter: split.chapter } } : {}) } }
}
// Onde a divisão em sessões recomeça HOJE, com o tempo de hoje trocado:
// { [livro]: capítulo } (o formato de splitPointsFor), ou null.
export function todaySplitPoints(goal, from = new Date()) {
  const split = todayOverride(goal, from)?.split
  return split?.book && split.chapter > 1 ? { [split.book]: split.chapter } : null
}
// Onde a leitura estava quando a meta foi salva: goal.start = { book,
// chapter }. A divisão em sessões recomeça ali, para a primeira leitura da
// meta começar onde a pessoa está e ter o tamanho de um dia (sem isso,
// quem estava no meio de um trecho antigo via "4 min" no primeiro dia).
export function withGoalStart(goal, start) {
  if (!goal) return goal
  const { start: _old, ...rest } = goal
  return start?.book && start.chapter > 1 ? { ...rest, start: { book: start.book, chapter: start.chapter } } : rest
}
export function goalStartPoints(goal, from = new Date()) {
  const start = activeGoal(goal, from)?.start
  return start?.book && start.chapter > 1 ? { [start.book]: start.chapter } : null
}
export function withoutTodayTime(goal) {
  if (!goal) return goal
  const { today: _today, ...rest } = goal
  return rest
}

// Desfaz a troca (no mesmo dia, "voltar ao tempo da meta") ou a encerra
// (o dia virou): a conta da meta é refeita de hoje em diante com o que foi
// lido de verdade, e é ela que dá os minutos. Se a conta não fecha (prazo
// vencido ou curto demais), voltam os minutos de antes da troca.
export function settleTodayTime({ goal, weeklyDays, completedSet, books = null, from = new Date() }) {
  const end = parseGoalDateKey(goal?.endKey)
  const restore = Number.isFinite(goal?.today?.restore) && goal.today.restore > 0 ? goal.today.restore : null
  const result = end && end >= startOfDay(from) ? computeGoal({ end, weeklyDays, completedSet, books, from, pauses: goal.pauses }) : null
  return { goal: withoutTodayTime(goal), minutes: result?.status === 'ok' ? result.minutes : restore }
}

// ── "Tenho um tempo por dia" (pedido dela, 2026-12-19) ──────────────────
// O caminho inverso da meta: a pessoa diz QUANTO lê por dia (em média) e o
// app diz quando termina. Procura o tamanho de sessão cuja média de um dia
// comum fica mais perto do pedido, conta as sessões e acha o dia em que a
// última cai. Devolve o prazo em dias corridos (`days`) — daí em diante é
// uma meta como as outras (computeGoal com esse prazo).
//   status 'ok' — days, end, endKey, averageMinutes;  'done';  'noDays'.
export const DAILY_MINUTES_MIN = 5
export const DAILY_MINUTES_MAX = 120
export const DAILY_MINUTES_STEP = 5
export function goalFromDailyMinutes({ minutes, weeklyDays, completedSet, books = null, from = new Date(), pauses = null }) {
  if (!(minutes > 0)) return null
  if (!weeklyDays.some(Boolean)) return { status: 'noDays' }
  if (remainingReading({ minutes: MAX_READING_MINUTES, completedSet, books, wpm: WORDS_PER_MINUTE }).chapters === 0) return { status: 'done' }
  let best = null
  const top = Math.min(MAX_READING_MINUTES, minutes * 3 + 20)
  for (let cap = minutes; cap <= top; cap++) {
    const left = remainingReading({ minutes: cap, completedSet, books, wpm: WORDS_PER_MINUTE })
    const average = Math.max(1, Math.round(left.words / left.sessions / WORDS_PER_MINUTE))
    const diff = Math.abs(average - minutes)
    if (!best || diff < best.diff) best = { cap, sessions: left.sessions, average, diff }
    if (average >= minutes) break
  }
  const days = daysForReadingDays(best.sessions, weeklyDays, from, pauses)
  const end = goalEndDate(days, from)
  return { status: 'ok', days, end, endKey: goalDateKey(end), averageMinutes: best.average }
}

// "Hoje não vou ler": hoje vira uma pausa de um dia — a leitura passa para
// os outros dias e a data da meta continua a mesma.
// goal.skip guarda o dia pulado: a pausa de hoje pode ter se juntado a
// umas férias que começam amanhã (normalizePauses emenda dias vizinhos), e
// ainda assim "hoje" tem de poder ser desfeito sem apagar as férias.
export function todayOnlyPause(goal, from = new Date()) {
  const key = goalDateKey(from)
  const p = pauseOn(goal?.pauses, from)
  if (!p) return null
  if (p.startKey === key && p.endKey === key) return p
  return goal?.skip === key && p.startKey === key ? p : null
}
export function withTodaySkipped(goal, from = new Date()) {
  const key = goalDateKey(from)
  return { ...withoutTodayTime(goal), skip: key, pauses: normalizePauses([...(goal?.pauses ?? []), { startKey: key, endKey: key }], from) }
}
export function withoutTodaySkipped(goal, from = new Date()) {
  const mine = todayOnlyPause(goal, from)
  if (!mine) return goal
  const key = goalDateKey(from)
  const tomorrow = goalDateKey(new Date(startOfDay(from).getFullYear(), startOfDay(from).getMonth(), startOfDay(from).getDate() + 1))
  // Só hoje sai: uma pausa emendada continua de amanhã em diante.
  const rest = (goal.pauses ?? []).flatMap(p => (p !== mine ? [p] : p.endKey > key ? [{ startKey: tomorrow, endKey: p.endKey }] : []))
  const { pauses: _pauses, skip: _skip, ...base } = goal
  return rest.length ? { ...base, pauses: rest } : base
}

// A meta que ainda vale: válida e com o prazo de hoje em diante (null se
// não há meta ou o prazo já passou).
export function activeGoal(goal, from = new Date()) {
  return isValidGoal(goal) && goal.endKey >= goalDateKey(from) ? goal : null
}
// "dezembro de 2027" — o mesmo formato de "termina em …" do plano.
export function goalMonthLabel(goal, lang = 'pt') {
  const end = parseGoalDateKey(goal?.endKey)
  return end ? end.toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', { month: 'long', year: 'numeric' }) : null
}
export function isValidGoal(goal) {
  return !!goal && typeof goal === 'object' && !!parseGoalDateKey(goal.endKey) && Number.isInteger(goal.days) && goal.days > 0
}

// ── Textos ──────────────────────────────────────────────────────────────
const tx = (lang, key, vars) => tr(lang, `metaTx.${key}`, vars)
const txN = (lang, base, n, vars) => trN(lang, `metaTx.${base}`, n, vars)

// "19 min" · "1 h" · "1 h 15 min"
export function formatDailyMinutes(minutes) {
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

// "15 de dezembro de 2027" / "December 15, 2027"
export function formatGoalDate(date, lang = 'pt') {
  return new Date(date).toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function presetLabel(id, lang = 'pt') {
  return tx(lang, `preset_${id}`)
}

// "cerca de 3 capítulos por dia de leitura" (1 casa quando não é inteiro).
export function chaptersPerDayText(n, lang = 'pt') {
  const shown = Number.isInteger(n) ? String(n) : n.toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR', { maximumFractionDigits: 1 })
  return (n > 1 ? tx(lang, 'chaptersPerDayMany', { n: shown }) : tx(lang, 'chaptersPerDayOne', { n: shown }))
}

// Os dias de leitura numa frase: "todos os dias", "de segunda a sexta",
// "3 dias por semana". `days`: sete booleanos, segunda primeiro.
export function daysPhrase(days, lang = 'pt') {
  const n = days.filter(Boolean).length
  if (n === 0) return tx(lang, 'daysNone')
  if (n === 5 && days.slice(0, 5).every(Boolean)) return tx(lang, 'daysWeekdays')
  return daysPerWeekText(n, lang)
}

export function daysPerWeekText(n, lang = 'pt') {
  return n === 7 ? tx(lang, 'everyDay') : txN(lang, 'daysPerWeek', n)
}

// "20 de dez. a 5 de jan. de 2027" — no mesmo ano de hoje, sem o ano.
export function pauseRangeText(pause, lang = 'pt', from = new Date()) {
  const start = parseGoalDateKey(pause?.startKey)
  const end = parseGoalDateKey(pause?.endKey)
  if (!start || !end) return ''
  const locale = lang === 'en' ? 'en-US' : 'pt-BR'
  const short = d => d.toLocaleDateString(locale, { day: 'numeric', month: 'short' })
  const withYear = d => d.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })
  const endText = end.getFullYear() === new Date(from).getFullYear() ? short(end) : withYear(end)
  if (pause.startKey === pause.endKey) return endText
  return tx(lang, 'pauseRange', { start: short(start), end: endText })
}

// Quantos dias corridos a pausa tem.
export function pauseLength(pause) {
  const start = parseGoalDateKey(pause?.startKey)
  const end = parseGoalDateKey(pause?.endKey)
  return start && end ? Math.round((end - start) / DAY_MS) + 1 : 0
}

// A linha da meta no cartão do Hoje: a data combinada e, atrasada, o aviso.
export function goalHomeLine(progress, lang = 'pt') {
  if (!progress) return ''
  const date = formatGoalDate(progress.end, lang)
  if (progress.status === 'done') return tx(lang, 'homeDone')
  if (progress.status === 'late') return tx(lang, 'homeLate')
  if (progress.status === 'behind') return txN(lang, 'homeBehind', progress.daysBehind, { date })
  return tx(lang, 'homeOnTrack', { date })
}
