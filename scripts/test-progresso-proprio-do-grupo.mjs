// A leitura do grupo tem progresso próprio (migration 0121): quem já leu a
// Bíblia antes começa do zero como todo mundo; só conta o que a pessoa ler
// depois que a leitura do grupo existe (inclusive releitura). A marcação
// pessoal não muda. E o desafio do grupo é a leitura que a moderação define.
import { readFileSync } from 'node:fs'
import { keysForGroupGoal, groupOwnProgress, groupDailyPlan, groupSchedule, groupGoalBooks } from '../src/groups/groupGoalMath.js'
import { STRINGS } from '../src/i18n/translations.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${label}`)
  if (!ok) { falhas++; console.log('   esperado:', JSON.stringify(expected), '\n   veio:    ', JSON.stringify(actual)) }
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// ── A conta por dia parte do progresso do grupo ─────────────────────────
const pequeno = { Rute: 4, Jonas: 4 }
const meta = { groupId: 'g1', scope: 'books', books: ['Rute', 'Jonas'], startKey: '2026-12-21', endKey: '2026-12-24' }
const hoje = new Date(2026, 11, 21, 12)
const TODO_DIA = [true, true, true, true, true, true, true]
// A pessoa já leu Rute e Jonas inteiros ANTES, por conta própria.
const lidosNaConta = new Set(['Rute:1', 'Rute:2', 'Rute:3', 'Rute:4', 'Jonas:1', 'Jonas:2', 'Jonas:3', 'Jonas:4'])
const noGrupo = new Set()
const plano = groupDailyPlan({ goal: meta, completedSet: noGrupo, chapterCounts: pequeno, weeklyDays: TODO_DIA, today: hoje })
check('quem já leu tudo antes começa do zero no grupo: 8 capítulos em 4 dias, 2 por dia', [plano.remaining, plano.readingDays, plano.perDay, plano.days.map(d => d.count)], [8, 4, 2, [2, 2, 2, 2]])
check('…com a marcação pessoal a conta sumiria (por isso não é ela que entra)', groupDailyPlan({ goal: meta, completedSet: lidosNaConta, chapterCounts: pequeno, weeklyDays: TODO_DIA, today: hoje }).status, 'done')
check('o cronograma também parte do progresso do grupo', groupSchedule({ goal: meta, completedSet: noGrupo, chapterCounts: pequeno, today: new Date(2026, 11, 23, 12) }).status, 'behind')
check('meu progresso no grupo', groupOwnProgress(meta, new Set(['Rute:1', 'Rute:2', 'Ester:1']), pequeno), { done: 2, total: 8, percent: 25 })
check('sem capítulos, sem progresso', groupOwnProgress(meta, new Set(), {}), null)

// ── O que conta para a leitura de um grupo ──────────────────────────────
check('só os livros da leitura', keysForGroupGoal(['Rute:1', 'Ester:2', 'Jonas:4'], meta, hoje), ['Rute:1', 'Jonas:4'])
check('livro com número no nome', keysForGroupGoal(['1 Samuel:3', 'Samuel:3'], { ...meta, books: ['1 Samuel'] }, hoje), ['1 Samuel:3'])
check('releitura conta (a função não olha o que já estava marcado)', keysForGroupGoal(['Rute:1'], meta, hoje), ['Rute:1'])
check('no último dia ainda conta; depois do fim, não', [keysForGroupGoal(['Rute:1'], meta, new Date(2026, 11, 24, 23, 59)).length, keysForGroupGoal(['Rute:1'], meta, new Date(2026, 11, 25, 0, 1)).length], [1, 0])
check('antes de começar já conta (quem se adianta)', keysForGroupGoal(['Rute:1'], meta, new Date(2026, 11, 1)).length, 1)
check('Bíblia inteira: qualquer livro', [keysForGroupGoal(['Gênesis:1', 'Apocalipse:22'], { scope: 'bible', books: [], startKey: '2026-01-01', endKey: '2026-12-31' }, hoje).length, groupGoalBooks({ scope: 'bible' }).length], [2, 66])
check('sem meta: nada', keysForGroupGoal(['Rute:1'], null, hoje), [])

// ── Migration 0121 ──────────────────────────────────────────────────────
const sql = ler('supabase/migrations/0121_progresso_proprio_da_leitura_do_grupo.sql')
check('tabela própria, apagada com a leitura do grupo e com a conta', [/references public\.group_reading_goals\(group_id\) on delete cascade/.test(sql), /references auth\.users\(id\) on delete cascade/.test(sql)], [true, true])
check('RLS: cada um vê só a própria linha', /enable row level security/.test(sql) && /using \(user_id = \(select auth\.uid\(\)\)\)/.test(sql), true)
check('ninguém grava direto', /revoke all on public\.group_reading_goal_progress from anon, authenticated/.test(sql) && !/grant (insert|update|delete|all)[^;]*group_reading_goal_progress/.test(sql), true)
check('a função confere membro, fim da leitura, livro e capítulo', [/is_group_member\(p_group_id\)/.test(sql), /current_date > v_ends \+ 1/.test(sql), /= any \(v_books\)/.test(sql), /bible_chapter_count/.test(sql)], [true, true, true, true])
check('função segura e só para quem está logado', [/security definer\s+set search_path = public/.test(sql), /revoke all on function public\.add_group_goal_progress\(uuid, text\[\]\) from public, anon/.test(sql)], [true, true])
check('o painel do moderador conta pela leitura do grupo, não pela conta', /left join public\.group_reading_goal_progress pr/.test(sql) && !/unnest\(d\.completed_keys\)/.test(sql), true)
check('idempotente', [/create table if not exists/.test(sql), /drop policy if exists/.test(sql), (sql.match(/create or replace function/g) ?? []).length], [true, true, 2])

