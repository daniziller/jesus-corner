// liveView.js — "agora" no painel do admin (api/admin/live.js): quantas
// pessoas estão com o app aberto e quem criou conta por último. Só contas,
// sem I/O — testado em scripts/test-admin-agora.mjs.
//
// "Online" = deu sinal nos últimos ONLINE_WINDOW_MIN minutos. O app renova
// account_origin.last_seen_at ao abrir e a cada 2 min com a tela na frente
// (src/analytics/accountPlatform.js), então 5 min cobre um sinal perdido.
export const ONLINE_WINDOW_MIN = 5
export const LATEST_SIGNUPS = 10

const PLATFORMS = ['web', 'google_play', 'app_store']

export function buildLive({ users = [], origins = [], now = new Date(), windowMin = ONLINE_WINDOW_MIN, limit = LATEST_SIGNUPS }) {
  const nowMs = now.getTime()
  const sinceMs = nowMs - windowMin * 60 * 1000
  const byPlatform = Object.fromEntries(PLATFORMS.map(p => [p, 0]))
  const onlineIds = new Set()
  for (const o of origins) {
    const seen = o?.last_seen_at ? new Date(o.last_seen_at).getTime() : NaN
    // Relógio adiantado de um lado: um "visto no futuro" ainda conta.
    if (!(seen >= sinceMs) || !o.user_id || onlineIds.has(o.user_id)) continue
    onlineIds.add(o.user_id)
    if (o.last_platform in byPlatform) byPlatform[o.last_platform] += 1
  }

  const signupPlatform = new Map()
  for (const o of origins) if (o?.user_id && o.signup_platform && !signupPlatform.has(o.user_id)) signupPlatform.set(o.user_id, o.signup_platform)
  const signups = users
    .filter(u => u?.created_at)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0))
    .slice(0, limit)
    .map(u => ({
      userId: u.id, email: u.email ?? null, name: u.user_metadata?.name ?? null, at: u.created_at,
      platform: signupPlatform.get(u.id) ?? null,
      confirmed: !!u.email_confirmed_at,
      online: onlineIds.has(u.id),
    }))

  return {
    generatedAt: now.toISOString(),
    windowMin,
    online: { total: onlineIds.size, byPlatform },
    signups,
  }
}
