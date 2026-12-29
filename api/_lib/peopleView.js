// peopleView.js — a área "Pessoas" do painel do admin (api/admin/people.js):
// cada conta uma vez só, com a situação dela e as listas em que aparece
// (assinantes, em teste, paradas…). Só contas, sem I/O — testado em
// scripts/test-admin-areas.mjs.
//
// As regras são as mesmas do resto do painel: situação da conta de
// recentActivity.js; "parada" e último uso de activityView.js.
import { accountStatus, isPaidRow } from './recentActivity.js'
import { buildActivity } from './activityView.js'

const DAY_MS = 86400000
export const NEW_DAYS = 7
// Janela dos registros de leitura e tempo que o endpoint carrega.
export const LOG_DAYS = 14

const later = (a, b) => (!a ? b ?? null : !b ? a : new Date(a) > new Date(b) ? a : b)

export function buildPeople({ users = [], subscriptions = [], events = [], trials = [], origins = [], sessions = [], chapters = [], now = new Date() }) {
  const nowMs = now.getTime()
  const subByUser = new Map(subscriptions.map(s => [s.user_id, s]))
  const trialByUser = new Map(trials.map(t => [t.user_id, t]))
  const originByUser = new Map(origins.map(o => [o.user_id, o]))
  // Já pagou um dia: tem compra ou cancelamento no livro de pagamentos.
  const everPaid = new Set(events.map(e => e.user_id).filter(Boolean))

  const activity = buildActivity({ users, subscriptions, trials, origins, sessions, chapters, now, days: LOG_DAYS, limit: Infinity })
  const usedAt = new Map(activity.active.map(a => [a.userId, a.lastAt]))
  const inactive = new Set(activity.inactive.map(a => a.userId))

  const people = users.map(u => {
    const sub = subByUser.get(u.id), trial = trialByUser.get(u.id), origin = originByUser.get(u.id)
    const status = accountStatus(sub, trial, nowMs)
    const paid = isPaidRow(sub)
    const lists = [
      paid && sub.status === 'active' && 'subscribers',
      paid && sub.status === 'past_due' && 'pastDue',
      paid && sub.cancel_at_period_end && 'canceling',
      !paid && (everPaid.has(u.id) || (sub?.access_type === 'recurring' && sub.status === 'canceled')) && 'left',
      status === 'trial' && 'trials',
      (status === 'gift' || status === 'lifetime') && 'grants',
      u.created_at && nowMs - new Date(u.created_at).getTime() < NEW_DAYS * DAY_MS && 'new',
      inactive.has(u.id) && 'inactive',
    ].filter(Boolean)
    return {
      userId: u.id, name: u.user_metadata?.name ?? null, email: u.email ?? null, createdAt: u.created_at ?? null,
      // O sinal mais recente: abriu o app, leu, ou entrou na conta.
      lastAt: later(later(usedAt.get(u.id), origin?.last_seen_at), u.last_sign_in_at),
      platform: origin?.last_platform ?? origin?.signup_platform ?? null,
      status, lists,
      ...(paid ? { plan: sub.plan ?? null, store: sub.billing_provider ?? null, amountCents: sub.amount_cents ?? null, currency: sub.currency ?? null, periodEnd: sub.current_period_end ?? null } : null),
      ...(status === 'trial' ? { endsAt: trial.ends_at } : status === 'gift' ? { endsAt: sub.current_period_end ?? null } : null),
    }
  }).sort((a, b) => (new Date(b.lastAt ?? 0) - new Date(a.lastAt ?? 0)) || String(a.email).localeCompare(String(b.email)))

  return { generatedAt: now.toISOString(), people }
}
