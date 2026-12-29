// "Assinaturas e cadastros" do painel do admin (api/_lib/recentActivity.js):
// últimas assinaturas pagas, cancelamentos, testes grátis, cortesias e
// últimos cadastros.
// node scripts/test-admin-recentes.mjs
import { readFileSync } from 'node:fs'
import { buildRecent, accountStatus, isPaidRow } from '../api/_lib/recentActivity.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

const now = new Date('2026-12-20T12:00:00Z')
const user = (id, name, created) => ({ id, email: `${id}@x.com`, user_metadata: { name }, created_at: created, email_confirmed_at: created, last_sign_in_at: created })
const users = [
  user('a', 'Ana', '2026-12-01T10:00:00Z'), user('b', 'Bia', '2026-12-10T10:00:00Z'), user('c', 'Caio', '2026-12-18T10:00:00Z'),
  user('d', 'Davi', '2026-11-01T10:00:00Z'), user('e', 'Eva', '2026-12-19T10:00:00Z'), { ...user('f', 'Fábio', '2026-12-20T09:00:00Z'), email_confirmed_at: null },
]
const subscriptions = [
  { user_id: 'a', status: 'active', access_type: 'recurring', plan: 'annual', billing_provider: 'stripe', amount_cents: 19900, currency: 'brl', cancel_at_period_end: false, created_at: '2026-12-02T10:00:00Z' },
  // Assinatura paga sem evento no livro: entra pela própria linha.
  { user_id: 'b', status: 'active', access_type: 'recurring', plan: 'monthly', billing_provider: 'apple', amount_cents: 2190, currency: 'brl', cancel_at_period_end: true, current_period_end: '2027-01-11T10:00:00Z', created_at: '2026-12-11T10:00:00Z' },
  { user_id: 'c', status: 'active', access_type: 'lifetime', plan: 'lifetime', billing_provider: 'stripe', created_at: '2026-12-18T11:00:00Z' },
  { user_id: 'd', status: 'canceled', access_type: 'recurring', plan: 'monthly', billing_provider: 'google_play', created_at: '2026-11-02T10:00:00Z' },
  { user_id: 'e', status: 'active', access_type: 'free', plan: 'free', billing_provider: 'none', current_period_end: '2027-03-19T10:00:00Z', created_at: '2026-12-19T11:00:00Z' },
]
const events = [
  { user_id: 'a', provider: 'stripe', kind: 'new', plan: 'annual', amount_cents: 19900, currency: 'brl', occurred_at: '2026-12-02T10:05:00Z' },
  { user_id: 'd', provider: 'google_play', kind: 'new', plan: 'monthly', amount_cents: 2190, currency: 'brl', occurred_at: '2026-11-02T10:05:00Z' },
  { user_id: 'd', provider: 'google_play', kind: 'cancel', plan: 'monthly', occurred_at: '2026-12-05T10:00:00Z' },
  { user_id: null, provider: 'stripe', kind: 'refund', plan: 'monthly', amount_cents: 2190, currency: 'brl', occurred_at: '2026-10-01T10:00:00Z' },
]
const trials = [
  { user_id: 'a', started_at: '2026-12-01T10:10:00Z', ends_at: '2026-12-04T10:10:00Z' },
  { user_id: 'f', started_at: '2026-12-20T09:05:00Z', ends_at: '2026-12-23T09:05:00Z' },
  { user_id: 'd', started_at: '2026-11-05T10:00:00Z', ends_at: '2026-11-08T10:00:00Z' },
]
const origins = [{ user_id: 'f', signup_platform: 'app_store', last_seen_at: '2026-12-20T09:30:00Z' }]
const r = buildRecent({ users, subscriptions, events, trials, origins, now })

// ── Últimas assinaturas ─────────────────────────────────────────────────
check('da mais recente para a mais antiga', r.subscribers.map(x => x.userId), ['b', 'a', 'd'])
check('vem com nome, e-mail, plano, loja e valor', r.subscribers[1], { userId: 'a', name: 'Ana', email: 'a@x.com', at: '2026-12-02T10:05:00Z', plan: 'annual', store: 'stripe', amountCents: 19900, currency: 'brl', state: 'active' })
check('paga sem evento no livro entra pela linha da assinatura', [r.subscribers[0].store, r.subscribers[0].at, r.subscribers[0].state], ['apple', '2026-12-11T10:00:00Z', 'canceling'])
check('quem já saiu aparece como ex-assinante', r.subscribers[2].state, 'ended')
check('cortesia e vitalício não contam como assinatura paga', r.subscribers.some(x => x.userId === 'c' || x.userId === 'e'), false)
check('quem tem evento não entra duas vezes', r.subscribers.filter(x => x.userId === 'a').length, 1)

