// A área Campanhas não mostra receita (pedido de 2026-12-23): nem o cartão,
// nem o bloco da tabela, nem colunas de valor nas planilhas — e o servidor
// nem manda os valores. As contagens (assinaturas, renovações…) continuam.
import { readFileSync } from 'node:fs'
import { buildReport, withoutMoney, reportCsvRows, dailyCsvRows } from '../src/admin/campaignMath.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) falhas++
  console.log(`${ok ? 'OK' : 'FALHOU'} ${label}${ok ? '' : ` — veio ${JSON.stringify(actual)}, esperado ${JSON.stringify(expected)}`}`)
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const report = withoutMoney(buildReport({
  links: [{ code: 'AB', name: 'A', created_at: '2026-12-01' }, { code: 'VD', name: 'V', created_at: '2026-12-01' }, { code: 'VDME', name: 'V', created_at: '2026-12-01', parent_code: 'VD', channel: 'meta' }],
  daily: [{ code: 'AB', day: '2026-12-20', visits: 5, signups: 1 }, { code: 'VDME', day: '2026-12-20', visits: 3 }],
  accounts: [{ code: 'AB', day: '2026-12-20', trialDay: '2026-12-20', user: 'u1' }],
  events: [{ user: 'u1', code: 'AB', kind: 'subscription_started', plan: 'monthly', amount_cents: 1990, currency: 'brl', day: '2026-12-21' }],
}))
const json = JSON.stringify(report)
check('nenhum campo revenue no relatório', /"revenue"/.test(json), false)
check('nenhuma moeda listada', report.currencies, [])
check('contagens continuam', report.totals.visits, 8)
check('linhas das redes também sem valores', JSON.stringify(report.rows.find(r => r.code === 'VD')?.channels ?? []).includes('revenue'), false)

const L = new Proxy({}, { get: (_, k) => (typeof k === 'string' && ['received', 'refunded', 'channelName'].includes(k) ? (...a) => `${k}:${a.join('/')}` : String(k)) })
check('planilha por anúncio sem colunas de valor', reportCsvRows(report, L)[0].some(c => /received|refunded/.test(c)), false)
check('planilha por dia sem colunas de valor', dailyCsvRows(report, L)[0].some(c => /received|refunded/.test(c)), false)

const api = src('api/admin/campaigns.js')
check('servidor passa o relatório por withoutMoney', /return withoutMoney\(buildReport\(/.test(api), true)
const tela = src('src/admin/CampaignsSection.jsx')
check('tela sem bloco Receita', /key: 'revenue'/.test(tela), false)
check('tela sem cartão de receita', /statRevenue/.test(tela), false)
check('tela sem formatação de moeda', /style: 'currency'/.test(tela), false)
check('legenda sem receita', /'trialToPaid', 'revenue'/.test(tela), false)

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
