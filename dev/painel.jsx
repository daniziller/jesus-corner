// dev/painel.jsx — pré-visualização das áreas do painel SÓ em
// desenvolvimento (http://localhost:5173/dev/painel.html). `vite build` só
// empacota index.html, então nada daqui vai pra produção.
//
// Renderiza as telas REAIS (dentro do PainelProvider) com pessoas
// inventadas, passadas pelas contas de verdade (api/_lib/*View.js).
//
// Uso: ?area=hoje|pessoas|caixa|relatorios|voltando|grupos|numeros · &tela=celular ·
// &lang=en · &estado=vazio|erro
import React from 'react'
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import { PainelProvider } from '../src/admin/Painel'
import HojeSection from '../src/admin/HojeSection'
import PessoasSection from '../src/admin/PessoasSection'
import CaixaSection from '../src/admin/CaixaSection'
import GruposSection from '../src/admin/GruposSection'
import NumerosSection from '../src/admin/NumerosSection'
import RelatoriosSection, { VoltandoSection } from '../src/admin/RelatoriosSection'
import { buildToday } from '../api/_lib/todayView.js'
import { buildPeople } from '../api/_lib/peopleView.js'
import { buildWaiting, buildResolved, buildPastDue } from '../api/_lib/inboxView.js'
import { buildReturning } from '../api/_lib/returnView.js'

const params = new URLSearchParams(location.search)
const lang = params.get('lang') === 'en' ? 'en' : 'pt'
const compact = params.get('tela') === 'celular'
const estado = params.get('estado')
const Area = { pessoas: PessoasSection, caixa: CaixaSection, relatorios: RelatoriosSection, voltando: VoltandoSection, grupos: GruposSection, numeros: NumerosSection }[params.get('area')] ?? HojeSection

const DAY = 86400000
const now = new Date()
const ago = ms => new Date(now.getTime() - ms).toISOString()
const MIN = 60000

const NOMES = ['Helena Prado', 'Tiago Moura', 'Rute Campos', 'Samuel Teles', 'Lídia Rocha', 'Marcos Aurélio Vasconcelos', 'Noemi Farias', 'André Luz', 'Ester Nunes', 'Caleb Ramos', 'Priscila Dias', 'Joel Antunes', 'Débora Reis', 'Mateus Lima']
const users = NOMES.map((name, i) => ({
  id: `p${i}`, email: `${name.split(' ')[0].toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')}@exemplo.com`,
  user_metadata: { name: i === 9 ? undefined : name }, created_at: ago(i < 2 ? (i + 1) * 40 * MIN : i * 5 * DAY), last_sign_in_at: ago(i * 3600000),
}))
const sub = (i, plan, provider, extra = {}) => ({ user_id: `p${i}`, status: 'active', plan, access_type: 'recurring', billing_provider: provider, amount_cents: plan === 'annual' ? 19990 : 2190, currency: 'brl', cancel_at_period_end: false, current_period_end: ago(-20 * DAY), created_at: ago(i * 2 * DAY), updated_at: ago(i * DAY), ...extra })
const subscriptions = [
  sub(2, 'annual', 'apple', { created_at: ago(25 * MIN) }), sub(3, 'monthly', 'stripe'), sub(4, 'monthly', 'google_play', { cancel_at_period_end: true }),
  sub(5, 'monthly', 'stripe', { status: 'past_due', current_period_end: ago(DAY) }), sub(6, 'monthly', 'apple', { amount_cents: 499, currency: 'usd' }),
  { user_id: 'p7', status: 'active', plan: 'lifetime', access_type: 'lifetime', created_at: ago(60 * DAY) },
]
const evento = (id, i, kind, at) => { const s = subscriptions.find(x => x.user_id === `p${i}`); return { id, user_id: i == null ? null : `p${i}`, provider: s?.billing_provider ?? 'stripe', kind, plan: s?.plan ?? 'monthly', amount_cents: s?.amount_cents ?? 2190, currency: s?.currency ?? 'brl', occurred_at: at } }
const events = [evento(1, 2, 'new', ago(25 * MIN)), evento(2, 3, 'new', ago(6 * DAY)), evento(3, 6, 'new', ago(12 * DAY)), evento(4, null, 'cancel', ago(30 * MIN)), evento(5, 8, 'refund', ago(3 * DAY))]
const trials = [{ user_id: 'p0', started_at: ago(38 * MIN), ends_at: ago(38 * MIN - 3 * DAY) }, { user_id: 'p10', started_at: ago(3 * DAY - 40 * MIN), ends_at: ago(-40 * MIN) }]
const origins = users.map((u, i) => ({ user_id: u.id, signup_platform: ['web', 'app_store', 'google_play'][i % 3], last_platform: ['web', 'app_store', 'google_play'][i % 3], last_seen_at: ago(i * i * 3 * MIN + MIN) }))
const chapters = [0, 1, 2, 2, 2, 5].map((i, n) => ({ id: n, user_id: `p${i}`, livro: 'João', capitulo: n + 1, created_at: ago((n + 5) * MIN) }))
let respondidos = []

