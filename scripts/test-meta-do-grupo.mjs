// Meta de leitura do grupo (migration 0117): o moderador define o que o
// grupo lê e até quando; cada pessoa escolhe ler sozinha ou com o grupo em
// Ajustar meu plano; o app avisa quando ela fica para trás. E os ajustes
// para grupos grandes (300+ pessoas).
import { readFileSync } from 'node:fs'
import {
  groupGoalBooks, goalFromRow, groupSchedule, groupPace, joinGroupReading, leaveGroupReading,
  groupQueueOutdated, validateGroupGoalForm, defaultGroupGoalForm, groupChaptersPerDay,
  groupGoalScopeText, groupScheduleLine, groupBehindLine, roundPaceMinutes, chaptersIn,
} from '../src/groups/groupGoalMath.js'
import { challengeBoard, visibleMembers } from '../src/comunidade/comunidadeMath.js'
import { computeBookChapterCounts } from '../src/utils/progress.js'
import { SESSIONS_BY_PLAN } from '../src/data/bibleBlocks.js'
import { STRINGS } from '../src/i18n/translations.js'

let failed = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) { failed++; console.log('   esperado:', JSON.stringify(expected), '\n   veio:    ', JSON.stringify(actual)) }
}
const counts = computeBookChapterCounts(SESSIONS_BY_PLAN.standard)
const d = (y, m, day) => new Date(y, m - 1, day, 15, 0, 0)

// ── Livros da meta ──
check('Bíblia inteira: 66 livros', groupGoalBooks({ scope: 'bible' }).length, 66)
check('AT: 39 livros, de Gênesis a Malaquias', (b => [b.length, b[0], b[38]])(groupGoalBooks({ scope: 'ot' })), [39, 'Gênesis', 'Malaquias'])
check('NT: 27 livros, de Mateus a Apocalipse', (b => [b.length, b[0], b[26]])(groupGoalBooks({ scope: 'nt' })), [27, 'Mateus', 'Apocalipse'])
check('livros escolhidos voltam na ordem da Bíblia, sem desconhecidos', groupGoalBooks({ scope: 'books', books: ['Jonas', 'Rute', 'Xyz'] }), ['Rute', 'Jonas'])
check('capítulos da Bíblia inteira', chaptersIn(groupGoalBooks({ scope: 'bible' }), counts), 1189)

// ── Linha do banco ──
check('linha válida vira meta', goalFromRow({ group_id: 'g', scope: 'nt', books: [], starts_on: '2027-01-01', ends_on: '2027-12-31', set_by: 'u' }),
  { groupId: 'g', scope: 'nt', books: [], startKey: '2027-01-01', endKey: '2027-12-31', setBy: 'u' })
check('linha com fim antes do início é ignorada', goalFromRow({ scope: 'nt', starts_on: '2027-02-01', ends_on: '2027-01-01' }), null)
check('sem linha, sem meta', goalFromRow(null), null)

