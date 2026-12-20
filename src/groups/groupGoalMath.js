// Meta de leitura do grupo (migration 0117) — a parte pura, sem sessão nem
// React. O moderador define o que o grupo lê (a Bíblia inteira, o Antigo ou
// o Novo Testamento, ou livros escolhidos) e de quando a quando; cada membro
// escolhe em "Ajustar meu plano" se lê sozinho ou com o grupo. Lendo com o
// grupo, o plano dele passa a ser "Minha ordem" com os livros da meta (os
// dias e o ritmo continuam dele) e o app compara o que ele já leu com o
// cronograma do grupo: quanto o grupo deveria ter lido até hoje, se a
// leitura fosse distribuída por igual entre o início e a data final.
//
// Datas como 'AAAA-MM-DD' no fuso do aparelho (goalDateKey/parseGoalDateKey
// de readingGoalMath.js). Capítulos lidos como 'Livro:capítulo', a chave do
// completedSet.
import { canonicalBookOrder } from '../reading/bibleOrderMath.js'
import { computeGoal, goalDateKey, parseGoalDateKey, formatGoalDate, readingDaysUntil } from '../plan/readingGoalMath.js'
import { tr, trN } from '../i18n/tr.js'
import { bookNameFor } from '../utils/progress.js'

export const GROUP_GOAL_SCOPES = ['bible', 'ot', 'nt', 'books']
const OT_COUNT = 39
// Mesmos limites da função set_group_reading_goal (0117).
export const GROUP_GOAL_MAX_DAYS = 3660
export const GROUP_GOAL_MAX_BACKDATE_DAYS = 366

const DAY_MS = 86400000
function startOfDay(date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  return d
}
// Dias corridos entre duas datas (meia-noite a meia-noite; aguenta horário
// de verão por arredondar).
function daysBetween(a, b) {
  return Math.round((startOfDay(b) - startOfDay(a)) / DAY_MS)
}

// A linha do banco vira { scope, books, startKey, endKey, setBy } — ou null
// se não for uma meta válida.
export function goalFromRow(row) {
  if (!row || !GROUP_GOAL_SCOPES.includes(row.scope)) return null
  const startKey = typeof row.starts_on === 'string' ? row.starts_on.slice(0, 10) : null
  const endKey = typeof row.ends_on === 'string' ? row.ends_on.slice(0, 10) : null
  if (!parseGoalDateKey(startKey) || !parseGoalDateKey(endKey) || endKey <= startKey) return null
  return { groupId: row.group_id ?? null, scope: row.scope, books: Array.isArray(row.books) ? row.books : [], startKey, endKey, setBy: row.set_by ?? null }
}

// Os livros da meta, na ordem da Bíblia. Livros desconhecidos saem.
export function groupGoalBooks(goal) {
  const all = canonicalBookOrder('ot_first')
  if (!goal) return []
  if (goal.scope === 'bible') return [...all]
  if (goal.scope === 'ot') return all.slice(0, OT_COUNT)
  if (goal.scope === 'nt') return all.slice(OT_COUNT)
  const chosen = new Set(goal.books ?? [])
  return all.filter(b => chosen.has(b))
}

export function chaptersIn(books, chapterCounts) {
  return books.reduce((sum, b) => sum + (chapterCounts[b] ?? 0), 0)
}

export function chaptersReadIn(books, completedSet, chapterCounts) {
  let done = 0
  for (const b of books) {
    const n = chapterCounts[b] ?? 0
    for (let ch = 1; ch <= n; ch++) if (completedSet.has(`${b}:${ch}`)) done++
  }
  return done
}

