// Gera public/bible-text/<versao>/<slug>.json a partir da API.Bible
// (rest.api.bible) — versões licenciadas: NLT (inglês) e NVT (português).
// Precisa de API_BIBLE_KEY no ambiente (.env local, nunca commitado).
//
// Usa BIBLE_BLOCKS (a mesma fonte da verdade que o resto do app já usa) pra
// determinar a ordem canônica dos 66 livros e os nomes exatos (pt/en) que o
// app espera — o slug gerado aqui bate com o slug que o app calcula em
// runtime (ver src/utils/slugify.js), sem precisar de tabela de mapeamento
// extra. Os códigos USFM de 3 letras abaixo são universais (mesma ordem
// canônica em qualquer idioma), então bastam UMA tabela pros dois idiomas.
//
// Formato de saída por livro:
//   { "<capítulo>": {
//       "verses": { "<versículo>": "texto..." },
//       "breaks": { "<versículo>": "P" | "L" }
//     }, ... }
// "breaks" marca, por versículo, se ele começa um PARÁGRAFO novo ("P") ou
// só uma LINHA nova dentro do mesmo parágrafo ("L" — poesia/diálogo
// poético). Quebras de linha DENTRO de um mesmo versículo (poesia longa
// que continua no mesmo número, ex: Salmo 23:4) ficam embutidas como um
// caractere "\n" literal no próprio texto do versículo — ver
// src/screens/ReadingBlockView.jsx (BibleTextPanel) pra como isso é lido.
//
// node scripts/build-bible-text.mjs [--only=en|pt|<pasta>] [--books=SNG,NUM]

import { writeFile, mkdir } from 'node:fs/promises'
import { BIBLE_BLOCKS } from '../src/data/bibleBlocks.js'
import { slugify } from '../src/utils/slugify.js'
import { extractChapter, missingVerses, cleanVerseText } from './lib/bibleTextParse.mjs'

const OUT_DIR = new URL('../public/bible-text/', import.meta.url)
const EXPECTED_TOTAL_VERSES = 31102
const API_BASE = 'https://rest.api.bible/v1'
const API_KEY = process.env.API_BIBLE_KEY
const REQUEST_DELAY_MS = 150

const VERSIONS = [
  { key: 'en', folder: 'en-nlt', bibleId: 'd6e14a625393b4da-01', label: 'NLT' },
  { key: 'pt', folder: 'pt-nvt', bibleId: '41a6caa722a21d88-01', label: 'NVT' },
  { key: 'pt', folder: 'pt-ntlh', bibleId: 'acef2bc597c450a1-01', label: 'NTLH' },
]

// Ordem canônica dos 66 livros — mesma posição de BIBLE_BLOCKS.pt/en.
const USFM_CODES = [
  'GEN', 'EXO', 'LEV', 'NUM', 'DEU', 'JOS', 'JDG', 'RUT', '1SA', '2SA', '1KI', '2KI', '1CH', '2CH', 'EZR', 'NEH', 'EST',
  'JOB', 'PSA', 'PRO', 'ECC', 'SNG',
  'ISA', 'JER', 'LAM', 'EZK', 'DAN', 'HOS', 'JOL', 'AMO', 'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL',
  'MAT', 'MRK', 'LUK', 'JHN',
  'ACT',
  'ROM', '1CO', '2CO', 'GAL', 'EPH', 'PHP', 'COL', '1TH', '2TH', '1TI', '2TI', 'TIT', 'PHM', 'HEB', 'JAS', '1PE', '2PE', '1JN', '2JN', '3JN', 'JUD',
  'REV',
]

