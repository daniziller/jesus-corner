// POST /api/admin/marketing { days: 7 | 30 | 90 } | { period: 'month' } | { from, to }
// (período: src/admin/periodMath.js) — a aba Marketing do
// painel: cadastros e origem, uso e retenção, funil do começo do app e
// testes grátis/assinantes. Só totais e porcentagens, sem dados de pessoas
// e sem dinheiro (as contas estão em api/_lib/marketingView.js).
// Admin e a agência de marketing (CAMPAIGN_VIEWER_EMAILS) — requireCampaignAccess.
import { createClient } from '@supabase/supabase-js'
import { requireCampaignAccess } from '../_lib/adminAuth.js'
import { listAllUsers } from '../_lib/adminUsers.js'
import { fetchAllPaged } from '../_lib/paged.js'
import { buildMarketing, MARKETING_PERIODS, brDay, addDays, ACTIVITY_DAYS } from '../_lib/marketingView.js'
import { resolvePeriod } from '../../src/admin/periodMath.js'

const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })
  const caller = await requireCampaignAccess(req, res)
  if (!caller) return

  const now = new Date()
  const today = brDay(now.getTime())
  const period = resolvePeriod(req.body, today, { presets: MARKETING_PERIODS })
  const activitySince = addDays(today, -ACTIVITY_DAYS)
  // Um dia de folga antes do começo: o corte exato (dia de Brasília) é feito em buildMarketing.
  const funnelSinceIso = `${addDays(period.since, -1)}T00:00:00Z`
  const funnelUntilIso = `${addDays(period.until, 2)}T00:00:00Z`

  try {
    const [users, origins, sessions, chapters, funnel, trials, subs, newSubs] = await Promise.all([
      listAllUsers(),
      fetchAllPaged(supabaseAdmin, 'account_origin', 'user_id, signup_platform, last_seen_at', { order: ['user_id'] }),
      fetchAllPaged(supabaseAdmin, 'session_seconds', 'user_id, data', { apply: q => q.gte('data', activitySince) }),
      fetchAllPaged(supabaseAdmin, 'chapters_read', 'user_id, created_at', { apply: q => q.gte('created_at', `${activitySince}T03:00:00Z`) }),
      fetchAllPaged(supabaseAdmin, 'onboarding_events', 'session_id, step, created_at', { apply: q => q.gte('created_at', funnelSinceIso).lt('created_at', funnelUntilIso) }),
      fetchAllPaged(supabaseAdmin, 'premium_trials', 'user_id, started_at, ends_at', { order: ['user_id'] }),
      fetchAllPaged(supabaseAdmin, 'subscriptions', 'user_id, access_type, status, created_at', { order: ['user_id'] }),
      // Assinaturas novas de verdade (ver buildMarketing): só a data, sem valores.
      fetchAllPaged(supabaseAdmin, 'billing_events', 'id, user_id, occurred_at', { apply: q => q.eq('kind', 'new'), order: ['id'] }),
    ])
    const failed = [sessions, chapters, funnel, subs].find(r => r.error)
    if (failed) {
      console.error('admin/marketing query failed:', failed.error.message)
      return res.status(500).json({ error: 'query_failed' })
    }
    const activity = [
      ...(sessions.data ?? []).map(r => ({ user_id: r.user_id, day: r.data })),
      ...(chapters.data ?? []).map(r => ({ user_id: r.user_id, day: brDay(r.created_at) })),
    ]
    return res.status(200).json(buildMarketing({
      users: users.map(u => ({ id: u.id, created_at: u.created_at })),
      origins: origins.error ? [] : origins.data ?? [],
      activity,
      funnelEvents: funnel.data ?? [],
      trials: trials.error ? [] : trials.data ?? [],
      subs: subs.data ?? [],
      newSubs: newSubs.error ? null : newSubs.data ?? [],
      now,
      period,
    }))
  } catch (err) {
    console.error('admin/marketing failed:', err?.message)
    return res.status(500).json({ error: 'server_error' })
  }
}
