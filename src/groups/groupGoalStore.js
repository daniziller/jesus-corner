// Meta de leitura do grupo (migration 0117) — o que fala com o Supabase.
// A regra (livros da meta, cronograma, ritmo) mora em groupGoalMath.js.
// Quem define ou tira a meta é conferido no banco (set_group_reading_goal /
// clear_group_reading_goal: só moderador).
import { supabase } from '../lib/supabaseClient'
import { fetchRow, updateRow } from '../backend/userDataStore'
import { goalFromRow, joinedDateKey } from './groupGoalMath'
import { parseGoalDateKey } from '../plan/readingGoalMath'

const COLUMNS = 'group_id, scope, books, starts_on, ends_on, set_by'

// A meta de um grupo, ou null se o grupo não tem meta (ou a pessoa não é
// do grupo: a RLS esconde). Erro de rede LANÇA — quem chama não pode
// confundir "não deu para buscar" com "não há meta".
export async function getGroupReadingGoal(groupId) {
  const { data, error } = await supabase.from('group_reading_goals').select(COLUMNS).eq('group_id', groupId).maybeSingle()
  if (error) throw new Error(error.message)
  return goalFromRow(data)
}

// Para quem lê com um grupo: a meta desse grupo e a certeza de que a
// resposta vale. `confirmed` só é true quando a mesma sessão conseguiu ler
// a própria linha de user_data — sem isso, uma sessão expirada (a RLS
// devolve vazio, sem erro) pareceria "o grupo não tem mais meta" e tiraria
// a pessoa da leitura em grupo à toa.
export async function checkGroupReadingGoal(groupId) {
  const [goalRes, meRes] = await Promise.all([
    supabase.from('group_reading_goals').select(COLUMNS).eq('group_id', groupId).maybeSingle(),
    supabase.from('user_data').select('user_id').limit(1),
  ])
  if (goalRes.error) throw new Error(goalRes.error.message)
  if (meRes.error) throw new Error(meRes.error.message)
  return { goal: goalFromRow(goalRes.data), confirmed: (meRes.data ?? []).length === 1 }
}

// As metas dos grupos em que a pessoa está (a RLS só deixa ver as desses
// grupos), com o nome do grupo — a lista de "Ler com o grupo".
export async function getMyGroupsReadingGoals() {
  const { data, error } = await supabase.from('group_reading_goals').select(`${COLUMNS}, reading_groups(name)`)
  // Erro de verdade LANÇA: uma lista vazia por falha de rede fazia o app
  // achar que a pessoa não tem leitura em grupo nenhuma.
  if (error) throw new Error(error.message)
  return (data ?? [])
    .map(row => {
      const goal = goalFromRow(row)
      return goal ? { ...goal, groupName: row.reading_groups?.name ?? '' } : null
    })
    .filter(Boolean)
    .sort((a, b) => a.groupName.localeCompare(b.groupName))
}

// Para o moderador: quem segue a meta e quantos capítulos dela cada um já
// leu (migration 0119). null quando o banco ainda não tem a função — o
// painel fica como antes; outro erro LANÇA.
export async function getGroupGoalProgress(groupId) {
  const { data, error } = await supabase.rpc('get_group_goal_progress', { target_group_id: groupId })
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883') return null
    throw new Error(error.message)
  }
  return (data ?? []).map(row => ({
    userId: row.member_user_id, name: row.member_name ?? '', role: row.member_role, isMe: !!row.is_me,
    following: !!row.following, chaptersDone: row.chapters_done ?? null,
    // Banco com a 0125: o dia de entrada e os dias de leitura de cada um
    // vêm junto (antes, uma busca à parte limitada a 1000 pessoas).
    joinedAt: row.joined_at ?? undefined,
    readingDays: Array.isArray(row.reading_days) && row.reading_days.length === 7 ? row.reading_days.map(Boolean) : null,
  }))
}

// Para o moderador: quantos leram hoje e na semana, sem dizer quem (0129).
// null = banco sem a função, ou deu errado: o painel mostra quem está em dia.
export async function getGroupReadingPulse(groupId) {
  const { data, error } = await supabase.rpc('get_group_reading_pulse', { target_group_id: groupId })
  if (error) {
    if (error.code !== 'PGRST202' && error.code !== '42883') console.error('[groupGoalStore] getGroupReadingPulse failed:', error.message)
    return null
  }
  const row = data?.[0]
  return row ? { following: row.following ?? 0, readToday: row.read_today ?? 0, weekDays: row.week_days ?? 0 } : null
}

// Quem entrou no grupo depois que o desafio começou: { [userId]: 'AAAA-MM-DD' }.
// O painel usa para contar o esperado dessas pessoas a partir da entrada.
// Só essas (as demais contam do início); se falhar, {} — todo mundo conta
// do início, como antes.
export async function getLateJoinDates(groupId, startKey) {
  const start = parseGoalDateKey(startKey)
  if (!groupId || !start) return {}
  const { data, error } = await supabase
    .from('reading_group_members')
    .select('user_id, joined_at')
    .eq('group_id', groupId)
    .eq('status', 'joined')
    .gt('joined_at', start.toISOString())
    .limit(1000)
  if (error) { console.error('[groupGoalStore] getLateJoinDates failed:', error.message); return {} }
  return Object.fromEntries((data ?? []).map(r => [r.user_id, joinedDateKey(r.joined_at)]).filter(([, k]) => k))
}

