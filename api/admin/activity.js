// POST /api/admin/activity — "quem usou o app": pessoas ativas hoje, em 7
// ou em 30 dias (o que leram, quanto tempo, último acesso), pessoas por
// dia nas últimas duas semanas e quem está parado há 7 dias ou mais. As
// contas estão em api/_lib/activityView.js. Só admin, com MFA.
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '../_lib/adminAuth.js'
import { listAllUsers } from '../_lib/adminUsers.js'
import { fetchAllPaged } from '../_lib/paged.js'
import { buildActivity, brazilDayStart } from '../_lib/activityView.js'

const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const ALLOWED_DAYS = new Set([1, 7, 30])
// Janela lida do banco: cobre o maior período e o gráfico de 14 dias.
const WINDOW_DAYS = 30

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })
  const caller = await requireAdmin(req, res)
  if (!caller) return

  const days = ALLOWED_DAYS.has(Number(req.body?.days)) ? Number(req.body.days) : 7
  const now = new Date()
  const sinceIso = new Date(brazilDayStart(now.getTime()) - (WINDOW_DAYS - 1) * 86400000).toISOString()

  try {
    const [users, subs, trials, origins, sessions, chapters] = await Promise.all([
      listAllUsers(),
      fetchAllPaged(supabaseAdmin, 'subscriptions', 'user_id, status, access_type', { order: ['user_id'] }),
      fetchAllPaged(supabaseAdmin, 'premium_trials', 'user_id, ends_at', { order: ['user_id'] }),
      fetchAllPaged(supabaseAdmin, 'account_origin', 'user_id, signup_platform, last_platform, last_seen_at', { order: ['user_id'] }),
      fetchAllPaged(supabaseAdmin, 'session_seconds', 'id, user_id, passo, segundos, created_at', { apply: q => q.gte('created_at', sinceIso) }),
      fetchAllPaged(supabaseAdmin, 'chapters_read', 'id, user_id, livro, capitulo, created_at', { apply: q => q.gte('created_at', sinceIso) }),
    ])
    const failed = [subs, trials, sessions, chapters].find(r => r.error)
    if (failed) {
      console.error('admin/activity query failed:', failed.error.message)
      return res.status(500).json({ error: 'query_failed' })
    }
    // Sem a origem da conta a lista continua valendo, só sem "abriu o app".
    if (origins.error) console.error('admin/activity origin query failed:', origins.error.message)
    return res.status(200).json(buildActivity({
      users, subscriptions: subs.data, trials: trials.data, origins: origins.data ?? [], sessions: sessions.data, chapters: chapters.data, now, days,
    }))
  } catch (err) {
    console.error('admin/activity failed:', err?.message)
    return res.status(500).json({ error: 'server_error' })
  }
}
