// POST /api/admin/onboarding — "onde as pessoas param no onboarding":
// funil tela a tela em 7, 30 ou 90 dias, no total e por idioma, e quem
// chegou por dia nas últimas duas semanas. As contas estão em
// api/_lib/onboardingView.js. Só admin, com MFA. Os eventos são anônimos
// (sessão do navegador/app), então a tela não mostra nomes.
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '../_lib/adminAuth.js'
import { fetchAllPaged } from '../_lib/paged.js'
import { brazilDayStart } from '../_lib/activityView.js'
import { buildOnboardingView } from '../_lib/onboardingView.js'

const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const ALLOWED_DAYS = new Set([7, 30, 90])

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })
  const caller = await requireAdmin(req, res)
  if (!caller) return

  const days = ALLOWED_DAYS.has(Number(req.body?.days)) ? Number(req.body.days) : 30
  const now = new Date()
  // Pelo menos 14 dias, para o gráfico por dia.
  const sinceIso = new Date(brazilDayStart(now.getTime()) - (Math.max(days, 14) - 1) * 86400000).toISOString()

  try {
    const since = { apply: q => q.gte('created_at', sinceIso) }
    let events = await fetchAllPaged(supabaseAdmin, 'onboarding_events', 'id, session_id, step, language, platform, created_at', since)
    // Banco ainda sem a coluna platform (migration 0127): lê sem ela.
    if (events.error && /platform/i.test(events.error.message ?? '')) {
      events = await fetchAllPaged(supabaseAdmin, 'onboarding_events', 'id, session_id, step, language, created_at', since)
    }
    if (events.error) {
      console.error('admin/onboarding query failed:', events.error.message)
      return res.status(500).json({ error: 'query_failed' })
    }
    return res.status(200).json(buildOnboardingView({ events: events.data, now, days }))
  } catch (err) {
    console.error('admin/onboarding failed:', err?.message)
    return res.status(500).json({ error: 'server_error' })
  }
}
