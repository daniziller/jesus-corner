// Testes da folha "No original" (palavras em hebraico/grego e versículos
// ligados): leitura dos dados do STEPBible e do OpenBible, regras puras da
// folha, os arquivos gerados e a ligação na leitura.
// node scripts/test-no-original.mjs
import { readFileSync, existsSync } from 'node:fs'
import { parseGreekRow, parseHebrewRow, parseLexiconRow, normalizeStrong, pickSpreadRefs, wordKind, plainDefinition } from './lib/originalWordsParse.mjs'
import { parseOsisRef, parseCrossRefLine, topCrossRefs, OSIS_BOOKS } from './lib/crossRefsParse.mjs'
import { bookIndexFor, bookNameAt, languagePrefix, refLabel, wordEntries, versesInRef, verseTextIn, refText, formatCount, glossLabel, keyWords, visibleWords, hiddenWordCount } from '../src/original/originalMath.js'
import { USFM_CODES } from '../src/data/usfmCodes.js'
import { pushPassage, popPassage, highlightRange, inHighlight, MAX_PASSAGE_STACK, passageReadTarget } from '../src/original/passageMath.js'
import { STRINGS as translations } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')
const json = caminho => JSON.parse(ler(caminho))

// --- STEPBible
check('grego: palavra, transliteração e Strong, sem pontuação',
  parseGreekRow('Mat.1.1#08=NKO\tἈβραάμ. (Abraam)\tof Abraham.\tG0011=N-GSM-P\tἈβραάμ=Abraham\tNA28'),
  { book: 'Mat', chapter: 1, verse: 1, word: 'Ἀβραάμ', translit: 'Abraam', strong: 'G0011' })
check('grego: palavra só do Textus Receptus fica de fora',
  parseGreekRow('Mat.6.13#20=K\tἀμήν (amēn)\tamen\tG0281=HEB\tἀμήν=amen\tTR'), null)
check('grego: cabeçalho não é palavra', parseGreekRow('# Mat.1.1\tΒίβλος'), null)
check('hebraico: junta os prefixos, tira a cantilação e usa o número entre chaves',
  parseHebrewRow('Gen.1.1#01=L\tבְּ/רֵאשִׁ֖ית\tbe./re.Shit\tin/ beginning\tH9003/{H7225G}\tHR/Ncfsa'),
  { book: 'Gen', chapter: 1, verse: 1, word: 'בְּרֵאשִׁית', translit: 'bereshit', strong: 'H7225G' })
check('hebraico: versículo com numeração hebraica entre parênteses usa a inglesa',
  parseHebrewRow('Gen.31.55(32.1)#02=L\tלָבָ֜ן\tla.Van\tLaban\t{H3837A}\tHNpm')?.verse, 55)
check('hebraico: leitura qerê entra, ketiv não',
  [parseHebrewRow('Gen.8.17#10=Q(K)\tהוֹצֵא\tho.tse\tbring out\t{H3318G}\tHVhv2ms') !== null,
   parseHebrewRow('Gen.8.17#10=K(Q)\tהַיְצֵא\thay.tse\tbring out\t{H3318G}\tHVhv2ms') !== null], [true, false])
check('número de Strong normalizado', ['G976', 'H1254a', 'H0430G', 'X1', ''].map(normalizeStrong), ['G0976', 'H1254A', 'H0430G', null, null])
check('léxico: usa o número estendido da 2ª coluna e limpa a transliteração do hebraico',
  parseLexiconRow('H0430\tH0430G = a Name of\tH3068G\tאֱלֹהִים\te.lo.him\tH:N-M\tGod\t1) <b>God</b><br>2) gods'),
  { strong: 'H0430G', lemma: 'אֱלֹהִים', translit: 'elohim', gloss: 'God', kind: 'n', definition: '1) God 2) gods' })
check('classe da palavra', ['H:V', 'G:N-F', 'N:N-M-P', 'H:Part', 'G:T', 'G:A', 'G:ADV', 'H:Neg', 'G:CONJ', ''].map(wordKind),
  ['v', 'n', 'p', 'f', 'f', 'a', 'f', 'f', 'f', 'n'])
