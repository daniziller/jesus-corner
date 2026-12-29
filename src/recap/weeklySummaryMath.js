// Peças puras (sem I/O) do Resumo semanal (31a/31b/31c, Bloco 13) — só a
// parte específica de "uma semana fechada, segunda a domingo" que ainda
// não existia. O resto é reaproveitado direto, sem duplicar:
// mondayOf/isDayGoalMet (routineStreak.js) e recentWeeksMet (weeksMath.js)
// pra meta/streak de semanas, e totalsByStep/totalsByDay/averageSessionSeconds
// (sessionDurationMath.js) sobre as linhas já filtradas pro intervalo da
// semana. Testado puro (node) em scripts/test-weekly-summary.mjs.
import { dateKey } from '../utils/dateKey.js'
import { isDayGoalMet } from '../routine/routineStreak.js'
import { BIBLE_BLOCKS } from '../data/bibleBlocks.js'
import { shownMinutes } from '../metrics/sessionDurationMath.js'

const BOOK_EN_BY_PT = Object.fromEntries(
  BIBLE_BLOCKS.flatMap(b => b.books.map((name, i) => [name, b.booksEn[i]]))
)

// Segunda a domingo (chaves YYYY-MM-DD) da semana em que `monday` cai —
// `monday` já deve ser meia-noite de uma segunda-feira (ver mondayOf).
export function weekRangeFor(monday) {
  const end = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6)
  return { weekKey: dateKey(monday), startKey: dateKey(monday), endKey: dateKey(end) }
}

// 7 booleanos (segunda a domingo) — qual dia bateu a meta (isDayGoalMet)
// dentro da semana de `monday`, mais quantos batem. `today` corta dias
// futuros da semana atual (nunca marca um dia que ainda não chegou).
export function daysMetForWeek(dailyRoutine, monday, today = new Date()) {
  const days = []
  let met = 0
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)
    const done = d <= today && isDayGoalMet(dailyRoutine?.[dateKey(d)])
    days.push(done)
    if (done) met++
  }
  return { days, met }
}

// A meta da semana, do jeito que a tela e o cartão contam. A meta é de
// QUANTOS dias, não de quais: quem lia de segunda a sexta e trocou a quarta
// pelo sábado bateu a meta (a mesma regra das semanas na meta) — a frase
// não pode dizer que faltou um dia. As casinhas continuam sendo só os dias
// marcados; a leitura fora deles aparece em `extra`.
//
// Vale o que foi gravado NO resumo (os dias marcados e a meta daquela
// semana). Resumo antigo não guardava os dias: usa os de hoje.
export function weekGoalView(summary, weeklyDaysNow) {
  const met = summary?.daysMet ?? []
  const days = summary?.weeklyDays ?? weeklyDaysNow ?? []
  const marked = met.map((done, index) => ({ done: !!done, index })).filter(d => days[d.index])
  const goal = summary?.daysGoalTotal || marked.length
  const read = met.filter(Boolean).length
  const count = goal ? Math.min(read, goal) : read
  return {
    marked,
    extra: met.map((done, index) => (done && !days[index] ? index : -1)).filter(i => i >= 0),
    goal, count,
    goalMet: goal > 0 && read >= goal,
    missing: Math.max(0, goal - read),
    // Só dá nome ao dia que faltou quando é um só, sem dúvida.
    missedDay: marked.filter(d => !d.done).length === 1 ? marked.find(d => !d.done).index : null,
    weeklyDays: days,
  }
}

// Os passos com tempo na semana, na ordem do dia. O resumo de antes do
// tempo de estudo entrar na conta não tem `study` e vale 0.
export const SUMMARY_STEPS = ['prayer', 'reading', 'study', 'reflection']

// "Semana em branco" — nenhuma sessão de nenhum passo, nenhum capítulo
// marcado, nenhuma nota escrita. Não gera resumo de IA nem entra no
// histórico (ver send-weekly-digest.js) — item 15 do PROMPT: "semana em
// branco não gera texto motivacional".
export function isBlankWeek({ stepSeconds, chaptersCount, notesCount }) {
  const totalSeconds = SUMMARY_STEPS.reduce((sum, k) => sum + (stepSeconds[k] ?? 0), 0)
  return totalSeconds === 0 && chaptersCount === 0 && notesCount === 0
}

// "Gênesis 38 a 41" (um livro só) ou "Gênesis, Êxodo" (mais de um livro na
// semana) — `chapters` é array de {book, capitulo} (mesma forma de
// chapters_read). Usado tanto pelo cron (e-mail, num idioma fixo por
// pessoa) quanto pelas telas (31a/31b) — por isso mora aqui, pura, em vez
// de duplicada em JSX.
export function chaptersRangeLabel(chapters, lang) {
  if (!chapters || chapters.length === 0) return ''
  const byBook = new Map()
  for (const c of chapters) {
    const name = lang === 'en' ? (BOOK_EN_BY_PT[c.book] ?? c.book) : c.book
    if (!byBook.has(name)) byBook.set(name, [])
    byBook.get(name).push(c.capitulo)
  }
  if (byBook.size === 1) {
    const [name, chs] = [...byBook.entries()][0]
    const min = Math.min(...chs), max = Math.max(...chs)
    if (min === max) return `${name} ${min}`
    return lang === 'en' ? `${name} ${min} to ${max}` : `${name} ${min} a ${max}`
  }
  return [...byBook.keys()].join(', ')
}

