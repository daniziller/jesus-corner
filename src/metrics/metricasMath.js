// metricasMath.js — o que a página "Minhas métricas" diz (redesenho de
// 2027-01-01, para combinar com o Hoje). As contas vêm de metricsSummary.js,
// sessionDurationMath.js e weeksMath.js; aqui só se escolhem as palavras e o
// que aparece. Puro, sem React nem stores — scripts/test-metricas.mjs.
//
// Duas regras, as mesmas do Hoje: um número que não existe não aparece (nada
// de "—"), e nenhuma semana que passou é tratada como falha.
import { timeLabel } from '../hoje/hojeMath.js'
import { shownMinutes } from './sessionDurationMath.js'
import { recentWeeksMet } from '../gamification/weeksMath.js'
import { formatInt, monthName } from '../gamification/format.js'
import { WEEKDAY_FULL } from '../routine/weeklyDaysMath.js'
import { parseLocalDateKey } from '../utils/dateKey.js'
import { tr, trN } from '../i18n/tr.js'

const tx = (lang, key, vars) => tr(lang, `metrics.${key}`, vars)
const txN = (lang, base, n, vars) => trN(lang, `metrics.${base}`, n, { n: formatInt(n, lang), ...vars })

// Na ordem do dia, como no resto do app.
export const METRIC_STEPS = ['prayer', 'reading', 'study', 'reflection']

// "Você passou 1h20 com Deus nesta semana." e as partes que somam esse tempo
// (só os passos com pelo menos um minuto). Sem tempo nenhum, um convite.
export function timeCard({ totals, period = 'all', lang = 'pt' }) {
  const minutes = shownMinutes(totals)
  if (minutes === 0) return { empty: true, title: tx(lang, period === 'all' ? 'timeNone' : 'timeNonePeriod'), sub: tx(lang, 'timeNoneSub'), parts: [] }
  const parts = METRIC_STEPS
    .map(key => ({ key, label: tx(lang, `step_${key}`), minutes: Math.round(Math.max(0, totals[key] ?? 0) / 60) }))
    .filter(p => p.minutes > 0)
    .map(p => ({ ...p, value: timeLabel(p.minutes * 60, lang) }))
  return { empty: false, title: tx(lang, `time_${period}`, { time: timeLabel(minutes * 60, lang) }), sub: '', parts }
}

// O cartão das semanas: o total que só cresce, quantas das últimas doze
// bateram a meta e uma barra por semana. `kind` da barra: 'met', 'partial'
// (leu, mas menos dias do que a meta), 'rest' (sem leitura), 'current' e
// 'before' (antes de a pessoa começar). `level` (0 a 1) é a altura.
export function weeksCard({ weeks, capsules, dailyRoutine, goalHistory, weeklyGoalDays, today = new Date(), lang = 'pt' }) {
  const current = capsules[capsules.length - 1]
  const { met, of } = recentWeeksMet(dailyRoutine, goalHistory, weeklyGoalDays, today, capsules.length)
  const line = weeks === 0 ? txN(lang, 'weeksHow', current.goal)
    : of >= 2 && met > 0 ? txN(lang, 'weeksRecent', met, { of }) : ''
  return {
    title: weeks === 0 ? tx(lang, 'weeksNone') : txN(lang, 'weeksMet', weeks),
    line,
    // Nenhuma semana com leitura ainda: as barras ficam só como lugares.
    started: capsules.some(w => w.daysMet > 0),
    from: monthName(parseLocalDateKey(capsules[0].mondayKey), lang),
    now: txN(lang, 'weekNow', current.goal, { done: current.daysMet }),
    bars: capsules.map(w => ({
      key: w.mondayKey,
      kind: w.isCurrent ? 'current' : w.beforeStart ? 'before' : w.met ? 'met' : w.daysMet > 0 ? 'partial' : 'rest',
      level: Math.min(1, w.daysMet / w.goal),
    })),
  }
}

