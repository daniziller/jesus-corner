// Testa o cartão "Minha leitura" (src/plan/minhaLeituraMath.js): o tempo de
// leitura por dia (com a previsão de término) e a leitura de hoje. Desde
// 2026-12-20 não há mais meta por data, "Dias e pausas" nem "Mudar só hoje".
// Roda com `node`.
import { minhaLeituraRows, todayReadingState } from '../src/plan/minhaLeituraMath.js'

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

// ── Como está a leitura de hoje ──
check('por fazer', todayReadingState({ weeklyDays: TODOS, dayEntry: {}, from: HOJE }), 'plan')
check('feita', todayReadingState({ weeklyDays: TODOS, dayEntry: { reading: true }, from: HOJE }), 'done')
check('dia sem leitura', todayReadingState({ weeklyDays: UTEIS, from: SABADO }), 'rest')

// ── As linhas ──
const linhas = minhaLeituraRows({ minutes: 20, finishLabel: '12 de março de 2029', todayTitle: 'Gênesis 12–14', todayMinutes: 18, state: 'plan' })
check('duas linhas: o tempo e hoje', linhas.map(r => r.key), ['time', 'today'])
check('tempo: os minutos por dia e a previsão', [linhas[0].label, linhas[0].value, linhas[0].sub], ['Tempo', '20 min por dia, em média', 'Nesse ritmo, você termina em 12 de março de 2029'])
check('tempo: com a média de verdade abaixo do escolhido, mostra a média e o máximo', minhaLeituraRows({ minutes: 30, average: 24, lang: 'pt' })[0].value, '24 min por dia, em média · até 30 min')
check('tempo: média igual ao escolhido, só o tempo', minhaLeituraRows({ minutes: 30, average: 30, lang: 'pt' })[0].value, '30 min por dia, em média')
check('tempo: a única ação é mudar o tempo', linhas[0].action, { id: 'goal', label: 'Mudar o tempo' })
check('hoje: o trecho e os minutos, sem ação', [linhas[1].value, linhas[1].sub, linhas[1].action], ['Gênesis 12–14 · 18 min', 'A leitura de hoje', null])
check('nenhuma linha oferece "Mudar só hoje" nem "Dias e pausas"', linhas.map(r => r.action?.id).filter(id => id && id !== 'goal'), [])

const feita = minhaLeituraRows({ minutes: 20, finishLabel: '12 de março de 2029', todayTitle: 'Gênesis 12–14', todayMinutes: 18, state: 'done' })
check('leitura feita', feita[1].value, 'Leitura feita · 18 min')
const descanso = minhaLeituraRows({ minutes: 20, finishLabel: null, state: 'rest' })
check('dia sem leitura: sem previsão, a linha do tempo fica sem subtítulo', [descanso[0].sub, descanso[1].value], ['', 'Hoje não é dia de leitura'])
const en = minhaLeituraRows({ minutes: 30, finishLabel: 'March 12, 2029', todayTitle: 'Genesis 12–14', todayMinutes: 18, state: 'plan', lang: 'en' })
check('em inglês', [en[0].label, en[0].value, en[0].sub, en[0].action.label], ['Time', '30 min a day, on average', 'At this pace, you finish on March 12, 2029', 'Change time'])


// O tempo é uma média: quando o trecho de hoje foge 3 min ou mais (fim de
// Êxodo: 23 min com 30 por dia), o cartão explica; perto da média, não.
const fimDeLivro = minhaLeituraRows({ minutes: 30, todayTitle: 'Êxodo 38–40', todayMinutes: 23, state: 'goal', lang: 'pt' })
check('hoje bem abaixo da média: explica que o tempo varia', fimDeLivro[1].sub, 'O tempo de cada dia varia em volta da média: a leitura fecha no fim de um capítulo ou de um livro.')
check('hoje perto da média: sem aviso', minhaLeituraRows({ minutes: 30, todayTitle: 'Êxodo 33–36', todayMinutes: 29, state: 'goal', lang: 'pt' })[1].sub, '')
check('hoje acima da média, em inglês', minhaLeituraRows({ minutes: 30, todayTitle: 'Exodus 22–27', todayMinutes: 37, state: 'goal', lang: 'en' })[1].sub, "Each day's time varies around the average: reading ends at the end of a chapter or a book.")
check('mudou só hoje: sem aviso', minhaLeituraRows({ minutes: 30, todayTitle: 'Êxodo 38–40', todayMinutes: 15, state: 'changed', lang: 'pt' })[1].sub, '')
if (failures > 0) { console.error(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes de Minha leitura passaram.')
