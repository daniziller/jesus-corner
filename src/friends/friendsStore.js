// Amizades — pedido/aceite entre usuários. Diferente dos stores de
// progresso pessoal (que só leem/escrevem a própria linha em user_data),
// este e os stores de grupos/desafios/comentários lidam com dados que
// ficam visíveis entre usuários diferentes — a segurança de verdade é a
// RLS definida em supabase/migrations/0002_friends_groups_challenges.sql,
// não o código aqui.
import { supabase } from '../lib/supabaseClient'
import { getSessionUserId } from '../lib/sessionUser'
import { resolveAvatarUrl } from '../profile/profileStore'
import { apiUrl } from '../lib/apiUrl'

function getUserId() {
  return getSessionUserId()
}

// Amigos já aceitos — {friendshipId, userId, name, avatarUrl} pra cada
// amizade, já resolvendo qual lado do par (requester/addressee) é "o outro".
export async function getFriends() {
  const userId = await getUserId()
  if (!userId) return []
  const { data, error } = await supabase
    .from('friendships')
    .select('id, requester_id, addressee_id, requester:profiles!friendships_requester_id_fkey(name, avatar_url), addressee:profiles!friendships_addressee_id_fkey(name, avatar_url)')
    .eq('status', 'accepted')
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
  if (error) { console.error('[friendsStore] getFriends failed:', error.message); return [] }
  // avatar_url guarda o caminho no Storage desde a migration 0025 — precisa
  // ser assinado antes de virar src de <img>. Ver profileStore.resolveAvatarUrl.
  return Promise.all((data ?? []).map(async row => {
    const isRequester = row.requester_id === userId
    const other = isRequester ? row.addressee : row.requester
    return {
      friendshipId: row.id,
      userId: isRequester ? row.addressee_id : row.requester_id,
      name: other?.name ?? '',
      avatarUrl: await resolveAvatarUrl(other?.avatar_url),
    }
  }))
}

// Pedidos de amizade recebidos, ainda pendentes de resposta.
export async function getPendingRequests() {
  const userId = await getUserId()
  if (!userId) return []
  const { data, error } = await supabase
    .from('friendships')
    .select('id, requester_id, requester:profiles!friendships_requester_id_fkey(name, avatar_url), created_at')
    .eq('status', 'pending')
    .eq('addressee_id', userId)
    .order('created_at', { ascending: false })
  if (error) { console.error('[friendsStore] getPendingRequests failed:', error.message); return [] }
  return Promise.all((data ?? []).map(async row => ({
    friendshipId: row.id,
    userId: row.requester_id,
    name: row.requester?.name ?? '',
    avatarUrl: await resolveAvatarUrl(row.requester?.avatar_url),
    createdAt: row.created_at,
  })))
}

// Pedidos que EU mandei e ainda esperam resposta — só o id de quem recebeu.
// As sugestões de amigos (AddFriendsScreen) pulam essas pessoas: antes, ao
// reabrir a tela, quem já tinha recebido o pedido voltava como sugestão e
// o toque batia no índice único do par. Pedido feito por e-mail não volta
// aqui enquanto não for aceito (migração 0090, hidden_from_requester): a
// RLS esconde de quem pediu, senão a lista contaria se o e-mail tem conta.
export async function getSentPendingRequests() {
  const userId = await getUserId()
  if (!userId) return []
  const { data, error } = await supabase
    .from('friendships')
    .select('id, addressee_id')
    .eq('status', 'pending')
    .eq('requester_id', userId)
  if (error) { console.error('[friendsStore] getSentPendingRequests failed:', error.message); return [] }
  return (data ?? []).map(row => ({ friendshipId: row.id, userId: row.addressee_id }))
}

// Só a contagem — usado pro sino de notificações e pelo indicador de
// pendência na navegação, mais leve que buscar os dados inteiros.
export async function getPendingFriendRequestsCount() {
  const userId = await getUserId()
  if (!userId) return 0
  const { count, error } = await supabase
    .from('friendships')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending')
    .eq('addressee_id', userId)
  if (error) { console.error('[friendsStore] getPendingFriendRequestsCount failed:', error.message); return 0 }
  return count ?? 0
}

