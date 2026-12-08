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

export function fetchBookChapters(folder, bookName) {
  const key = `${folder}:${bookName}`
  if (bookTextCache.has(key)) return bookTextCache.get(key)
  const promise = fetch(`${APP_URL}/bible-text/${folder}/${slugify(bookName)}.json`)
    .then(res => (res.ok ? res.json() : null))
    .catch(err => {
      console.error('[bible-text] failed to fetch book text:', bookName, err.message)
      return null
    })
    .then(data => {
      if (!data) bookTextCache.delete(key)
      return data
    })
  bookTextCache.set(key, promise)
  return promise
}
