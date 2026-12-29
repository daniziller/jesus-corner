// Marcar um versículo no dia do estudo: pinta, não duplica e não diz que
// guardou quando não guardou (src/highlights/highlightsMath.js).
// node scripts/test-dia-do-estudo-marcar.mjs
import { readFileSync } from 'node:fs'
import { highlightOfVerse, withVerseMarked } from '../src/highlights/highlightsMath.js'
let failures = 0
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${label}`)
  if (!ok) console.log(`    esperado: ${JSON.stringify(want)}\n    recebido: ${JSON.stringify(got)}`)
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const nova = (verse, color = 'yellow') => ({ id: `n${verse}`, book: 'João', chapter: 3, verses: [verse], text: '', color })
const lista = [
  { id: 'a', book: 'João', chapter: 3, verses: [16, 17], text: 'Minha nota', color: 'blue', tags: ['fé'] },
  { id: 'b', book: 'João', chapter: 3, verses: [1], text: '', color: 'pink', hidden: true },
]
const em = (chapter, verse, book = 'João') => highlightOfVerse(lista, { book, chapter, verse })?.id ?? null
check('acha a marcação que cobre o versículo; a apagada não conta', [em(3, 17), em(3, 1), em(4, 16), em(3, 16, 'Rute')], ['a', null, null, null])
check('sem marcações carregadas', highlightOfVerse(null, { book: 'João', chapter: 3, verse: 16 }), null)
check('versículo novo entra no fim', withVerseMarked(lista, nova(1)).map(h => h.id), ['a', 'b', 'n1'])
check('versículo já marcado: troca a cor e guarda a nota, sem duplicar', withVerseMarked(lista, nova(16, 'green'), { now: 'agora' }), [{ ...lista[0], color: 'green', updatedAt: 'agora' }, lista[1]])
check('mesma cor: não muda nada (nem grava)', withVerseMarked(lista, nova(16, 'blue')) === lista, true)
check('"Salvar na Biblioteca" de um versículo já marcado mantém a cor da pessoa', withVerseMarked(lista, nova(17), { keepColor: true }) === lista, true)
const tela = src('src/screens/StudyDayScreen.jsx')
check('a tela pinta o que já está marcado', [/verseMark\(highlightAt\(ch, v\)\)/.test(tela), /getHighlights\(/.test(tela)], [true, true])
check('"Salvo na Biblioteca" vem da marcação de verdade, e a falha aparece', [/const savedAnchor = !!anchorVerse && !!highlightAt/.test(tela), /setSavedAnchor/.test(tela), (tela.match(/role="alert" style=\{s\.markError\}/g) ?? []).length], [true, false, 2])

console.log(failures === 0 ? '\nTudo certo.' : `\n${failures} falha(s).`)
if (failures) process.exit(1)
