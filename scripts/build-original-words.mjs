// Gera public/bible-original/ — as palavras do original (hebraico no AT,
// grego no NT) de cada versículo, com o número de Strong, e o léxico de
// cada número (lema, transliteração, sentido curto, quantas vezes aparece
// e alguns versículos onde aparece).
//
// Fonte: STEPBible-Data (Tyndale House, licença CC BY 4.0 — exige crédito
// à Tyndale House e ao STEPBible.org com link para
// https://STEPBible.github.io/STEPBible-Data, que o app mostra na folha).
// Usa o TAHOT (AT hebraico, texto de Leningrado com as leituras qerê) e o
// TAGNT (NT grego; só as palavras que estão no texto crítico Nestle-Aland,
// base das traduções modernas como a NVT e a NLT). A numeração de
// versículos é a das Bíblias em inglês, a mesma das nossas versões.
//
// Uso (a pasta é um clone do repositório STEPBible-Data):
//   node scripts/build-original-words.mjs --fonte=/caminho/STEPBible-Data
// Os sentidos em português vêm de scripts/data/glosas-pt.tsv (versionado;
// as glosas que faltarem ficam em inglês e são listadas no fim).
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { BIBLE_BLOCKS } from '../src/data/bibleBlocks.js'
import { USFM_CODES } from '../src/data/usfmCodes.js'
import { slugify } from '../src/utils/slugify.js'
import { parseGreekRow, parseHebrewRow, parseLexiconRow, pickSpreadRefs } from './lib/originalWordsParse.mjs'

const arg = process.argv.find(a => a.startsWith('--fonte='))
if (!arg) { console.error('Informe --fonte=/caminho/do/STEPBible-Data'); process.exit(1) }
const SRC = arg.slice('--fonte='.length)
const OUT = new URL('../public/bible-original/', import.meta.url)
const GLOSSES_PT = new URL('./data/glosas-pt.tsv', import.meta.url)
const EXPLANATIONS = new URL('./data/explicacoes-palavras.tsv', import.meta.url)
const MAX_REFS = 6

const booksPt = BIBLE_BLOCKS.flatMap(b => b.books)
const slugByCode = new Map(USFM_CODES.map((c, i) => [c, slugify(booksPt[i])]))
const indexByCode = new Map(USFM_CODES.map((c, i) => [c, i]))

function filesIn(dir, prefix) {
  return readdirSync(join(SRC, dir)).filter(f => f.startsWith(prefix)).map(f => join(SRC, dir, f))
}

// livro (USFM) → capítulo → versículo → [[palavra, transliteração, strong]]
const byBook = new Map()
// strong → lista de versículos (sem repetir), na ordem da Bíblia
const occurrences = new Map()

function addWord(w) {
  const code = w.book.toUpperCase()
  if (!slugByCode.has(code)) throw new Error(`livro desconhecido: ${w.book}`)
  if (!byBook.has(code)) byBook.set(code, {})
  const book = byBook.get(code)
  const ch = (book[w.chapter] ??= {})
  const verse = (ch[w.verse] ??= [])
  verse.push([w.word, w.translit, w.strong])
  if (!w.strong) return
  const ref = [indexByCode.get(code), w.chapter, w.verse]
  const list = occurrences.get(w.strong) ?? []
  const last = list[list.length - 1]
  if (!last || last[0] !== ref[0] || last[1] !== ref[1] || last[2] !== ref[2]) list.push(ref)
  occurrences.set(w.strong, list)
}

const DIR = 'Translators Amalgamated OT+NT'
const ORDER = ['Gen-', 'Jos-', 'Job-', 'Isa-', 'Mat-', 'Act-']
const sources = [...filesIn(DIR, 'TAHOT'), ...filesIn(DIR, 'TAGNT')]
  .sort((a, b) => ORDER.findIndex(p => a.includes(p)) - ORDER.findIndex(p => b.includes(p)))
for (const file of sources) {
  const greek = file.includes('TAGNT')
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const w = greek ? parseGreekRow(line) : parseHebrewRow(line)
    if (w) addWord(w)
  }
}

// Léxico: só os números que aparecem no texto. Os poucos números
// estendidos que o léxico não traz (H0430J…) usam o verbete do mesmo
// número sem a letra, ou o primeiro com os mesmos dígitos.
const allEntries = new Map()
const byDigits = new Map()
for (const file of [...filesIn('Lexicons', 'TBESH'), ...filesIn('Lexicons', 'TBESG')]) {
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const e = parseLexiconRow(line)
    if (!e || allEntries.has(e.strong)) continue
    allEntries.set(e.strong, e)
    const digits = e.strong.slice(0, 5)
    if (!byDigits.has(digits)) byDigits.set(digits, e)
  }
}
const lexicon = new Map()
for (const strong of occurrences.keys()) {
  const e = allEntries.get(strong) ?? allEntries.get(strong.slice(0, 5)) ?? byDigits.get(strong.slice(0, 5))
  if (e) lexicon.set(strong, e)
}

