// POST /api/admin/returning — "Quem continua voltando": uso do app semana a
// semana depois do cadastro (api/_lib/returnView.js). Só admin, com MFA.
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '../_lib/adminAuth.js'
import { listAllUsers } from '../_lib/adminUsers.js'
import { fetchAllPaged } from '../_lib/paged.js'
import { buildReturning, RETURN_WINDOW_WEEKS } from '../_lib/returnView.js'

const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })
  const caller = await requireAdmin(req, res)
  if (!caller) return

  const now = new Date()
  const since = { apply: q => q.gte('created_at', new Date(now.getTime() - RETURN_WINDOW_WEEKS * 7 * 86400000).toISOString()) }
  try {
    const [users, subs, trials, sessions, chapters] = await Promise.all([
      listAllUsers(),
      fetchAllPaged(supabaseAdmin, 'subscriptions', 'user_id, status, access_type', { order: ['user_id'] }),
      fetchAllPaged(supabaseAdmin, 'premium_trials', 'user_id, ends_at', { order: ['user_id'] }),
      fetchAllPaged(supabaseAdmin, 'session_seconds', 'id, user_id, created_at', since),
      fetchAllPaged(supabaseAdmin, 'chapters_read', 'id, user_id, created_at', since),
    ])
    const failed = [subs, trials, sessions, chapters].find(r => r.error)
    if (failed) {
      console.error('admin/returning query failed:', failed.error.message)
      return res.status(500).json({ error: 'query_failed' })
    }
    return res.status(200).json(buildReturning({ users, subscriptions: subs.data, trials: trials.data, sessions: sessions.data, chapters: chapters.data, now }))
  } catch (err) {
    console.error('admin/returning failed:', err?.message)
    return res.status(500).json({ error: 'server_error' })
  }
}
