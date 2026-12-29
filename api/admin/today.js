// POST /api/admin/today — a tela "Hoje" do painel: os números do período
// (hoje, 7 ou 30 dias), quem está por trás de cada um, o que espera uma
// resposta e o que aconteceu. As contas estão em api/_lib/todayView.js. Só
// admin, com MFA (a agência não passa por aqui).
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '../_lib/adminAuth.js'
import { listAllUsers } from '../_lib/adminUsers.js'
import { fetchAllPaged } from '../_lib/paged.js'
import { brazilDayStart } from '../_lib/activityView.js'
import { buildToday, TODAY_PERIODS } from '../_lib/todayView.js'

const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })
  const caller = await requireAdmin(req, res)
  if (!caller) return

  const days = TODAY_PERIODS.includes(Number(req.body?.days)) ? Number(req.body.days) : 1
  const now = new Date()
  const sinceIso = new Date(brazilDayStart(now.getTime()) - (days - 1) * 86400000).toISOString()

  try {
    const [users, subs, events, trials, origins, sessions, chapters, msgReports, adminReports, answers, contacts, alerts] = await Promise.all([
      listAllUsers(),
      fetchAllPaged(supabaseAdmin, 'subscriptions', 'user_id, status, plan, access_type, billing_provider, amount_cents, currency, current_period_end, cancel_at_period_end, created_at, updated_at', { order: ['user_id'] }),
      fetchAllPaged(supabaseAdmin, 'billing_events', 'id, user_id, provider, kind, plan, amount_cents, currency, occurred_at', { apply: q => q.in('kind', ['new', 'cancel', 'refund']), order: ['id'] }),
      fetchAllPaged(supabaseAdmin, 'premium_trials', 'user_id, started_at, ends_at', { order: ['user_id'] }),
      fetchAllPaged(supabaseAdmin, 'account_origin', 'user_id, signup_platform, last_platform, last_seen_at', { order: ['user_id'] }),
      fetchAllPaged(supabaseAdmin, 'session_seconds', 'id, user_id, passo, segundos, created_at', { apply: q => q.gte('created_at', sinceIso) }),
      fetchAllPaged(supabaseAdmin, 'chapters_read', 'id, user_id, livro, capitulo, created_at', { apply: q => q.gte('created_at', sinceIso) }),
      // A mesma fila da Moderação (api/admin/moderation.js).
      supabaseAdmin.from('group_message_reports').select('id, reason, created_at, group:reading_groups!group_message_reports_group_id_fkey(name)').eq('status', 'escalated').order('created_at', { ascending: true }),
      supabaseAdmin.from('admin_reports').select('id, category, created_at, group:reading_groups!admin_reports_group_id_fkey(name)').eq('status', 'pending').order('created_at', { ascending: true }),
      supabaseAdmin.from('ai_answer_reports').select('id, question, created_at').eq('status', 'pending').order('created_at', { ascending: true }),
      supabaseAdmin.from('contact_messages').select('id, name, email, message, created_at').is('replied_at', null).order('created_at', { ascending: true }).limit(200),
      supabaseAdmin.from('master_alerts').select('id, kind, title, detail, source_id, created_at').eq('status', 'open').order('created_at', { ascending: true }),
    ])
    const failed = [subs, events, trials, sessions, chapters, msgReports, adminReports, answers, contacts, alerts].find(r => r.error)
    if (failed) {
      console.error('admin/today query failed:', failed.error.message)
      return res.status(500).json({ error: 'query_failed' })
    }
    // Sem a origem da conta o resto continua valendo (só some "agora" e a loja).
    if (origins.error) console.error('admin/today origin query failed:', origins.error.message)
    return res.status(200).json(buildToday({
      users, subscriptions: subs.data, events: events.data, trials: trials.data, origins: origins.data ?? [],
      sessions: sessions.data, chapters: chapters.data,
      messageReports: msgReports.data ?? [], adminReports: adminReports.data ?? [], answerReports: answers.data ?? [],
      contacts: contacts.data ?? [], alerts: alerts.data ?? [], now, days,
    }))
  } catch (err) {
    console.error('admin/today failed:', err?.message)
    return res.status(500).json({ error: 'server_error' })
  }
}
