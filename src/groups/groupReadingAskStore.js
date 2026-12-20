// groupReadingAskStore.js — lembra que a pessoa preferiu deixar a leitura
// de um grupo separada do plano dela (para a tela do grupo não perguntar de
// novo) e em que dias lê a do grupo. A tela lê do aparelho, na hora; a
// escolha também vai para a conta (user_data.group_reading_prefs, migration
// 0122) e volta de lá ao abrir o app (syncGroupReadingPrefs), para valer
// nos outros aparelhos. Sem a coluna no banco, fica só no aparelho.
import { fetchRow, updateRow, withRowLock } from '../backend/userDataStore'
import { cleanGroupReadingPrefs, prefsFromDevice, mergeGroupReadingPrefs, samePrefs } from './groupReadingPrefsMath'

const KEY = 'jc:groupReadingSeparate'

function read() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]')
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
    localStorage.setItem(KEY, JSON.stringify((separate ? [...rest, groupId] : rest).slice(-50)))
  } catch { /* sem localStorage: pergunta de novo na próxima visita */ }
  pushToAccount(groupId, { separate: !!separate })
}

// ── Os dias da leitura do grupo, para quem mantém separado ──────────────
// Em que dias da semana (segunda=0) a pessoa lê a leitura DESTE grupo. Só
// vale para quem mantém separado: quem lê com o grupo usa os dias do plano.
const DAYS_KEY = 'jc:groupReadingDays'
// Quantos capítulos da meta a pessoa tinha lido quando o dia começou, para
// a parte de hoje não mudar enquanto ela lê.
const DAY_START_KEY = 'jc:groupReadingDayStart'

function readMap(key) {
  try {
    const map = JSON.parse(localStorage.getItem(key) ?? '{}')
    return map && typeof map === 'object' && !Array.isArray(map) ? map : {}
  } catch { return {} }
}
function writeMap(key, map) {
  try {
    // Só os 50 grupos mais recentes.
    localStorage.setItem(key, JSON.stringify(Object.fromEntries(Object.entries(map).slice(-50))))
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
function pushToAccount(groupId, change) {
  if (typeof groupId !== 'string' || !groupId) return
  withRowLock(async () => {
    const row = await fetchRow()
    if (!row || !('group_reading_prefs' in row)) return
    const prefs = cleanGroupReadingPrefs(row.group_reading_prefs)
    const rest = { ...prefs }
    delete rest[groupId]
    await updateRow({ group_reading_prefs: cleanGroupReadingPrefs({ ...rest, [groupId]: { ...prefs[groupId], ...change } }) })
  }).catch(err => console.error('[groupReadingAskStore] conta', err?.message ?? err))
}

// Ao abrir o app: traz as escolhas da conta para o aparelho (vale a da
// conta) e sobe para a conta o que só o aparelho tinha. Devolve true se o
// aparelho mudou.
export async function syncGroupReadingPrefs() {
  return withRowLock(async () => {
    const row = await fetchRow()
    if (!row || !('group_reading_prefs' in row)) return false
    const device = prefsFromDevice(read(), readMap(DAYS_KEY))
    const merged = mergeGroupReadingPrefs(row.group_reading_prefs, device)
    if (!samePrefs(merged, row.group_reading_prefs)) await updateRow({ group_reading_prefs: merged })
    if (samePrefs(merged, device)) return false
    try {
      const separate = new Set(read())
      const days = readMap(DAYS_KEY)
      for (const [id, pref] of Object.entries(merged)) {
        if (pref.separate === true) separate.add(id)
        if (pref.separate === false) separate.delete(id)
        if (pref.days) { delete days[id]; days[id] = pref.days }
      }
      localStorage.setItem(KEY, JSON.stringify([...separate].slice(-50)))
      writeMap(DAYS_KEY, days)
    } catch { /* sem localStorage: vale o padrão */ }
    return true
  })
}

// ── O que foi marcado hoje com "Marcar como lido" ───────────────────────
// Para oferecer o "Desfazer" só do que a pessoa marcou no próprio dia,
// neste aparelho.
const MARKED_KEY = 'jc:groupReadingMarkedToday'
export function groupMarkedToday(groupId, dayKey) {
  const saved = readMap(MARKED_KEY)[groupId]
  return saved && saved.day === dayKey && Array.isArray(saved.keys) ? saved.keys.filter(k => typeof k === 'string') : []
}
export function setGroupMarkedToday(groupId, dayKey, keys) {
  const map = readMap(MARKED_KEY)
  delete map[groupId]
  writeMap(MARKED_KEY, keys.length ? { ...map, [groupId]: { day: dayKey, keys: [...new Set(keys)].slice(0, 400) } } : map)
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
