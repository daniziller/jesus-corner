// "Marcar como lido" no Desafio para quem está relendo, e o desfazer; o estudo
// conta na leitura do grupo.  node scripts/test-marcar-no-desafio.mjs
import { readFileSync } from 'node:fs'
import { deskMark, deskUndo } from '../src/groups/groupDeskMath.js'

const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) console.log('   esperado:', JSON.stringify(expected), '\n   veio:    ', JSON.stringify(actual))
}

const day = '2026-12-29'
const lidos = new Set(['Marcos:1', 'Marcos:2'])
// O plano relê Marcos 1 e 2; Marcos 3 nunca foi lido.
const m = deskMark({ keys: ['Marcos:2', 'Marcos:3'], completedSet: lidos, reread: ['Marcos:1', 'Marcos:2'], day })
check('marca o que é releitura e o que é novo', m.mark, ['Marcos:2', 'Marcos:3'])
check('anota cada um no seu lugar', m.entry, { day, newly: ['Marcos:3'], reread: ['Marcos:2'], open: ['Marcos:2', 'Marcos:3'] })
check('desfazer: o novo sai da Bíblia, a releitura volta a ser pedida, o dia reabre', deskUndo({ keys: ['Marcos:2', 'Marcos:3'], entry: m.entry, day }), { unmark: ['Marcos:3'], reread: ['Marcos:2'], reopenDay: true, entry: null })
check('desfazer só um: o outro continua anotado', deskUndo({ keys: ['Marcos:3'], entry: m.entry, day }).entry, { day, newly: [], reread: ['Marcos:2'], open: ['Marcos:2'] })
check('já lido e fora da releitura: nada a marcar', deskMark({ keys: ['Marcos:1'], completedSet: lidos, day }).mark, [])
const feito = deskMark({ keys: ['Marcos:3'], completedSet: lidos, day, readingDone: true })
check('leitura do dia já feita antes: desfazer não a reabre', deskUndo({ keys: ['Marcos:3'], entry: feito.entry, day }).reopenDay, false)
check('soma com a marcação anterior do mesmo dia', deskMark({ keys: ['Marcos:4'], completedSet: lidos, previous: m.entry, day }).entry.newly, ['Marcos:3', 'Marcos:4'])
check('anotação de outro dia não vale', deskUndo({ keys: ['Marcos:3'], entry: m.entry, day: '2026-12-30' }), { unmark: [], reread: [], reopenDay: false, entry: null })
const app = src('src/App.jsx')
const marcar = app.slice(app.indexOf('function markGroupDayRead'), app.indexOf('function unmarkGroupDayRead'))
check('a marcação vale como leitura do plano', /toggleSession\(\{ \.\.\.range, type: 'reading' \}, true, \{ keepReading: true, plan: true \}\)/.test(marcar), true)
const estudo = app.slice(app.indexOf('function markStudyChaptersRead'), app.indexOf('function markStudyChaptersRead') + 900)
check('estudo: capítulo já marcado também conta no grupo', estudo.indexOf('recordChallengeProgressForKeys(keys)') > 0 && estudo.indexOf('recordChallengeProgressForKeys(keys)') < estudo.indexOf('if (!newlyDoneKeys.length) return') , true)

console.log(failures === 0 ? '\nTudo certo.' : `\n${failures} falha(s).`)
if (failures) process.exit(1)
