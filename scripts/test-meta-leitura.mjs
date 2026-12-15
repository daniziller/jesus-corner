// Testa readingGoalMath.js — a meta de leitura: do prazo escolhido aos
// minutos por dia. Roda com `node` puro (arquivo sem I/O).
import {
  GOAL_PRESETS, MAX_READING_MINUTES, computeGoal, customGoalDays, goalEndDate, goalDateKey, parseGoalDateKey,
  readingDaysUntil, daysForReadingDays, remainingReading, goalProgress, makeGoal, isValidGoal,
  formatDailyMinutes, formatGoalDate, chaptersPerDayText, daysPerWeekText, goalHomeLine, presetLabel,
} from '../src/plan/readingGoalMath.js'
import { BIBLE_BLOCKS } from '../src/data/bibleBlocks.js'
import { buildBookSessions } from '../src/data/dynamicSessions.js'

let failures = 0
function check(label, actual, expected) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`OK  ${label}`)
  else { failures++; console.error(`FALHOU  ${label}\n   esperado ${e}\n   veio     ${a}`) }
}
const ok = (label, cond, extra = '') => check(label + (cond ? '' : ` (${extra})`), !!cond, true)

const TODOS = Array(7).fill(true)
const UTEIS = [true, true, true, true, true, false, false]
const NADA = new Set()
// Terça, 15 de dezembro de 2026.
const HOJE = new Date(2026, 11, 15, 10, 30)

// ── Datas e dias de leitura ──
check('prazo de 365 dias: hoje é o dia 1, termina em 14/12/2027', goalDateKey(goalEndDate(365, HOJE)), '2027-12-14')
check('prazo de 1 dia termina hoje', goalDateKey(goalEndDate(1, HOJE)), '2026-12-15')
check('ida e volta da chave de data', goalDateKey(parseGoalDateKey('2027-02-28')), '2027-02-28')
check('chave de data inválida', [parseGoalDateKey('2027-2-28'), parseGoalDateKey(null)], [null, null])
check('dias de leitura: todos os dias, 90 dias', readingDaysUntil(goalEndDate(90, HOJE), TODOS, HOJE), 90)
check('dias de leitura: seg a sex, 7 dias a partir de terça', readingDaysUntil(goalEndDate(7, HOJE), UTEIS, HOJE), 5)
check('dias de leitura: seg a sex, de terça a sábado (4 dias úteis)', readingDaysUntil(new Date(2026, 11, 19), UTEIS, HOJE), 4)
check('dias de leitura: só domingo, de terça a sábado', readingDaysUntil(new Date(2026, 11, 19), [false, false, false, false, false, false, true], HOJE), 0)
check('dias de leitura: prazo no passado', readingDaysUntil(new Date(2026, 11, 14), TODOS, HOJE), 0)
check('em quantos dias corridos cabem 5 dias de leitura (seg a sex, a partir de terça)', daysForReadingDays(5, UTEIS, HOJE), 7)
check('em quantos dias corridos cabem 4 dias de leitura (seg a sex, a partir de terça)', daysForReadingDays(4, UTEIS, HOJE), 4)
check('ida e volta: os dias de leitura de daysForReadingDays', [1, 5, 66, 261].map(n => readingDaysUntil(goalEndDate(daysForReadingDays(n, UTEIS, HOJE), HOJE), UTEIS, HOJE)), [1, 5, 66, 261])
check('outro prazo: 100 dias, 3 meses, 2 anos', [customGoalDays('100', 'days'), customGoalDays(3, 'months'), customGoalDays(2, 'years')], [100, 91, 730])
check('outro prazo inválido', [customGoalDays('', 'days'), customGoalDays(0, 'days'), customGoalDays(5, 'weeks')], [null, null, null])

// ── A conta ──
const totalCap = BIBLE_BLOCKS.flatMap(b => b.books).reduce((n, book) => n + buildBookSessions(book, 0, 1).sessions.filter(s => s.type !== 'reflection').length, 0)
check('a Bíblia tem 1.189 capítulos', totalCap, 1189)
// (Um capítulo de menos de 100 palavras, como o Salmo 117, cabe junto do vizinho.)
const umMin = remainingReading({ minutes: 1, completedSet: NADA })
check('sem nada lido: 1.189 capítulos em 66 livros', [umMin.chapters, umMin.booksLeft], [1189, 66])
ok('1 min por dia: praticamente uma sessão por capítulo', umMin.sessions >= 1180 && umMin.sessions <= 1189, String(umMin.sessions))

