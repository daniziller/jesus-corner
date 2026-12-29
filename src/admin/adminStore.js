import { supabase } from '../lib/supabaseClient'
import { apiUrl } from '../lib/apiUrl'
import { roleFromCheck } from './roleFromCheck.js'

// Mesmo helper de src/billing/subscriptionStore.js — Bearer do access_token
// da sessão atual, sem duplicar lógica de auth no client (o servidor
// re-checa tudo via requireAdmin, ver api/_lib/adminAuth.js).
async function authorizedPost(path, body) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('not_authenticated')
  const res = await fetch(apiUrl(path), {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  })
  if (!res.ok) throw new Error(`request_failed_${res.status}`)
  return res.json()
}

// Usado só no bootstrap do app pra decidir qual painel a conta tem — nunca
// deixa o erro subir (conta comum recebe 403, tratado aqui como "nenhum",
// não como falha).
//   'admin'      o painel inteiro
//   'campaigns'  só a área Campanhas (a agência dos anúncios)
//   null         conta comum
// (roleFromCheck.js lê a resposta do servidor.)
export async function checkAdminRole() {
  try {
    return roleFromCheck(await authorizedPost('/api/admin/check'))
  } catch {
    return null
  }
}

// A tela Hoje: os números do período (1, 7 ou 30 dias) com quem está por
// trás de cada um.
export async function getAdminToday({ days = 1 } = {}) {
  return authorizedPost('/api/admin/today', { days })
}

// Últimas assinaturas, cancelamentos, testes, cortesias e cadastros.
export async function getAdminRecent() {
  return authorizedPost('/api/admin/recent')
}

// "Agora": quantas pessoas estão online e os últimos cadastros.
export async function getAdminLive() {
  return authorizedPost('/api/admin/live')
}

// Aba Marketing (admin e agência): só totais, sem pessoas e sem dinheiro.
export async function getAdminMarketing({ days = 30 } = {}) {
  return authorizedPost('/api/admin/marketing', { days })
}

// Quem usou o app: hoje (1), em 7 ou em 30 dias.
export async function getAdminActivity({ days = 7 } = {}) {
  return authorizedPost('/api/admin/activity', { days })
}

// Onde as pessoas param no onboarding: 7, 30 ou 90 dias.
export async function getAdminOnboarding({ days = 30 } = {}) {
  return authorizedPost('/api/admin/onboarding', { days })
}

// Custo de IA e estudos gerados por pessoa, num dos últimos 6 meses
// ('aaaa-mm'); sem mês, o atual.
export async function getAdminAiCost({ month = null } = {}) {
  return authorizedPost('/api/admin/ai-cost', { month })
}

export async function getAdminMetrics({ days, language } = {}) {
  return authorizedPost('/api/admin/metrics', { days, language })
}

export async function listContactMessages({ filter = 'unanswered', limit = 50, offset = 0 } = {}) {
  const { messages } = await authorizedPost('/api/admin/contact-messages', { filter, limit, offset })
  return messages
}

export async function replyToContactMessage({ id, replyBody }) {
  return authorizedPost('/api/admin/reply-contact-message', { id, replyBody })
}

export async function deleteContactMessage({ id }) {
  return authorizedPost('/api/admin/delete-contact-message', { id })
}

export async function searchAdminUsers(query) {
  const { users } = await authorizedPost('/api/admin/search-users', { query })
  return users
}

export async function listReadingGroupsForAdmin() {
  const { groups } = await authorizedPost('/api/admin/reading-groups')
  return groups
}

export async function sendBroadcast({ languages, titlePt, titleEn, bodyPt, bodyEn, sendEmail, sendPush, recipientMode, recipientUserId, segment, segmentLabel, dryRun }) {
  return authorizedPost('/api/admin/broadcast', { languages, titlePt, titleEn, bodyPt, bodyEn, sendEmail, sendPush, recipientMode, recipientUserId, segment, segmentLabel, dryRun })
}

export async function listBroadcastLog() {
  const { log } = await authorizedPost('/api/admin/list-broadcast-log')
  return log
}

export async function createInvite({ email, kind, discountPercent, discountDuration, languages }) {
  return authorizedPost('/api/admin/create-invite', { email, kind, discountPercent, discountDuration, languages })
}

export async function listAdminInvites() {
  const { invites } = await authorizedPost('/api/admin/list-invites')
  return invites
}

export async function revokeInvite({ id }) {
  return authorizedPost('/api/admin/revoke-invite', { id })
}

// Reportes de resposta da IA ("Reportar resposta", 10b) — ver
// api/admin/answer-reports.js.
export async function listAnswerReports({ filter = 'pending', limit = 50, offset = 0 } = {}) {
  const { reports } = await authorizedPost('/api/admin/answer-reports', { filter, limit, offset })
  return reports
}

export async function updateAnswerReport({ id, status }) {
  return authorizedPost('/api/admin/update-answer-report', { id, status })
}

// Área Campanhas (api/admin/campaigns.js): links de anúncio e o relatório
// por código — só totais, nunca dados de uma pessoa.
export async function getCampaignReport({ days = 30 } = {}) {
  return authorizedPost('/api/admin/campaigns', { op: 'report', days })
}

// Contato publicitário: nome, e-mail e telefone só de quem autorizou esse
// contato. O servidor só responde para quem pode ver (ver canSeeAdContacts).
export async function getCampaignContacts() {
  return authorizedPost('/api/admin/campaigns', { op: 'contacts' })
}

export async function createCampaignLink({ name, code, channels = false }) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('not_authenticated')
  const res = await fetch(apiUrl('/api/admin/campaigns'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ op: 'create', name, code, channels }),
  })
  const body = await res.json().catch(() => ({}))
  // 400 traz o motivo (invalid_name | invalid_code | invalid_taken) para a tela.
  if (!res.ok) throw new Error(body.error ?? `request_failed_${res.status}`)
  return body.link
}

export async function archiveCampaignLink({ code, archived = true }) {
  return authorizedPost('/api/admin/campaigns', { op: 'archive', code, archived })
}
