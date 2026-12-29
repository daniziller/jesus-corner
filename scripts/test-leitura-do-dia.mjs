// Testa a leitura do dia no plano (src/plan/dayReadingMath.js e a divisão em
// sessões): o cartão, o texto que abre e o fim do dia falam do mesmo trecho,
// e o plano segue de onde a pessoa parou (pedido dela, 2026-12-29).
import { readFileSync } from 'node:fs'
import {
  planReadOf, withPlanRead, withPlanReadEntry, passagesOf, readLabel, dayReading, planBaseSet,
  chapterSession, passageUpTo, passageKey, firstUnreadChapter, chapterPlace, stopOptions, closesToday, keysReadNow, keysMinutes, passageReadNow, withBookReflection, doneReadingLabel, bookReflectionDayComplete } from '../src/plan/dayReadingMath.js'
import { todayReadingMinutes, BOOK_REFLECTION_MINUTES } from '../src/plan/readingTimes.js'
import { stepDescription } from '../src/meuPlano/meuPlanoMath.js'
import { planTitle, planSteps } from '../src/hoje/hojeMath.js'
import { buildBookSessions } from '../src/data/dynamicSessions.js'
import { deriveProgress } from '../src/utils/progress.js'
import { todayPassage, unreadPassageTitle } from '../src/plan/readingTimes.js'
import { computeProjection } from '../src/plan/readingProjection.js'
import { readingLabel } from '../src/passos/diaConcluidoMath.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK' : 'FALHOU'} ${label}`)
  if (!ok) console.log(`   esperado ${JSON.stringify(expected)}\n   veio     ${JSON.stringify(actual)}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')
const caps = (livro, a, b) => Array.from({ length: b - a + 1 }, (_, i) => `${livro}:${a + i}`)

// ── O registro do dia ──
check('sem registro: nada lido', [planReadOf(undefined), dayReading({ reading: true })], [[], null])
check('lixo na lista é ignorado', planReadOf({ planRead: ['Êxodo:37', 'x', null, 'Êxodo:reflection'] }), ['Êxodo:37'])
check('acrescenta sem repetir; a reflexão não entra', withPlanRead(['Êxodo:37'], ['Êxodo:37', 'Êxodo:38', 'Êxodo:reflection']), ['Êxodo:37', 'Êxodo:38'])
check('desmarcar tira; lista vazia não fica guardada', withPlanReadEntry({ prayer: true, planRead: ['Êxodo:37'] }, ['Êxodo:37'], false), { prayer: true })
check('trechos contínuos, mesmo fora de ordem', passagesOf(['Êxodo:39', 'Êxodo:37', 'Êxodo:38', 'Levítico:1']), [{ book: 'Êxodo', chStart: 37, chEnd: 39 }, { book: 'Levítico', chStart: 1, chEnd: 1 }])
check('rótulo', [readLabel(caps('Êxodo', 37, 39)), readLabel(['Gênesis:50', 'Êxodo:1', 'Êxodo:2']), readLabel(['Êxodo:37', 'Êxodo:39']), readLabel(['Êxodo:37'], 'en')], ['Êxodo 37–39', 'Gênesis 50 · Êxodo 1–2', 'Êxodo 37, 39', 'Exodus 37'])
check('o Dia concluído mostra o que foi lido', readingLabel(dayReading({ planRead: caps('Êxodo', 37, 38) }), 'pt'), 'Êxodo 37–38')

// ── A divisão recomeça onde o lido termina ──
// O caso dela: 40 min por dia, Êxodo lido até o 37 — o dia começa no 38.
const lidos37 = new Set([...caps('Gênesis', 1, 50), 'Gênesis:reflection', ...caps('Êxodo', 1, 37)])
const exodo = set => buildBookSessions('Êxodo', 4000, 1, null, set).sessions.filter(s => s.type !== 'reflection')
// (Um capítulo lido solto, no meio, a leitura do dia passa por cima dele:
// test-rotina-do-dia.mjs.)
check('lido em sequência até o 37: nenhuma sessão mistura lido com por ler', exodo(lidos37).every(s => {
  const n = caps('Êxodo', s.chStart, s.chEnd).filter(k => lidos37.has(k)).length
  return n === 0 || n === s.chEnd - s.chStart + 1
}), true)
check('nenhum capítulo se perde nem se repete', exodo(lidos37).flatMap(s => caps('Êxodo', s.chStart, s.chEnd)), caps('Êxodo', 1, 40))
check('sem nada lido, a divisão é a de sempre', buildBookSessions('Êxodo', 4000, 1, null, new Set()).sessions, buildBookSessions('Êxodo', 4000, 1).sessions)

