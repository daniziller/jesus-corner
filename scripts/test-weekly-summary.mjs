// Bloco 13 do redesign — testa a parte pura de src/recap/weeklySummaryMath.js
// (I/O real — a leitura de user_data.weekly_summaries e o cron — verificado
// manualmente, não aqui).
// Roda com: node scripts/test-weekly-summary.mjs
import { weekRangeFor, daysMetForWeek, isBlankWeek, longestDayOf, chaptersRangeLabel, weekRangeLabel, weekShareCard } from '../src/recap/weeklySummaryMath.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) {
    console.error(`FALHOU: ${label} — esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}`)
    failures++
  } else {
    console.log(`OK: ${label} = ${JSON.stringify(actual)}`)
  }
}

// Segunda 25/ago a domingo 31/ago/2025.
const monday = new Date(2025, 7, 25)

check('weekRangeFor', weekRangeFor(monday), { weekKey: '2025-08-25', startKey: '2025-08-25', endKey: '2025-08-31' })

// Persona: meta de leitura batida seg/qua/sex, hoje é sexta (28/ago) — sáb/dom
// da mesma semana ainda não chegaram, não podem contar como "não cumprido"
// visualmente diferente de "ainda não chegou", mas a função só devolve met.
const dailyRoutine = {
  '2025-08-25': { reading: true }, // seg
  '2025-08-27': { reading: true }, // qua
  '2025-08-29': { reading: true }, // sex
}
const today = new Date(2025, 7, 29) // sexta
check('daysMetForWeek: seg/qua/sex batidos, sáb/dom ainda não chegaram', daysMetForWeek(dailyRoutine, monday, today), {
  days: [true, false, true, false, true, false, false],
  met: 3,
})

check('isBlankWeek: tudo zerado = semana em branco', isBlankWeek({ stepSeconds: { prayer: 0, reading: 0, reflection: 0 }, chaptersCount: 0, notesCount: 0 }), true)
check('isBlankWeek: só 1 capítulo já não é em branco', isBlankWeek({ stepSeconds: { prayer: 0, reading: 0, reflection: 0 }, chaptersCount: 1, notesCount: 0 }), false)
check('isBlankWeek: só uma nota já não é em branco', isBlankWeek({ stepSeconds: { prayer: 0, reading: 0, reflection: 0 }, chaptersCount: 0, notesCount: 1 }), false)
check('isBlankWeek: só tempo de oração já não é em branco', isBlankWeek({ stepSeconds: { prayer: 60, reading: 0, reflection: 0 }, chaptersCount: 0, notesCount: 0 }), false)

const dayTotals = { '2025-08-25': 1200, '2025-08-27': 1860, '2025-08-28': 900 }
check('longestDayOf: quarta (índice 2) é o maior', longestDayOf(dayTotals, monday), { dayIndex: 2, seconds: 1860 })
check('longestDayOf: sem nenhuma linha -> null', longestDayOf({}, monday), null)

const chapters = [{ book: 'Gênesis', capitulo: 38 }, { book: 'Gênesis', capitulo: 39 }, { book: 'Gênesis', capitulo: 41 }]
check('chaptersRangeLabel pt: um livro só, intervalo', chaptersRangeLabel(chapters, 'pt'), 'Gênesis 38 a 41')
check('chaptersRangeLabel en: um livro só, intervalo', chaptersRangeLabel(chapters, 'en'), 'Genesis 38 to 41')
check('chaptersRangeLabel: um capítulo só (sem "a")', chaptersRangeLabel([{ book: 'Rute', capitulo: 1 }], 'pt'), 'Rute 1')
check('chaptersRangeLabel: mais de um livro, lista os nomes', chaptersRangeLabel([{ book: 'Gênesis', capitulo: 1 }, { book: 'Êxodo', capitulo: 1 }], 'pt'), 'Gênesis, Êxodo')
check('chaptersRangeLabel: vazio', chaptersRangeLabel([], 'pt'), '')

