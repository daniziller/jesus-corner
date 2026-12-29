// "O que ler em cada dia" no Desafio do grupo: a meta do grupo repartida
// pelos dias de leitura da pessoa (os do plano, ou os que ela escolheu para
// a leitura do grupo quando mantém separado), a partir do que falta a ela.
import { readFileSync } from 'node:fs'
import { groupDailyPlan, groupDayRangesText, groupDayLabel, groupDailySummary } from '../src/groups/groupGoalMath.js'
import { STRINGS } from '../src/i18n/translations.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${label}`)
  if (!ok) { falhas++; console.log('   esperado:', JSON.stringify(expected), '\n   veio:    ', JSON.stringify(actual)) }
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// 2026-12-21 é segunda-feira. Meta: Rute (4) + Jonas (4), de 21 a 27/12.
const contagem = { Rute: 4, Jonas: 4 }
const meta = { scope: 'books', books: ['Rute', 'Jonas'], startKey: '2026-12-21', endKey: '2026-12-27' }
const dia = (d, h = 12) => new Date(2026, 11, d, h)
const TODO_DIA = [true, true, true, true, true, true, true]
const SEG_QUA_SEX = [true, false, true, false, true, false, false]
const plano = (extra = {}) => groupDailyPlan({ goal: meta, completedSet: new Set(), chapterCounts: contagem, weeklyDays: TODO_DIA, today: dia(21), ...extra })
const linhas = p => p.days.map(d => `${d.dateKey.slice(8)}:${groupDayRangesText(d.ranges)}`)

check('todo dia: 8 capítulos em 7 dias', linhas(plano()), ['21:Rute 1–2', '22:Rute 3', '23:Rute 4', '24:Jonas 1', '25:Jonas 2', '26:Jonas 3', '27:Jonas 4'])
check('seg, qua e sex: só esses dias, com tudo dentro', linhas(plano({ weeklyDays: SEG_QUA_SEX })), ['21:Rute 1–3', '23:Rute 4, Jonas 1–2', '25:Jonas 3–4'])
check('…e o resumo conta os dias de leitura', (({ remaining, readingDays, status }) => ({ remaining, readingDays, status }))(plano({ weeklyDays: SEG_QUA_SEX })), { remaining: 8, readingDays: 3, status: 'running' })
check('a soma dos dias é exatamente o que falta', plano({ weeklyDays: SEG_QUA_SEX }).days.reduce((n, d) => n + d.count, 0), 8)

// O que falta PARA A PESSOA: pula o que ela já leu e reparte o resto.
const lidos = new Set(['Rute:1', 'Rute:2', 'Jonas:1'])
check('já leu parte: só o que falta, pulando o lido', linhas(plano({ completedSet: lidos, weeklyDays: SEG_QUA_SEX })), ['21:Rute 3–4', '23:Jonas 2–3', '25:Jonas 4'])
check('atrasada no meio da meta: reparte pelos dias que restam', linhas(plano({ today: dia(25), weeklyDays: SEG_QUA_SEX })), ['25:Rute 1–4, Jonas 1–4'])
check('hoje não é dia de leitura: começa no próximo', linhas(plano({ today: dia(22), weeklyDays: SEG_QUA_SEX })), ['23:Rute 1–4', '25:Jonas 1–4'])
check('…e "hoje" não aparece como dia de leitura', plano({ today: dia(22), weeklyDays: SEG_QUA_SEX }).today.isReadingDay, false)

// A parte de hoje não muda enquanto a pessoa lê.
const leuUm = new Set(['Rute:1'])
check('leu 1 dos 2 de hoje: falta 1 hoje, o resto igual', linhas(plano({ completedSet: leuUm, doneAtDayStart: 0 })), ['21:Rute 2', '22:Rute 3', '23:Rute 4', '24:Jonas 1', '25:Jonas 2', '26:Jonas 3', '27:Jonas 4'])
const leuDois = new Set(['Rute:1', 'Rute:2'])
const feito = plano({ completedSet: leuDois, doneAtDayStart: 0 })
check('leu a parte de hoje: hoje fica feito, sem ganhar mais', [feito.today.finished, feito.days[0].isToday, feito.days[0].count, linhas(feito)[1]], [true, true, 0, '22:Rute 3'])
check('leu além de hoje: os outros dias ficam mais leves (4 capítulos espalhados em 6 dias)', linhas(plano({ completedSet: new Set(['Rute:1', 'Rute:2', 'Rute:3', 'Rute:4']), doneAtDayStart: 0 })).slice(1), ['22:Jonas 1', '23:Jonas 2', '25:Jonas 3', '26:Jonas 4'])
check('último dia: tudo o que falta é de hoje', linhas(plano({ today: dia(27), completedSet: leuUm, doneAtDayStart: 0 })), ['27:Rute 2–4, Jonas 1–4'])