// ── Cronograma ──
// Rute (4 capítulos) em 4 dias: 1 por dia.
const rute = { scope: 'books', books: ['Rute'], startKey: '2027-03-01', endKey: '2027-03-05' }
const read = keys => new Set(keys)
check('antes de começar: upcoming', groupSchedule({ goal: rute, completedSet: read([]), chapterCounts: counts, today: d(2027, 2, 27) }).status, 'upcoming')
check('antes de começar: em quantos dias', groupSchedule({ goal: rute, completedSet: read([]), chapterCounts: counts, today: d(2027, 2, 27) }).daysToStart, 2)
check('primeiro dia sem ler: ainda em dia (hoje está em aberto)', (x => [x.status, x.expected])(groupSchedule({ goal: rute, completedSet: read([]), chapterCounts: counts, today: d(2027, 3, 1) })), ['onTrack', 0])
check('segundo dia sem ter lido ontem: atrasada', (x => [x.status, x.chaptersBehind >= 1, x.daysBehind])(groupSchedule({ goal: rute, completedSet: read([]), chapterCounts: counts, today: d(2027, 3, 3) })), ['behind', true, 2])
check('adiantada conta capítulos a mais', groupSchedule({ goal: rute, completedSet: read(['Rute:1', 'Rute:2', 'Rute:3']), chapterCounts: counts, today: d(2027, 3, 1) }).chaptersAhead, 3)
check('capítulo de fora da meta não conta', groupSchedule({ goal: rute, completedSet: read(['Jonas:1']), chapterCounts: counts, today: d(2027, 3, 1) }).done, 0)
check('tudo lido: done', groupSchedule({ goal: rute, completedSet: read(['Rute:1', 'Rute:2', 'Rute:3', 'Rute:4']), chapterCounts: counts, today: d(2027, 3, 3) }).status, 'done')
check('prazo passou com capítulos faltando: ended', (x => [x.status, x.chaptersBehind])(groupSchedule({ goal: rute, completedSet: read(['Rute:1']), chapterCounts: counts, today: d(2027, 3, 9) })), ['ended', 3])
check('no último dia, o esperado é o que cabia até ontem (4 de 5 dias)', groupSchedule({ goal: rute, completedSet: read([]), chapterCounts: counts, today: d(2027, 3, 5) }).expected, 3)
// Bíblia em um ano, lendo todo dia.
const ano = { scope: 'bible', startKey: '2027-01-01', endKey: '2027-12-31' }
const s30 = groupSchedule({ goal: ano, completedSet: read([]), chapterCounts: counts, today: d(2027, 1, 31) })
check('Bíblia em um ano, 30 dias sem ler: 97 capítulos e 30 dias atrás', [s30.status, s30.expected, s30.daysBehind], ['behind', 97, 30])
// O cronograma segue os dias de leitura DA PESSOA. 2027-01-04 é segunda.
const sqs = [true, false, true, false, true, false, false] // seg, qua, sex
const semana = { scope: 'bible', startKey: '2027-01-04', endKey: '2027-12-31' }
const terca = groupSchedule({ goal: semana, completedSet: read([]), chapterCounts: counts, weeklyDays: sqs, today: d(2027, 1, 5) })
const quarta = groupSchedule({ goal: semana, completedSet: read([]), chapterCounts: counts, weeklyDays: sqs, today: d(2027, 1, 6) })
check('quem lê seg/qua/sex: na terça deve só a leitura de segunda', [terca.status, terca.daysBehind], ['behind', 1])
check('…e na quarta continua devendo só um dia (terça não é dia de leitura)', [quarta.expected === terca.expected, quarta.daysBehind], [true, 1])
const leuSegunda = read(Array.from({ length: terca.expected }, (_, i) => `Gênesis:${i + 1}`))
check('leu a parte de segunda: em dia na terça e na quarta', [d(2027, 1, 5), d(2027, 1, 6)].map(t => groupSchedule({ goal: semana, completedSet: leuSegunda, chapterCounts: counts, weeklyDays: sqs, today: t }).status), ['onTrack', 'onTrack'])
check('menos dias por semana = mais capítulos por dia de leitura', terca.expected > groupSchedule({ goal: semana, completedSet: read([]), chapterCounts: counts, today: d(2027, 1, 5) }).expected, true)
check('sem dias marcados vale todo dia', groupSchedule({ goal: semana, completedSet: read([]), chapterCounts: counts, weeklyDays: [false, false, false, false, false, false, false], today: d(2027, 1, 6) }).expected, groupSchedule({ goal: semana, completedSet: read([]), chapterCounts: counts, today: d(2027, 1, 6) }).expected)
check('dia marcado que não cai na meta curta: vale todo dia', groupSchedule({ goal: rute, completedSet: read([]), chapterCounts: counts, weeklyDays: [false, false, false, false, false, false, true], today: d(2027, 3, 3) }).status, 'behind')
check('virada de horário de verão não quebra a conta de dias', groupSchedule({ goal: { scope: 'nt', startKey: '2027-10-01', endKey: '2027-11-30' }, completedSet: read([]), chapterCounts: counts, today: d(2027, 12, 1) }).expected, 260)
check('esperado nunca diminui com o passar dos dias', (() => { let prev = -1; for (let i = 0; i < 370; i++) { const t = new Date(2027, 0, 1 + i, 12); const e = groupSchedule({ goal: ano, completedSet: read([]), chapterCounts: counts, weeklyDays: sqs, today: t }).expected; if (e < prev) return false; prev = e } return prev })(), 1189)

