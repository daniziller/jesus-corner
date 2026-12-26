// Gera public/bible-xrefs/<slug>.json — os versículos ligados a cada
// versículo (referências cruzadas), para a folha "No original" da leitura.
//
// Fonte: OpenBible.info (https://www.openbible.info/labs/cross-references/,
// licença CC BY), cerca de 340 mil ligações com votos de leitores, que
// partiram do Treasury of Scripture Knowledge. Ficam as mais votadas de
// cada versículo (até MAX_PER_VERSE, com pelo menos MIN_VOTES votos).
//
// Uso:
//   curl -sLo /tmp/x.zip https://a.openbible.info/data/cross-references.zip && unzip -o /tmp/x.zip -d /tmp/xr
//   node scripts/build-cross-refs.mjs --fonte=/tmp/xr/cross_references.txt
// Formato de saída: { capítulo: { versículo: [[livro, cap, vers, capFim, versFim], …] } },
// com o livro pelo índice canônico (0 = Gênesis … 65 = Apocalipse); capFim
// e versFim só aparecem quando a ligação é um trecho.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { BIBLE_BLOCKS } from '../src/data/bibleBlocks.js'
import { slugify } from '../src/utils/slugify.js'
import { parseCrossRefLine, topCrossRefs } from './lib/crossRefsParse.mjs'

const arg = process.argv.find(a => a.startsWith('--fonte='))
if (!arg) { console.error('Informe --fonte=/caminho/cross_references.txt'); process.exit(1) }
const OUT = new URL('../public/bible-xrefs/', import.meta.url)
const MAX_PER_VERSE = 8
const MIN_VOTES = 2

const slugs = BIBLE_BLOCKS.flatMap(b => b.books).map(slugify)
const byVerse = new Map() // "livro.cap.vers" → [{ to, votes }]
let skipped = 0
for (const line of readFileSync(arg.slice('--fonte='.length), 'utf8').split('\n')) {
  const r = parseCrossRefLine(line)
  if (!r) { if (line.trim() && !line.startsWith('From')) skipped++; continue }
  const key = r.from.join('.')
  if (!byVerse.has(key)) byVerse.set(key, [])
  byVerse.get(key).push(r)
}

const books = slugs.map(() => ({}))
let total = 0
for (const [key, list] of byVerse) {
  const [b, c, v] = key.split('.').map(Number)
  const top = topCrossRefs(list, MAX_PER_VERSE, MIN_VOTES)
  if (!top.length) continue
  ;((books[b][c] ??= {})[v] = top)
  total += top.length
}
mkdirSync(OUT, { recursive: true })
books.forEach((chapters, i) => writeFileSync(new URL(`${slugs[i]}.json`, OUT), JSON.stringify(chapters)))
console.log(`${byVerse.size} versículos com ligações, ${total} ligações gravadas, ${skipped} linhas ignoradas`)
