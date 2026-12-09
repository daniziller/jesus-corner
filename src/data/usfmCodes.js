// Códigos USFM de 3 letras dos 66 livros, na ordem canônica — a mesma
// posição dos livros em BIBLE_BLOCKS (books/booksEn). A API.Bible identifica
// livros e capítulos por eles (ex.: "GEN.1"). Usado pelo gerador do texto
// (scripts/build-bible-text.mjs) e pelo áudio gravado da NAA
// (src/audio/recordedBible.js).
import { BIBLE_BLOCKS } from './bibleBlocks.js'

export const USFM_CODES = [
  'GEN', 'EXO', 'LEV', 'NUM', 'DEU', 'JOS', 'JDG', 'RUT', '1SA', '2SA', '1KI', '2KI', '1CH', '2CH', 'EZR', 'NEH', 'EST',
  'JOB', 'PSA', 'PRO', 'ECC', 'SNG',
  'ISA', 'JER', 'LAM', 'EZK', 'DAN', 'HOS', 'JOL', 'AMO', 'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL',
  'MAT', 'MRK', 'LUK', 'JHN',
  'ACT',
  'ROM', '1CO', '2CO', 'GAL', 'EPH', 'PHP', 'COL', '1TH', '2TH', '1TI', '2TI', 'TIT', 'PHM', 'HEB', 'JAS', '1PE', '2PE', '1JN', '2JN', '3JN', 'JUD',
  'REV',
]

let byName = null
// O código USFM de um livro pelo nome em português ou em inglês, como em
// bibleBlocks.js. Nulo se o nome não existe.
export function usfmForBook(name) {
  if (!byName) {
    byName = new Map()
    BIBLE_BLOCKS.flatMap(b => b.books).forEach((n, i) => byName.set(n, USFM_CODES[i]))
    BIBLE_BLOCKS.flatMap(b => b.booksEn).forEach((n, i) => byName.set(n, USFM_CODES[i]))
  }
  return byName.get(name) ?? null
}
