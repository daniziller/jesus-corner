// returnView.js — "Quem continua voltando" (api/admin/returning.js): das
// pessoas que criaram a conta nas últimas semanas, quantas usaram o app em
// cada semana depois do cadastro. "Usou" = marcou um capítulo ou teve tempo
// contado em oração, leitura ou reflexão. Só contas, sem I/O — testado em
// scripts/test-admin-areas.mjs.
import { accountStatus } from './recentActivity.js'

const DAY_MS = 86400000, WEEK_MS = 7 * DAY_MS
export const RETURN_WEEKS = 8
// Contas criadas nas últimas 12 semanas entram na conta.
export const RETURN_WINDOW_WEEKS = 12

export function buildReturning({ users = [], subscriptions = [], trials = [], sessions = [], chapters = [], now = new Date() }) {
  const nowMs = now.getTime()
  const subByUser = new Map(subscriptions.map(s => [s.user_id, s])), trialByUser = new Map(trials.map(t => [t.user_id, t]))
  const recent = users.filter(u => u.created_at && nowMs - new Date(u.created_at).getTime() < RETURN_WINDOW_WEEKS * WEEK_MS)
  const createdAt = new Map(recent.map(u => [u.id, new Date(u.created_at).getTime()]))

  // Por pessoa: o último uso dentro de cada semana depois do cadastro.
  const used = new Map()
  for (const row of [...sessions, ...chapters]) {
    const start = createdAt.get(row.user_id), at = new Date(row.created_at).getTime()
    if (start == null || !(at >= start)) continue
    const week = Math.floor((at - start) / WEEK_MS)
    const weeks = used.get(row.user_id) ?? used.set(row.user_id, new Map()).get(row.user_id)
    if (at > (weeks.get(week) ?? 0)) weeks.set(week, at)
  }

  const weeks = []
  for (let week = 1; week <= RETURN_WEEKS; week++) {
    // Só conta quem já teve a semana inteira para voltar.
    const eligible = recent.filter(u => nowMs - createdAt.get(u.id) >= (week + 1) * WEEK_MS)
    const rows = eligible.filter(u => used.get(u.id)?.has(week)).map(u => ({
      userId: u.id, name: u.user_metadata?.name ?? null, email: u.email ?? null,
      at: new Date(used.get(u.id).get(week)).toISOString(), status: accountStatus(subByUser.get(u.id), trialByUser.get(u.id), nowMs),
    })).sort((a, b) => (a.at < b.at ? 1 : -1))
    weeks.push({ week, eligible: eligible.length, pct: eligible.length ? Math.round((rows.length / eligible.length) * 100) : null, list: { total: rows.length, rows: rows.slice(0, 200) } })
  }
  return { generatedAt: now.toISOString(), accounts: recent.length, weeks }
}
