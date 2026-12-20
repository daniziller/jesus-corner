// recentActivity.js — "quem fez o quê por último" para o painel do admin
// (api/admin/recent.js): últimas assinaturas pagas, cancelamentos, testes
// grátis, acessos de cortesia e últimos cadastros. Só contas, sem I/O —
// testado em scripts/test-admin-recentes.mjs.
//
// De onde vem cada lista:
//  - assinaturas pagas: billing_events (kind 'new'), o livro de pagamentos.
//    Uma assinatura paga ativa SEM evento (compra de antes do livro existir,
//    ou evento ainda não conciliado — o Stripe leva até 1 h) entra pela
//    linha de subscriptions, com a data em que a linha nasceu.
//  - cancelamentos: billing_events (cancel/refund) e subscriptions com
//    cancel_at_period_end (vai cancelar no fim do período).
//  - testes grátis: premium_trials; "virou assinante" = existe uma compra
//    paga depois do começo do teste, ou assinatura paga ativa.
//  - cortesias: subscriptions com access_type 'free' ou 'lifetime'.

const PAID_LIVE = new Set(['active', 'past_due'])

export function isPaidRow(sub) {
  return !!sub && sub.access_type === 'recurring' && PAID_LIVE.has(sub.status)
}

// Situação de uma conta, para a lista de cadastros: 'paid' | 'gift' |
// 'lifetime' | 'trial' | 'free'.
export function accountStatus(sub, trial, nowMs) {
  if (isPaidRow(sub)) return 'paid'
  if (sub?.status === 'active' && sub.access_type === 'lifetime') return 'lifetime'
  if (sub?.status === 'active' && sub.access_type === 'free') return 'gift'
  if (trial && new Date(trial.ends_at).getTime() > nowMs) return 'trial'
  return 'free'
}

function person(usersById, userId) {
  const u = userId ? usersById.get(userId) : null
  return { userId: userId ?? null, name: u?.user_metadata?.name ?? null, email: u?.email ?? null }
}

const byDateDesc = (a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)

export function buildRecent({ users = [], subscriptions = [], events = [], trials = [], origins = [], now = new Date(), limit = 30 }) {
  const nowMs = now.getTime()
  const usersById = new Map(users.map(u => [u.id, u]))
  const subByUser = new Map(subscriptions.map(s => [s.user_id, s]))
  const trialByUser = new Map(trials.map(t => [t.user_id, t]))
  const originByUser = new Map(origins.map(o => [o.user_id, o]))

  // ── Últimas assinaturas pagas ──
  const newEvents = events.filter(e => e.kind === 'new')
  const usersWithNew = new Set(newEvents.map(e => e.user_id).filter(Boolean))
  const subscribers = newEvents.map(e => {
    const sub = e.user_id ? subByUser.get(e.user_id) : null
    return {
      ...person(usersById, e.user_id), at: e.occurred_at, plan: e.plan ?? sub?.plan ?? null, store: e.provider,
      amountCents: e.amount_cents ?? null, currency: e.currency ?? null,
      // Situação de agora: ainda paga? vai cancelar? já saiu?
      state: !isPaidRow(sub) ? 'ended' : sub.status === 'past_due' ? 'past_due' : sub.cancel_at_period_end ? 'canceling' : 'active',
    }
  })
  for (const sub of subscriptions) {
    if (!isPaidRow(sub) || usersWithNew.has(sub.user_id)) continue
    subscribers.push({
      ...person(usersById, sub.user_id), at: sub.created_at ?? sub.updated_at, plan: sub.plan ?? null, store: sub.billing_provider ?? null,
      amountCents: sub.amount_cents ?? null, currency: sub.currency ?? null,
      state: sub.status === 'past_due' ? 'past_due' : sub.cancel_at_period_end ? 'canceling' : 'active',
    })
  }
  subscribers.sort(byDateDesc)

  // ── Cancelamentos e reembolsos ──
  const cancellations = events.filter(e => e.kind === 'cancel' || e.kind === 'refund').map(e => ({
    ...person(usersById, e.user_id), at: e.occurred_at, kind: e.kind, plan: e.plan ?? null, store: e.provider,
    amountCents: e.amount_cents ?? null, currency: e.currency ?? null,
  })).sort(byDateDesc)

  // ── Vão cancelar no fim do período ──
  const canceling = subscriptions.filter(s => isPaidRow(s) && s.cancel_at_period_end).map(s => ({
    ...person(usersById, s.user_id), at: s.current_period_end ?? s.updated_at, plan: s.plan ?? null, store: s.billing_provider ?? null,
    amountCents: s.amount_cents ?? null, currency: s.currency ?? null,
  })).sort((a, b) => -byDateDesc(a, b))

  // ── Testes grátis ──
  const trialRows = trials.map(t => {
    const startMs = new Date(t.started_at).getTime()
    const paidAfter = newEvents.some(e => e.user_id === t.user_id && new Date(e.occurred_at).getTime() >= startMs)
    const converted = paidAfter || isPaidRow(subByUser.get(t.user_id))
    const active = new Date(t.ends_at).getTime() > nowMs
    return { ...person(usersById, t.user_id), at: t.started_at, endsAt: t.ends_at, state: converted ? 'converted' : active ? 'active' : 'ended' }
  }).sort(byDateDesc)

  // ── Cortesias e vitalícios ──
  const grants = subscriptions.filter(s => s.status === 'active' && (s.access_type === 'free' || s.access_type === 'lifetime')).map(s => ({
    ...person(usersById, s.user_id), at: s.created_at ?? s.updated_at, kind: s.access_type === 'lifetime' ? 'lifetime' : 'gift', endsAt: s.access_type === 'free' ? s.current_period_end ?? null : null,
  })).sort(byDateDesc)

  // ── Últimos cadastros ──
  const signups = users.map(u => ({
    userId: u.id, name: u.user_metadata?.name ?? null, email: u.email ?? null, at: u.created_at,
    lastSeenAt: originByUser.get(u.id)?.last_seen_at ?? u.last_sign_in_at ?? null,
    platform: originByUser.get(u.id)?.signup_platform ?? null,
    confirmed: !!u.email_confirmed_at,
    status: accountStatus(subByUser.get(u.id), trialByUser.get(u.id), nowMs),
  })).sort(byDateDesc)

  const DAY = 86400000
  const within = (rows, days) => rows.filter(r => r.at && nowMs - new Date(r.at).getTime() <= days * DAY).length
  return {
    generatedAt: now.toISOString(),
    totals: {
      subscribers7d: within(subscribers, 7), subscribers30d: within(subscribers, 30),
      cancellations30d: within(cancellations, 30), canceling: canceling.length,
      trialsActive: trialRows.filter(t => t.state === 'active').length, trialsConverted: trialRows.filter(t => t.state === 'converted').length, trialsTotal: trialRows.length,
      grants: grants.length,
      signups7d: within(signups, 7), signups30d: within(signups, 30),
    },
    subscribers: subscribers.slice(0, limit),
    cancellations: cancellations.slice(0, limit),
    canceling: canceling.slice(0, limit),
    trials: trialRows.slice(0, limit),
    grants: grants.slice(0, limit),
    signups: signups.slice(0, limit),
  }
}
