// inboxView.js — tudo o que espera uma resposta do admin, montado num lugar
// só: a tela Hoje ("Precisa de você") e a Caixa de entrada mostram a mesma
// lista. Contas puras, sem I/O — testado em scripts/test-admin-hoje.mjs e
// scripts/test-admin-areas.mjs.
import { accountStatus } from './recentActivity.js'

const at = r => new Date(r.at ?? 0).getTime()

export function buildWaiting({ users = [], messageReports = [], adminReports = [], answerReports = [], contacts = [], alerts = [] }) {
  const idByEmail = emailIndex(users)
  return [
    ...messageReports.map(r => ({ type: 'case', caseKind: 'message_report', id: r.id, at: r.created_at, groupName: r.group?.name ?? '', reason: r.reason ?? null })),
    ...adminReports.map(r => ({ type: 'case', caseKind: 'admin_report', id: r.id, at: r.created_at, groupName: r.group?.name ?? '', category: r.category ?? null })),
    ...answerReports.map(answerItem),
    ...contacts.map(c => contactItem(c, idByEmail)),
    // A denúncia já entra acima, pelo próprio caso.
    ...alerts.filter(a => a.kind !== 'denuncia').map(alertItem),
  ].sort((a, b) => at(a) - at(b))
}

// O que já foi resolvido, do mais recente para o mais antigo.
export function buildResolved({ users = [], messageReports = [], adminReports = [], answerReports = [], contacts = [], alerts = [], limit = 60 }) {
  const idByEmail = emailIndex(users)
  return [
    ...messageReports.map(r => ({ type: 'case', caseKind: 'message_report', id: r.id, at: r.decided_at ?? r.created_at, groupName: r.group?.name ?? '', reason: r.reason ?? null, decision: r.decision ?? null })),
    // admin_reports não guarda quando foi decidido: vale a data do pedido.
    ...adminReports.map(r => ({ type: 'case', caseKind: 'admin_report', id: r.id, at: r.created_at, groupName: r.group?.name ?? '', category: r.category ?? null })),
    ...answerReports.map(r => ({ ...answerItem(r), at: r.reviewed_at ?? r.created_at, answerStatus: r.status })),
    ...contacts.map(c => ({ ...contactItem(c, idByEmail), at: c.replied_at, reply: c.admin_reply ?? '' })),
    ...alerts.filter(a => a.kind !== 'denuncia').map(a => ({ ...alertItem(a), at: a.updated_at ?? a.created_at })),
  ].map(r => ({ ...r, resolved: true })).sort((a, b) => at(b) - at(a)).slice(0, limit)
}

// Quanto tempo, em média, as últimas denúncias levaram para ser decididas,
// em horas (no mínimo 1). null sem nenhuma decidida.
export function averageCaseHours(messageReports = []) {
  const hours = messageReports.filter(r => r.decided_at).map(r => (new Date(r.decided_at) - new Date(r.created_at)) / 3600000)
  return hours.length ? Math.max(1, Math.round(hours.reduce((a, b) => a + b, 0) / hours.length)) : null
}

// Assinaturas com o pagamento recusado; a que está mais perto de perder o
// acesso vem antes.
export function buildPastDue({ users = [], subscriptions = [], trials = [], now = new Date() }) {
  const byId = new Map(users.map(u => [u.id, u])), trialOf = new Map(trials.map(t => [t.user_id, t]))
  return subscriptions.filter(s => s.access_type === 'recurring' && s.status === 'past_due').map(s => ({
    userId: s.user_id, name: byId.get(s.user_id)?.user_metadata?.name ?? null, email: byId.get(s.user_id)?.email ?? null,
    status: accountStatus(s, trialOf.get(s.user_id), now.getTime()),
    at: s.created_at ?? s.updated_at ?? null, plan: s.plan ?? null, store: s.billing_provider ?? null,
    amountCents: s.amount_cents ?? null, currency: s.currency ?? null,
    canceling: !!s.cancel_at_period_end, periodEnd: s.current_period_end ?? null,
  })).sort((a, b) => (a.periodEnd ?? '').localeCompare(b.periodEnd ?? ''))
}

const emailIndex = users => new Map(users.filter(u => u.email).map(u => [u.email.toLowerCase(), u.id]))
const answerItem = r => ({ type: 'answer', id: r.id, at: r.created_at, question: r.question ?? '' })
const contactItem = (c, idByEmail) => ({ type: 'contact', id: c.id, at: c.created_at, name: c.name ?? null, email: c.email ?? null, message: c.message ?? '', userId: c.email ? idByEmail.get(c.email.toLowerCase()) ?? null : null })
const alertItem = a => ({ type: 'alert', alertKind: a.kind, id: a.id, at: a.created_at, title: a.title, detail: a.detail, sourceId: a.source_id ?? null })

// As buscas que montam a lista de espera (as mesmas para as duas telas).
export function waitingQueries(db) {
  return [
    db.from('group_message_reports').select('id, reason, created_at, group:reading_groups!group_message_reports_group_id_fkey(name)').eq('status', 'escalated').order('created_at', { ascending: true }),
    db.from('admin_reports').select('id, category, created_at, group:reading_groups!admin_reports_group_id_fkey(name)').eq('status', 'pending').order('created_at', { ascending: true }),
    db.from('ai_answer_reports').select('id, question, created_at').eq('status', 'pending').order('created_at', { ascending: true }),
    db.from('contact_messages').select('id, name, email, message, created_at').is('replied_at', null).order('created_at', { ascending: true }).limit(200),
    db.from('master_alerts').select('id, kind, title, detail, source_id, created_at').eq('status', 'open').order('created_at', { ascending: true }),
  ]
}
