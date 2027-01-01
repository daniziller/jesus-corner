// Testa src/plan/readingTimes.js — a fonte única dos tempos de leitura: o
// trecho de hoje, a média do plano e a data de término são os MESMOS em
// toda tela. Roda com `node` puro (arquivo sem I/O).
import { passageMinutes, unreadPassageMinutes, unreadPassageTitle, todayReadingMinutes, minutesForToday, minutesForNext, nextReadingMinutes, planPace, planFinish } from '../src/plan/readingTimes.js'
import { computeGoal, makeGoal, withTodayTime, previewTodayTime, todaySplitPoints, goalDateKey, remainingReading, readingDaysUntil } from '../src/plan/readingGoalMath.js'
import { computeProjection } from '../src/plan/readingProjection.js'
import { getChapterWords } from '../src/data/chapterWordCounts.js'
import { buildBookSessions } from '../src/data/dynamicSessions.js'
import { sessionMinutes } from '../src/meuPlano/planoGratisMath.js'
import { computeMeuPlano, tomorrowCard, resolveMinutes } from '../src/meuPlano/meuPlanoMath.js'
import { computeWeekRows } from '../src/meuPlano/seuPlanoMath.js'
import { buildPlanCard } from '../src/hoje/hojeMath.js'

let failures = 0
function check(label, actual, expected) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`OK  ${label}`)
  else { failures++; console.error(`FALHOU  ${label}\n   esperado ${e}\n   veio     ${a}`) }
}
const ok = (label, cond, extra = '') => check(label + (cond ? '' : ` ${extra}`), !!cond, true)

const TODOS = Array(7).fill(true)
const UTEIS = [true, true, true, true, true, false, false]
const NADA = new Set()
// Terça, 15 de dezembro de 2026.
const HOJE = new Date(2026, 11, 15, 10, 30)

// ── O trecho de hoje ──
check('trecho: palavras ÷ 100', passageMinutes({ words: 2960 }), 30)
check('trecho: no mínimo 1 min', passageMinutes({ words: 20 }), 1)
check('reflexão de fim de livro não tem trecho', passageMinutes({ type: 'reflection' }), null)
check('a conta do Meu Plano grátis é a mesma', sessionMinutes({ words: 2960 }), passageMinutes({ words: 2960 }))
check('hoje: o trecho que falta ler', todayReadingMinutes({ todaySession: { words: 2960 }, dayEntry: {}, fallback: 33 }), 30)
check('hoje: leitura feita mostra o que foi lido, não a sessão de amanhã',
  todayReadingMinutes({ todaySession: { words: 1200 }, dayEntry: { reading: true, readingMinutes: 30 }, fallback: 33 }), 30)
check('hoje: sem trecho cai no tamanho da sessão', todayReadingMinutes({ todaySession: null, dayEntry: null, fallback: 33 }), 33)
check('hoje: minutos gravados só valem com a leitura feita',
  todayReadingMinutes({ todaySession: { words: 1200 }, dayEntry: { readingMinutes: 30 }, fallback: 33 }), 12)
check('próxima: a segunda da fila enquanto hoje não foi lida',
  nextReadingMinutes({ upcoming: [{ words: 3000 }, { words: 2100 }], readingDoneToday: false, fallback: 33 }), 21)
check('próxima: a primeira da fila com hoje já lida',
  nextReadingMinutes({ upcoming: [{ words: 2100 }, { words: 900 }], readingDoneToday: true, fallback: 33 }), 21)
check('próxima: sem fila cai no tamanho da sessão', nextReadingMinutes({ upcoming: null, fallback: 33 }), 33)

