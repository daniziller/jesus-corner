// As cinco áreas do painel do admin: Pessoas (api/_lib/peopleView.js), Caixa
// de entrada (inboxView.js), "Quem continua voltando" (returnView.js) e a
// arrumação das telas (src/admin/areasMath.js).
// node scripts/test-admin-areas.mjs
import { readFileSync } from 'node:fs'
import { buildPeople } from '../api/_lib/peopleView.js'
import { averageCaseHours, buildWaiting, buildResolved, buildPastDue } from '../api/_lib/inboxView.js'
import { buildReturning } from '../api/_lib/returnView.js'
import { buildToday } from '../api/_lib/todayView.js'
import { AREAS, DETAIL_AREA, GROUP_FILTERS, PEOPLE_FILTERS, REPORTS, areaOf, averageMembers, caseCount, countGroups, countPeople, filterGroups, filterPeople, inboxCount, isDetail, nextCase } from '../src/admin/areasMath.js'
import { peopleRight } from '../src/admin/hojeMath.js'
import { groupsRows, numbersRows } from '../src/admin/planilhas.js'
import { formatAmount } from '../src/billing/formatAmount.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// ── O mapa ──
const areas = AREAS.map(a => a.id)
check('cinco áreas', areas, ['today', 'people', 'groups', 'inbox', 'reports'])
// As 15 abas de antes. "users" virou a própria área Pessoas; "ai" e
// "moderation" viraram a Caixa, com o caso na gaveta. "campaigns" e
// "marketing" foram para o painel de Marketing (test-aba-marketing.mjs).
const ANTIGAS = { today: 'today', groups: 'groups', activity: 'people', subscriptions: 'people', access: 'people', invites: 'people', messages: 'inbox', onboarding: 'reports', aiCost: 'reports', overview: 'reports' }
check('toda aba antiga tem uma área', Object.entries(ANTIGAS).filter(([aba, area]) => areaOf(aba) !== area), [])
check('uma tela de detalhe não é área, e a área é ela mesma', [Object.keys(DETAIL_AREA).filter(d => areas.includes(d)), areas.map(areaOf), isDetail('people'), isDetail('access')], [[], areas, false, true])
check('todo relatório é da área Relatórios, e nenhum ficou de fora', [REPORTS.filter(r => DETAIL_AREA[r] !== 'reports'), Object.keys(DETAIL_AREA).filter(d => DETAIL_AREA[d] === 'reports' && !REPORTS.includes(d))], [[], []])