const vazio = estado === 'vazio'
async function getAdminToday({ days }) {
  await new Promise(r => setTimeout(r, 250))
  if (estado === 'erro') throw new Error('server_error')
  if (vazio) return buildToday({ now, days })
  return buildToday({ users, subscriptions, events, trials, origins, chapters, sessions: [], now, days, ...espera() })
}
const espera = () => ({
  messageReports: [{ id: 'd1', reason: 'propaganda', created_at: ago(2 * DAY), group: { name: 'Jovens da Vila' } }],
  answerReports: [{ id: 'r1', question: 'Por que o livro de Ester não cita o nome de Deus?', created_at: ago(DAY) }],
  contacts: [{ id: 'c1', name: 'Lídia Rocha', email: 'lidia@exemplo.com', message: 'Olá! Troquei de celular e não encontro minhas anotações.\nComo faço para vê-las de novo?', created_at: ago(5 * 3600000) }],
  alerts: [{ id: 'a1', kind: 'crescimento', title: 'Grupo crescendo rápido', detail: 'O grupo Leitura em Família ganhou 24 pessoas em 7 dias.', source_id: 'g1', created_at: ago(3 * DAY) }],
})
const falha = async conta => {
  await new Promise(r => setTimeout(r, 200))
  if (estado === 'erro') throw new Error('server_error')
  return conta()
}
const getAdminPeople = () => falha(() => buildPeople(vazio ? { now } : { users, subscriptions, events, trials, origins, chapters, now }))
const getAdminInbox = () => falha(() => {
  if (vazio) return { waiting: [], pastDue: { total: 0, rows: [] }, resolved: [] }
  const rows = buildPastDue({ users, subscriptions, trials, now })
  return {
    waiting: buildWaiting({ users, ...espera() }).filter(w => !respondidos.includes(w.id)), pastDue: { total: rows.length, rows },
    resolved: buildResolved({
      users,
      messageReports: [{ id: 'd0', reason: 'cobranca', decision: 'deleted_message', decided_at: ago(4 * DAY), created_at: ago(5 * DAY), group: { name: 'Jovens da Vila' } }],
      answerReports: [{ id: 'r0', question: 'Quem escreveu Hebreus?', status: 'reviewed', reviewed_at: ago(6 * DAY), created_at: ago(7 * DAY) }],
      contacts: [{ id: 'c0', name: 'Joel Antunes', email: 'joel@exemplo.com', message: 'Como mudo o horário do lembrete?', admin_reply: 'Olá, Joel! Em Perfil, toque em Lembretes.', replied_at: ago(3 * DAY), created_at: ago(4 * DAY) }],
    }),
  }
})
const getAdminReturning = () => falha(() => buildReturning(vazio ? { now } : {
  users, subscriptions, trials, now,
  chapters: users.flatMap((u, i) => [1, 2, 3, 4, 5, 6, 7, 8].filter(w => (i + w) % 3 && w < i).map(w => ({ user_id: u.id, created_at: new Date(new Date(u.created_at).getTime() + (w * 7 + 1) * DAY).toISOString() }))),
}))
const mensagem = 'Vendo capas para Bíblia, me chame no privado!'
const getModerationCase = async (kind, id) => (kind === 'message_report' ? {
  kind, id, groupId: 'g2', groupName: 'Jovens da Vila', reportedUserId: 'p5', reportedName: 'Marcos Aurélio Vasconcelos', reason: 'propaganda', reasonDetail: 'Já é a terceira vez nesta semana.', messageSnapshot: mensagem, createdAt: ago(2 * DAY),
  context: [{ id: 'm1', name: 'Rute Campos', body: 'Bom dia! Quem já leu o capítulo de hoje?', createdAt: ago(2 * DAY + MIN) }, { id: 'm2', name: 'Marcos Aurélio Vasconcelos', body: mensagem, createdAt: ago(2 * DAY), isReported: true }],
  reasonBreakdown: [{ reason: 'propaganda', count: 2 }, { reason: 'cobranca', count: 1 }], priorReportsCount: 2, reportsIn30Days: 3, groupsCount: 2, subscriberSince: ago(90 * DAY), groupModeratorName: 'Rute Campos',
} : { kind, id, question: 'Por que o livro de Ester não cita o nome de Deus?', answer: { outcome: 'answer', reply: 'O texto mostra o cuidado de Deus com o seu povo mesmo sem citar o nome dele.', supportCitation: { reference: 'Ester 4:14', quote: 'Quem sabe se não foi para um momento como este…' } }, reason: 'Faltou explicar melhor.', passageKey: 'Ester:4:14-14', tone: 'explained', status: id === 'r0' ? 'reviewed' : 'pending', reporterId: 'p3', createdAt: ago(DAY) })

