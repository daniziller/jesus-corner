// Painel do admin: contas criadas, quem paga por loja e de onde vêm as
// contas (api/_lib/accountMetrics.js, 0100_origem_da_conta.sql,
// src/analytics/accountPlatform.js).
// node scripts/test-metricas-contas.mjs
import { readFileSync } from 'node:fs'
import { summarizeAccounts, countByOrigin, paidByStore } from '../api/_lib/accountMetrics.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// ── Contas criadas ──
check('hoje, 7 e 30 dias', summarizeAccounts(42, [
  { day: '2026-11-01', count: 9 }, // 41 dias: fora
  { day: '2026-11-20', count: 4 },
  { day: '2026-12-06', count: 3 }, // 6 dias: dentro dos 7
  { day: '2026-12-05', count: 5 }, // 7 dias: fora dos 7
  { day: '2026-12-12', count: '2' },
], '2026-12-12'), { total: 42, today: 2, last7d: 5, last30d: 14 })
check('sem dados', summarizeAccounts(null, null, '2026-12-12'), { total: 0, today: 0, last7d: 0, last30d: 0 })

// ── Origem ──
check('conta por origem e por último lugar', countByOrigin([
  { signup_platform: 'google_play', last_platform: 'google_play' },
  { signup_platform: 'web', last_platform: 'google_play' },
  { signup_platform: 'app_store', last_platform: null },
  { signup_platform: 'unknown', last_platform: 'web' },
  { signup_platform: 'outra coisa', last_platform: 'x' },
]), { signup: { google_play: 1, app_store: 1, web: 1, unknown: 2 }, lastSeen: { google_play: 2, app_store: 0, web: 1 } })

// ── Pagando agora ──
check('só recorrente ativa conta; vitalício à parte; teste grátis, cortesia e cancelada ficam fora', paidByStore([
  { access_type: 'recurring', status: 'active', billing_provider: 'google_play' },
  { access_type: 'recurring', status: 'active', billing_provider: 'apple' },
  { access_type: 'recurring', status: 'active', billing_provider: 'stripe' },
  { access_type: 'recurring', status: 'active', billing_provider: null },
  { access_type: 'recurring', status: 'trialing', billing_provider: 'stripe' },
  { access_type: 'recurring', status: 'canceled', billing_provider: 'google_play' },
  { access_type: 'recurring', status: 'past_due', billing_provider: 'stripe' },
  { access_type: 'free', status: 'active' },
  { access_type: 'lifetime', status: 'active' },
]), { total: 4, lifetime: 1, byStore: { google_play: 1, apple: 1, stripe: 2 } })

// ── Banco ──
const sql = ler('supabase/migrations/0100_origem_da_conta.sql')
check('tabela à parte, com RLS e sem policies (amigos não leem)', /enable row level security/.test(sql) && !/create policy/.test(sql), true)
check('conta apagada leva a origem junto', /references auth\.users \(id\) on delete cascade/.test(sql), true)
check('a RPC usa auth.uid(), não um id vindo do app', /uid uuid := auth\.uid\(\)/.test(sql) && !/p_user/.test(sql), true)
check('a origem não muda depois de gravada (só o último lugar)', /on conflict \(user_id\) do update\s+set last_platform = excluded\.last_platform,\s+last_seen_at = excluded\.last_seen_at;/.test(sql), true)
check('anônimo não chama a RPC', /revoke execute on function public\.record_account_platform\(text\) from public, anon;/.test(sql), true)
check('contas antigas: assinante da loja ganha a origem da loja, o resto fica "unknown"', /billing_provider = 'google_play'\) then 'google_play'/.test(sql) && /else 'unknown'/.test(sql), true)

// ── App e painel ──
process.env.VITE_SUPABASE_URL ||= 'https://teste.invalid'
process.env.VITE_SUPABASE_ANON_KEY ||= 'teste'
check('o app registra a origem ao abrir com a conta', /recordAccountPlatform\(authUser\.id\)/.test(ler('src/App.jsx')), true)
const plat = ler('src/analytics/accountPlatform.js')
check('iPhone → app_store; app da Play → google_play; resto → web', /if \(ios\) return 'app_store'\s+if \(play\) return 'google_play'\s+return 'web'/.test(plat), true)
const metrics = ler('api/admin/metrics.js')
check('métricas devolvem contas, pagos e origem', /accounts: summarizeAccounts\(/.test(metrics) && /paid: paidByStore\(subs\)/.test(metrics) && /origin: originRes\.error \? null : countByOrigin/.test(metrics), true)
check('sem a tabela, o painel não quebra (origem fora da checagem de erro)', /find\(r => r\.error\)/.test(metrics) && !/groupMembersRes, originRes\]\.find/.test(metrics), true)
check('métricas trazem billing_provider das assinaturas', /amount_cents, current_period_end, created_at, updated_at, billing_provider'/.test(metrics), true)
check('cartão no painel do computador e do celular', /<AccountsCard /.test(ler('src/screens/AdminScreen.jsx')) && /<AccountsCard [^>]*compact/.test(ler('src/screens/AdminMobileShell.jsx')), true)
check('exportação de dados inclui a origem da conta', /'account_origin', 'signup_platform, last_platform, last_seen_at, created_at, campaign_code'/.test(ler('api/export-my-data.js')), true)

const { STRINGS } = await import('../src/i18n/translations.js').catch(() => ({}))
if (STRINGS) {
  const keys = o => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v).map(x => `${k}.${x}`) : [k])).sort()
  check('textos do cartão nos dois idiomas', keys(STRINGS.pt.admin.accounts), keys(STRINGS.en.admin.accounts))
}

if (failures) { console.log(`\n${failures} falha(s).`); process.exit(1) }
console.log('\nTudo certo.')
