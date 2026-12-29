// O que o Resumo da semana conta: notas de todo tipo, o que foi lido de fato
// e a meta sem dizer que faltou dia quando ela foi batida.
// node scripts/test-resumo-da-semana-conta.mjs
import { readFileSync } from 'node:fs'
import { collectWeekNotes, reflectionAnswers, brazilDayOf } from '../src/recap/weekNotesMath.js'
import { chaptersReadBetween } from '../src/metrics/metricsSummary.js'
import { weekGoalView } from '../src/recap/weeklySummaryMath.js'
import { recentWeeksMet } from '../src/gamification/weeksMath.js'
import { tr } from '../src/i18n/tr.js'

const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) console.log('   esperado:', JSON.stringify(expected), '\n   veio:    ', JSON.stringify(actual))
}

// ── Notas da semana de 21 a 27/12 ──
const row = {
  notes: {
    'reflection:2026-12-22': { text: 'O que Deus falou com você hoje?\nQue eu posso descansar.\n\nO que muda amanhã?\nAcordar mais cedo.', updatedAt: '2026-12-22T12:00:00Z' },
    'Rute:reflection': { text: 'O que o livro ensina?\nLealdade.', updatedAt: '2026-12-23T12:00:00Z' },
    'Rute:1-2': { text: 'Noemi volta.', updatedAt: '2026-12-21T12:00:00Z' },
    'recap:2026-11': { text: 'Retrospectiva', updatedAt: '2026-12-22T12:00:00Z' },
    'application:2026-12-22': { text: 'Ligar para minha mãe', fulfilled: true },
    'reflection:2026-12-10': { text: 'Outra semana', updatedAt: '2026-12-10T12:00:00Z' },
  },
  highlights: [
    { id: 'h1', kind: 'note', book: 'Salmos', chapter: 23, verses: [4, 6], text: 'Não estou só', createdAt: '2026-12-24T12:00:00Z' },
    { id: 'h2', book: 'Salmos', chapter: 1, verses: [1], createdAt: '2026-12-24T12:00:00Z' },
    // Domingo, 23h no Brasil: já é segunda em UTC, mas é desta semana.
    { id: 'h3', kind: 'note', book: 'João', chapter: 3, verses: [16], text: 'Noite de domingo', createdAt: '2026-12-28T02:00:00Z' },
  ],
  sermon_notes: [{ id: 's1', title: 'Culto de Natal', preacher: 'Pr. Exemplo', createdAt: '2026-12-25T12:00:00Z', updatedAt: '2026-12-25T12:00:00Z', notes: 'Segredo do pastor', blocks: [{ type: 'text', text: 'Segredo do pastor' }], personalNotes: 'Segredo do pastor', body: 'Segredo do pastor' }],
  ai_studies: [{ sessions: [{ completedAt: '2026-12-26T12:00:00Z', answer: 'A fé espera.', book: 'Hebreus', chStart: 11, chEnd: 11 }, { completedAt: '2026-12-26T12:00:00Z', answer: ' ' }] }],
}
const semana = collectWeekNotes(row, '2026-12-21', '2026-12-27', 'pt')
check('conta notas da leitura e de versículo, reflexões, pregação e resposta de estudo', semana.notesTotal, 7)
check('a noite de domingo é da semana que termina', [brazilDayOf('2026-12-28T02:00:00Z'), semana.noteQuotes[0].text], ['2026-12-27', 'Noite de domingo'])
check('o texto da pregação não sai do banco', JSON.stringify(semana).includes('Segredo') || JSON.stringify(semana).includes('Exemplo'), false)
check('da reflexão vão só as respostas', [reflectionAnswers(row.notes['reflection:2026-12-22'].text), /\?/.test(semana.notesText)], ['Que eu posso descansar.\nAcordar mais cedo.', false])
check('fim de livro e estudo entram no texto, com a referência', ['Encerrou Rute com esta reflexão: "Lealdade."', 'Resposta de um estudo sobre Hebreus 11: "A fé espera."', 'Anotou em Salmos 23:4, 6: "Não estou só"', 'Leu Rute 1–2: "Noemi volta."'].map(l => semana.notesText.replace(/1[-–a ]+2/, '1–2').includes(l)), [true, true, true, true])
check('a frase do dia, à parte', [semana.application?.text, semana.applicationsFulfilledCount, semana.applicationsTotalCount], ['Ligar para minha mãe', 1, 1])
check('conta vazia não quebra', collectWeekNotes({}, '2026-12-21', '2026-12-27').notesTotal, 0)