// ── Pessoas ── meio-dia de Brasília em 20/dez.
const now = new Date('2026-12-20T15:00:00Z')
const user = (id, name, created, signIn = created) => ({ id, email: `${id}@x.com`, user_metadata: { name }, created_at: created, last_sign_in_at: signIn })
const users = [
  user('ana', 'Ana Lídia', '2026-11-01T10:00:00Z'), user('bia', 'Bia', '2026-12-10T10:00:00Z'), user('caio', 'Caio', '2026-12-20T12:00:00Z'),
  user('davi', 'Davi', '2026-10-01T10:00:00Z'), user('eva', undefined, '2026-09-01T10:00:00Z'), user('fabio', 'Fábio', '2026-09-01T10:00:00Z'),
  user('gil', 'Gil', '2026-08-01T10:00:00Z'), user('hugo', 'Hugo', '2026-08-02T10:00:00Z'),
]
const base = { access_type: 'recurring', status: 'active', cancel_at_period_end: false }
const subscriptions = [
  { ...base, user_id: 'ana', plan: 'annual', billing_provider: 'apple', amount_cents: 19990, currency: 'brl', created_at: '2026-12-01T10:00:00Z' },
  { ...base, user_id: 'bia', plan: 'monthly', billing_provider: 'stripe', amount_cents: 2190, currency: 'brl', cancel_at_period_end: true, current_period_end: '2027-01-10T10:00:00Z', created_at: '2026-12-15T10:00:00Z' },
  { ...base, user_id: 'fabio', status: 'past_due', plan: 'monthly', billing_provider: 'stripe', amount_cents: 2190, currency: 'brl', current_period_end: '2026-12-18T10:00:00Z', created_at: '2026-10-01T10:00:00Z' },
  { user_id: 'davi', access_type: 'lifetime', status: 'active', created_at: '2026-10-01T10:00:00Z' },
  { ...base, user_id: 'gil', status: 'canceled', created_at: '2026-08-10T10:00:00Z' },
]
const trials = [{ user_id: 'caio', started_at: '2026-12-20T12:05:00Z', ends_at: '2026-12-23T12:05:00Z' }]
const origins = [
  { user_id: 'ana', signup_platform: 'app_store', last_platform: 'web', last_seen_at: '2026-12-20T14:00:00Z' },
  { user_id: 'bia', signup_platform: 'web', last_platform: 'web', last_seen_at: '2026-12-19T09:00:00Z' },
]
const events = [{ user_id: 'gil', kind: 'new' }, { user_id: 'hugo', kind: 'new' }, { user_id: null, kind: 'cancel' }]
// Leu ontem, mesmo sem a conta ter entrado de novo.
const chapters = [{ id: 1, user_id: 'fabio', livro: 'João', capitulo: 1, created_at: '2026-12-19T20:00:00Z' }]
const { people } = buildPeople({ users, subscriptions, events, trials, origins, chapters, now })
const listas = Object.fromEntries(people.map(p => [p.userId, p.lists]))
check('cada pessoa nas listas certas', listas, {
  ana: ['subscribers'], caio: ['trials', 'new'], fabio: ['pastDue'], bia: ['subscribers', 'canceling'],
  davi: ['grants', 'inactive'], eva: ['inactive'], hugo: ['left', 'inactive'], gil: ['left', 'inactive'],
})
check('todas as contas, a mais recente antes', people.map(p => p.userId), ['ana', 'caio', 'fabio', 'bia', 'davi', 'eva', 'hugo', 'gil'])
check('último uso: o app aberto, a leitura ou a entrada, o que for mais novo', [people[0].lastAt, people[2].lastAt], ['2026-12-20T14:00:00Z', '2026-12-19T20:00:00.000Z'])
const counts = countPeople(people)
check('o número do filtro é o tamanho da lista que ele abre', PEOPLE_FILTERS.filter(f => counts[f] !== filterPeople(people, f).length), [])
check('nenhuma lista sem filtro', [...new Set(people.flatMap(p => p.lists))].filter(l => !PEOPLE_FILTERS.includes(l)), [])
const hoje = buildToday({ users, subscriptions, trials, origins, chapters, now, days: 1 })
check('os mesmos números da tela Hoje', ['subscribers', 'trials', 'pastDue', 'canceling'].map(k => [counts[k], hoje.lists[k].total]), [[2, 2], [1, 1], [1, 1], [1, 1]])
const ids = (f, q) => filterPeople(people, f, q).map(p => p.userId)
check('busca por nome sem acento e por e-mail', [ids('all', 'lidia'), ids('all', ' FABIO '), ids('all', 'eva@x'), ids('trials', 'ana')], [['ana'], ['fabio'], ['eva'], []])
check('paradas: quem tem Premium antes', ids('inactive')[0], 'davi')
for (const lang of ['pt', 'en']) {
  const de = ns => (key, vars) => (STRINGS[lang].admin[ns][key] ?? `?${key}`).replace(/\{(\w+)\}/g, (_, k) => vars?.[k])
  const c = { now, lang, T: de('today'), R: de('recent'), money: formatAmount }
  check(`${lang}: o lado direito tem texto em todo filtro`, PEOPLE_FILTERS.flatMap(f => filterPeople(people, f).flatMap(p => peopleRight(f, p, c))).filter(x => x && /\?|undefined|\{/.test(x)), [])
}
check('assinante com preço e loja; cancelando com a data', [peopleRight('subscribers', people[0], { now, lang: 'pt', T: k => k, R: k => k, money: () => 'R$' }), peopleRight('canceling', people[3], { now, lang: 'pt', T: (k, v) => `${k}:${v.date ?? v.value}`, R: k => k, money: () => 'R$' })], [['priceYear', 'store_apple'], ['accessUntil:10 de jan. de 2027', 'priceMonth:R$']])

// ── Caixa de entrada ──
const espera = {
  users,
  messageReports: [{ id: 'm1', reason: 'propaganda', created_at: '2026-12-19T10:00:00Z', group: { name: 'Jovens' } }],
  adminReports: [{ id: 'p1', category: 'member', created_at: '2026-12-16T10:00:00Z', group: { name: 'Jovens' } }],
  answerReports: [{ id: 'r1', question: 'Q', created_at: '2026-12-17T10:00:00Z' }],
  contacts: [{ id: 'c1', name: 'Bia', email: 'BIA@x.com', message: 'Oi', created_at: '2026-12-18T10:00:00Z' }],
  alerts: [{ id: 'a1', kind: 'denuncia', title: 'x', created_at: '2026-12-01T10:00:00Z' }, { id: 'a2', kind: 'crescimento', title: 'G', created_at: '2026-12-20T10:00:00Z' }],
}
const waiting = buildWaiting(espera)
check('tudo numa lista só, o que espera há mais tempo antes; a denúncia não entra duas vezes', waiting.map(w => w.id), ['p1', 'r1', 'c1', 'm1', 'a2'])
check('resposta reportada abre na gaveta; Fale Conosco acha a conta', [waiting[1].type, waiting[2].userId], ['answer', 'bia'])
check('Hoje e Caixa mostram a mesma lista', JSON.stringify(buildToday({ ...espera, now, days: 1 }).attention) === JSON.stringify(waiting), true)
const due = buildPastDue({ users, subscriptions, trials, now })
check('pagamento recusado', due.map(d => [d.userId, d.status, d.store]), [['fabio', 'paid', 'stripe']])
check('o número da Caixa soma o que espera e os pagamentos', [inboxCount({ waiting, pastDue: { total: due.length } }), inboxCount(null)], [6, 0])
const resolved = buildResolved({
  users,
  messageReports: [{ id: 'm9', reason: 'propaganda', decision: 'archived', decided_at: '2026-12-10T10:00:00Z', created_at: '2026-12-01T10:00:00Z' }],
  answerReports: [{ id: 'r9', question: 'Q', status: 'dismissed', reviewed_at: '2026-12-12T10:00:00Z', created_at: '2026-12-01T10:00:00Z' }],
  contacts: [{ id: 'c9', name: 'Bia', email: 'x@y.com', message: 'Oi', admin_reply: 'Olá', replied_at: '2026-12-11T10:00:00Z', created_at: '2026-12-02T10:00:00Z' }],
})
check('resolvidas: a mais recente antes, com a resposta e a decisão', resolved.map(r => [r.id, r.resolved, r.reply ?? r.decision ?? r.answerStatus]), [['r9', true, 'dismissed'], ['c9', true, 'Olá'], ['m9', true, 'archived']])

// ── Quem continua voltando ──
const novo = (id, created) => ({ id, email: `${id}@x.com`, user_metadata: { name: id }, created_at: created })
const volta = buildReturning({
  now,
  users: [novo('x', '2026-11-29T15:00:00Z'), novo('y', '2026-11-29T15:00:00Z'), novo('z', '2026-12-18T15:00:00Z'), novo('velho', '2026-01-01T10:00:00Z')],
  sessions: [{ user_id: 'x', created_at: '2026-12-07T10:00:00Z' }, { user_id: 'velho', created_at: '2026-12-07T10:00:00Z' }],
  chapters: [{ user_id: 'x', created_at: '2026-12-08T10:00:00Z' }, { user_id: 'y', created_at: '2026-11-30T10:00:00Z' }],
})
check('só as contas das últimas 12 semanas', volta.accounts, 3)
check('semana 1: x voltou, y só usou na semana do cadastro, z ainda não teve a semana', [volta.weeks[0].eligible, volta.weeks[0].pct, volta.weeks[0].list.total, volta.weeks[0].list.rows.map(r => [r.userId, r.at])], [2, 50, 1, [['x', '2026-12-08T10:00:00.000Z']]])
check('semana ainda não completa não entra', [volta.weeks[1].eligible, volta.weeks[2].eligible, volta.weeks[2].pct], [2, 0, null])

// ── Grupos ──
const grupos = [
  { id: 'g1', name: 'Jovens da Vila', adminName: 'Débora Reis', memberCount: 9 },
  { id: 'g2', name: 'Igreja Central', adminName: 'Caleb', memberCount: 60, flagged: true },
  { id: 'g3', name: 'Família', adminName: '', memberCount: 3, stopped: true },
]
check('os sinalizados vêm antes; em Maiores, o tamanho manda', [filterGroups(grupos).map(x => x.id), filterGroups(grupos, 'largest').map(x => x.id), filterGroups(grupos, 'stopped').map(x => x.id)], [['g2', 'g1', 'g3'], ['g2', 'g1', 'g3'], ['g3']])
check('a busca acha pelo nome e pela liderança, sem acento', [filterGroups(grupos, 'all', 'familia').map(x => x.id), filterGroups(grupos, 'all', 'debora').map(x => x.id), filterGroups(grupos, 'flagged', 'jovens')], [['g3'], ['g1'], []])
check('o número do filtro é o tamanho da lista', [countGroups(grupos), averageMembers(grupos), averageMembers([])], [{ all: 3, flagged: 1, stopped: 1 }, 24, 0])

// ── Denúncias ──
const fila = { waiting: [{ type: 'contact', id: 'c' }, { type: 'case', id: 'd1' }, { type: 'case', id: 'd2' }] }
check('depois de decidir, vem o próximo caso da fila', [nextCase(fila, 'd1')?.id, nextCase(fila, 'zz')?.id, caseCount(fila, 'd1'), nextCase({ waiting: [{ type: 'case', id: 'd1' }] }, 'd1'), nextCase(null, 'd1')], ['d2', 'd1', 1, null, null])
check('tempo médio até a decisão, em horas', [averageCaseHours([{ created_at: '2026-12-01T10:00:00Z', decided_at: '2026-12-01T14:00:00Z' }, { created_at: '2026-12-01T10:00:00Z', decided_at: '2026-12-01T12:00:00Z' }, { created_at: '2026-12-01T10:00:00Z', decided_at: null }]), averageCaseHours([{ created_at: '2026-12-01T10:00:00Z', decided_at: '2026-12-01T10:05:00Z' }]), averageCaseHours([])], [3, 1, null])

// ── Planilha ──
check('planilha dos grupos: uma linha por grupo, com todas as colunas', (l => [l.length, l.every(x => x.length === l[0].length), l[2][5]])(groupsRows(grupos)), [4, true, 'sim'])
const linhas = numbersRows({ users: { total: 3 }, subscriptions: { activeTotal: 1, mrrCents: { brl: 2190, usd: 0 } }, groups: {}, ai: {}, pastDueSubscriptions: [], onboardingFunnel: { steps: [{ step: 'plan', count: 2 }], subscribed: 1 } })
check('a planilha sai mesmo sem os blocos opcionais', [linhas[1], linhas.at(-1), linhas.every(l => l.length === 2)], [['contas_criadas', 3], ['funil_assinaram', 1], true])

// ── Servidor ──
for (const f of ['people', 'inbox', 'returning']) {
  const api = ler(`api/admin/${f}.js`)
  check(`${f}: só admin, com registro de acesso; a agência não entra`, [/await requireAdmin\(req, res\)\n\s+if \(!caller\) return/.test(api), /log: false|allowCampaignViewer/.test(api), /\.(insert|update|delete|upsert)\(/.test(api)], [true, false, false])
}
check('as duas telas fazem as mesmas buscas de espera', ['today', 'inbox'].map(f => /waitingQueries\(supabaseAdmin\)/.test(ler(`api/admin/${f}.js`))), [true, true])

// ── Telas e textos ──
const tela = ler('src/screens/AdminScreen.jsx'), detalhe = ler('src/admin/AreaDetalhe.jsx')
check('cada área tem uma tela só, a mesma nos dois tamanhos', [...tela.match(/const SCREENS = \{([^}]*)\}/)[1].matchAll(/(\w+): \w+Section/g)].map(m => m[1]), AREAS.map(x => x.id))
const telas = [...detalhe.match(/const SCREENS = \{([\s\S]*?)\n\}/)[1].matchAll(/(\w+): \w+Section/g)].map(m => m[1])
check('toda tela de detalhe abre em algum lugar', Object.keys(DETAIL_AREA).filter(d => !telas.includes(d)), [])
check('a saída do painel e o número da Caixa ficam no menu dos dois tamanhos', [/onExit, \{ 'data-sair-admin': '' \}\)/.test(tela), (tela.match(/\{exit\}/g) ?? []).length, (tela.match(/<InboxBadge /g) ?? []).length], [true, 2, 2])
const gaveta = ler('src/admin/Painel.jsx')
const abertos = ['HojePaineis', 'HojeSection', 'AreaPaineis', 'PessoaPanel', 'GrupoPanel', 'CasoPanel', 'GruposSection', 'PessoasSection', 'CaixaSection', 'RelatoriosSection', 'NumerosSection', 'Painel'].flatMap(f => [...ler(`src/admin/${f}.jsx`).matchAll(/(?:open\(|panel=\{)\{ type: '(\w+)'/g)].map(m => m[1]))
check('tudo o que se abre na gaveta tem uma tela', [...new Set(abertos)].filter(x => !gaveta.includes(`top.type === '${x}' &&`)), [])
const grupo = ler('src/admin/GrupoPanel.jsx'), caso = ler('src/admin/CasoPanel.jsx')
check('grupo: as ações que o servidor aceita, e encerrar só com o nome digitado', [[...new Set([...grupo.matchAll(/run\('(\w+)'/g)].map(m => m[1]))].filter(x => !ler('api/admin/groups.js').includes(`action === '${x}'`)), /run\('end_group'\), value\.trim\(\) !== group\.name\.trim\(\), true\)/.test(grupo)], [[], true])
check('denúncia: as 4 decisões; só arquivar dispensa o motivo; o já decidido não tem botões', [[...caso.matchAll(/botao\('(\w+)'/g)].map(m => m[1]), /botao\('archived', [^\n]*, false\)/.test(caso), /\) : !resolved && \(/.test(caso)], [['deleted_message', 'muted_user', 'blocked_account', 'archived'], true, true])
const numeros = ler('src/admin/NumerosSection.jsx')
check('números que levam à própria lista', [/m\.paid\?\.total \?\? s\.activeTotal/.test(numeros), /filter: 'subscribers'/.test(numeros), /list: due/.test(numeros)], [true, true, true])
for (const [bloco, arquivos, letra] of [['groups', ['GruposSection', 'GrupoPanel'], 'g'], ['moderation', ['CasoPanel'], 'c'], ['overview', ['NumerosSection'], 'N']]) {
  const usa = arquivos.flatMap(f => [...ler(`src/admin/${f}.jsx`).matchAll(new RegExp(`\\b${letra}\\('(\\w+)'`, 'g'))].map(m => m[1]))
  for (const lang of ['pt', 'en']) check(`${lang}: todo texto de ${bloco} existe`, [...new Set(usa)].filter(k => !(k in STRINGS[lang].admin[bloco])), [])
}
for (const lang of ['pt', 'en']) check(`${lang}: textos montados de Grupos e Números`, [...GROUP_FILTERS.flatMap(f => [`f_${f}`, `why_${f}`]), ...['people', 'tagReports', 'endNote'].flatMap(b => [`${b}One`, `${b}Many`])].filter(k => !STRINGS[lang].admin.groups[k]).concat(['None', 'One', 'Many'].filter(k => !STRINGS[lang].admin.overview[`trialsSoon${k}`])), [])
const usadas = ['Topo', 'PessoasSection', 'GruposSection', 'GrupoPanel', 'CasoPanel', 'NumerosSection', 'CaixaSection', 'RelatoriosSection', 'AreaPaineis', 'AreaDetalhe'].flatMap(f => [...ler(`src/admin/${f}.jsx`).matchAll(/\bA(?:\(lang\))?\('(\w+)'/g)].map(m => m[1])).concat([...tela.matchAll(/\bA\((?:compact \? )?'(\w+)'(?: : '(\w+)')?/g)].flatMap(m => [m[1], m[2]].filter(Boolean)))
for (const lang of ['pt', 'en']) {
  const tx = STRINGS[lang].admin.areas
  const montadas = [...areas, ...PEOPLE_FILTERS.flatMap(f => [`f_${f}`, `why_${f}`]), ...Object.keys(DETAIL_AREA).flatMap(d => [`title_${d}`, `sub_${d}`]), 'exportBusy', 'exportDone', 'exportEmpty', 'membersBtn', 'app', 'avgHoursOne', 'avgHoursMany']
  check(`${lang}: todo texto existe`, [...new Set([...usadas, ...montadas])].filter(k => typeof tx[k] !== 'string'), [])
}
check('as duas línguas têm as mesmas chaves', Object.keys(STRINGS.pt.admin.areas).filter(k => !(k in STRINGS.en.admin.areas)), [])

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes das áreas do painel passaram.')
