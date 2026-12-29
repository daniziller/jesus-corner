// Testes da recapitulação do fim do livro (biblia/bookRecapMath.js) e dos
// relógios da oração ACTS que conversam (passos/passosMath.js/stageShare).
import { readFileSync } from 'node:fs'
import {
  bookFinished, bookReadingDays, bookRecapNotes, bookRecapStats, bookSummary,
  reflectionAnswersOf, reflectionEntry, splitQa, mergedBookReflection, bookFinishedToday, nextStepAfter,
} from '../src/biblia/bookRecapMath.js'
import { stageShare, stageCardLabel, stageClockToggleAria } from '../src/passos/passosMath.js'
import { stepDescription } from '../src/meuPlano/meuPlanoMath.js'
import { findPlanSession, orderedPlanSessions, planQueue } from '../src/reading/bibleOrderMath.js'
import { BIBLE_BLOCKS, SESSIONS_BY_PLAN } from '../src/data/bibleBlocks.js'
import { BOOK_INFO_EN } from '../src/data/bookInfo.en.js'
import { BOOK_INFO } from '../src/data/bookInfo.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}${ok ? '' : `\n  esperado: ${JSON.stringify(expected)}\n  veio:     ${JSON.stringify(actual)}`}`)
}
const ler = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')

// ── O que a pessoa leu e em quanto tempo ──
// (datas no fuso do aparelho: meio-dia local, para não virar o dia)
const em = (m, d) => new Date(2026, m - 1, d, 12).toISOString()
const capitulos = [
  { livro: 'Rute', capitulo: 1, created_at: em(11, 3) }, { livro: 'Rute', capitulo: 4, created_at: em(11, 14) },
  { livro: 'Gênesis', capitulo: 1, created_at: em(1, 1) },
]
const sessoes = [
  { livro: 'Rute', passo: 'reading', segundos: 1500, data: '2026-11-05' },
  { livro: 'Rute', passo: 'reading', segundos: 2400, data: '2026-11-14' },
  { livro: 'Rute', passo: 'prayer', segundos: 999, data: '2026-11-20' },
  { livro: 'Gênesis', passo: 'reading', segundos: 777, data: '2026-01-01' },
]
const st = bookRecapStats({ nome: 'Rute', chapterRows: capitulos, sessionRows: sessoes })
check('números do livro', [st.chapters, st.chapterWord, st.spanLabel, st.timeLabel, st.period],
  [4, 'capítulos', '12 dias', '1 h 05', 'De 3 de novembro a 14 de novembro'])
const umDia = bookRecapStats({ nome: 'Judas', chapterRows: [{ livro: 'Judas', capitulo: 1, created_at: em(11, 3) }], sessionRows: [], lang: 'en' })
check('um capítulo, um dia, inglês', [umDia.chapterWord, umDia.spanLabel, umDia.timeLabel, umDia.period], ['chapter', '1 day', null, 'On November 3'])
const vazio = bookRecapStats({ nome: 'Rute', chapterRows: undefined, sessionRows: undefined })
check('sem registros: só os capítulos', [vazio.chapters, vazio.spanLabel, vazio.timeLabel, vazio.period], [4, null, null, null])
const dias = bookReadingDays('Rute', capitulos, sessoes)
check('dias em que leu o livro', dias, ['2026-11-03', '2026-11-05', '2026-11-14'])
check('terminou o livro', [bookFinished('Rute', new Set(['Rute:1', 'Rute:2', 'Rute:3', 'Rute:4'])), bookFinished('Rute', new Set(['Rute:1'])), bookFinished('Rute', undefined)], [true, false, false])

// ── O livro em resumo ──
const resumo = bookSummary(BOOK_INFO.Rute, 'Rute')
check('resumo e partes', [resumo.overview.length > 50, resumo.parts.length === BOOK_INFO.Rute.contextSections.length, resumo.parts[0].chapters], [true, true, 'Caps. 1–2'])
check('sem dados do livro', bookSummary(undefined, 'Rute'), null)
check('toda pergunta de fim de livro termina em "?", nos dois idiomas (é assim que a Biblioteca separa a resposta dela)', [BOOK_INFO, BOOK_INFO_EN].map(info => Object.values(info).flatMap(i => i.reflectionQuestions ?? []).filter(q => !q.trim().endsWith('?'))), [[], []])
check('todo livro tem resumo e perguntas', Object.entries(BOOK_INFO).filter(([, i]) => !i.contextOverview || !(i.reflectionQuestions?.length > 0)).map(([n]) => n), [])

