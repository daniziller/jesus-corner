// POST /api/admin/live — "agora": quantas pessoas estão com o app aberto
// (deram sinal nos últimos 5 min) e os últimos e-mails que criaram conta.
// As contas estão em api/_lib/liveView.js. Só admin, com a segunda etapa
// quando ela estiver ligada (requireAdmin). Devolve e-mails e nomes, então
// cada chamada fica no registro de acesso do admin (o painel carrega uma
// vez ao abrir, não a cada minuto).
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '../_lib/adminAuth.js'
import { listAllUsers } from '../_lib/adminUsers.js'
import { buildLive, ONLINE_WINDOW_MIN } from '../_lib/liveView.js'

const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })
  const caller = await requireAdmin(req, res)
  if (!caller) return

  const now = new Date()
  const sinceIso = new Date(now.getTime() - ONLINE_WINDOW_MIN * 60 * 1000).toISOString()
  try {
    const [users, origins] = await Promise.all([
      listAllUsers(),
      supabaseAdmin.from('account_origin').select('user_id, signup_platform, last_platform, last_seen_at').gte('last_seen_at', sinceIso).limit(10000),
    ])
    if (origins.error) {
      console.error('admin/live origin query failed:', origins.error.message)
      return res.status(500).json({ error: 'query_failed' })
    }
    // Plataforma de cadastro dos últimos: só dos que já estão na lista.
    const latest = [...users].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 10).map(u => u.id)
    const signupOrigins = latest.length
      ? await supabaseAdmin.from('account_origin').select('user_id, signup_platform').in('user_id', latest)
      : { data: [] }
    const onlineRows = origins.data ?? []
    const merged = [...onlineRows, ...(signupOrigins.data ?? []).filter(r => !onlineRows.some(o => o.user_id === r.user_id))]
    return res.status(200).json(buildLive({ users, origins: merged, now }))
  } catch (err) {
    console.error('admin/live failed:', err?.message)
    return res.status(500).json({ error: 'server_error' })
  }
}