// "25 a 31 de agosto" (mesmo mês) ou "29 de dez a 4 de jan" (vira o mês) —
// cabeçalho das 3 telas do resumo semanal.
export function weekRangeLabel(startKey, endKey, lang) {
  const [sy, sm, sd] = startKey.split('-').map(Number)
  const [ey, em, ed] = endKey.split('-').map(Number)
  const start = new Date(sy, sm - 1, sd)
  const end = new Date(ey, em - 1, ed)
  const locale = lang === 'en' ? 'en-US' : 'pt-BR'
  if (sy === ey && sm === em) {
    const month = end.toLocaleDateString(locale, { month: 'long' })
    return lang === 'en' ? `${sd}–${ed} ${month}` : `${sd} a ${ed} de ${month}`
  }
  const startLabel = start.toLocaleDateString(locale, { day: 'numeric', month: 'short' })
  const endLabel = end.toLocaleDateString(locale, { day: 'numeric', month: 'short' })
  return lang === 'en' ? `${startLabel} – ${endLabel}` : `${startLabel} a ${endLabel}`
}

// Dia (índice 0=segunda..6=domingo) com mais segundos somados nos
// passos, dentro da semana — "dia mais longo" de 31a. `dayTotals` é o
// mapa {data: segundos} que totalsByDay(rows) já devolve.
export function longestDayOf(dayTotals, monday) {
  let best = null
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)
    const seconds = dayTotals[dateKey(d)] ?? 0
    if (seconds > 0 && (!best || seconds > best.seconds)) best = { dayIndex: i, seconds }
  }
  return best
}

// Os dados do cartão de compartilhar a semana (mesmo desenho do resumo do
// mês, recap/recapImage.js). Só o que a nota de privacidade promete: o
// tema, os capítulos e os números da semana — nada do que a pessoa
// escreveu nas notas e nos pedidos, nenhum nome. `L` é o t() de
// weeklySummary; `theme` é o parágrafo de abertura do resumo escrito
// (Premium), do qual vale só a primeira frase, e só se for curta o
// bastante para virar título. `dayLabels`: as 7 abreviações, de segunda a
// domingo, no idioma da pessoa.
export function weekShareCard({ summary, weeklyDays, chaptersLabel, theme, rangeLabel, dayLabels, L }) {
  const tiles = []
  const daysMet = summary.daysMet ?? []
  const week = weekGoalView(summary, weeklyDays)
  if (week.goal) tiles.push({ num: String(week.count), unit: `/${week.goal}`, label: L(week.goal === 1 ? 'daysMetSuffixOne' : 'daysMetSuffix'), accent: true })
  const st = summary.stepSeconds ?? {}
  const minutes = shownMinutes(st)
  if (minutes > 0) tiles.push({ num: String(minutes), unit: 'min', label: L('cardWithGod') })
  const n = summary.chapters?.length ?? 0
  if (n > 0) tiles.push({ num: String(n), label: L(n === 1 ? 'chaptersLabelOne' : 'chaptersLabel') })
  const notes = summary.notesCount ?? 0
  if (notes > 0) tiles.push({ num: String(notes), label: L(notes === 1 ? 'notesLabelOne' : 'notesLabel') })
  const prayed = summary.prayer?.prayedForCount ?? 0
  if (prayed > 0) tiles.push({ num: String(prayed), label: L(prayed === 1 ? 'cardPrayedForOne' : 'cardPrayedFor') })
  const apps = summary.applicationsTotal ?? 0
  if (apps > 0) tiles.push({ num: String(apps), label: L(apps === 1 ? 'applicationsLabelOne' : 'applicationsLabel').replace(/\n/g, ' ') })

  // Os 7 dias: cumprido, marcado e não cumprido, ou fora da meta.
  const days = dayLabels && daysMet.length === 7
    ? { labels: dayLabels, state: daysMet.map((done, i) => (done ? 'done' : week.weeklyDays[i] ? 'missed' : 'off')) }
    : null
  // Minutos de cada passo, para a barra.
  const steps = SUMMARY_STEPS
    .map(k => ({ label: L(`step_${k}`), minutes: Math.round((st[k] ?? 0) / 60) }))
    .filter(x => x.minutes > 0)

  const first = theme ? theme.split('.')[0].trim() : ''
  const readLine = chaptersLabel ? L('cardReadLine', { chapters: chaptersLabel }) : null
  const useTheme = first && first.length <= 90
  const streak = summary.weeksMetStreak?.of > 1 ? L('streakLine', { met: summary.weeksMetStreak.met, of: summary.weeksMetStreak.of }) : null
  return {
    month: `${L('pageTitle')} · ${rangeLabel}`,
    title: useTheme ? `${first}.` : (readLine ?? L('pageTitle')),
    tiles,
    days,
    steps: steps.length > 1 ? steps : [],
    verse: null,
    next: [useTheme ? readLine : null, streak].filter(Boolean),
  }
}
