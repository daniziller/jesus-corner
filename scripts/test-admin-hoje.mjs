// A tela "Hoje" do painel do admin: a conta (api/_lib/todayView.js), as
// palavras (src/admin/hojeMath.js) e as ligações entre as telas.
// node scripts/test-admin-hoje.mjs
import { readFileSync } from 'node:fs'
import { buildToday, LIST_LIMIT, TODAY_PERIODS } from '../api/_lib/todayView.js'
import { canGrant, daysAgo, endsLabel, eventText, historyOf, initials, moneyText, plural, priceLabel, rowRight, whenLabel } from '../src/admin/hojeMath.js'
import { formatAmount } from '../src/billing/formatAmount.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// Meio-dia de Brasília em 20/dez.
const now = new Date('2026-12-20T15:00:00Z')
const user = (id, name, created) => ({ id, email: `${id}@x.com`, user_metadata: { name }, created_at: created, last_sign_in_at: created })
const users = [
  user('a', 'Ana', '2026-11-01T10:00:00Z'), user('b', 'Bia', '2026-12-10T10:00:00Z'), user('c', 'Caio', '2026-12-20T12:00:00Z'),
  user('d', 'Davi', '2026-10-01T10:00:00Z'), user('e', 'Eva', '2026-12-20T02:00:00Z'), user('f', 'Fábio', '2026-09-01T10:00:00Z'),
]
const base = { access_type: 'recurring', status: 'active', cancel_at_period_end: false }
const subscriptions = [
  { ...base, user_id: 'a', plan: 'annual', billing_provider: 'apple', amount_cents: 19990, currency: 'brl', created_at: '2026-12-20T13:00:00Z' },
  { ...base, user_id: 'b', plan: 'monthly', billing_provider: 'stripe', amount_cents: 2190, currency: 'brl', cancel_at_period_end: true, current_period_end: '2027-01-10T10:00:00Z', created_at: '2026-12-15T10:00:00Z' },
  { ...base, user_id: 'd', plan: 'monthly', billing_provider: 'google_play', amount_cents: 499, currency: 'usd', created_at: '2026-11-25T10:00:00Z' },
  { ...base, user_id: 'f', status: 'past_due', plan: 'monthly', billing_provider: 'stripe', amount_cents: 2190, currency: 'brl', current_period_end: '2026-12-18T10:00:00Z', created_at: '2026-10-01T10:00:00Z' },
]
const events = [
  { user_id: 'a', provider: 'apple', kind: 'new', plan: 'annual', amount_cents: 19990, currency: 'brl', occurred_at: '2026-12-20T13:00:00Z' },
  { user_id: 'b', provider: 'stripe', kind: 'new', plan: 'monthly', amount_cents: 2190, currency: 'brl', occurred_at: '2026-12-15T10:00:00Z' },
  { user_id: null, provider: 'stripe', kind: 'cancel', plan: 'monthly', occurred_at: '2026-12-20T11:00:00Z' },
]
const trials = [
  { user_id: 'c', started_at: '2026-12-20T12:05:00Z', ends_at: '2026-12-23T12:05:00Z' },
  { user_id: 'e', started_at: '2026-12-17T20:00:00Z', ends_at: '2026-12-20T20:00:00Z' },
  // Já virou assinante: não está mais em teste.
  { user_id: 'a', started_at: '2026-12-18T12:00:00Z', ends_at: '2026-12-21T12:00:00Z' },
]
const origins = [
  { user_id: 'a', signup_platform: 'app_store', last_platform: 'app_store', last_seen_at: '2026-12-20T14:58:00Z' },
  { user_id: 'b', signup_platform: 'web', last_platform: 'web', last_seen_at: '2026-12-20T09:00:00Z' },
  { user_id: 'd', signup_platform: 'google_play', last_platform: 'google_play', last_seen_at: '2026-12-16T09:00:00Z' },
  // Conta apagada não entra em "agora".
  { user_id: 'zz', last_platform: 'web', last_seen_at: '2026-12-20T14:59:00Z' },
]
const dados = {
  users, subscriptions, events, trials, origins, now,
  messageReports: [{ id: 'm1', reason: 'propaganda', created_at: '2026-12-19T10:00:00Z', group: { name: 'Jovens' } }],
  answerReports: [{ id: 'r1', question: 'Q', created_at: '2026-12-17T10:00:00Z' }],
  contacts: [{ id: 'c1', name: 'Bia', email: 'B@x.com', message: 'Oi', created_at: '2026-12-18T10:00:00Z' }],
  alerts: [{ id: 'al1', kind: 'denuncia', title: 'x', created_at: '2026-12-01T10:00:00Z' }, { id: 'al2', kind: 'crescimento', title: 'G', detail: 'd', source_id: 'g1', created_at: '2026-12-20T10:00:00Z' }],
}
const ids = l => l.rows.map(r => r.userId)
const hoje = buildToday({ ...dados, days: 1 }), semana = buildToday({ ...dados, days: 7 })

