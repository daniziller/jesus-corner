// Lendo com o grupo, todos começam e terminam juntos (pedido dela,
// 2026-12-29): aumentar os dias da semana só diminui a leitura de cada dia.
// Regras em src/groups/groupPlanMath.js.
import { readFileSync } from 'node:fs'
import { groupPlanFor, groupDayPace, groupGoalWaits, rangesChapters } from '../src/groups/groupPlanMath.js'
import { groupDailyPlan } from '../src/groups/groupGoalMath.js'
import { deriveProgress } from '../src/utils/progress.js'
import { findPlanSession, orderedPlanSessions, planQueue } from '../src/reading/bibleOrderMath.js'
import { resolveActivePlanSessions } from '../src/plan/resolveActivePlan.js'
import { computeProjection } from '../src/plan/readingProjection.js'
import { planPace, planFinish } from '../src/plan/readingTimes.js'
import { closesToday } from '../src/plan/dayReadingMath.js'
import { bookFinishedToday, mergedBookReflection } from '../src/biblia/bookRecapMath.js'
import { minhaLeituraRows } from '../src/plan/minhaLeituraMath.js'
import { profileReadingOrder } from '../src/screens/profileReadingOrderMath.js'
import { goalDateKey } from '../src/plan/readingGoalMath.js'
import { STRINGS } from '../src/i18n/translations.js'

let failed = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) { failed++; console.log('   esperado:', JSON.stringify(expected), '\n   veio:    ', JSON.stringify(actual)) }
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const d = (y, m, day) => new Date(y, m - 1, day, 15)
const TODOS = [true, true, true, true, true, true, true]
const TRES = [true, false, true, false, true, false, false]
const UM = [false, false, false, false, false, false, true]
const nt = { scope: 'nt', books: [], startKey: '2027-01-04', endKey: '2027-04-04' } // segunda a domingo
const curto = { scope: 'books', books: ['Rute', 'Jonas'], startKey: '2027-03-01', endKey: '2027-03-04' } // segunda a quinta; 8 capítulos

// ── A pessoa vive a leitura dia a dia, do começo ao fim ──
// Devolve o dia em que terminou e quanto leu em cada dia.
function viver(goal, weeklyDays, { pula = () => false, comeca = null } = {}) {
  const lido = new Set()
  const dias = []
  const [y, m, day] = (comeca ?? goal.startKey).split('-').map(Number)
  for (let i = 0; i < 400; i++) {
    const hoje = new Date(y, m - 1, day + i, 15)
    if (!(weeklyDays[(hoje.getDay() + 6) % 7]) || pula(hoje)) continue
    const plano = groupPlanFor({ goal, readSet: lido, weeklyDays, today: hoje })
    if (!plano) break
    const caps = rangesChapters(plano.ranges)
    caps.forEach(k => lido.add(k))
    dias.push({ dia: goalDateKey(hoje), n: caps.length })
  }
  return { fim: dias[dias.length - 1].dia, dias: dias.length, maior: Math.max(...dias.map(x => x.n)), menor: Math.min(...dias.map(x => x.n)), lidos: lido.size }
}
const v7 = viver(nt, TODOS)
const v3 = viver(nt, TRES)
const v1 = viver(nt, UM)
check('todo dia, três dias ou um dia: leem tudo', [v7.lidos, v3.lidos, v1.lidos], [260, 260, 260])
check('todo dia: termina no último dia do grupo', v7.fim, '2027-04-04')
check('três dias: termina na última leitura antes do fim do grupo', v3.fim, '2027-04-02')
check('um dia (domingo): termina no mesmo último dia', v1.fim, '2027-04-04')
check('mais dias na semana, menos em cada dia', [v7.maior, v3.maior, v1.maior], [3, 7, 20])
check('a divisão é por igual', [v7.maior - v7.menor <= 1, v3.maior - v3.menor <= 1, v1.maior - v1.menor <= 1], [true, true, true])
check('quem entra no meio termina junto', viver(nt, TODOS, { comeca: '2027-03-01' }).fim, '2027-04-04')
check('quem falta duas semanas termina junto', viver(nt, TODOS, { pula: x => x >= d(2027, 1, 10) && x < d(2027, 1, 24) }).fim, '2027-04-04')

