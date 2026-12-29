// Anotações de trechos com vários capítulos (formato antigo, "Livro:1-3")
// aparecem e se editam em qualquer capítulo coberto, na chave de origem.
// node scripts/test-notas-antigas.mjs
import { readFileSync } from 'node:fs'
import { notesForPassage } from '../src/notes/noteKeys.js'
import { buildMatcher, searchNotes } from '../src/busca/palavra.js'
import { STRINGS } from '../src/i18n/translations.js'
let failures = 0
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${label}`)
  if (!ok) console.log(`    esperado: ${JSON.stringify(want)}\n    recebido: ${JSON.stringify(got)}`)
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const notas = { 'Gênesis:1-3': { text: 'No princípio' }, 'Gênesis:2-2': 'O jardim', 'Gênesis:5-6': { text: 'Noé' }, 'Êxodo:1-3': { text: 'Egito' }, 'Gênesis:reflection': { text: 'fim' }, 'reflection:2026-12-01': { text: 'dia' }, 'Gênesis:3-4': { text: '  ' } }
const chaves = (cap, primeira) => notesForPassage(notas, { book: 'Gênesis', chStart: cap, chEnd: cap }, primeira).map(n => `${n.key}${n.own ? '*' : ''}`)
check('capítulo 1: a nota de 1 a 3 aparece, e a do capítulo fica pronta para escrever', chaves(1), ['Gênesis:1-3', 'Gênesis:1-1*'])
check('capítulo 2: as duas, cada uma na sua chave', chaves(2), ['Gênesis:1-3', 'Gênesis:2-2*'])
check('capítulo 3: a de 1 a 3; nota vazia não aparece', chaves(3), ['Gênesis:1-3', 'Gênesis:3-3*'])
check('fora do trecho não aparece; outro livro também não', chaves(4), ['Gênesis:4-4*'])
check('vindo da Biblioteca, a nota tocada vem primeiro', chaves(2, 'Gênesis:2-2'), ['Gênesis:2-2*', 'Gênesis:1-3'])
check('texto aberto com vários capítulos: também as de um capítulo só', notesForPassage(notas, { book: 'Gênesis', chStart: 1, chEnd: 3 }).map(n => [n.key, n.text]), [['Gênesis:1-3', 'No princípio'], ['Gênesis:2-2', 'O jardim']])
check('sem notas (ou ainda carregando): só a do texto, vazia', notesForPassage(null, { book: 'Rute', chStart: 1, chEnd: 1 }), [{ key: 'Rute:1-1', chStart: 1, chEnd: 1, text: '', own: true }])
check('a busca da Bíblia diz qual nota abrir', searchNotes(buildMatcher('princípio'), { notes: notas }).map(n => n.noteKey), ['Gênesis:1-3'])
const leitor = src('src/screens/ReadingBlockView.jsx')
check('o leitor lista as notas do trecho e grava na chave de cada uma', [/notesForPassage\(/.test(leitor), /noteKey=\{note\.key\}/.test(leitor) && /useTextoDaNota\(grava, noteKey\)/.test(leitor)], [true, true])
check('a Biblioteca e a busca passam a nota tocada', [/noteKey: item\.noteKey/.test(src('src/screens/BibliotecaScreen.jsx')), /noteKey/.test(src('src/screens/BuscaScreen.jsx'))], [true, true])
check('os avisos existem nos dois idiomas', ['notesLoadError', 'notesRetry'].filter(k => !STRINGS.pt.reading[k] || !STRINGS.en.reading[k]), [])

console.log(failures === 0 ? '\nTudo certo.' : `\n${failures} falha(s).`)
if (failures) process.exit(1)
