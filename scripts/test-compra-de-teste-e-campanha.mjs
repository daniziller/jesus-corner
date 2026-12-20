// Segurança: compras de teste da Apple restritas a uma lista (opcional) e
// passos de campanha contados uma vez por conta (migration 0123).
import { readFileSync } from 'node:fs'
import { sandboxPurchaseAllowed, sandboxAllowedEmails } from '../api/_lib/sandboxRule.js'

let failed = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) { failed++; console.log('   esperado:', JSON.stringify(expected), '\n   veio:    ', JSON.stringify(actual)) }
}
const ler = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// ── Compras de teste ────────────────────────────────────────────────────
const vazia = {}
const lista = { APPLE_SANDBOX_ALLOWED_EMAILS: ' Dona@Exemplo.com, revisao@exemplo.com ,' }
check('lista lida sem espaços nem maiúsculas', sandboxAllowedEmails(lista), ['dona@exemplo.com', 'revisao@exemplo.com'])
check('sem lista, compra de teste vale para qualquer conta (revisão da Apple)', [sandboxPurchaseAllowed({ isSandbox: true, email: 'x@y.z', env: vazia }), sandboxPurchaseAllowed({ isSandbox: true, email: null, env: vazia })], [true, true])
check('com lista, só as contas dela', ['dona@exemplo.com', 'DONA@EXEMPLO.COM', 'revisao@exemplo.com', 'outra@exemplo.com', '', null].map(email => sandboxPurchaseAllowed({ isSandbox: true, email, env: lista })), [true, true, true, false, false, false])
check('compra de verdade nunca é barrada pela lista', sandboxPurchaseAllowed({ isSandbox: false, email: 'outra@exemplo.com', env: lista }), true)
const verify = ler('api/verify-apple-purchase.js')
check('a trava roda antes de gravar a assinatura', verify.indexOf("error: 'sandbox_not_allowed'") > 0 && verify.indexOf("error: 'sandbox_not_allowed'") < verify.indexOf("billing_provider: 'apple'"), true)
check('a trava olha o ambiente da própria transação e o e-mail de quem chama', verify.includes('sandboxPurchaseAllowed({ isSandbox: environment === Environment.SANDBOX, email: caller.email })'), true)
check('.env.example explica a variável e o cuidado com a revisão', /conta de demonstração da revisão\.\nAPPLE_SANDBOX_ALLOWED_EMAILS=/.test(ler('.env.example')), true)

// ── Campanha: uma vez por conta ─────────────────────────────────────────
const m = ler('supabase/migrations/0123_passos_de_campanha_uma_vez_por_conta.sql')
const tabela = m.slice(m.indexOf('create table if not exists public.campaign_ping_counted'), m.indexOf(');', m.indexOf('create table if not exists public.campaign_ping_counted')))
check('0123: a tabela não guarda o código do anúncio', /\bcode\b/.test(tabela), false)
check('0123: some com a conta e não repete passo', /references auth\.users\(id\) on delete cascade/.test(tabela) && /primary key \(user_id, step\)/.test(tabela), true)
check('0123: RLS ligada e fechada para o app', /alter table public\.campaign_ping_counted enable row level security;/.test(m) && /revoke all on public\.campaign_ping_counted from anon, authenticated;/.test(m), true)
check('0123: só soma o que acabou de ser contado', /on conflict \(user_id, step\) do nothing\s+returning step/.test(m) && /perform public\.record_campaign_events\(p_code, ev\);/.test(m), true)
check('0123: só o servidor chama', /revoke execute on function public\.record_campaign_events_once\(uuid, text, text\[\]\) from public, anon, authenticated;/.test(m) && /to service_role;/.test(m), true)
const ping = ler('api/campaign-ping.js')
check('endpoint usa a conta de quem chamou, não o que o aparelho diz', ping.includes("rpc('record_campaign_events_once', { p_user_id: user.id, p_code: code, p_events: plan.events })"), true)
check('sem a 0123 no banco, vale a soma antiga', /PGRST202[\s\S]{0,200}rpc\('record_campaign_events', \{ p_code: code, p_events: plan\.events \}\)/.test(ping), true)
check('a tabela nova entra na exportação dos dados da pessoa', ler('api/export-my-data.js').includes("'campaign_ping_counted', 'step, counted_on', 'user_id'"), true)

if (failed) { console.log(`\n${failed} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
