// areasMath.js — as 5 áreas do painel do admin e a que área pertence cada
// tela de detalhe. As antigas 15 abas viraram filtro, botão, ficha ou
// relatório; aqui fica o mapa, e scripts/test-admin-areas.mjs confere que
// nenhuma ficou sem lugar. Campanhas e Marketing têm painel próprio
// (src/screens/CampaignsPanelScreen.jsx).
export const AREAS = [
  { id: 'today', icon: 'Calendar' },
  { id: 'people', icon: 'User' },
  { id: 'groups', icon: 'Users' },
  { id: 'inbox', icon: 'Mail' },
  { id: 'reports', icon: 'BarChart3' },
]

// Telas de detalhe: abrem por dentro de uma área, com o botão de voltar.
export const DETAIL_AREA = {
  activity: 'people', subscriptions: 'people', access: 'people', invites: 'people',
  messages: 'inbox',
  onboarding: 'reports', retention: 'reports', aiCost: 'reports', overview: 'reports',
}
export const REPORTS = ['onboarding', 'retention', 'aiCost', 'overview']

export const areaOf = section => DETAIL_AREA[section] ?? section
export const isDetail = section => section in DETAIL_AREA

// ── Pessoas ──
export const PEOPLE_FILTERS = ['all', 'subscribers', 'trials', 'grants', 'pastDue', 'canceling', 'left', 'new', 'inactive']

const plain = text => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

// Cada pessoa traz as listas em que está (api/_lib/peopleView.js); o número
// do filtro é o tamanho da própria lista. A busca olha nome e e-mail.
export function filterPeople(people, filter = 'all', query = '') {
  const q = plain(query)
  const rows = people.filter(p => (filter === 'all' || p.lists.includes(filter)) && (!q || plain(p.name).includes(q) || plain(p.email).includes(q)))
  const by = SORT[filter]
  return by ? [...rows].sort(by) : rows
}
const text = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
const SORT = {
  trials: (a, b) => text(a.endsAt ?? '', b.endsAt ?? ''),
  canceling: (a, b) => text(a.periodEnd ?? '', b.periodEnd ?? ''),
  new: (a, b) => text(b.createdAt ?? '', a.createdAt ?? ''),
  // Quem tem Premium antes: é quem mais importa não perder.
  inactive: (a, b) => (Number(b.status !== 'free') - Number(a.status !== 'free')) || text(b.lastAt ?? '', a.lastAt ?? ''),
}
export const countPeople = people => Object.fromEntries(PEOPLE_FILTERS.map(f => [f, f === 'all' ? people.length : people.filter(p => p.lists.includes(f)).length]))

// ── Grupos ──
export const GROUP_FILTERS = ['all', 'flagged', 'stopped', 'largest']
const LARGEST = 20

// Os sinalizados vêm antes; em "Maiores", o tamanho manda.
export function filterGroups(groups, filter = 'all', query = '') {
  const q = plain(query)
  let rows = groups
  if (filter === 'flagged' || filter === 'stopped') rows = rows.filter(g => g[filter])
  rows = filter === 'largest'
    ? [...rows].sort((a, b) => b.memberCount - a.memberCount).slice(0, LARGEST)
    : [...rows].sort((a, b) => Number(!!b.flagged) - Number(!!a.flagged))
  return q ? rows.filter(g => plain(g.name).includes(q) || plain(g.adminName).includes(q)) : rows
}
// "Maiores" é só uma ordem: não tem número.
export const countGroups = groups => ({ all: groups.length, flagged: filterGroups(groups, 'flagged').length, stopped: filterGroups(groups, 'stopped').length })
export const averageMembers = groups => (groups.length ? Math.round(groups.reduce((sum, g) => sum + g.memberCount, 0) / groups.length) : 0)

// ── Caixa de entrada ──
export const inboxCount = data => (data ? data.waiting.length + data.pastDue.total : 0)
// O próximo caso da fila depois de decidir um: o que espera há mais tempo.
export const nextCase = (data, doneId) => (data?.waiting ?? []).find(w => w.type === 'case' && w.id !== doneId) ?? null
export const caseCount = (data, doneId) => (data?.waiting ?? []).filter(w => w.type === 'case' && w.id !== doneId).length