check('definição sem HTML e cortada', plainDefinition('<b>a</b> b<br/>c', 3), 'a b…')
check('até 6 versículos espalhados, sempre com o primeiro',
  pickSpreadRefs(Array.from({ length: 12 }, (_, i) => i), 6), [0, 2, 4, 6, 8, 10])

// --- OpenBible
check('as abreviações do OpenBible seguem a ordem canônica do app', OSIS_BOOKS.length, USFM_CODES.length)
check('referência OSIS', [parseOsisRef('Gen.1.1'), parseOsisRef('Rev.22.21'), parseOsisRef('Xyz.1.1')], [[0, 1, 1], [65, 22, 21], null])
check('ligação a um trecho guarda o fim', parseCrossRefLine('Gen.1.1\tProv.8.22-Prov.8.30\t79'), { from: [0, 1, 1], to: [19, 8, 22, 8, 30], votes: 79 })
check('ligação com votos negativos é lida (o corte é depois)', parseCrossRefLine('Gen.1.1\tGen.2.4\t-3').votes, -3)
check('as mais votadas, acima do mínimo',
  topCrossRefs([{ to: [1, 1, 1], votes: 5 }, { to: [2, 1, 1], votes: 50 }, { to: [3, 1, 1], votes: 1 }], 8, 2), [[2, 1, 1], [1, 1, 1]])

// --- regras da folha
check('livro pelo nome em pt ou en', [bookIndexFor('Gênesis'), bookIndexFor('Revelation'), bookIndexFor('João'), bookIndexFor('Xyz')], [0, 65, 42, -1])
check('AT é hebraico, NT é grego', [languagePrefix(0), languagePrefix(38), languagePrefix(39)], ['H', 'H', 'G'])
check('rótulo da referência', [refLabel([19, 8, 22], 'pt'), refLabel([19, 8, 22, 8, 30], 'pt'), refLabel([0, 1, 1, 2, 3], 'en')],
  ['Provérbios 8:22', 'Provérbios 8:22-30', 'Genesis 1:1–2:3'])
check('nome do livro no idioma', [bookNameAt(42, 'pt'), bookNameAt(42, 'en')], ['João', 'John'])
const lex = { H1254A: ['בָּרָא', 'bara', 'criar', 45, [[0, 1, 1], [0, 6, 7]]] }
check('palavra com verbete, sem repetir o próprio versículo em "onde mais aparece"',
  wordEntries([['בָּרָא', "bara'", 'H1254A'], ['x', 'x', null]], lex, [0, 1, 1]),
  [{ word: 'בָּרָא', translit: "bara'", strong: 'H1254A', lemma: 'בָּרָא', lemmaTranslit: 'bara', gloss: 'criar', count: 45, refs: [[0, 6, 7]], kind: 'f', explanation: null },
   { word: 'x', translit: 'x', strong: null, lemma: null, lemmaTranslit: null, gloss: null, count: 0, refs: [], kind: 'f', explanation: null }])
const lex2 = {
  H1254A: ['בָּרָא', 'bara', 'criar', 45, [], 'v', 'Só Deus é sujeito.'],
  H0853: ['אֵת', 'et', '[obj.]', 6750, [], 'f'],
  H0430G: ['אֱלֹהִים', 'elohim', 'Deus', 2088, [], 'n'],
}
const ents = wordEntries([['a', 'a', 'H1254A'], ['b', 'b', 'H0853'], ['c', 'c', 'H0430G'], ['d', 'd', 'H1254A']], lex2)
check('palavras-chave: só as explicadas, sem repetir', keyWords(ents).map(e => e.strong), ['H1254A'])
check('palavra por palavra sem as de função', visibleWords(ents, false).map(e => e.word), ['a', 'c', 'd'])
check('com "mostrar todas", aparecem as de função', [visibleWords(ents, true).length, hiddenWordCount(ents)], [4, 1])
check('trecho longo mostra só 3 versos', versesInRef([19, 8, 22, 8, 30]), { chapter: 8, verses: [22, 23, 24], truncated: true })
const cap = { verses: { 9: 'nove e dez', 11: 'onze' }, spans: { 9: 10 } }
check('verso juntado pela tradução usa o texto do primeiro', [verseTextIn(cap, 10), verseTextIn(cap, 11), verseTextIn(cap, 12)], ['nove e dez', 'onze', null])
check('texto do trecho não repete o verso juntado', refText({ 6: cap }, [0, 6, 9, 6, 11]), 'nove e dez onze')
check('sentido "base: aqui" vira "base (aqui)"', ['terra: país/planeta', 'ver: ver', 'Deus', null].map(glossLabel),
  ['terra (país/planeta)', 'ver', 'Deus', null])