// ── Capítulos lidos de fato ──
const lidos = chaptersReadBetween({
  chapterReadRows: [
    { book: 'Marcos', capitulo: 1, read_at: '2026-12-22T12:00:00Z', origem: 'sessao' },
    { book: 'Gênesis', capitulo: 1, read_at: '2026-12-22T12:00:00Z', origem: 'manual' },
    { book: 'Tito', capitulo: 1, read_at: '2026-12-10T12:00:00Z', origem: 'sessao' },
  ],
  // Marcos 1 também está no plano do dia (não conta duas vezes); Marcos 2 é
  // releitura: não tem linha nova em chapters_read.
  dailyRoutine: { '2026-12-22': { reading: true, planRead: ['Marcos:1', 'Marcos:2'] }, '2026-12-10': { planRead: ['Tito:2'] } },
  sinceDate: '2026-12-21', untilDate: '2026-12-27', dayOf: brazilDayOf,
})
check('releitura conta, marcação à mão não, sem repetir', lidos.map(c => `${c.book} ${c.capitulo}`).sort(), ['Marcos 1', 'Marcos 2'])

// ── A meta é de quantos dias ──
const seg = [true, true, true, true, true, false, false]
const trocou = weekGoalView({ daysMet: [true, true, false, true, true, true, false], weeklyDays: seg, daysGoalTotal: 5 }, null)
check('trocou a quarta pelo sábado: meta batida, nada faltou', [trocou.goalMet, trocou.missing, trocou.count, trocou.extra], [true, 0, 5, [5]])
check('as casinhas continuam nos dias marcados', trocou.marked.map(d => d.done), [true, true, false, true, true])
const faltou = weekGoalView({ daysMet: [true, true, false, true, true, false, false], weeklyDays: seg, daysGoalTotal: 5 }, null)
check('faltou um dia: diz qual', [faltou.goalMet, faltou.missing, faltou.missedDay], [false, 1, 2])
const mudou = weekGoalView({ daysMet: [true, true, false, false, false, false, false], weeklyDays: [true, true, false, false, false, false, false], daysGoalTotal: 2 }, Array(7).fill(true))
check('valem os dias da semana do resumo, não os de hoje', [mudou.goalMet, mudou.marked.length], [true, 2])
check('resumo antigo, sem os dias: usa os de hoje', weekGoalView({ daysMet: [true, false, false, false, false, false, false] }, [true, true, false, false, false, false, false]).goal, 2)
check('o resumo guarda os dias', /weeklyDays[,:]/.test(src('api/send-weekly-digest.js')), true)

// ── Cada semana com a meta que valia nela ──
const dia = { prayer: true, reading: true, reflection: true }
const rotina = { '2026-12-07': dia, '2026-12-08': dia, '2026-12-14': dia, '2026-12-15': dia, '2026-12-16': dia, '2026-12-17': dia, '2026-12-18': dia }
const historia = [{ desde: '2026-12-07', dias: 2 }, { desde: '2026-12-14', dias: 5 }]
check('subir a meta não desfaz a semana que passou', recentWeeksMet(rotina, historia, 5, new Date(2026, 11, 20, 12)), { met: 2, of: 2 })
check('sem leitura nenhuma', recentWeeksMet({}, [], 5, new Date(2026, 11, 20, 12)), { met: 0, of: 0 })

for (const lang of ['pt', 'en']) check(`textos novos da meta (${lang})`, ['goalMissedOneDayLine', 'goalExtraLine'].every(k => tr(lang, `weeklySummary.${k}`) !== `weeklySummary.${k}`), true)

console.log(failures === 0 ? '\nTudo certo.' : `\n${failures} falha(s).`)
if (failures) process.exit(1)
