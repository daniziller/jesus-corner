// groupReadingAskStore.js — lembra que a pessoa preferiu deixar a leitura
// de um grupo separada do plano dela (para a tela do grupo não perguntar de
// novo) e em que dias lê a do grupo. A tela lê do aparelho, na hora; a
// escolha também vai para a conta (user_data.group_reading_prefs, migration
// 0122) e volta de lá ao abrir o app (syncGroupReadingPrefs), para valer
// nos outros aparelhos. Sem a coluna no banco, fica só no aparelho.
import { fetchRow, updateRow, withRowLock } from '../backend/userDataStore'
import { cleanGroupReadingPrefs, prefsFromDevice, mergeGroupReadingPrefs, samePrefs } from './groupReadingPrefsMath'

const KEY = 'jc:groupReadingSeparate'
const DAYS_KEY = 'jc:groupReadingDays'
// Quantos capítulos da meta a pessoa tinha lido quando o dia começou, para
// a parte de hoje não mudar enquanto ela lê.
const DAY_START_KEY = 'jc:groupReadingDayStart'
const MARKED_KEY = 'jc:groupReadingMarkedToday'
// Grupos cuja escolha mudou aqui e ainda não chegou à conta (sem rede):
// na próxima sincronização, a do aparelho vale.
const PENDING_KEY = 'jc:groupReadingPrefsPending'
// O que a marcação do Desafio mudou no plano da pessoa (groupDeskMath.js).
const DESK_KEY = 'jc:groupReadingDeskMarks'
// A última meta vista do grupo com quem a pessoa lê: o plano dela sai da data
// do grupo, e sem isto o Hoje abria com outra leitura até a meta chegar.
const GOAL_KEY = 'jc:groupReadingGoalSeen'
// Convites de desafio dispensados no Hoje: { grupo: carimbo do desafio }.
const INVITE_KEY = 'jc:groupChallengeInviteLater'
const ALL_KEYS = [KEY, DAYS_KEY, DAY_START_KEY, MARKED_KEY, DESK_KEY, PENDING_KEY, GOAL_KEY, INVITE_KEY]

// ── De qual conta ───────────────────────────────────────────────────────
// Cada conta tem as próprias chaves no aparelho: num celular usado por duas
// pessoas, as escolhas, o "começo do dia" e o "Desfazer" de uma não passam
// para a outra. O App diz quem está logado (setGroupReadingOwner).
let owner = null
const k = base => (owner ? `${base}:${owner}` : base)
export function setGroupReadingOwner(userId) {
  const next = typeof userId === 'string' && userId ? userId : null
  if (next === owner) return
  owner = next
  if (!owner) return
  // As chaves de antes (sem conta) ficam com a primeira conta que entrar
  // depois da atualização e somem do aparelho.
  try {
    for (const base of ALL_KEYS) {
      const legacy = localStorage.getItem(base)
      if (legacy === null) continue
      if (localStorage.getItem(k(base)) === null) localStorage.setItem(k(base), legacy)
      localStorage.removeItem(base)
    }
  } catch { /* sem localStorage */ }
}

function read() {
  try {
    const list = JSON.parse(localStorage.getItem(k(KEY)) ?? '[]')
    return Array.isArray(list) ? list.filter(id => typeof id === 'string') : []
  } catch { return [] }
}

export function keptGroupReadingSeparate(groupId) {
  return read().includes(groupId)
}

export function keepGroupReadingSeparate(groupId, separate = true) {
  try {
    const rest = read().filter(id => id !== groupId)
    // Só os 50 mais recentes: a lista não cresce para sempre.
    localStorage.setItem(k(KEY), JSON.stringify((separate ? [...rest, groupId] : rest).slice(-50)))
  } catch { /* sem localStorage: pergunta de novo na próxima visita */ }
  pushToAccount(groupId, { separate: !!separate })
}

// ── Os dias da leitura do grupo, para quem mantém separado ──────────────
// Em que dias da semana (segunda=0) a pessoa lê a leitura DESTE grupo. Só
// vale para quem mantém separado: quem lê com o grupo usa os dias do plano.

function readMap(key) {
  try {
    const map = JSON.parse(localStorage.getItem(k(key)) ?? '{}')
    return map && typeof map === 'object' && !Array.isArray(map) ? map : {}
  } catch { return {} }
}
function writeMap(key, map) {
  try {
    // Só os 50 grupos mais recentes.
    localStorage.setItem(k(key), JSON.stringify(Object.fromEntries(Object.entries(map).slice(-50))))
  } catch { /* sem localStorage: vale o padrão */ }
}

// null enquanto a pessoa não escolheu.
export function groupReadingDays(groupId) {
  const days = readMap(DAYS_KEY)[groupId]
  return Array.isArray(days) && days.length === 7 && days.some(Boolean) ? days.map(Boolean) : null
}

export function setGroupReadingDays(groupId, days) {
  const map = readMap(DAYS_KEY)
  delete map[groupId]
  writeMap(DAYS_KEY, { ...map, [groupId]: days.map(Boolean) })
  pushToAccount(groupId, { days: days.map(Boolean) })
}

