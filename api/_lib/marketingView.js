// marketingView.js — os números da aba Marketing (api/admin/marketing.js),
// feita para a agência que cuida do marketing do app: só totais e
// porcentagens. Nada de nome, e-mail ou id de pessoa, e nada de dinheiro
// (sem receita, MRR ou preço). Testado em scripts/test-aba-marketing.mjs.
//
// Dias contados no fuso de Brasília (UTC-3), como o resto do painel.
const BRAZIL_OFFSET_MS = 3 * 60 * 60 * 1000
const DAY_MS = 86400000
export const MARKETING_PERIODS = [7, 30, 90]
export const ONLINE_WINDOW_MIN = 5
// Retenção olha as contas criadas nos últimos 90 dias; a atividade é lida
// desde ACTIVITY_DAYS atrás (cobre 8 semanas de cadastro + 4 de uso).
export const RETENTION_DAYS = 90
export const ACTIVITY_DAYS = 100
export const FUNNEL_STEPS = ['welcome', 'result', 'signup', 'signup_completed', 'checkout_started']
const PLATFORMS = ['web', 'google_play', 'app_store']
const ACTIVE_SUB = ['active', 'trialing']

export function brDay(isoOrMs) {
  const ms = typeof isoOrMs === 'number' ? isoOrMs : new Date(isoOrMs).getTime()
  if (!Number.isFinite(ms)) return null
  return new Date(ms - BRAZIL_OFFSET_MS).toISOString().slice(0, 10)
}