for (const preset of GOAL_PRESETS) {
  for (const [nome, dias] of [['todos os dias', TODOS], ['seg a sex', UTEIS]]) {
    const r = computeGoal({ days: preset.days, weeklyDays: dias, completedSet: NADA, from: HOJE })
    const rotulo = `${presetLabel(preset.id)} · ${nome}`
    // 90 dias só de seg a sex são 64 dias de leitura: menos que os 66 livros.
    if (preset.id === 'd90' && dias === UTEIS) { check(`${rotulo}: curto demais (64 dias de leitura para 66 livros)`, [r.status, r.readingDays], ['tooShort', 64]); continue }
    ok(`${rotulo}: cabe`, r.status === 'ok', r.status)
    ok(`${rotulo}: as sessões cabem nos dias de leitura`, r.sessions <= r.readingDays, `${r.sessions} > ${r.readingDays}`)
    ok(`${rotulo}: é o MENOR número de minutos que cabe`, r.minutes === 1 || remainingReading({ minutes: r.minutes - 1, completedSet: NADA }).sessions > r.readingDays)
    ok(`${rotulo}: a média do dia não passa do dia mais longo`, r.averageMinutes <= r.minutes && r.averageMinutes > 0)
    ok(`${rotulo}: conta todos os capítulos`, r.chapters === 1189)
  }
}
const ano = computeGoal({ days: 365, weeklyDays: TODOS, completedSet: NADA, from: HOJE })
check('1 ano, todos os dias: perto de 19 min por dia em média, termina em 14/12/2027', [ano.averageMinutes, ano.endKey], [19, '2027-12-14'])
ok('1 ano lendo só seg a sex pede mais por dia que lendo todo dia', computeGoal({ days: 365, weeklyDays: UTEIS, completedSet: NADA, from: HOJE }).minutes > ano.minutes)
ok('2 anos pede menos por dia que 1 ano', computeGoal({ days: 730, weeklyDays: TODOS, completedSet: NADA, from: HOJE }).minutes < ano.minutes)

// Quem já leu parte: só o que falta entra.
const lidoAT = new Set()
for (const b of BIBLE_BLOCKS.slice(0, 5)) for (const book of b.books) for (const s of buildBookSessions(book, 0, 1).sessions) if (s.type !== 'reflection') lidoAT.add(`${book}:${s.chStart}`)
const meio = computeGoal({ days: 365, weeklyDays: TODOS, completedSet: lidoAT, from: HOJE })
ok('com parte lida: menos capítulos e menos minutos', meio.status === 'ok' && meio.chapters < 1189 && meio.minutes < ano.minutes, JSON.stringify(meio))
const tudo = new Set()
for (const b of BIBLE_BLOCKS) for (const book of b.books) for (const s of buildBookSessions(book, 0, 1).sessions) if (s.type !== 'reflection') tudo.add(`${book}:${s.chStart}`)
check('com tudo lido: não falta nada', computeGoal({ days: 365, weeklyDays: TODOS, completedSet: tudo, from: HOJE }).status, 'done')
check('sem dia marcado', computeGoal({ days: 365, weeklyDays: Array(7).fill(false), completedSet: NADA, from: HOJE }).status, 'noDays')

// Prazo curto demais: a leitura de um dia não junta dois livros, então a
// Bíblia inteira pede pelo menos 66 dias de leitura.
const curto = computeGoal({ days: 30, weeklyDays: TODOS, completedSet: NADA, from: HOJE })
check('30 dias para a Bíblia inteira: curto demais; o menor prazo é 66 dias', [curto.status, curto.minDays], ['tooShort', 66])
check('no menor prazo, cabe', computeGoal({ days: curto.minDays, weeklyDays: TODOS, completedSet: NADA, from: HOJE }).status, 'ok')
const curtoUteis = computeGoal({ days: 60, weeklyDays: UTEIS, completedSet: NADA, from: HOJE })
check('60 dias só de seg a sex: curto demais, e o menor prazo dado cabe', [curtoUteis.status, computeGoal({ days: curtoUteis.minDays, weeklyDays: UTEIS, completedSet: NADA, from: HOJE }).status, computeGoal({ days: curtoUteis.minDays - 1, weeklyDays: UTEIS, completedSet: NADA, from: HOJE }).status], ['tooShort', 'ok', 'tooShort'])
ok('nenhuma conta passa do teto de minutos', [66, 70, 90].every(d => computeGoal({ days: d, weeklyDays: TODOS, completedSet: NADA, from: HOJE }).minutes <= MAX_READING_MINUTES))

