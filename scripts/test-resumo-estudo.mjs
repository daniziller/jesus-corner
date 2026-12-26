// Resumo final do estudo por tema: as palavras do original que a pessoa
// conheceu e os comentários clássicos (e os pontos com leituras
// diferentes) que acompanharam os dias.
import { readFileSync } from 'node:fs'
import { dayWord, summaryWords, summaryVoices, studyBooks } from '../src/studies/studySummaryMath.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) falhas++
  console.log(`${ok ? 'OK ' : 'FALHOU'}  ${label}${ok ? '' : `\n   esperado: ${JSON.stringify(expected)}\n   veio:     ${JSON.stringify(actual)}`}`)
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const json = p => JSON.parse(src(p))

const orig = { '4': { '6': [['μεριμνᾶτε', 'merimnate', 'G3309'], ['προσευχῇ', 'proseuchē', 'G4335']], '7': [['εἰρήνη', 'eirēnē', 'G1515'], ['καρδίας', 'kardias', 'G2588']] } }
const lex = {
  G3309: ['μεριμνάω', 'merimnaō', 'preocupar-se', 19, [], 'v'],
  G4335: ['προσευχή', 'proseuchē', 'oração', 37, [], 'n', 'Oração dirigida a Deus.'],
  G1515: ['εἰρήνη', 'eirēnē', 'paz', 92, [], 'n', 'Paz, inteireza.'],
  G2588: ['καρδία', 'kardia', 'coração', 156, [], 'n', 'O centro da pessoa.'],
}
const diaNovo = { book: 'Filipenses', chStart: 4, chEnd: 4, keyWord: { strong: 'G3309', chapter: 4, verse: 6 }, anchorVerse: { chapter: 4, verse: 7 } }
const diaAntigo = { book: 'Filipenses', chStart: 4, chEnd: 4, anchorVerse: { chapter: 4, verse: 7 } }
check('dia novo: usa a palavra do dia', dayWord(diaNovo, orig, lex), { strong: 'G3309', chapter: 4, verse: 6 })
check('dia antigo: primeira palavra explicada do versículo para guardar', dayWord(diaAntigo, orig, lex), { strong: 'G1515', chapter: 4, verse: 7 })
check('não repete: pega a próxima', dayWord(diaAntigo, orig, lex, ['G1515']), { strong: 'G2588', chapter: 4, verse: 7 })
check('sem âncora: procura no trecho', dayWord({ book: 'Filipenses', chStart: 4, chEnd: 4 }, orig, lex), { strong: 'G4335', chapter: 4, verse: 6 })
check('sem arquivos: nada', dayWord(diaAntigo, null, null), null)
const orig2 = { '41': { '10': [['תִּירָא', 'tira', 'H3372'], ['כִּי', 'ki', 'H3588']] } }
const lex2 = { H3372: ['יָרֵא', 'yare', 'temer', 330, [], 'v'], H3588: ['כִּי', 'ki', 'porque', 4000, [], 'f'] }
check('âncora sem explicada: a palavra de conteúdo do versículo', dayWord({ book: 'Isaías', chStart: 41, anchorVerse: { chapter: 41, verse: 10 } }, orig2, lex2), { strong: 'H3372', chapter: 41, verse: 10 })

const words = summaryWords([diaNovo, diaAntigo, diaAntigo], () => ({ original: orig, lexicon: lex }))
check('palavras: uma por dia, sem repetir', words.map(w => [w.dayIndex, w.translit]), [[0, 'merimnaō'], [1, 'eirēnē'], [2, 'kardia']])
check('palavras: o sentido vem do dicionário', words[1].gloss, 'paz')
check('palavras: livro sem arquivo fica de fora', summaryWords([diaNovo], () => null), [])
check('palavras: no máximo 7', summaryWords(Array(10).fill(diaAntigo), () => ({ original: orig, lexicon: lex })).length <= 7, true)

const ctx = {
  '3': { pt: { leituras: { pergunta: 'Nascer da água?', visoes: [{ nome: 'A' }, { nome: 'B' }] } }, f: { pt: ['Agostinho', 'Matthew Henry'] } },
  '4': { pt: {}, f: { pt: ['Matthew Henry', 'Crisóstomo'] } },
}
const v = summaryVoices([{ book: 'João', chStart: 3, chEnd: 3 }, { book: 'João', chStart: 4, chEnd: 4 }, { book: 'João', chStart: 3, chEnd: 4 }], () => ctx)
check('vozes: mais frequentes primeiro, com dias', v.names, [{ name: 'Matthew Henry', days: 3 }, { name: 'Agostinho', days: 2 }, { name: 'Crisóstomo', days: 2 }])
check('vozes: pontos com leituras diferentes, sem repetir capítulo', v.points.map(p => [p.dayIndex, p.chapter, p.question, p.views.length]), [[0, 3, 'Nascer da água?', 2]])
check('vozes: sem arquivos, nada', summaryVoices([{ book: 'João', chStart: 3 }], () => null), { names: [], points: [] })
check('livros do estudo sem repetir', studyBooks([{ book: 'João' }, { book: 'Salmos' }, { book: 'João' }, {}]), ['João', 'Salmos'])

// Com os arquivos de verdade
const fil = json('public/bible-original/filipenses.json')
const lexGr = json('public/bible-original/lexico-grego-pt.json')
const real = summaryWords([{ book: 'Filipenses', chStart: 4, chEnd: 4, anchorVerse: { chapter: 4, verse: 7 } }], () => ({ original: fil, lexicon: lexGr }))
check('Filipenses 4:7 (dia antigo): sai uma palavra explicada do versículo', real.length === 1 && real[0].chapter === 4 && real[0].verse === 7 && !!real[0].explanation, true)

const tela = src('src/screens/StudyCompleteScreen.jsx')
check('tela: palavras, vozes e as folhas', [tela.includes("L('wordsLabel')"), tela.includes("L('voicesLabel')"), tela.includes('<OriginalWordsSheet'), tela.includes('<ChapterStudySheet')], [true, true, true, true])
const tr = src('src/i18n/translations.js')
check('textos nos dois idiomas', ['wordsLabel', 'wordsIntro', 'voicesLabel', 'pointsIntro', 'shareWords'].map(k => (tr.match(new RegExp(`${k}:`, 'g')) || []).length), [2, 2, 2, 2, 2])

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