// Onde a pessoa está em relação ao cronograma do grupo.
//   status 'upcoming' — a meta ainda não começou;
//          'done'     — já leu tudo o que a meta pede;
//          'ended'    — a data final passou e ainda falta ler;
//          'behind'   — leu menos do que deveria ter lido até ontem
//                       (`chaptersBehind`, `daysBehind` em dias de leitura);
//          'onTrack'  — em dia (ou adiantada: `chaptersAhead`, e
//                       `daysAhead` em dias de leitura além de hoje).
//
// O cronograma é o do grupo (mesmos livros, mesmas datas) distribuído pelos
// dias de leitura DA PESSOA (`weeklyDays`, segunda=0): quem lê só segunda,
// quarta e sexta não aparece atrasada na terça. Sem dias marcados (ou sem
// `weeklyDays`), vale todo dia. Conta até ONTEM: o dia de hoje ainda está
// em aberto, então ninguém amanhece "atrasada" por não ter lido ainda.
//
// `joinedKey` ('AAAA-MM-DD'): o dia em que a pessoa entrou no grupo. Quem
// entra com o desafio já andando conta a partir da entrada (a leitura toda
// distribuída da entrada até a data final), em vez de já chegar atrasada.
const EVERY_DAY = [true, true, true, true, true, true, true]
// De quando conta o cronograma de UMA pessoa: o início do desafio ou, se
// ela entrou depois, o dia da entrada (nunca depois da data final).
export function groupCountFrom(goal, joinedKey = null) {
  const start = parseGoalDateKey(goal?.startKey)
  const end = parseGoalDateKey(goal?.endKey)
  const joined = parseGoalDateKey(typeof joinedKey === 'string' ? joinedKey.slice(0, 10) : null)
  if (!start || !end || !joined || joined <= start) return start
  return joined > end ? end : joined
}
// A data de entrada (timestamp do banco) como dia no fuso do aparelho.
export function joinedDateKey(joinedAt) {
  if (!joinedAt) return null
  const d = new Date(joinedAt)
  return Number.isNaN(d.getTime()) ? null : goalDateKey(d)
}
export function groupSchedule({ goal, completedSet, chapterCounts, weeklyDays = null, today = new Date(), joinedKey = null }) {
  const books = groupGoalBooks(goal)
  const total = chaptersIn(books, chapterCounts)
  const done = Math.min(total, chaptersReadIn(books, completedSet, chapterCounts))
  const start = parseGoalDateKey(goal?.startKey)
  const end = parseGoalDateKey(goal?.endKey)
  if (!start || !end || total === 0) return null
  const from = groupCountFrom(goal, joinedKey)
  let days = Array.isArray(weeklyDays) && weeklyDays.some(Boolean) ? weeklyDays : EVERY_DAY
  // Dias marcados que não caem nenhuma vez no período (meta curta): todo dia.
  if (readingDaysUntil(end, days, from) === 0) days = EVERY_DAY
  const totalDays = readingDaysUntil(end, days, from)
  const now = startOfDay(today)
  const yesterday = startOfDay(today)
  yesterday.setDate(yesterday.getDate() - 1)
  const until = yesterday > end ? end : yesterday
  const elapsed = until < from ? 0 : readingDaysUntil(until, days, from)
  const expected = Math.min(total, Math.floor((total * elapsed) / totalDays))
  const daysLeft = Math.max(0, daysBetween(today, end))
  const base = { total, done, expected, daysLeft, totalDays, percent: Math.round((done / total) * 100), expectedPercent: Math.round((expected / total) * 100) }
  if (done >= total) return { ...base, status: 'done' }
  if (daysBetween(start, today) < 0) return { ...base, status: 'upcoming', daysToStart: daysBetween(today, start) }
  if (daysBetween(end, today) > 0) return { ...base, status: 'ended', chaptersBehind: total - done }
  if (done < expected) {
    // Em dias de leitura: quantos dias do cronograma o que ela leu cobre,
    // contra os que já passaram.
    const covered = Math.floor((done * totalDays) / total)
    return { ...base, status: 'behind', chaptersBehind: expected - done, daysBehind: Math.max(1, elapsed - covered) }
  }
  // Adiantada: quantos dias de leitura o que ela leu cobre ALÉM de hoje
  // (ler a parte de hoje é estar em dia, não adiantada).
  const elapsedToday = now > end ? totalDays : now < from ? 0 : readingDaysUntil(now, days, from)
  const coveredDays = Math.floor((done * totalDays) / total)
  return { ...base, status: 'onTrack', chaptersAhead: done - expected, daysAhead: Math.max(0, coveredDays - elapsedToday) }
}