// ── A leitura de hoje ──
const hoje = d(2027, 3, 1)
const p4 = groupPlanFor({ goal: curto, readSet: new Set(), weeklyDays: TODOS, today: hoje })
const p2 = groupPlanFor({ goal: curto, readSet: new Set(), weeklyDays: TRES, today: hoje })
check('quatro dias: dois capítulos por dia', [p4.todayKeys, p4.next], [['Rute:1-2'], [{ book: 'Rute', from: 3, to: 4 }]])
check('dois dias: quatro capítulos por dia', [p2.todayKeys, p2.next], [['Rute:1-4'], [{ book: 'Jonas', from: 1, to: 4 }]])
const cruza = groupPlanFor({ goal: { ...curto, endKey: '2027-03-03' }, readSet: new Set(['Rute:1', 'Rute:2']), weeklyDays: TODOS, today: d(2027, 3, 2) })
check('um dia pode passar de um livro para outro', groupPlanFor({ goal: { ...curto, endKey: '2027-03-03' }, readSet: new Set(['Rute:1', 'Rute:2', 'Rute:3']), weeklyDays: TODOS, today: d(2027, 3, 2) }).todayKeys, ['Rute:4-4', 'Jonas:1-2'])
check('…e cada livro diz onde começa o dia', Object.fromEntries(Object.entries(cruza.cuts).map(([b, s]) => [b, [...s].sort()])), { Rute: [3], Jonas: [1, 2] })
const parcial = groupPlanFor({ goal: curto, readSet: new Set(['Rute:1']), weeklyDays: TODOS, today: hoje, readingDone: true })
check('parou antes: hoje está feito e o que falta vai para os próximos dias', [parcial.daily.today.finished, parcial.todayKeys, parcial.daily.days.filter(x => x.count).map(x => x.count)], [true, ['Rute:2-4'], [3, 2, 2]])
check('no último dia, o que falta continua sendo de hoje', groupPlanFor({ goal: curto, readSet: new Set(['Rute:1']), weeklyDays: TODOS, today: d(2027, 3, 4), readingDone: true }).todayKeys, ['Rute:2-4', 'Jonas:1-4'])
check('antes do início, depois do fim e com tudo lido: sem plano do grupo', [
  groupPlanFor({ goal: curto, readSet: new Set(), weeklyDays: TODOS, today: d(2027, 2, 20) }),
  groupPlanFor({ goal: curto, readSet: new Set(), weeklyDays: TODOS, today: d(2027, 3, 5) }),
  groupPlanFor({ goal: curto, readSet: new Set(['Rute', 'Jonas'].flatMap(b => [1, 2, 3, 4].map(c => `${b}:${c}`))), weeklyDays: TODOS, today: hoje }),
], [null, null, null])
check('o Desafio faz a mesma conta', groupDailyPlan({ goal: curto, completedSet: new Set(['Rute:1']), chapterCounts: { Rute: 4, Jonas: 4 }, weeklyDays: TODOS, today: hoje, doneAtDayStart: 0, todayClosed: true }).days.map(x => x.count), parcial.daily.days.map(x => x.count))

