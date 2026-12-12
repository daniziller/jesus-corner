// Contas criadas, quem paga e de onde as contas vêm — o cartão "Contas e
// origem" do painel do admin (pedido de 2026-12-12). Funções puras, para
// testar sem banco (scripts/test-metricas-contas.mjs).

export const ORIGINS = ['google_play', 'app_store', 'web', 'unknown']
export const PAID_STORES = ['google_play', 'apple', 'stripe']

// newByDay: linhas de admin_new_users_by_day ({ day: 'AAAA-MM-DD', count }).
// todayKey: o dia de hoje no mesmo formato.
export function summarizeAccounts(total, newByDay, todayKey) {
  const today = new Date(`${todayKey}T00:00:00Z`).getTime()
  let last7d = 0, last30d = 0, todayCount = 0
  for (const row of newByDay ?? []) {
    const n = Number(row.count) || 0
    const ageDays = Math.round((today - new Date(`${String(row.day).slice(0, 10)}T00:00:00Z`).getTime()) / 86400000)
    if (ageDays < 0) continue
    if (ageDays === 0) todayCount += n
    if (ageDays < 7) last7d += n
    if (ageDays < 30) last30d += n
  }
  return { total: Number(total) || 0, today: todayCount, last7d, last30d }
}

// rows: account_origin ({ signup_platform, last_platform }).
export function countByOrigin(rows) {
  const signup = Object.fromEntries(ORIGINS.map(o => [o, 0]))
  const lastSeen = { google_play: 0, app_store: 0, web: 0 }
  for (const r of rows ?? []) {
    signup[ORIGINS.includes(r.signup_platform) ? r.signup_platform : 'unknown'] += 1
    if (r.last_platform in lastSeen) lastSeen[r.last_platform] += 1
  }
  return { signup, lastSeen }
}

// Quem paga hoje: assinatura recorrente com status 'active' (não conta o
// teste grátis nem cortesia), separado por quem cobra: Google Play, App
// Store ou Stripe (site). Vitalício fica à parte, fora do total: parte
// deles foi dada à mão (revisores das lojas, cortesias antigas).
export function paidByStore(subs) {
  const byStore = Object.fromEntries(PAID_STORES.map(s => [s, 0]))
  let lifetime = 0
  for (const s of subs ?? []) {
    if (s.access_type === 'recurring' && s.status === 'active') {
      byStore[PAID_STORES.includes(s.billing_provider) ? s.billing_provider : 'stripe'] += 1
    } else if (s.access_type === 'lifetime' && s.status === 'active') {
      lifetime += 1
    }
  }
  const total = PAID_STORES.reduce((sum, k) => sum + byStore[k], 0)
  return { total, lifetime, byStore }
}