// ── Trecho com capítulos já lidos: só conta o que falta ──
{
  const trecho = buildBookSessions('Gênesis', 4900, 1).sessions[1] // o segundo trecho de 49 min
  const w = getChapterWords('Gênesis')
  const lidos = new Set([`Gênesis:${trecho.chStart}`, `Gênesis:${trecho.chStart + 1}`])
  const falta = trecho.words - w[trecho.chStart - 1] - w[trecho.chStart]
  check('trecho inteiro por ler: o trecho', unreadPassageMinutes(trecho, NADA), passageMinutes(trecho))
  check('dois capítulos já lidos: só o que falta', unreadPassageMinutes(trecho, lidos), Math.round(falta / 100))
  ok('…e é menos que o trecho inteiro', unreadPassageMinutes(trecho, lidos) < passageMinutes(trecho))
  check('o cartão de hoje desconta os lidos', todayReadingMinutes({ todaySession: trecho, dayEntry: {}, completedSet: lidos, fallback: 49 }), Math.round(falta / 100))
  // A folha "Tempo de hoje" faz a mesma conta (previewTodayTime).
  const goal = makeGoal({ preset: 'm6', days: 183, from: HOJE })
  const antes = new Set(Array.from({ length: trecho.chStart + 1 }, (_, i) => `Gênesis:${i + 1}`))
  // A folha "Tempo de hoje": o trecho começa ONDE A PESSOA ESTÁ, e o app
  // monta a sessão de hoje no mesmo ponto (goal.today.split) — a prévia e o
  // cartão depois de salvar dizem o mesmo número.
  const primeiro = trecho.chStart + 2
  for (const teto of [10, 20, 30, 35, 60]) {
    const previa = previewTodayTime({ goal, todayMinutes: teto, weeklyDays: TODOS, completedSet: antes, todayBook: 'Gênesis', from: HOJE })
    check(`teto de ${teto} min: o trecho começa no primeiro capítulo por ler`, previa.split, { book: 'Gênesis', chapter: primeiro })
    const salvo = withTodayTime(goal, { minutes: teto, restore: 49, others: previa.minutes, split: previa.split, from: HOJE })
    const pontos = todaySplitPoints(salvo, HOJE)
    const doApp = buildBookSessions('Gênesis', teto * 100, 1, pontos['Gênesis']).sessions.find(x => x.type !== 'reflection' && !antes.has(`Gênesis:${x.chEnd}`))
    check(`teto de ${teto} min: a sessão do app começa no mesmo capítulo`, doApp.chStart, primeiro)
    check(`teto de ${teto} min: a prévia e o cartão dizem o mesmo tempo`, previa.todayReads, todayReadingMinutes({ todaySession: doApp, dayEntry: {}, completedSet: antes, fallback: teto }))
    ok(`teto de ${teto} min: o trecho não passa do teto (ou é um capítulo só)`, previa.todayReads <= teto || doApp.chStart === doApp.chEnd, `${previa.todayReads}`)
    // Reabrindo a folha depois de ler um capítulo: o ponto guardado segura o trecho.
    const leuUm = new Set([...antes, `Gênesis:${primeiro}`])
    check(`teto de ${teto} min: lido um capítulo, a prévia segue o trecho guardado`,
      previewTodayTime({ goal: salvo, todayMinutes: teto, weeklyDays: TODOS, completedSet: leuUm, todayBook: 'Gênesis', split: salvo.today.split, from: HOJE }).todayReads,
      todayReadingMinutes({ todaySession: buildBookSessions('Gênesis', teto * 100, 1, primeiro).sessions.find(x => x.type !== 'reflection' && !leuUm.has(`Gênesis:${x.chEnd}`)), dayEntry: {}, completedSet: leuUm, fallback: teto }))
  }
  check('no dia seguinte o ponto de hoje não vale', todaySplitPoints(withTodayTime(goal, { minutes: 20, restore: 49, split: { book: 'Gênesis', chapter: 12 }, from: HOJE }), new Date(2026, 11, 16)), null)
  check('trecho que começa no capítulo 1 não guarda ponto', withTodayTime(goal, { minutes: 20, restore: 49, split: { book: 'Êxodo', chapter: 1 }, from: HOJE }).today.split, undefined)
  check('sem capítulos para conferir (plano por tema): o trecho', unreadPassageMinutes({ words: 900 }, lidos), 9)
  // O título acompanha: só o que falta ler.
  const a = trecho.chStart, z = trecho.chEnd
  check('título: trecho inteiro por ler', unreadPassageTitle(trecho, NADA), `Gênesis ${a}–${z}`)
  check('título: dois capítulos lidos', unreadPassageTitle(trecho, lidos), `Gênesis ${a + 2}–${z}`)
  check('título em inglês', unreadPassageTitle(trecho, lidos, 'en'), `Genesis ${a + 2}–${z}`)
  check('título: falta um capítulo só', unreadPassageTitle(trecho, new Set(Array.from({ length: z - a }, (_, i) => `Gênesis:${a + i}`))), `Gênesis ${z}`)
  check('título: tudo lido fica o trecho', unreadPassageTitle(trecho, new Set(Array.from({ length: z - a + 1 }, (_, i) => `Gênesis:${a + i}`))), `Gênesis ${a}–${z}`)
  check('título: reflexão de fim de livro não muda', unreadPassageTitle({ type: 'reflection', title: 'Reflexão: Gênesis', book: 'Gênesis' }, lidos), 'Reflexão: Gênesis')
  check('título: sem trecho', unreadPassageTitle(null, lidos), '')
}

