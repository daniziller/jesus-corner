// periodMath.js — o período das abas Campanhas e Marketing do painel
// (2026-12-23): os atalhos de sempre (7, 30, 90 dias, desde o começo),
// "Este mês" e datas escolhidas (de… até…). Regra pura, usada pela tela
// (PeriodPicker) e pelos servidores (api/admin/campaigns.js e marketing.js).
// Dias são chaves 'AAAA-MM-DD' no horário de Brasília; o período inclui o
// primeiro e o último dia.

export const MAX_RANGE_DAYS = 366
export const FIRST_DAY = '2024-01-01' // antes disso o app não existia

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
export function isDayKey(s) {
  if (typeof s !== 'string' || !DAY_RE.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}
export function addDays(dayKey, n) {
  const d = new Date(`${dayKey}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
// Quantos dias há de `from` até `to`, contando os dois.
export function countDays(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1
}

// O que há de errado nas datas escolhidas (null = está tudo certo).
// 'missing' | 'order' | 'future' | 'tooOld' | 'tooLong'
export function rangeError(from, to, todayKey) {
  if (!isDayKey(from) || !isDayKey(to)) return 'missing'
  if (from > to) return 'order'
  if (from > todayKey) return 'future'
  if (from < FIRST_DAY) return 'tooOld'
  if (countDays(from, to > todayKey ? todayKey : to) > MAX_RANGE_DAYS) return 'tooLong'
  return null
}

// O pedido que chega ao servidor → o período de fato.
// raw: { days } | { period: 'month' } | { from, to }
// presets: os atalhos aceitos (0 = desde o começo). Pedido inválido cai no
// `fallback` (dias), sem erro: o painel nunca fica sem números.
// Devolve { kind: 'days'|'all'|'month'|'range', since, until, days }:
// since/until null = sem limite; days = quantos dias (null em 'all').
export function resolvePeriod(raw, todayKey, { presets = [7, 30, 90, 0], fallback = 30 } = {}) {
  const lastDays = n => ({ kind: 'days', since: addDays(todayKey, -(n - 1)), until: todayKey, days: n })
  const r = raw ?? {}
  if (r.period === 'month') {
    const since = `${todayKey.slice(0, 8)}01`
    return { kind: 'month', since, until: todayKey, days: countDays(since, todayKey) }
  }
  if (r.from != null || r.to != null) {
    if (rangeError(r.from, r.to, todayKey)) return lastDays(fallback)
    const until = r.to > todayKey ? todayKey : r.to
    return { kind: 'range', since: r.from, until, days: countDays(r.from, until) }
  }
  const n = Number(r.days)
  if (presets.includes(n)) return n === 0 ? { kind: 'all', since: null, until: null, days: null } : lastDays(n)
  return lastDays(fallback)
}

// A escolha da tela → o corpo do pedido. sel: { days } | { month: true } | { from, to }
export function periodBody(sel) {
  if (sel?.month) return { period: 'month' }
  if (sel?.from || sel?.to) return { from: sel.from, to: sel.to }
  return { days: sel?.days ?? 30 }
}

// Nome curto do período para arquivos de planilha: '30d', 'tudo', 'mes-2026-12',
// '2026-12-01_2026-12-15'.
export function periodFileTag(period) {
  if (!period) return 'periodo'
  if (period.kind === 'all') return 'tudo'
  if (period.kind === 'month') return `mes-${period.since.slice(0, 7)}`
  if (period.kind === 'range') return `${period.since}_${period.until}`
  return `${period.days}d`
}