// ── Ritmo nos dias da pessoa ──
const todos = [true, true, true, true, true, true, true]
const p1 = groupPace({ goal: { scope: 'nt', startKey: '2027-01-01', endKey: '2027-12-31' }, weeklyDays: todos, completedSet: read([]), today: d(2027, 1, 1) })
check('NT em um ano todo dia: conta dá minutos', [p1.status, p1.minutes > 0 && p1.minutes < 30], ['ok', true])
const p2 = groupPace({ goal: { scope: 'nt', startKey: '2027-01-01', endKey: '2027-12-31' }, weeklyDays: [true, false, false, false, false, false, false], completedSet: read([]), today: d(2027, 1, 1) })
check('um dia por semana pede mais tempo que todo dia', p2.minutes > p1.minutes, true)
check('sem dias marcados: noDays', groupPace({ goal: { scope: 'bible', startKey: '2027-01-01', endKey: '2028-01-01' }, weeklyDays: [false, false, false, false, false, false, false], completedSet: read([]), today: d(2027, 1, 1) }).status, 'noDays')
check('meta que já acabou: sem ritmo', groupPace({ goal: rute, weeklyDays: todos, completedSet: read([]), today: d(2027, 4, 1) }), null)
check('arredonda o ritmo para cima no passo de 5', [roundPaceMinutes(11), roundPaceMinutes(15), roundPaceMinutes(2), roundPaceMinutes(0)], [15, 15, 5, null])

// ── Sozinho ↔ com o grupo ──
const j = joinGroupReading({ goal: rute, groupId: 'g1', current: { mode: 'chronological', customOrder: null } })
check('com o grupo: plano vira minha ordem com os livros da meta', [j.mode, j.customOrder], ['custom', ['Rute']])
check('com o grupo: guarda o plano de antes', j.groupReading, { groupId: 'g1', saved: { mode: 'chronological', customOrder: null, start: null } })
const j2 = joinGroupReading({ goal: { scope: 'nt' }, groupId: 'g2', current: { mode: 'custom', customOrder: ['Rute'] }, previous: j.groupReading })
check('trocando de grupo, continua guardado o plano de antes do primeiro', j2.groupReading.saved, { mode: 'chronological', customOrder: null, start: null })
check('sozinho: volta ao plano de antes', leaveGroupReading(j2.groupReading), { mode: 'chronological', customOrder: null, start: null, groupReading: null })
check('sozinho sem nada guardado: ordem da Bíblia', leaveGroupReading(null).mode, 'canonical')
check('meta sem livros não troca o plano', joinGroupReading({ goal: { scope: 'books', books: [] }, groupId: 'g', current: {} }), null)
check('fila desatualizada quando o moderador muda os livros', [groupQueueOutdated(rute, ['Rute']), groupQueueOutdated(rute, ['Rute', 'Jonas'])], [false, true])

// ── Formulário do moderador ──
const hoje = d(2027, 5, 10)
check('formulário padrão é válido', validateGroupGoalForm({ ...defaultGroupGoalForm(hoje), today: hoje }), null)
check('padrão: Bíblia, de hoje a um ano', defaultGroupGoalForm(hoje), { scope: 'bible', books: [], startKey: '2027-05-10', endKey: '2028-05-10' })
check('livros sem nenhum escolhido', validateGroupGoalForm({ scope: 'books', books: [], startKey: '2027-05-10', endKey: '2027-06-10', today: hoje }), 'books')
check('fim antes do início', validateGroupGoalForm({ scope: 'nt', startKey: '2027-05-10', endKey: '2027-05-10', today: hoje }), 'endBeforeStart')
check('mais de dez anos', validateGroupGoalForm({ scope: 'nt', startKey: '2027-05-10', endKey: '2037-06-10', today: hoje }), 'tooLong')
check('fim já passou', validateGroupGoalForm({ scope: 'nt', startKey: '2027-01-10', endKey: '2027-05-01', today: hoje }), 'endInPast')
check('início há mais de um ano', validateGroupGoalForm({ scope: 'nt', startKey: '2026-01-10', endKey: '2027-12-01', today: hoje }), 'startTooOld')
check('sem datas', validateGroupGoalForm({ scope: 'nt', startKey: '', endKey: '', today: hoje }), 'dates')
check('capítulos por dia da Bíblia em um ano', groupChaptersPerDay({ scope: 'bible', startKey: '2027-01-01', endKey: '2028-01-01' }, counts), 3.3)

