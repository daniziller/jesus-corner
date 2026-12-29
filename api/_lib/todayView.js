// todayView.js — a tela "Hoje" do painel do admin (api/admin/today.js):
// cada número vem da MESMA lista que ele abre ao ser tocado, então o número
// e a lista nunca se contradizem. Só contas, sem I/O — testado em
// scripts/test-admin-hoje.mjs.
//
// As regras são as que o painel já usava: assinaturas novas, cancelamentos e
// testes de recentActivity.js; quem abriu o app de activityView.js; "agora"
// de liveView.js. "Assinante" = assinatura paga em dia (a mesma conta de
// paidByStore); pagamento recusado tem lista própria.
import { buildRecent, accountStatus } from './recentActivity.js'
import { buildActivity, brazilDayStart } from './activityView.js'
import { ONLINE_WINDOW_MIN } from './liveView.js'

const DAY_MS = 86400000
export const TODAY_PERIODS = [1, 7, 30]
// Quantas linhas cada lista leva para a tela; o total vai à parte.
export const LIST_LIMIT = 200
const EVENTS_LIMIT = 60

const byDateDesc = (a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)
const byDateAsc = (a, b) => -byDateDesc(a, b)

export function monthlyCents(sub) {
  if (sub?.amountCents == null) return null
  return sub.plan === 'annual' ? Math.round(sub.amountCents / 12) : sub.amountCents
}

