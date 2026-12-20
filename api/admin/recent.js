// POST /api/admin/recent — "o que aconteceu por último": últimas
// assinaturas pagas, cancelamentos, testes grátis, cortesias e últimos
// cadastros, cada lista com quem foi (nome e e-mail) e quando. As contas
// estão em api/_lib/recentActivity.js. Só admin, com MFA (requireAdmin).
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '../_lib/adminAuth.js'
import { listAllUsers } from '../_lib/adminUsers.js'
import { fetchAllPaged } from '../_lib/paged.js'
import { buildRecent } from '../_lib/recentActivity.js'

const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })
  const caller = await requireAdmin(req, res)
  if (!caller) return

  try {
    const [users, subs, events, trials, origins] = await Promise.all([
      listAllUsers(),
      fetchAllPaged(supabaseAdmin, 'subscriptions', 'user_id, status, plan, access_type, billing_provider, amount_cents, currency, current_period_end, cancel_at_period_end, created_at, updated_at', { order: ['user_id'] }),
      fetchAllPaged(supabaseAdmin, 'billing_events', 'id, user_id, provider, kind, plan, amount_cents, currency, occurred_at', { apply: q => q.in('kind', ['new', 'cancel', 'refund']), order: ['id'] }),
      fetchAllPaged(supabaseAdmin, 'premium_trials', 'user_id, started_at, ends_at', { order: ['user_id'] }),
      fetchAllPaged(supabaseAdmin, 'account_origin', 'user_id, signup_platform, last_seen_at', { order: ['user_id'] }),
    ])
    if (subs.error || events.error || trials.error) {
      console.error('admin/recent query failed:', (subs.error ?? events.error ?? trials.error)?.message)
      return res.status(500).json({ error: 'query_failed' })
    }
    // A origem da conta é só um complemento (plataforma e último acesso):
    // sem ela a lista de cadastros continua valendo.
    if (origins.error) console.error('admin/recent origin query failed:', origins.error.message)
    return res.status(200).json(buildRecent({
      users, subscriptions: subs.data, events: events.data, trials: trials.data, origins: origins.data ?? [], now: new Date(),
    }))
  } catch (err) {
    console.error('admin/recent failed:', err?.message)
    return res.status(500).json({ error: 'server_error' })
  }
}