// ── Conta ──
check('todo número é o tamanho da lista que ele abre', [hoje, semana].every(d => Object.values(d.lists).every(l => l.total === l.rows.length)), true)
check('assinaturas novas de hoje e da semana', [ids(hoje.lists.newSubs), ids(semana.lists.newSubs)], [['a'], ['a', 'b']])
check('contas novas de hoje pelo dia de Brasília (02:00 UTC ainda é ontem)', ids(hoje.lists.newAccounts), ['c'])
check('assinantes em dia, sem o pagamento recusado', [ids(hoje.lists.subscribers).sort(), ids(hoje.lists.pastDue)], [['a', 'b', 'd'], ['f']])
check('receita por moeda, com a anual dividida por 12', hoje.mrrCents, { brl: Math.round(19990 / 12 + 2190), usd: 499 })
check('a lista da receita não mistura moedas', hoje.lists.revenue.rows.map(r => r.currency), ['brl', 'brl', 'usd'])
check('em teste: só quem ainda não assinou, o fim mais próximo antes', ids(hoje.lists.trials), ['e', 'c'])
check('testes que terminam hoje', hoje.trialsEndingToday, 1)
check('no app agora: últimos 5 minutos, sem conta apagada', ids(hoje.lists.online), ['a'])
check('vão cancelar', ids(hoje.lists.canceling), ['b'])
check('precisa de você: o mais antigo antes, e a denúncia não repete o aviso', hoje.attention.map(a => a.id), ['r1', 'c1', 'm1', 'al2'])
check('mensagem de quem tem conta leva à ficha', hoje.attention.find(a => a.id === 'c1').userId, 'b')
check('o que aconteceu: conta com teste no mesmo dia é uma linha só; conta apagada não abre nada',
  hoje.events.rows.map(e => [e.kind, e.userId]), [['subscribed', 'a'], ['signup_trial', 'c'], ['canceled', null]])
check('sem nada: tudo zero', [buildToday({ now }).events.total, buildToday({ now }).attention, buildToday({ now }).mrrCents], [0, [], {}])
{
  const muitos = Array.from({ length: LIST_LIMIT + 5 }, (_, i) => user(`u${i}`, `P${i}`, '2026-12-20T12:00:00Z'))
  const l = buildToday({ users: muitos, now, days: 1 }).lists.newAccounts
  check('lista grande: vem cortada, com o total certo', [l.total, l.rows.length], [LIST_LIMIT + 5, LIST_LIMIT])
}

// ── Palavras ──
const texto = area => lang => (k, vars = {}) => (STRINGS[lang].admin[area][k] ?? `admin.${area}.${k}`).replace(/\{(\w+)\}/g, (_, v) => String(vars[v]))
const T = texto('today'), R = texto('recent')
const local = (d, h, m) => new Date(2026, 11, d, h, m)
const agora = local(20, 15, 0)
check('dias de calendário', [daysAgo(local(20, 0, 5).toISOString(), agora), daysAgo(local(19, 23, 59).toISOString(), agora), daysAgo(local(21, 1, 0).toISOString(), agora)], [0, 1, -1])
check('hoje e ontem com a hora', [whenLabel(local(20, 9, 5).toISOString(), agora, 'pt', T('pt')), whenLabel(local(19, 22, 0).toISOString(), agora, 'pt', T('pt'))], ['hoje, 09:05', 'ontem, 22:00'])
check('data que falta', whenLabel(null, agora, 'pt', T('pt')), '—')
check('fim do teste', [20, 21].map(d => endsLabel(local(d, 18, 0).toISOString(), agora, 'pt', T('pt'))), ['termina hoje', 'termina amanhã'])
check('singular e plural', [0, 1, 2].map(n => plural(n, 'x')), ['xMany', 'xOne', 'xMany'])
check('preço pelo plano', priceLabel({ plan: 'annual', amountCents: 20000, currency: 'brl' }, T('pt'), formatAmount).replace(/\s/g, ' '), 'R$ 200/ano')
check('receita: reais antes, sem somar moedas; sem assinante, zero', [moneyText({ usd: 500, brl: 200 }, (v, c) => `${c}${v}`), moneyText({}, (v, c) => `${c}${v}`)], [['brl200', 'usd500'], ['brl0']])
check('iniciais', [initials('Ana Lima Reis'), initials(''), initials('b@x.com')], ['AL', '·', 'B'])
{
  const c = { now: agora, lang: 'pt', T: T('pt'), R: R('pt'), money: formatAmount }
  check('toda lista tem um lado direito escrito', Object.keys(hoje.lists).flatMap(id => (semana.lists[id].rows.flatMap(row => rowRight(id, row, c)))).filter(x => x != null && (typeof x !== 'string' || /undefined|null|NaN|admin\./.test(x))), [])
  check('todo acontecimento tem frase', semana.events.rows.map(ev => eventText(ev, c)).filter(x => !x || /undefined|admin\./.test(x)), [])
}
{
  const h = historyOf({ createdAt: '2026-12-01', trial: { startedAt: '2026-12-02', endsAt: '2099-01-01' }, billingHistory: [{ kind: 'new', at: '2026-12-03' }] }, now)
  check('história do mais novo ao mais antigo; o fim do teste só depois que chega', h.map(x => x.kind), ['bill_new', 'trial', 'signup'])
}
check('acesso grátis só para quem não paga', [null, { accessType: 'recurring', status: 'active' }, { accessType: 'recurring', status: 'canceled' }, { accessType: 'lifetime', status: 'active' }, { accessType: 'free', status: 'active' }].map(subscription => canGrant({ subscription })), [true, false, true, false, true])

