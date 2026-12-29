// Testa as correções da segunda varredura de dezembro: tempo por etapa,
// tempos do plano (títulos, anos e meses, estudo sem estudo ativo), leitura
// do grupo (rodada nova refaz "o que reler", dias de cada um no painel,
// meta antiga, alimentar só quem respondeu, "não contou"), o modo "só ouvir"
// e a migration 0125.
import { readFileSync, existsSync } from 'node:fs'
import { clampMinutes, maxMinutesFor, MAX_READING_MINUTES, MAX_STEP_MINUTES } from '../src/meuPlano/ajustarMath.js'
import { formatYearsMonths } from '../src/plan/readingProjection.js'
import { computeMeuPlano } from '../src/meuPlano/meuPlanoMath.js'
import { groupGoalStamp, groupRereadForGoal, keysToRanges, groupGoalExpected, validateGroupGoalForm } from '../src/groups/groupGoalMath.js'
import { STRINGS } from '../src/i18n/translations.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) falhas++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${label}`)
  if (!ok) console.log(`   esperado: ${JSON.stringify(expected)}\n   veio:     ${JSON.stringify(actual)}`)
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const app = src('src/App.jsx')

// ── Tempo por etapa ─────────────────────────────────────────────────────
check('leitura vai até 120 min; oração e reflexão até 60', [maxMinutesFor('reading'), maxMinutesFor('prayer'), maxMinutesFor('reflection')], [MAX_READING_MINUTES, MAX_STEP_MINUTES, MAX_STEP_MINUTES])
check('oração não passa de 60', clampMinutes(90, 'prayer'), 60)
check('leitura aceita 90', clampMinutes(90, 'reading'), 90)
check('o botão de mais usa o limite da etapa', /maxMinutesFor\(key\)/.test(src('src/screens/AjustarPlanoScreen.jsx')), true)

// ── Textos do plano ─────────────────────────────────────────────────────
check('anos e meses (pt)', [0, 1, 5, 12, 14, 25].map(m => formatYearsMonths(m, 'pt')), ['menos de um mês', '1 mês', '5 meses', '1 ano', '1 ano e 2 meses', '2 anos e 1 mês'])
check('anos e meses (en)', [1, 14].map(m => formatYearsMonths(m, 'en')), ['1 month', '1 year and 2 months'])
const chaves = ['chooseTodayTitle', 'chooseTodaySubtitle', 'chapterOfBook', 'sessionOf', 'lessThanMonth', 'yearsOne', 'yearsMany', 'monthsOne', 'monthsMany', 'yearsAndMonths', 'chapterShort', 'chapterWord', 'cappedTitle', 'cappedText']
for (const lang of ['pt', 'en']) {
  check(`textos do plano (${lang})`, chaves.filter(k => typeof STRINGS[lang].textosDoPlano?.[k] !== 'string'), [])
  check(`tempo de áudio no "só ouvir" (${lang})`, STRINGS[lang].handsFree.audioTime.includes('{n}'), true)
}
check('o "só ouvir" mostra o tempo como áudio', src('src/screens/HandsFreeScreen.jsx').includes("t('handsFree.audioTime'"), true)

// ── Estudo sem estudo ativo não soma tempo ─────────────────────────────
const base = { routineModules: ['reading', 'study'], stepDays: { reading: Array(7).fill(true), study: Array(7).fill(true) }, minutes: { reading: 15, study: 20 }, dayEntry: {}, todayIdx: 0 }
check('com estudo ativo: 35 min', computeMeuPlano(base).totalMinutes, 35)
check('sem estudo ativo: 15 min', computeMeuPlano({ ...base, hasActiveStudy: false }).totalMinutes, 15)

// ── Leitura do grupo ────────────────────────────────────────────────────
const goal = { scope: 'books', books: ['Rute', 'Jonas'], startKey: '2026-12-01', endKey: '2026-12-28' }
check('carimbo da meta: início e livros', groupGoalStamp(goal), '2026-12-01|Rute,Jonas')
check('carimbo muda com livro novo', groupGoalStamp({ ...goal, books: ['Rute', 'Jonas', 'Ester'] }) !== groupGoalStamp(goal), true)
check('sem meta: sem carimbo', groupGoalStamp(null), null)
const refeito = groupRereadForGoal({
  goal, completedSet: new Set(['Rute:1', 'Rute:2', 'Jonas:1', 'Gênesis:1']), groupKeys: ['Rute:1'],
  reread: ['Gênesis:1'], groupReading: { rereadAdded: [] }, chapterCounts: { Rute: 4, Jonas: 4 },
})
check('rodada nova: volta a reler o que já leu na conta e ainda não no grupo', refeito, { reread: ['Gênesis:1', 'Rute:2', 'Jonas:1'], added: ['Rute:2', 'Jonas:1'] })
check('trechos contínuos', keysToRanges(['Rute:1', 'Rute:2', 'Rute:4', 'Jonas:1']), [{ book: 'Rute', chStart: 1, chEnd: 2 }, { book: 'Rute', chStart: 4, chEnd: 4 }, { book: 'Jonas', chStart: 1, chEnd: 1 }])