const glossesPt = new Map()
if (existsSync(GLOSSES_PT)) {
  for (const line of readFileSync(GLOSSES_PT, 'utf8').split('\n')) {
    const [strong, gloss] = line.split('\t')
    if (strong && gloss?.trim()) glossesPt.set(strong.trim(), gloss.trim())
  }
}

// Explicações das palavras-chave (strong, pt, en): uma ou duas frases do
// que a palavra original acrescenta à tradução. Só as palavras que valem
// a explicação têm linha aqui.
const explanations = new Map()
if (existsSync(EXPLANATIONS)) {
  for (const line of readFileSync(EXPLANATIONS, 'utf8').split('\n')) {
    const [strong, pt, en] = line.split('\t')
    if (strong && pt?.trim() && en?.trim()) explanations.set(strong.trim(), { pt: pt.trim(), en: en.trim() })
  }
}

mkdirSync(OUT, { recursive: true })
for (const [code, chapters] of byBook) writeFileSync(new URL(`${slugByCode.get(code)}.json`, OUT), JSON.stringify(chapters))

// Dois arquivos por idioma (hebraico e grego), carregados só quando a
// pessoa abre a folha num livro daquele testamento.
const missingPt = []
const missingLex = []
for (const lang of ['pt', 'en']) {
  for (const prefix of ['H', 'G']) {
    const out = {}
    for (const [strong, refs] of occurrences) {
      if (!strong.startsWith(prefix)) continue
      const e = lexicon.get(strong)
      if (!e) { if (lang === 'en') missingLex.push(strong); continue }
      let gloss = e.gloss
      if (lang === 'pt') {
        gloss = glossesPt.get(strong)
        if (!gloss) { missingPt.push(strong); gloss = e.gloss }
      }
      const entry = [e.lemma, e.translit, gloss, refs.length, pickSpreadRefs(refs, MAX_REFS), e.kind]
      const ex = explanations.get(strong)
      if (ex) entry.push(ex[lang])
      out[strong] = entry
    }
    writeFileSync(new URL(`lexico-${prefix === 'H' ? 'hebraico' : 'grego'}-${lang}.json`, OUT), JSON.stringify(out))
  }
}

// Lista para traduzir: strong, lema e sentido em inglês dos que faltam.
if (missingPt.length) {
  const rows = missingPt.map(s => [s, lexicon.get(s).lemma, lexicon.get(s).gloss].join('\t'))
  writeFileSync(new URL('./data/glosas-faltando.tsv', import.meta.url), rows.join('\n') + '\n')
}
// Candidatas a palavra-chave (para escrever as explicações): substantivos,
// verbos e adjetivos que aparecem pelo menos 3 vezes, com a definição do
// léxico. --candidatas=/caminho/arquivo.tsv (arquivo de trabalho, fora do repositório).
const candArg = process.argv.find(a => a.startsWith('--candidatas='))
if (candArg) {
  const rows = [...occurrences].filter(([s, refs]) => refs.length >= 3 && ['n', 'v', 'a'].includes(lexicon.get(s)?.kind))
    .sort((a, b) => b[1].length - a[1].length)
    .map(([s, refs]) => { const e = lexicon.get(s); return [s, e.lemma, e.translit, e.gloss, glossesPt.get(s) ?? '', refs.length, e.definition].join('\t') })
  writeFileSync(candArg.slice('--candidatas='.length), rows.join('\n') + '\n')
  console.log(`candidatas a palavra-chave: ${rows.length}`)
}
console.log(`explicações de palavras-chave: ${explanations.size}`)
const words = [...byBook.values()].reduce((n, chs) => n + Object.values(chs).reduce((m, vs) => m + Object.values(vs).reduce((k, ws) => k + ws.length, 0), 0), 0)
console.log(`${byBook.size} livros, ${words} palavras, ${lexicon.size} verbetes`)
console.log(`sem verbete no léxico: ${missingLex.length}${missingLex.length ? ` (${missingLex.slice(0, 10).join(', ')}…)` : ''}`)
console.log(`sem sentido em português: ${missingPt.length}${missingPt.length ? ' → scripts/data/glosas-faltando.tsv' : ''}`)
