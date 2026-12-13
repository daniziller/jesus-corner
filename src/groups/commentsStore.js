// Mural de discussão do grupo (tipo fórum) — postar, curtir e apagar. Sem
// edição nesta primeira versão. A permissão de apagar (autor ou moderador
// do grupo) é garantida pela RLS de group_comments, não por este arquivo —
// a UI só deve *esconder* o botão de apagar pra quem não pode, nunca
// confiar só nisso.
import { supabase } from '../lib/supabaseClient'
import { getSessionUserId } from '../lib/sessionUser'

function getUserId() {
  return getSessionUserId()
}

// Comentários de um grupo, mais antigos primeiro — cada um já com nome do
// autor, contagem de curtidas, e se eu mesmo já curti. Lidos pela função
// get_group_comments (migration 0093): em post anônimo de outra pessoa o
// banco já devolve autor e nome nulos — antes o app baixava o nome real e
// só escondia na tela.
export async function getComments(groupId) {
  const { data, error } = await supabase.rpc('get_group_comments', { target_group_id: groupId })
  if (error) { console.error('[commentsStore] getComments failed:', error.message); return [] }
  return (data ?? []).map(c => ({
    id: c.id,
    userId: c.user_id,
    authorName: c.author_name ?? '',
    // Anônimo (quem saiu do grupo depois de comentar — leaveGroup em
    // groupsStore.js/migration 0062) — quem renderiza troca por "Anônimo".
    anonymous: c.anonymous,
    isMine: !!c.is_mine,
    body: c.body,
    createdAt: c.created_at,
    pinned: c.pinned,
    pinnedAt: c.pinned_at,
    likeCount: Number(c.like_count ?? 0),
    likedByMe: !!c.liked_by_me,
  }))
}

// Fixa/desafixa um comentário — a RPC decide se você pode (moderador do
// grupo) e aplica o limite de 3 fixados; se não puder, lança um erro com
// a mensagem pra mostrar na UI.
export async function setCommentPinned(commentId, pinned) {
  const { error } = await supabase.rpc('set_comment_pinned', { target_comment_id: commentId, new_pinned: pinned })
  if (error) throw new Error(error.message)
}

export async function postComment(groupId, body) {
  const trimmed = body.trim()
  if (!trimmed) return
  const userId = await getUserId()
  if (!userId) throw new Error('Você precisa estar logado.')
  const { error } = await supabase
    .from('group_comments')
    .insert({ group_id: groupId, user_id: userId, body: trimmed })
  if (error) throw new Error(error.message)
}

// Apaga um comentário — a RLS decide se você pode (autor ou moderador);
// se não puder, o delete simplesmente não afeta nenhuma linha.
export async function deleteComment(commentId) {
  const { count, error } = await supabase.from('group_comments').delete({ count: 'exact' }).eq('id', commentId)
  if (error) throw new Error(error.message)
  // A RLS não dá erro quando não deixa: só não apaga nada. Avisa, em vez
  // de a tela fingir que apagou.
  if (!count) throw new Error('not_deleted')
}

// Curte/descurte — checa o estado atual e alterna.
export async function toggleCommentLike(commentId) {
  const userId = await getUserId()
  if (!userId) return
  const { data: existing, error: fetchError } = await supabase
    .from('group_comment_likes')
    .select('comment_id')
    .eq('comment_id', commentId)
    .eq('user_id', userId)
    .maybeSingle()
  // Lança em vez de só logar — DiscussionTab.handleLike faz atualização
  // otimista e reverte no .catch; engolindo o erro aqui a reversão nunca
  // rodava (varredura 2026-10-25).
  if (fetchError) throw new Error(`toggleCommentLike fetch failed: ${fetchError.message}`)

  if (existing) {
    const { error } = await supabase
      .from('group_comment_likes')
      .delete()
      .eq('comment_id', commentId)
      .eq('user_id', userId)
    if (error) throw new Error(`unlike failed: ${error.message}`)
  } else {
    const { error } = await supabase
      .from('group_comment_likes')
      .insert({ comment_id: commentId, user_id: userId })
    if (error) throw new Error(`like failed: ${error.message}`)
  }
}