check('contagem no formato do idioma', [formatCount(2088, 'pt'), formatCount(2088, 'en')], ['2.088', '2,088'])

// --- arquivos gerados
const books = ['genesis', 'salmos', 'malaquias', 'mateus', 'joao', 'apocalipse']
check('palavras do original para os livros', books.map(b => existsSync(new URL(`../public/bible-original/${b}.json`, import.meta.url))), books.map(() => true))
check('versículos ligados para os livros', books.map(b => existsSync(new URL(`../public/bible-xrefs/${b}.json`, import.meta.url))), books.map(() => true))
const gen = json('public/bible-original/genesis.json')
check('Gênesis 1:1 tem as 7 palavras do hebraico', gen['1']['1'].map(w => w[2]), ['H7225G', 'H1254A', 'H0430G', 'H0853', 'H8064', 'H0853', 'H0776G'])
check('João 3:16 começa com οὕτως', json('public/bible-original/joao.json')['3']['16'][0].slice(0, 2), ['οὕτως', 'houtōs'])
const lexPt = { ...json('public/bible-original/lexico-hebraico-pt.json'), ...json('public/bible-original/lexico-grego-pt.json') }
check('todas as palavras têm verbete no léxico', Object.values(gen).flatMap(c => Object.values(c)).flat().every(w => !w[2] || lexPt[w[2]]), true)
check('sentidos em português', [lexPt.H1254A[2], lexPt.H0430G[2], lexPt.G0026[2]], ['criar', 'Deus', 'amor'])
check('palavras-chave explicadas nos dois idiomas', [!!lexPt.H1254A[6], !!lexPt.G0026[6], !!json('public/bible-original/lexico-grego-en.json').G0026[6]], [true, true, true])
check('palavras de função marcadas', [lexPt.H0853[5], lexPt.G3588[5], lexPt.H1254A[5]], ['f', 'f', 'v'])
// Camada de passagem: tocar numa referência empilha; Voltar desfaz um passo.
{
  const a = [44, 5, 8], b = [61, 4, 9, 4, 10]
  let st = pushPassage([], a)
  check('passagem: abre a primeira', st, [a])
  check('passagem: tocar de novo na aberta não empilha', pushPassage(st, [44, 5, 8]), [a])
  st = pushPassage(st, b)
  check('passagem: segue uma ligação', st, [a, b])
  check('passagem: voltar desfaz um passo', popPassage(st), [a])
  check('passagem: voltar da primeira fecha', popPassage(popPassage(st)), [])
  check('passagem: referência inválida é ignorada', pushPassage(st, [1, 2]), st)
  let longa = []
  for (let i = 1; i <= MAX_PASSAGE_STACK + 5; i++) longa = pushPassage(longa, [0, i, 1])
  check('passagem: caminho limitado guarda os mais novos', [longa.length, longa[0]], [MAX_PASSAGE_STACK, [0, 6, 1]])
  check('destaque: um verso', highlightRange([42, 3, 16]), { chapter: 3, from: 16, to: 16 })
  check('destaque: trecho no mesmo capítulo', highlightRange([3, 21, 7, 21, 9]), { chapter: 21, from: 7, to: 9 })
  check('destaque: trecho que passa de capítulo vai até o fim', highlightRange([0, 1, 31, 2, 3]).to, Infinity)
  const r = highlightRange([3, 21, 7, 21, 9])
  check('destaque: versos dentro e fora', [inHighlight(r, 6), inHighlight(r, 7), inHighlight(r, 9), inHighlight(r, 10)], [false, true, true, false])
  check('destaque: grupo de versos juntados que toca o trecho', inHighlight(r, 5, 7), true)
  const folha = ler('src/screens/OriginalWordsSheet.jsx')
  check('folha abre a camada ao tocar nas referências', [folha.includes('<PassageLayer'), folha.includes('onClick={() => onOpen(r)}')], [true, true])
  const camada = ler('src/screens/PassageLayer.jsx')
  check('camada: clique fora não fecha a folha de baixo', camada.includes('e.stopPropagation(); onClose()'), true)
  for (const k of ['passageBack', 'passageClose', 'passageSteps', 'passageLinks', 'passageRead'])
    check(`texto ${k} nos dois idiomas`, [!!translations.pt.reading[k], !!translations.en.reading[k]], [true, true])
}
check('João 3:16 liga a Romanos 5:8', json('public/bible-xrefs/joao.json')['3']['16'][0], [44, 5, 8])

