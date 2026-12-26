// Regras puras da camada de passagem (PassageLayer.jsx): tocar numa
// referência abre o capítulo por cima da leitura, e cada "Voltar" desfaz um
// passo, como as páginas de um navegador. Sem React, sem fetch.
// Uma referência é [livro, cap, vers] ou [livro, cap, vers, capFim, versFim]
// (livro = índice canônico 0–65, o mesmo de originalMath.js).

// Limite do caminho guardado: quem segue ligação atrás de ligação não
// acumula uma pilha sem fim (os passos mais antigos saem primeiro).
export const MAX_PASSAGE_STACK = 20

import { bookNameAt } from './originalMath.js'

export function samePassage(a, b) {
  if (!a || !b || a.length !== b.length) return false
  return a.every((x, i) => x === b[i])
}

// Abre mais uma passagem. Tocar de novo na que já está aberta não empilha.
export function pushPassage(stack, ref) {
  if (!Array.isArray(ref) || ref.length < 3) return stack
  if (samePassage(stack[stack.length - 1], ref)) return stack
  const next = [...stack, ref]
  return next.length > MAX_PASSAGE_STACK ? next.slice(next.length - MAX_PASSAGE_STACK) : next
}

// "Voltar": tira a passagem de cima. Pilha vazia = a camada fecha.
export function popPassage(stack) {
  return stack.slice(0, -1)
}

// Os versos destacados no capítulo aberto (o do começo da referência).
// Um trecho que passa para o capítulo seguinte destaca até o fim deste.
export function highlightRange(ref) {
  const [, c, v, c2, v2] = ref
  if (c2 == null) return { chapter: c, from: v, to: v }
  return { chapter: c, from: v, to: c2 === c ? v2 : Infinity }
}

// Um verso (ou um grupo de versos que a tradução juntou, de `verse` até
// `spanEnd`) está no trecho destacado?
export function inHighlight(range, verse, spanEnd = verse) {
  return verse <= range.to && spanEnd >= range.from
}

// "Ler este capítulo": para onde a leitura abre a partir da passagem
// [livro, cap, v, cap2?, v2?] — o nome do livro em português (é como o App
// acha o bloco e a sessão), o capítulo e o primeiro versículo em foco.
export function passageReadTarget(ref) {
  if (!Array.isArray(ref) || ref.length < 3) return null
  const book = bookNameAt(ref[0], 'pt')
  if (!book) return null
  return { book, chapter: ref[1], verse: ref[2] }
}
