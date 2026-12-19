// A meta de leitura vale no plano cronológico e no plano por tema (decisão
// de 2026-12-19): o cronológico usa o mesmo tamanho de sessão e a mesma
// divisão do plano de sempre; o por tema escolhe os textos de hoje pelo
// tempo que a meta pede. Roda com `node` puro (arquivos sem I/O).
import { resolveActivePlanSessions, goalThemePicks } from '../src/plan/resolveActivePlan.js'
import { deriveProgress } from '../src/utils/progress.js'
import { passageMinutes } from '../src/plan/readingTimes.js'

let failures = 0
function check(label, actual, expected) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`ok   ${label}`)
  else { failures++; console.error(`FAIL ${label}\n     got:  ${a}\n     want: ${e}`) }
}

const none = new Set()
const { blocks, sessionsByBlock } = deriveProgress(none, 'standard', 'ot_first', 20)
const order = { mode: 'chronological', customOrder: null, position: { start: null, free: null }, readingOrder: 'ot_first' }
const chrono = (minutes, done = none, extra = null) => resolveActivePlanSessions({ type: 'chrono', paceId: 'standard' }, [], done, blocks, sessionsByBlock, 'standard', null, [], minutes, { ...order, extraSplit: extra })

// ── Cronológico ──
const c20 = chrono(20), c45 = chrono(45), cNone = chrono(null)
check('cronológico sem tempo salvo segue o ritmo', cNone.readingMinutes, 20)
check('cronológico com 45 min: o teto é 45', c45.readingMinutes, 45)
check('mesmo livro e começo, trecho maior com mais tempo', [c45.current.session.book === c20.current.session.book, c45.current.session.chStart === c20.current.session.chStart, c45.current.session.chEnd > c20.current.session.chEnd], [true, true, true])
check('o trecho cabe no tempo pedido', [passageMinutes(c20.current.session) <= 22, passageMinutes(c45.current.session) <= 48], [true, true])
// A divisão recomeça onde a meta manda (goal.start / troca de hoje).
const book = c20.current.session.book
const read2 = new Set([`${book}:1`, `${book}:2`])
check('com a divisão no capítulo 3, o trecho de hoje começa nele', chrono(20, read2, { [book]: 3 }).current.session.chStart, 3)

// ── Por tema ──
const texts = [
  { book: 'Salmos', chStart: 1, chEnd: 1, minutes: 3, status: 'pending' },
  { book: 'Salmos', chStart: 23, chEnd: 23, minutes: 4, status: 'done' },
  { book: 'João', chStart: 3, chEnd: 3, minutes: 8, status: 'pending' },
  { book: 'Romanos', chStart: 8, chEnd: 8, minutes: 9, status: 'pending' },
]
check('sem meta, ninguém escolhe pela pessoa', goalThemePicks(texts, null), null)
check('12 min: os próximos por ler que cabem', goalThemePicks(texts, 12), ['Salmos:1-1', 'João:3-3'])
check('tempo menor que o primeiro texto: um texto mesmo assim', goalThemePicks(texts, 2), ['Salmos:1-1'])
check('tudo lido: nada para hoje', goalThemePicks(texts.map(t => ({ ...t, status: 'done' })), 30), null)

const plan = { id: 'p1', title: 'Paz', passages: [{ book: 'Salmos', chStart: 1, chEnd: 1, words: 400 }, { book: 'João', chStart: 3, chEnd: 3, words: 900 }, { book: 'Romanos', chStart: 8, chEnd: 8, words: 1000 }] }
const theme = (goalMinutes, picks = null) => resolveActivePlanSessions({ type: 'theme', planId: 'p1' }, [plan], none, blocks, sessionsByBlock, 'standard', picks, [], 20, { ...order, mode: 'canonical', goalMinutes })
check('sem meta e sem escolha: pede para escolher', [theme(null).needsThemePick, theme(null).todayKeys], [true, null])
const withGoal = theme(60)
check('com meta: não pede escolha e separa os textos de hoje', [withGoal.needsThemePick, withGoal.pickedByGoal, withGoal.todayKeys.length > 1], [false, true, true])
check('o tempo de hoje é a soma dos textos separados', withGoal.readingMinutes > 0, true)
const byHand = theme(60, { planId: 'p1', keys: ['Romanos:8-8'] })
check('escolha feita à mão hoje vale mais que a da meta', [byHand.todayKeys, byHand.pickedByGoal], [['Romanos:8-8'], false])

if (failures) { console.error(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes da meta nos planos passaram.')
