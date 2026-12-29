// Varredura de 2026-12-29, área do plano. Regra decidida por ela: a reflexão
// do fim de um livro nunca ocupa um dia de leitura nem segura a fila, em
// nenhum plano. Aqui: a simulação dia a dia (a data prometida é a real, para
// quem reflete e para quem não reflete), o fim do plano, a reflexão que fica
// esperando e as telas que dependem disso.
import { planTitle } from '../src/hoje/hojeMath.js'
import { readFileSync } from 'node:fs'
import { deriveProgress, sessionKeys } from '../src/utils/progress.js'
import { findPlanSession, orderedPlanSessions, planQueue, planTotals, splitPointsFor } from '../src/reading/bibleOrderMath.js'
import { deriveChronoProgress } from '../src/data/chronologicalPlan.js'
import { resolveActivePlanSessions } from '../src/plan/resolveActivePlan.js'
import { computeProjection } from '../src/plan/readingProjection.js'
import { nextReadingMinutes, unreadPassageMinutes, unreadPassageTitle } from '../src/plan/readingTimes.js'
import { doneReadingLabel, nextPlanEntry, planBaseSet, withBookReflection } from '../src/plan/dayReadingMath.js'
import { bookFinishedToday, mergedBookReflection, pendingBookReflection } from '../src/biblia/bookRecapMath.js'
import { modulesFor, planEndKind, readingOverFrom } from '../src/plan/planEndMath.js'
import { minhaLeituraRows, todayReadingState } from '../src/plan/minhaLeituraMath.js'
import { computeWeekRows } from '../src/meuPlano/seuPlanoMath.js'
import { computeMeuPlano, tomorrowCard } from '../src/meuPlano/meuPlanoMath.js'
import { upcomingReadings, upcomingRowsText } from '../src/meuPlano/planoGratisMath.js'
import { tr } from '../src/i18n/tr.js'

let failed = 0
function check(label, actual, expected) {
  const a = JSON.stringify(actual)
  const e = JSON.stringify(expected)
  if (a === e) console.log('OK —', label)
  else { failed++; console.log('FALHOU —', label, '\n   esperado:', e, '\n   veio:    ', a) }
}
const chapters = (book, a, b) => Array.from({ length: b - a + 1 }, (_, i) => `${book}:${a + i}`)
const ALL_DAYS = Array(7).fill(true)
const WORK_DAYS = [true, true, true, true, true, false, false]
const NT = ['Mateus', 'Marcos', 'Lucas', 'João', 'Atos', 'Romanos', '1 Coríntios', '2 Coríntios', 'Gálatas', 'Efésios', 'Filipenses', 'Colossenses', '1 Tessalonicenses', '2 Tessalonicenses', '1 Timóteo', '2 Timóteo', 'Tito', 'Filemom', 'Hebreus', 'Tiago', '1 Pedro', '2 Pedro', '1 João', '2 João', '3 João', 'Judas', 'Apocalipse']
const FROM = new Date(2027, 0, 1)
const br = d => d?.toLocaleDateString('pt-BR') ?? null
const weekday = d => (d.getDay() + 6) % 7

// O plano num dia, como o App monta (ordem da Bíblia, minha ordem ou
// cronológico): a leitura de hoje e as que faltam, na ordem da fila.
function planOn({ set, minutes, mode, custom, position }) {
  const chrono = mode === 'chronological'
  const queue = planQueue(chrono ? 'chrono' : 'fixed', mode, custom, position)
  const split = splitPointsFor(queue.start)
  const tree = chrono
    ? deriveChronoProgress(set, 'standard', split, minutes, set)
    : deriveProgress(set, 'standard', 'ot_first', minutes, split, set)
  return {
    current: findPlanSession({ ...tree, ...queue }),
    upcoming: orderedPlanSessions({ ...tree, ...queue }).filter(e => e.session.type !== 'reflection' && e.session.status !== 'done').map(e => e.session),
  }
}

