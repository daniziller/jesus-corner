// Campanhas — contas puras da área Campanhas do painel (2026-12-15), para
// testar sem banco (scripts/test-campanhas.mjs). O servidor
// (api/admin/campaigns.js) e a tela (CampaignsSection.jsx) usam as mesmas
// funções, então o que o painel mostra e o que o CSV exporta nunca divergem.
//
// Um link de campanha é o endereço do site com o código do anúncio:
//   https://jesuscorner.app/?c=VD01
// O relatório só tem TOTAIS por código — nunca nome, e-mail ou conta.

export const CAMPAIGN_SITE = 'https://jesuscorner.app'
export const CODE_PATTERN = /^[A-Z0-9]{2,12}$/
export const NAME_MAX = 80
export const PERIODS = [7, 30, 90, 0] // 0 = desde o começo

// O que a pessoa digita vira o código: maiúsculas, sem acento, só letras e
// números. "vd 01" e "Vd-01" viram "VD01".
export function normalizeCode(input) {
  return String(input ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12)
}

export function isValidCode(code) {
  return CODE_PATTERN.test(String(code ?? ''))
}

export function cleanName(input) {
  return String(input ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX)
}

// Redes (migração 0126): o mesmo anúncio com um código por rede — o código
// do anúncio + 2 letras (VD01 → VD01ME, VD01TK, VD01WB). Cada um é um código
// de campanha normal; o relatório junta os três debaixo do anúncio.
export const CHANNELS = [
  { id: 'meta', suffix: 'ME' },
  { id: 'tiktok', suffix: 'TK' },
  { id: 'web', suffix: 'WB' },
]
export const CHANNEL_CODE_MAX = 10 // 12 do código menos as 2 letras da rede
export function channelCode(code, channel) {
  const c = CHANNELS.find(x => x.id === channel)
  return c ? `${code}${c.suffix}` : ''
}
export function channelCodes(code) {
  return CHANNELS.map(c => ({ channel: c.id, code: `${code}${c.suffix}` }))
}

// 'ok' ou o motivo: 'name' (sem nome), 'code' (formato; com redes, até 10
// caracteres), 'taken' (o código, ou o de alguma rede, já existe).
export function validateLink({ name, code, channels = false }, existingCodes = []) {
  if (!cleanName(name)) return 'name'
  if (!isValidCode(code) || (channels && code.length > CHANNEL_CODE_MAX)) return 'code'
  if (existingCodes.includes(code)) return 'taken'
  if (channels && channelCodes(code).some(c => existingCodes.includes(c.code))) return 'taken'
  return 'ok'
}

// Sugestão de código: as iniciais do nome (até 2 letras) + o próximo número
// livre. "Vídeo de demonstração" -> VD01; se VD01 já existe, VD02.
export function suggestCode(name, existingCodes = []) {
  const words = normalizeCode(String(name ?? '').replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ').filter(w => w.length > 2 || /\d/.test(w)).map(w => w[0]).join(''))
  const prefix = (words.replace(/[0-9]/g, '').slice(0, 2) || 'AD').padEnd(2, 'X')
  for (let n = 1; n < 100; n++) {
    const code = `${prefix}${String(n).padStart(2, '0')}`
    if (!existingCodes.includes(code)) return code
  }
  return `${prefix}${Date.now() % 10000}`
}

// path: outra página do site, se o anúncio não leva à inicial ('/instalar').
export function campaignLink(code, path = '/') {
  const clean = `/${String(path ?? '/').replace(/^\/+/, '')}`
  return `${CAMPAIGN_SITE}${clean === '/' ? '/' : clean}?c=${encodeURIComponent(code)}`
}

// Lê o código de um endereço (o site e o app usam no passo 2). Devolve ''
// quando não há código ou ele não tem o formato certo.
//
// Vale o ?c= do link criado na área Campanhas. Sem ele, vale o código que a
// agência puser na UTM do anúncio (utm_content, utm_campaign ou utm_id,
// nessa ordem): "vd-01" e "VD_01" viram VD01. Só conta se o código estiver
// cadastrado — quem confere é o banco.
export const UTM_KEYS = ['utm_content', 'utm_campaign', 'utm_id']
const lettersAndDigits = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]/g, '')
// { code, source }: source 'c' (link da área Campanhas) ou 'utm'.
export function codeSourceFromSearch(search) {
  const params = new URLSearchParams(String(search ?? ''))
  const raw = params.get('c')
  if (raw !== null) {
    const code = normalizeCode(raw)
    return isValidCode(code) && code === String(raw ?? '').trim().toUpperCase() ? { code, source: 'c' } : { code: '', source: '' }
  }
  for (const key of UTM_KEYS) {
    const value = params.get(key)
    if (!value) continue
    const code = normalizeCode(value)
    // Uma UTM longa demais seria cortada em 12 e viraria outro código.
    if (isValidCode(code) && code.length === lettersAndDigits(value).length) return { code, source: 'utm' }
  }
  return { code: '', source: '' }
}
export function codeFromSearch(search) {
  return codeSourceFromSearch(search).code
}