// Quanto tempo por dia de leitura a pessoa precisa, nos dias da semana que
// ela escolheu, para terminar os livros da meta até a data final do grupo.
// Reaproveita a conta da meta pessoal (computeGoal). null se a meta já
// acabou ou não tem livros.
export function groupPace({ goal, weeklyDays, completedSet, today = new Date() }) {
  const end = parseGoalDateKey(goal?.endKey)
  const books = groupGoalBooks(goal)
  if (!end || books.length === 0 || daysBetween(today, end) < 0) return null
  // Antes do início, a conta parte do primeiro dia da meta.
  const start = parseGoalDateKey(goal.startKey)
  const from = start && daysBetween(today, start) > 0 ? start : startOfDay(today)
  return computeGoal({ end, weeklyDays, completedSet, books, from })
}

// "Ler com o grupo": o plano da pessoa vira "Minha ordem" com os livros da
// meta, guardando como estava para voltar a "Ler sozinho" — inclusive o
// ponto de partida que ela tinha escolhido (`current.start`), que não vale
// para a leitura do grupo: ela começa do início dos livros do grupo.
export function joinGroupReading({ goal, groupId, current, previous = null }) {
  const books = groupGoalBooks(goal)
  if (books.length === 0) return null
  // Trocando de um grupo para outro, o que vale guardar é o plano de antes
  // do primeiro grupo — não a fila do grupo anterior.
  const saved = previous?.saved ?? { mode: current?.mode ?? 'canonical', customOrder: current?.customOrder ?? null, start: cleanStart(current?.start) }
  return { mode: 'custom', customOrder: books, groupReading: { groupId, saved } }
}

function cleanStart(point) {
  return point && typeof point.book === 'string' && point.chapter >= 1 ? { book: point.book, chapter: point.chapter } : null
}

// "Ler sozinho": o plano volta a ser o de antes, com o ponto de partida de antes.
export function leaveGroupReading(groupReading) {
  const saved = groupReading?.saved
  const mode = ['canonical', 'chronological', 'custom', 'free'].includes(saved?.mode) ? saved.mode : 'canonical'
  return { mode, customOrder: Array.isArray(saved?.customOrder) ? saved.customOrder : null, start: cleanStart(saved?.start), groupReading: null }
}

// Entrando na leitura do grupo, os capítulos dos livros do grupo que a
// pessoa já leu vão para "o que reler" (todos passam pelo texto juntos).
// Guarda QUAIS entraram por causa do grupo (`added`), para saírem de novo
// quando ela deixar o grupo; os que já estavam lá antes não são do grupo.
// Trocando de grupo, os do grupo anterior saem antes.
export function groupRereadOnJoin({ alreadyRead, reread, previous = null }) {
  const base = groupRereadOnLeave(previous, reread)
  const had = new Set(base)
  const added = (alreadyRead ?? []).filter(k => !had.has(k))
  return { reread: [...base, ...added], added }
}

// A "rodada" da meta: o início e os livros. Mudou um dos dois, o "o que
// reler" de quem lê com o grupo precisa ser refeito (groupRereadForGoal).
export function groupGoalStamp(goal) {
  if (!goal) return null
  return `${goal.startKey ?? ''}|${groupGoalBooks(goal).join(',')}`
}

// O "o que reler" de quem lê com o grupo para a meta como ela está agora:
// os capítulos dos livros do grupo marcados na conta e que ainda não
// estão na leitura do grupo (`groupKeys`). Com rodada nova (o progresso do
// grupo zera, 0124) ou livro novo, o plano voltava a pular o que a pessoa
// já tinha lido antes, enquanto o grupo mandava ler de novo.
export function groupRereadForGoal({ goal, completedSet, groupKeys, reread, groupReading, chapterCounts }) {
  const inGroup = new Set(groupKeys ?? [])
  const alreadyRead = []
  for (const book of groupGoalBooks(goal)) {
    const n = chapterCounts?.[book] ?? 0
    for (let ch = 1; ch <= n; ch++) {
      const key = `${book}:${ch}`
      if (completedSet?.has(key) && !inGroup.has(key)) alreadyRead.push(key)
    }
  }
  return groupRereadOnJoin({ alreadyRead, reread, previous: groupReading })
}

