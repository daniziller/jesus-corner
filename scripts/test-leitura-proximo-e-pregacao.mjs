// Leitura da Bíblia (pedido dela, 2026-12-27): no fim do capítulo, o botão
// para o próximo; e "Anotar uma pregação" de dentro da leitura, já com o
// capítulo aberto.
import { readFileSync } from 'node:fs'
import { chapterEndNext } from '../src/biblia/bibliaMath.js'
import { newNote, noteHasContent, insertCitation } from '../src/anotar/anotarMath.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) falhas++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${label}${ok ? '' : `\n   esperado: ${JSON.stringify(expected)}\n   veio:     ${JSON.stringify(actual)}`}`)
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// ── Próximo capítulo ──
check('meio do livro: o capítulo seguinte', chapterEndNext({ nome: 'João', chapter: 3 }), { book: 'João', chapter: 4, sameBook: true, end: 'Fim de João 3', label: 'Seguir para João 4' })
check('último capítulo: o primeiro do livro seguinte', chapterEndNext({ nome: 'Malaquias', chapter: 4 }), { book: 'Mateus', chapter: 1, sameBook: false, end: 'Fim de Malaquias 4', label: 'Começar Mateus' })
check('Gênesis 50 → Êxodo', chapterEndNext({ nome: 'Gênesis', chapter: 50 })?.book, 'Êxodo')
check('Apocalipse 22: nada', chapterEndNext({ nome: 'Apocalipse', chapter: 22 }), null)
check('em inglês, com o nome de exibição', chapterEndNext({ nome: 'Rute', chapter: 4, lang: 'en', displayName: n => (n === 'Rute' ? 'Ruth' : '1 Samuel') }), { book: '1 Samuel', chapter: 1, sameBook: false, end: 'End of Ruth 4', label: 'Start 1 Samuel' })
check('livro desconhecido: nada', chapterEndNext({ nome: 'Xyz', chapter: 1 }), null)
const rbv = src('src/screens/ReadingBlockView.jsx')
check('leitura livre mostra o botão depois do texto', [/const chapterEnd = freeReading && expandedChapterId != null/.test(rbv), /onClick=\{goToChapterEndNext\}/.test(rbv)], [true, true])
check('mesmo livro troca aqui; outro livro vai pela aba Bíblia', [/if \(next\.sameBook\) goToFreeChapter\(next\.chapter\)/.test(rbv), /passageNav\?\.openPassage\(next\.book, next\.chapter\)/.test(rbv)], [true, true])

// ── Anotar uma pregação ──
const agora = new Date(2026, 11, 27, 10)
const nota = newNote({ now: agora, passage: { book: 'João', bookEn: 'John', chapter: 3 } })
check('a anotação nasce com o capítulo da leitura', nota.passages, [{ book: 'João', bookEn: 'John', chapter: 3, verseStart: null, verseEnd: null }])
check('abrir e sair sem escrever não deixa anotação', noteHasContent(nota), false)
check('escrevendo, conta', noteHasContent({ ...nota, title: 'Nascer de novo' }), true)
const citada = insertCitation(nota, { book: 'João', chapter: 3, verseStart: 16, verseEnd: 16, text: 'Porque Deus amou…' })
check('citando outro versículo, conta', noteHasContent({ ...nota, ...citada }), true)
check('sem a leitura, a anotação nasce sem passagens (como antes)', newNote({ now: agora }).passages, [])
check('a tela de anotação recebe o capítulo', /passage: target\.passage \?\? null/.test(src('src/anotar/useAnotacao.js')), true)
const app = src('src/App.jsx')
check('App: começar da leitura e voltar ao mesmo capítulo', [/startSermonNote: \(\.\.\.args\) => startSermonFromReadingRef\.current/.test(app), /onClose=\{closeSermonNote\}/.test(app), /focus: \{ book: back\.book, chapter: back\.chapter, verse, scrollOnly: true \}/.test(app)], [true, true, true])
check('Ferramentas: linha só no Premium, como no Hoje', /hasPremium && passageNav\?\.startSermonNote && heroSession\.type !== 'reflection'/.test(rbv), true)
const tr = src('src/i18n/translations.js')
check('textos nos dois idiomas', ['toolsSermon', 'toolsSermonSub', 'chapterEnd', 'startBook'].map(k => (tr.match(new RegExp(`\\b${k}:`, 'g')) || []).length), [2, 2, 2, 2])

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