// O mesmo link, já com as UTMs que a Meta e o Google Ads leem (o código vai
// em utm_content, que é o campo "por anúncio").
// Link das lojas: leva direto à App Store (iPhone) ou à Google Play
// (Android); no computador abre o app na web. Conta o clique como visita do
// anúncio (api/baixar.js). Para posts e anúncios que querem a instalação.
export const STORE_LINK_BASE = 'https://app.jesuscorner.app/baixar'
export function storeLink(code) {
  return `${STORE_LINK_BASE}?c=${encodeURIComponent(code)}`
}

export function campaignLinkWithUtm(code, source = 'meta') {
  return `${campaignLink(code)}&utm_source=${encodeURIComponent(source)}&utm_medium=paid&utm_content=${encodeURIComponent(code)}`
}

export function sinceDay(days, todayKey) {
  if (!days) return null
  const d = new Date(`${todayKey}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - (days - 1))
  return d.toISOString().slice(0, 10)
}

// O dia (AAAA-MM-DD) de um instante no fuso de Brasília (UTC-3, sem horário
// de verão) — o mesmo "dia" das somas do banco.
const BRAZIL_OFFSET_MS = 3 * 60 * 60 * 1000
export function brazilDay(instant) {
  const ms = instant instanceof Date ? instant.getTime() : typeof instant === 'number' ? instant : Date.parse(instant)
  return Number.isFinite(ms) ? new Date(ms - BRAZIL_OFFSET_MS).toISOString().slice(0, 10) : null
}
export function daysBetween(fromDay, toDay) {
  const a = Date.parse(`${fromDay}T00:00:00Z`), b = Date.parse(`${toDay}T00:00:00Z`)
  return Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 86400000) : null
}

// ── Os passos que o app avisa (api/campaign-ping.js) ────────────────────
//
// O aparelho de quem chegou por um anúncio guarda o código por até
// TRACK_DAYS dias depois do cadastro e avisa o servidor quando abre o app.
// O servidor confere NA CONTA o que aconteceu e soma no anúncio — uma soma,
// sem guardar de quem foi. `counted` (o que este aparelho já avisou) evita
// somar duas vezes.
//
//   ageDays   dias desde o cadastro (0 = o dia do cadastro), em Brasília
//   hasTrial  a conta começou o teste grátis
//   subPlan   'monthly' | 'annual' quando a conta tem assinatura paga ativa
//
// Devolve { events: [nomes para record_campaign_events], counted, done }.
export const TRACK_DAYS = 30
export function planPing({ ageDays, counted = [], hasTrial = false, subPlan = null }) {
  const seen = new Set(Array.isArray(counted) ? counted.filter(c => typeof c === 'string') : [])
  if (!Number.isInteger(ageDays) || ageDays < 0 || ageDays > TRACK_DAYS) return { events: [], counted: [...seen], done: true }
  const events = []
  const mark = (flag, event) => { if (!seen.has(flag)) { seen.add(flag); events.push(event) } }
  mark('first', 'first_open')
  if (ageDays === 3) mark('d3', 'day3')
  if (ageDays === 7) mark('d7', 'day7')
  if (hasTrial) mark('trial', 'trial')
  if (subPlan === 'monthly' || subPlan === 'annual') mark('sub', subPlan === 'annual' ? 'sub_annual' : 'sub_monthly')
  return { events, counted: [...seen], done: false }
}

// ── O relatório ─────────────────────────────────────────────────────────

const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null)

// As somas por anúncio e por dia. `revenue` fica à parte (tem moeda e plano).
export const METRICS = ['visits', 'signupStarts', 'signups', 'firstOpens', 'day3', 'day7', 'trials', 'subsMonthly', 'subsAnnual', 'renewals', 'cancels', 'refunds']
// O que o anúncio não tem como informar para a linha "origem não
// identificada" (visitas e passos do aparelho só existem com código).
export const UNKNOWN_BLANK = ['visits', 'signupStarts', 'firstOpens', 'day3', 'day7']
export const PLANS = ['monthly', 'annual']
export const UNKNOWN_CODE = ''

const zeroMetrics = () => Object.fromEntries(METRICS.map(k => [k, 0]))
const emptyMoney = () => ({ monthly: { received: 0, refunded: 0 }, annual: { received: 0, refunded: 0 }, other: { received: 0, refunded: 0 } })

function addMoney(revenue, e) {
  const amount = Number(e.amountCents) || 0
  if (!amount || !['new', 'renewal', 'refund'].includes(e.kind)) return
  const currency = /^[a-z]{3}$/.test(String(e.currency ?? '')) ? e.currency : 'brl'
  const byPlan = (revenue[currency] ??= emptyMoney())
  const plan = PLANS.includes(e.plan) ? e.plan : 'other'
  byPlan[plan][e.kind === 'refund' ? 'refunded' : 'received'] += amount
}

function mergeMoney(into, from) {
  for (const [currency, byPlan] of Object.entries(from ?? {})) {
    const target = (into[currency] ??= emptyMoney())
    for (const plan of Object.keys(target)) {
      target[plan].received += byPlan[plan]?.received ?? 0
      target[plan].refunded += byPlan[plan]?.refunded ?? 0
    }
  }
  return into
}

// links:    campaign_links ({ code, name, created_at, archived_at })
// daily:    campaign_daily do período ({ code, day, visits, signups,
//           signup_starts, first_opens, day3, day7, trials, subs_monthly,
//           subs_annual })
// accounts: contas com código — só de quem autorizou:
//           { code, day (dia do cadastro; null = fora do período),
//             trialDay (dia em que começou o teste, se foi no período),
//             trial (começou o teste), paid (assina hoje),
//             converted (fez o teste e virou assinatura paga),
//             trialLate (o teste começou depois dos TRACK_DAYS em que o
//             aparelho avisa: o contador do anúncio não tem como tê-lo) }
//           Sem `day` (formato antigo) a conta vale como "do período".
// events:   billing_events do período, já com o código de quem autorizou
//           ({ code ('' = sem código), day, kind, plan, amountCents, currency,
//             late (aconteceu depois dos TRACK_DAYS do cadastro) })
// totalsByDay: { signups: { dia: n }, trials: { dia: n } } de TODAS as
//           contas, para a linha "origem não identificada".
export function buildReport({ links = [], daily = [], accounts = [], events = [], totalsByDay = null } = {}) {
  const known = new Map(links.map(l => [l.code, l]))
  const cells = new Map() // `${code}|${day}` -> { day, code, ...METRICS, revenue }
  const cell = (code, day) => {
    const key = `${code}|${day}`
    if (!cells.has(key)) cells.set(key, { day, code, ...zeroMetrics(), revenue: {} })
    return cells.get(key)
  }
  const NO_DAY = '0000-00-00' // somas sem dia (formato antigo dos testes) entram só no total

  for (const d of daily) {
    if (!known.has(d.code)) continue
    const c = cell(d.code, d.day ? String(d.day).slice(0, 10) : NO_DAY)
    c.visits += Number(d.visits) || 0
    c.signupStarts += Number(d.signup_starts) || 0
    c.signups += Number(d.signups) || 0
    c.firstOpens += Number(d.first_opens) || 0
    c.day3 += Number(d.day3) || 0
    c.day7 += Number(d.day7) || 0
    c.trials += Number(d.trials) || 0
    c.subsMonthly += Number(d.subs_monthly) || 0
    c.subsAnnual += Number(d.subs_annual) || 0
  }

  // O que as contas autorizadas mostram, por dia: nunca menos que isso.
  const linkedSignups = new Map(), linkedTrials = new Map()
  const bump = (map, code, day) => map.set(`${code}|${day}`, (map.get(`${code}|${day}`) ?? 0) + 1)
  const perCode = new Map(links.map(l => [l.code, { linked: 0, paid: 0, trialsLinked: 0, trialToPaid: 0 }]))
  const lateAdds = [] // [code, dia, soma]: entram depois da comparação com o aparelho
  for (const a of accounts) {
    const agg = perCode.get(a.code)
    if (!agg) continue
    const inPeriod = a.day !== null
    if (inPeriod) {
      agg.linked += 1
      if (a.paid) agg.paid += 1
      bump(linkedSignups, a.code, a.day ?? NO_DAY)
    }
    const trialDay = a.trialDay ?? (a.trial && inPeriod && a.day === undefined ? NO_DAY : null)
    if (trialDay) {
      agg.trialsLinked += 1
      if (a.converted ?? (a.trial && a.paid)) agg.trialToPaid += 1
      // Depois da janela do aparelho, só a conta sabe: soma direto.
      if (a.trialLate) lateAdds.push([a.code, trialDay, 'trials'])
      else bump(linkedTrials, a.code, trialDay)
    }
  }
  // As duas fontes contam a mesma pessoa, às vezes em dias diferentes (o
  // aparelho avisa quando o app abre; a conta guarda o dia do fato). Então a
  // comparação é pelo total do anúncio no período, nunca dia a dia: só o que
  // FALTAR no total entra, nos dias em que as contas mostram mais.
  const topUp = (metric, linked) => {
    const byCode = new Map()
    for (const [key, n] of linked) {
      const [code, day] = key.split('|')
      if (!byCode.has(code)) byCode.set(code, [])
      byCode.get(code).push([day, n])
    }
    for (const [code, list] of byCode) {
      let counted = 0
      for (const c of cells.values()) if (c.code === code) counted += c[metric]
      let missing = list.reduce((sum, [, n]) => sum + n, 0) - counted
      for (const [day, n] of list.sort((a, b) => a[0].localeCompare(b[0]))) {
        if (missing <= 0) break
        const c = cell(code, day)
        const add = Math.min(missing, Math.max(0, n - c[metric]))
        c[metric] += add
        missing -= add
      }
    }
  }
  topUp('signups', linkedSignups)
  topUp('trials', linkedTrials)

  // O livro de pagamentos: contagens e dinheiro. Assinaturas novas de um
  // anúncio nunca ficam abaixo do que o livro mostra para ele no período.
  const ledgerNew = { subsMonthly: new Map(), subsAnnual: new Map() }
  const allNew = { subsMonthly: {}, subsAnnual: {} } // todas as contas, por dia
  for (const e of events) {
    if (!['new', 'renewal', 'cancel', 'refund'].includes(e.kind)) continue
    const code = known.has(e.code) ? e.code : UNKNOWN_CODE
    const c = cell(code, e.day)
    if (e.kind === 'new') {
      const metric = e.plan === 'annual' ? 'subsAnnual' : 'subsMonthly'
      allNew[metric][e.day] = (allNew[metric][e.day] ?? 0) + 1
      if (code !== UNKNOWN_CODE && e.late) lateAdds.push([code, e.day, metric])
      else if (code !== UNKNOWN_CODE) bump(ledgerNew[metric], code, e.day)
    } else if (e.kind === 'renewal') c.renewals += 1
    else if (e.kind === 'cancel') c.cancels += 1
    else if (e.kind === 'refund') c.refunds += 1
    addMoney(c.revenue, e)
  }
  topUp('subsMonthly', ledgerNew.subsMonthly)
  topUp('subsAnnual', ledgerNew.subsAnnual)
  for (const [code, day, metric] of lateAdds) cell(code, day)[metric] += 1

  // Origem não identificada: o total de todas as contas menos o que já está
  // nos anúncios. A conta fecha no período (o total nunca passa de "todas
  // menos anúncios"), e o que sobra fica nos dias em que o total do dia é
  // maior que o dos anúncios.
  const restOf = (metric, totalByDay) => {
    const fromAds = new Map()
    let adsTotal = 0
    for (const c of cells.values()) {
      if (c.code === UNKNOWN_CODE) continue
      fromAds.set(c.day, (fromAds.get(c.day) ?? 0) + c[metric])
      adsTotal += c[metric]
    }
    const days = Object.entries(totalByDay ?? {}).map(([day, n]) => [day, Number(n) || 0]).sort((a, b) => a[0].localeCompare(b[0]))
    let left = Math.max(0, days.reduce((sum, [, n]) => sum + n, 0) - adsTotal)
    for (const [day, total] of days) {
      if (left <= 0) break
      const rest = Math.min(left, Math.max(0, total - (fromAds.get(day) ?? 0)))
      if (rest) cell(UNKNOWN_CODE, day)[metric] = rest
      left -= rest
    }
  }
  if (totalsByDay) {
    restOf('signups', totalsByDay.signups)
    restOf('trials', totalsByDay.trials)
  }
  restOf('subsMonthly', allNew.subsMonthly)
  restOf('subsAnnual', allNew.subsAnnual)

  const sumCells = code => {
    const total = { ...zeroMetrics(), revenue: {} }
    for (const c of cells.values()) {
      if (c.code !== code) continue
      for (const k of METRICS) total[k] += c[k]
      mergeMoney(total.revenue, c.revenue)
    }
    return total
  }

  const rows = links.map(l => {
    const sums = sumCells(l.code)
    const agg = perCode.get(l.code)
    const signups = Math.max(sums.signups, agg.linked)
    return {
      code: l.code, name: l.name, createdAt: l.created_at ?? null, archived: Boolean(l.archived_at), link: campaignLink(l.code),
      parentCode: l.parent_code ?? null, channel: l.channel ?? null, trialsLinked: agg.trialsLinked,
      ...sums, signups,
      subs: sums.subsMonthly + sums.subsAnnual,
      linked: agg.linked, paid: agg.paid, trialToPaid: agg.trialToPaid,
      signupRate: pct(signups, sums.visits),
      paidRate: pct(agg.paid, agg.linked),
      trialToPaidRate: pct(agg.trialToPaid, agg.trialsLinked),
    }
  })
  const sumRows = list => {
    const t = { ...zeroMetrics(), subs: 0, linked: 0, paid: 0, trialToPaid: 0, trialsLinked: 0, revenue: {} }
    for (const r of list) {
      for (const k of [...METRICS, 'subs', 'linked', 'paid', 'trialToPaid', 'trialsLinked']) t[k] += r[k] ?? 0
      mergeMoney(t.revenue, r.revenue)
    }
    return { ...t, signupRate: pct(t.signups, t.visits), paidRate: pct(t.paid, t.linked), trialToPaidRate: pct(t.trialToPaid, t.trialsLinked) }
  }

  // Anúncio por rede: os códigos das redes saem da lista e entram no
  // anúncio — os números dele passam a ser a soma (o próprio código do
  // anúncio, se alguém usou, mais as redes) e `channels` traz cada rede.
  const byCode = new Map(rows.map(r => [r.code, r]))
  const kids = new Map()
  for (const r of rows) {
    if (!r.parentCode || !byCode.has(r.parentCode)) continue
    if (!kids.has(r.parentCode)) kids.set(r.parentCode, [])
    kids.get(r.parentCode).push(r)
  }
  const order = id => CHANNELS.findIndex(c => c.id === id)
  const grouped = rows.filter(r => !(r.parentCode && byCode.has(r.parentCode))).map(r => {
    const list = kids.get(r.code)
    if (!list) return r
    const channels = list.sort((a, b) => order(a.channel) - order(b.channel)).map(k => ({ ...k, name: r.name }))
    const own = METRICS.some(k => r[k]) || r.linked > 0 || Object.keys(r.revenue).length > 0
    if (own) channels.push({ ...r, channel: 'other' })
    return { ...r, ...sumRows([r, ...list]), channels }
  })
  grouped.sort((a, b) => Number(a.archived) - Number(b.archived) || b.signups - a.signups || b.visits - a.visits || a.code.localeCompare(b.code))

  const unknownSums = sumCells(UNKNOWN_CODE)
  const unknown = { code: UNKNOWN_CODE, ...unknownSums, subs: unknownSums.subsMonthly + unknownSums.subsAnnual }
  for (const k of UNKNOWN_BLANK) unknown[k] = null

  const days = [...cells.values()]
    .filter(c => c.day !== NO_DAY && (METRICS.some(k => c[k]) || Object.keys(c.revenue).length))
    .map(c => (c.code === UNKNOWN_CODE ? { ...c, ...Object.fromEntries(UNKNOWN_BLANK.map(k => [k, null])) } : c))
    .sort((a, b) => b.day.localeCompare(a.day) || Number(a.code === UNKNOWN_CODE) - Number(b.code === UNKNOWN_CODE) || a.code.localeCompare(b.code))

  const currencies = [...new Set([...rows, unknown].flatMap(r => Object.keys(r.revenue)))].sort((a, b) => Number(b === 'brl') - Number(a === 'brl') || a.localeCompare(b))
  // totalsActive: o total só dos anúncios à vista (sem os arquivados), para
  // a linha "Total" bater com as linhas da tabela quando eles estão ocultos.
  return { rows: grouped, unknown, totals: sumRows(grouped), totalsActive: sumRows(grouped.filter(r => !r.archived)), days, currencies }
}

// O relatório como sai do servidor: sem valores em dinheiro (2026-12-23 — a
// área Campanhas não mostra receita para ninguém). As contagens ficam
// (assinaturas, renovações, cancelamentos, reembolsos); só os valores saem.
export function withoutMoney(report) {
  const strip = r => {
    if (!r) return r
    const { revenue, ...rest } = r
    return rest.channels ? { ...rest, channels: rest.channels.map(strip) } : rest
  }
  return {
    ...report,
    rows: (report.rows ?? []).map(strip),
    totals: strip(report.totals),
    totalsActive: strip(report.totalsActive),
    unknown: strip(report.unknown),
    days: (report.days ?? []).map(strip),
    currencies: [],
  }
}

// ── Planilhas ───────────────────────────────────────────────────────────
// `L`: os rótulos ({ code, name, link, unknown, visits, ..., received:
// (plano, moeda) => texto, refunded: (plano, moeda) => texto }).
const CSV_METRICS = ['visits', 'signupStarts', 'signups', 'firstOpens', 'day3', 'day7', 'trials', 'subsMonthly', 'subsAnnual', 'renewals', 'cancels', 'refunds']
const cents = n => Math.round(Number(n) || 0) / 100
const blank = v => (v === null || v === undefined ? '' : v)

// Os planos com valor no relatório: mensal e anual sempre; 'other' (cobrança
// cujo plano não deu para identificar) só quando existe algum valor.
export function revenuePlans(report) {
  const all = [...(report?.rows ?? []), ...(report?.unknown ? [report.unknown] : [])]
  const hasOther = all.some(r => Object.values(r.revenue ?? {}).some(byPlan => (byPlan.other?.received ?? 0) || (byPlan.other?.refunded ?? 0)))
  return hasOther ? [...PLANS, 'other'] : PLANS
}
function moneyColumns(currencies, plans) {
  return currencies.flatMap(cur => plans.flatMap(plan => [['received', plan, cur], ['refunded', plan, cur]]))
}
function moneyHead(currencies, plans, L) {
  return moneyColumns(currencies, plans).map(([side, plan, cur]) => L[side](plan, cur.toUpperCase()))
}
function moneyCells(revenue, currencies, plans) {
  return moneyColumns(currencies, plans).map(([side, plan, cur]) => cents(revenue?.[cur]?.[plan]?.[side]))
}

// Uma linha por anúncio (totais do período) + origem não identificada.
export function reportCsvRows(report, L) {
  const currencies = report.currencies ?? []
  const plans = revenuePlans(report)
  return [
    [L.code, L.name, L.channel ?? '', L.link, ...CSV_METRICS.map(k => L[k]), L.linked, L.trialToPaid, L.paid, ...moneyHead(currencies, plans, L)],
    ...report.rows.flatMap(r => [r, ...(r.channels ?? [])].map(x => [x.code, x.name, x === r ? (r.channels ? (L.allChannels ?? '') : '') : (L.channelName?.(x.channel) ?? x.channel), x.link, ...CSV_METRICS.map(k => blank(x[k])), x.linked, x.trialToPaid, x.paid, ...moneyCells(x.revenue, currencies, plans)])),
    ...(report.unknown ? [['', L.unknown, '', '', ...CSV_METRICS.map(k => blank(report.unknown[k])), '', '', '', ...moneyCells(report.unknown.revenue, currencies, plans)]] : []),
  ]
}

// Uma linha por dia e por anúncio (só dias com movimento).
export function dailyCsvRows(report, L) {
  const currencies = report.currencies ?? []
  const plans = revenuePlans(report)
  const names = new Map(report.rows.flatMap(r => [r, ...(r.channels ?? [])]).map(r => [r.code, r.name]))
  return [
    [L.day, L.code, L.name, ...CSV_METRICS.map(k => L[k]), ...moneyHead(currencies, plans, L)],
    ...(report.days ?? []).map(d => [d.day, d.code, d.code === UNKNOWN_CODE ? L.unknown : (names.get(d.code) ?? ''), ...CSV_METRICS.map(k => blank(d[k])), ...moneyCells(d.revenue, currencies, plans)]),
  ]
}

// ── Contato publicitário ────────────────────────────────────────────────
// contacts: [{ name, email, phone, byEmail, byPhone, since }] — só de quem
// autorizou. O e-mail só sai para quem escolheu e-mail; o telefone, para
// quem escolheu telefone/WhatsApp.
export function contactsCsvRows(contacts, L) {
  return [
    [L.name, L.email, L.phone, L.channels, L.since],
    ...contacts.map(c => [
      c.name ?? '', c.byEmail ? (c.email ?? '') : '', c.byPhone ? (c.phone ?? '') : '',
      [c.byEmail ? L.channelEmail : null, c.byPhone ? L.channelPhone : null].filter(Boolean).join(' + '),
      c.since ?? '',
    ]),
  ]
}

export const AD_CONTACT_PURPOSES = ['ad_contact_email', 'ad_contact_phone']

// Monta a lista a partir do registro de consentimento (vale a resposta mais
// recente de cada pessoa em cada canal). Entra quem tem pelo menos um canal
// ligado; telefone sem número guardado não conta como canal.
//   consents: [{ user_id, purpose, granted, created_at }] em ordem de data
//   phones:   [{ user_id, phone }]   profiles: [{ user_id, name, deleted_at }]
//   users:    [{ id, email, name }]
export function buildContacts({ consents = [], phones = [], profiles = [], users = [] } = {}) {
  const latest = new Map()
  for (const c of [...consents].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))) {
    if (!AD_CONTACT_PURPOSES.includes(c.purpose)) continue
    if (!latest.has(c.user_id)) latest.set(c.user_id, {})
    latest.get(c.user_id)[c.purpose] = c
  }
  const phoneOf = new Map(phones.map(p => [p.user_id, p.phone]))
  const profileOf = new Map(profiles.map(p => [p.user_id, p]))
  const userOf = new Map(users.map(u => [u.id, u]))
  const out = []
  for (const [userId, answers] of latest) {
    const user = userOf.get(userId)
    const profile = profileOf.get(userId)
    if (!user || profile?.deleted_at) continue
    const byEmail = answers.ad_contact_email?.granted === true && !!user.email
    const phone = phoneOf.get(userId) ?? ''
    const byPhone = answers.ad_contact_phone?.granted === true && !!phone
    if (!byEmail && !byPhone) continue
    const since = [byEmail ? answers.ad_contact_email.created_at : null, byPhone ? answers.ad_contact_phone.created_at : null].filter(Boolean).sort()[0]
    out.push({ name: profile?.name || user.name || '', email: byEmail ? user.email : '', phone: byPhone ? phone : '', byEmail, byPhone, since: String(since ?? '').slice(0, 10) })
  }
  return out.sort((a, b) => b.since.localeCompare(a.since) || a.name.localeCompare(b.name))
}

// Telefone do contato publicitário: só dígitos, com + opcional na frente.
// '' quando não parece um telefone (de 10 a 15 dígitos).
export function cleanPhone(raw) {
  const text = String(raw ?? '').trim()
  const digits = text.replace(/\D/g, '')
  if (digits.length < 10 || digits.length > 15) return ''
  return `${text.startsWith('+') ? '+' : ''}${digits}`
}
