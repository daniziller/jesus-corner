// POST /api/admin/inbox — a Caixa de entrada do painel: tudo o que espera
// uma resposta e o que já foi resolvido. A lista de espera é a mesma do
// "Precisa de você" da tela Hoje (api/_lib/inboxView.js). Só admin, com MFA.
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '../_lib/adminAuth.js'
import { listAllUsers } from '../_lib/adminUsers.js'
import { averageCaseHours, buildWaiting, buildResolved, buildPastDue, waitingQueries } from '../_lib/inboxView.js'

const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const RESOLVED_LIMIT = 40

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })
  const caller = await requireAdmin(req, res)
  if (!caller) return

  const recent = (query, column) => query.order(column, { ascending: false }).limit(RESOLVED_LIMIT)
  try {
    const [users, pastDue, waiting, resolved] = await Promise.all([
      listAllUsers(),
      supabaseAdmin.from('subscriptions').select('user_id, status, plan, access_type, billing_provider, amount_cents, currency, current_period_end, cancel_at_period_end, created_at, updated_at').eq('access_type', 'recurring').eq('status', 'past_due'),
      Promise.all(waitingQueries(supabaseAdmin)),
      Promise.all([
        recent(supabaseAdmin.from('group_message_reports').select('id, reason, decision, decided_at, created_at, group:reading_groups!group_message_reports_group_id_fkey(name)').eq('status', 'resolved').not('decided_at', 'is', null), 'decided_at'),
        recent(supabaseAdmin.from('admin_reports').select('id, category, created_at, group:reading_groups!admin_reports_group_id_fkey(name)').eq('status', 'resolved'), 'created_at'),
        recent(supabaseAdmin.from('ai_answer_reports').select('id, question, status, reviewed_at, created_at').neq('status', 'pending').not('reviewed_at', 'is', null), 'reviewed_at'),
        recent(supabaseAdmin.from('contact_messages').select('id, name, email, message, created_at, replied_at, admin_reply').not('replied_at', 'is', null), 'replied_at'),
        recent(supabaseAdmin.from('master_alerts').select('id, kind, title, detail, source_id, created_at, updated_at').in('status', ['resolved', 'archived']), 'updated_at'),
      ]),
    ])
    const failed = [pastDue, ...waiting, ...resolved].find(r => r.error)
    if (failed) {
      console.error('admin/inbox query failed:', failed.error.message)
      return res.status(500).json({ error: 'query_failed' })
    }
    const pick = rows => { const [messageReports, adminReports, answerReports, contacts, alerts] = rows.map(r => r.data ?? []); return { users, messageReports, adminReports, answerReports, contacts, alerts } }
    const due = buildPastDue({ users, subscriptions: pastDue.data ?? [] })
    return res.status(200).json({ waiting: buildWaiting(pick(waiting)), pastDue: { total: due.length, rows: due }, resolved: buildResolved(pick(resolved)), avgCaseHours: averageCaseHours(resolved[0].data ?? []) })
  } catch (err) {
    console.error('admin/inbox failed:', err?.message)
    return res.status(500).json({ error: 'server_error' })
  }
}