function canonicalBooks() {
  const pt = []
  const en = []
  for (const block of BIBLE_BLOCKS) {
    pt.push(...block.books)
    en.push(...block.booksEn)
  }
  if (pt.length !== 66 || en.length !== 66 || USFM_CODES.length !== 66) {
    throw new Error(`Esperava 66 livros, achei pt=${pt.length} en=${en.length} usfm=${USFM_CODES.length}`)
  }
  return { pt, en }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

// Faz a chamada com retry/backoff em 429 (limite de requisição) — a API não
// expõe headers de rate limit, então trata qualquer 429 genericamente.
async function apiGet(path, attempt = 1) {
  const res = await fetch(`${API_BASE}${path}`, { headers: { 'api-key': API_KEY } })
  if (res.status === 429 && attempt <= 5) {
    const wait = attempt * 1000
    console.warn(`  429 recebido, esperando ${wait}ms (tentativa ${attempt})...`)
    await sleep(wait)
    return apiGet(path, attempt + 1)
  }
  if (!res.ok) throw new Error(`Falha ao buscar ${path}: ${res.status} ${await res.text().catch(() => '')}`)
  return res.json()
}

function countVerses(chapters) {
  return Object.values(chapters).reduce((sum, ch) => sum + Object.keys(ch.verses).length, 0)
}

async function fetchBookChapters(bibleId, bookId) {
  const bookData = await apiGet(`/bibles/${bibleId}/books/${bookId}?include-chapters=true`)
  const chapterNumbers = bookData.data.chapters
    .map(c => c.number)
    .filter(n => n !== 'intro')

  const chapters = {}
  for (const num of chapterNumbers) {
    const chData = await apiGet(`/bibles/${bibleId}/chapters/${bookId}.${num}?content-type=json`)
    chapters[num] = extractChapter(chData.data.content)
    await sleep(REQUEST_DELAY_MS)
  }
  return chapters
}

async function main() {
  if (!API_KEY) throw new Error('API_BIBLE_KEY não definida no ambiente (.env local).')
  const { pt, en } = canonicalBooks()
  const namesByLang = { pt, en }

  // `--only=en` gera só as versões em inglês; `--only=pt-ntlh` (o nome da
  // pasta) gera só aquela versão.
  const only = process.argv.find(a => a.startsWith('--only='))?.split('=')[1]
  // `--books=SNG,NUM` refaz só esses livros (códigos USFM) e pula a
  // conferência do total da Bíblia.
  const onlyBooks = process.argv.find(a => a.startsWith('--books='))?.split('=')[1]?.split(',')
  for (const version of VERSIONS.filter(v => !only || v.key === only || v.folder === only)) {
    await mkdir(new URL(`${version.folder}/`, OUT_DIR), { recursive: true })
    const names = namesByLang[version.key]

    console.log(`Baixando ${version.label} (${version.folder}), livro por livro...`)
    let total = 0
    let files = 0
    const report = { missing: [], spans: [], warnings: [] }
    for (let i = 0; i < 66; i++) {
      const usfm = USFM_CODES[i]
      if (onlyBooks && !onlyBooks.includes(usfm)) continue
      const chapters = await fetchBookChapters(version.bibleId, usfm)
      const n = countVerses(chapters)
      if (n === 0) throw new Error(`Capítulo vazio detectado em ${version.folder}: ${usfm} (${names[i]})`)
      total += n

      // Texto limpo por versículo. Versículos agrupados ("20-21") ficam no
      // primeiro número; o segundo não existe no arquivo, e `spans` guarda
      // até onde vai o agrupado ({ "20": 21 }) para a leitura mostrar
      // "20-21". Só aparece no capítulo que tem agrupados.
      const out = {}
      for (const ch of Object.keys(chapters)) {
        const verses = {}
        for (const vs of Object.keys(chapters[ch].verses)) verses[vs] = cleanVerseText(chapters[ch].verses[vs])
        out[ch] = { verses, breaks: chapters[ch].breaks }
        const spans = Object.entries(chapters[ch].spans)
        if (spans.length) out[ch].spans = Object.fromEntries(spans.map(([first, last]) => [first, Number(last)]))
        const ref = `${usfm} ${ch}`
        for (const v of missingVerses(chapters[ch])) report.missing.push(`${ref}:${v}`)
        for (const [first, last] of Object.entries(chapters[ch].spans)) report.spans.push(`${ref}:${first}-${last}`)
        for (const w of chapters[ch].warnings) report.warnings.push(`${ref}${w.verse ? ':' + w.verse : ''} ${w.kind} "${w.text}"`)
      }

      const slug = slugify(names[i])
      await writeFile(new URL(`${version.folder}/${slug}.json`, OUT_DIR), JSON.stringify(out))
      files += 1
      console.log(`  ${i + 1}/66 ${usfm} (${names[i]}) — ${n} versículos`)
    }
    console.log(`${version.label}: ${total} versículos escritos em ${files} arquivo(s).`)
    // Para conferir depois de rodar: o que ainda falta, onde a tradução
    // agrupa versículos e o texto sem verseId que foi aproveitado ou ficou
    // de fora. Versículos que a própria tradução omite (ex.: Mateus 17:21
    // na NLT) aparecem em "faltando" e estão certos.
    console.log(`  faltando (${report.missing.length}): ${report.missing.join(', ') || 'nenhum'}`)
    console.log(`  agrupados (${report.spans.length}): ${report.spans.join(', ') || 'nenhum'}`)
    console.log(`  avisos de texto sem verseId (${report.warnings.length}):`)
    for (const w of report.warnings) console.log(`    ${w}`)
    // A conferência conta os versículos cobertos: um agrupado "20-21" vale
    // dois. A NTLH agrupa muito (297 trechos, 793 versículos) e, sem isso,
    // parecia estar faltando texto.
    const inSpans = report.spans.reduce((sum, s) => {
      const [first, last] = s.split(':')[1].split('-').map(Number)
      return sum + (last - first)
    }, 0)
    const covered = total + inSpans
    if (!onlyBooks && Math.abs(covered - EXPECTED_TOTAL_VERSES) > 400) {
      throw new Error(`Contagem de versículos ${version.label} (${covered}, sendo ${inSpans} dentro de agrupados) muito distante do esperado (${EXPECTED_TOTAL_VERSES})`)
    }
  }

  console.log('OK — geração concluída.')
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