// Contagem de amigos do PRÓPRIO usuário logado — pro stat "N amigos" no
// Perfil. Pra ver a contagem/lista de amigos de outra pessoa, ver
// getFriendFriendsList (RPC, respeita amizade + perfil público).
export async function getFriendsCount() {
  const userId = await getUserId()
  if (!userId) return 0
  const { count, error } = await supabase
    .from('friendships')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'accepted')
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
  if (error) { console.error('[friendsStore] getFriendsCount failed:', error.message); return 0 }
  return count ?? 0
}

// Lista de amigos de UM AMIGO específico (não do usuário logado) — só
// devolve algo se o perfil dele for público (ver get_friend_friends_list
// em 0012_friend_friends_list.sql). Usada no painel de perfil expandido da
// Comunidade, pra mostrar "amigos em comum" e permitir adicionar direto.
export async function getFriendFriendsList(targetUserId) {
  const { data, error } = await supabase.rpc('get_friend_friends_list', { target_user_id: targetUserId })
  if (error) { console.error('[friendsStore] getFriendFriendsList failed:', error.message); return { isPublic: false, friends: [] } }
  return { isPublic: !!data?.isPublic, friends: data?.friends ?? [] }
}

// Pedido de amizade por e-mail (revisão de LGPD, 2026-11-18): o servidor
// procura o e-mail e grava o pedido se houver conta, ou manda um convite
// se não houver (api/invite-friend.js). A resposta é a mesma nos dois
// casos — o app não fica sabendo se o e-mail tem conta. Por isso o pedido
// gravado fica escondido de quem pediu até ser aceito (migração 0090): não
// entra em getSentPendingRequests nem dá pra cancelar. Aceito, a pessoa
// aparece em getFriends como qualquer amizade.
export async function sendFriendRequest(email) {
  const { data: sessionData } = await supabase.auth.getSession()
  const token = sessionData?.session?.access_token
  if (!token) throw new Error('Você precisa estar logado.')

  const res = await fetch(apiUrl('/api/invite-friend'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    if (body.error === 'self') throw new Error('Você não pode adicionar a si mesmo.')
    if (body.error === 'rate_limited') throw new Error('rate_limited')
    throw new Error('request_failed')
  }
  return { sent: true }
}

// Envia um pedido de amizade direto por user_id (sem passar por
// find_user_by_email) — usada quando o alvo já é conhecido, como na lista
// de "amigos do meu amigo" (ver FriendProfilePanel em GroupsScreen.jsx).
export async function sendFriendRequestByUserId(targetUserId) {
  const userId = await getUserId()
  if (!userId) throw new Error('Você precisa estar logado.')
  if (targetUserId === userId) throw new Error('Você não pode adicionar a si mesmo.')

  const { error } = await supabase
    .from('friendships')
    .insert({ requester_id: userId, addressee_id: targetUserId })
  if (error) {
    // 23505 = o par já existe (amizade ou pedido pendente). Leva um `code`
    // pra quem chama tratar como "já enviado" em vez de falha.
    if (error.code === '23505') {
      const err = new Error('Vocês já são amigos ou já existe um pedido pendente.')
      err.code = 'already_exists'
      throw err
    }
    throw new Error(error.message)
  }
}

// Aceita ou recusa um pedido recebido — recusar simplesmente apaga a
// linha (não existe estado "recusado", ver migração).
export async function respondToFriendRequest(friendshipId, accept) {
  if (accept) {
    const { error } = await supabase
      .from('friendships')
      .update({ status: 'accepted' })
      .eq('id', friendshipId)
    if (error) throw new Error(error.message)
  } else {
    const { error } = await supabase.from('friendships').delete().eq('id', friendshipId)
    if (error) throw new Error(error.message)
  }
}

// Desfaz uma amizade já aceita (ou cancela um pedido que você mesmo enviou
// pelo @usuário ou pelas sugestões; o pedido por e-mail não aparece para
// quem pediu, então não é cancelável — migração 0090).
export async function removeFriend(friendshipId) {
  const { error } = await supabase.from('friendships').delete().eq('id', friendshipId)
  if (error) throw new Error(error.message)
}
