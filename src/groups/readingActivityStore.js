// "Quem está lendo" (handoff-admin-42, 42k) — só o moderador do grupo,
// nunca os membros (ver comentário da RPC em
// supabase/migrations/0066_group_admin_panel.sql). "Escrever para os N"
// (42k, cartão "Pararam esta semana") reaproveita notifications (0018) —
// mensagem individual de verdade, não um recado no mural, sem precisar de
// um sistema de conversa 1:1 novo só pra isto.
import { supabase } from '../lib/supabaseClient'
import { parseLocalDateKey } from '../utils/dateKey'

// dias_since_last_read: null (nunca leu nada) conta como "parou".
export function classifyReadingActivity(daysSinceLastRead) {
  if (daysSinceLastRead === null || daysSinceLastRead >= 7) return 'stopped'
  if (daysSinceLastRead <= 1) return 'onTrack'
  return 'behind'
}

// A RPC (0087) só conta leitura do livro do plano do grupo, a partir do
// início dele. Sem plano, days_since_last_read volta null pra todo mundo —
// e todos (o moderador junto) apareciam como "pararam de ler". Então:
// sem plano não há status nenhum ('noPlan'); com plano começado há menos
// de 7 dias, "nunca leu" ainda é só "atrasado", não "parou".
export function withPlanContext(activity, plan, now = Date.now()) {
  if (!plan) return activity.map(a => ({ ...a, status: 'noPlan' }))
  const planAgeDays = plan.starts_at
    ? Math.floor((now - parseLocalDateKey(plan.starts_at).getTime()) / 86400000)
    : Infinity
  return activity.map(a => (
    a.status === 'stopped' && a.daysSinceLastRead === null && planAgeDays < 7
      ? { ...a, status: 'behind' }
      : a
  ))
}

// Quem entra no "pararam" — nunca o próprio moderador (não faz sentido
// "escrever para" si mesmo nem contar a si no aviso).
export function stoppedMembers(activity) {
  return activity.filter(a => a.status === 'stopped' && !a.isMe)
}

export async function getGroupReadingActivity(groupId) {
  const { data, error } = await supabase.rpc('get_group_reading_activity', { target_group_id: groupId })
  if (error) throw new Error(error.message)
  return (data ?? []).map(row => ({
    userId: row.member_user_id,
    name: row.member_name,
    role: row.member_role,
    isMe: row.is_me,
    daysActiveLast7: row.days_active_last_7 ?? [],
    daysSinceLastRead: row.days_since_last_read,
    planDayCount: row.plan_day_count,
    status: classifyReadingActivity(row.days_since_last_read),
  }))
}

// O banco aceita até 2000 pessoas por chamada: grupos maiores vão em lotes.
export const ENCOURAGEMENT_BATCH = 1000
export async function sendGroupEncouragement(groupId, userIds, message) {
  const ids = userIds ?? []
  for (let i = 0; i < Math.max(1, ids.length); i += ENCOURAGEMENT_BATCH) {
    const { error } = await supabase.rpc('send_group_encouragement', {
      target_group_id: groupId, target_user_ids: ids.slice(i, i + ENCOURAGEMENT_BATCH), p_message: message,
    })
    if (error) throw new Error(error.message)
  }
}
