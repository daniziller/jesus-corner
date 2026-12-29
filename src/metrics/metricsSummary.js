// Peças puras (sem I/O) que faltavam pra montar 30b/30c em cima do que já
// existe: sessionDurationMath.js (tempo por passo), readingProjection.js
// (capítulos/projeção) e metricsBlocks.js (progresso por bloco). Separadas
// daqui pra poder testar com `node` puro — ver
// scripts/test-metrics-summary.mjs.
import { mondayOf } from '../routine/routineStreak.js'
import { planReadOf } from '../plan/dayReadingMath.js'

const DAY_MS = 24 * 60 * 60 * 1000

function isoDate(d) {
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// 'all' | 'year' | '30d' | 'week' → data de corte (string YYYY-MM-DD,
// comparável direto com a coluna `data` de session_seconds/chapters_read)
// ou `null` pra "sem corte" (desde o começo). `from` é o dia de referência
// (default agora), só existe pra dar pra testar com uma data fixa. 'week'
// (pedido dela, 2026-09-12) usa a MESMA segunda-feira que o resto do app
// (mondayOf, stepDaysMath.js/HomeScreen.jsx) — "Esta semana" aqui é a
// mesma semana de lá. 'custom' não entra aqui — tem início E fim, ver
// periodRange abaixo.
export function periodSinceDate(period, from = new Date()) {
  if (period === 'week') return isoDate(mondayOf(from))
  if (period === '30d') return isoDate(new Date(from.getTime() - 29 * DAY_MS))
  if (period === 'year') return `${from.getFullYear()}-01-01`
  return null
}

// { sinceDate, untilDate } — generaliza periodSinceDate pro caso 'custom'
// (pedido dela, 2026-09-12: "filtro de data de início e fim"), onde
// existem OS DOIS limites, não só um início aberto até agora. Pros demais
// períodos, untilDate sempre null (sem teto — vai até agora), mesmo
// comportamento de sempre. customFrom/customTo (strings YYYY-MM-DD, do
// par de <input type="date">) só são usados quando period === 'custom';
// um dos dois vazio vira null (filtro só de início, ou só de fim).
export function periodRange(period, customFrom, customTo, from = new Date()) {
  if (period === 'custom') return { sinceDate: customFrom || null, untilDate: customTo || null }
  return { sinceDate: periodSinceDate(period, from), untilDate: null }
}

// Hora do dia (0–23, fuso local de quem lê o dado) que mais aparece nas
// linhas de UM passo — "horário que você mais lê" (30b). Usa `created_at`
// (timestamp real do insert), não `data` (só o dia) — é a única coluna com
// granularidade de hora em session_seconds. Como oração/reflexão gravam no
// FIM da sessão (finishPrayer/finishReflection) e leitura grava em lotes
// enquanto lê, o resultado é "hora em que você tende a estar nesse passo",
// não exatamente "hora que você começa" — aproximação aceitável pro que a
// tela pede. `null` quando não há linhas suficientes (a UI esconde a
// linha).
export function mostCommonHour(rows, passo, sinceDate = null, untilDate = null) {
  const filtered = rows.filter(r => r.passo === passo && r.created_at && (!sinceDate || r.data >= sinceDate) && (!untilDate || r.data <= untilDate))
  if (filtered.length === 0) return null
  const counts = new Array(24).fill(0)
  for (const r of filtered) counts[new Date(r.created_at).getHours()]++
  let bestHour = 0
  for (let h = 1; h < 24; h++) if (counts[h] > counts[bestHour]) bestHour = h
  return counts[bestHour] > 0 ? bestHour : null
}

// "6h–7h" — janela de 1h a partir da hora mais comum. `hour` pode ser null
// (sem dado ainda), devolve null junto.
export function hourRangeLabel(hour) {
  if (hour == null) return null
  return `${hour}h–${(hour + 1) % 24}h`
}

// Os capítulos que a pessoa LEU de fato no período, sem repetir: os que o
// plano registrou em cada dia (daily_routine[dia].planRead — é o único
// lugar onde uma releitura fica com a data) mais os do registro de leitura
// (chapters_read) que não vieram da marcação em lote. "Já li Gênesis
// inteiro" (origem 'manual') é informar o que foi lido antes: não é leitura
// deste período, e somava 50 capítulos numa semana parada. Quem lia antes
// do registro existir vê os primeiros meses mais baixos que o real.
// "Desde o começo" nunca usa esta função (usa countChaptersRead, sobre os
// capítulos marcados) — ver MetricsScreen.jsx.
//
// Sem limite nenhum, vale tudo o que tem data. `dayOf` diz o dia de um
// instante: no aparelho, o fuso dele; no servidor, o do Brasil.
export function chaptersReadBetween({ chapterReadRows = [], dailyRoutine = {}, sinceDate = null, untilDate = null, dayOf = iso => isoDate(new Date(iso)) }) {
  const within = day => !!day && (!sinceDate || day >= sinceDate) && (!untilDate || day <= untilDate)
  const found = new Map()
  const add = (book, capitulo) => { const key = `${book}:${capitulo}`; if (!found.has(key)) found.set(key, { book, capitulo }) }
  for (const day of Object.keys(dailyRoutine ?? {}).sort()) {
    if (!within(day)) continue
    for (const key of planReadOf(dailyRoutine[day])) { const i = key.lastIndexOf(':'); add(key.slice(0, i), Number(key.slice(i + 1))) }
  }
  for (const row of chapterReadRows ?? []) {
    if (row?.origem === 'manual' || !row?.created_at || !within(dayOf(row.created_at))) continue
    add(row.livro, Number(row.capitulo))
  }
  return [...found.values()]
}

// Dias com o passo de reflexão concluído no período, a partir do mapa
// daily_routine (data → {reflection: true, ...}, ver dailyRoutineStore.js).
// Proxy honesto pra "quantas vezes você refletiu" ("34 respostas" no
// mockup) — o app não guarda uma linha por pergunta/resposta, só se o dia
// foi concluído ou não.
export function reflectionDaysInPeriod(dailyRoutine, sinceDate, untilDate = null) {
  return Object.entries(dailyRoutine || {}).filter(
    ([date, day]) => day?.reflection && (!sinceDate || date >= sinceDate) && (!untilDate || date <= untilDate)
  ).length
}

// {h, m} (m sempre com 2 dígitos) — base tanto do hero "9 h 05 min" quanto
// dos cartões compactos "2h05". A montagem do texto final (com "h"/"min"
// no idioma certo) fica na tela, via i18n — este módulo só faz a conta.
export function splitHoursMinutes(totalSeconds) {
  const totalMin = Math.round(totalSeconds / 60)
  return { h: Math.floor(totalMin / 60), m: String(totalMin % 60).padStart(2, '0') }
}