const hojeDe = (set, base = set) => {
  const { sessionsByBlock } = deriveProgress(set, 'standard', 'ot_first', 25, null, base)
  return Object.values(sessionsByBlock).flat().find(s => !caps(s.book, s.chStart ?? 1, s.chEnd ?? 0).every(k => set.has(k)) && s.type !== 'reflection')
}
for (const ate of [0, 5, 12, 20, 37, 38]) {
  const set = new Set([...caps('Gênesis', 1, 50), 'Gênesis:reflection', ...caps('Êxodo', 1, ate)])
  const s = hojeDe(set)
  check(`lido até Êxodo ${ate}: cartão e leitura começam no ${ate + 1}`, [s.chStart, firstUnreadChapter(s, set), unreadPassageTitle(s, set), todayPassage(s, set)?.chStart], [ate + 1, ate + 1, s.title, ate + 1])
}

// ── Durante a leitura o trecho não muda; depois, segue dali ──
const antes = new Set([...caps('Gênesis', 1, 50), 'Gênesis:reflection', ...caps('Êxodo', 1, 11)])
const trecho = hojeDe(antes)
const durante = new Set([...antes, 'Êxodo:12'])
const entrada = { planRead: ['Êxodo:12'] }
check('leu um capítulo: o trecho de hoje é o mesmo', passageKey(hojeDe(durante, planBaseSet(durante, entrada))), passageKey(trecho))
check('parou ali: o plano segue do capítulo seguinte, com um dia inteiro', (() => { const s = hojeDe(durante, planBaseSet(durante, { ...entrada, reading: true })); return [s.chStart, s.chEnd >= trecho.chEnd] })(), [13, true])
check('amanhã (outro dia, sem registro): o mesmo', hojeDe(durante, planBaseSet(durante, undefined)).chStart, 13)
check('o que está para reler não vira "lido antes"', [...planBaseSet(new Set(['Êxodo:1']), { planRead: ['Êxodo:2'] })], ['Êxodo:1'])

// ── A data de término anda junto ──
const todoDia = Array(7).fill(true)
const fim = (set, from, feito = false) => computeProjection({ completedSet: set, readingMinutesPerDay: 25, weeklyDays: todoDia, from, readingDoneToday: feito }).finishDate
const dias = (a, b) => Math.round((b - a) / 86400000)
const seg = new Date(2027, 0, 4, 9), ter = new Date(2027, 0, 5, 9)
check('um dia sem ler empurra a data um dia', dias(fim(antes, seg), fim(antes, ter)), 1)
const inteiro = new Set([...antes, ...caps('Êxodo', trecho.chStart, trecho.chEnd)])
check('leu o previsto: a data não muda, nem hoje nem amanhã', [dias(fim(antes, seg), fim(inteiro, seg, true)), dias(fim(antes, seg), fim(inteiro, ter))], [0, 0])
check('parou antes: a data nunca volta', dias(fim(antes, seg), fim(durante, seg, true)) >= 0, true)
check('a data com o dia', [computeProjection({ completedSet: antes, readingMinutesPerDay: 25, weeklyDays: todoDia, from: seg }).finishDayLabel, computeProjection({ completedSet: antes, readingMinutesPerDay: 25, weeklyDays: todoDia, from: seg, lang: 'en' }).finishDayLabel].map((l, i) => (i ? /^[A-Z][a-z]+ \d{1,2}, \d{4}$/ : /^\d{1,2} de [a-zç]+ de \d{4}$/).test(l)), [true, true])