// ── Cancelamentos ───────────────────────────────────────────────────────
check('cancelamentos e reembolsos, mais recente primeiro', r.cancellations.map(x => [x.userId, x.kind]), [['d', 'cancel'], [null, 'refund']])
check('conta apagada fica sem nome e sem e-mail', [r.cancellations[1].name, r.cancellations[1].email], [null, null])
check('vai cancelar no fim do período', r.canceling.map(x => [x.userId, x.at]), [['b', '2027-01-11T10:00:00Z']])

// ── Testes grátis ───────────────────────────────────────────────────────
check('teste: em andamento, virou assinante, terminou sem assinar', r.trials.map(x => [x.userId, x.state]), [['f', 'active'], ['a', 'converted'], ['d', 'ended']])
check('compra de ANTES do teste não conta como conversão', r.trials.find(x => x.userId === 'd').state, 'ended')

// ── Cortesias ───────────────────────────────────────────────────────────
check('cortesias e vitalícios', r.grants.map(x => [x.userId, x.kind, x.endsAt]), [['e', 'gift', '2027-03-19T10:00:00Z'], ['c', 'lifetime', null]])

// ── Cadastros ───────────────────────────────────────────────────────────
check('últimos cadastros e a situação de cada um', r.signups.map(x => [x.userId, x.status]), [['f', 'trial'], ['e', 'gift'], ['c', 'lifetime'], ['b', 'paid'], ['a', 'paid'], ['d', 'free']])
check('plataforma, último acesso e e-mail não confirmado', [r.signups[0].platform, r.signups[0].lastSeenAt, r.signups[0].confirmed], ['app_store', '2026-12-20T09:30:00Z', false])

// ── Totais ──────────────────────────────────────────────────────────────
check('totais do topo', r.totals, { subscribers7d: 0, subscribers30d: 2, cancellations30d: 1, canceling: 1, trialsActive: 1, trialsConverted: 1, trialsTotal: 3, grants: 2, signups7d: 3, signups30d: 5 })
check('limite de linhas por lista', buildRecent({ users, subscriptions, events, trials, origins, now, limit: 2 }).signups.length, 2)
check('sem dado nenhum não quebra', buildRecent({ now }).subscribers, [])

// ── Regras soltas ───────────────────────────────────────────────────────
check('pagamento atrasado ainda é assinatura paga', isPaidRow({ access_type: 'recurring', status: 'past_due' }), true)
check('teste vencido volta a ser grátis', accountStatus(null, { ends_at: '2026-12-01T00:00:00Z' }, now.getTime()), 'free')

// ── Fiação ──────────────────────────────────────────────────────────────
check('o endpoint exige admin com MFA', /await requireAdmin\(req, res\)/.test(ler('api/admin/recent.js')), true)
check('a tela abre por dentro de Pessoas, no computador e no celular', [/subscriptions: RecentSection/.test(ler('src/admin/AreaDetalhe.jsx')), ...['AdminScreen', 'AdminMobileShell'].map(f => /<AreaDetalhe section=\{section\}/.test(ler(`src/screens/${f}.jsx`)))], [true, true, true])
const usados = [...ler('src/admin/RecentSection.jsx').matchAll(/R\('([a-zA-Z0-9_]+)'/g)].map(m => m[1])
for (const lang of ['pt', 'en']) {
  const tx = STRINGS[lang].admin.recent
  check(`${lang}: todo texto fixo da tela existe`, usados.filter(k => !tx[k]), [])
  check(`${lang}: todas as etiquetas dinâmicas existem`, ['plan_monthly', 'plan_annual', 'plan_unknown', 'store_stripe', 'store_apple', 'store_google_play', 'store_none', 'store_unknown', 'state_canceling', 'state_past_due', 'state_ended', 'kind_cancel', 'kind_refund', 'trial_active', 'trial_converted', 'trial_ended', 'grant_gift', 'grant_lifetime', 'status_paid', 'status_gift', 'status_lifetime', 'status_trial', 'status_free', 'platform_web', 'platform_google_play', 'platform_app_store', 'platform_unknown', ...['subscribers', 'cancellations', 'trials', 'grants', 'signups'].flatMap(t => [`tab_${t}`, `note_${t}`])].filter(k => !tx[k]), [])
}

console.log(failures === 0 ? '\nTudo certo.' : `\n${failures} falha(s).`)
process.exit(failures === 0 ? 0 : 1)
