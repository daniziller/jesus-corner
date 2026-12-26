// Regras puras da folha "No original" (palavras em hebraico/grego com o
// número de Strong e os versículos ligados) — sem React, sem fetch. Os
// dados vêm de public/bible-original/ e public/bible-xrefs/ (gerados por
// scripts/build-original-words.mjs e scripts/build-cross-refs.mjs).
import { BIBLE_BLOCKS } from '../data/bibleBlocks.js'

const BOOKS_PT = BIBLE_BLOCKS.flatMap(b => b.books)
const BOOKS_EN = BIBLE_BLOCKS.flatMap(b => b.booksEn)
export const OT_BOOK_COUNT = 39

// Índice canônico (0 = Gênesis) pelo nome em português ou inglês.
export function bookIndexFor(name) {
  const i = BOOKS_PT.indexOf(name)
  return i >= 0 ? i : BOOKS_EN.indexOf(name)
}

export function bookNameAt(index, lang) {
  return (lang === 'en' ? BOOKS_EN : BOOKS_PT)[index] ?? null
}

// 'H' (hebraico, AT) ou 'G' (grego, NT).
export function languagePrefix(bookIndex) {
  return bookIndex < OT_BOOK_COUNT ? 'H' : 'G'
}

// [livro, cap, vers] ou [livro, cap, vers, capFim, versFim] → "Provérbios 8:22-30".
export function refLabel(ref, lang) {
  const [b, c, v, c2, v2] = ref
  const name = bookNameAt(b, lang)
  if (c2 == null) return `${name} ${c}:${v}`
  if (c2 === c) return `${name} ${c}:${v}-${v2}`
  return `${name} ${c}:${v}–${c2}:${v2}`
}

function sameVerse(a, b) {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2]
}

// As palavras do versículo com o verbete de cada uma. Os versículos de
// "onde mais aparece" não repetem o próprio versículo aberto.
export function wordEntries(words, lexicon, here) {
  return (words ?? []).map(([word, translit, strong]) => {
    const e = strong ? lexicon?.[strong] : null
    return {
      word, translit, strong,
      lemma: e?.[0] ?? null,
      lemmaTranslit: e?.[1] ?? null,
      gloss: e?.[2] ?? null,
      count: e?.[3] ?? 0,
      refs: (e?.[4] ?? []).filter(r => !here || !sameVerse(r, here)),
    }
  })
}

// Os versos que um trecho cobre dentro de um capítulo (para buscar o
// texto): até `max`, sem passar do fim do capítulo do começo.
export function versesInRef(ref, max = 3) {
  const [, c, v, c2, v2] = ref
  const last = c2 == null ? v : (c2 === c ? v2 : v + max - 1)
  const out = []
  for (let n = v; n <= last && out.length < max; n++) out.push(n)
  return { chapter: c, verses: out, truncated: last - v + 1 > max }
}

// Texto de um verso num capítulo da versão. Quando a tradução junta
// versos (spans), o texto fica no primeiro número do grupo.
export function verseTextIn(chapter, verse) {
  const own = chapter?.verses?.[String(verse)]
  if (own) return own
  for (const [start, end] of Object.entries(chapter?.spans ?? {})) {
    if (Number(start) < verse && verse <= end) return chapter.verses?.[start] ?? null
  }
  return null
}

export function refText(chapters, ref, max = 3) {
  const { chapter, verses, truncated } = versesInRef(ref, max)
  const ch = chapters?.[String(chapter)]
  const parts = []
  for (const v of verses) {
    const text = verseTextIn(ch, v)
    if (text && parts[parts.length - 1] !== text) parts.push(text)
  }
  if (!parts.length) return null
  return parts.join(' ') + (truncated ? ' …' : '')
}

export function formatCount(n, lang) {
  return n.toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR')
}
