// Testes do "Estudo do capítulo": regras puras (chapterStudyMath.js), a
// conferência dos arquivos gerados (scripts/lib/chapterStudyCheck.mjs), os
// dados em public/bible-context/ e a ligação na leitura.
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { studyFor, observeRef, chaptersWithStudy } from '../src/original/chapterStudyMath.js'
import { checkChapterStudy } from './lib/chapterStudyCheck.mjs'
import { BIBLE_BLOCKS } from '../src/data/bibleBlocks.js'
import { VERSES_PER_CHAPTER } from '../src/data/versiculosPorCapitulo.js'
import { STRINGS } from '../src/i18n/translations.js'

let failed = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failed++
  console.log(`${ok ? 'OK' : 'FALHOU'}  ${label}${ok ? '' : `\n   esperado: ${JSON.stringify(expected)}\n   veio:     ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')
const VERSES = BIBLE_BLOCKS.flatMap(b => b.books).map(n => VERSES_PER_CHAPTER[n])

// studyFor
const livro = { 3: { pt: { contexto: 'pt' }, en: { contexto: 'en' }, f: { pt: ['Agostinho'], en: ['Augustine'] } }, 4: { pt: { contexto: 'só pt' }, f: { pt: ['Matthew Henry'] } } }
check('estudo no idioma do app', [studyFor(livro, 3, 'pt').contexto, studyFor(livro, 3, 'en').contexto], ['pt', 'en'])
check('fontes no idioma do app', [studyFor(livro, 3, 'pt').sources, studyFor(livro, 3, 'en').sources], [['Agostinho'], ['Augustine']])
check('falta o inglês: cai no português', [studyFor(livro, 4, 'en').contexto, studyFor(livro, 4, 'en').sources], ['só pt', ['Matthew Henry']])
check('capítulo sem estudo', [studyFor(livro, 9, 'pt'), studyFor(null, 3, 'pt')], [null, null])

// observeRef
check('observe: trecho', observeRef('3-7', 42, 3, 36), [42, 3, 3, 3, 7])
check('observe: um verso', observeRef('8', 42, 3, 36), [42, 3, 8])
check('observe: vários trechos usa o primeiro', observeRef('2, 19-21', 42, 3, 36), [42, 3, 2])
check('observe: travessão', observeRef('14–16', 42, 3, 36), [42, 3, 14, 3, 16])
check('observe: corta no fim do capítulo', observeRef('30-40', 42, 3, 36), [42, 3, 30, 3, 36])
check('observe: fora do capítulo ou ilegível', [observeRef('50', 42, 3, 36), observeRef('todo', 42, 3, 36), observeRef(null, 42, 3, 36)], [null, null, null])

// chaptersWithStudy
check('capítulos da sessão com estudo', chaptersWithStudy(livro, 2, 5), [3, 4])
check('sessão de um capítulo', chaptersWithStudy(livro, 3), [3])

// checkChapterStudy
const ctx = 'x'.repeat(300)
const lado = lang => ({ contexto: ctx, observe: [{ versos: '1-2', texto: 'ok' }], ligacoes: [{ de: 14, ref: [3, 21, 7, 21, 9], porque: 'motivo' }], leituras: null })
const bom = { b: 42, c: 3, pt: lado('pt'), en: lado('en'), fontes: ['Agostinho'] }
check('capítulo válido passa', checkChapterStudy(bom, VERSES), [])
check('ref que não existe é recusada', checkChapterStudy({ ...bom, pt: { ...lado(), ligacoes: [{ de: 14, ref: [3, 21, 99], porque: 'x' }] } }, VERSES).some(e => e.includes('ref inválida')), true)
check('"de" fora do capítulo é recusado', checkChapterStudy({ ...bom, pt: { ...lado(), ligacoes: [{ de: 40, ref: [3, 21, 7], porque: 'x' }] }, en: { ...lado(), ligacoes: [{ de: 40, ref: [3, 21, 7], porque: 'x' }] } }, VERSES).some(e => e.includes('fora do capítulo')), true)
check('ligações diferentes entre idiomas são recusadas', checkChapterStudy({ ...bom, en: { ...lado(), ligacoes: [] } }, VERSES).includes('ligações diferentes entre pt e en'), true)
check('texto que cita o "pacote" é recusado', checkChapterStudy({ ...bom, pt: { ...lado(), contexto: ctx + ' No pacote: Agostinho.' } }, VERSES).includes('o texto menciona o pacote de fontes'), true)
check('leituras com uma visão só são recusadas', checkChapterStudy({ ...bom, pt: { ...lado(), leituras: { pergunta: 'p', comum: 'c', visoes: [{ nome: 'n', quem: 'q', resumo: 'r' }] } } }, VERSES).some(e => e.includes('leituras')), true)

// Dados publicados
const dir = new URL('../public/bible-context/', import.meta.url)
if (existsSync(dir)) {
  const files = readdirSync(dir).filter(f => f.endsWith('.json'))
  let total = 0, bad = 0
  const slugToIndex = Object.fromEntries(BIBLE_BLOCKS.flatMap(b => b.books).map((n, i) => [n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), i]))
  for (const f of files) {
    const data = JSON.parse(readFileSync(new URL(f, dir), 'utf8'))
    const b = slugToIndex[f.replace('.json', '')]
    for (const [c, e] of Object.entries(data)) {
      total++
      if (checkChapterStudy({ b, c: Number(c), pt: e.pt, en: e.en }, VERSES).length) bad++
    }
  }
  check(`arquivos publicados passam na conferência (${total} capítulos)`, bad, 0)
}

// Ligação na leitura e textos
const leitura = ler('src/screens/ReadingBlockView.jsx')
check('o estudo do capítulo é Premium', [leitura.includes("heroSession.type !== 'reflection' && hasPremium && ("), leitura.includes('studyOpen && hasPremium && ('), readFileSync(new URL('../src/billing/planFeatures.js', import.meta.url), 'utf8').includes("'chapterStudy'")], [true, true, true])
check('leitura tem o botão e a folha do estudo', [leitura.includes("t('reading.studyButton'"), leitura.includes('<ChapterStudySheet')], [true, true])
const folha = ler('src/screens/ChapterStudySheet.jsx')
check('folha abre referências na camada de passagem', [folha.includes('<PassageLayer'), (folha.match(/openPassage\(/g) ?? []).length >= 3], [true, true])
check('folha credita o OpenBible (CC BY)', folha.includes('openbible.info'), true)
check('o service worker guarda os arquivos do estudo', ler('src/sw.js').includes('bible-(original|xrefs|context)'), true)
for (const k of ['studyButton', 'studyTitle', 'studyChapter', 'studyEmpty', 'studyContext', 'studyObserve', 'studyVerses', 'studyLinks', 'studyReadings', 'studyCommon', 'studySources', 'studyLinksCredit', 'studyNote'])
  check(`texto ${k} nos dois idiomas`, [!!STRINGS.pt.reading[k], !!STRINGS.en.reading[k]], [true, true])

if (failed) { console.log(`\n${failed} teste(s) falharam.`); process.exit(1) }
console.log('\nTudo certo.')