// ── Capítulo a capítulo ──
const p = { id: 7, book: 'Êxodo', bookEn: 'Exodus', chStart: 37, chEnd: 40 }
check('o capítulo da vez', (({ id, title, titleEn, chStart, chEnd }) => ({ id, title, titleEn, chStart, chEnd }))(chapterSession(p, 38)), { id: 'Êxodo:38', title: 'Êxodo 38', titleEn: 'Exodus 38', chStart: 38, chEnd: 38 })
check('anterior e próximo só dentro do trecho', [chapterPlace(p, 37), chapterPlace(p, 39), chapterPlace(p, 40)], [{ n: 1, total: 4, prev: null, next: 38 }, { n: 3, total: 4, prev: 38, next: 40 }, { n: 4, total: 4, prev: 39, next: null }])
check('trecho cortado onde parou', (({ title, chStart, chEnd, whole }) => [title, chStart, chEnd, whole === p])(passageUpTo(p, 38)), ['Êxodo 37–38', 37, 38, true])
check('até onde leu: no primeiro, sem nada lido', stopOptions(p, 37, new Set()), { through: 37, before: null })
check('até onde leu: no meio do 39, com 37 e 38 lidos', stopOptions(p, 39, new Set(['Êxodo:37', 'Êxodo:38'])), { through: 39, before: 38 })
check('capítulo lido em outro dia não é "até onde você leu"; o de hoje é', [stopOptions(p, 38, new Set(['Êxodo:37']), []).before, stopOptions(p, 38, new Set(['Êxodo:37']), ['Êxodo:37']).before], [null, 37])
check('lido agora: sem os de outro dia, com os de hoje; tudo relido, o trecho todo', [
  keysReadNow(['Rute:1', 'Rute:2', 'Rute:3'], new Set(['Rute:1', 'Rute:2']), ['Rute:2']), keysReadNow(['Rute:1'], new Set(['Rute:1'])),
], [['Rute:2', 'Rute:3'], ['Rute:1']])
check('a Reflexão fala do que foi lido hoje', [passageReadNow({ book: 'Rute', chStart: 1, chEnd: 3 }, new Set(['Rute:1'])).title, passageReadNow(p, new Set(['Êxodo:37']), ['Êxodo:37']) === p, passageReadNow(p, new Set(caps('Êxodo', 37, 40))) === p], ['Rute 2–3', true, true])
check('minutos de uma lista de capítulos', [keysMinutes(['Êxodo:37']) < keysMinutes(caps('Êxodo', 37, 39)), keysMinutes([])], [true, null])
check('voltou ao 37 depois de ler até o 39: não perde o que leu', stopOptions(p, 37, new Set(caps('Êxodo', 37, 39))), { through: 39, before: null })
check('encerrar fecha o dia só com (parte d)a leitura de hoje', [closesToday(passageUpTo(p, 37), p), closesToday({ book: 'Salmos', chStart: 1, chEnd: 1 }, p), closesToday({ book: 'Rute', chStart: 1, chEnd: 1 }, null, ['Rute:1-2']), closesToday(p, { type: 'reflection', book: 'Êxodo' })], [true, false, true, false])

// ── O dia da reflexão de um livro (relato dela, 2026-12-29: sem ler nada, o
// app dizia "Levítico 1–6" lido) ──
const diaReflexao = withBookReflection({ reading: true, readingMinutes: 30 }, 'Êxodo')
check('o dia guarda o livro e diz a reflexão, nos dois idiomas', [diaReflexao, doneReadingLabel(diaReflexao), doneReadingLabel(diaReflexao, 'en')], [{ reading: true, readingMinutes: 30, bookReflection: 'Êxodo' }, 'Reflexão do livro de Êxodo', 'Book reflection: Exodus'])
check('sem registro do que foi feito, não inventa trecho', [doneReadingLabel({ reading: true }), doneReadingLabel(null)], ['', ''])
check('leu também: valem os capítulos', doneReadingLabel({ ...diaReflexao, planRead: ['Levítico:1', 'Levítico:2'] }), 'Levítico 1–2')
check('desmarcar apaga só a deste livro', [withBookReflection(diaReflexao, 'Êxodo', false), withBookReflection(diaReflexao, 'Rute', false).bookReflection], [{ reading: true, readingMinutes: 30 }, 'Êxodo'])
const feito = (ctx, done = true) => { const st = { steps: [{ key: 'reading', status: done ? 'done' : 'now', minutes: 10 }] }; return [planTitle(done ? 'done' : 'before', st, ctx), planSteps(st, ctx)[0].detail] }
check('o cartão nunca mostra o próximo trecho como lido', feito({ readingPassage: 'Levítico 1–6', readingDonePassage: '' }), ['Leitura', ''])
check('o cartão diz a reflexão do livro, antes e depois', [feito({ readingPassage: 'Reflexão do livro de Êxodo', readingDonePassage: '' }, false), feito({ readingPassage: 'Levítico 1–6', readingDonePassage: doneReadingLabel(diaReflexao) })], [['Reflexão do livro de Êxodo', 'Reflexão do livro de Êxodo'], ['Reflexão do livro de Êxodo', 'Reflexão do livro de Êxodo']])
check('Meu Plano: nesse dia não diz "onde você parou"', stepDescription('reading', 'now', { readingPassage: 'Reflexão do livro de Êxodo', readingIsReflection: true }), 'Reflexão do livro de Êxodo')
const refl = { type: 'reflection', book: 'Êxodo' }
check('os minutos são os da reflexão, não os 30 do plano', [todayReadingMinutes({ todaySession: refl, fallback: 30 }), BOOK_REFLECTION_MINUTES], [10, 10])
check('nesse dia, só a reflexão ou a leitura do plano fecham a leitura', [bookReflectionDayComplete(refl, new Set(['João:3'])), bookReflectionDayComplete(refl, new Set(['Êxodo:reflection'])), bookReflectionDayComplete(refl, new Set(['Levítico:1']), true)], [false, true, true])