// Chaves "Livro:cap" em trechos contínuos por livro, na ordem dada:
// ['Rute:1','Rute:2','Rute:4','Jonas:1'] → Rute 1–2, Rute 4, Jonas 1.
export function keysToRanges(keys) {
  const out = []
  for (const key of keys ?? []) {
    const i = key.lastIndexOf(':')
    const book = key.slice(0, i)
    const ch = Number(key.slice(i + 1))
    if (!book || !(ch >= 1)) continue
    const last = out[out.length - 1]
    if (last && last.book === book && last.chEnd === ch - 1) last.chEnd = ch
    else out.push({ book, chStart: ch, chEnd: ch })
  }
  return out
}

// Deixando o grupo: sai de "o que reler" o que entrou por causa dele.
export function groupRereadOnLeave(groupReading, reread) {
  const added = new Set(Array.isArray(groupReading?.rereadAdded) ? groupReading.rereadAdded : [])
  const list = reread ?? []
  if (added.size === 0) return list
  return list.filter(k => !added.has(k))
}

// Se a meta do grupo mudou (livros diferentes) desde que a pessoa entrou,
// a fila dela precisa acompanhar.
export function groupQueueOutdated(goal, customOrder) {
  const books = groupGoalBooks(goal)
  if (books.length === 0 || !Array.isArray(customOrder)) return false
  return books.length !== customOrder.length || books.some((b, i) => customOrder[i] !== b)
}

// Confere o formulário do moderador antes de enviar (o banco confere de
// novo). Devolve null se estiver tudo certo, ou a chave do erro.
// `keptStartKey`: o início da meta que está sendo editada. Mantido o mesmo
// início, o limite de "no máximo um ano atrás" não vale — senão, depois de
// um ano, dar mais prazo ou pôr um livro exigia mudar o início, o que
// começa uma rodada nova e zera todo mundo (migration 0125).
export function validateGroupGoalForm({ scope, books, startKey, endKey, today = new Date(), keptStartKey = null }) {
  if (!GROUP_GOAL_SCOPES.includes(scope)) return 'scope'
  if (scope === 'books' && (!Array.isArray(books) || books.length === 0)) return 'books'
  const start = parseGoalDateKey(startKey)
  const end = parseGoalDateKey(endKey)
  if (!start || !end) return 'dates'
  if (daysBetween(start, end) <= 0) return 'endBeforeStart'
  if (daysBetween(start, end) > GROUP_GOAL_MAX_DAYS) return 'tooLong'
  if (startKey !== keptStartKey && daysBetween(start, today) > GROUP_GOAL_MAX_BACKDATE_DAYS) return 'startTooOld'
  if (daysBetween(today, end) < 0) return 'endInPast'
  return null
}

// Sugestão inicial do formulário: começa hoje e termina em um ano.
export function defaultGroupGoalForm(today = new Date()) {
  const start = startOfDay(today)
  const end = new Date(start)
  end.setFullYear(end.getFullYear() + 1)
  return { scope: 'bible', books: [], startKey: goalDateKey(start), endKey: goalDateKey(end) }
}

// Capítulos por dia que o grupo precisa ler, contando todos os dias
// corridos da meta — a linha de apoio do formulário e do cartão.
export function groupChaptersPerDay(goal, chapterCounts) {
  const start = parseGoalDateKey(goal?.startKey)
  const end = parseGoalDateKey(goal?.endKey)
  const total = chaptersIn(groupGoalBooks(goal), chapterCounts)
  if (!start || !end || total === 0) return null
  const days = Math.max(1, daysBetween(start, end))
  return Math.round((total / days) * 10) / 10
}

// ── Textos (o idioma entra por parâmetro) ───────────────────────────────

// "A Bíblia inteira", "O Novo Testamento", "Rute, Jonas e Ester"…
export function groupGoalScopeText(goal, lang = 'pt') {
  if (!goal) return ''
  if (goal.scope !== 'books') return tr(lang, `groupGoal.scope_${goal.scope}`)
  const names = groupGoalBooks(goal).map(b => bookNameFor(b, lang))
  if (names.length <= 3) return names.join(', ')
  return tr(lang, 'groupGoal.scopeBooksMany', { first: names.slice(0, 2).join(', '), n: names.length - 2 })
}

export function groupGoalDates(goal, lang = 'pt') {
  const start = parseGoalDateKey(goal?.startKey)
  const end = parseGoalDateKey(goal?.endKey)
  if (!start || !end) return ''
  return tr(lang, 'groupGoal.dates', { start: formatGoalDate(start, lang), end: formatGoalDate(end, lang) })
}