// ── O plano do app monta exatamente a parte do grupo ──
function montar(goal, readSet, weeklyDays, today, planBase = readSet) {
  const plano = groupPlanFor({ goal, readSet: planBase, weeklyDays, today })
  const order = { mode: 'custom', customOrder: goal.books, position: null, readingOrder: 'ot_first', groupKeys: plano.todayKeys, readingOnly: true }
  const { blocks, sessionsByBlock } = deriveProgress(readSet, 'standard', 'ot_first', 20, null, planBase, plano.cuts)
  const queue = { ...planQueue('fixed', 'custom', goal.books, null, 'ot_first'), readingOnly: true }
  return { plano, blocks, sessionsByBlock, queue, active: resolveActivePlanSessions(null, [], readSet, blocks, sessionsByBlock, 'standard', null, [], 20, order) }
}
const titulos = m => orderedPlanSessions({ ...m, ...m.queue }).filter(e => e.session.type !== 'reflection').map(e => `${e.session.book} ${e.session.chStart}-${e.session.chEnd}`)
const m4 = montar(curto, new Set(), TODOS, hoje)
check('quatro dias: as sessões são os dias do grupo', titulos(m4), ['Rute 1-2', 'Rute 3-4', 'Jonas 1-2', 'Jonas 3-4'])
check('dois dias: idem, maiores', titulos(montar(curto, new Set(), TRES, hoje)), ['Rute 1-4', 'Jonas 1-4'])
const andou = montar(curto, new Set(['Rute:1']), TODOS, hoje, new Set())
check('lendo hoje, a parte de hoje não muda', [andou.active.todayKeys, andou.active.current.session.chStart, andou.active.current.session.chEnd], [['Rute:1-2'], 1, 2])
const fim = new Set(['Rute:1', 'Rute:2', 'Rute:3', 'Rute:4'])
const comReflexao = montar(curto, fim, TODOS, d(2027, 3, 3))
check('a reflexão do livro por fazer não segura a leitura do grupo', [comReflexao.active.current.session.book, comReflexao.active.current.session.type !== 'reflection'], ['Jonas', true])
check('…e fora do grupo segura, como sempre', findPlanSession({ ...comReflexao, ...comReflexao.queue, readingOnly: false }).session.type, 'reflection')
const ordenadas = orderedPlanSessions({ ...comReflexao, ...comReflexao.queue })
check('terminou o livro hoje: a reflexão do livro junta com a do dia', mergedBookReflection({ current: bookFinishedToday(ordenadas, ['Rute:3', 'Rute:4']), planKind: 'fixed', todaysSteps: ['reading', 'reflection'], todayRoutine: {} })?.book, 'Rute')
check('terminou outro dia: não junta', [bookFinishedToday(ordenadas, ['Jonas:1']), bookFinishedToday(ordenadas, [])], [null, null])

// ── O dia fecha com todos os trechos lidos ──
const keys = ['Rute:4-4', 'Jonas:1-2']
check('os dois livros de hoje contam como leitura de hoje', [closesToday({ book: 'Rute', chStart: 4, chEnd: 4 }, null, keys), closesToday({ book: 'Jonas', chStart: 1, chEnd: 2 }, null, keys), closesToday({ book: 'Jonas', chStart: 3, chEnd: 4 }, null, keys)], [true, true, false])

// ── A data é a do grupo, e o tempo sai dela ──
const minutos = weeklyDays => planPace({ cap: 20, completedSet: new Set(), from: d(2027, 1, 4), groupGoal: nt, weeklyDays }).average
check('mais dias, menos minutos por dia', minutos(TODOS) < minutos(TRES) && minutos(TRES) < minutos(UM), true)
check('os minutos somam a mesma leitura', Math.abs(minutos(TODOS) * 91 - minutos(TRES) * 39) < 91, true)
const data = weeklyDays => planFinish({ completedSet: new Set(), readingMinutesPerDay: 20, weeklyDays, from: d(2027, 1, 4), groupGoal: nt }).finishDayLabel
check('mudar os dias não muda a data', [data(TODOS), data(TRES), data(UM)], Array(3).fill('4 de abril de 2027'))
check('…nem o tempo escolhido antes', computeProjection({ completedSet: new Set(), readingMinutesPerDay: 90, weeklyDays: TODOS, from: d(2027, 1, 4), groupGoal: nt, lang: 'en' }).finishDayLabel, 'April 4, 2027')
check('sozinho, mudar os dias continua mudando a data', planFinish({ completedSet: new Set(), readingMinutesPerDay: 20, weeklyDays: TODOS, from: d(2027, 1, 4) }).finishDayLabel === planFinish({ completedSet: new Set(), readingMinutesPerDay: 20, weeklyDays: TRES, from: d(2027, 1, 4) }).finishDayLabel, false)
check('a data do grupo já passou: sem conta do grupo', groupDayPace({ goal: nt, weeklyDays: TODOS, completedSet: new Set(), today: d(2027, 4, 5) }), null)
check('Meu plano: a data do grupo e "Mudar os dias"', (({ value, sub, action }) => [value, sub, action.label])(minhaLeituraRows({ minutes: 12, average: 12, finishLabel: '4 de abril de 2027', withGroup: true })[0]), ['12 min por dia, em média', 'O grupo termina em 4 de abril de 2027', 'Mudar os dias'])