// ── O que a pessoa anotou ──
const anotado = bookRecapNotes({
  nome: 'Rute', days: dias,
  notes: {
    'Rute:3-4': { text: 'Boaz' }, 'Rute:1-2': { text: 'Lealdade' }, 'Rute:reflection': { text: 'respostas' }, 'Gênesis:1-2': 'outro livro',
    'reflection:2026-11-05': { text: 'P?\nR' }, 'reflection:2026-12-01': 'outro dia', 'application:2026-11-14': { text: 'Ser fiel' }, 'application:2026-11-03': { text: '  ' },
  },
  highlights: [
    { id: 'h1', book: 'Rute', chapter: 2, verses: [12], text: '' }, { id: 'h2', book: 'Rute', chapter: 1, verses: [17, 16], text: 'nota' },
    { id: 'h3', book: 'Rute', chapter: 1, verses: [1], hidden: true }, { id: 'h4', book: 'Gênesis', chapter: 1, verses: [1] },
  ],
})
check('notas da leitura, na ordem dos capítulos', anotado.reading.map(i => [i.ref, i.text]), [['Rute 1–2', 'Lealdade'], ['Rute 3–4', 'Boaz']])
check('versículos do livro, sem os escondidos', anotado.verses.map(i => [i.ref, i.text]), [['Rute 1:16–17', 'nota'], ['Rute 2:12', '']])
check('reflexões e frases só dos dias em que leu o livro', [anotado.reflections.map(i => i.ref), anotado.phrases.map(i => i.text)], [['5 de novembro'], ['Ser fiel']])
check('total (sem as próprias respostas)', anotado.total, 6)
check('nada anotado', bookRecapNotes({ nome: 'Rute', notes: null, highlights: null, days: [] }).total, 0)
check('pergunta e resposta separadas', splitQa('Quem?\nMinha mãe.\n\nTexto livre'), [{ q: 'Quem?', a: 'Minha mãe.' }, { q: null, a: 'Texto livre' }])

// ── As respostas ──
const perguntas = ['Um?', 'Dois?']
const gravar = reflectionEntry(perguntas, ['primeira', ''], ' e mais ')
check('texto para a Biblioteca', gravar.text, 'Um?\nprimeira\n\ne mais')
check('reabre como foi escrito', reflectionAnswersOf({ text: gravar.text, ...gravar.extra }, 2), { answers: ['primeira', ''], free: ' e mais ' })
check('anotação antiga vira o campo livre', reflectionAnswersOf({ text: 'antiga' }, 2), { answers: ['', ''], free: 'antiga' })
check('nada respondido: texto vazio (a entrada some)', reflectionEntry(perguntas, ['', ' '], '').text, '')

