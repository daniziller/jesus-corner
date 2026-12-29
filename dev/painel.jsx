// dev/painel.jsx — pré-visualização das áreas do painel SÓ em
// desenvolvimento (http://localhost:5173/dev/painel.html). `vite build` só
// empacota index.html, então nada daqui vai pra produção.
//
// Renderiza as telas REAIS (dentro do PainelProvider) com pessoas
// inventadas, passadas pelas contas de verdade (api/_lib/*View.js).
//
// Uso: ?area=hoje|pessoas|caixa|relatorios|voltando · &tela=celular ·
// &lang=en · &estado=vazio|erro
import React from 'react'
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import { PainelProvider } from '../src/admin/Painel'
import HojeSection from '../src/admin/HojeSection'
import PessoasSection from '../src/admin/PessoasSection'
import CaixaSection from '../src/admin/CaixaSection'
import RelatoriosSection, { VoltandoSection } from '../src/admin/RelatoriosSection'
import { buildToday } from '../api/_lib/todayView.js'
import { buildPeople } from '../api/_lib/peopleView.js'
import { buildWaiting, buildResolved, buildPastDue } from '../api/_lib/inboxView.js'
import { buildReturning } from '../api/_lib/returnView.js'

const params = new URLSearchParams(location.search)
const lang = params.get('lang') === 'en' ? 'en' : 'pt'
const compact = params.get('tela') === 'celular'
const estado = params.get('estado')
const Area = { pessoas: PessoasSection, caixa: CaixaSection, relatorios: RelatoriosSection, voltando: VoltandoSection }[params.get('area')] ?? HojeSection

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
const getModerationCase = async (kind, id) => ({ kind, id, question: 'Por que o livro de Ester não cita o nome de Deus?', answer: { outcome: 'answer', reply: 'O texto mostra o cuidado de Deus com o seu povo mesmo sem citar o nome dele.', supportCitation: { reference: 'Ester 4:14', quote: 'Quem sabe se não foi para um momento como este…' } }, reason: 'Faltou explicar melhor.', passageKey: 'Ester:4:14-14', tone: 'explained', status: id === 'r0' ? 'reviewed' : 'pending', reporterId: 'p3', createdAt: ago(DAY) })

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
const resolver = async ({ id }) => { respondidos = [...respondidos, id]; return { ok: true } }
const api = {
  getAdminToday, getAdminPeople, getAdminInbox, getAdminReturning, getPersonDetail, getModerationCase,
  sendBroadcast: ok, enterAsPerson: ok, blockPersonAccount: ok, deletePersonAccount: ok, grantAccess: ok,
  decideMasterAlert: resolver, replyToContactMessage: resolver, deleteContactMessage: resolver, updateAnswerReport: resolver,
  getAdminMetrics: async () => { throw new Error('sem servidor') }, exportModerationLog: async () => [],
}

createRoot(document.getElementById('root')).render(
  <PainelProvider lang={lang} api={api} onOpenGroup={id => console.info('abrir grupo', id)} onOpenCase={c => console.info('abrir caso', c.kind, c.id)} onGo={x => console.info('ir para', x)}>
    <div style={{ minHeight: '100vh', background: 'var(--bento-bg)' }}>
      <div style={{ maxWidth: compact ? undefined : 1100, margin: '0 auto' }}><Area lang={lang} compact={compact} /></div>
    </div>
  </PainelProvider>,
)