// A linha de onde a pessoa está no cronograma do grupo.
export function groupScheduleLine(schedule, lang = 'pt') {
  if (!schedule) return ''
  switch (schedule.status) {
    case 'done': return tr(lang, 'groupGoal.statusDone')
    case 'upcoming': return trN(lang, 'groupGoal.statusUpcoming', schedule.daysToStart)
    case 'ended': return trN(lang, 'groupGoal.statusEnded', schedule.chaptersBehind)
    case 'behind': return tr(lang, 'groupGoal.statusBehind', {
      days: trN(lang, 'groupGoal.days', schedule.daysBehind),
      chapters: trN(lang, 'groupGoal.chapters', schedule.chaptersBehind),
    })
    default: return schedule.daysAhead > 0
      ? tr(lang, 'groupGoal.statusAheadDays', { days: trN(lang, 'groupGoal.days', schedule.daysAhead) })
      : schedule.chaptersAhead > 0
      ? tr(lang, 'groupGoal.statusAhead', { chapters: trN(lang, 'groupGoal.chapters', schedule.chaptersAhead) })
      : tr(lang, 'groupGoal.statusOnTrack')
  }
}

// O tempo sugerido arredondado para cima no passo do Ajustar (5 min), entre
// os limites dele.
export function roundPaceMinutes(minutes, step = 5, min = 5, max = 120) {
  if (!(minutes > 0)) return null
  return Math.min(max, Math.max(min, Math.ceil(minutes / step) * step))
}

// O aviso do Hoje para quem lê com o grupo e ficou para trás.
export function groupBehindLine(schedule, lang = 'pt') {
  if (schedule?.status !== 'behind') return ''
  return tr(lang, 'groupGoal.homeBehind', { days: trN(lang, 'groupGoal.days', schedule.daysBehind) })
}

// A parte de hoje da leitura do grupo, em capítulos, para o Hoje de quem lê
// com o grupo ("Hoje no grupo: Marcos 3–5 (3 capítulos)."). '' quando hoje
// não é dia de leitura ou a leitura não está em andamento.
//
// `behind`: a pessoa está atrás do cronograma do grupo. Aí "parte de hoje
// feita" não aparece (o aviso de atraso já está na tela e as duas frases
// juntas se contradiziam); só a parte de hoje, se ainda falta.
export function groupTodayLine(plan, lang = 'pt', { behind = false } = {}) {
  if (plan?.status !== 'running' || !plan.today?.isReadingDay) return ''
  const today = plan.days.find(d => d.isToday)
  if (plan.today.finished || !today || today.count === 0) return behind ? '' : tr(lang, 'groupGoal.homeTodayDone')
  return tr(lang, 'groupGoal.homeTodayPart', { ref: groupDayRangesText(today.ranges, lang), chapters: trN(lang, 'groupGoal.chapters', today.count) })
}

// ── A leitura do grupo, independente da de cada um ─────────────────────
// O capítulo em que o grupo está hoje PELO CALENDÁRIO da meta: os capítulos
// distribuídos por igual do início à data final. Não olha o plano nem o
// progresso de ninguém — é o mesmo capítulo para todo o grupo (a sala do
// capítulo, a tela do grupo). `status`: 'upcoming' (a meta ainda não
// começou; mostra o primeiro capítulo), 'running' ou 'ended' (passou da
// data; mostra o último). null sem meta válida.
export function groupGoalTodayChapter(goal, chapterCounts, today = new Date()) {
  const start = parseGoalDateKey(goal?.startKey)
  const end = parseGoalDateKey(goal?.endKey)
  const books = groupGoalBooks(goal)
  const total = chaptersIn(books, chapterCounts)
  if (!start || !end || !(total > 0)) return null
  const totalDays = daysBetween(start, end) + 1
  const elapsed = daysBetween(start, today)
  const status = elapsed < 0 ? 'upcoming' : elapsed >= totalDays ? 'ended' : 'running'
  const day = Math.min(totalDays - 1, Math.max(0, elapsed))
  let index = Math.min(total - 1, Math.floor((total * day) / totalDays))
  if (status === 'ended') index = total - 1
  let left = index
  for (const book of books) {
    const n = chapterCounts[book] ?? 0
    if (left < n) return { status, book, chapter: left + 1, index, total }
    left -= n
  }
  return null
}