// ── Todas as telas de HOJE mostram o mesmo número ──
const base = resolveMinutes({ prayer: 10, reading: 33, reflection: 5 }, null)
const session = { todayReadingMinutes: 30, nextReadingMinutes: 21 }
const hoje = minutesForToday(base, session)
check('minutos de hoje: a leitura vira o trecho', hoje, { prayer: 10, reading: 30, study: 15, reflection: 5 })
check('sem trecho, os minutos ficam como estão', minutesForToday(base, {}), base)
const stepDays = { prayer: TODOS, reading: TODOS, study: Array(7).fill(false), reflection: TODOS }
const mods = ['prayer', 'reading', 'reflection']
const state = computeMeuPlano({ routineModules: mods, stepDays, minutes: hoje, dayEntry: {}, todayIdx: 1 })
check('Meu Plano (Premium): a leitura de hoje', state.steps.find(s => s.key === 'reading').minutes, 30)
check('Meu Plano (Premium): o total do dia soma o trecho', state.totalMinutes, 45)
const livre = computeMeuPlano({ routineModules: ['reading'], stepDays, minutes: hoje, dayEntry: {}, todayIdx: 1 })
const cartaoGratis = buildPlanCard({ stepDays, routineModules: ['reading'], state: livre, free: true, ctx: { readingPassage: 'Gênesis 1–3', readingMinutes: 30 }, lang: 'pt' })
const cartaoPremium = buildPlanCard({ stepDays, routineModules: mods, state, ctx: { readingPassage: 'Gênesis 1' }, lang: 'pt' })
check('Hoje (grátis): 30 min', cartaoGratis.right, '30 min')
check('Hoje (Premium): a linha da leitura diz os mesmos 30 min', cartaoPremium.steps.find(s => s.key === 'reading').right, '30 min')
const feito = computeMeuPlano({ routineModules: ['reading'], stepDays, minutes: minutesForToday(base, { todayReadingMinutes: 30 }), dayEntry: { reading: true, readingMinutes: 30 }, todayIdx: 1 })
check('Hoje (grátis), leitura feita: o tempo de verdade e os minutos da próxima',
  (c => [c.title, c.next.sub])(buildPlanCard({ stepDays, routineModules: ['reading'], state: feito, free: true, ctx: { readingPassage: 'Gênesis 4–6', spentMinutes: 27, nextPassage: 'Gênesis 4–6', nextMinutes: 36 }, lang: 'pt' })), ['27 minutos com Deus', 'amanhã, 36 min'])
check('"Amanhã" soma o PRÓXIMO trecho',
  tomorrowCard({ routineModules: mods, stepDays, minutes: minutesForNext(base, session), todayIdx: 1, lang: 'pt' }).text.endsWith('· 36 min'), true)

