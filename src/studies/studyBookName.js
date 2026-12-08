// studyBookName.js — nome do livro de um dia de estudo PARA MOSTRAR.
// `sess.book` é o nome em português e continua sendo o dado guardado
// (chave de marcação, de abrir a Bíblia, de gerar o dia) — só o que a
// pessoa lê muda de idioma. Dias antigos podem não ter `bookEn`: cai na
// tabela de nomes da busca.
import { bookDisplayName } from '../busca/referencia.js'

export function studyBookName(sess, lang = 'pt') {
  if (!sess?.book) return ''
  return lang === 'en' ? (sess.bookEn ?? bookDisplayName(sess.book, 'en')) : sess.book
}
