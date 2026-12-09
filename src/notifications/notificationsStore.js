// Notificações persistentes geradas pelo backend (hoje só o lembrete de
// contribuição — ver api/send-contribution-reminders.js). RLS permite
// só ler/marcar como lida a própria linha (ver
// supabase/migrations/0018_notifications.sql); criar é só a service role.
import { supabase } from '../lib/supabaseClient'
import { getSessionUserId } from '../lib/sessionUser'

function getUserId() {
  return getSessionUserId()
}

// Avisos recentes, lidos e não lidos (o sino mostra os dois: o pontinho
// laranja marca os não lidos). Até 20, dos últimos 30 dias.
export async function getRecentNotifications() {
  const userId = await getUserId()
  if (!userId) return []
  const since = new Date(Date.now() - 30 * 864e5).toISOString()
  const { data, error } = await supabase
    .from('notifications')
    .select('id, type, title, body, read, created_at')
    .eq('user_id', userId)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(20)
  if (error) { console.error('[notificationsStore] getRecentNotifications failed:', error.message); return [] }
  return data ?? []
}

// "Marcar todas como lidas" do sino.
export async function markAllNotificationsRead() {
  const userId = await getUserId()
  if (!userId) return
  const { error } = await supabase.from('notifications').update({ read: true }).eq('user_id', userId).eq('read', false)
  if (error) console.error('[notificationsStore] markAllNotificationsRead failed:', error.message)
}

// Atividade dos amigos não tem "lida" no banco: guardamos, por aparelho,
// até quando a pessoa já viu. Na primeira vez começa de agora, pra não
// acender tudo o que já existia.
const ACTIVITY_SEEN_KEY = 'jc_activity_seen_at'
export function getActivitySeenAt() {
  try {
    let v = localStorage.getItem(ACTIVITY_SEEN_KEY)
    if (!v) { v = new Date().toISOString(); localStorage.setItem(ACTIVITY_SEEN_KEY, v) }
    return v
  } catch { return new Date().toISOString() }
}
export function setActivitySeenAt(iso = new Date().toISOString()) {
  try { localStorage.setItem(ACTIVITY_SEEN_KEY, iso) } catch {}
  return iso
}

export async function markNotificationRead(id) {
  const { error } = await supabase.from('notifications').update({ read: true }).eq('id', id)
  if (error) console.error('[notificationsStore] markNotificationRead failed:', error.message)
}