// Os dias (YYYY-MM-DD) em que a pessoa leu no período: o passo de leitura do
// dia ou o relógio de leitura, para contar também quem lê fora do plano.
export function readingDaysBetween({ sessionRows = [], dailyRoutine = {}, sinceDate = null, untilDate = null }) {
  const within = day => /^\d{4}-\d{2}-\d{2}$/.test(day ?? '') && (!sinceDate || day >= sinceDate) && (!untilDate || day <= untilDate)
  const days = new Set()
  for (const day in dailyRoutine ?? {}) if (dailyRoutine[day]?.reading && within(day)) days.add(day)
  for (const r of sessionRows ?? []) if (r.passo === 'reading' && r.segundos > 0 && within(r.data)) days.add(r.data)
  return [...days].sort()
}

// O dia da semana em que a pessoa mais lê (segunda=0). Só quando um dia
// ganha de verdade: com uma leitura em cada dia, ou empate, não há o que dizer.
export function favoriteWeekday(days) {
  const counts = new Array(7).fill(0)
  for (const day of days) counts[(parseLocalDateKey(day).getDay() + 6) % 7]++
  const max = Math.max(...counts)
  return max >= 2 && counts.filter(c => c === max).length === 1 ? counts.indexOf(max) : null
}

// "6h às 7h" · "6–7 AM" · "11 PM–12 AM".
export function hourSpan(hour, lang = 'pt') {
  if (hour == null) return ''
  const next = (hour + 1) % 24
  if (lang !== 'en') return `${hour}h às ${next}h`
  const half = h => (h < 12 ? 'AM' : 'PM')
  const num = h => h % 12 || 12
  return half(hour) === half(next) ? `${num(hour)}–${num(next)} ${half(hour)}` : `${num(hour)} ${half(hour)}–${num(next)} ${half(next)}`
}

// "Seu jeito de ler": de nenhum a seis quadros { key, value, label }. Num
// período com data, entram também os capítulos e os dias de leitura dele; "Tudo"
// não repete os capítulos, que já estão no cartão da Bíblia.
export function habitTiles({ period = 'all', chapters = 0, readingDays = [], avgSeconds = 0, hour = null, reflections = 0, lang = 'pt' }) {
  const weekday = favoriteWeekday(readingDays)
  const avgMinutes = Math.round(avgSeconds / 60)
  const name = weekday == null ? '' : WEEKDAY_FULL[lang === 'en' ? 'en' : 'pt'][weekday]
  return [
    period !== 'all' && chapters > 0 && { key: 'chapters', value: formatInt(chapters, lang), label: txN(lang, 'tileChapters', chapters) },
    period !== 'all' && readingDays.length > 0 && { key: 'days', value: formatInt(readingDays.length, lang), label: txN(lang, 'tileDays', readingDays.length) },
    hour != null && { key: 'hour', value: hourSpan(hour, lang), label: tx(lang, 'tileHour') },
    avgMinutes > 0 && { key: 'avg', value: timeLabel(avgMinutes * 60, lang), label: tx(lang, 'tileAvg') },
    weekday != null && { key: 'weekday', value: name.charAt(0).toUpperCase() + name.slice(1), label: tx(lang, 'tileWeekday') },
    reflections > 0 && { key: 'reflections', value: formatInt(reflections, lang), label: txN(lang, 'tileReflections', reflections) },
  ].filter(Boolean)
}

// "No seu ritmo, você termina a Bíblia em abril de 2028." Com meta (ou com a
// do grupo) a data é a combinada; em "Minha ordem", a do plano.
export function finishLine({ projection, hasGoal = false, hasPlanBooks = false, lang = 'pt' }) {
  if (!projection?.finishDateLabel || !(projection.chaptersRemaining > 0)) return ''
  const key = projection.byGoal || hasGoal ? 'finishGoal' : hasPlanBooks ? 'projectionTextPlan' : 'projectionText'
  return tx(lang, key, { date: projection.finishDateLabel })
}