export function addDays(dayKey, n) {
  return new Date(Date.parse(`${dayKey}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10)
}

function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS)
}

// Segunda-feira da semana do dia (aaaa-mm-dd).
function mondayKey(dayKey) {
  const dow = new Date(`${dayKey}T00:00:00Z`).getUTCDay()
  return addDays(dayKey, dow === 0 ? -6 : 1 - dow)
}

const pct = (part, base) => (base > 0 ? Math.round((part / base) * 100) : null)

export function cleanPeriod(raw) {
  const n = Number(raw)
  return MARKETING_PERIODS.includes(n) ? n : 30
}

// users: [{ id, created_at }]; origins: [{ user_id, signup_platform, last_seen_at }];
// activity: [{ user_id, day }] (dia em que leu, orou ou refletiu);
// funnelEvents: [{ session_id, step, created_at }]; trials: [{ user_id, started_at, ends_at }];
// subs: [{ user_id, access_type, status, created_at }].
// period (opcional): { kind, since, until, days } de src/admin/periodMath.js
// — "Este mês" e datas escolhidas. Sem ele, os últimos `days` dias.
// O período anterior (para comparar cadastros) tem o mesmo tamanho.
export function buildMarketing({ users = [], origins = [], activity = [], funnelEvents = [], trials = [], subs = [], newSubs = null, now = new Date(), days: lastDays = 30, period = null }) {
  const nowMs = now.getTime()
  const today = brDay(nowMs)
  const periodEnd = period?.until ?? today
  const periodStart = period?.since ?? addDays(today, -(lastDays - 1))
  const days = daysBetween(periodStart, periodEnd) + 1
  const prevStart = addDays(periodStart, -days)

  // ── Cadastros e origem ──────────────────────────────────────────────
  const signupDay = new Map()
  for (const u of users) { const d = brDay(u.created_at); if (d) signupDay.set(u.id, d) }
  const platformOf = new Map()
  for (const o of origins) if (!platformOf.has(o.user_id) && o.signup_platform) platformOf.set(o.user_id, o.signup_platform)

  const byDayCount = new Map()
  const byPlatform = { web: 0, google_play: 0, app_store: 0, unknown: 0 }
  let inPeriod = 0, prevPeriod = 0
  for (const [id, d] of signupDay) {
    if (d >= periodStart && d <= periodEnd) {
      inPeriod++
      byDayCount.set(d, (byDayCount.get(d) ?? 0) + 1)
      const p = platformOf.get(id)
      byPlatform[PLATFORMS.includes(p) ? p : 'unknown']++
    } else if (d >= prevStart && d < periodStart) prevPeriod++
  }
  const byDay = []
  for (let i = 0; i < days; i++) { const d = addDays(periodStart, i); byDay.push({ day: d, count: byDayCount.get(d) ?? 0 }) }

  // ── Uso ─────────────────────────────────────────────────────────────
  const activeDays = new Map() // user → Set(dias)
  for (const a of activity) {
    if (!a.user_id || !a.day) continue
    if (!activeDays.has(a.user_id)) activeDays.set(a.user_id, new Set())
    activeDays.get(a.user_id).add(a.day)
  }
  const activeSince = since => { let n = 0; for (const set of activeDays.values()) { for (const d of set) if (d >= since && d <= today) { n++; break } } return n }
  const activeToday = activeSince(today)
  const active7d = activeSince(addDays(today, -6))
  const active30d = activeSince(addDays(today, -29))
  const onlineSince = nowMs - ONLINE_WINDOW_MIN * 60000
  const onlineNow = new Set(origins.filter(o => o.last_seen_at && new Date(o.last_seen_at).getTime() >= onlineSince).map(o => o.user_id)).size

  // ── Retenção: voltou no dia N depois do cadastro ────────────────────
  // Só entra na base quem criou a conta nos últimos RETENTION_DAYS e já
  // tem N dias de conta (senão ainda não teve a chance de voltar).
  const retentionFrom = addDays(today, -RETENTION_DAYS)
  const returnedOn = n => {
    let base = 0, back = 0
    for (const [id, d] of signupDay) {
      if (d < retentionFrom || daysBetween(d, today) < n) continue
      base++
      if (activeDays.get(id)?.has(addDays(d, n))) back++
    }
    return { base, pct: pct(back, base) }
  }
  // Por semana de cadastro (últimas 8 semanas fechadas ou em curso): % que
  // usou o app na 1ª, 2ª, 3ª e 4ª semana depois do cadastro.
  const thisMonday = mondayKey(today)
  const cohorts = []
  for (let w = 7; w >= 0; w--) {
    const weekStart = addDays(thisMonday, -7 * w)
    const weekEnd = addDays(weekStart, 6)
    const members = [...signupDay].filter(([, d]) => d >= weekStart && d <= weekEnd)
    const weeks = []
    for (let k = 1; k <= 4; k++) {
      const eligible = members.filter(([, d]) => daysBetween(d, today) >= 7 * k)
      if (eligible.length === 0) { weeks.push(null); continue }
      const back = eligible.filter(([id, d]) => {
        const set = activeDays.get(id)
        if (!set) return false
        for (let i = 7 * (k - 1) + 1; i <= 7 * k; i++) if (set.has(addDays(d, i))) return true
        return false
      }).length
      weeks.push(pct(back, eligible.length))
    }
    cohorts.push({ weekStart, size: members.length, weeks })
  }

  // ── Funil do começo do app (sessões distintas por passo, no período) ─
  const sessions = Object.fromEntries(FUNNEL_STEPS.map(s => [s, new Set()]))
  for (const e of funnelEvents) {
    const d = brDay(e.created_at)
    if (sessions[e.step] && d && d >= periodStart && d <= periodEnd) sessions[e.step].add(e.session_id)
  }
  const first = sessions[FUNNEL_STEPS[0]].size
  const funnel = FUNNEL_STEPS.map(step => ({ step, count: sessions[step].size, pct: pct(sessions[step].size, first) }))

  // ── Testes grátis e assinantes (só contagem, sem valores) ───────────
  const inP = iso => { const d = brDay(iso); return d && d >= periodStart && d <= periodEnd }
  const recurring = subs.filter(s => s.access_type === 'recurring')
  // Assinaturas novas: os eventos 'new' de billing_events (`newSubs`,
  // { user_id, occurred_at }), como em Campanhas. subscriptions.created_at
  // não serve: a linha é uma por conta e nasce na primeira assinatura ou
  // numa cortesia — quem teve cortesia antes, ou cancelou e voltou, não
  // entrava como novo. Sem `newSubs`, usa a data da linha (como antes).
  const newEvents = Array.isArray(newSubs) ? newSubs.filter(e => e?.user_id && e?.occurred_at) : null
  const subscribedAt = new Map()
  for (const e of newEvents ?? recurring.filter(s => s.created_at).map(s => ({ user_id: s.user_id, occurred_at: s.created_at }))) {
    const list = subscribedAt.get(e.user_id) ?? []
    list.push(e.occurred_at)
    subscribedAt.set(e.user_id, list)
  }
  const trialsStarted = trials.filter(t => inP(t.started_at)).length
  const trialsActive = trials.filter(t => t.ends_at && new Date(t.ends_at).getTime() > nowMs).length
  // Conversão: dos testes que terminaram no período, quantos assinaram
  // depois de começar o teste.
  const ended = trials.filter(t => t.ends_at && new Date(t.ends_at).getTime() <= nowMs && inP(t.ends_at))
  const converted = ended.filter(t => (subscribedAt.get(t.user_id) ?? []).some(at => new Date(at).getTime() >= new Date(t.started_at).getTime())).length
  const premium = {
    trialsStarted,
    trialsActive,
    trialsEnded: ended.length,
    trialsConverted: converted,
    conversionPct: pct(converted, ended.length),
    subscribersActive: recurring.filter(s => ACTIVE_SUB.includes(s.status)).length,
    newSubscribers: newEvents ? newEvents.filter(e => inP(e.occurred_at)).length : recurring.filter(s => inP(s.created_at)).length,
  }

  return {
    generatedAt: now.toISOString(),
    days,
    period: { kind: period?.kind ?? 'days', since: periodStart, until: periodEnd, days },
    signups: { total: signupDay.size, inPeriod, prevPeriod, changePct: prevPeriod > 0 ? Math.round(((inPeriod - prevPeriod) / prevPeriod) * 100) : null, byDay, byPlatform },
    usage: { onlineNow, activeToday, active7d, active30d, stickinessPct: pct(activeToday, active30d) },
    retention: { windowDays: RETENTION_DAYS, d1: returnedOn(1), d3: returnedOn(3), d7: returnedOn(7), cohorts },
    funnel,
    premium,
  }
}