// ── Ligado no app ──
const app = ler('src/App.jsx')
const leitor = ler('src/screens/ReadingBlockView.jsx')
check('concluir a reflexão do livro grava o dia; Meu Plano não cai no próximo trecho', [app.includes('setBookReflectionDay(session.book, done)'), app.includes('session.readingDonePassage = doneReadingLabel(entry'), ler('src/screens/MeuPlanoScreen.jsx').includes("return session.readingDonePassage ?? ''")], [true, true, true])
check('o fim do dia sai do registro do dia, não do último texto aberto', /readingSession=\{dayReading\(dailyRoutine\[/.test(app), true)
check('Hoje e Meu plano também', ['HomeScreen', 'MeuPlanoScreen', 'MeuPlanoGratisScreen'].map(f => /session\.readingDonePassage/.test(ler(`src/screens/${f}.jsx`))), [true, true, true])
check('quem mostra a data de término conta a leitura de hoje', ['HomeScreen', 'MeuPlanoScreen', 'SeuPlanoScreen', 'MeuPlanoGratisScreen', 'AjustarPlanoScreen', 'ReadingOrganizeScreen', 'MetricsScreen', 'TempoLeituraScreen'].filter(f => !/(computeProjection|planFinish)\([^\n]*readingDoneToday: session\.readingDoneToday/.test(ler(`src/screens/${f}.jsx`))), [])
check('próximo capítulo fecha este sem encerrar o dia', /onToggleChapter\?\.\(passage, opened\.page, true, \{ plan: true, keepReading: true \}\)/.test(leitor), true)
check('terminar por aqui fecha o dia com o que foi lido', /onToggleSession\(read, true, \{ plan: true, stop: true \}\)/.test(leitor), true)
check('no plano por tema, no cronológico e no do grupo, a barra de abas não cobre o rodapé da leitura', [
  /const planReaderOn = activeTab === 'groupPlanReader' \|\| \(planTextOpen && /.test(app), /const immersiveReading = planReaderOn \|\|/.test(app),
  ...['ThemePlanScreen', 'ChronologicalPlanScreen'].map(f => /onTextOpenChange\?\.\(textOpen\)/.test(ler(`src/screens/${f}.jsx`))),
], [true, true, true, true])
const textos = ler('src/i18n/translations.js')
check('textos nos dois idiomas', ['stopReadingHere', 'planChapterEnd', 'planChapterEndOne', 'planChapterNext', 'planChapterBack', 'stopTitle', 'stopQuestion', 'stopThrough', 'stopBefore', 'stopSub', 'stopWholeSub', 'stopLater', 'stopLaterSub', 'stopKeep', 'upToLabel', 'upToSub', 'finishesOn'].filter(k => (textos.match(new RegExp(`\\b${k}: `, 'g')) ?? []).length !== 2), [])

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes da leitura do dia passaram.')
