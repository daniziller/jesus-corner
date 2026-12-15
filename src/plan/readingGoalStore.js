// A meta de leitura guardada na conta — coluna reading_goal (jsonb,
// migration 0102): { preset, days, setKey, endKey }. Ver makeGoal em
// readingGoalMath.js. null = a pessoa ainda não escolheu uma meta.
import { fetchRow, updateRow } from '../backend/userDataStore'
import { isValidGoal } from './readingGoalMath'

export async function getReadingGoal() {
  const row = await fetchRow()
  return isValidGoal(row?.reading_goal) ? row.reading_goal : null
}

export async function setReadingGoal(goal) {
  if (goal !== null && !isValidGoal(goal)) throw new Error('reading_goal inválida')
  await updateRow({ reading_goal: goal })
  return goal
}
