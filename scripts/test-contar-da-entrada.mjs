// Quem entra no grupo com o desafio de leitura já andando conta os dias a
// partir da entrada (a leitura toda, da entrada até a data final), em vez
// de já chegar "atrasada" — no cronograma dela e no painel do moderador.
import { readFileSync } from 'node:fs'
import { groupSchedule, groupScheduleLine, groupCountFrom, joinedDateKey, groupGoalExpected, groupGoalPanel } from '../src/groups/groupGoalMath.js'
import { STRINGS } from '../src/i18n/translations.js'
import { goalDateKey } from '../src/plan/readingGoalMath.js'

let failed = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) { failed++; console.log('   esperado:', JSON.stringify(expected), '\n   veio:    ', JSON.stringify(actual)) }
}
const ler = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const d = (y, m, day) => new Date(y, m - 1, day, 15)
const nada = new Set()

// Rute (4 capítulos), de 1 a 5 de março.
const rute = { scope: 'books', books: ['Rute'], startKey: '2027-03-01', endKey: '2027-03-05' }
const counts = { Rute: 4, Judas: 1 }
const key = date => (date ? goalDateKey(date) : null)

check('sem data de entrada conta do início', key(groupCountFrom(rute)), '2027-03-01')
check('entrou antes do início: conta do início', key(groupCountFrom(rute, '2027-02-10')), '2027-03-01')
check('entrou no meio: conta da entrada', key(groupCountFrom(rute, '2027-03-04')), '2027-03-04')
check('entrou depois do fim: não passa da data final', key(groupCountFrom(rute, '2027-04-01')), '2027-03-05')
check('data inválida: conta do início', key(groupCountFrom(rute, 'ontem')), '2027-03-01')
check('timestamp do banco vira dia do aparelho', joinedDateKey(d(2027, 3, 4).toISOString()), '2027-03-04')
check('sem timestamp, sem dia', [joinedDateKey(null), joinedDateKey('x')], [null, null])

const sem = groupSchedule({ goal: rute, completedSet: nada, chapterCounts: counts, today: d(2027, 3, 4) })
const com = groupSchedule({ goal: rute, completedSet: nada, chapterCounts: counts, today: d(2027, 3, 4), joinedKey: '2027-03-04' })
check('quem está desde o início e não leu: atrasada no dia 4', [sem.status, sem.expected], ['behind', 2])
check('quem entrou no dia 4: em dia, nada esperado ainda', [com.status, com.expected], ['onTrack', 0])
const depois = groupSchedule({ goal: rute, completedSet: nada, chapterCounts: counts, today: d(2027, 3, 5), joinedKey: '2027-03-04' })
check('no dia seguinte sem ler: a leitura toda dividida pelos 2 dias que ela tem', [depois.status, depois.totalDays, depois.expected, depois.daysBehind], ['behind', 2, 2, 1])
check('entrar antes do início não muda nada', groupSchedule({ goal: rute, completedSet: nada, chapterCounts: counts, today: d(2027, 3, 4), joinedKey: '2027-01-01' }), sem)
check('antes do início continua "upcoming"', groupSchedule({ goal: rute, completedSet: nada, chapterCounts: counts, today: d(2027, 2, 27), joinedKey: '2027-02-20' }).status, 'upcoming')
check('prazo passou: "ended" mesmo para quem entrou tarde', groupSchedule({ goal: rute, completedSet: nada, chapterCounts: counts, today: d(2027, 3, 9), joinedKey: '2027-03-05' }).status, 'ended')
check('entrou depois do fim: não quebra', groupSchedule({ goal: rute, completedSet: nada, chapterCounts: counts, today: d(2027, 4, 2), joinedKey: '2027-04-01' }).status, 'ended')
// Dias de leitura da pessoa: entra na quinta (4), lê só às sextas → 1 dia de leitura.
const sexta = [false, false, false, false, true, false, false]
check('com os dias de leitura dela: só a sexta que resta', groupSchedule({ goal: rute, completedSet: nada, chapterCounts: counts, weeklyDays: sexta, today: d(2027, 3, 5), joinedKey: '2027-03-04' }).totalDays, 1)