// ── Textos ──
check('escopo em português', groupGoalScopeText({ scope: 'nt' }, 'pt'), 'O Novo Testamento')
check('escopo em inglês', groupGoalScopeText({ scope: 'ot' }, 'en'), 'The Old Testament')
check('muitos livros resumidos', groupGoalScopeText({ scope: 'books', books: ['Rute', 'Jonas', 'Ester', 'Jó'] }, 'pt'), 'Rute, Ester e mais 2')
check('linha de atraso', groupScheduleLine({ status: 'behind', daysBehind: 3, chaptersBehind: 9 }, 'pt'), 'Você está 3 dias de leitura atrás do grupo (9 capítulos).')
check('linha de atraso em inglês, singular', groupScheduleLine({ status: 'behind', daysBehind: 1, chaptersBehind: 1 }, 'en'), "You're 1 day of reading behind the group (1 chapter).")
check('linha em dia', groupScheduleLine({ status: 'onTrack', chaptersAhead: 0 }, 'pt'), 'Você está em dia com o grupo.')
check('aviso do Hoje só quando atrasada', [groupBehindLine({ status: 'onTrack' }, 'pt'), groupBehindLine({ status: 'behind', daysBehind: 2 }, 'pt')], ['', 'Você está 2 dias de leitura atrás do grupo.'])
const ptKeys = Object.keys(STRINGS.pt.groupGoal).sort()
check('textos da meta do grupo existem nos dois idiomas', Object.keys(STRINGS.en.groupGoal).sort(), ptKeys)
check('textos da busca de pessoas nos dois idiomas', ['peopleSearch', 'peopleSearchNone', 'peopleMore'].map(k => [!!STRINGS.pt.community[k], !!STRINGS.en.community[k]]), [[true, true], [true, true], [true, true]])
const formErrors = ['scope', 'books', 'dates', 'endBeforeStart', 'tooLong', 'startTooOld', 'endInPast'].filter(k => !STRINGS.pt.groupGoal[`err_${k}`])
check('todo erro do formulário tem texto', formErrors, [])

// ── Grupos grandes ──
const board = challengeBoard({ books: ['Rute'] }, [
  { userId: 'a', name: 'A', doneCount: 2, completedKeys: [], joinedAt: '2027-01-02' },
  { userId: 'b', name: 'B', doneCount: 3, completedKeys: ['Rute:1', 'Rute:2', 'Rute:3'], joinedAt: '2027-01-01' },
], counts, 'b')
check('placar usa a contagem do banco', board.rows.map(r => [r.userId, r.done, r.percent]), [['b', 3, 75], ['a', 2, 50]])
check('placar antigo (lista de capítulos) continua funcionando', challengeBoard({ books: ['Rute'] }, [{ userId: 'a', completedKeys: ['Rute:1'] }], counts, 'a').mine.done, 1)
const many = Array.from({ length: 320 }, (_, i) => ({ userId: `u${i}`, name: i === 7 ? 'José Álvaro' : `Pessoa ${i}` }))
check('lista grande mostra 50 e diz quantas faltam', (v => [v.rows.length, v.hidden])(visibleMembers(many)), [50, 270])
check('busca sem acento nem maiúscula', visibleMembers(many, 'jose alv').rows.map(m => m.userId), ['u7'])
check('busca sem resultado', visibleMembers(many, 'zzz').matching, 0)

// ── Migration 0117 ──
const sql = readFileSync(new URL('../supabase/migrations/0117_meta_de_leitura_do_grupo.sql', import.meta.url), 'utf8')
check('tabela da meta com RLS', /alter table public\.group_reading_goals enable row level security/.test(sql), true)
check('membros só leem; ninguém grava direto', [/for select to authenticated\s+using \(public\.is_group_member\(group_id\)\)/.test(sql), /on public\.group_reading_goals\s+for (insert|update|delete)/.test(sql)], [true, false])
for (const fn of ['set_group_reading_goal', 'clear_group_reading_goal']) {
  const body = sql.slice(sql.indexOf(`function public.${fn}`), sql.indexOf('$$;', sql.indexOf(`function public.${fn}`)))
  check(`${fn}: só moderador, search_path fixo`, [/is_group_moderator\(p_group_id\)/.test(body), /set search_path = public/.test(body)], [true, true])
}
for (const sig of ['set_group_reading_goal(uuid, text, text[], date, date)', 'clear_group_reading_goal(uuid)', 'group_member_counts(uuid[])', 'get_challenge_board(uuid)']) {
  check(`${sig}: sem anon, com authenticated`, [sql.includes(`revoke execute on function public.${sig} from public, anon`), sql.includes(`grant execute on function public.${sig} to authenticated`)], [true, true])
}
check('placar confere que é membro e só devolve os capítulos de quem pergunta', [/is_group_member\(c\.group_id\)/.test(sql), /case when pr\.user_id = auth\.uid\(\) then pr\.completed_keys else null end/.test(sql)], [true, true])
check('contagem de membros respeita a RLS (security invoker)', /group_member_counts[\s\S]*?security invoker/.test(sql), true)
check('mural limitado às 300 mais recentes', /order by c\.created_at desc\s+limit 300/.test(sql), true)
check('mensagem do moderador com limites', [/char_length\(p_message\) > 1000/.test(sql), /cardinality\(coalesce\(target_user_ids, '\{\}'\)\) > 2000/.test(sql)], [true, true])
check('user_data.group_reading com forma conferida', /add column if not exists group_reading jsonb/.test(sql) && /user_data_group_reading_shape/.test(sql), true)

