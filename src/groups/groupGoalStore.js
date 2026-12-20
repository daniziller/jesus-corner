// Meta de leitura do grupo (migration 0117) — o que fala com o Supabase.
// A regra (livros da meta, cronograma, ritmo) mora em groupGoalMath.js.
// Quem define ou tira a meta é conferido no banco (set_group_reading_goal /
// clear_group_reading_goal: só moderador).
import { supabase } from '../lib/supabaseClient'
import { fetchRow, updateRow } from '../backend/userDataStore'
import { goalFromRow } from './groupGoalMath'

const COLUMNS = 'group_id, scope, books, starts_on, ends_on, set_by'

// A meta de um grupo, ou null se o grupo não tem meta. Banco antes da 0117
// (tabela ainda não existe) também dá null: a tela só não mostra a meta.
export async function getGroupReadingGoal(groupId) {
  const { data, error } = await supabase.from('group_reading_goals').select(COLUMNS).eq('group_id', groupId).maybeSingle()
  if (error) { console.error('[groupGoalStore] getGroupReadingGoal failed:', error.message); return null }
  return goalFromRow(data)
}

// As metas dos grupos em que a pessoa está (a RLS só deixa ver as desses
// grupos), com o nome do grupo — a lista de "Ler com o grupo".
export async function getMyGroupsReadingGoals() {
  const { data, error } = await supabase.from('group_reading_goals').select(`${COLUMNS}, reading_groups(name)`)
  if (error) { console.error('[groupGoalStore] getMyGroupsReadingGoals failed:', error.message); return [] }
  return (data ?? [])
    .map(row => {
      const goal = goalFromRow(row)
      return goal ? { ...goal, groupName: row.reading_groups?.name ?? '' } : null
    })
    .filter(Boolean)
    .sort((a, b) => a.groupName.localeCompare(b.groupName))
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