// O que a tela do grupo diz sobre a leitura do grupo e a da pessoa:
//   'none'     o grupo não tem meta
//   'mine'     a pessoa escolheu ler com este grupo (é a leitura diária dela)
//   'ask'      há meta e ela ainda não respondeu: pergunta
//   'separate' ela preferiu deixar separado (o plano dela não muda)
// Entrar num grupo, ou criar um, nunca muda o plano de ninguém sozinho.
export function groupReadingRelation({ goal, readingWithThisGroup = false, keptSeparate = false }) {
  if (!goal) return 'none'
  if (readingWithThisGroup) return 'mine'
  return keptSeparate ? 'separate' : 'ask'
}

// ── O progresso próprio da leitura do grupo ─────────────────────────────
// Dos capítulos lidos agora, os que contam para a leitura de um grupo: os
// dos livros dela, enquanto ela não terminou. Capítulo que a pessoa já
// tinha lido antes e leu de novo conta — a leitura do grupo começa do zero
// para todos.
export function keysForGroupGoal(doneKeys, goal, today = new Date()) {
  const end = parseGoalDateKey(goal?.endKey)
  if (!end || daysBetween(end, today) > 0) return []
  const books = new Set(groupGoalBooks(goal))
  return (doneKeys ?? []).filter(k => books.has(String(k).slice(0, String(k).lastIndexOf(':'))))
}

// "12 de 85 capítulos (14%)": o quanto da leitura do grupo a pessoa já leu.
export function groupOwnProgress(goal, progressSet, chapterCounts) {
  const books = groupGoalBooks(goal)
  const total = chaptersIn(books, chapterCounts)
  if (!(total > 0)) return null
  const done = Math.min(total, chaptersReadIn(books, progressSet ?? new Set(), chapterCounts))
  return { done, total, percent: Math.round((done / total) * 100) }
}