// ── Ligações ──
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
const ajustar = readFileSync(new URL('../src/screens/AjustarPlanoScreen.jsx', import.meta.url), 'utf8')
const desafio = readFileSync(new URL('../src/components/comunidade/GrupoDesafio.jsx', import.meta.url), 'utf8')
const home = readFileSync(new URL('../src/screens/HomeScreen.jsx', import.meta.url), 'utf8')
const groupsStore = readFileSync(new URL('../src/groups/groupsStore.js', import.meta.url), 'utf8')
const challengesStore = readFileSync(new URL('../src/groups/challengesStore.js', import.meta.url), 'utf8')
const store = readFileSync(new URL('../src/groups/groupGoalStore.js', import.meta.url), 'utf8')
check('a troca sozinho/grupo grava ordem, livros e escolha de uma vez', /updateRow\(\{\s*bible_order_mode: mode, custom_book_order: customOrder \?\? null, group_reading: groupReading \?\? null,\s*\.\.\.\(planPosition \? \{ reading_plan_position: planPosition \} : null\),\s*\}\)/.test(store), true)
check('grava antes de mexer na tela (falhou, nada muda)', app.indexOf('await saveGroupReadingChoice({ mode: \'custom\'') < app.indexOf('setGroupReadingOf({ userId, value })'), true)
check('sem meta para a pessoa (saiu, removida, grupo apagado, meta tirada): volta a ler sozinha, só com resposta confirmada', /else if \(confirmed\) chooseGroupReading\(null\)/.test(app), true)
check('falha de rede não tira ninguém da leitura em grupo', /getGroupReadingGoal[\s\S]*?if \(error\) throw/.test(store) && /confirmed: \(meRes\.data \?\? \[\]\)\.length === 1/.test(store), true)
check('a meta é buscada de novo quando os grupos da pessoa mudam', /\[groupReading\?\.groupId, todayKey, myGroups, groupGoalVersion\]/.test(app), true)
check('a escolha vale só para a conta que a fez', app.includes('groupReadingOf.userId === authUser?.id'), true)
check('mudar a ordem à mão sai da leitura em grupo', app.includes('onSaveBibleOrderMode={saveBibleOrderModeByHand} onSaveCustomBookOrder={saveCustomBookOrderByHand}'), true)
check('sem Premium ou sem plano, não há aviso do grupo', app.includes("const groupReadingOn = hasPremium && planId !== 'none' ? groupReading : null"), true)
check('o cronograma usa os dias de leitura da pessoa', app.includes('weeklyDays: stepDays?.reading ?? weeklyDays'), true)
check('voltar a sozinho devolve "Minha ordem" mesmo quando era a padrão (null)', leaveGroupReading({ groupId: 'g', saved: { mode: 'custom', customOrder: null } }), { mode: 'custom', customOrder: null, start: null, groupReading: null })
check('App passa a escolha para o Ajustar', app.includes('onChooseGroupReading={chooseGroupReading}'), true)
check('App calcula o cronograma do grupo', app.includes('session.groupSchedule = '), true)
check('Ajustar mostra "Como você lê"', ajustar.includes('<LeituraEmGrupo'), true)
check('Desafio do grupo mostra a meta', desafio.includes('<GrupoMeta'), true)
check('Hoje avisa o atraso', home.includes("session.groupSchedule?.status === 'behind'"), true)
check('contagem de membros pelo banco', groupsStore.includes("rpc('group_member_counts'"), true)
check('placar pelo banco', challengesStore.includes("rpc('get_challenge_board'"), true)

if (failed) { console.log(`\n${failed} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