// ── A data prometida é a data real ──────────────────────────────────────
// Lê uma leitura por dia marcado até terminar. `reflects`: faz a reflexão de
// cada livro no dia em que ele termina; senão, nunca faz.
function simulate({ minutes = 30, weeklyDays = ALL_DAYS, mode = 'canonical', custom = null, position = null, reflects, read = [] }) {
  const set = new Set(read)
  const books = mode === 'custom' ? custom : null
  const promise = day => computeProjection({ completedSet: set, readingMinutesPerDay: minutes, weeklyDays, from: day, books, start: position?.start }).finishDate
  const promised = br(promise(FROM))
  const promises = new Set([promised])
  let last = null
  let reflectionDays = 0
  let wrongTomorrow = 0
  let expected = null
  const day = new Date(FROM)
  for (let i = 0; i < 3000; i++, day.setDate(day.getDate() + 1)) {
    if (!weeklyDays[weekday(day)]) continue
    const { current, upcoming } = planOn({ set, minutes, mode, custom, position })
    if (current.finished) break
    if (current.session.type === 'reflection') reflectionDays++
    // A cada dez dias, a promessa refeita ainda é a mesma.
    if (i % 10 === 0) promises.add(br(promise(day)))
    // "Amanhã" prometido ontem (o trecho e os minutos) é o de hoje.
    const now = `${unreadPassageTitle(current.session, set)} ${unreadPassageMinutes(current.session, set)}`
    if (expected && expected !== now) wrongTomorrow++
    expected = upcoming[1] ? `${unreadPassageTitle(upcoming[1], set)} ${nextReadingMinutes({ upcoming, completedSet: set })}` : null
    sessionKeys(current.session).forEach(k => set.add(k))
    last = br(day)
    const book = current.session.book
    if (reflects && current.session.chEnd && !upcoming.slice(1).some(s => s.book === book)) set.add(`${book}:reflection`)
  }
  return { promised, real: last, promises: promises.size, reflectionDays, wrongTomorrow }
}
const cases = [
  ['Bíblia toda, 30 min', {}],
  ['Bíblia toda, 20 min, de segunda a sexta', { minutes: 20, weeklyDays: WORK_DAYS }],
  ['Novo Testamento, 30 min', { mode: 'custom', custom: NT }],
  ['Novo Testamento, 15 min, de segunda a sexta', { mode: 'custom', custom: NT, minutes: 15, weeklyDays: WORK_DAYS }],
  ['cronológico, 30 min', { mode: 'chronological' }],
  ['minha ordem (Jonas, Rute, João, Salmos)', { mode: 'custom', custom: ['Jonas', 'Rute', 'João', 'Salmos'], minutes: 25 }],
  ['minha ordem, com capítulos já lidos à mão', { mode: 'custom', custom: ['João', 'Atos', 'Rute'], minutes: 20, read: [...chapters('João', 1, 4), 'João:9', ...chapters('Rute', 1, 4)] }],
  ['Bíblia toda, começando em Isaías 40', { position: { start: { book: 'Isaías', chapter: 40 } } }],
  ['Novo Testamento, começando em Atos 9, 20 min', { mode: 'custom', custom: NT, minutes: 20, position: { start: { book: 'Atos', chapter: 9 } } }],
]
for (const [name, options] of cases) {
  for (const reflects of [true, false]) {
    const r = simulate({ ...options, reflects })
    check(`${name}, ${reflects ? 'fazendo' : 'sem fazer'} as reflexões: termina no dia prometido (${r.real})`,
      [r.promised === r.real, r.promises, r.reflectionDays, r.wrongTomorrow], [true, 1, 0, 0])
  }
}

