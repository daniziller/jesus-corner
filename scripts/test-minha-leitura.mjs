// Testa o cartão "Minha leitura" (src/plan/minhaLeituraMath.js): a meta, o
// ritmo e a leitura de hoje, cada linha com a sua ação. Roda com `node`.
import { minhaLeituraRows, todayReadingState } from '../src/plan/minhaLeituraMath.js'
import { makeGoal, withTodayTime, withTodaySkipped } from '../src/plan/readingGoalMath.js'

let failures = 0
function check(label, actual, expected) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`OK  ${label}`)
  else { failures++; console.error(`FALHOU  ${label}\n   esperado ${e}\n   veio     ${a}`) }
}
const TODOS = Array(7).fill(true)
const UTEIS = [true, true, true, true, true, false, false]
const HOJE = new Date(2026, 11, 15, 10, 30) // terça
const SABADO = new Date(2026, 11, 19, 10, 30)
const goal = makeGoal({ preset: 'm6', days: 183, from: HOJE })
const pace = { average: 37, longest: 49 }

// ── Como está a leitura de hoje ──
check('com meta', todayReadingState({ goal, weeklyDays: TODOS, dayEntry: {}, from: HOJE }), 'goal')
check('sem meta', todayReadingState({ goal: null, weeklyDays: TODOS, dayEntry: {}, from: HOJE }), 'plan')
check('feita', todayReadingState({ goal, weeklyDays: TODOS, dayEntry: { reading: true }, from: HOJE }), 'done')
check('trecho trocado só hoje', todayReadingState({ goal: withTodayTime(goal, { minutes: 20, restore: 49, from: HOJE }), weeklyDays: TODOS, from: HOJE }), 'changed')
check('hoje não vou ler', todayReadingState({ goal: withTodaySkipped(goal, HOJE), weeklyDays: TODOS, from: HOJE }), 'skipped')
check('férias', todayReadingState({ goal: makeGoal({ preset: 'm6', days: 183, from: HOJE, pauses: [{ startKey: '2026-12-14', endKey: '2026-12-20' }] }), weeklyDays: TODOS, from: HOJE }), 'paused')
check('dia sem leitura', todayReadingState({ goal, weeklyDays: UTEIS, from: SABADO }), 'rest')
check('a troca de ontem não vale hoje', todayReadingState({ goal: withTodayTime(goal, { minutes: 20, restore: 49, from: new Date(2026, 11, 14) }), weeklyDays: TODOS, from: HOJE }), 'goal')

// ── As linhas ──
const linhas = minhaLeituraRows({ goal, statusText: 'Você está em dia com a meta.', pace, weeklyDays: TODOS, todayTitle: 'Gênesis 12–18', todayMinutes: 34, state: 'goal', from: HOJE })
check('três linhas, na ordem da conta', linhas.map(r => r.key), ['goal', 'pace', 'today'])
check('meta: a data e a situação', [linhas[0].value, linhas[0].sub], ['Bíblia inteira até 15 de junho de 2027', 'Você está em dia com a meta.'])
check('ritmo: a média e os dias', [linhas[1].value, linhas[1].sub], ['Cerca de 37 min por dia', 'todos os dias · sem pausas'])
check('hoje: o trecho e o tempo', [linhas[2].value, linhas[2].sub], ['Gênesis 12–18 · 34 min', 'O que a meta pede hoje'])
check('uma ação por linha, com um nome só', linhas.map(r => [r.action.id, r.action.label]), [['goal', 'Mudar a meta'], ['goalDays', 'Dias e pausas'], ['todayTime', 'Mudar só hoje']])

const por = estado => minhaLeituraRows({ goal: estado.goal ?? goal, pace, weeklyDays: TODOS, todayTitle: 'Gênesis 12–16', todayMinutes: 21, from: HOJE, ...estado }).find(r => r.key === 'today')
check('trocado: diz que foi só hoje', por({ state: 'changed' }).sub, 'Você mudou só hoje')
check('pulado: sem trecho, e dá para voltar atrás', [por({ state: 'skipped' }).value, por({ state: 'skipped' }).action?.id], ['Hoje você não lê', 'todayTime'])
check('feita: sem ação', [por({ state: 'done' }).value, por({ state: 'done' }).action], ['Leitura feita · 21 min', null])
check('dia sem leitura: sem ação', [por({ state: 'rest' }).value, por({ state: 'rest' }).action], ['Hoje não é dia de leitura', null])
const ferias = makeGoal({ preset: 'm6', days: 183, from: HOJE, pauses: [{ startKey: '2026-12-14', endKey: '2026-12-20' }] })
check('férias: diz até quando', [por({ state: 'paused', goal: ferias }).value, por({ state: 'paused', goal: ferias }).sub], ['Leitura em pausa', 'Volta depois de 20 de dezembro de 2026'])
check('ritmo conta as pausas', minhaLeituraRows({ goal: ferias, pace, weeklyDays: UTEIS, state: 'paused', from: HOJE })[1].sub, '5 dias por semana · 1 pausa')
check('"hoje não vou ler" não entra na conta das pausas', minhaLeituraRows({ goal: withTodaySkipped(goal, HOJE), pace, weeklyDays: TODOS, state: 'skipped', from: HOJE })[1].sub, 'todos os dias · sem pausas')
check('plano em "minha ordem"', minhaLeituraRows({ goal, pace, weeklyDays: TODOS, books: ['Rute'], state: 'goal', from: HOJE })[0].value, 'Seu plano até 15 de junho de 2027')

// Sem meta (Premium com minutos escolhidos no Ajustar).
const semMeta = minhaLeituraRows({ goal: null, pace: { average: 12, longest: 15 }, finishLabel: 'março de 2029', weeklyDays: UTEIS, todayTitle: 'Gênesis 12', todayMinutes: 9, state: 'plan', canAdjust: true, from: HOJE })
check('sem meta: convida a escolher uma', [semMeta[0].value, semMeta[0].sub, semMeta[0].action.label], ['Sem data marcada', 'No ritmo de hoje, termina em março de 2029', 'Escolher uma meta'])
check('sem meta: o ritmo muda no Ajustar', [semMeta[1].value, semMeta[1].sub, semMeta[1].action.id], ['Cerca de 12 min por dia', '5 dias por semana', 'adjust'])
check('sem meta: hoje sem "mudar só hoje"', [semMeta[2].value, semMeta[2].action], ['Gênesis 12 · 9 min', null])
check('sem meta no grátis: o ritmo não tem ação', minhaLeituraRows({ goal: null, pace, weeklyDays: TODOS, state: 'plan', todayTitle: 'x', from: HOJE })[1].action, null)
check('em inglês', minhaLeituraRows({ goal, pace, weeklyDays: TODOS, todayTitle: 'Genesis 12–18', todayMinutes: 34, state: 'goal', lang: 'en', from: HOJE }).map(r => r.action.label), ['Change goal', 'Days and breaks', 'Change today only'])

if (failures) { console.error(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes de Minha leitura passaram.')
