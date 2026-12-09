// Parte pura do seletor de versões (sem React nem localStorage), para
// testar em Node: scripts/test-versoes-biblia.mjs.
import { findBibleVersion } from '../data/bibleVersions.js'
import { BIBLE_BLOCKS } from '../data/bibleBlocks.js'

// Nome do livro em português → em inglês e vice-versa, pela posição em
// bibleBlocks.js (a mesma fonte do script que gera os arquivos).
let namePairs = null
function bookNamesFor(bookKey) {
  if (!namePairs) {
    namePairs = new Map()
    for (const block of BIBLE_BLOCKS) {
      block.books.forEach((pt, i) => {
        const pair = { pt, en: block.booksEn[i] }
        namePairs.set(pt, pair)
        namePairs.set(pair.en, pair)
      })
    }
  }
  return namePairs.get(bookKey) ?? null
}

// O nome que dá o arquivo de um livro numa versão: o arquivo usa o nome no
// idioma do TEXTO da versão (ver scripts/build-bible-text.mjs). Aceita o
// nome em português ou em inglês.
export function bookKeyForVersion(versionId, bookKey) {
  const lang = findBibleVersion(versionId)?.lang
  const names = bookNamesFor(bookKey)
  return (lang && names?.[lang]) || bookKey
}

// O número que aparece antes do versículo: "9" ou, num agrupado da
// tradução (a NTLH junta 9 e 10 num texto só), "9-10".
export function verseLabel(verse, chapter) {
  const last = chapter?.spans?.[String(verse)]
  return last && last > verse ? `${verse}-${last}` : String(verse)
}

// "NVT" ou, comparando, "NVT · NLT".
export function versionChipLabel(primary, compare) {
  if (!primary) return ''
  return compare && compare.id !== primary.id ? `${primary.short} · ${compare.short}` : primary.short
}

// O texto da segunda versão para um parágrafo da primeira: os versículos
// daquele parágrafo, na ordem, com o número de cada um. Versículos que a
// segunda versão não tem (omitidos na tradução, ou agrupados noutro
// número) ficam de fora. Devolve [{ verse, text }] — vazio se nada.
export function compareSegments(verseNums, compareChapter) {
  const verses = compareChapter?.verses ?? {}
  return verseNums
    .filter(v => typeof verses[String(v)] === 'string' && verses[String(v)].trim())
    .map(v => ({ verse: v, text: verses[String(v)] }))
}

// Versículos que só existem na segunda versão e cairiam entre parágrafos
// da primeira (ex.: a segunda separa 20 e 21, a primeira junta em 20) —
// entram no parágrafo da primeira que termina logo antes deles, para nada
// da segunda sumir. Devolve, por índice de parágrafo, os números extras.
export function extraCompareVerses(paragraphs, compareChapter) {
  const inPrimary = new Set(paragraphs.flat())
  const extras = paragraphs.map(() => [])
  const nums = Object.keys(compareChapter?.verses ?? {}).map(Number).filter(v => !inPrimary.has(v)).sort((a, b) => a - b)
  for (const v of nums) {
    let idx = 0
    paragraphs.forEach((p, i) => { if (p.length && p[0] <= v) idx = i })
    extras[idx].push(v)
  }
  return extras
}