// Bordas.
check('antes de começar: a conta parte do primeiro dia da meta', (p => [p.status, p.days[0].dateKey, p.today.isReadingDay])(plano({ today: dia(15) })), ['upcoming', '2026-12-21', false])
check('depois do fim: encerrada, sem dias', (p => [p.status, p.remaining, p.days.length])(plano({ today: dia(28) })), ['ended', 8, 0])
check('leu tudo: concluída', plano({ completedSet: new Set(['Rute:1', 'Rute:2', 'Rute:3', 'Rute:4', 'Jonas:1', 'Jonas:2', 'Jonas:3', 'Jonas:4']) }).status, 'done')
check('dia marcado que não cai mais até o fim: vale todo dia', (p => [p.everyDayFallback, p.readingDays])(plano({ today: dia(26), weeklyDays: [true, false, false, false, false, false, false] })), [true, 2])
check('sem dias marcados: todo dia', plano({ weeklyDays: [false, false, false, false, false, false, false] }).readingDays, 7)
check('mais dias do que capítulos: um por dia, sem dia vazio', (p => [p.days.length, p.days.every(d => d.count === 1)])(groupDailyPlan({ goal: { ...meta, endKey: '2027-01-31' }, completedSet: new Set(), chapterCounts: contagem, weeklyDays: TODO_DIA, today: dia(21) })), [8, true])
check('virada do dia: 23h59 de domingo ainda é domingo', plano({ today: new Date(2026, 11, 27, 23, 59) }).days.map(d => d.dateKey), ['2026-12-27'])
check('sem meta válida: nada', [groupDailyPlan({ goal: null, completedSet: new Set(), chapterCounts: contagem }), groupDailyPlan({ goal: meta, completedSet: new Set(), chapterCounts: {} })], [null, null])

// Textos montados.
check('rótulos dos dias (pt)', [groupDayLabel('2026-12-21', 'pt', dia(21)), groupDayLabel('2026-12-22', 'pt', dia(21))], ['Hoje', 'Amanhã'])
check('rótulos dos dias (en)', [groupDayLabel('2026-12-21', 'en', dia(21)), groupDayLabel('2026-12-22', 'en', dia(21)), groupDayLabel('2026-12-25', 'en', dia(21))], ['Today', 'Tomorrow', 'Fri, Dec 25'])
check('trechos em inglês', groupDayRangesText([{ book: 'Rute', from: 4, to: 4 }, { book: 'Jonas', from: 1, to: 2 }], 'en'), 'Ruth 4, Jonah 1–2')
check('resumo (pt)', groupDailySummary(plano({ weeklyDays: SEG_QUA_SEX }), 'pt'), 'Faltam 8 capítulos em 3 dias de leitura, até 27 de dezembro de 2026: 2 a 3 capítulos por dia de leitura.')
check('resumo (en)', groupDailySummary(plano({ weeklyDays: SEG_QUA_SEX }), 'en'), '8 chapters left over 3 reading days, by December 27, 2026: 2 to 3 chapters per reading day.')
check('resumo da meta encerrada', groupDailySummary(plano({ today: dia(28) }), 'pt'), 'O desafio terminou em 27 de dezembro de 2026. Ainda faltam 8 capítulos para você.')

// Estrutura.
const cartao = ler('src/components/comunidade/GrupoLeituraPorDia.jsx')
check('quem lê com o grupo usa os dias do plano; separado escolhe', cartao.includes('readingWithThisGroup ? fallbackDays : (ownDays ?? fallbackDays)'), true)
check('não deixa desmarcar o último dia', cartao.includes('if (!next.some(Boolean)) return'), true)
check('o cartão está no Desafio do grupo', ler('src/components/comunidade/GrupoMeta.jsx').includes('<GrupoLeituraPorDia'), true)
check('a Comunidade recebe o progresso do grupo (não a marcação pessoal) e os dias de leitura', ler('src/App.jsx').includes('groupGoalProgress={groupGoalProgress} onMarkGroupReading={markGroupDayRead} onUnmarkGroupReading={unmarkGroupDayRead} readingDays={stepDays?.reading ?? weeklyDays}'), true)
const guarda = ler('src/groups/groupReadingAskStore.js')
check('os dias escolhidos ficam no aparelho', guarda.includes('jc:groupReadingDays') && !guarda.includes('supabase'), true)
for (const lang of ['pt', 'en']) {
  check(`textos (${lang})`, ['dailyTitle', 'dailyPlanDays', 'dailyChooseDays', 'readingDaysOne', 'readingDaysMany', 'dailySummary', 'dailySummarySlow', 'dailyEnded', 'dailyAllDays', 'dailyToday', 'dailyTomorrow', 'dailyTodayDone', 'dailyRead', 'dailyMore'].filter(k => !STRINGS[lang].groupGoal[k]), [])
}

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