// ── Textos nos dois idiomas ──
check('os dois idiomas têm as mesmas chaves', Object.keys(STRINGS.pt.admin.today).sort(), Object.keys(STRINGS.en.admin.today).sort())
for (const lang of ['pt', 'en']) {
  const c = STRINGS[lang].admin.today
  check(`cada lista tem título e explicação (${lang})`, Object.keys(hoje.lists).filter(id => !c[`list_${id}`] || !c[`why_${id}`]), [])
  check(`cada período tem os seus textos (${lang})`, TODAY_PERIODS.filter(p => !c[`period_${p}`] || !c[`in_${p}`] || !c[`lead_${p}`] || !c[`eventsNone_${p}`]), [])
}
{
  const usadas = ['Painel', 'HojePaineis', 'HojeSection', 'PessoaPanel', 'hojeMath'].flatMap(f => [...ler(`src/admin/${f}.jsx`.replace('hojeMath.jsx', 'hojeMath.js')).matchAll(/\bT\('(\w+)'/g)].map(m => m[1]))
  check('nenhum texto da tela Hoje falta', [...new Set(usadas)].filter(k => !(k in STRINGS.pt.admin.today)), [])
}

// ── Servidor e telas ──
const api = ler('api/admin/today.js')
check('só admin, com registro de acesso; a agência não entra', [/await requireAdmin\(req, res\)/.test(api), /log: false|allowCampaignViewer/.test(api)], [true, false])
const desk = ler('src/screens/AdminScreen.jsx'), mob = ler('src/screens/AdminMobileShell.jsx')
check('o painel abre na tela Hoje', [desk, mob].flatMap(x => [/useState\('today'\)/.test(x), /section === 'today' && (<div[^>]*>)?<HojeSection lang=\{lang\}/.test(x)]), [true, true, true, true])
check('todos os números seguem no painel', [/section === 'overview' && <OverviewSection/.test(desk), /section === 'overview' && <OverviewMobile/.test(mob)], [true, true])
check('a gaveta envolve as duas telas e abre grupo e caso', [desk, mob].map(x => /<PainelProvider lang=\{lang\} onOpenGroup=\{\w+\} onOpenCase=\{\w+\} onGo=\{\w+\}>/.test(x)), [true, true])
check('a lista de pessoas abre a ficha', [/<PersonRow [\s\S]{0,260}onOpen=\{openPerson\}/.test(ler('src/admin/PessoasSection.jsx')), ...[desk, mob].map(x => /<PessoasSection lang=\{lang\}/.test(x))], [true, true, true])
check('os nomes das listas antigas também abrem a ficha', ['RecentSection', 'ActivitySection', 'LiveCard'].map(f => /<PessoaNome userId=\{row\.userId\}/.test(ler(`src/admin/${f}.jsx`))), [true, true, true])
const ficha = ler('src/admin/PessoaPanel.jsx')
check('excluir pede o e-mail digitado; bloquear diz o que houve com a assinatura', [/confirmEmail: fields\.email/.test(ficha), /blockBillingNote\(result\)/.test(ficha)], [true, true])
check('o aviso vai para uma pessoa só, sem e-mail', /sendPush: true, sendEmail: false, recipientMode: 'user', recipientUserId: userId/.test(ficha), true)

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes da tela Hoje passaram.')