// ── A reflexão do livro nunca é o dia ───────────────────────────────────
const CHAPTERS = { Gênesis: 50, Êxodo: 40, Levítico: 27, Rute: 4, Jonas: 4, João: 21, Jó: 42 }
const whole = book => chapters(book, 1, CHAPTERS[book])
{
  // Marcar livros à mão não cria dias de reflexão (antes, um por livro).
  const set = new Set([...whole('Gênesis'), ...whole('Êxodo'), ...whole('Levítico')])
  check('livros marcados à mão: o plano segue na próxima leitura', planOn({ set, minutes: 30, mode: 'canonical' }).current.session.title.startsWith('Números 1'), true)
  check('livros marcados à mão: nenhuma reflexão fica esperando', pendingBookReflection({ dailyRoutine: { '2026-12-28': { reading: true } }, completedSet: set, planKind: 'fixed', reflectionOf: () => ({ session: {}, block: { id: 1 } }) }), null)
  // Cronológico: Jó termina e o dia seguinte é de leitura.
  const chrono = planOn({ set: new Set([...chapters('Gênesis', 1, 11), ...whole('Jó')]), minutes: 30, mode: 'chronological' })
  check('cronológico: a reflexão de um livro terminado não é a leitura de hoje', chrono.current.session.type === 'reflection', false)
}
{
  // Todos os planos passam pelo mesmo caminho (resolveActivePlanSessions).
  const set = new Set(whole('Gênesis'))
  const tree = deriveProgress(set, 'standard', 'ot_first', 30, null, set)
  const order = mode => ({ mode, customOrder: null, position: null, readingOrder: 'ot_first', readSet: set })
  const fixed = resolveActivePlanSessions(null, [], set, tree.blocks, tree.sessionsByBlock, 'standard', null, [], 30, order('canonical'))
  check('a leitura de hoje depois de Gênesis é Êxodo, não a reflexão', [fixed.current.session.book, fixed.current.session.type === 'reflection', fixed.current.finished], ['Êxodo', false, false])
  // As contagens de sempre continuam contando a reflexão de cada livro.
  const withReflection = new Set([...set, 'Gênesis:reflection'])
  const done = s => planTotals({ ...deriveProgress(s, 'standard', 'ot_first', 30, null, s), ...planQueue('fixed', 'canonical', null, null) }).done
  check('fazer a reflexão do livro ainda conta no progresso do plano', done(withReflection) - done(set), 1)
}
{
  const set = new Set([...whole('Gênesis'), ...chapters('Êxodo', 1, 36)])
  const ordered = orderedPlanSessions({ ...deriveProgress(set, 'standard', 'ot_first', 30, null, set), ...planQueue('fixed', 'canonical', null, null) })
  const last = ordered.find(e => e.session.book === 'Êxodo' && e.session.chEnd === 40)
  check('"Continuar lendo" no fim de Êxodo segue em Levítico', nextPlanEntry(ordered, last.session).session.book, 'Levítico')
  const reflection = ordered.find(e => e.session.type === 'reflection' && e.session.book === 'Gênesis').session
  check('depois da reflexão que esperava, o plano segue de onde está', nextPlanEntry(ordered, reflection).session.chStart, 37)
}

