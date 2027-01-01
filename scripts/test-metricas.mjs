// "Minhas métricas" (redesenho de 2027-01-01): o que a página diz em cada
// estado (src/metrics/metricasMath.js) e como ela está ligada no app.
// node scripts/test-metricas.mjs
import { readFileSync } from 'node:fs'
import { timeCard, weeksCard, readingDaysBetween, favoriteWeekday, hourSpan, habitTiles, finishLine } from '../src/metrics/metricasMath.js'
import { computeWeekCapsules } from '../src/gamification/weeksMath.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// ── O tempo com Deus ──
const totals = { prayer: 9720, reading: 31500, study: 0, reflection: 5040 }
const tempo = timeCard({ totals })
check('desde o começo: a frase e as partes, sem o estudo que não houve', [tempo.title, tempo.parts.map(p => [p.label, p.value])], ['Você já passou 12h51 com Deus.', [['Oração', '2h42'], ['Leitura', '8h45'], ['Reflexão', '1h24']]])
check('a frase muda com o período', ['week', '30d', 'year', 'custom'].map(period => timeCard({ totals, period }).title), ['Você passou 12h51 com Deus nesta semana.', 'Você passou 12h51 com Deus nos últimos 30 dias.', 'Você passou 12h51 com Deus neste ano.', 'Você passou 12h51 com Deus neste período.'])
check('em inglês', timeCard({ totals, period: 'week', lang: 'en' }).title, 'You spent 12h51 with God this week.')
const partes = { prayer: 89, reading: 89, study: 0, reflection: 29 }
check('o total é a soma dos minutos que aparecem', [timeCard({ totals: partes }).title, timeCard({ totals: partes }).parts.map(p => p.minutes)], ['Você já passou 2 min com Deus.', [1, 1]])
check('sem tempo: convite, nunca "0 min"', [timeCard({ totals: { prayer: 0, reading: 0, study: 0, reflection: 0 } }), timeCard({ totals: {}, period: 'week' }).title], [{ empty: true, title: 'Seu tempo com Deus aparece aqui.', sub: 'Ele é contado enquanto você ora, lê, estuda e reflete no app.', parts: [] }, 'Ainda não há tempo com Deus neste período.'])

// ── As semanas ── (hoje: sexta, 1º de janeiro de 2027; semana de 28/12)
const hoje = new Date(2027, 0, 1, 12)
const R = { reading: true }
const rotina = { '2026-12-14': R, '2026-12-15': R, '2026-12-16': R, '2026-12-21': R, '2026-12-28': R, '2026-12-29': R }
const semanas = (dailyRoutine, weeks, first, meta = 3, lang = 'pt') => weeksCard({ weeks, capsules: computeWeekCapsules(dailyRoutine, [], meta, first, hoje), dailyRoutine, goalHistory: [], weeklyGoalDays: meta, today: hoje, lang })
const s1 = semanas(rotina, 1, '2026-12-14')
check('título, linha e a semana de agora', [s1.title, s1.line, s1.now, s1.from, s1.started], ['1 semana na meta', 'Das últimas 3 semanas, você bateu a meta em 1.', 'esta semana: 2 de 3 dias', 'outubro', true])
check('uma barra por semana: antes do começo, na meta, parcial e a de agora', s1.bars.slice(-4).map(b => [b.kind, Math.round(b.level * 100)]), [['before', 0], ['met', 100], ['partial', 33], ['current', 67]])
check('semana parada no meio não é falha: só uma barra baixa', semanas({ '2026-12-07': R, '2026-12-28': R }, 0, '2026-12-07').bars.slice(-4).map(b => b.kind), ['partial', 'rest', 'rest', 'current'])
const nova = semanas({}, 0, null)
check('conta nova: explica a meta e não mostra mês', [nova.title, nova.line, nova.now, nova.started], ['Suas semanas na meta', 'Leia ou estude 3 dias na semana para bater a sua meta.', 'esta semana: 0 de 3 dias', false])
check('meta de um dia, no singular', [semanas({}, 0, null, 1).line, semanas({}, 0, null, 1).now], ['Leia ou estude 1 dia na semana para bater a sua meta.', 'esta semana: 0 de 1 dia'])
check('em inglês', semanas(rotina, 1, '2026-12-14', 3, 'en').line, 'You reached your goal in 1 of the last 3 weeks.')