// ── A cópia na conta ────────────────────────────────────────────────────
// Grava a escolha de um grupo na conta, sem esperar: a tela já mudou pelo
// aparelho. Linha sem a coluna (banco antes da 0122) ou falha: fica só no
// aparelho.
function pendingGroups() {
  try {
    const list = JSON.parse(localStorage.getItem(k(PENDING_KEY)) ?? '[]')
    return Array.isArray(list) ? list.filter(id => typeof id === 'string') : []
  } catch { return [] }
}
function setPendingGroups(ids) {
  try {
    if (ids.length) localStorage.setItem(k(PENDING_KEY), JSON.stringify([...new Set(ids)].slice(-50)))
    else localStorage.removeItem(k(PENDING_KEY))
  } catch { /* sem localStorage */ }
}

function pushToAccount(groupId, change) {
  if (typeof groupId !== 'string' || !groupId) return
  setPendingGroups([...pendingGroups(), groupId])
  const mine = owner
  withRowLock(async () => {
    const row = await fetchRow()
    if (!row || !('group_reading_prefs' in row)) return
    const prefs = cleanGroupReadingPrefs(row.group_reading_prefs)
    const rest = { ...prefs }
    delete rest[groupId]
    await updateRow({ group_reading_prefs: cleanGroupReadingPrefs({ ...rest, [groupId]: { ...prefs[groupId], ...change } }) })
    if (owner === mine) setPendingGroups(pendingGroups().filter(id => id !== groupId))
  }).catch(err => console.error('[groupReadingAskStore] conta', err?.message ?? err))
}

// Ao abrir o app: traz as escolhas da conta para o aparelho (vale a da
// conta, menos nos grupos que mudaram aqui sem chegar lá) e sobe para a
// conta o que só o aparelho tinha. Devolve true se o
// aparelho mudou.
export async function syncGroupReadingPrefs() {
  return withRowLock(async () => {
    const row = await fetchRow()
    if (!row || !('group_reading_prefs' in row)) return false
    const device = prefsFromDevice(read(), readMap(DAYS_KEY))
    const pending = pendingGroups()
    const merged = mergeGroupReadingPrefs(row.group_reading_prefs, device, pending)
    if (!samePrefs(merged, row.group_reading_prefs)) await updateRow({ group_reading_prefs: merged })
    setPendingGroups([])
    if (samePrefs(merged, device)) return false
    try {
      const separate = new Set(read())
      const days = readMap(DAYS_KEY)
      for (const [id, pref] of Object.entries(merged)) {
        if (pref.separate === true) separate.add(id)
        if (pref.separate === false) separate.delete(id)
        if (pref.days) { delete days[id]; days[id] = pref.days }
      }
      localStorage.setItem(k(KEY), JSON.stringify([...separate].slice(-50)))
      writeMap(DAYS_KEY, days)
    } catch { /* sem localStorage: vale o padrão */ }
    return true
  })
}

// ── A meta do grupo, como foi vista da última vez ───────────────────────
export function seenGroupGoal(groupId) {
  const goal = readMap(GOAL_KEY)[groupId]
  return goal?.startKey && goal?.endKey ? { ...goal, groupId, seen: true } : null
}
export function rememberGroupGoal(goal) {
  if (!goal?.groupId) return
  const { groupId, scope, books, startKey, endKey } = goal
  writeMap(GOAL_KEY, { [groupId]: { scope, books, startKey, endKey } })
}

// ── O convite do desafio no Hoje ────────────────────────────────────────
// "Agora não" vale para ESTE desafio: outro (novo início ou novos livros)
// convida de novo. A tela do grupo continua oferecendo.
export const dismissedChallengeInvites = () => readMap(INVITE_KEY)
export function dismissChallengeInvite(groupId, stamp) {
  if (groupId && stamp) writeMap(INVITE_KEY, { ...readMap(INVITE_KEY), [groupId]: stamp })
}

// ── O que foi marcado hoje com "Marcar como lido" ───────────────────────
// Para oferecer o "Desfazer" só do que a pessoa marcou no próprio dia,
// neste aparelho.
export function groupMarkedToday(groupId, dayKey) {
  const saved = readMap(MARKED_KEY)[groupId]
  return saved && saved.day === dayKey && Array.isArray(saved.keys) ? saved.keys.filter(k => typeof k === 'string') : []
}
export function setGroupMarkedToday(groupId, dayKey, keys) {
  const map = readMap(MARKED_KEY)
  delete map[groupId]
  writeMap(MARKED_KEY, keys.length ? { ...map, [groupId]: { day: dayKey, keys: [...new Set(keys)].slice(0, 400) } } : map)
}

// O que essa marcação mudou no plano da pessoa, para o "Desfazer" devolver
// tudo mesmo depois de fechar e abrir o app.
export function groupDeskMarks(groupId) {
  return readMap(DESK_KEY)[groupId] ?? null
}
export function setGroupDeskMarks(groupId, entry) {
  const map = readMap(DESK_KEY)
  delete map[groupId]
  writeMap(DESK_KEY, entry ? { ...map, [groupId]: entry } : map)
}

// Devolve o "lidos no começo do dia" de hoje; na primeira vez do dia,
// guarda `done` e devolve ele mesmo. Se a pessoa desmarcou capítulos (done
// caiu abaixo do guardado), o guardado desce junto.
export function groupDayStartDone(groupId, dayKey, done) {
  const map = readMap(DAY_START_KEY)
  const saved = map[groupId]
  if (saved && saved.day === dayKey && Number.isFinite(saved.done) && saved.done <= done) return saved.done
  delete map[groupId]
  writeMap(DAY_START_KEY, { ...map, [groupId]: { day: dayKey, done } })
  return done
}