async function getPersonDetail(id) {
  await new Promise(r => setTimeout(r, 200))
  const i = Number(id.slice(1)), u = users[i], s = subscriptions.find(x => x.user_id === id), tr = trials.find(x => x.user_id === id)
  return {
    id, name: u.user_metadata.name ?? '', email: u.email, createdAt: u.created_at, lastSignInAt: u.last_sign_in_at, lastSeenAt: origins[i].last_seen_at, signupPlatform: origins[i].signup_platform,
    language: i === 6 ? 'en' : 'pt', accountStatus: s ? (s.access_type === 'lifetime' ? 'lifetime' : s.status === 'active' ? 'paid' : 'free') : tr ? 'trial' : 'free',
    subscription: s ? { status: s.status, plan: s.plan, accessType: s.access_type, store: s.billing_provider, amountCents: s.amount_cents, currency: s.currency, currentPeriodEnd: s.current_period_end, cancelAtPeriodEnd: s.cancel_at_period_end } : null,
    trial: tr ? { startedAt: tr.started_at, endsAt: tr.ends_at } : null,
    billingHistory: events.filter(e => e.user_id === id).map(e => ({ kind: e.kind, plan: e.plan, store: e.provider, amountCents: e.amount_cents, currency: e.currency, at: e.occurred_at })),
    progress: { biblePercent: 12, constancyPct: 63, chapters30d: 41 },
    groups: i % 2 ? [] : [{ id: 'g1', name: 'Leitura em Família', role: 'moderator' }, { id: 'g2', name: 'Jovens da Vila', role: 'member' }],
    moderationHistory: i === 5 ? [{ action: 'muted_user_7d', actorName: 'Rute Campos', groupName: 'Jovens da Vila', createdAt: ago(20 * DAY) }] : [],
    blocked: null,
  }
}
const ok = async () => ({ ok: true })

