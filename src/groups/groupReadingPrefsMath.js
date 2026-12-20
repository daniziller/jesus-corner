// groupReadingPrefsMath.js — as preferências da pessoa para a leitura de
// cada grupo: se mantém separada do plano dela e em que dias da semana lê
// a do grupo. Ficam na conta (user_data.group_reading_prefs, migration
// 0122) e, como cópia para a tela ler na hora, no aparelho
// (groupReadingAskStore.js). Aqui só a regra: limpar e juntar.
//
// Formato: { [groupId]: { separate?: boolean, days?: [seg..dom] } }.
const MAX_GROUPS = 50

function cleanOne(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const out = {}
  if (typeof value.separate === 'boolean') out.separate = value.separate
  if (Array.isArray(value.days) && value.days.length === 7 && value.days.some(Boolean)) out.days = value.days.map(Boolean)
  return Object.keys(out).length ? out : null
}

// Só o que tem o formato certo; no máximo os 50 grupos mais recentes.
export function cleanGroupReadingPrefs(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const entries = Object.entries(value)
    .map(([id, v]) => [id, cleanOne(v)])
    .filter(([id, v]) => typeof id === 'string' && id && v)
  return Object.fromEntries(entries.slice(-MAX_GROUPS))
}

// O que o aparelho guardava antes (lista de "separados" e mapa de dias).
export function prefsFromDevice(separateIds, daysMap) {
  const out = {}
  for (const id of Array.isArray(separateIds) ? separateIds : []) if (typeof id === 'string' && id) out[id] = { separate: true }
  for (const [id, days] of Object.entries(daysMap && typeof daysMap === 'object' ? daysMap : {})) out[id] = { ...out[id], days }
  return cleanGroupReadingPrefs(out)
}

// Junta a conta com o aparelho. Em cada grupo e em cada campo vale o da
// CONTA (é o que os outros aparelhos já veem); o aparelho só completa o
// que a conta não tem — é assim que as escolhas antigas sobem para a conta.
// Exceção: `deviceWins`, os grupos cuja escolha mudou neste aparelho e não
// chegou à conta (sem rede) — ali vale a do aparelho, que é a mais nova.
export function mergeGroupReadingPrefs(account, device, deviceWins = []) {
  const a = cleanGroupReadingPrefs(account)
  const d = cleanGroupReadingPrefs(device)
  const wins = new Set(Array.isArray(deviceWins) ? deviceWins : [])
  const out = { ...d }
  for (const [id, value] of Object.entries(a)) out[id] = wins.has(id) ? { ...value, ...d[id] } : { ...d[id], ...value }
  return cleanGroupReadingPrefs(out)
}

export function samePrefs(a, b) {
  const norm = v => JSON.stringify(Object.entries(cleanGroupReadingPrefs(v)).sort(([x], [y]) => x.localeCompare(y)).map(([id, p]) => [id, p.separate ?? null, p.days ?? null]))
  return norm(a) === norm(b)
}
