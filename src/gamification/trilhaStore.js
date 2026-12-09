// trilhaStore.js — o pouco da Trilha na montanha que fica gravado
// (migration 0097): user_data.journey { startedAt, celebratedLevel,
// showToFriends, sharedLevel } e profiles.trail_level (o nível que amigos
// veem, nulo quando a pessoa não quer mostrar). Pontos, paradas e desafios
// são sempre recalculados (trilhaMath.js).
import { fetchRow, updateRow, withRowLock } from '../backend/userDataStore'
import { supabase } from '../lib/supabaseClient'
import { getSessionUserId } from '../lib/sessionUser'

export function readJourney(row) {
  const j = row?.journey && typeof row.journey === 'object' ? row.journey : {}
  return {
    startedAt: typeof j.startedAt === 'string' ? j.startedAt : null,
    celebratedLevel: Number.isInteger(j.celebratedLevel) ? j.celebratedLevel : 1,
    showToFriends: j.showToFriends === true,
    sharedLevel: Number.isInteger(j.sharedLevel) ? j.sharedLevel : null,
  }
}

// Lê, aplica `patch(journey)` (pura; devolve só os campos que mudam, ou
// null) e grava — dentro do lock da linha, como as outras stores.
export function updateJourney(patch) {
  return withRowLock(async () => {
    const current = readJourney(await fetchRow())
    const changes = patch(current)
    if (!changes) return current
    const next = { ...current, ...changes }
    const updated = await updateRow({ journey: next })
    return readJourney(updated ?? { journey: next })
  })
}

// Entra na trilha na primeira vez (os pontos contam a partir daqui).
export function ensureJourneyStarted(now = new Date()) {
  return updateJourney(j => (j.startedAt ? null : { startedAt: now.toISOString(), celebratedLevel: 1 }))
}

// Grava em profiles o nível visível pros amigos (null = esconder). Só pra
// quem tem conta; convidado não tem perfil.
async function writeTrailLevel(level) {
  const userId = await getSessionUserId()
  if (!userId) return
  const { error } = await supabase.from('profiles').update({ trail_level: level }).eq('user_id', userId)
  if (error) throw new Error(error.message)
}

// Liga/desliga "Mostrar meu nível aos amigos".
export async function setShowToFriends(show, level) {
  await writeTrailLevel(show && level ? level : null)
  return updateJourney(() => ({ showToFriends: !!show, sharedLevel: show && level ? level : null }))
}

// Depois de recalcular: se a pessoa mostra o nível e ele mudou, atualiza
// o perfil. Sem mudança, não toca no banco.
export async function syncSharedLevel(journey, level) {
  if (!journey?.showToFriends || journey.sharedLevel === level) return journey
  await writeTrailLevel(level)
  return updateJourney(() => ({ sharedLevel: level }))
}

export function markLevelCelebrated(level) {
  return updateJourney(j => (j.celebratedLevel >= level ? null : { celebratedLevel: level }))
}