// ── Junta no mesmo dia; senão, fica esperando ───────────────────────────
{
  const set = new Set([...whole('Gênesis'), ...whole('Êxodo')])
  const tree = deriveProgress(set, 'standard', 'ot_first', 30, null, set)
  const ordered = orderedPlanSessions({ ...tree, ...planQueue('fixed', 'canonical', null, null) })
  const read = chapters('Êxodo', 37, 40)
  const merge = more => mergedBookReflection({ finished: bookFinishedToday(ordered, read), planKind: 'fixed', todaysSteps: ['prayer', 'reading', 'reflection'], todayRoutine: { reading: true, planRead: read }, ...more })
  check('terminou Êxodo hoje: a reflexão do livro é a de hoje', [merge()?.book, merge()?.passage.type], ['Êxodo', 'reflection'])
  check('no cronológico também', merge({ planKind: 'chrono' })?.book, 'Êxodo')
  check('no plano por tema, ou com a de hoje já feita, não junta', [merge({ planKind: 'theme' }), merge({ todayRoutine: { reading: true, reflection: true } })], [null, null])

  const reflectionOf = book => ordered.find(e => e.session.type === 'reflection' && e.session.book === book) ?? null
  const pending = more => pendingBookReflection({ dailyRoutine: { '2026-12-20': { planRead: chapters('Gênesis', 48, 50) }, '2026-12-28': { reading: true, planRead: read } }, completedSet: set, planKind: 'fixed', reflectionOf, ...more })?.book ?? null
  check('no dia seguinte, a reflexão de Êxodo fica esperando', pending(), 'Êxodo')
  check('no cronológico também espera', pending({ planKind: 'chrono' }), 'Êxodo')
  check('só a do livro mais recente: feita a de Êxodo, a de Gênesis não volta', pending({ completedSet: new Set([...set, 'Êxodo:reflection']) }), null)
  check('livro terminado à mão não fica esperando', pending({ dailyRoutine: { '2026-12-28': { reading: true, planRead: chapters('Êxodo', 1, 3) } } }), null)
  check('dias antigos, sem o registro da leitura, não mostram nada', pending({ dailyRoutine: { '2026-12-28': { reading: true } } }), null)
  check('livro ainda por terminar, plano por tema ou sem plano: nada', [
    pending({ completedSet: new Set([...set].filter(k => k !== 'Êxodo:2')), dailyRoutine: { '2026-12-28': { planRead: read } } }),
    pending({ planKind: 'theme' }), pending({ hasNoPlan: true }),
  ], [null, null, null])
  // Partiu de Êxodo 10: o livro termina quando o plano volta e lê o 9.
  check('com ponto de partida no meio, o capítulo de antes do ponto fecha o livro', pending({ start: { book: 'Êxodo', chapter: 10 }, dailyRoutine: { '2026-12-28': { planRead: chapters('Êxodo', 6, 9) } } }), 'Êxodo')
  check('a linha do Meu Plano, nos dois idiomas', [tr('pt', 'bookRecap.pendingTitle', { book: 'Êxodo' }), tr('en', 'bookRecap.pendingTitle', { book: 'Exodus' })], ['A reflexão de Êxodo está esperando você', 'The Exodus reflection is waiting for you'])
}

// ── O plano terminado ───────────────────────────────────────────────────
{
  const custom = ['Rute', 'Jonas']
  const set = new Set([...whole('Rute'), ...whole('Jonas')])
  const { current, upcoming } = planOn({ set, minutes: 30, mode: 'custom', custom })
  check('tudo lido: terminado, mesmo sem as reflexões, e parado numa leitura', [current.finished, current.session.type === 'reflection', upcoming.length], [true, false, 0])
  check('sem data de término quando não falta nada', [computeProjection({ completedSet: set, readingMinutesPerDay: 30, weeklyDays: ALL_DAYS, books: custom, from: FROM })].map(p => [p.chaptersRemaining, p.finishDate, p.finishDateLabel, p.finishDayLabel]), [[0, null, null, null]])
  const end = more => planEndKind({ planKind: 'fixed', finished: true, todayKey: '2026-12-29', ...more })
  const goal = { groupId: 'g', endKey: '2026-12-28' }
  check('o cartão do fim: plano, grupo todo lido, data do grupo passada', [end(), end({ groupGoal: { ...goal, endKey: '2027-01-30' } }), end({ finished: false, groupGoal: goal })], ['plan', 'groupDone', 'groupEnded'])
  check('sem cartão: plano em andamento, grupo no prazo (o último dia conta), tema, sem plano', [
    end({ finished: false }), end({ finished: false, groupGoal: { ...goal, endKey: '2026-12-29' } }), end({ planKind: 'theme' }), end({ hasNoPlan: true }),
  ], [null, null, null, null])

  const over = more => readingOverFrom({ planKind: 'fixed', ...more })
  check('de quando em diante não há leitura', [
    over({ finished: true }), over({ finished: true, readingDoneToday: true }), over({ left: 1 }), over({ left: 1, readingDayToday: false }), over({ left: 2 }), over({ finished: true, planKind: 'theme' }), over({ finished: true, hasNoPlan: true }),
  ], ['today', 'tomorrow', 'tomorrow', null, null, null, null])

  const steps = ['prayer', 'reading', 'reflection']
  const stepDays = { prayer: ALL_DAYS, reading: ALL_DAYS, reflection: ALL_DAYS, study: Array(7).fill(false) }
  const minutes = { prayer: 10, reading: 30, reflection: 5, study: 15 }
  const day = (readingOver, dayEntry) => computeMeuPlano({ routineModules: modulesFor(steps, readingOver), stepDays, minutes, dayEntry, todayIdx: 1 })
  check('terminado, o dia se cumpre com oração e reflexão', [day('today', {}).steps.map(s => s.key), day('today', { prayer: true, reflection: true }).kind], [['prayer', 'reflection'], 'done'])
  check('quem leu a última hoje continua com a leitura feita', day('tomorrow', { reading: true }).steps.find(s => s.key === 'reading').status, 'done')
  check('na véspera do fim, "Amanhã" já não promete leitura', tomorrowCard({ routineModules: modulesFor(steps, 'tomorrow', 'tomorrow'), stepDays, minutes, todayIdx: 1 }).text, 'Oração e reflexão · 15 min')
  const today = new Date(2026, 11, 30) // quarta
  const week = computeWeekRows({ stepDays, routineModules: steps, minutes, dailyRoutine: { '2026-12-28': { prayer: true, reading: true, reflection: true } }, today, readingOver: 'today' })
  check('Sua semana: os dias que passaram ficam como foram, os próximos sem leitura', [week[0].state, week[0].chips.length, week[2].chips.map(c => c.key), week[4].chips.map(c => c.key)], ['done', 3, ['prayer', 'reflection'], ['prayer', 'reflection']])
}