check('weekRangeLabel pt: mesmo mês', weekRangeLabel('2025-08-25', '2025-08-31', 'pt'), '25 a 31 de agosto')
check('weekRangeLabel en: mesmo mês', weekRangeLabel('2025-08-25', '2025-08-31', 'en'), '25–31 August')
check('weekRangeLabel pt: vira o mês', weekRangeLabel('2025-12-29', '2026-01-04', 'pt'), '29 de dez. a 4 de jan.')


// Cartão de compartilhar a semana.
const Lw = (k, v) => ({ step_prayer: 'Oração', step_reading: 'Leitura', step_reflection: 'Reflexão', notesLabel: 'notas', notesLabelOne: 'nota', cardPrayedFor: 'pedidos orados', cardPrayedForOne: 'pedido orado', applicationsLabel: 'aplicações\ncumpridas', streakLine: `meta em ${v?.met} de ${v?.of}`, daysMetSuffix: 'dias cumpridos', cardWithGod: 'com Deus', chaptersLabel: 'capítulos', chaptersLabelOne: 'capítulo', pageTitle: 'Sua semana', cardReadLine: `Li ${v?.chapters}.` })[k]
const semana = { daysMet: [true, true, false, true, false, false, false], stepSeconds: { prayer: 300, reading: 1200, reflection: 420 }, chapters }
const marcados = [true, true, true, true, true, false, false]
const cartao = weekShareCard({ summary: semana, weeklyDays: marcados, chaptersLabel: 'Gênesis 38 a 41', theme: 'Sua semana foi sobre confiar em Deus na espera. Você leu muito.', rangeLabel: '25 a 31 de agosto', L: Lw })
check('cartão da semana: rótulo com o período', cartao.month, 'Sua semana · 25 a 31 de agosto')
check('cartão da semana: título é a primeira frase do tema', cartao.title, 'Sua semana foi sobre confiar em Deus na espera.')
check('cartão da semana: números (dias marcados, minutos, capítulos)', cartao.tiles.map(t => `${t.num}${t.unit ?? ''}`), ['3/5', '32min', '3'])
check('cartão da semana: os capítulos embaixo', cartao.next, ['Li Gênesis 38 a 41.'])
const semTema = weekShareCard({ summary: semana, weeklyDays: marcados, chaptersLabel: 'Gênesis 38 a 41', theme: null, rangeLabel: 'x', L: Lw })
check('cartão da semana sem resumo escrito: título com os capítulos', [semTema.title, semTema.next], ['Li Gênesis 38 a 41.', []])
const cheio = weekShareCard({ summary: { ...semana, notesCount: 4, prayer: { prayedForCount: 1 }, applicationsFulfilled: 2, applicationsTotal: 3, weeksMetStreak: { met: 3, of: 4 } }, weeklyDays: marcados, chaptersLabel: 'Gênesis 38 a 41', theme: null, rangeLabel: 'x', dayLabels: ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'], L: Lw })
check('cartão cheio: notas, pedido orado e aplicações (sem quebra de linha)', cheio.tiles.slice(3).map(t => `${t.num}${t.unit ?? ''} ${t.label}`), ['4 notas', '1 pedido orado', '2/3 aplicações cumpridas'])
check('cartão cheio: os 7 dias (feito, faltou, fora da meta)', cheio.days.state, ['done', 'done', 'missed', 'done', 'missed', 'off', 'off'])
check('cartão cheio: minutos de cada passo', cheio.steps.map(x => x.minutes), [5, 20, 7])
check('cartão cheio: sequência de semanas embaixo', cheio.next, ['meta em 3 de 4'])
check('sem as abreviações dos dias, sem a linha dos dias', cartao.days, null)
check('cartão da semana: nada de notas nem pedidos', JSON.stringify(cartao).includes('nota') || JSON.stringify(cartao).includes('pedido'), false)

if (failures > 0) {
  console.error(`\n${failures} teste(s) falharam.`)
  process.exit(1)
} else {
  console.log('\nTodos os testes de weeklySummaryMath passaram.')
}
