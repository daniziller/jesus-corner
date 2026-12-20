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
