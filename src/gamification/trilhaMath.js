// trilhaMath.js — a conta da Trilha na montanha (src/data/trilha.js): pontos,
// em que parada a pessoa está, quando chegou a cada uma e o estado dos 48
// desafios. Pura, sem I/O; testes em scripts/test-trilha.mjs.
//
// Tudo sai das mesmas fontes datadas da gamificação (loadGamificationStats
// em evaluate.js) filtradas a partir de `startedAt` — o dia em que a
// pessoa entrou na trilha. Nada é gravado além disso: a trilha é sempre
// recalculada, então não existe ponto "perdido" nem contado duas vezes.
//
// A conta é uma linha do tempo: cada coisa feita vira um evento com data e
// pontos; a parada N+1 é alcançada no instante em que o acumulado cruza o
// mínimo dela. Os desafios de uma parada só valem depois que a pessoa
// chega nela — um desafio já cumprido antes (ex.: 50 capítulos quando
// chega ao Bosque com 60) entra no instante da chegada.
//
// Alvos impossíveis: quem já leu quase tudo antes de entrar na trilha não
// tem 750 capítulos novos pra ler. Desafios de capítulos e de livros
// medem o que ainda existia pra ler no dia da partida (o alvo vira o que
// sobrou, e zero sobrou = cumprido na chegada); os de conjuntos
// (Evangelho, cartas de Paulo, NT, Bíblia) valem quando o conjunto está
// completo, não importa quando foi lido.
import { TRILHA_STOPS, TRILHA_LEVELS, TRILHA_POINTS, TRILHA_CHALLENGES, GOSPELS, PAULINE } from '../data/trilha.js'
import { GAMIFICATION_BLOCKS, BIBLE_CHAPTERS, BIBLE_BOOKS_TOTAL } from '../data/gamificationBlocks.js'
import { dateKey, parseLocalDateKey } from '../utils/dateKey.js'
import { isDayGoalMet, mondayOf } from '../routine/routineStreak.js'
import { computeMetWeeks } from './weeksMath.js'
import { dayKeyToIso, bookCompletionDates } from './familiesMath.js'

const NT_BOOKS = GAMIFICATION_BLOCKS.filter(b => b.testamento === 'nt').flatMap(b => b.livros.map(l => l.nome))
const ALL_BOOKS = GAMIFICATION_BLOCKS.flatMap(b => b.livros.map(l => l.nome))

function addDaysKey(key, n) {
  const d = parseLocalDateKey(key)
  return dateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n))
}

const byAt = (a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)

// Primeiro dia (ISO) em que `keys` (dias ordenados, sem repetição) chega a
// `n` dias seguidos.
function streakReachedKey(keys, n) {
  let run = 0
  let prev = null
  for (const k of keys) {
    run = prev && addDaysKey(prev, 1) === k ? run + 1 : 1
    prev = k
    if (run >= n) return k
  }
  return null
}

// Sequência atual: termina hoje, ou ontem (hoje ainda pode ser feito).
function currentStreak(keySet, todayKey) {
  let k = keySet.has(todayKey) ? todayKey : addDaysKey(todayKey, -1)
  let n = 0
  while (keySet.has(k)) { n++; k = addDaysKey(k, -1) }
  return n
}

// Primeiro dia (chave) em que alguma semana (segunda a domingo) junta `n`
// dias de `keys`.
function weekReachedKey(keys, n) {
  const count = new Map()
  for (const k of keys) {
    const w = dateKey(mondayOf(parseLocalDateKey(k)))
    const c = (count.get(w) ?? 0) + 1
    count.set(w, c)
    if (c >= n) return k
  }
  return null
}

function thisWeekCount(keys, todayKey) {
  const w = dateKey(mondayOf(parseLocalDateKey(todayKey)))
  return keys.filter(k => dateKey(mondayOf(parseLocalDateKey(k))) === w).length
}

// Semanas seguidas na meta: `weeks` são as semanas cumpridas desde a
// partida, mais antiga primeiro ({ mondayKey, metOnKey }).
function goalStreakReachedKey(weeks, n) {
  let run = 0
  let prev = null
  for (const w of weeks) {
    run = prev && addDaysKey(prev, 7) === w.mondayKey ? run + 1 : 1
    prev = w.mondayKey
    if (run >= n) return w.metOnKey
  }
  return null
}

