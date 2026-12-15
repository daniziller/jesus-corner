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

// 'ok' ou o motivo: 'name' (sem nome), 'code' (formato), 'taken' (já existe).
export function validateLink({ name, code }, existingCodes = []) {
  if (!cleanName(name)) return 'name'
  if (!isValidCode(code)) return 'code'
  if (existingCodes.includes(code)) return 'taken'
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
export function codeFromSearch(search) {
  const raw = new URLSearchParams(String(search ?? '')).get('c')
  const code = normalizeCode(raw)
  return isValidCode(code) && code === String(raw ?? '').trim().toUpperCase() ? code : ''
}

export function sinceDay(days, todayKey) {
  if (!days) return null
  const d = new Date(`${todayKey}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - (days - 1))
  return d.toISOString().slice(0, 10)
}

const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null)

// links:    campaign_links ({ code, name, created_at, archived_at })
// daily:    campaign_daily do período ({ code, visits, signups })
// accounts: contas com código no período ({ code, trial, paid }) — só de
//           quem autorizou; trial = começou o teste grátis, paid = assina hoje.
export function buildReport({ links = [], daily = [], accounts = [] }) {
  const by = new Map(links.map(l => [l.code, { code: l.code, name: l.name, createdAt: l.created_at ?? null, archived: Boolean(l.archived_at), link: campaignLink(l.code), visits: 0, signups: 0, linked: 0, trials: 0, paid: 0 }]))
  for (const d of daily) {
    const row = by.get(d.code)
    if (!row) continue
    row.visits += Number(d.visits) || 0
    row.signups += Number(d.signups) || 0
  }
  for (const a of accounts) {
    const row = by.get(a.code)
    if (!row) continue
    row.linked += 1
    if (a.trial) row.trials += 1
    if (a.paid) row.paid += 1
  }
  const rows = [...by.values()].map(r => ({
    ...r,
    // Uma conta autorizada sempre é um cadastro: se o contador do dia
    // falhou, o total de cadastros nunca fica abaixo das contas ligadas.
    signups: Math.max(r.signups, r.linked),
    signupRate: pct(Math.max(r.signups, r.linked), r.visits),
    paidRate: pct(r.paid, r.linked),
  }))
  rows.sort((a, b) => Number(a.archived) - Number(b.archived) || b.signups - a.signups || b.visits - a.visits || a.code.localeCompare(b.code))
  const totals = rows.reduce((t, r) => ({ visits: t.visits + r.visits, signups: t.signups + r.signups, linked: t.linked + r.linked, trials: t.trials + r.trials, paid: t.paid + r.paid }), { visits: 0, signups: 0, linked: 0, trials: 0, paid: 0 })
  return { rows, totals: { ...totals, signupRate: pct(totals.signups, totals.visits), paidRate: pct(totals.paid, totals.linked) } }
}

// Linhas do CSV (a 1ª é o cabeçalho). `head`: os rótulos, na ordem.
export function reportCsvRows(report, head) {
  return [
    head,
    ...report.rows.map(r => [r.code, r.name, r.link, r.visits, r.signups, r.linked, r.trials, r.paid]),
  ]
}