// ── O que ler em cada dia ───────────────────────────────────────────────
// A meta do grupo repartida pelos dias de leitura DA PESSOA: o que ainda
// falta para ela (capítulos da meta que não leu, na ordem da Bíblia)
// dividido pelos dias da semana que ela escolheu, de hoje (ou do início da
// meta) até a data final. `completedSet` é o progresso PRÓPRIO da leitura
// do grupo (0121), não a marcação pessoal: quem já leu a Bíblia antes
// começa do zero como todo mundo. `weeklyDays` (segunda=0) são os dias do plano
// dela, se lê com o grupo, ou os dias que escolheu só para a leitura do
// grupo, se mantém separado. Quem atrasa não acumula tudo num dia: a conta
// é refeita com o que falta e os dias que restam.
//
// `doneAtDayStart`: quantos capítulos da meta ela tinha lido quando o dia
// começou (guardado no aparelho). Sem isso, ler a parte de hoje faria a
// conta repartir de novo e "hoje" nunca acabaria.
//
// Devolve null sem meta válida; senão { status, total, done, remaining,
// readingDays, perDay, everyDayFallback, endKey, today, days }:
//   status 'done' | 'ended' | 'upcoming' | 'running';
//   today  { isReadingDay, count, readToday, finished } (a parte de hoje);
//   days   [{ dateKey, isToday, count, ranges: [{ book, from, to }] }] —
//          só os dias com capítulo (e hoje, se for dia de leitura).
export function groupDailyPlan({ goal, completedSet, chapterCounts, weeklyDays = null, today = new Date(), doneAtDayStart = null }) {
  const start = parseGoalDateKey(goal?.startKey)
  const end = parseGoalDateKey(goal?.endKey)
  const books = groupGoalBooks(goal)
  const total = chaptersIn(books, chapterCounts)
  if (!start || !end || !(total > 0)) return null
  const unread = []
  for (const book of books) {
    const n = chapterCounts[book] ?? 0
    for (let ch = 1; ch <= n; ch++) if (!completedSet?.has(`${book}:${ch}`)) unread.push({ book, chapter: ch })
  }
  const remaining = unread.length
  const done = total - remaining
  const base = { total, done, remaining, readingDays: 0, perDay: 0, everyDayFallback: false, endKey: goal.endKey, today: { isReadingDay: false, count: 0, readToday: 0, finished: false }, days: [] }
  if (remaining === 0) return { ...base, status: 'done' }
  const now = startOfDay(today)
  if (daysBetween(end, now) > 0) return { ...base, status: 'ended' }
  const upcoming = daysBetween(start, now) < 0
  const from = upcoming ? start : now

  let marked = Array.isArray(weeklyDays) && weeklyDays.some(Boolean) ? weeklyDays : EVERY_DAY
  const datesFor = days => {
    const out = []
    const span = daysBetween(from, end)
    for (let i = 0; i <= span; i++) {
      const d = new Date(from)
      d.setDate(d.getDate() + i)
      if (days[(d.getDay() + 6) % 7]) out.push(d)
    }
    return out
  }
  let dates = datesFor(marked)
  // Dias marcados que não caem mais até o fim da meta: vale todo dia.
  const everyDayFallback = dates.length === 0
  if (everyDayFallback) { marked = EVERY_DAY; dates = datesFor(marked) }
  const n = dates.length

  // A parte de hoje é fixada pelo que faltava quando o dia começou.
  const todayIsReadingDay = !upcoming && daysBetween(dates[0], now) === 0
  const readToday = todayIsReadingDay && Number.isFinite(doneAtDayStart) ? Math.min(done, Math.max(0, done - doneAtDayStart)) : 0
  const share = (amount, slots, i) => Math.ceil((amount * (i + 1)) / slots) - Math.ceil((amount * i) / slots)
  const counts = []
  if (todayIsReadingDay) {
    const todayShare = n === 1 ? remaining + readToday : share(remaining + readToday, n, 0)
    const todayCount = Math.min(remaining, Math.max(0, todayShare - readToday))
    counts.push(todayCount)
    const rest = remaining - todayCount
    for (let i = 0; i < n - 1; i++) counts.push(share(rest, n - 1, i))
  } else {
    for (let i = 0; i < n; i++) counts.push(share(remaining, n, i))
  }

  let cursor = 0
  const days = []
  dates.forEach((date, i) => {
    const count = counts[i]
    const isToday = todayIsReadingDay && i === 0
    if (count === 0 && !isToday) return
    const ranges = []
    for (const { book, chapter } of unread.slice(cursor, cursor + count)) {
      const last = ranges[ranges.length - 1]
      if (last && last.book === book && last.to === chapter - 1) last.to = chapter
      else ranges.push({ book, from: chapter, to: chapter })
    }
    cursor += count
    days.push({ dateKey: goalDateKey(date), isToday, count, ranges })
  })
  return {
    ...base, status: upcoming ? 'upcoming' : 'running', readingDays: n, perDay: remaining / n, everyDayFallback, days,
    today: { isReadingDay: todayIsReadingDay, count: todayIsReadingDay ? counts[0] : 0, readToday, finished: todayIsReadingDay && counts[0] === 0 },
  }
}

// "Marcos 3–5, João 1": os trechos de um dia.
export function groupDayRangesText(ranges, lang = 'pt') {
  return (ranges ?? []).map(r => `${bookNameFor(r.book, lang)} ${r.from}${r.to > r.from ? `–${r.to}` : ''}`).join(', ')
}

// "Hoje", "Amanhã" ou "seg., 22 de dez.".
export function groupDayLabel(dateKey, lang = 'pt', today = new Date()) {
  const date = parseGoalDateKey(dateKey)
  if (!date) return ''
  const diff = daysBetween(today, date)
  if (diff === 0) return tr(lang, 'groupGoal.dailyToday')
  if (diff === 1) return tr(lang, 'groupGoal.dailyTomorrow')
  return date.toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', { weekday: 'short', day: 'numeric', month: 'short' })
}