// Só alguns livros (plano em "minha ordem").
const joao = computeGoal({ days: 21, weeklyDays: TODOS, completedSet: NADA, books: ['João'], from: HOJE })
check('João em 21 dias: um capítulo por dia', [joao.status, joao.chapters, joao.sessions, joao.chaptersPerDay], ['ok', 21, 21, 1])

// ── A meta guardada e o andamento ──
const meta = makeGoal({ preset: 'y1', days: 365, from: HOJE })
check('meta guardada', meta, { preset: 'y1', days: 365, setKey: '2026-12-15', endKey: '2027-12-14' })
check('validade da meta', [isValidGoal(meta), isValidGoal(null), isValidGoal({ days: 365 }), isValidGoal({ endKey: '2027-12-14', days: 0 })], [true, false, false, false])
check('no dia em que salva: em dia', goalProgress({ goal: meta, minutes: ano.minutes, weeklyDays: TODOS, completedSet: NADA, from: HOJE }).status, 'onTrack')
const depois = goalProgress({ goal: meta, minutes: ano.minutes, weeklyDays: TODOS, completedSet: NADA, from: new Date(2026, 11, 25) })
check('dez dias sem ler: atrasada, e diz quantos dias de leitura', [depois.status, depois.daysBehind], ['behind', depois.sessions - depois.readingDays])
ok('atraso de dez dias sem ler fica perto de dez', depois.daysBehind >= 6 && depois.daysBehind <= 10, String(depois.daysBehind))
check('prazo vencido', goalProgress({ goal: meta, minutes: ano.minutes, weeklyDays: TODOS, completedSet: NADA, from: new Date(2027, 11, 20) }).status, 'late')
check('tudo lido: meta cumprida', goalProgress({ goal: meta, minutes: ano.minutes, weeklyDays: TODOS, completedSet: tudo, from: HOJE }).status, 'done')
check('sem meta: nada a dizer', goalProgress({ goal: null, minutes: 20, weeklyDays: TODOS, completedSet: NADA }), null)

// ── Textos ──
check('minutos por dia', [formatDailyMinutes(19), formatDailyMinutes(60), formatDailyMinutes(75), formatDailyMinutes(226)], ['19 min', '1 h', '1 h 15 min', '3 h 46 min'])
check('data por extenso', [formatGoalDate(new Date(2027, 11, 14)), formatGoalDate(new Date(2027, 11, 14), 'en')], ['14 de dezembro de 2027', 'December 14, 2027'])
check('capítulos por dia', [chaptersPerDayText(1), chaptersPerDayText(3.3), chaptersPerDayText(3.3, 'en')], ['cerca de 1 capítulo por dia', 'cerca de 3,3 capítulos por dia', 'about 3.3 chapters a day'])
check('dias por semana', [daysPerWeekText(7), daysPerWeekText(5), daysPerWeekText(1), daysPerWeekText(5, 'en')], ['todos os dias', '5 dias por semana', '1 dia por semana', '5 days a week'])
check('linha do Hoje: em dia, atrasada, vencida, cumprida, sem meta', [
  goalHomeLine({ status: 'onTrack', end: new Date(2027, 11, 14) }),
  goalHomeLine({ status: 'behind', end: new Date(2027, 11, 14), daysBehind: 3 }),
  goalHomeLine({ status: 'behind', end: new Date(2027, 11, 14), daysBehind: 1 }),
  goalHomeLine({ status: 'late', end: new Date(2027, 11, 14) }),
  goalHomeLine({ status: 'done', end: new Date(2027, 11, 14) }),
  goalHomeLine(null),
], ['Meta: terminar até 14 de dezembro de 2027', 'Meta: 14 de dezembro de 2027 · 3 dias de leitura em atraso', 'Meta: 14 de dezembro de 2027 · 1 dia de leitura em atraso', 'O prazo da sua meta passou. Escolha um novo.', 'Meta cumprida', ''])

if (failures > 0) { console.error(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes da meta de leitura passaram.')
