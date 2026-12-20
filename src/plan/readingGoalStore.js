// A meta de leitura com data (coluna reading_goal, migration 0102) foi
// aposentada em 2026-12-20 (pedido dela): a pessoa escolhe só o TEMPO de
// leitura por dia (reading_minutes, ver stepMinutesStore.js) e o app diz
// quando a Bíblia termina nesse ritmo (TempoLeituraScreen.jsx).
//
// getReadingGoal() devolve sempre null — as telas que ainda perguntam pela
// meta caem no caminho "sem meta". A coluna continua no banco só para a
// conversão de quem já tinha meta (takeLegacyReadingGoal, usada pelo App).
import { fetchRow, updateRow } from '../backend/userDataStore'
import { isValidGoal } from './readingGoalMath'

export async function getReadingGoal() {
  return null
}

// A meta antiga guardada na conta (ou null), para converter em tempo.
export async function takeLegacyReadingGoal() {
  const row = await fetchRow()
  return isValidGoal(row?.reading_goal) ? row.reading_goal : null
}

export async function clearLegacyReadingGoal() {
  await updateRow({ reading_goal: null })
}
