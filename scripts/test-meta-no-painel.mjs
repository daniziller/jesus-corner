// A meta de leitura do grupo no painel do moderador (migration 0119): quem
// está em dia, atrasado ou não segue; o que o banco devolve e para quem.
import { readFileSync } from 'node:fs'
import { groupGoalPanel, groupGoalExpected, groupGoalBooks } from '../src/groups/groupGoalMath.js'
import { STRINGS } from '../src/i18n/translations.js'

let failed = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) { failed++; console.log('   esperado:', JSON.stringify(expected), '\n   veio:    ', JSON.stringify(actual)) }
}
const ler = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// Meta: Rute + Judas (5 capítulos), de 1 a 10 de dezembro.
const goal = { scope: 'books', books: ['Rute', 'Judas'], startKey: '2026-12-01', endKey: '2026-12-10' }
const counts = { Rute: 4, Judas: 1 }
const dia = d => new Date(2026, 11, d, 15)

check('antes do início não se espera nada', groupGoalExpected(goal, 5, new Date(2026, 10, 28)), 0)
check('no primeiro dia ainda nada (conta até ontem)', groupGoalExpected(goal, 5, dia(1)), 0)
check('no meio: metade dos dias, metade dos capítulos', groupGoalExpected(goal, 5, dia(6)), 2)
check('depois do fim: tudo', groupGoalExpected(goal, 5, dia(20)), 5)

const rows = [
  { userId: 'm', name: 'Moderadora', isMe: true, following: true, chaptersDone: 0 },
  { userId: 'a', name: 'Ana', isMe: false, following: true, chaptersDone: 5 },
  { userId: 'b', name: 'Bia', isMe: false, following: true, chaptersDone: 2 },
  { userId: 'c', name: 'Caio', isMe: false, following: true, chaptersDone: 1 },
  { userId: 'd', name: 'Davi', isMe: false, following: false, chaptersDone: null },
]
const painel = groupGoalPanel({ goal, rows, chapterCounts: counts, today: dia(6) })
check('total e esperado', [painel.total, painel.expected], [5, 2])
check('status de cada um', Object.fromEntries(painel.members.map(m => [m.userId, m.status])), { a: 'done', b: 'onTrack', c: 'behind', m: 'behind', d: 'notFollowing' })
check('quem segue vem primeiro, de quem leu mais para menos', painel.members.map(m => m.userId), ['a', 'b', 'c', 'm', 'd'])
check('atrasados não inclui a própria moderadora', painel.behind.map(m => m.userId), ['c'])
check('quem não segue não tem número nem percentual', painel.notFollowing.map(m => [m.done, m.percent]), [[null, null]])
check('percentual de quem segue', painel.members.find(m => m.userId === 'b').percent, 40)
check('antes do início ninguém está atrasado', groupGoalPanel({ goal, rows, chapterCounts: counts, today: new Date(2026, 10, 20) }).behind, [])

// Banco
const sql = ler('supabase/migrations/0119_meta_no_painel_do_moderador.sql')
check('só o moderador do grupo', /if not public\.is_group_moderator\(target_group_id\) then\s+raise exception/.test(sql), true)
check('número só de quem escolheu ler com este grupo', /case when d\.group_reading ->> 'groupId' = target_group_id::text then \(/.test(sql), true)
check('"ler mesmo assim" não conta, e sem posição gravada não zera', /and not coalesce\([\s\S]*?'reread' \? k,\s+false\s+\)/.test(sql), true)
check('definer com search_path; visitante não chama', /function public\.get_group_goal_progress[\s\S]*?security definer\s+set search_path = public/.test(sql) && /revoke all on function public\.get_group_goal_progress\(uuid\) from public, anon/.test(sql), true)
check('não devolve quais capítulos', /returns table \(member_user_id uuid, member_name text, member_role text, is_me boolean, following boolean, chapters_done integer\)/.test(sql), true)
// As listas de livros do banco são as do app.
const lista = nome => [...sql.match(new RegExp(`when '${nome}' then array\\[([\\s\\S]*?)\\]`))[1].matchAll(/'([^']+)'/g)].map(m => m[1])
check('Antigo Testamento: mesma lista do app', lista('ot'), groupGoalBooks({ scope: 'ot' }))
check('Novo Testamento: mesma lista do app', lista('nt'), groupGoalBooks({ scope: 'nt' }))

// Telas
const tela = ler('src/screens/GroupReadingActivityScreen.jsx')
check('com meta, "Quem está lendo" mostra a meta', /if \(goalPanel\) return <GoalView/.test(tela), true)
check('escrever só para os atrasados', /sendGroupEncouragement\(groupId, behind\.map\(m => m\.userId\), message\)/.test(tela), true)
const store = ler('src/groups/groupGoalStore.js')
check('banco sem a função: painel como antes', /PGRST202[\s\S]{0,40}return null/.test(store), true)
check('quem lê com o grupo é avisado de que o moderador vê', /moderatorSees/.test(ler('src/components/comunidade/GrupoMeta.jsx')) && /moderatorSees/.test(ler('src/components/LeituraEmGrupo.jsx')), true)
const chaves = ['moderatorSees', 'panelNotFollowing', 'panelBehindLabel', 'panelBehindTextOne', 'panelBehindTextMany', 'panelMemberProgress', 'panelMemberNotFollowing', 'panelHiddenText']
for (const lang of ['pt', 'en']) check(`textos em ${lang}`, chaves.filter(k => !STRINGS[lang].groupGoal?.[k]), [])

if (failed) { console.log(`\n${failed} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