// ── A média do plano é a da meta ──
for (const [dias, semana] of [[365, TODOS], [365, UTEIS], [183, UTEIS], [90, TODOS]]) {
  const meta = computeGoal({ days: dias, weeklyDays: semana, completedSet: NADA, from: HOJE })
  const ritmo = planPace({ cap: meta.minutes, completedSet: NADA })
  check(`meta de ${dias} dias: a média do plano é a de Minha meta`, ritmo.average, meta.averageMinutes)
  check(`meta de ${dias} dias: o dia mais longo é o tamanho da sessão`, ritmo.longest, meta.minutes)
  ok(`meta de ${dias} dias: a média não passa do dia mais longo`, ritmo.average <= ritmo.longest)
}
check('Bíblia lida: sem ritmo', planPace({ cap: 20, completedSet: new Set(Array.from({ length: 1 }, () => 'x')), books: [] }), null)
// Com o tempo de hoje trocado, o ritmo é o dos OUTROS dias.
{
  const meta = computeGoal({ days: 365, weeklyDays: TODOS, completedSet: NADA, from: HOJE })
  const goal = withTodayTime(makeGoal({ preset: 'y1', days: 365, from: HOJE }), { minutes: 10, restore: meta.minutes, others: meta.minutes + 1, from: HOJE })
  const ritmo = planPace({ cap: 10, goal, completedSet: NADA, from: HOJE })
  check('tempo de hoje trocado: o dia mais longo é o dos outros dias', ritmo.longest, meta.minutes + 1)
  ok('tempo de hoje trocado: a média é maior que os 10 min de hoje', ritmo.average > 10)
  const amanha = new Date(2026, 11, 16, 9)
  check('no dia seguinte a troca não vale mais', planPace({ cap: meta.minutes, goal, completedSet: NADA, from: amanha }).longest, meta.minutes)
}
// A semana do "Seu plano": hoje o trecho, os outros dias a média.
{
  const rows = computeWeekRows({ stepDays, routineModules: mods, minutes: { ...base, reading: 27 }, todayMinutes: hoje, dailyRoutine: {}, today: HOJE, lang: 'pt' })
  check('Seu plano: hoje soma o trecho de hoje', rows.find(r => r.isToday).minutes, 45)
  check('Seu plano: os outros dias somam a média', rows.find(r => !r.isToday).minutes, 42)
}

// ── A data de término é uma só ──
// Sem meta: a projeção conta SESSÕES (uma por dia de leitura), como a meta.
{
  const proj = computeProjection({ completedSet: NADA, readingMinutesPerDay: 20, weeklyDays: UTEIS, from: HOJE })
  const sessoes = remainingReading({ minutes: 20, completedSet: NADA }).sessions
  check('projeção: os dias de leitura até a data são as sessões que faltam', readingDaysUntil(proj.finishDate, UTEIS, HOJE), sessoes)
  ok('projeção: o último dia é um dia de leitura', UTEIS[(proj.finishDate.getDay() + 6) % 7])
}
// Meta e projeção fecham: com os minutos da meta, a projeção não passa da data.
for (const [dias, semana] of [[365, TODOS], [365, UTEIS], [730, UTEIS], [90, TODOS]]) {
  const meta = computeGoal({ days: dias, weeklyDays: semana, completedSet: NADA, from: HOJE })
  const proj = computeProjection({ completedSet: NADA, readingMinutesPerDay: meta.minutes, weeklyDays: semana, from: HOJE })
  ok(`meta de ${dias} dias: a projeção com os minutos da meta termina até a data`, goalDateKey(proj.finishDate) <= meta.endKey, `${goalDateKey(proj.finishDate)} > ${meta.endKey}`)
}
{
  const goal = makeGoal({ preset: 'y1', days: 365, from: HOJE })
  const meta = computeGoal({ days: 365, weeklyDays: UTEIS, completedSet: NADA, from: HOJE })
  const fim = planFinish({ goal, completedSet: NADA, readingMinutesPerDay: meta.minutes, weeklyDays: UTEIS, from: HOJE })
  check('com meta: a data é a da meta', goalDateKey(fim.finishDate), goal.endKey)
  check('com meta: o rótulo é o mês da meta', fim.finishDateLabel, 'dezembro de 2027')
  check('com meta: veio da meta', fim.byGoal, true)
  check('com meta: faltam 12 meses', fim.monthsRemaining, 12)
  const semMeta = planFinish({ goal: null, completedSet: NADA, readingMinutesPerDay: meta.minutes, weeklyDays: UTEIS, from: HOJE })
  check('sem meta: é a projeção', [semMeta.byGoal, semMeta.finishDateLabel], [false, computeProjection({ completedSet: NADA, readingMinutesPerDay: meta.minutes, weeklyDays: UTEIS, from: HOJE }).finishDateLabel])
  const vencida = planFinish({ goal: { ...goal, endKey: '2026-12-01' }, completedSet: NADA, readingMinutesPerDay: 20, weeklyDays: UTEIS, from: HOJE })
  check('meta vencida não dita a data', vencida.byGoal, false)
}

if (failures) { console.error(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes de readingTimes passaram.')
