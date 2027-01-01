// planoGratisMath.js — a aba Meu Plano de quem está no grátis (pedido dela,
// 2026-12-15): o plano de leitura que sai da meta — a leitura de hoje e as
// próximas, dia a dia, pulando os dias da semana sem leitura e as pausas.
// Pura, sem I/O — testes em scripts/test-plano-gratis.mjs.
//
// O plano guiado (oração, perguntas de reflexão, estudos) é do Premium e
// não aparece aqui: ver MeuPlanoScreen.jsx.
import { goalDateKey, parseGoalDateKey, normalizePauses, pauseOn, pauseRangeText } from '../plan/readingGoalMath.js'
import { tr } from '../i18n/tr.js'
import { passageMinutes, unreadPassageMinutes, unreadPassageTitle } from '../plan/readingTimes.js'

const tx = (lang, key, vars) => tr(lang, `planoTx.${key}`, vars)
// Segunda=0 … domingo=6, a convenção de step_days.
const weekdayIdx = date => (date.getDay() + 6) % 7
const startOfDay = date => { const d = new Date(date); d.setHours(0, 0, 0, 0); return d }
const addDays = (date, n) => { const d = new Date(date); d.setDate(d.getDate() + n); return d }
// Até onde a busca por dias de leitura vai (uma pausa não passa disso).
const MAX_SCAN_DAYS = 800

// As próximas leituras, uma por dia de leitura. `sessions`: as sessões de
// leitura que faltam, na ordem do plano ({ title, titleEn, words }).
// `skipToday`: a leitura de hoje já foi feita — a fila começa amanhã.
// Devolve linhas { kind: 'reading', date, dateKey, isToday, session } e,
// quando uma pausa cai no caminho, { kind: 'pause', startKey, endKey }.
export function upcomingReadings({ sessions, weeklyDays, pauses = null, from = new Date(), skipToday = false }) {
  const rows = []
  if (!sessions?.length || !weeklyDays?.some(Boolean)) return rows
  const today = startOfDay(from)
  const clean = normalizePauses(pauses, from)
  const shown = new Set()
  let next = 0
  for (let i = skipToday ? 1 : 0; i < MAX_SCAN_DAYS && next < sessions.length; i++) {
    const day = addDays(today, i)
    const pause = pauseOn(clean, day)
    if (pause) {
      if (!shown.has(pause.startKey)) { shown.add(pause.startKey); rows.push({ kind: 'pause', startKey: pause.startKey, endKey: pause.endKey }) }
      // Pula direto para o último dia da pausa.
      i += Math.round((parseGoalDateKey(pause.endKey) - day) / 86400000)
      continue
    }
    if (!weeklyDays[weekdayIdx(day)]) continue
    rows.push({ kind: 'reading', date: day, dateKey: goalDateKey(day), isToday: i === 0, session: sessions[next++] })
  }
  return rows
}

// "Hoje", "Amanhã" ou "qua., 16 de dez.".
export function planDayLabel(date, lang = 'pt', from = new Date()) {
  const diff = Math.round((startOfDay(date) - startOfDay(from)) / 86400000)
  if (diff === 0) return tx(lang, 'freeDayToday')
  if (diff === 1) return tx(lang, 'freeDayTomorrow')
  const raw = new Date(date).toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', { weekday: 'short', day: 'numeric', month: 'short' })
  return raw.charAt(0).toUpperCase() + raw.slice(1)
}

// Os minutos de um trecho — a conta única de src/plan/readingTimes.js.
export const sessionMinutes = passageMinutes

// As linhas prontas para desenhar: { key, kind, day, title, right }.
// `completedSet`: desconta do tempo os capítulos do trecho já lidos.
export function upcomingRowsText(rows, lang = 'pt', from = new Date(), completedSet = null) {
  return rows.map(r => {
    if (r.kind === 'pause') {
      return { key: `pausa:${r.startKey}`, kind: 'pause', day: tx(lang, 'freePauseRow'), title: pauseRangeText(r, lang, from), right: '' }
    }
    const minutes = unreadPassageMinutes(r.session, completedSet)
    return {
      key: r.dateKey, kind: 'reading', isToday: r.isToday,
      day: planDayLabel(r.date, lang, from),
      title: unreadPassageTitle(r.session, completedSet, lang),
      right: minutes ? `${minutes} min` : '',
    }
  })
}

// A linha de situação do cartão da meta.
//   progress: o que goalProgress devolve (ou null sem meta);
//   pausedUntil: data formatada, se hoje cai numa pausa.
export function goalStatusText({ progress, pausedUntil = '', lang = 'pt' }) {
  if (!progress) return ''
  if (progress.status === 'done') return tx(lang, 'freeGoalDone')
  if (pausedUntil) return tx(lang, 'freeGoalPaused', { date: pausedUntil })
  if (progress.status === 'late') return tx(lang, 'freeGoalLate')
  if (progress.status === 'behind') return tx(lang, progress.daysBehind === 1 ? 'freeGoalBehindOne' : 'freeGoalBehindMany', { n: progress.daysBehind })
  return tx(lang, 'freeGoalOnTrack')
}
