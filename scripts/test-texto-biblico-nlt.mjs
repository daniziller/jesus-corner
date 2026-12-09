// R6: o gerador do texto bíblico (scripts/lib/bibleTextParse.mjs) com
// conteúdo no formato JSON da API.Bible — versículos agrupados, tabelas de
// Números e texto sem verseId. Não chama a API.
// node scripts/test-texto-biblico-nlt.mjs
import { readFileSync } from 'node:fs'
import { extractChapter, verseRangeFromId, verseFromMarker, missingVerses, cleanVerseText, isHeadingStyle } from './lib/bibleTextParse.mjs'

let failures = 0
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failures++
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${ok ? '' : `\n     got:  ${JSON.stringify(got)}\n     want: ${JSON.stringify(want)}`}`)
}
const t = (text, verseId) => ({ type: 'text', text, attrs: verseId ? { verseId } : {} })
const v = (number) => ({ type: 'tag', name: 'verse', attrs: { number, style: 'v', sid: `NUM 1:${number}` }, items: [{ type: 'text', text: number }] })
const para = (style, items) => ({ type: 'tag', name: 'para', attrs: { style }, items })
const clean = ch => Object.fromEntries(Object.entries(ch.verses).map(([k, s]) => [k, cleanVerseText(s)]))

check('verseId simples e faixas', [verseRangeFromId('NUM.1.6'), verseRangeFromId('NUM.1.20-NUM.1.21'), verseRangeFromId('NUM.1.20-21'), verseRangeFromId(''), verseRangeFromId(undefined)],
  [{ first: '6', last: '6' }, { first: '20', last: '21' }, { first: '20', last: '21' }, null, null])
check('marcador de versículo', [verseFromMarker({ number: '6' }), verseFromMarker({ number: '20-21' }), verseFromMarker({ sid: 'NUM 1:7' }), verseFromMarker({})], ['6', '20', '7', null])

// 1. Faixa "20-21": o texto fica no 20, e o 21 não conta como faltando.
{
  const ch = extractChapter([
    para('p', [v('19'), t('just as the Lord had commanded Moses.', 'NUM.1.19')]),
    para('p', [v('20-21'), t('This is the number of men twenty years old or older.', 'NUM.1.20-NUM.1.21')]),
    para('p', [v('22'), t('Next.', 'NUM.1.22')]),
  ])
  check('faixa: texto no primeiro versículo', clean(ch), { 19: 'just as the Lord had commanded Moses.', 20: 'This is the number of men twenty years old or older.', 22: 'Next.' })
  check('faixa anotada e sem "faltando" (trecho a partir do 19)', [ch.spans, missingVerses(ch).filter(n => n >= 19)], [{ 20: '21' }, []])
  check('faltando de verdade aparece', missingVerses({ verses: { 1: 'a', 2: 'b', 4: 'd' }, spans: {} }), [3])
}

// 2. Tabela: cabeçalho fora, células separadas, uma linha por fileira.
{
  const cell = (style, text, verseId) => ({ type: 'tag', name: 'cell', attrs: { style }, items: [t(text, verseId)] })
  const row = cells => ({ type: 'tag', name: 'row', attrs: { style: 'tr' }, items: cells })
  const ch = extractChapter([
    para('p', [v('5'), t('These are the tribes and the names of the leaders who will assist you:', 'NUM.1.5')]),
    { type: 'tag', name: 'table', attrs: {}, items: [
      row([cell('th1', 'Tribe', 'NUM.1.5'), cell('th2', 'Leader', 'NUM.1.5')]),
      row([cell('tc1', 'Reuben', 'NUM.1.5'), cell('tc2', 'Elizur son of Shedeur', 'NUM.1.5')]),
      row([{ type: 'tag', name: 'cell', attrs: { style: 'tc1' }, items: [v('6'), t('Simeon', 'NUM.1.6')] }, cell('tc2', 'Shelumiel son of Zurishaddai', 'NUM.1.6')]),
      row([{ type: 'tag', name: 'cell', attrs: { style: 'tc1' }, items: [v('7'), t('Judah', 'NUM.1.7')] }, cell('tc2', 'Nahshon son of Amminadab', 'NUM.1.7')]),
    ] },
  ])
  check('tabela: sem cabeçalho, células e linhas separadas', clean(ch), {
    5: 'These are the tribes and the names of the leaders who will assist you:\nReuben — Elizur son of Shedeur',
    6: 'Simeon — Shelumiel son of Zurishaddai',
    7: 'Judah — Nahshon son of Amminadab',
  })
}

// 3. Texto sem verseId: título fica de fora; verso de poesia vai para o
// versículo do último marcador (com aviso); sem marcador, só aviso.
{
  const ch = extractChapter([
    para('s1', [t('The Creation of Human Beings')]),
    para('p', [v('26'), t('Then God said, “Let us make human beings in our image.”', 'GEN.1.26')]),
    para('q1', [v('27'), t('So God created human beings in his own image.')]),
    para('q2', [t('In the image of God he created them;')]),
    para('p', [v('28'), t('Then God blessed them.', 'GEN.1.28')]),
  ])
  check('poesia sem verseId entra no versículo do marcador', clean(ch), {
    26: 'Then God said, “Let us make human beings in our image.”',
    27: 'So God created human beings in his own image.\nIn the image of God he created them;',
    28: 'Then God blessed them.',
  })
  check('aviso de cada pedaço aproveitado; título sem aviso', ch.warnings.map(w => [w.kind, w.verse]), [['noVerseIdUsedMarker', '27'], ['noVerseIdUsedMarker', '27']])
  check('quebra: 27 começa linha de poesia', [ch.breaks['26'], ch.breaks['27'], ch.breaks['28']], ['P', 'L', 'P'])
  const solto = extractChapter([para('p', [t('Texto perdido sem número.')])])
  check('sem marcador: não inventa versículo, avisa', [solto.verses, solto.warnings.map(w => w.kind)], [{}, ['noVerseIdDropped']])
}

check('estilos de título (sp = quem fala em Cântico)', ['s1', 'ms', 'r', 'd', 'sp', 'p', 'q1', 'm'].map(isHeadingStyle), [true, true, true, true, true, false, false, false])
{
  const ch = extractChapter([para('sp', [t('Young Woman')]), para('q1', [v('2'), t('Kiss me and kiss me again,', 'SNG.1.2')])])
  check('Cântico: rótulo de quem fala fica de fora, sem aviso', [clean(ch), ch.warnings.length], [{ 2: 'Kiss me and kiss me again,' }, 0])
}

// O que já funcionava continua: versaletes colam ("S" + "enhor"), prosa
// que continua noutro parágrafo ganha espaço.
{
  const ch = extractChapter([
    para('p', [v('1'), t('O temor do S', 'PRO.1.1'), { type: 'tag', name: 'char', attrs: { style: 'sc' }, items: [t('enhor', 'PRO.1.1')] }, t(' é o princípio', 'PRO.1.1')]),
    para('m', [t('do conhecimento.', 'PRO.1.1')]),
  ])
  check('versaletes e continuação de prosa', clean(ch), { 1: 'O temor do Senhor é o princípio do conhecimento.' })
}

const script = readFileSync(new URL('./build-bible-text.mjs', import.meta.url), 'utf8')
check('o script usa o leitor novo e não o antigo', [script.includes("from './lib/bibleTextParse.mjs'"), script.includes('function walkBlockItems'), script.includes("--only="), script.includes("--books=")], [true, false, true, true])

console.log(failures === 0 ? '\nTudo certo.' : `\n${failures} falha(s).`)
if (failures) process.exit(1)
