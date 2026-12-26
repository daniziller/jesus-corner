// Estudos por tema mais completos: o estudo do capítulo e as palavras do
// original entram no dia do estudo — "Entender o trecho", "Ver no
// original", a palavra do dia (conferida no servidor) e o ensino apoiado
// nos comentários clássicos.
import { readFileSync } from 'node:fs'
import { chapterGrounding, normStrong, keyWordCandidates, verifyKeyWord, candidatesPromptList } from '../api/_lib/studyGrounding.js'
import { studyDayUnderstanding, keyWordView } from '../src/studies/studyDayMath.js'
import { studyFor, chaptersWithStudy } from '../src/original/chapterStudyMath.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) falhas++
  console.log(`${ok ? 'OK ' : 'FALHOU'}  ${label}${ok ? '' : `\n   esperado: ${JSON.stringify(expected)}\n   veio:     ${JSON.stringify(actual)}`}`)
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const json = p => JSON.parse(src(p))

const ctx = {
  '3': { pt: { contexto: 'Nicodemo vem à noite.', leituras: { pergunta: 'O que é nascer da água?', comum: 'Todos concordam que é obra de Deus.', visoes: [{ nome: 'Batismo' }, { nome: 'Purificação' }] } }, f: { pt: ['Agostinho', 'Matthew Henry'] } },
  '4': { pt: { contexto: 'A samaritana.' }, f: { pt: ['Matthew Henry', 'Crisóstomo'] } },
}
const g = chapterGrounding(ctx, 3, 4, 'pt')
check('base: contexto, acordo e formas de entender entram', [g.text.includes('Nicodemo'), g.text.includes('Todos concordam'), g.text.includes('Batismo; Purificação')], [true, true, true])
check('base: fontes sem repetir', g.sources, ['Agostinho', 'Matthew Henry', 'Crisóstomo'])
check('base: sem arquivo, nada', chapterGrounding(null, 1, 1), { text: '', sources: [] })

check('strong: normaliza', [normStrong('G25'), normStrong('g0025'), normStrong('H539'), normStrong('X1'), normStrong('')], ['G0025', 'G0025', 'H0539', null, null])

const orig = { '4': { '6': [['μηδὲν', 'mēden', 'G3367'], ['μεριμνᾶτε', 'merimnate', 'G3309'], ['ἀλλ᾽', 'all', 'G0235']], '7': [['εἰρήνη', 'eirēnē', 'G1515'], ['Παῦλος', 'Paulos', 'G3972']] } }
const lex = {
  G3367: ['μηδείς', 'mēdeis', 'nada', 90, [], 'a'],
  G3309: ['μεριμνάω', 'merimnaō', 'preocupar-se', 19, [], 'v', 'Andar dividido por dentro.'],
  G0235: ['ἀλλά', 'alla', 'mas', 638, [], 'f'],
  G1515: ['εἰρήνη', 'eirēnē', 'paz', 92, [], 'n'],
  G3972: ['Παῦλος', 'Paulos', 'Paulo', 158, [], 'p'],
}
const cands = keyWordCandidates(orig, lex, 4, 4)
check('candidatas: explicadas primeiro, sem palavras de função nem nomes', cands.map(c => c.strong), ['G3309', 'G3367', 'G1515'])
check('candidatas: lista do prompt', candidatesPromptList(cands.slice(0, 1)), 'G3309 merimnaō — preocupar-se (4:6)')
check('escolha certa passa, com a palavra do texto', verifyKeyWord({ keyWordStrong: 'G3309', keyWordChapter: 4, keyWordVerse: 6, keyWordWhy: 'Ansiedade é divisão.' }, orig, cands),
  { strong: 'G3309', chapter: 4, verse: 6, word: 'μεριμνᾶτε', translit: 'merimnate', why: 'Ansiedade é divisão.' })
check('versículo errado: corrige para onde a palavra está', verifyKeyWord({ keyWordStrong: 'G1515', keyWordChapter: 4, keyWordVerse: 6 }, orig, cands)?.verse, 7)
check('palavra fora da lista: não entra', verifyKeyWord({ keyWordStrong: 'G3972', keyWordChapter: 4, keyWordVerse: 7 }, orig, cands), null)
check('número inventado: não entra', verifyKeyWord({ keyWordStrong: 'G9999', keyWordChapter: 4, keyWordVerse: 6 }, orig, cands), null)
check('sem escolha: não entra', verifyKeyWord({ keyWordStrong: '' }, orig, cands), null)
check('capítulo fora do trecho do dia: corrige para dentro do trecho', verifyKeyWord({ keyWordStrong: 'G1515', keyWordChapter: 3, keyWordVerse: 7 }, orig, cands, 4, 4)?.chapter, 4)

// Com os arquivos de verdade: Filipenses 4 tem a palavra de "andar ansioso".
const fil = json('public/bible-original/filipenses.json')
const lexGr = json('public/bible-original/lexico-grego-pt.json')
const realCands = keyWordCandidates(fil, lexGr, 4, 4)
check('Filipenses 4: merimnaō está entre as candidatas', realCands.some(c => c.strong === 'G3309'), true)
check('Filipenses 4: no máximo 70 candidatas', realCands.length <= 70, true)
const isa = json('public/bible-original/isaias.json')
const lexHe = json('public/bible-original/lexico-hebraico-pt.json')
check('Isaías 41 (hebraico): há candidatas — o H3372G não é mais recusado', keyWordCandidates(isa, lexHe, 41, 41).some(c => c.strong === 'H3372G'), true)

// Tela
const und = studyDayUnderstanding(ctx, 3, 4, 'pt', { studyFor, chaptersWithStudy })
check('entender o trecho: contexto, formas de entender e fontes', und, { context: 'Nicodemo vem à noite.', readingsQuestion: 'O que é nascer da água?', readingsCount: 2, sources: ['Agostinho', 'Matthew Henry', 'Crisóstomo'] })
check('entender o trecho: sem estudo, nada', studyDayUnderstanding(ctx, 9, 9, 'pt', { studyFor, chaptersWithStudy }), null)
check('palavra do dia: o sentido vem do dicionário', keyWordView({ strong: 'G3309', word: 'μεριμνᾶτε', translit: 'merimnate', why: 'x' }, lex),
  { lemma: 'μεριμνάω', translit: 'merimnaō', gloss: 'preocupar-se', explanation: 'Andar dividido por dentro.', count: 19, why: 'x' })
check('palavra do dia: sem palavra, nada', keyWordView(null, lex), null)

const tela = src('src/screens/StudyDayScreen.jsx')
check('tela: ver no original e estudo do capítulo', [tela.includes('<OriginalWordsSheet'), tela.includes('<ChapterStudySheet'), tela.includes("L('understandLabel')"), tela.includes('teaching?.sources')], [true, true, true, true])
const endpoint = src('api/generate-study-day.js')
check('servidor: usa a base e confere a palavra', [endpoint.includes('chapterGrounding('), endpoint.includes('verifyKeyWord(')], [true, true])
check('servidor: o texto e o apoio são buscados juntos', /Promise\.all\(\[\s*fetchBookChapters/.test(endpoint), true)
const tr = src('src/i18n/translations.js')
check('textos nos dois idiomas', ['keyWordLabelGreek', 'seeOriginalHebrew', 'understandOpen', 'teachingSources'].map(k => (tr.match(new RegExp(`${k}:`, 'g')) || []).length), [2, 2, 2, 2])

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
