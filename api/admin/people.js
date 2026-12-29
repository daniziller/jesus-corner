// POST /api/admin/people — a área "Pessoas" do painel: todas as contas, a
// situação de cada uma e o último uso. Busca e filtros são feitos na tela,
// sobre esta mesma lista (o número de cada filtro é o tamanho dela). As
// contas estão em api/_lib/peopleView.js. Só admin, com MFA (a agência não
// passa por aqui).
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '../_lib/adminAuth.js'
import { listAllUsers } from '../_lib/adminUsers.js'
import { fetchAllPaged } from '../_lib/paged.js'
import { brazilDayStart } from '../_lib/activityView.js'
import { buildPeople, LOG_DAYS } from '../_lib/peopleView.js'

const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })
  const caller = await requireAdmin(req, res)
  if (!caller) return

  const now = new Date()
  const sinceIso = new Date(brazilDayStart(now.getTime()) - (LOG_DAYS - 1) * 86400000).toISOString()
  try {
    const [users, subs, events, trials, origins, sessions, chapters] = await Promise.all([
      listAllUsers(),
      fetchAllPaged(supabaseAdmin, 'subscriptions', 'user_id, status, plan, access_type, billing_provider, amount_cents, currency, current_period_end, cancel_at_period_end', { order: ['user_id'] }),
      fetchAllPaged(supabaseAdmin, 'billing_events', 'id, user_id, kind', { apply: q => q.in('kind', ['new', 'cancel', 'refund']), order: ['id'] }),
      fetchAllPaged(supabaseAdmin, 'premium_trials', 'user_id, ends_at', { order: ['user_id'] }),
      fetchAllPaged(supabaseAdmin, 'account_origin', 'user_id, signup_platform, last_platform, last_seen_at', { order: ['user_id'] }),
      fetchAllPaged(supabaseAdmin, 'session_seconds', 'id, user_id, passo, segundos, created_at', { apply: q => q.gte('created_at', sinceIso) }),
      fetchAllPaged(supabaseAdmin, 'chapters_read', 'id, user_id, livro, capitulo, created_at', { apply: q => q.gte('created_at', sinceIso) }),
    ])
    const failed = [subs, events, trials, sessions, chapters].find(r => r.error)
    if (failed) {
      console.error('admin/people query failed:', failed.error.message)
      return res.status(500).json({ error: 'query_failed' })
    }
    if (origins.error) console.error('admin/people origin query failed:', origins.error.message)
    return res.status(200).json(buildPeople({
      users, subscriptions: subs.data, events: events.data, trials: trials.data, origins: origins.data ?? [], sessions: sessions.data, chapters: chapters.data, now,
    }))
  } catch (err) {
    console.error('admin/people failed:', err?.message)
    return res.status(500).json({ error: 'server_error' })
  }
}