// --- ligação na leitura, cache e textos
const leitura = ler('src/screens/ReadingBlockView.jsx')
check('botão "No original" na folha do versículo', /onOriginal=\{\(\) => setOriginalSheetOpen\(true\)\}/.test(leitura) && leitura.includes("L('verseOriginal')"), true)
check('folha aberta no lugar da do versículo', leitura.includes('<OriginalWordsSheet'), true)
check('"No original" não depende de Premium nem de IA', /hasAI[^\n]*verseOriginal|verseOriginal[^\n]*hasAI/.test(leitura), false)
const folha = ler('src/screens/OriginalWordsSheet.jsx')
check('crédito com link exigido pelas licenças', folha.includes('https://STEPBible.github.io/STEPBible-Data') && folha.includes('openbible.info'), true)
check('nada da folha vai para a API', /fetch\(['`]\/api/.test(folha + ler('src/original/originalStore.js')), false)
const sw = ler('src/sw.js')
check('service worker guarda os arquivos para ler offline', sw.includes('bible-(original|xrefs|context)') && sw.includes('BIBLE_STUDY_CACHE'), true)
check('os arquivos grandes não entram no precache', /globPatterns: \['\*\*\/\*\.\{js,css,html,ico,png,svg,woff2\}'\]/.test(ler('vite.config.js')), true)
const keys = ['verseOriginal', 'originalTitle', 'originalHebrew', 'originalGreek', 'originalClose', 'originalTabWords', 'originalTabLinks', 'originalLoading',
  'originalError', 'originalEmpty', 'originalNoLinks', 'originalLemma', 'originalCountOne', 'originalCountMany', 'originalAlsoIn', 'originalKeyWords', 'originalWordByWord', 'originalShowSmall', 'originalHideSmall', 'originalCreditText', 'originalCreditLinks']
check('textos em pt e en', ['pt', 'en'].map(l => keys.filter(k => !translations[l].reading[k])), [[], []])

// "Ler este capítulo": a leitura abre no capítulo da passagem, com o
// primeiro versículo em foco; o caminho vem do App por contexto.
{
  check('ler: livro em português, capítulo e versículo', passageReadTarget([42, 3, 14, 3, 16]), { book: 'João', chapter: 3, verse: 14 })
  check('ler: passagem inválida', [passageReadTarget(null), passageReadTarget([42, 3])], [null, null])
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  const leitura = readFileSync(new URL('../src/screens/ReadingBlockView.jsx', import.meta.url), 'utf8')
  const estudo = readFileSync(new URL('../src/screens/ChapterStudySheet.jsx', import.meta.url), 'utf8')
  check('App fornece openBiblePassage às folhas', [app.includes('<PassageNavContext.Provider value={passageNav}>'), app.includes('openBiblePassageRef.current = openBiblePassage')], [true, true])
  check('as duas folhas recebem "Ler este capítulo"', (leitura.match(/onReadChapter=\{readPassageChapter\}/g) || []).length, 2)
  check('o estudo repassa à passagem aberta', estudo.includes('onReadChapter={onReadChapter} />'), true)
}

if (failures) { console.log(`\n${failures} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
