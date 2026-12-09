// Testa a Trilha na montanha (src/data/trilha.js + src/gamification/
// trilhaMath.js): pontos desde a partida, teto de minutos por dia, subida
// de parada, desafios só depois de chegar à parada, alvos de capítulos
// limitados ao que sobrou pra ler e o desafio "mais perto" do Hoje.
// Roda com: node scripts/test-trilha.mjs (ou `npm test`).
import { TRILHA_STOPS, TRILHA_CHALLENGES, TRILHA_LEVELS, stopName } from '../src/data/trilha.js'
import { computeTrilha, nextChallenge, trailPosition } from '../src/gamification/trilhaMath.js'
import { computeBibleProgress } from '../src/gamification/bibleProgressMath.js'
import { dateKey } from '../src/utils/dateKey.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) { console.error(`FALHOU: ${label} — esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}`); failures++ }
  else console.log(`OK: ${label}`)
}

// Dados
check('12 paradas', TRILHA_STOPS.length, 12)
check('48 desafios, 4 por parada', TRILHA_CHALLENGES.map(l => l.length), Array(12).fill(4))
check('mínimos crescentes', TRILHA_STOPS.every((s, i) => i === 0 || s.min > TRILHA_STOPS[i - 1].min), true)
check('ids únicos', new Set(TRILHA_CHALLENGES.flat().map(c => c.id)).size, 48)
check('nome da parada em inglês', stopName(12, 'en'), 'Horizon')
check('níveis', TRILHA_LEVELS, 12)

// Helpers
const day = (y, m, d, h = 12) => new Date(y, m - 1, d, h, 0, 0)
const iso = (y, m, d, h = 12) => day(y, m, d, h).toISOString()
function statsOf({ chapters = [], sessions = [], prayers = [], routine = {}, extraRead = [] } = {}) {
  const keys = [...extraRead, ...chapters.map(c => `${c.livro}:${c.capitulo}`)]
  const completedSet = new Set(keys)
  return {
    progress: computeBibleProgress(completedSet), completedSet,
    chapterRows: chapters.map(c => ({ livro: c.livro, capitulo: c.capitulo, created_at: c.at })),
    sessionRows: sessions, intentionRows: prayers, myRequestIds: new Set(['meu']),
    dailyRoutine: routine, goalHistory: [{ desde: '2026-01-05', dias: 5 }], weeklyGoalDays: 5,
  }
}

const start = iso(2026, 12, 1, 9)

// Conta nova: nível 1, zero pontos, desafios da Partida abertos.
{
  const t = computeTrilha({ startedAt: start, stats: statsOf(), now: day(2026, 12, 1, 18) })
  check('conta nova: nível 1', t.level, 1)
  check('conta nova: zero pontos', t.points, 0)
  check('conta nova: faltam 400', t.toNext, 400)
  check('conta nova: 4 desafios abertos', t.challenges.filter(c => c.unlocked).length, 4)
  check('conta nova: nenhum feito', t.challengesDone, 0)
}

// O que veio antes da partida não conta.
{
  const stats = statsOf({
    chapters: [{ livro: 'Gênesis', capitulo: 1, at: iso(2026, 11, 20) }],
    sessions: [{ data: '2026-11-20', passo: 'reading', segundos: 1200, created_at: iso(2026, 11, 20) }],
    routine: { '2026-11-20': { reading: true } },
  })
  const t = computeTrilha({ startedAt: start, stats, now: day(2026, 12, 2) })
  check('antes da partida: zero pontos', t.points, 0)
}

// Um dia completo: 3 capítulos (+30), 14 min (+14), dia do plano (+20),
// e os desafios da Partida que isso cumpre: 1º capítulo (+20), 10 min
// (+20), dia do plano (+20). Oração não feita.
{
  const stats = statsOf({
    chapters: [1, 2, 3].map(n => ({ livro: 'João', capitulo: n, at: iso(2026, 12, 2, 8) })),
    sessions: [{ data: '2026-12-02', passo: 'reading', segundos: 14 * 60 + 30, created_at: iso(2026, 12, 2, 8) }],
    routine: { '2026-12-02': { reading: true } },
  })
  const t = computeTrilha({ startedAt: start, stats, now: day(2026, 12, 2, 20) })
  check('dia completo: pontos', t.points, 30 + 14 + 20 + 60)
  check('dia completo: hoje', t.today.points, 124)
  check('dia completo: capítulos hoje', t.today.chapters, 3)
  check('dia completo: 3 desafios', t.challengesDone, 3)
  check('dia completo: oração aberta', t.challenges.find(c => c.id === '1.2').done, false)
}