// ── As próximas leituras do grátis ──────────────────────────────────────
{
  const set = new Set([...whole('Gênesis'), ...whole('Êxodo')])
  const { current, upcoming } = planOn({ set, minutes: 30, mode: 'canonical' })
  const rows = upcomingRowsText(upcomingReadings({ sessions: upcoming, weeklyDays: ALL_DAYS, from: FROM }), 'pt', FROM, set)
  check('a primeira da lista é a leitura de hoje, e nada é pulado', [rows[0].title === unreadPassageTitle(current.session, set), rows[0].title.startsWith('Levítico 1–')], [true, true])
  check('cada linha começa onde a anterior terminou', upcoming.slice(0, 6).every((s, i) => !i || s.book !== upcoming[i - 1].book || s.chStart === upcoming[i - 1].chEnd + 1), true)
  check('os minutos de "Amanhã" são os da segunda linha', `${nextReadingMinutes({ upcoming, completedSet: set })} min`, rows[1].right)
}

// ── "Leitura feita" só quando leu; dias antigos continuam feitos ────────
{
  const old = { reading: true, bookReflection: 'Êxodo', readingMinutes: 10 }
  const rowsOf = (dayEntry, more) => minhaLeituraRows({ minutes: 30, average: 24, todayMinutes: 10, state: todayReadingState({ dayEntry }), donePassage: doneReadingLabel(dayEntry), ...more }).find(r => r.key === 'today')
  check('dia antigo só de reflexão: continua feito, e diz o que foi', rowsOf(old).value, 'Reflexão do livro de Êxodo · 10 min')
  check('quem leu: "Leitura feita"', rowsOf({ reading: true, planRead: ['Êxodo:40'] }).value, 'Leitura feita · 10 min')
  check('desmarcar a reflexão de um dia antigo tira só ela', withBookReflection(old, 'Êxodo', false), { reading: true, readingMinutes: 10 })
  check('no meio do dia, o que foi lido hoje não muda o trecho', [...planBaseSet(new Set(['Rute:1', 'Rute:2']), { planRead: ['Rute:2'] })], ['Rute:1'])
  const varies = more => !!minhaLeituraRows({ minutes: 30, average: 24, todayTitle: 'Rute 1–2', state: 'plan', ...more }).find(r => r.key === 'today').sub.includes('varia')
  check('a explicação do tempo: só longe da média, e não quando já leu uma parte', [varies({ todayMinutes: 24 }), varies({ todayMinutes: 30 }), varies({ todayMinutes: 10 }), varies({ todayMinutes: 10, started: true })], [false, true, true, false])
}
// ── As telas ────────────────────────────────────────────────────────────
const src = file => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')
{
  const app = src('App.jsx')
  check('a reflexão de um livro nunca fecha a leitura de hoje', app.includes("if (done && session.type !== 'reflection') {\n      // A leitura do dia só fica feita com o trecho de hoje inteiro lido"), true)
  check('seguir no plano não fecha o dia no primeiro capítulo', [/bookReflectionDayComplete/.test(app), /guidedReadingComplete\(planNext, \{ plan \}\)/.test(app)], [false, false])
  check('nenhum dia novo é gravado como "só reflexão"', /setBookReflectionDay\([^,]+, (done|true)\)/.test(app), false)
  check('plano terminado: os passos de hoje sem a leitura, e "ler" abre a Bíblia', [app.includes('return modulesFor(steps, session.readingOver)'), /active\.current\.finished && [^\n]+\n\s+setJourneyEntryMode\('overview'\)\n\s+goToTab\('journey'\)/.test(app)], [true, true])
  for (const file of ['screens/HomeScreen.jsx', 'screens/MeuPlanoScreen.jsx', 'screens/MeuPlanoGratisScreen.jsx']) {
    check(`${file}: o cartão do fim do plano`, src(file).includes('<PlanoTerminado'), true)
  }
  for (const file of ['screens/MeuPlanoScreen.jsx', 'screens/MeuPlanoGratisScreen.jsx']) {
    check(`${file}: a linha da reflexão que espera`, src(file).includes('<ReflexaoEsperando pending={session.pendingBookReflection}'), true)
  }
  check('Voltar ao meu plano, no Hoje e no Meu Plano', app.match(/onLeaveGroupReading=\{\(\) => chooseGroupReading\(null\)\}/g)?.length, 2)
  // O cartão usa a função que a tela recebe (sem ela a tela inteira cairia).
  check('as telas recebem o que o cartão do fim usa', ['screens/HomeScreen.jsx', 'screens/MeuPlanoScreen.jsx'].map(f => (src(f).match(/onLeaveGroupReading/g) ?? []).length), [2, 2])
  check('nunca "pausado em null"', src('screens/MeuPlanoScreen.jsx').includes('currentBlock?.book && currentBlock.chapter'), true)
  const hands = src('screens/HandsFreeScreen.jsx')
  check('mãos-livres diz por que não há leitura', [hands.includes("session.planFinished ? 'end'") && hands.includes("readingOff === 'end' ? L('readingPlanEnd')"), hands.includes("todaySession?.needsThemePick ? 'readingPick'")], [true, true])
  check('Bíblia física: o plano terminou', src('screens/PhysicalReadingScreen.jsx').includes("session.readingOver === 'today'"), true)
  const reader = src('screens/ReadingBlockView.jsx')
  check('a reflexão que esperava só volta para onde a pessoa estava', /if \(mergedReflection\) onFinishBookReflection\(\)\n\s+else onBack\?\.\(\)/.test(reader), true)
}

console.log(failed ? `\n${failed} falha(s)` : '\nTodos os testes da varredura de 29/12 (plano) passaram.')
// Sem leitura hoje, o cartão do Hoje leva o nome do passo que falta.
const semLeitura = oracao => ({ steps: [{ key: 'prayer', status: oracao }, { key: 'reflection', status: 'todo' }] })
check('título do cartão: o passo que falta', [planTitle('before', semLeitura('now'), {}), planTitle('during', semLeitura('done'), {})], ['Oração', 'Reflexão'])

if (failed) process.exitCode = 1