// ── O jeito de ler ──
const linhas = [{ data: '2026-12-28', passo: 'reading', segundos: 60 }, { data: '2026-12-30', passo: 'reading', segundos: 60 }, { data: '2026-12-31', passo: 'prayer', segundos: 60 }]
check('dias de leitura: o plano e o relógio, sem repetir, dentro do período', readingDaysBetween({ sessionRows: linhas, dailyRoutine: rotina, sinceDate: '2026-12-28' }), ['2026-12-28', '2026-12-29', '2026-12-30'])
check('o dia preferido só quando ganha de verdade', [favoriteWeekday(['2026-12-21', '2026-12-28', '2026-12-29']), favoriteWeekday(['2026-12-28', '2026-12-29']), favoriteWeekday(['2026-12-21', '2026-12-28', '2026-12-22', '2026-12-29']), favoriteWeekday([])], [0, null, null, null])
check('o horário, nos dois idiomas', [hourSpan(6), hourSpan(23), hourSpan(6, 'en'), hourSpan(11, 'en'), hourSpan(23, 'en'), hourSpan(null)], ['6h às 7h', '23h às 0h', '6–7 AM', '11 AM–12 PM', '11 PM–12 AM', ''])
const dias = ['2026-12-21', '2026-12-28']
check('tudo: sem repetir os capítulos do cartão da Bíblia', habitTiles({ chapters: 50, readingDays: dias, avgSeconds: 1260, hour: 6, reflections: 1 }).map(h => [h.value, h.label]), [['6h às 7h', 'seu horário mais comum'], ['21 min', 'por dia com Deus, em média'], ['Segunda', 'o dia em que você mais lê'], ['1', 'dia de reflexão']])
check('num período, entram os capítulos e os dias dele', habitTiles({ period: 'week', chapters: 1, readingDays: ['2026-12-28'] }).map(h => `${h.value} ${h.label}`), ['1 capítulo lido', '1 dia de leitura'])
check('número que não existe não aparece', [habitTiles({}), habitTiles({ period: 'week' })], [[], []])

// ── Quando termina ──
const proj = { finishDateLabel: 'julho de 2028', chaptersRemaining: 10 }
check('a frase certa: Bíblia, Minha ordem, meta e grupo', [finishLine({ projection: proj }), finishLine({ projection: proj, hasPlanBooks: true }), finishLine({ projection: { ...proj, byGoal: true }, hasPlanBooks: true }), finishLine({ projection: proj, hasGoal: true })], ['No seu ritmo, você termina a Bíblia em julho de 2028.', 'No seu ritmo, você termina o que falta no seu plano em julho de 2028.', 'Pela sua meta, você termina em julho de 2028.', 'Pela sua meta, você termina em julho de 2028.'])
check('sem previsão ou já terminado, nenhuma frase', [finishLine({ projection: null }), finishLine({ projection: { ...proj, chaptersRemaining: 0 } })], ['', ''])

// ── Ligado no app ──
const tela = ler('src/screens/MetricsScreen.jsx')
check('o grátis não muda o período nem vê as partes, o jeito de ler ou a previsão', [/const period = full \? periodChoice : 'all'/.test(tela), /const blocoPeriodo = full && /.test(tela), /full && time\.parts\.length/.test(tela), /if \(!full \|\| !data\) return \[\]/.test(tela), /const projection = full && /.test(tela)], [true, true, true, true, true])
check('o grátis vê as semanas na meta, que o Hoje grátis mostra e abre aqui', /const blocoSemanas = \(/.test(tela), true)
const app = ler('src/App.jsx')
check('a Bíblia das métricas abre Sua Bíblia; no laptop a tela usa a coluna larga', [/<MetricsScreen [^\n]*onOpenSuaBiblia=\{\(\) => navigateTo\('suaBiblia'\)\}/.test(app), /WIDE_TABS = new Set\(\[[^\]]*'metrics'/.test(app)], [true, true])
check('toda chave existe nos dois idiomas', Object.keys(STRINGS.pt.metrics).sort(), Object.keys(STRINGS.en.metrics).sort())
const usadas = [...new Set([...tela.matchAll(/L\('(\w+)'/g), ...ler('src/screens/MetricsBlocksScreen.jsx').matchAll(/L\('(\w+)'/g)].map(m => m[1]))]
check('nenhuma chave usada falta', usadas.filter(k => !(k in STRINGS.pt.metrics)), [])
check('a porcentagem dos blocos com vírgula em português', />\{(ot|nt|b)\.percent\}%/.test(ler('src/screens/MetricsBlocksScreen.jsx')), false)

console.log(failures ? `\n${failures} falha(s).` : '\nTudo certo.')
if (failures) process.exit(1)