// O painel do moderador de uma vez: a meta e o progresso de cada um, com o
// dia de entrada de quem chegou depois. rows null = banco sem a função.
export async function getGroupGoalPanelData(groupId) {
  const [goal, rows] = await Promise.all([getGroupReadingGoal(groupId), getGroupGoalProgress(groupId)])
  if (!goal || !rows) return { goal, rows }
  const start = parseGoalDateKey(goal.startKey)
  // Com a 0125, cada linha já traz a entrada: conta da entrada quem chegou
  // depois do início. Banco antigo: a busca à parte de antes.
  if (rows.some(r => r.joinedAt !== undefined)) {
    return { goal, rows: rows.map(r => {
      const key = r.joinedAt && start && new Date(r.joinedAt) > start ? joinedDateKey(r.joinedAt) : null
      return { ...r, joinedKey: key }
    }) }
  }
  const joined = await getLateJoinDates(groupId, goal.startKey)
  return { goal, rows: rows.map(r => ({ ...r, joinedKey: joined[r.userId] ?? null })) }
}

export async function setGroupReadingGoal(groupId, { scope, books, startKey, endKey }) {
  const { error } = await supabase.rpc('set_group_reading_goal', {
    p_group_id: groupId, p_scope: scope, p_books: scope === 'books' ? books : [], p_starts_on: startKey, p_ends_on: endKey,
  })
  if (error) throw new Error(error.message)
}

export async function clearGroupReadingGoal(groupId) {
  const { error } = await supabase.rpc('clear_group_reading_goal', { p_group_id: groupId })
  if (error) throw new Error(error.message)
}

// "Ler com o grupo" na linha da pessoa: { groupId, saved } ou null.
export async function getMyGroupReading() {
  const row = await fetchRow()
  const value = row?.group_reading
  return value && typeof value === 'object' && typeof value.groupId === 'string' ? value : null
}

export async function setMyGroupReading(value) {
  await updateRow({ group_reading: value ?? null })
}

// A troca sozinho ↔ grupo numa gravação só: a ordem do plano, os livros e
// a escolha (com o plano de antes guardado) mudam juntos ou não mudam. Em
// gravações separadas, uma falha no meio deixava o plano com os livros do
// grupo e sem o "como estava" para voltar.
// `planPosition` (opcional) leva junto a posição do plano com "o que reler"
// (a resposta sobre os trechos já lidos, src/plan/planRereadMath.js).
export async function saveGroupReadingChoice({ mode, customOrder, groupReading, planPosition = undefined }) {
  await updateRow({
    bible_order_mode: mode, custom_book_order: customOrder ?? null, group_reading: groupReading ?? null,
    ...(planPosition ? { reading_plan_position: planPosition } : null),
  })
}

// ── O progresso próprio da leitura do grupo (migration 0121) ────────────
// Os capítulos que a pessoa leu NA leitura de cada grupo: só conta o que
// ela leu depois que a leitura do grupo existe (inclusive releitura). Não
// é a marcação pessoal da conta. Devolve { [groupId]: ['Livro:cap', …] };
// {} sem a tabela (banco antes da 0121); erro de verdade lança.
export async function getMyGroupGoalProgress() {
  const { data, error } = await supabase.from('group_reading_goal_progress').select('group_id, completed_keys')
  if (error) {
    // Banco antes da 0121: ninguém tem progresso ainda. Outro erro LANÇA —
    // "não consegui ler" não pode virar "não leu nada".
    if (error.code === '42P01' || error.code === 'PGRST205') return {}
    throw new Error(error.message)
  }
  return Object.fromEntries((data ?? []).map(row => [row.group_id, row.completed_keys ?? []]))
}

// Soma capítulos lidos à leitura de um grupo. O banco confere tudo (membro,
// leitura em andamento, livro e capítulo) e devolve a lista completa; null
// quando o banco ainda não tem a função. Outro erro LANÇA.
// Desfaz capítulos marcados na leitura de um grupo (migration 0122): só o
// progresso próprio da pessoa. Devolve a lista que ficou; null quando o
// banco ainda não tem a função. Outro erro LANÇA.
export async function removeGroupGoalProgress(groupId, keys) {
  if (!groupId || !keys || keys.length === 0) return null
  const { data, error } = await supabase.rpc('remove_group_goal_progress', { p_group_id: groupId, p_keys: keys })
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883') return null
    throw new Error(error.message)
  }
  return Array.isArray(data) ? data : []
}

export async function addGroupGoalProgress(groupId, keys) {
  if (!groupId || !keys || keys.length === 0) return null
  const { data, error } = await supabase.rpc('add_group_goal_progress', { p_group_id: groupId, p_keys: keys })
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883') return null
    throw new Error(error.message)
  }
  return Array.isArray(data) ? data : []
}