// Painel do moderador: o esperado é de cada um.
const goal = { scope: 'books', books: ['Rute', 'Judas'], startKey: '2026-12-01', endKey: '2026-12-10' }
const dia = n => new Date(2026, 11, n, 15)
check('painel: desde o início, no dia 6 espera 2', groupGoalExpected(goal, 5, dia(6)), 2)
check('painel: entrou no dia 6, nada esperado ainda', groupGoalExpected(goal, 5, dia(6), '2026-12-06'), 0)
check('painel: entrou no dia 6, no dia 8 espera 2 de 5 dias', groupGoalExpected(goal, 5, dia(8), '2026-12-06'), 2)
const painel = groupGoalPanel({ goal, chapterCounts: counts, today: dia(6), rows: [
  { userId: 'a', name: 'Ana', isMe: false, following: true, chaptersDone: 0 },
  { userId: 'b', name: 'Bia', isMe: false, following: true, chaptersDone: 0, joinedKey: '2026-12-06' },
  { userId: 'c', name: 'Caio', isMe: false, following: true, chaptersDone: 0, joinedKey: null },
] })
check('painel: quem chegou hoje não aparece atrasada', Object.fromEntries(painel.members.map(m => [m.userId, m.status])), { a: 'behind', b: 'onTrack', c: 'behind' })

// Estrutura: a data de entrada chega até as contas.
const app = ler('src/App.jsx')
check('App passa a entrada da pessoa ao cronograma', /groupSchedule\(\{[^\n]*joinedKey: joinedDateKey\(myGroups\.find/.test(app), true)
check('meus grupos trazem a data de entrada', /joined_at, reading_groups/.test(ler('src/groups/groupsStore.js')) && /joinedAt: row\.joined_at/.test(ler('src/groups/groupsStore.js')), true)
const store = ler('src/groups/groupGoalStore.js')
check('painel busca só quem entrou depois do início', /getLateJoinDates[\s\S]*\.gt\('joined_at'/.test(store), true)
for (const tela of ['src/screens/GroupReadingActivityScreen.jsx', 'src/screens/GroupAdminScreen.jsx']) {
  check(`${tela} usa os dados do painel com a entrada`, ler(tela).includes('getGroupGoalPanelData(groupId)'), true)
}

// Adiantar a leitura: pode, e o app diz quantos dias de leitura à frente.
// Semana de 10 capítulos em 5 dias (2 por dia), de 1 a 5 de março de 2027.
const cinco = { scope: 'books', books: ['Rute', 'Judas', 'Obadias', 'Jonas'], startKey: '2027-03-01', endKey: '2027-03-05' }
const c10 = { Rute: 4, Judas: 1, Obadias: 1, Jonas: 4 }
const lidos = n => new Set(['Rute:1', 'Rute:2', 'Rute:3', 'Rute:4', 'Judas:1', 'Obadias:1', 'Jonas:1', 'Jonas:2', 'Jonas:3'].slice(0, n))
const em = (n, dia, extra = {}) => groupSchedule({ goal: cinco, completedSet: lidos(n), chapterCounts: c10, today: d(2027, 3, dia), ...extra })
check('leu só a parte de hoje: em dia, não adiantada', [em(2, 1).status, em(2, 1).daysAhead], ['onTrack', 0])
check('leu hoje e amanhã: 1 dia adiantada', em(4, 1).daysAhead, 1)
check('leu três dias a mais: 3 dias adiantada', em(8, 1).daysAhead, 3)
check('no dia seguinte sem ler de novo: a folga diminui', em(8, 2).daysAhead, 2)
check('nada lido no primeiro dia: 0 dias', em(0, 1).daysAhead, 0)
check('atrasada não tem dias adiantados', em(0, 3).daysAhead, undefined)
check('adiantada com dias de leitura só seg/qua/sex', em(8, 1, { weeklyDays: [true, false, true, false, true, false, false] }).daysAhead, 1)
check('quem entrou depois também pode adiantar', em(6, 4, { joinedKey: '2027-03-04' }).daysAhead, 0)
check('texto: dias adiantada', groupScheduleLine(em(8, 1), 'pt'), 'Você está 3 dias de leitura à frente do grupo.')
check('texto no singular', groupScheduleLine(em(4, 1), 'pt'), 'Você está 1 dia de leitura à frente do grupo.')
check('texto em inglês', groupScheduleLine(em(8, 1), 'en'), "You're 3 days of reading ahead of the group.")
check('só capítulos a mais (menos de um dia): texto antigo', groupScheduleLine(em(3, 1), 'pt'), 'Você está à frente do grupo: 3 capítulos a mais.')
const card = ler('src/components/comunidade/GrupoLeituraPorDia.jsx')
check('o card mostra o aviso de adiantada para quem mantém separado', card.includes('data-adiantada') && card.includes('groupScheduleLine(ahead, lang)'), true)
check('o card deixa ler e marcar a próxima parte (adiantar)', card.includes("'marcar-adiantado'") && card.includes("'ler-adiantado'") && card.includes('data-pode-adiantar'), true)
for (const lang of ['pt', 'en']) check(`textos novos em ${lang}`, ['statusAheadDays', 'dailyAheadHint'].every(k => typeof STRINGS[lang].groupGoal[k] === 'string'), true)

if (failed) { console.log(`\n${failed} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
