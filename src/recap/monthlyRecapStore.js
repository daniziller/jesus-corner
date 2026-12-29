// Retrospectiva do mês (quadro 17b) — "só mostra números que subiram".
//
// O primeiro uso de cada mês deixa uma marca (user_data.monthly_snapshots,
// migration 0045): só quem já usava o app em P recebe a retrospectiva de P,
// uma vez (__shown), no primeiro dia em que abre o app no mês seguinte. Os
// números saem dos registros com data (monthlyRecapMath.js), não da
// diferença entre duas marcas; os totais continuam gravados nela por causa
// das versões instaladas que ainda fazem essa conta.
import { fetchRow, updateRow, withRowLock } from '../backend/userDataStore'
import { computeWeekCapsules } from '../gamification/weeksMath'
import { parseLocalDateKey } from '../utils/dateKey'
import { monthTotals } from './monthlyRecapMath'

export function monthKeyOf(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function prevMonthKey(key) {
  const [y, m] = key.split('-').map(Number)
  return monthKeyOf(new Date(y, m - 2, 1))
}

// Garante o snapshot do mês corrente e devolve a retrospectiva do mês
// anterior, se ela ainda não foi mostrada. `totals` vem do estado já
// carregado do app (ver App.jsx): { chaptersRead, readingSeconds,
// completedBooks: [nomes], completedKeys, chapterReadRows, sessionRows,
// highlights: [...], dailyRoutine, weeklyGoalDays, notes: {...} }.
// Registros que não carregaram vêm null: nada é mostrado agora, e a próxima
// abertura tenta de novo — melhor que um mês de zeros, que só aparece uma vez.
export async function ensureSnapshotAndGetDueRecap(totals, today = new Date()) {
  const key = monthKeyOf(today)
  const prev = prevMonthKey(key)
  return withRowLock(async () => {
    const row = await fetchRow()
    const snaps = { ...(row?.monthly_snapshots ?? {}) }
    const shown = new Set(snaps.__shown ?? [])
    if (!snaps[key]) {
      snaps[key] = {
        chapters: totals.chaptersRead,
        seconds: totals.readingSeconds,
        books: totals.completedBooks,
        takenAt: today.toISOString(),
      }
      await updateRow({ monthly_snapshots: snaps })
    }

    const base = snaps[prev]
    if (!base || shown.has(prev) || !totals.chapterReadRows || !totals.sessionRows) return null
    const month = monthTotals({ monthKey: prev, chapterReadRows: totals.chapterReadRows, sessionRows: totals.sessionRows, dailyRoutine: totals.dailyRoutine, completedKeys: totals.completedKeys })
    const [py, pm] = prev.split('-').map(Number)
    const monthStart = new Date(py, pm - 1, 1)
    const monthEnd = new Date(py, pm, 0, 23, 59, 59)
    const inMonth = iso => { const d = new Date(iso); return d >= monthStart && d <= monthEnd }

    // Semanas da meta cujo domingo cai dentro do mês, cada uma com a meta
    // que valia nela (a mesma conta das telas de progresso): mudar a meta
    // depois não muda as semanas que já passaram.
    const weeks = computeWeekCapsules(totals.dailyRoutine ?? {}, row?.weekly_goal_history ?? [], totals.weeklyGoalDays, null, monthEnd, 12)
      .filter(w => { const end = parseLocalDateKey(w.mondayKey); end.setDate(end.getDate() + 6); return end >= monthStart && end <= monthEnd })
    const highlightsInMonth = (totals.highlights ?? []).filter(h => !h.hidden && h.createdAt && inMonth(h.createdAt))
    // "O versículo que você mais voltou": o versículo marcado mais vezes no
    // mês; em empate, o mais recente.
    const counts = new Map()
    for (const h of highlightsInMonth) {
      for (const v of h.verses ?? []) {
        const k = `${h.book}|${h.bookEn ?? ''}|${h.chapter}|${v}`
        const e = counts.get(k) ?? { n: 0, last: '' }
        e.n += 1; if (h.createdAt > e.last) e.last = h.createdAt
        counts.set(k, e)
      }
    }
    let topVerse = null
    for (const [k, e] of counts) {
      if (!topVerse || e.n > topVerse.n || (e.n === topVerse.n && e.last > topVerse.last)) {
        const [book, bookEn, chapter, verse] = k.split('|')
        topVerse = { book, bookEn: bookEn || null, chapter: Number(chapter), verse: Number(verse), n: e.n, last: e.last }
      }
    }

    // As frases do dia escritas no mês (application:{data}, ver
    // applicationPhraseStore.js). application:pinned não é um dia, fica de
    // fora.
    const notes = totals.notes ?? {}
    let applicationsWritten = 0
    for (const key of Object.keys(notes)) {
      if (!key.startsWith('application:') || key === 'application:pinned') continue
      const dateStr = key.slice('application:'.length)
      const d = new Date(`${dateStr}T00:00:00`)
      if (d >= monthStart && d <= monthEnd) applicationsWritten++
    }

    return {
      month: prev,
      chapters: month.chapters,
      seconds: month.seconds,
      weeksMet: weeks.filter(w => w.met).length,
      weeksTotal: weeks.length,
      highlights: highlightsInMonth.length,
      applicationsWritten,
      booksFinished: month.booksFinished,
      topVerse,
    }
  })
}

export async function markRecapShown(monthKey) {
  return withRowLock(async () => {
    const row = await fetchRow()
    const snaps = { ...(row?.monthly_snapshots ?? {}) }
    const shown = new Set(snaps.__shown ?? [])
    shown.add(monthKey)
    snaps.__shown = [...shown]
    await updateRow({ monthly_snapshots: snaps })
  })
}
