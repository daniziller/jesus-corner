// Busca os arquivos estáticos da folha "No original" (public/bible-original/
// e public/bible-xrefs/), com cache em memória por arquivo. Nada vai ao
// servidor nem à IA: são arquivos fixos, cacheados pelo service worker
// como o texto bíblico (src/sw.js).
import { BIBLE_BLOCKS } from '../data/bibleBlocks.js'
import { slugify } from '../utils/slugify.js'
import { languagePrefix } from './originalMath.js'

const BOOKS_PT = BIBLE_BLOCKS.flatMap(b => b.books)
const cache = new Map()

function fetchJson(path) {
  if (cache.has(path)) return cache.get(path)
  const p = fetch(path)
    .then(res => { if (!res.ok) throw new Error(`não encontrado: ${path}`); return res.json() })
    .catch(err => { cache.delete(path); throw err })
  cache.set(path, p)
  return p
}

export async function fetchOriginalWords(bookIndex, chapter, verse) {
  const book = await fetchJson(`/bible-original/${slugify(BOOKS_PT[bookIndex])}.json`)
  return book?.[String(chapter)]?.[String(verse)] ?? []
}

// O livro inteiro no original (todas as palavras de todos os versículos)
// — o resumo do estudo escolhe uma palavra por dia.
export function fetchOriginalBook(bookIndex) {
  return fetchJson(`/bible-original/${slugify(BOOKS_PT[bookIndex])}.json`)
}

export function fetchLexicon(bookIndex, lang) {
  const name = languagePrefix(bookIndex) === 'H' ? 'hebraico' : 'grego'
  return fetchJson(`/bible-original/lexico-${name}-${lang === 'en' ? 'en' : 'pt'}.json`)
}

export async function fetchCrossRefs(bookIndex, chapter, verse) {
  const book = await fetchJson(`/bible-xrefs/${slugify(BOOKS_PT[bookIndex])}.json`)
  return book?.[String(chapter)]?.[String(verse)] ?? []
}

// Estudo do capítulo (contexto, o que observar, ligações e leituras
// diferentes) — public/bible-context/<livro>.json, gerado por
// scripts/build-chapter-study.mjs. Um arquivo por livro, com pt e en.
export async function fetchChapterStudy(bookIndex) {
  return fetchJson(`/bible-context/${slugify(BOOKS_PT[bookIndex])}.json`)
}