// A linha-resumo: quanto falta, em quantos dias de leitura e o ritmo.
export function groupDailySummary(plan, lang = 'pt') {
  if (!plan) return ''
  if (plan.status === 'done') return tr(lang, 'groupGoal.statusDone')
  const chapters = trN(lang, 'groupGoal.chapters', plan.remaining)
  const date = formatGoalDate(parseGoalDateKey(plan.endKey), lang)
  if (plan.status === 'ended') return tr(lang, 'groupGoal.dailyEnded', { chapters, date })
  const rounded = Math.round(plan.perDay * 10) / 10
  const pace = (rounded < 1 ? 1 : rounded).toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR')
  return tr(lang, plan.perDay < 1 ? 'groupGoal.dailySummarySlow' : 'groupGoal.dailySummary', { chapters, days: trN(lang, 'groupGoal.readingDays', plan.readingDays), date, n: pace })
}

// ── O painel do moderador ───────────────────────────────────────────────
// O moderador vê, de quem escolheu "Ler com o grupo", quantos capítulos da
// meta já leu (get_group_goal_progress, migration 0119). Ele não conhece os
// dias de leitura de cada um, então o esperado aqui é por dias corridos:
// a leitura distribuída por igual do início à data final, contada até
// ontem. De quem não segue a meta não vem número nenhum. Quem entrou no
// grupo depois do início (`joinedKey`) conta da entrada até a data final.
// `weeklyDays` (seg..dom): os dias em que a pessoa lê a leitura do grupo —
// a mesma conta da tela dela (groupSchedule), para o painel não chamar de
// atrasado quem lê só aos domingos e está em dia. Sem os dias, todo dia.
export function groupGoalExpected(goal, total, today = new Date(), joinedKey = null, weeklyDays = null) {
  const start = groupCountFrom(goal, joinedKey)
  const end = parseGoalDateKey(goal?.endKey)
  if (!start || !end || !(total > 0)) return 0
  if (Array.isArray(weeklyDays) && weeklyDays.length === 7 && weeklyDays.some(Boolean) && readingDaysUntil(end, weeklyDays, start) > 0) {
    const totalReading = readingDaysUntil(end, weeklyDays, start)
    const yesterday = startOfDay(today)
    yesterday.setDate(yesterday.getDate() - 1)
    const until = yesterday > end ? end : yesterday
    const elapsedReading = until < start ? 0 : readingDaysUntil(until, weeklyDays, start)
    return Math.min(total, Math.floor((total * elapsedReading) / totalReading))
  }
  const totalDays = daysBetween(start, end) + 1
  const elapsed = Math.min(totalDays, Math.max(0, daysBetween(start, today)))
  return Math.min(total, Math.floor((total * elapsed) / totalDays))
}

// `rows`: [{ userId, name, isMe, following, chaptersDone, joinedKey?, readingDays? }]. Devolve cada
// membro com o status ('done' | 'onTrack' | 'behind' | 'upcoming' |
// 'notFollowing') e as listas do painel. Quem segue vem primeiro, de quem
// leu mais para quem leu menos.
export function groupGoalPanel({ goal, rows, chapterCounts, today = new Date() }) {
  const total = chaptersIn(groupGoalBooks(goal), chapterCounts)
  const expected = groupGoalExpected(goal, total, today)
  const start = parseGoalDateKey(goal?.startKey)
  const notStarted = !!start && daysBetween(start, today) < 0
  const members = (rows ?? []).map(r => {
    if (!r.following) return { ...r, status: 'notFollowing', done: null, percent: null }
    const done = Math.min(total, Math.max(0, r.chaptersDone ?? 0))
    // O esperado é de cada um: quem entrou depois conta da entrada.
    const mine = r.joinedKey || r.readingDays ? groupGoalExpected(goal, total, today, r.joinedKey ?? null, r.readingDays ?? null) : expected
    const status = total > 0 && done >= total ? 'done' : notStarted ? 'upcoming' : done < mine ? 'behind' : 'onTrack'
    return { ...r, status, done, percent: total > 0 ? Math.round((done / total) * 100) : 0 }
  })
  members.sort((a, b) => (b.following - a.following) || ((b.done ?? 0) - (a.done ?? 0)) || String(a.name ?? '').localeCompare(String(b.name ?? '')))
  const following = members.filter(m => m.following)
  return {
    total, expected, members,
    onTrack: following.filter(m => m.status !== 'behind'),
    // Nunca a própria pessoa: não faz sentido "escrever para" si.
    behind: following.filter(m => m.status === 'behind' && !m.isMe),
    notFollowing: members.filter(m => !m.following),
  }
}
