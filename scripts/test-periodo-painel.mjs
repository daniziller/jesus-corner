// Período das abas Campanhas e Marketing (2026-12-23): atalhos, "Este mês"
// e datas escolhidas — a regra (src/admin/periodMath.js), o servidor e a tela.
import { readFileSync } from 'node:fs'
import { resolvePeriod, rangeError, periodBody, periodFileTag, countDays, MAX_RANGE_DAYS } from '../src/admin/periodMath.js'
import { buildMarketing } from '../api/_lib/marketingView.js'
import { STRINGS } from '../src/i18n/translations.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) falhas++
  console.log(`${ok ? 'OK' : 'FALHOU'} ${label}${ok ? '' : ` — veio ${JSON.stringify(actual)}, esperado ${JSON.stringify(expected)}`}`)
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const HOJE = '2026-12-23'

// ── Regra ──────────────────────────────────────────────────────────────
check('30 dias contam hoje', resolvePeriod({ days: 30 }, HOJE), { kind: 'days', since: '2026-11-24', until: HOJE, days: 30 })
check('desde o começo: sem limite', resolvePeriod({ days: 0 }, HOJE), { kind: 'all', since: null, until: null, days: null })
check('este mês: do dia 1 até hoje', resolvePeriod({ period: 'month' }, HOJE), { kind: 'month', since: '2026-12-01', until: HOJE, days: 23 })
check('este mês no dia 1', resolvePeriod({ period: 'month' }, '2027-01-01'), { kind: 'month', since: '2027-01-01', until: '2027-01-01', days: 1 })
check('datas escolhidas', resolvePeriod({ from: '2026-11-01', to: '2026-11-30' }, HOJE), { kind: 'range', since: '2026-11-01', until: '2026-11-30', days: 30 })
check('um dia só', resolvePeriod({ from: '2026-12-10', to: '2026-12-10' }, HOJE).days, 1)
check('fim depois de hoje vira hoje', resolvePeriod({ from: '2026-12-20', to: '2027-01-10' }, HOJE), { kind: 'range', since: '2026-12-20', until: HOJE, days: 4 })
check('datas invertidas caem nos 30 dias', resolvePeriod({ from: '2026-12-10', to: '2026-12-01' }, HOJE).kind, 'days')
check('data inválida cai nos 30 dias', resolvePeriod({ from: '2026-02-30', to: '2026-03-01' }, HOJE).kind, 'days')
check('texto qualquer cai nos 30 dias', resolvePeriod({ from: "2026-12-01' or 1=1", to: HOJE }, HOJE).kind, 'days')
check('atalho fora da lista cai nos 30 dias', resolvePeriod({ days: 365 }, HOJE).days, 30)
check('Marketing não aceita "desde o começo"', resolvePeriod({ days: 0 }, HOJE, { presets: [7, 30, 90] }).kind, 'days')
check('erros das datas', [rangeError('', HOJE, HOJE), rangeError('2026-12-10', '2026-12-01', HOJE), rangeError('2026-12-24', '2026-12-30', HOJE), rangeError('2023-12-31', '2024-01-05', HOJE), rangeError('2024-01-01', HOJE, HOJE), rangeError('2026-01-01', HOJE, HOJE)], ['missing', 'order', 'future', 'tooOld', 'tooLong', null])
check(`limite de ${MAX_RANGE_DAYS} dias`, [rangeError('2025-12-23', HOJE, HOJE), rangeError('2025-12-22', HOJE, HOJE)], [null, 'tooLong'])
check('conta de dias inclui os dois', countDays('2026-02-27', '2026-03-01'), 3)
check('pedido da tela', [periodBody({ days: 7 }), periodBody({ month: true }), periodBody({ from: '2026-12-01', to: '2026-12-15' })], [{ days: 7 }, { period: 'month' }, { from: '2026-12-01', to: '2026-12-15' }])
check('nome da planilha', ['days', 'all', 'month', 'range'].map(k => periodFileTag({ kind: k, days: 30, since: '2026-12-01', until: '2026-12-15' })), ['30d', 'tudo', 'mes-2026-12', '2026-12-01_2026-12-15'])

// ── Marketing com datas escolhidas ─────────────────────────────────────
const now = new Date('2026-12-23T15:00:00Z')
const users = [
  { id: 'a', created_at: '2026-11-05T15:00:00Z' }, // antes do período
  { id: 'b', created_at: '2026-11-12T15:00:00Z' }, // no período
  { id: 'c', created_at: '2026-11-18T15:00:00Z' }, // no período
  { id: 'd', created_at: '2026-12-02T15:00:00Z' }, // depois do período
]
const m = buildMarketing({ users, now, period: { kind: 'range', since: '2026-11-10', until: '2026-11-20', days: 11 } })
check('Marketing: só os cadastros do período', m.signups.inPeriod, 2)
check('Marketing: período anterior do mesmo tamanho', m.signups.prevPeriod, 1)
check('Marketing: um ponto por dia do período', [m.signups.byDay.length, m.signups.byDay[0].day, m.signups.byDay.at(-1).day], [11, '2026-11-10', '2026-11-20'])
check('Marketing: devolve o período usado', m.period, { kind: 'range', since: '2026-11-10', until: '2026-11-20', days: 11 })
check('Marketing: sem período, últimos 30 dias como antes', buildMarketing({ users, now, days: 30 }).signups.inPeriod, 1)

// ── Servidor e tela ────────────────────────────────────────────────────
const camp = src('api/admin/campaigns.js')
check('Campanhas: servidor resolve o período', /resolvePeriod\(body, brazilToday\(\)\.dateKey/.test(camp), true)
check('Campanhas: corta o fim do período nos números por dia', /r\.lte\('day', until\)/.test(camp), true)
check('Campanhas: corta o fim do período nas cobranças', /r\.lt\('occurred_at', untilIso\)/.test(camp), true)
check('Campanhas: corta o fim do período nas contas', /\(!until \|\| day <= until\)/.test(camp), true)
const mkt = src('api/admin/marketing.js')
check('Marketing: servidor resolve o período', /resolvePeriod\(req\.body, today, \{ presets: MARKETING_PERIODS \}\)/.test(mkt), true)
for (const f of ['src/admin/CampaignsSection.jsx', 'src/admin/MarketingSection.jsx']) {
  check(`${f}: usa o PeriodPicker`, /<PeriodPicker /.test(src(f)), true)
  check(`${f}: pede com periodBody`, /periodBody\(period\)/.test(src(f)), true)
}
const pt = STRINGS.pt.admin.period, en = STRINGS.en.admin.period
check('textos do período em pt e en', Object.keys(pt).sort().join() === Object.keys(en).sort().join() && Object.keys(pt.error).join() === Object.keys(en.error).join(), true)

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