const grupo = (id, name, leader, memberCount, readingPct, extra = {}) => ({ id, name, createdAt: ago(memberCount * DAY), inviteCode: `JC-10${id.slice(1)}4`, adminUserId: leader == null ? null : `p${leader}`, adminName: leader == null ? '' : NOMES[leader], memberCount, readingPct, recentJoins: 0, openReportsCount: 0, flagged: false, whyFlagged: '', stopped: false, ...extra })
const grupos = [
  grupo('g1', 'Leitura em Família', 0, 4, 75), grupo('g2', 'Jovens da Vila', 2, 58, 24, { flagged: true, whyFlagged: 'leitura caindo', openReportsCount: 1, recentJoins: 9 }),
  grupo('g3', 'Igreja Batista Central de Nova Esperança', 6, 128, 41), grupo('g4', 'Estudo de quinta', null, 1, 0, { stopped: true }),
]
const getAdminGroupsList = () => falha(() => ({ groups: vazio ? [] : grupos }))
const getAdminGroupDetail = id => falha(() => {
  const g = grupos.find(x => x.id === id), leader = g.adminUserId
  const members = users.slice(0, 5).map((u, i) => ({ userId: u.id, name: NOMES[i], leader: u.id === leader, at: ago(i * 9 * DAY) }))
  return { ...g, members, otherMembers: members.filter(m => !m.leader) }
})
const getGroupWall = () => falha(() => [{ id: 'w1', name: 'Rute Campos', body: 'Hoje o capítulo 3 me fez parar e agradecer.', createdAt: ago(60 * MIN) }, { id: 'w2', name: 'Samuel Teles', body: 'Bom dia, grupo!', createdAt: ago(DAY) }])
const getAdminLive = () => falha(() => ({ generatedAt: now.toISOString(), windowMin: 5, online: { total: 7, byPlatform: { web: 3, app_store: 3, google_play: 1 } }, signups: [] }))
const zero = n => (vazio ? 0 : n)
const getAdminMetrics = () => falha(() => ({
  users: { total: zero(182), newByDay: [] }, accounts: { total: zero(182), today: zero(3), last7d: zero(21), last30d: zero(74) }, paid: { total: zero(4), lifetime: zero(1), byStore: { google_play: zero(1), apple: zero(2), stripe: zero(1) } },
  origin: { signup: { google_play: zero(60), app_store: zero(52), web: zero(58), unknown: zero(12) } },
  subscriptions: { mrrCents: { brl: zero(6046), usd: zero(499) }, activeTotal: zero(4), newActiveIn30d: zero(3), newActivePct30d: vazio ? null : 300, trialCount: zero(2), trialsExpiringSoon: zero(1), trialConversionPct: vazio ? null : 78, churnPct30d: vazio ? null : 6.7 },
  contact: { total: zero(31), unanswered: zero(1) }, pastDueSubscriptions: vazio ? [] : [{}], paymentErrorsToday: 0, dau: zero(48),
  retentionByWeek: { cohortMonth: '2026-11', weeks: [100, 100, 92, 85, 85, null, null, null].map((pct, week) => ({ week, pct: vazio ? null : pct })) },
  weeklySignups: [0, 1, 0, 2, 1, 3, 2, 4, 1, 2, 5, 3].map((n, i) => ({ weekStart: ago((11 - i) * 7 * DAY).slice(0, 10), count: zero(n) })),
  ai: { questionsToday: zero(63), pendingReports: zero(1), estimatedCostTodayBrl: zero(1.93) }, groups: { totalCount: zero(4), pctSubscribersInGroup: zero(57), retentionMultiplier: vazio ? null : 1.4 },
  onboardingFunnel: { steps: [['welcome', 240, 100], ['result', 171, 71], ['signup', 150, 63], ['signup_completed', 74, 31], ['checkout_started', 22, 9]].map(([step, count, pct]) => ({ step, count: zero(count), pct: zero(pct) })), subscribed: zero(5), subscribedPct: zero(2) },
}))
const resolver = async ({ id }) => { respondidos = [...respondidos, id]; return { ok: true } }
const api = {
  getAdminToday, getAdminPeople, getAdminInbox, getAdminReturning, getPersonDetail, getModerationCase,
  sendBroadcast: ok, enterAsPerson: ok, blockPersonAccount: ok, deletePersonAccount: ok, grantAccess: ok,
  decideMasterAlert: resolver, replyToContactMessage: resolver, deleteContactMessage: resolver, updateAnswerReport: resolver,
  getAdminMetrics, getAdminLive, getAdminGroupsList, getAdminGroupDetail, getGroupWall, adminGroupAction: ok, decideModerationCase: resolver, exportModerationLog: async () => [],
}

createRoot(document.getElementById('root')).render(
  <PainelProvider lang={lang} api={api} onGo={x => console.info('ir para', x)}>
    <div style={{ minHeight: '100vh', background: 'var(--bento-bg)' }}>
      <div style={{ maxWidth: compact ? undefined : 1100, margin: '0 auto' }}><Area lang={lang} compact={compact} /></div>
    </div>
  </PainelProvider>,
)
