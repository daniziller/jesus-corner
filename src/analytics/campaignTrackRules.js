// Campanhas — as regras do que o aparelho guarda depois do cadastro de quem
// chegou por um anúncio (ver campaignTrack.js, que é quem lê e grava).
// Arquivo sem dependência de navegador: tem teste em scripts/test-campanhas.mjs.
import { isValidCode, TRACK_DAYS } from '../admin/campaignMath.js'
import { pendingBelongsTo, normEmail } from '../auth/pendingForAccount.js'

const DAY_MS = 24 * 60 * 60 * 1000

// O que fica no aparelho. Dono: a conta (userId), ou — antes de existir
// sessão — o e-mail do cadastro ou o provedor escolhido (Google/Apple).
export function newTrack(code, owner = {}, now = Date.now()) {
  if (!isValidCode(code)) return null
  const email = normEmail(owner.email)
  const who = owner.userId ? { userId: owner.userId } : email ? { email } : owner.provider ? { provider: owner.provider } : null
  return who ? { code, savedAt: now, counted: [], lastPing: '', ...who } : null
}

export function parseTrack(raw, now = Date.now()) {
  let saved = null
  try { saved = JSON.parse(raw || 'null') } catch { return null }
  if (!saved || typeof saved !== 'object' || !isValidCode(saved.code)) return null
  const age = now - Number(saved.savedAt)
  // Um dia de folga sobre a janela do servidor, que conta em dias de calendário.
  if (!Number.isFinite(age) || age < 0 || age > (TRACK_DAYS + 1) * DAY_MS) return null
  return { ...saved, counted: Array.isArray(saved.counted) ? saved.counted.filter(c => typeof c === 'string') : [], lastPing: typeof saved.lastPing === 'string' ? saved.lastPing : '' }
}

// Este registro é desta conta? Preso a um id, só vale para ele; preso a um
// e-mail/provedor, vale para a conta que bate (e passa a ser dela).
export function trackBelongsTo(track, authUser, now = Date.now()) {
  if (!track || !authUser?.id) return false
  if (track.userId) return track.userId === authUser.id
  return pendingBelongsTo(track, authUser, now)
}

// Vale avisar agora? Uma vez por dia basta, a não ser que algo tenha mudado
// (começou o teste, assinou): aí `changed` força o aviso.
export function shouldPing(track, { today, changed = false } = {}) {
  if (!track) return false
  return changed || track.lastPing !== today
}