export function buildToday({
  users = [], subscriptions = [], events = [], trials = [], origins = [], sessions = [], chapters = [],
  messageReports = [], adminReports = [], answerReports = [], contacts = [], alerts = [],
  now = new Date(), days = 1,
}) {
  const nowMs = now.getTime()
  const todayStart = brazilDayStart(nowMs)
  const since = new Date(todayStart - (days - 1) * DAY_MS).getTime()
  const endOfToday = todayStart + DAY_MS
  const inPeriod = row => !!row.at && new Date(row.at).getTime() >= since

  const usersById = new Map(users.map(u => [u.id, u]))
  const subByUser = new Map(subscriptions.map(s => [s.user_id, s]))
  const trialByUser = new Map(trials.map(t => [t.user_id, t]))
  const originByUser = new Map(origins.map(o => [o.user_id, o]))
  // A situação da conta acompanha toda linha: é a etiqueta ao lado do nome.
  const withStatus = row => ({ ...row, status: row.userId ? accountStatus(subByUser.get(row.userId), trialByUser.get(row.userId), nowMs) : null })
  const person = userId => {
    const u = usersById.get(userId)
    return withStatus({ userId, name: u?.user_metadata?.name ?? null, email: u?.email ?? null })
  }

  const recent = buildRecent({ users, subscriptions, events, trials, origins, now, limit: Infinity })
  const activity = buildActivity({ users, subscriptions, trials, origins, sessions, chapters, now, days, limit: Infinity })

  const recurring = subscriptions.filter(s => s.access_type === 'recurring')
  const subRow = s => ({
    ...person(s.user_id), at: s.created_at ?? s.updated_at ?? null, plan: s.plan ?? null, store: s.billing_provider ?? null,
    amountCents: s.amount_cents ?? null, currency: s.currency ?? null,
    canceling: !!s.cancel_at_period_end, periodEnd: s.current_period_end ?? null,
  })
  const subscribers = recurring.filter(s => s.status === 'active').map(subRow).sort(byDateDesc)
  const pastDue = recurring.filter(s => s.status === 'past_due').map(subRow)
    .sort((a, b) => (a.periodEnd ?? '').localeCompare(b.periodEnd ?? ''))
  const revenue = subscribers.filter(s => s.amountCents != null && s.currency)
    .map(s => ({ ...s, monthlyCents: monthlyCents(s) }))
    // Uma moeda de cada vez (nunca comparar reais com dólares), a maior antes.
    .sort((a, b) => a.currency.localeCompare(b.currency) || b.monthlyCents - a.monthlyCents)
  const mrrCents = {}
  // Soma sem arredondar cada linha: 12 anuais de R$ 299,90 dão a conta certa.
  for (const s of revenue) mrrCents[s.currency] = (mrrCents[s.currency] ?? 0) + (s.plan === 'annual' ? s.amountCents / 12 : s.amountCents)
  for (const c of Object.keys(mrrCents)) mrrCents[c] = Math.round(mrrCents[c])

  const newSubs = recent.subscribers.filter(inPeriod).map(withStatus)
  const newAccounts = recent.signups.filter(inPeriod)
  const canceled = recent.cancellations.filter(inPeriod).map(withStatus)
  const canceling = recent.canceling.map(withStatus)
  const inTrial = recent.trials.filter(t => t.state === 'active').map(withStatus)
    .sort((a, b) => (a.endsAt < b.endsAt ? -1 : a.endsAt > b.endsAt ? 1 : 0))
  const opened = activity.active.map(a => ({ ...a, at: a.lastAt }))

  const onlineSince = nowMs - ONLINE_WINDOW_MIN * 60000
  const online = origins
    .filter(o => usersById.has(o.user_id) && o.last_seen_at && new Date(o.last_seen_at).getTime() >= onlineSince)
    .map(o => ({ ...person(o.user_id), at: o.last_seen_at, platform: o.last_platform ?? null }))
    .sort(byDateDesc)

  // ── O que aconteceu ──
  // Quem criou a conta e já começou o teste no mesmo dia vira uma linha só.
  const startedWithAccount = new Set()
  for (const t of recent.trials) {
    const created = usersById.get(t.userId)?.created_at
    if (created && t.at && Math.abs(new Date(t.at) - new Date(created)) < DAY_MS) startedWithAccount.add(t.userId)
  }
  const happened = [
    ...newSubs.map(r => ({ ...r, kind: 'subscribed' })),
    ...canceled.map(r => ({ ...r, kind: r.kind === 'refund' ? 'refunded' : 'canceled' })),
    ...newAccounts.map(r => ({ ...r, kind: startedWithAccount.has(r.userId) ? 'signup_trial' : 'signup' })),
    ...recent.trials.filter(t => inPeriod(t) && !startedWithAccount.has(t.userId)).map(r => ({ ...withStatus(r), kind: 'trial' })),
  ].sort(byDateDesc)

  // ── Precisa de você ── (o que está esperando há mais tempo vem antes)
  const userByEmail = new Map(users.filter(u => u.email).map(u => [u.email.toLowerCase(), u.id]))
  const attention = [
    ...messageReports.map(r => ({ type: 'case', caseKind: 'message_report', id: r.id, at: r.created_at, groupName: r.group?.name ?? '', reason: r.reason ?? null })),
    ...adminReports.map(r => ({ type: 'case', caseKind: 'admin_report', id: r.id, at: r.created_at, groupName: r.group?.name ?? '', category: r.category ?? null })),
    ...answerReports.map(r => ({ type: 'case', caseKind: 'ai_answer', id: r.id, at: r.created_at, question: r.question ?? '' })),
    ...contacts.map(c => ({ type: 'contact', id: c.id, at: c.created_at, name: c.name ?? null, email: c.email ?? null, message: c.message ?? '', userId: c.email ? userByEmail.get(c.email.toLowerCase()) ?? null : null })),
    // A denúncia já entra acima, pelo próprio caso.
    ...alerts.filter(a => a.kind !== 'denuncia').map(a => ({ type: 'alert', alertKind: a.kind, id: a.id, at: a.created_at, title: a.title, detail: a.detail, sourceId: a.source_id ?? null })),
  ].sort(byDateAsc)

  const pack = rows => ({ total: rows.length, rows: rows.slice(0, LIST_LIMIT) })
  return {
    generatedAt: now.toISOString(), days,
    accounts: users.length,
    mrrCents,
    newSubscribers30d: recent.totals.subscribers30d,
    trialsEndingToday: inTrial.filter(t => new Date(t.endsAt).getTime() < endOfToday).length,
    lists: {
      newSubs: pack(newSubs), newAccounts: pack(newAccounts), opened: pack(opened), online: pack(online),
      subscribers: pack(subscribers), revenue: pack(revenue), trials: pack(inTrial),
      pastDue: pack(pastDue), canceled: pack(canceled), canceling: pack(canceling),
    },
    attention,
    events: { total: happened.length, rows: happened.slice(0, EVENTS_LIMIT) },
  }
}