// ── A reflexão do dia e a do livro numa só ──
const fim = { session: { id: 9, book: 'Rute', type: 'reflection' }, block: { id: 2 } }
const hoje = { finished: fim, planKind: 'fixed', todaysSteps: ['prayer', 'reading', 'reflection'], todayRoutine: { reading: true } }
check('fim do livro com a reflexão de hoje por fazer: uma só', mergedBookReflection(hoje), { book: 'Rute', blockId: 2, passage: fim.session })
check('também antes de fechar a leitura do dia', mergedBookReflection({ ...hoje, todayRoutine: {} })?.book, 'Rute')
check('não junta: já refletiu, passo desligado hoje, outro plano, sem plano, no meio do livro', [
  mergedBookReflection({ ...hoje, todayRoutine: { reflection: true } }), mergedBookReflection({ ...hoje, todaysSteps: ['reading'] }),
  mergedBookReflection({ ...hoje, planKind: 'theme' }), mergedBookReflection({ ...hoje, hasNoPlan: true }),
  mergedBookReflection({ ...hoje, finished: null }), mergedBookReflection({ ...hoje, finished: undefined }),
], [null, null, null, null, null, null])
// No plano de verdade: lidos todos os capítulos de Gênesis, a vez é de Êxodo
// (a reflexão nunca ocupa a vez), e a reflexão dele junta com a de hoje.
const fila = planQueue('fixed', 'canonical', null, {}, 'canonical')
const genesis = new Set(Array.from({ length: 50 }, (_, i) => `Gênesis:${i + 1}`))
const comStatus = Object.fromEntries(Object.entries(SESSIONS_BY_PLAN.standard).map(([id, list]) => [id, list.map(s => ({
  ...s, status: s.book === 'Gênesis' && s.type !== 'reflection' ? 'done' : 'todo',
}))]))
const vez = findPlanSession({ blocks: BIBLE_BLOCKS, sessionsByBlock: comStatus, ...fila, completedSet: genesis })
check('a reflexão do livro já feita não junta mais', mergedBookReflection({ ...hoje, finished: { ...fim, session: { ...fim.session, status: 'done' } } }), null)
const ordenadas = orderedPlanSessions({ blocks: BIBLE_BLOCKS, sessionsByBlock: comStatus, ...fila })
check('depois do último capítulo, o plano segue e a reflexão do livro junta com a de hoje', [vez.session.book, mergedBookReflection({ ...hoje, finished: bookFinishedToday(ordenadas, ['Gênesis:50']) })?.book], ['Êxodo', 'Gênesis'])
check('passo seguinte sem repetir a reflexão', [
  nextStepAfter(['prayer', 'reading', 'study', 'reflection'], { prayer: true }, ['reading', 'reflection']),
  nextStepAfter(['prayer', 'reading', 'reflection'], { prayer: true }, ['reading', 'reflection']), nextStepAfter(undefined, undefined, ['reading']),
], ['study', null, null])
check('Meu Plano avisa que é junto', [stepDescription('reflection', 'now', { bookReflection: 'Rute' }), stepDescription('reflection', 'now', { bookReflection: 'Ruth' }, 'en')], ['junto com a do livro de Rute', 'together with the one for Ruth'])

// ── Relógios da oração ──
check('começo: partes iguais', stageShare(480, 0, 4), 120)
check('avançou cedo: o que sobrou se divide', stageShare(480, 60, 3), 140)
check('demorou: as seguintes encolhem', stageShare(480, 360, 3), 40)
check('a última etapa termina com a oração', 300 + stageShare(480, 300, 1), 480)
check('tempo esgotado', [stageShare(480, 500, 2), stageShare(0, 0, 4), stageShare(480, 0, 0)], [0, 0, 0])
check('cartão sem minutos quando o tempo acabou', [stageCardLabel(2, 4, 0), stageCardLabel(2, 4, 0, 'en'), stageCardLabel(0, 4, 120)], ['Etapa 3 de 4', 'Stage 3 of 4', 'Etapa 1 de 4 · 2 min'])
check('o relógio da etapa diz o que o toque faz', [/Toque para pausar/.test(stageClockToggleAria(120, 0, true)), /Toque para continuar/.test(stageClockToggleAria(120, 0, false))], [true, true])

// ── Estrutura ──
const leitura = ler('src/screens/ReadingBlockView.jsx')
const app = ler('src/App.jsx')
check('todo caminho para a Reflexão passa pela junção', [/tab === 'reflection' && !reflectionTimerRunning \? sessionRef\.current\?\.bookReflection/.test(app), app.includes('onFinishBookReflection={finishBookReflection}'), leitura.includes('onFinishBookReflection()')], [true, true, true])
const oracao = ler('src/screens/PrayerScreen.jsx')
check('a leitura usa a recapitulação', [leitura.includes('<RecapDoLivro'), leitura.includes('ReflectionCard')], [true, false])
check('o relógio da etapa é o da oração', [oracao.includes('onToggle: toggleClock'), oracao.includes('stageDurations')], [true, false])
check('os três lugares usam o mesmo relógio', ['CartaoAgora', 'FolhaPedidosDaSuplica', 'FolhaDoPedido'].map(f => ler(`src/components/passos/${f}.jsx`).includes('<RelogioDaEtapa')), [true, true, true])
check('textos nos dois idiomas', Object.keys(STRINGS.pt.bookRecap).sort(), Object.keys(STRINGS.en.bookRecap).sort())

console.log(failures ? `\n${failures} falha(s)` : '\nTudo certo')
process.exit(failures ? 1 : 0)
