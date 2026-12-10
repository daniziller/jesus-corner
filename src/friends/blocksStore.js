// Bloquear uma pessoa (regra 1.2 da App Store) — o banco faz todo o
// trabalho (supabase/migrations/0099_bloquear_pessoa.sql): esconde o
// conteúdo dos dois lados, desfaz a amizade e descarta pedidos novos. Aqui
// só ficam as chamadas.
import { supabase } from '../lib/supabaseClient'
import { resolveAvatarUrl } from '../profile/profileStore'

export async function blockUser(userId) {
  const { error } = await supabase.rpc('block_user', { target_user_id: userId })
  if (error) throw new Error(error.message)
}

export async function unblockUser(userId) {
  const { error } = await supabase.rpc('unblock_user', { target_user_id: userId })
  if (error) throw new Error(error.message)
}

// Quem eu bloqueei, do mais recente para o mais antigo.
export async function getBlockedUsers() {
  const { data, error } = await supabase.rpc('get_my_blocked_users')
  if (error) throw new Error(error.message)
  return Promise.all((data ?? []).map(async row => ({
    userId: row.user_id,
    name: row.name ?? '',
    avatarUrl: await resolveAvatarUrl(row.avatar_url),
    blockedAt: row.blocked_at,
  })))
}
