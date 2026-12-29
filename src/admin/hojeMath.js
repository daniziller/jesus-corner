// hojeMath.js — regras puras da tela "Hoje" do painel e da ficha da pessoa:
// como cada data é escrita, o que aparece à direita de cada linha e a
// história de uma conta. Testado em scripts/test-admin-hoje.mjs.
// `T(chave, vars)` devolve o texto já no idioma de quem lê (admin.today.*);
// `money(cents, moeda)` é o formatAmount.

const DAY_MS = 86400000

export function initials(name) {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '·'
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase()
}

const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
// Dias de calendário entre a data e hoje: 0 = hoje, 1 = ontem, -1 = amanhã.
export function daysAgo(iso, now) {
  return Math.round((dayStart(now) - dayStart(new Date(iso))) / DAY_MS)
}
const localeOf = lang => (lang === 'en' ? 'en-US' : 'pt-BR')

// "hoje, 14:05" · "ontem, 09:30" · "12 de dez." · "3 de mar. de 2026"
export function whenLabel(iso, now, lang, T) {
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return '—'
  const time = d.toLocaleTimeString(localeOf(lang), { hour: '2-digit', minute: '2-digit' })
  const ago = daysAgo(iso, now)
  if (ago === 0) return T('whenToday', { time })
  if (ago === 1) return T('whenYesterday', { time })
  return dateLabel(iso, now, lang)
}
export function dateLabel(iso, now, lang) {
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString(localeOf(lang), { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : null) })
}
export function endsLabel(iso, now, lang, T) {
  const ago = daysAgo(iso, now)
  if (ago === 0) return T('endsToday')
  if (ago === -1) return T('endsTomorrow')
  return ago < 0 ? T('endsOn', { date: dateLabel(iso, now, lang) }) : T('endedOn', { date: dateLabel(iso, now, lang) })
}
// Onde a pessoa abriu ou criou a conta; origem desconhecida não aparece.
const PLATFORMS = ['web', 'google_play', 'app_store']
export const platformLabel = (platform, T) => (PLATFORMS.includes(platform) ? T(`platform_${platform}`) : null)

// Uma chave para 1 e outra para os demais números; com `none`, zero também
// tem a sua ("nenhum termina hoje").
export const plural3 = (n, base) => (n === 0 ? `${base}None` : plural(n, base))
export const plural = (n, base) => (n === 1 ? `${base}One` : `${base}Many`)

export function priceLabel(row, T, money) {
  if (row?.amountCents == null || !row.currency) return null
  const value = money(row.amountCents, row.currency)
  return row.plan === 'annual' ? T('priceYear', { value }) : row.plan === 'monthly' ? T('priceMonth', { value }) : value
}

// A receita do mês em texto, uma parte por moeda: reais primeiro.
export function moneyText(cents, money) {
  const rows = Object.entries(cents).sort(([a], [b]) => (a === 'brl' ? -1 : b === 'brl' ? 1 : a.localeCompare(b)))
  return rows.length ? rows.map(([currency, value]) => money(value, currency)) : [money(0, 'brl')]
}

// O lado direito de uma linha: [o que importa, o complemento].
export function rowRight(listId, row, { now, lang, T, R, money }) {
  const store = row.store ? R(`store_${row.store}`) : null
  const platform = platformLabel(row.platform, T)
  const price = priceLabel(row, T, money)
  const when = whenLabel(row.at, now, lang, T)
  switch (listId) {
    case 'newSubs': return [price ?? store, when]
    case 'newAccounts': return [when, platform]
    case 'opened': return [when, row.chapters ? T(plural(row.chapters, 'chapters'), { n: row.chapters }) : row.minutesTotal ? T('minutes', { n: row.minutesTotal }) : null]
    case 'online': return [platform, null]
    case 'subscribers': return [price ?? R('plan_unknown'), store]
    case 'revenue': return [T('priceMonth', { value: money(row.monthlyCents, row.currency) }), row.plan === 'annual' ? T('fromAnnual', { value: money(row.amountCents, row.currency) }) : R('plan_monthly')]
    case 'trials': return [endsLabel(row.endsAt, now, lang, T), null]
    case 'pastDue': return [price, store]
    case 'canceled': return [when, R(row.kind === 'refund' ? 'kind_refund' : 'kind_cancel')]
    case 'canceling': return [T('accessUntil', { date: dateLabel(row.at, now, lang) }), price]
    default: return [when, null]
  }
}

// O mesmo na área Pessoas, conforme o filtro escolhido.
export function peopleRight(filter, p, c) {
  const { now, lang, T, R, money } = c
  const store = p.store ? R(`store_${p.store}`) : null
  switch (filter) {
    case 'subscribers': case 'pastDue': return [priceLabel(p, T, money) ?? R('plan_unknown'), store]
    case 'trials': return [endsLabel(p.endsAt, now, lang, T), null]
    case 'grants': return [p.endsAt ? T('accessUntil', { date: dateLabel(p.endsAt, now, lang) }) : null, null]
    case 'canceling': return [p.periodEnd ? T('accessUntil', { date: dateLabel(p.periodEnd, now, lang) }) : null, priceLabel(p, T, money)]
    case 'new': return [whenLabel(p.createdAt, now, lang, T), platformLabel(p.platform, T)]
    default: return [whenLabel(p.lastAt, now, lang, T), platformLabel(p.platform, T)]
  }
}

// O que uma linha de "O que aconteceu" diz.
export function eventText(ev, { T }) {
  const plan = ev.plan ? T(`plan_${ev.plan}`) : null
  if (ev.kind === 'subscribed') return plan ? T('evSubscribedPlan', { plan }) : T('evSubscribed')
  if (ev.kind === 'signup' || ev.kind === 'signup_trial') {
    const text = T(ev.kind === 'signup' ? 'evSignup' : 'evSignupTrial')
    const where = platformLabel(ev.platform, T)
    return where ? `${text} · ${where}` : text
  }
  return T({ canceled: 'evCanceled', refunded: 'evRefunded', trial: 'evTrial' }[ev.kind] ?? 'evSignup')
}

// A história da conta, do mais novo para o mais antigo.
export function historyOf(person, now) {
  const rows = [{ at: person.createdAt, kind: 'signup', platform: person.signupPlatform ?? null }]
  if (person.trial) {
    rows.push({ at: person.trial.startedAt, kind: 'trial' })
    // Fim do teste só depois que ele chegou.
    if (new Date(person.trial.endsAt) <= now) rows.push({ at: person.trial.endsAt, kind: 'trial_end' })
  }
  for (const b of person.billingHistory ?? []) rows.push({ at: b.at, kind: `bill_${b.kind}`, plan: b.plan, amountCents: b.amountCents, currency: b.currency })
  if (person.blocked?.blockedAt) rows.push({ at: person.blocked.blockedAt, kind: 'blocked' })
  return rows.filter(r => r.at).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
}

// Já paga ou é vitalício: não faz sentido oferecer acesso grátis (o
// servidor recusa).
export function canGrant(person) {
  const sub = person?.subscription
  if (!sub) return true
  if (sub.status === 'active' && sub.accessType === 'lifetime') return false
  return !(sub.accessType === 'recurring' && ['active', 'trialing', 'past_due'].includes(sub.status))
}