// Teto de 60 minutos por dia nos pontos (o desafio de minutos conta tudo).
{
  const stats = statsOf({ sessions: [{ data: '2026-12-02', passo: 'reading', segundos: 3 * 3600, created_at: iso(2026, 12, 2) }] })
  const t = computeTrilha({ startedAt: start, stats, now: day(2026, 12, 3) })
  check('teto de minutos: 60 + desafio de 10 min', t.points, 60 + 20)
  check('teto de minutos: progresso do desafio', t.challenges.find(c => c.id === '1.3').current, 10)
}

// Pedido próprio não conta; dia com oração cumpre "primeira oração".
{
  const stats = statsOf({
    prayers: [{ prayer_request_id: 'meu', prayed_date: '2026-12-02' }, { prayer_request_id: 'a', prayed_date: '2026-12-02' }],
    routine: { '2026-12-02': { prayer: true } },
  })
  const t = computeTrilha({ startedAt: start, stats, now: day(2026, 12, 3) })
  check('oração: 5 + desafio da primeira oração', t.points, 5 + 20)
}

// Subida de parada e desafios da parada 2 só depois de chegar nela:
// 3 dias seguidos de leitura (parada 2) feitos ANTES de chegar entram na
// chegada, não antes.
{
  const routine = {}
  const chapters = []
  for (let d = 2; d <= 8; d++) {
    routine[`2026-12-0${d}`] = { reading: true }
    for (let c = 1; c <= 3; c++) chapters.push({ livro: 'Salmos', capitulo: (d - 2) * 3 + c, at: iso(2026, 12, d, 8) })
  }
  const sessions = []
  for (let d = 2; d <= 8; d++) sessions.push({ data: `2026-12-0${d}`, passo: 'reading', segundos: 20 * 60, created_at: iso(2026, 12, d, 8) })
  const t = computeTrilha({ startedAt: start, stats: statsOf({ chapters, sessions, routine }), now: day(2026, 12, 8, 20) })
  check('semana: chegou à Trilha (nível 2)', t.level >= 2, true)
  const c21 = t.challenges.find(c => c.id === '2.1')
  check('semana: 3 dias seguidos feito', c21.done, true)
  check('semana: feito na chegada ou depois', c21.doneAt >= t.reachedAt[1], true)
  const pos = trailPosition(t.level, t.progressInLevel)
  check('semana: posição na trilha entre paradas', pos > 1 && pos < 3, true)
}

// Alvo de capítulos limitado ao que sobrou: quem já leu 1.185 capítulos
// antes só tem 4 pra ler, então "10 capítulos" vira 4.
{
  const extraRead = []
  const progressAll = computeBibleProgress(new Set())
  for (const [nome, p] of Object.entries(progressAll.porLivro)) for (let c = 1; c <= p.total; c++) extraRead.push(`${nome}:${c}`)
  const missing = new Set(['Judas:1', '3 João:1', '2 João:1', 'Filemon:1'])
  const before = extraRead.filter(k => !missing.has(k))
  const t0 = computeTrilha({ startedAt: start, stats: statsOf({ extraRead: before }), now: day(2026, 12, 3) })
  const c22 = t0.challenges.find(c => c.id === '2.2')
  check('alvo limitado: 10 capítulos vira 4', c22.target, 4)
}

// Desafio mais perto (Hoje).
{
  const stats = statsOf({ chapters: [{ livro: 'João', capitulo: 1, at: iso(2026, 12, 2) }], sessions: [{ data: '2026-12-02', passo: 'reading', segundos: 5 * 60, created_at: iso(2026, 12, 2) }] })
  const t = computeTrilha({ startedAt: start, stats, now: day(2026, 12, 2, 20) })
  const n = nextChallenge(t)
  check('mais perto: 10 min com 5 feitos', n.id, '1.3')
}

// Fuso: chave do dia de hoje coerente com dateKey.
check('dateKey de hoje', typeof dateKey(new Date()), 'string')

if (failures) { console.error(`\n${failures} falha(s)`); process.exit(1) }
console.log('\nTrilha: tudo certo')
