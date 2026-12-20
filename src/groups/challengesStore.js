// Desafios de leitura dentro de um grupo, e o progresso ISOLADO de cada
// participante dentro de cada desafio (não é o progresso pessoal geral —
// ver reading_challenge_progress na migração). O cálculo de "% concluído"
// (que depende de quantos capítulos cada livro do desafio realmente tem)
// fica por conta de quem chama (ver src/screens/GroupsScreen.jsx), não
// aqui — este store só busca/grava as chaves cruas.
import { supabase } from '../lib/supabaseClient'
import { mergeChallengeKeys } from './challengeKeys'
import { getSessionUserId } from '../lib/sessionUser'

function getUserId() {
  return getSessionUserId()
}

// Propõe um novo desafio num grupo — qualquer membro pode chamar (a RLS
// só exige que quem chama seja membro 'joined' do grupo). name/description
// são opcionais (desafios antigos, criados antes desses campos existirem,
// ficam com eles nulos — ver getChallengesForGroup).
export async function createChallenge(groupId, books, endsAt, name, description) {
  const userId = await getUserId()
  if (!userId) throw new Error('Você precisa estar logado.')
  const { data, error } = await supabase
    .from('reading_challenges')
    .insert({
      group_id: groupId, books, ends_at: endsAt, created_by: userId,
      name: name?.trim() || null,
      description: description?.trim() || null,
    })
    .select()
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data
}

// Todos os desafios (ativos e encerrados) de um grupo, mais recente primeiro
// — "encerrado" cobre tanto o prazo vencido quanto a conclusão manual pelo
// moderador (ver completeChallenge), diferenciados por manuallyCompleted
// pra UI mostrar "Concluído" em vez de "Encerrado" nesse caso.
export async function getChallengesForGroup(groupId) {
  const { data, error } = await supabase
    .from('reading_challenges')
    .select('id, name, description, books, starts_at, ends_at, completed_at, created_by, creator:profiles!reading_challenges_created_by_fkey(name)')
    .eq('group_id', groupId)
    .order('created_at', { ascending: false })
  if (error) { console.error('[challengesStore] getChallengesForGroup failed:', error.message); return [] }
  return (data ?? []).map(c => ({
    id: c.id,
    name: c.name,
    description: c.description,
    books: c.books,
    startsAt: c.starts_at,
    endsAt: c.ends_at,
    active: !c.completed_at && new Date(c.ends_at).getTime() > Date.now(),
    manuallyCompleted: !!c.completed_at,
    createdByName: c.creator?.name ?? '',
  }))
}

// Moderador encerra um desafio antes do prazo — a RLS (is_group_moderator)
// garante que só quem modera o grupo consegue de verdade, mesmo que a UI
// falhe em esconder o botão de alguém.
export async function completeChallenge(challengeId) {
  const { error } = await supabase
    .from('reading_challenges')
    .update({ completed_at: new Date().toISOString() })
    .eq('id', challengeId)
  if (error) throw new Error(error.message)
}

// Desafios ativos em que EU tenho linha de progresso, com o escopo de
// livros — usado no bootstrap do App.jsx pra saber, ao marcar um capítulo
// como lido, se ele conta pra algum desafio em andamento.
export async function getMyActiveChallenges() {
  const userId = await getUserId()
  if (!userId) return []
  const { data, error } = await supabase
    .from('reading_challenge_progress')
    .select('challenge_id, reading_challenges!inner(id, books, ends_at, completed_at)')
    .eq('user_id', userId)
    .gt('reading_challenges.ends_at', new Date().toISOString())
    .is('reading_challenges.completed_at', null)
  if (error) { console.error('[challengesStore] getMyActiveChallenges failed:', error.message); return [] }
  return (data ?? [])
    .filter(row => row.reading_challenges)
    .map(row => ({ challengeId: row.challenge_id, books: row.reading_challenges.books }))
}

// Placar de um desafio: chaves concluídas de cada participante (o cálculo
// de % fica pra quem chama, ver comentário no topo do arquivo).
export async function getChallengeLeaderboard(challengeId) {
  // get_challenge_board (migration 0117): quantos capítulos cada um leu, sem
  // baixar a lista de capítulos de todo mundo — num grupo de 300 pessoas
  // eram megabytes. A lista vem só na linha de quem pergunta. Sem a função
  // (banco antes da 0117), lê a tabela como antes.
  const { data: board, error: rpcError } = await supabase.rpc('get_challenge_board', { p_challenge_id: challengeId })
  if (!rpcError) {
    return (board ?? []).map(row => ({
      userId: row.user_id,
      name: row.name ?? '',
      doneCount: row.done ?? 0,
      completedKeys: row.completed_keys ?? [],
      joinedAt: row.joined_at,
    }))
  }
  const { data, error } = await supabase
    .from('reading_challenge_progress')
    .select('user_id, completed_keys, joined_at, participant:profiles!reading_challenge_progress_user_id_fkey(name)')
    .eq('challenge_id', challengeId)
  if (error) { console.error('[challengesStore] getChallengeLeaderboard failed:', error.message); return [] }
  return (data ?? []).map(row => ({
    userId: row.user_id,
    name: row.participant?.name ?? '',
    doneCount: (row.completed_keys ?? []).length,
    completedKeys: row.completed_keys ?? [],
    joinedAt: row.joined_at,
  }))
}

// Soma (union) as chaves lidas agora no progresso do desafio — inclusive
// as que já estavam marcadas e foram relidas (ver
// recordChallengeProgressForKeys em src/App.jsx). Chave que já está no
// desafio não muda nada, e aí nem grava.
export async function recordChallengeProgress(challengeId, newKeys) {
  if (!newKeys || newKeys.length === 0) return
  const userId = await getUserId()
  if (!userId) return

  // add_challenge_progress (migration 0118) soma no banco, numa instrução
  // só: ler, juntar e gravar daqui perdia capítulo quando dois eram
  // marcados em seguida. Sem a função (banco antes da 0118), o jeito antigo.
  const { error: rpcError } = await supabase.rpc('add_challenge_progress', { p_challenge_id: challengeId, p_keys: newKeys })
  if (!rpcError) return

  const { data: row, error: fetchError } = await supabase
    .from('reading_challenge_progress')
    .select('completed_keys')
    .eq('challenge_id', challengeId)
    .eq('user_id', userId)
    .maybeSingle()
  if (fetchError) { console.error('[challengesStore] recordChallengeProgress fetch failed:', fetchError.message); return }
  if (!row) return // não sou participante desse desafio

  const merged = mergeChallengeKeys(row.completed_keys, newKeys)
  if (!merged) return
  const { error } = await supabase
    .from('reading_challenge_progress')
    .update({ completed_keys: merged })
    .eq('challenge_id', challengeId)
    .eq('user_id', userId)
  if (error) console.error('[challengesStore] recordChallengeProgress update failed:', error.message)
}