// 1/12/2026 é terça. Lendo só às terças, de 1 a 28/12 são 4 dias de leitura.
const soTerca = [false, true, false, false, false, false, false]
check('esperado nos dias da pessoa: na terça ainda não conta o dia', groupGoalExpected(goal, 40, new Date(2026, 11, 8), null, soTerca), 10)
check('…no dia seguinte conta', groupGoalExpected(goal, 40, new Date(2026, 11, 9), null, soTerca), 20)
check('sem dias: conta corrida', groupGoalExpected(goal, 28, new Date(2026, 11, 8)), 7)

const hoje = new Date(2026, 11, 20)
const antiga = { scope: 'books', books: ['Rute'], startKey: '2025-06-01', endKey: '2027-06-01', today: hoje }
check('meta antiga: mesmo início, pode mudar o fim', validateGroupGoalForm({ ...antiga, keptStartKey: '2025-06-01' }), null)
check('início novo há mais de um ano: não', validateGroupGoalForm(antiga), 'startTooOld')
check('o formulário passa o início guardado', /keptStartKey = initial\?\.startKey \?\? null/.test(src('src/components/comunidade/FolhaMetaDoGrupo.jsx')), true)

check('só alimenta a leitura dos grupos que a pessoa respondeu e que já começaram',
  /const answered = groupReadingRef\.current\?\.groupId === goal\.groupId \|\| keptGroupReadingSeparate\(goal\.groupId\)\s*if \(!answered \|\| \(goal\.startKey && goal\.startKey > today\)\) continue/.test(app), true)
check('capítulo que o servidor não contou volta como erro', /'not_counted'/.test(app), true)
check('marcar no Desafio marca também a Bíblia de quem lê no plano', /onMarkGroupReading=\{markGroupDayRead\} onUnmarkGroupReading=\{unmarkGroupDayRead\}/.test(app), true)
check('rodada nova refaz "o que reler"', /groupRereadForGoal\(/.test(app) && /goalStamp: groupGoalStamp\(goal\)/.test(app), true)
check('a leitura do grupo se atualiza sozinha', /useAtualizarSozinho\(\(\) => setGroupGoalVersion/.test(app), true)
check('o painel usa a entrada e os dias que vêm do banco', /joinedAt: row\.joined_at/.test(src('src/groups/groupGoalStore.js')) && /readingDays/.test(src('src/groups/groupGoalStore.js')), true)
check('ânimo enviado em lotes', /ENCOURAGEMENT_BATCH = 1000/.test(src('src/groups/readingActivityStore.js')), true)

// ── Meta antiga por data: o tempo de leitura convertido tem teto ───────
check('conversão da meta antiga limita a 120 min e avisa', /DAILY_MINUTES_MAX/.test(app) && /textosDoPlano\.cappedTitle/.test(app), true)
check('código da meta por data que nunca era gravado saiu', ['todaySplit', 'goalSplit', 'readingPausedDay', 'mergeSplitPoints'].filter(n => app.includes(n)), [])
check('opções de "Quanto você lê hoje?" sem uso saíram', existsSync(new URL('../src/plan/todayOptionsMath.js', import.meta.url)), false)

// ── Cancelar a criação do estudo para o servidor ───────────────────────
check('Cancelar interrompe o pedido', /\{ signal: abort\.signal, draft: \{ id: draftId/.test(app) && (app.match(/await buildStudyWaiting\(/g) ?? []).length === 2 && /abort\.abort\(\)/.test(app), true)
const vercel = JSON.parse(src('vercel.json'))
check('a função do plano por tema aceita cancelamento', vercel.functions['api/generate-theme-plan.js'].supportsCancellation, true)
check('o estudo tem tempo além do limite da chamada (150 s)', vercel.functions['api/generate-study.js'].maxDuration >= 160, true)

// ── Migration 0125 ──────────────────────────────────────────────────────
const sql = src('supabase/migrations/0125_sala_painel_e_limite_da_leitura_do_grupo.sql')
check('sala abre para quem leu no grupo', /create or replace function public\.has_read_chapter/.test(sql) && (sql.match(/has_read_chapter\(group_id, book, chapter\)/g) ?? []).length === 2, true)
check('sala e Mensagens usam a mesma regra', !/has_completed_chapter\(p\.book/.test(sql) && /has_read_chapter\(target_group_id, target_book, target_chapter\)/.test(sql), true)
check('o limite de um ano só quando o início muda', /\(old_start is null or old_start <> p_starts_on\) and p_starts_on < current_date - 366/.test(sql), true)
check('painel devolve entrada e dias', /drop function if exists public\.get_group_goal_progress\(uuid\)/.test(sql) && /joined_at timestamptz, reading_days jsonb/.test(sql), true)
check('"já leram" só quem respondeu', /group_reading_prefs -> target_group_id::text ->> 'separate'/.test(sql.slice(sql.indexOf('group_chapter_room_stats'))), true)
check('nada para anon', (sql.match(/from public, anon;/g) ?? []).length, 6)

// ── Nenhum hook depois do primeiro return da tela (React #310) ─────────
// O App devolve a tela de abertura enquanto carrega; um hook depois desse
// return roda só em algumas renderizações e o app quebra ao entrar.
{
  const corpo = app.slice(app.indexOf('export default function App('))
  const depois = corpo.slice(corpo.indexOf('\n  if (!bootstrapped) {'))
  const fim = depois.indexOf('\n}\n')
  const hooks = (depois.slice(0, fim).match(/\n  (?:const [^=\n]+= )?use[A-Z]\w*\(/g) ?? [])
  check('nenhum hook depois do primeiro return do App', hooks, [])
}

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