// ── Todos começam juntos ──
check('antes do dia combinado, espera', [groupGoalWaits(nt, '2027-01-03'), groupGoalWaits(nt, '2027-01-04'), groupGoalWaits(null, '2027-01-04')], [true, false, false])
check('esperando, a ordem do Perfil é a da pessoa', [profileReadingOrder({ hasPremium: true, groupReading: { groupId: 'g', waiting: true }, orderMode: 'canonical' }).picker, profileReadingOrder({ hasPremium: true, groupReading: { groupId: 'g' }, orderMode: 'canonical' }).picker], [true, false])

// ── Ligado no app ──
const app = src('src/App.jsx')
check('App: o plano usa os dias do grupo', app.includes('planBase, groupPlan?.cuts ?? null)') && app.includes('groupKeys: groupPlan?.todayKeys ?? null'), true)
check('App: antes do início, guarda a escolha sem mexer no plano', /if \(groupGoalWaits\(goal, todayKey\)\) \{[\s\S]{0,300}waiting: true/.test(app), true)
check('App: no dia, o plano passa a ser o do grupo', app.includes('groupGoalWaits(groupReadingGoal, todayKey) === !!groupReading.waiting'), true)
for (const tela of ['AjustarPlanoScreen', 'SeuPlanoScreen', 'MeuPlanoScreen', 'ReadingOrganizeScreen', 'TempoLeituraScreen', 'MetricsScreen']) check(`${tela} mostra a data do grupo`, src(`src/screens/${tela}.jsx`).includes('session.groupPlanGoal'), true)
check('Tempo de leitura: salvar não apaga o tempo que a pessoa tinha', src('src/screens/TempoLeituraScreen.jsx').includes('minutes: groupGoal ? null : minutes') && app.includes('if (minutes != null) {'), true)
const leitor = src('src/screens/ReadingBlockView.jsx')
check('leitor: segue para o livro seguinte da parte de hoje', leitor.includes('onClick={goToNextPart}') && src('src/screens/JourneyScreen.jsx').includes('onOpenTodayPart={onOpenTodayPart}'), true)
check('não oferece mais "Usar N min"', src('src/components/LeituraEmGrupo.jsx').includes('useMinutes'), false)
const pt = Object.keys(STRINGS.pt.groupGoal), en = Object.keys(STRINGS.en.groupGoal)
check('os mesmos textos nos dois idiomas', [pt.filter(k => !en.includes(k)), en.filter(k => !pt.includes(k))], [[], []])

check('mãos-livres: vários textos no dia têm tempo (sem ele a leitura era pulada)', app.includes('minutes: i ? 0 : session.todayReadingMinutes'), true)
check('com o grupo não se escolhe outro ponto de partida', src('src/screens/ReadingOrganizeScreen.jsx').includes("{!inGroup && <button style={styles.linkBtn} onClick={() => setPickerOpen(true)}"), true)

if (failed) { console.log(`\n${failed} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
