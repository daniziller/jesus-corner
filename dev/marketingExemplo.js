// dev/marketingExemplo.js — números de exemplo da aba Marketing, montados
// pela mesma regra do servidor (api/_lib/marketingView.js). Usado por
// dev/marketing.jsx e dev/painel-agencia.jsx (só desenvolvimento).
import { buildMarketing, brDay, MARKETING_PERIODS } from '../api/_lib/marketingView.js'
import { resolvePeriod } from '../src/admin/periodMath.js'

const estado = new URLSearchParams(window.location.search).get('estado') ?? 'exemplo'
const now = new Date()
const DAY = 86400000

// Base de exemplo, sempre a mesma (sem Math.random): ~6 contas por dia em
// 120 dias, metade volta no dia seguinte, menos com o tempo.
function exemplo(period) {
  const users = [], origins = [], activity = [], trials = [], subs = [], funnelEvents = []
  let n = 0
  for (let d = 120; d >= 0; d--) {
    const count = 3 + ((d * 7) % 6) + (d < 30 ? 3 : 0)
    for (let i = 0; i < count; i++) {
      const id = `u${n++}`
      const created = new Date(now.getTime() - d * DAY - i * 3600000)
      users.push({ id, created_at: created.toISOString() })
      origins.push({ user_id: id, signup_platform: ['web', 'google_play', 'google_play', 'app_store', 'web'][n % 5], last_seen_at: n % 37 === 0 ? new Date(now.getTime() - 60000).toISOString() : null })
      for (let k = 1; k <= d; k++) {
        if ((n * 13 + k * 7) % 100 < Math.max(8, 55 - k * 2)) activity.push({ user_id: id, day: new Date(created.getTime() + k * DAY - 3 * 3600000).toISOString().slice(0, 10) })
      }
      if (n % 6 === 0) {
        trials.push({ user_id: id, started_at: created.toISOString(), ends_at: new Date(created.getTime() + 3 * DAY).toISOString() })
        if (n % 18 === 0) subs.push({ user_id: id, access_type: 'recurring', status: 'active', created_at: new Date(created.getTime() + 3 * DAY).toISOString() })
      }
      funnelEvents.push({ session_id: `s${n}`, step: 'welcome', created_at: created.toISOString() })
      if (n % 10 < 8) funnelEvents.push({ session_id: `s${n}`, step: 'result', created_at: created.toISOString() })
      if (n % 10 < 7) funnelEvents.push({ session_id: `s${n}`, step: 'signup', created_at: created.toISOString() })
      if (n % 10 < 5) funnelEvents.push({ session_id: `s${n}`, step: 'signup_completed', created_at: created.toISOString() })
      if (n % 10 < 1) funnelEvents.push({ session_id: `s${n}`, step: 'checkout_started', created_at: created.toISOString() })
    }
  }
  return buildMarketing({ users, origins, activity, funnelEvents, trials, subs, now, period })
}

// body: { days } | { period: 'month' } | { from, to } — como o servidor (api/admin/marketing.js).
export const fetchMarketing = body => {
  const period = resolvePeriod(body, brDay(now.getTime()), { presets: MARKETING_PERIODS })
  return estado === 'erro' ? Promise.reject(new Error('x'))
    : Promise.resolve(estado === 'vazio' ? buildMarketing({ now, period }) : exemplo(period))
}

