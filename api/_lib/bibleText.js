// Busca o JSON de capítulos de um livro direto dos assets estáticos do
// próprio app publicado (public/bible-text/), com cache por instância
// quente da function. Só guarda o que deu certo: antes uma falha passageira
// (5xx, timeout, deploy em andamento) ficava em cache como null e todo
// pedido seguinte pro mesmo livro naquela instância respondia
// "invalid_passage" até ela ser reciclada.
// Guarda a PROMISE (não o resultado) pra que várias passagens do mesmo livro
// validadas em paralelo (Promise.all) não disparem fetches repetidos.
import { slugify } from '../../src/utils/slugify.js'

const APP_URL = 'https://app.jesuscorner.app'
const bookTextCache = new Map()

// Prazo da busca (varredura 2026-12-20): sem ele, o site do app lento
// segurava a function inteira — e a chamada ao modelo nem começava — até
// a Vercel matá-la sem resposta.
export const BIBLE_TEXT_TIMEOUT_MS = 10_000

// Devolve null quando o texto não veio (o contrato de sempre: quem chama
// responde invalid_passage/no_valid_passage). Tempo esgotado sai no log
// com mensagem própria, separada das outras falhas.
export function fetchBookChapters(folder, bookName, timeoutMs = BIBLE_TEXT_TIMEOUT_MS) {
  const key = `${folder}:${bookName}`
  if (bookTextCache.has(key)) return bookTextCache.get(key)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const promise = fetch(`${APP_URL}/bible-text/${folder}/${slugify(bookName)}.json`, { signal: controller.signal })
    .then(res => (res.ok ? res.json() : null))
    .catch(err => {
      if (controller.signal.aborted) console.error(`[bible-text] tempo esgotado (${timeoutMs} ms) ao buscar o texto do livro:`, folder, bookName)
      else console.error('[bible-text] failed to fetch book text:', bookName, err.message)
      return null
    })
    .then(data => {
      clearTimeout(timer)
      if (!data) bookTextCache.delete(key)
      return data
    })
  bookTextCache.set(key, promise)
  return promise
}

// Outros arquivos estáticos do app (estudo do capítulo em bible-context/,
// palavras no original em bible-original/) — mesmo cache e mesmo prazo.
// Falhou, devolve null: quem chama segue sem esse apoio (nunca derruba o
// pedido por causa dele).
// O cache guarda no máximo APP_JSON_CACHE_MAX arquivos (o léxico hebraico
// tem 1,1 MB, Jeremias 825 KB): passou disso, sai o mais antigo.
const APP_JSON_CACHE_MAX = 12
const appJsonCache = new Map()
export function fetchAppJson(path, timeoutMs = BIBLE_TEXT_TIMEOUT_MS) {
  if (appJsonCache.has(path)) {
    const hit = appJsonCache.get(path)
    appJsonCache.delete(path)
    appJsonCache.set(path, hit) // vai para o fim: usado por último
    return hit
  }
  while (appJsonCache.size >= APP_JSON_CACHE_MAX) appJsonCache.delete(appJsonCache.keys().next().value)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const promise = fetch(`${APP_URL}${path}`, { signal: controller.signal })
    .then(res => (res.ok ? res.json() : null))
    .catch(err => {
      console.error('[app-json] failed to fetch:', path, controller.signal.aborted ? 'tempo esgotado' : err.message)
      return null
    })
    .then(data => {
      clearTimeout(timer)
      if (!data) appJsonCache.delete(path)
      return data
    })
  appJsonCache.set(path, promise)
  return promise
}