// ── O app ───────────────────────────────────────────────────────────────
const app = ler('src/App.jsx')
check('capítulo lido (ou relido) entra na leitura dos grupos da pessoa', /function feedGroupReadings\(doneKeys\) \{\s*for \(const goal of myGroupGoalsRef\.current\) \{\s*const matching = keysForGroupGoal\(doneKeys, goal\)/.test(app) && /if \(readNow\) \{\s*if \(groupGoalsLoadedRef\.current\) feedGroupReadings\(doneKeys\)/.test(app), true)
check('"Marcar lidos" (quem já leu antes do app) não entra na leitura do grupo', /Failed to persist manual chapter marks', err\)\)\n\s*if \(done\) recordChallengeProgressForKeys\(keys, \{ readNow: false \}\)/.test(app), true)
check('progresso do grupo ainda carregando não parece "não leu nada"', [/useState\(null\)\n  const myGroupGoalsRef/.test(app), /groupProgress=\{groupGoalProgress \? \(groupGoalProgress\[openGroupId\] \?\? NO_KEYS\) : null\}/.test(ler('src/screens/GroupsScreen.jsx'))], [true, true])
check('a tela do grupo mostra a parte da pessoa, pela mesma conta do Desafio', /data-minha-parte/.test(ler('src/components/comunidade/GrupoInicio.jsx')) && /groupDailyPlan\(\{ goal, completedSet: groupProgress/.test(ler('src/components/comunidade/GrupoInicio.jsx')), true)
check('…mesmo sem desafio de livros em andamento', app.indexOf('keysForGroupGoal(doneKeys, goal)') < app.indexOf('if (activeChallenges.length === 0) return'), true)
check('o cronograma de quem lê com o grupo usa o progresso do grupo', /groupSchedule\(\{ goal: groupReadingGoal, completedSet: groupGoalProgress\?\.\[groupReadingOn\.groupId\] \?\? NO_KEYS/.test(app), true)
const store = ler('src/groups/groupGoalStore.js')
check('banco sem a 0121: o app segue sem gravar', /PGRST202' \|\| error\.code === '42883'\) return null/.test(store) && /42P01/.test(store), true)
const porDia = ler('src/components/comunidade/GrupoLeituraPorDia.jsx')
check('"Marcar como lido" conta a parte de hoje no grupo', porDia.includes("'marcar-parte-de-hoje'") && porDia.includes('await onMarkRead(keys)'), true)
check('a exportação dos dados inclui o progresso na leitura do grupo', ler('api/export-my-data.js').includes("'group_reading_goal_progress'"), true)

// ── O desafio é a leitura que a moderação define ────────────────────────
check('o cartão se apresenta como o desafio do grupo', [STRINGS.pt.groupGoal.title, STRINGS.en.groupGoal.title], ['Desafio de leitura do grupo', "Group's reading challenge"])
const telaDesafio = ler('src/components/comunidade/GrupoDesafio.jsx')
check('não dá mais para propor outro desafio no grupo', [/propor-desafio|FolhaProporDesafio|FolhaTipoDeDesafio|onCreateWithAI|api\.create/.test(telaDesafio), /createChallengeBtn/.test(ler('src/screens/GroupAdminScreen.jsx')), /onCreateAiChallenge/.test(app + ler('src/screens/GroupsScreen.jsx'))], [false, false, false])
check('um desafio antigo em andamento ainda aparece e pode ser concluído', /active\.map\(/.test(telaDesafio) && /api\.complete\(completing\.id\)/.test(telaDesafio), true)
const { groupTiles } = await import('../src/comunidade/comunidadeMath.js')
check('o quadro Desafio do grupo mostra a leitura da moderação', groupTiles({ prayers: [], comments: [], members: [], challenge: { name: 'Antigo', books: ['Rute'] }, myPercent: 80, goal: { percent: 25, name: 'O Novo Testamento' } })[2], { id: 'challenge', value: 25, percent: true, sub: { key: 'community.tileChallengeName', vars: { name: 'O Novo Testamento' } } })
for (const lang of ['pt', 'en']) check(`textos (${lang})`, ['setByModerator', 'ownProgress', 'dailyMark', 'dailyMarkFailed'].filter(k => !STRINGS[lang].groupGoal[k]), [])

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
