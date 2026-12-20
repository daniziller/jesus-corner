// groupReadingAskStore.js — lembra, neste aparelho, que a pessoa preferiu
// deixar a leitura de um grupo separada do plano dela, para a tela do grupo
// não perguntar de novo a cada visita. É só uma preferência de tela: nada
// do plano depende disto, e limpar o aparelho só faz a pergunta voltar.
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
