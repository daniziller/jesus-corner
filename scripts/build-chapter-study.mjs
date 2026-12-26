// scripts/build-chapter-study.mjs — junta o estudo de cada capítulo (um JSON
// por capítulo, escrito e revisado à parte) em public/bible-context/<livro>.json,
// que o app lê na folha "Estudo do capítulo" (ChapterStudySheet.jsx).
//
// Uso: node scripts/build-chapter-study.mjs --fonte=/pasta/com/BB-CCC.json
//
// Cada BB-CCC.json traz { b, c, pt, en, fontes }: o contexto do capítulo, o
// que observar, as ligações (refs tiradas das referências cruzadas do
// OpenBible.info) e, quando há divergência conhecida entre tradições, as
// "leituras diferentes". O texto foi escrito a partir de comentários de
// domínio público (Pais da Igreja e medievais via HistoricalChristianFaith/
// Commentaries-Database; Matthew Henry via CCEL). Este script só confere e
// junta: um arquivo inválido para o build (nada pela metade vai ao ar).
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { BIBLE_BLOCKS } from '../src/data/bibleBlocks.js'
import { VERSES_PER_CHAPTER } from '../src/data/versiculosPorCapitulo.js'
import { slugify } from '../src/utils/slugify.js'
import { checkChapterStudy } from './lib/chapterStudyCheck.mjs'

const BOOKS = BIBLE_BLOCKS.flatMap(b => b.books)
const VERSES = BOOKS.map(n => VERSES_PER_CHAPTER[n])
const arg = process.argv.find(a => a.startsWith('--fonte='))
if (!arg) { console.error('uso: node scripts/build-chapter-study.mjs --fonte=/pasta'); process.exit(1) }
const dir = arg.slice('--fonte='.length)

// Nomes das fontes em inglês (o texto é escrito com os nomes em português).
const SOURCE_EN = {
  'Agostinho': 'Augustine', 'Agostinho de Hipona': 'Augustine of Hippo', 'João Crisóstomo': 'John Chrysostom',
  'Crisóstomo': 'Chrysostom', 'Ambrósio': 'Ambrose', 'Ambrósio de Milão': 'Ambrose of Milan', 'Jerônimo': 'Jerome',
  'Tomás de Aquino': 'Thomas Aquinas', 'Cirilo de Alexandria': 'Cyril of Alexandria', 'Orígenes': 'Origen',
  'Orígenes de Alexandria': 'Origen of Alexandria', 'Teodoreto de Ciro': 'Theodoret of Cyrus', 'Gregório Magno': 'Gregory the Great',
  'Basílio de Cesareia': 'Basil of Caesarea', 'Basílio': 'Basil', 'Beda': 'Bede', 'Ireneu de Lyon': 'Irenaeus of Lyons',
  'Ireneu': 'Irenaeus', 'Tertuliano': 'Tertullian', 'Efrém, o Sírio': 'Ephrem the Syrian', 'Efrém': 'Ephrem',
  'Gregório de Nissa': 'Gregory of Nyssa', 'Justino Mártir': 'Justin Martyr', 'Vitorino de Petávio': 'Victorinus of Pettau',
  'André de Cesareia': 'Andrew of Caesarea', 'João Calvino': 'John Calvin', 'Calvino': 'Calvin', 'Martinho Lutero': 'Martin Luther',
  'Lutero': 'Luther', 'João Wesley': 'John Wesley', 'Hilário de Poitiers': 'Hilary of Poitiers', 'Cipriano': 'Cyprian',
  'Clemente de Alexandria': 'Clement of Alexandria', 'Atanásio': 'Athanasius', 'Cassiodoro': 'Cassiodorus', 'Ambrosiaster': 'Ambrosiaster',
}

const files = readdirSync(dir).filter(f => /^\d\d-\d\d\d\.json$/.test(f)).sort()
const books = new Map()
const problems = []
for (const f of files) {
  const d = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'))
  const errs = checkChapterStudy(d, VERSES)
  if (errs.length) { problems.push(`${f}: ${errs.join('; ')}`); continue }
  const pt = (d.fontes ?? []).filter(Boolean)
  if (!books.has(d.b)) books.set(d.b, {})
  books.get(d.b)[String(d.c)] = { pt: d.pt, en: d.en, f: { pt, en: pt.map(n => SOURCE_EN[n] ?? n) } }
}
if (problems.length) {
  console.error(`${problems.length} capítulo(s) com problema:\n` + problems.join('\n'))
  process.exit(1)
}
mkdirSync('public/bible-context', { recursive: true })
let chapters = 0
for (const [b, data] of books) {
  writeFileSync(`public/bible-context/${slugify(BOOKS[b])}.json`, JSON.stringify(data))
  chapters += Object.keys(data).length
}
console.log(`estudo do capítulo: ${chapters} capítulos em ${books.size} livros`)