function currentGoalStreak(weeks, todayKey) {
  if (weeks.length === 0) return 0
  const thisMonday = dateKey(mondayOf(parseLocalDateKey(todayKey)))
  const last = weeks[weeks.length - 1].mondayKey
  if (last !== thisMonday && last !== addDaysKey(thisMonday, -7)) return 0
  let n = 1
  for (let i = weeks.length - 1; i > 0; i--) {
    if (addDaysKey(weeks[i - 1].mondayKey, 7) === weeks[i].mondayKey) n++
    else break
  }
  return n
}

// stats = { progress, completedSet, chapterRows, sessionRows, intentionRows,
//           myRequestIds, dailyRoutine, goalHistory, weeklyGoalDays }
export function computeTrilha({ startedAt, stats, now = new Date() }) {
  const startIso = new Date(startedAt).toISOString()
  const startKey = dateKey(new Date(startedAt))
  const nowIso = now.toISOString()
  const todayKey = dateKey(now)
  const clamp = iso => (iso < startIso ? startIso : iso > nowIso ? nowIso : iso)
  const dayIso = key => clamp(dayKeyToIso(key))
  const inRangeKey = key => key >= startKey && key <= todayKey
  const { progress, completedSet, chapterRows, sessionRows, intentionRows, myRequestIds, dailyRoutine, goalHistory, weeklyGoalDays } = stats

  // ── Capítulos lidos pela primeira vez desde a partida ──
  const chapterTimes = []
  for (const r of chapterRows ?? []) {
    if (!r?.livro || !r?.capitulo || !r?.created_at) continue
    const iso = new Date(r.created_at).toISOString()
    if (iso < startIso || iso > nowIso) continue
    if (completedSet?.has(`${r.livro}:${r.capitulo}`)) chapterTimes.push(iso)
  }
  chapterTimes.sort()
  const chaptersAtStart = Math.max(0, (progress?.capitulosLidos ?? 0) - chapterTimes.length)
  const unreadAtStart = BIBLE_CHAPTERS - chaptersAtStart

  // ── Sessões (minutos com Deus) ──
  const sessions = []
  for (const r of sessionRows ?? []) {
    if (!r || !(r.segundos > 0)) continue
    const key = r.data ?? (r.created_at ? dateKey(new Date(r.created_at)) : null)
    if (!key) continue
    const raw = r.created_at ? new Date(r.created_at).toISOString() : dayKeyToIso(key)
    if (raw < startIso || key > todayKey) continue
    sessions.push({ at: clamp(raw), key, secs: r.segundos, passo: r.passo })
  }
  sessions.sort(byAt)
  const sessionEv = []
  const minuteTimes = []
  const daySecs = new Map()
  let totalSecs = 0
  for (const s of sessions) {
    const before = daySecs.get(s.key) ?? 0
    const after = before + s.secs
    daySecs.set(s.key, after)
    const cap = TRILHA_POINTS.minutesPerDayCap
    const pts = (Math.min(cap, Math.floor(after / 60)) - Math.min(cap, Math.floor(before / 60))) * TRILHA_POINTS.minute
    if (pts > 0) sessionEv.push({ at: s.at, pts, src: 'minutes', n: pts / TRILHA_POINTS.minute })
    totalSecs += s.secs
    minuteTimes.push({ at: s.at, total: totalSecs })
  }

  // ── Pedidos de outras pessoas ──
  const prayerTimes = []
  for (const r of intentionRows ?? []) {
    if (!r?.prayer_request_id || myRequestIds?.has(r.prayer_request_id) || !r.prayed_date) continue
    if (inRangeKey(r.prayed_date)) prayerTimes.push(dayIso(r.prayed_date))
  }
  prayerTimes.sort()

  // ── Dias do plano (leitura) e dias de oração ──
  const readingDays = []
  const prayerDaySet = new Set()
  for (const key in dailyRoutine ?? {}) {
    if (!inRangeKey(key)) continue
    const day = dailyRoutine[key]
    if (isDayGoalMet(day)) readingDays.push(key)
    if (day?.prayer) prayerDaySet.add(key)
  }
  for (const s of sessions) if (s.passo === 'prayer') prayerDaySet.add(s.key)
  readingDays.sort()
  const prayerDays = [...prayerDaySet].sort()

  // ── Semanas na meta e livros ──
  const metWeeks = computeMetWeeks(dailyRoutine, goalHistory, weeklyGoalDays, now).filter(w => w.metOnKey >= startKey)
  const completionDates = progress ? bookCompletionDates(progress, chapterRows) : {}
  const completos = new Set(progress?.completos ?? [])
  const journeyBooks = []
  let booksAtStart = 0
  for (const nome of completos) {
    const iso = completionDates[nome]
    if (iso && iso >= startIso && iso <= nowIso) journeyBooks.push(iso)
    else booksAtStart++
  }
  journeyBooks.sort()
  const booksAvailable = BIBLE_BOOKS_TOTAL - booksAtStart

  const setDoneAt = books => {
    let max = startIso
    for (const nome of books) {
      if (!completos.has(nome)) return null
      const iso = completionDates[nome]
      if (iso && iso > max) max = iso
    }
    return clamp(max)
  }
  const setChapters = books => books.reduce((acc, nome) => {
    const p = progress?.porLivro?.[nome]
    return p ? { lidos: acc.lidos + p.lidos, total: acc.total + p.total } : acc
  }, { lidos: 0, total: 0 })

  // Quando cada desafio foi cumprido (ISO, ou null) e o progresso de agora.
  function evaluate(ch) {
    const { kind, n } = ch
    switch (kind) {
      case 'chapters': {
        const target = Math.min(n, unreadAtStart)
        return { metAt: target <= 0 ? startIso : chapterTimes[target - 1] ?? null, current: Math.min(chapterTimes.length, target), target: Math.max(target, 0) }
      }
      case 'minutes': {
        const hit = minuteTimes.find(m => m.total >= n * 60)
        return { metAt: hit ? hit.at : null, current: Math.min(n, Math.floor(totalSecs / 60)), target: n }
      }
      case 'prayers':
        return { metAt: prayerTimes[n - 1] ?? null, current: Math.min(n, prayerTimes.length), target: n }
      case 'prayerDays':
        return { metAt: prayerDays[n - 1] ? dayIso(prayerDays[n - 1]) : null, current: Math.min(n, prayerDays.length), target: n }
      case 'planDays':
        return { metAt: readingDays[n - 1] ? dayIso(readingDays[n - 1]) : null, current: Math.min(n, readingDays.length), target: n }
      case 'readStreak': {
        const k = streakReachedKey(readingDays, n)
        return { metAt: k ? dayIso(k) : null, current: Math.min(n, currentStreak(new Set(readingDays), todayKey)), target: n }
      }
      case 'weekRead': {
        const k = weekReachedKey(readingDays, n)
        return { metAt: k ? dayIso(k) : null, current: Math.min(n, thisWeekCount(readingDays, todayKey)), target: n }
      }
      case 'weekPray': {
        const k = weekReachedKey(prayerDays, n)
        return { metAt: k ? dayIso(k) : null, current: Math.min(n, thisWeekCount(prayerDays, todayKey)), target: n }
      }
      case 'goalStreak': {
        const k = goalStreakReachedKey(metWeeks, n)
        return { metAt: k ? dayIso(k) : null, current: Math.min(n, currentGoalStreak(metWeeks, todayKey)), target: n }
      }
      case 'goalWeeks':
        return { metAt: metWeeks[n - 1] ? dayIso(metWeeks[n - 1].metOnKey) : null, current: Math.min(n, metWeeks.length), target: n }
      case 'books': {
        const target = Math.min(n, booksAvailable)
        return { metAt: target <= 0 ? startIso : journeyBooks[target - 1] ?? null, current: Math.min(journeyBooks.length, target), target: Math.max(target, 0) }
      }
      case 'gospel': {
        const done = GOSPELS.map(setDoneAt1).filter(Boolean).sort()
        const best = GOSPELS.map(nome => progress?.porLivro?.[nome]).filter(Boolean).sort((a, b) => b.lidos / b.total - a.lidos / a.total)[0]
        return { metAt: done[0] ?? null, current: best?.lidos ?? 0, target: best?.total ?? 1 }
      }
      case 'pauline': {
        const c = setChapters(PAULINE)
        return { metAt: setDoneAt(PAULINE), current: c.lidos, target: c.total }
      }
      case 'nt': {
        const c = setChapters(NT_BOOKS)
        return { metAt: setDoneAt(NT_BOOKS), current: c.lidos, target: c.total }
      }
      case 'bible': {
        const c = setChapters(ALL_BOOKS)
        return { metAt: setDoneAt(ALL_BOOKS), current: c.lidos, target: c.total }
      }
      default:
        return { metAt: null, current: 0, target: n }
    }
  }
  function setDoneAt1(nome) { return setDoneAt([nome]) }

  const evaluated = new Map(TRILHA_CHALLENGES.flat().map(ch => [ch.id, evaluate(ch)]))

  // ── Linha do tempo ──
  const base = [
    ...chapterTimes.map(at => ({ at, pts: TRILHA_POINTS.chapter, src: 'chapters', n: 1 })),
    ...sessionEv,
    ...prayerTimes.map(at => ({ at, pts: TRILHA_POINTS.prayer, src: 'prayers', n: 1 })),
    ...readingDays.map(k => ({ at: dayIso(k), pts: TRILHA_POINTS.planDay, src: 'planDay', n: 1 })),
  ]
  const reachedAt = [startIso]
  const awards = new Map() // id → { at, pts }
  let level = 1
  for (let L = 1; L <= TRILHA_LEVELS; L++) {
    const arrived = reachedAt[L - 1]
    for (const ch of TRILHA_CHALLENGES[L - 1]) {
      const m = evaluated.get(ch.id).metAt
      if (m) awards.set(ch.id, { at: m > arrived ? m : arrived, pts: ch.pts })
    }
    if (L === TRILHA_LEVELS) break
    const events = [...base, ...[...awards.values()].map(a => ({ at: a.at, pts: a.pts }))].sort(byAt)
    let cum = 0
    let hit = null
    for (const e of events) {
      cum += e.pts
      if (cum >= TRILHA_STOPS[L].min) { hit = e.at; break }
    }
    if (!hit) break
    reachedAt.push(hit > arrived ? hit : arrived)
    level = L + 1
  }

  const awardList = [...awards.entries()].map(([id, a]) => ({ ...a, id, src: 'challenge' }))
  const points = base.reduce((s, e) => s + e.pts, 0) + awardList.reduce((s, a) => s + a.pts, 0)
  const levelMin = TRILHA_STOPS[level - 1].min
  const nextMin = level < TRILHA_LEVELS ? TRILHA_STOPS[level].min : null
  const progressInLevel = nextMin == null ? 1 : Math.max(0, Math.min(1, (points - levelMin) / (nextMin - levelMin)))

  // Pontos de hoje, por origem.
  const isToday = at => dateKey(new Date(at)) === todayKey
  const today = { points: 0, chapters: 0, minutes: 0, prayers: 0, planDay: 0, challenges: 0, byPoints: { chapters: 0, minutes: 0, prayers: 0, planDay: 0, challenges: 0 } }
  for (const e of base) {
    if (!isToday(e.at)) continue
    today.points += e.pts
    today[e.src] += e.n
    today.byPoints[e.src] += e.pts
  }
  for (const a of awardList) {
    if (!isToday(a.at)) continue
    today.points += a.pts
    today.challenges += 1
    today.byPoints.challenges += a.pts
  }

  const challenges = TRILHA_CHALLENGES.flat().map(ch => {
    const ev = evaluated.get(ch.id)
    const award = awards.get(ch.id)
    const unlocked = ch.level <= level
    return {
      ...ch, unlocked,
      done: unlocked && !!award,
      doneAt: unlocked && award ? award.at : null,
      current: ev.current, target: ev.target,
    }
  })

  return {
    startedAt: startIso,
    level, points, levelMin, nextMin,
    toNext: nextMin == null ? 0 : Math.max(0, nextMin - points),
    progressInLevel,
    reachedAt,
    today,
    challenges,
    challengesDone: challenges.filter(c => c.done).length,
    totals: { chapters: chapterTimes.length, minutes: Math.floor(totalSecs / 60), prayers: prayerTimes.length, planDays: readingDays.length },
  }
}

// O desafio da parada atual mais perto de ser cumprido (o do Hoje), ou null.
export function nextChallenge(trilha) {
  if (!trilha) return null
  const open = trilha.challenges.filter(c => c.level === trilha.level && !c.done)
  if (open.length === 0) return null
  return [...open].sort((a, b) => (b.current / (b.target || 1)) - (a.current / (a.target || 1)))[0]
}

export function challengesOfLevel(trilha, level) {
  return trilha ? trilha.challenges.filter(c => c.level === level) : []
}

// Posição contínua na trilha (0 = Partida, 11 = Horizonte) — o desenho da
// montanha usa isto.
export function trailPosition(level, progressInLevel) {
  return Math.min(TRILHA_LEVELS - 1, (level - 1) + Math.min(progressInLevel, 0.999))
}
