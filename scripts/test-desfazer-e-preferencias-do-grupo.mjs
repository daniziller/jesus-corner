// Leitura do grupo: desfazer "Marcar como lido", preferências guardadas na
// conta (migration 0122) e a parte de hoje, em capítulos, no Hoje.
import { readFileSync } from 'node:fs'
import { cleanGroupReadingPrefs, prefsFromDevice, mergeGroupReadingPrefs, samePrefs } from '../src/groups/groupReadingPrefsMath.js'
import { groupDailyPlan, groupTodayLine } from '../src/groups/groupGoalMath.js'
import { STRINGS } from '../src/i18n/translations.js'

let failed = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) { failed++; console.log('   esperado:', JSON.stringify(expected), '\n   veio:    ', JSON.stringify(actual)) }
}
const ler = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const sqs = [true, false, true, false, true, false, false]
const todos = [true, true, true, true, true, true, true]

// ── Preferências: limpar e juntar ───────────────────────────────────────
check('lixo vira vazio', [cleanGroupReadingPrefs(null), cleanGroupReadingPrefs([1]), cleanGroupReadingPrefs('x')], [{}, {}, {}])
check('só o formato certo fica', cleanGroupReadingPrefs({ a: { separate: true, days: sqs, outro: 1 }, b: { days: [true] }, c: { separate: 'sim' }, d: { days: [false, false, false, false, false, false, false] } }), { a: { separate: true, days: sqs } })
check('no máximo 50 grupos', Object.keys(cleanGroupReadingPrefs(Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`g${i}`, { separate: true }])))).length, 50)
check('o que o aparelho guardava vira preferência', prefsFromDevice(['a', 'b', 7], { a: sqs, c: todos }), { a: { separate: true, days: sqs }, b: { separate: true }, c: { days: todos } })
check('conta vazia: sobem as escolhas do aparelho', mergeGroupReadingPrefs({}, { a: { separate: true, days: sqs } }), { a: { separate: true, days: sqs } })
check('aparelho novo: vêm as da conta', mergeGroupReadingPrefs({ a: { separate: true, days: sqs } }, {}), { a: { separate: true, days: sqs } })
check('no mesmo grupo vale a conta; o aparelho só completa', mergeGroupReadingPrefs({ a: { separate: false } }, { a: { separate: true, days: sqs } }), { a: { separate: false, days: sqs } })
check('dias: vale a conta', mergeGroupReadingPrefs({ a: { days: todos } }, { a: { days: sqs } }).a.days, todos)
check('grupos diferentes se somam', Object.keys(mergeGroupReadingPrefs({ a: { separate: true } }, { b: { separate: true } })).sort(), ['a', 'b'])
check('comparação não liga para a ordem', [samePrefs({ a: { separate: true }, b: { days: sqs } }, { b: { days: sqs }, a: { separate: true } }), samePrefs({ a: { separate: true } }, { a: { separate: false } }), samePrefs(null, {})], [true, false, true])

const ask = ler('src/groups/groupReadingAskStore.js')
check('a escolha vai para a conta ao mudar', (ask.match(/pushToAccount\(groupId, \{/g) ?? []).length, 2)
check('banco sem a coluna: fica só no aparelho', (ask.match(/!\('group_reading_prefs' in row\)/g) ?? []).length, 2)
check('gravação na conta usa a fila da linha', /withRowLock\(async \(\) => \{\n\s*const row = await fetchRow\(\)/.test(ask), true)
const app = ler('src/App.jsx')
check('ao entrar, conta e aparelho se acertam', /syncGroupReadingPrefs\(\)\s*\.then\([\s\S]{0,120}\.catch/.test(app), true)

// ── Migration 0122 ──────────────────────────────────────────────────────
const m = ler('supabase/migrations/0122_desfazer_e_preferencias_da_leitura_do_grupo.sql')
check('0122: desfazer só mexe na linha de quem chama', /where pr\.group_id = p_group_id and pr\.user_id = v_user/.test(m) && /v_user uuid := auth\.uid\(\)/.test(m), true)
check('0122: função segura e fechada para anon', /security definer\s+set search_path = public/.test(m) && /revoke all on function public\.remove_group_goal_progress\(uuid, text\[\]\) from public, anon;/.test(m) && /grant execute on function public\.remove_group_goal_progress\(uuid, text\[\]\) to authenticated;/.test(m), true)
check('0122: coluna das preferências, idempotente', /add column if not exists group_reading_prefs jsonb not null default '\{\}'::jsonb/.test(m), true)

// ── Desfazer na tela ────────────────────────────────────────────────────
const store = ler('src/groups/groupGoalStore.js')
check('store: desfazer chama a função e aguenta banco sem ela', /rpc\('remove_group_goal_progress', \{ p_group_id: groupId, p_keys: keys \}\)/.test(store) && /removeGroupGoalProgress[\s\S]{0,400}PGRST202/.test(store), true)
check('App: desfazer some na hora e volta se o banco recusar', /function removeFromGroupReading\(groupId, keys\)/.test(app) && /if \(!saved\) \{ back\(\); throw/.test(app), true)
const card = ler('src/components/comunidade/GrupoLeituraPorDia.jsx')
check('card: "Desfazer" só do que foi marcado hoje e ainda consta', /const undoable = onUnmarkRead \? markedToday\.filter\(k => completedSet\?\.has\(k\)\) : \[\]/.test(card) && card.includes('data-acao="desfazer-marcado"'), true)
check('card: guarda o que marcou no dia', /api\.setMarked\?\.\(groupId, dateKey\(\), all\)/.test(card), true)
check('o desfazer chega do App até o card', ['src/screens/GroupsScreen.jsx', 'src/components/comunidade/GrupoDesafio.jsx', 'src/components/comunidade/GrupoMeta.jsx'].map(f => ler(f).includes('onUnmarkRead')), [true, true, true])

// ── A parte de hoje no Hoje ─────────────────────────────────────────────
const goal = { scope: 'books', books: ['Rute', 'Jonas'], startKey: '2027-03-01', endKey: '2027-03-04' }
const counts = { Rute: 4, Jonas: 4 }
const dia = n => new Date(2027, 2, n, 15)
const plano = (lidos, n, extra = {}) => groupDailyPlan({ goal, completedSet: new Set(lidos), chapterCounts: counts, today: dia(n), doneAtDayStart: 0, ...extra })
check('Hoje: a parte do dia em capítulos', groupTodayLine(plano([], 1), 'pt'), 'Hoje no grupo: Rute 1–2 (2 capítulos).')
check('Hoje: em inglês', groupTodayLine(plano([], 1), 'en'), 'Today with the group: Ruth 1–2 (2 chapters).')
check('Hoje: parte feita', groupTodayLine(plano(['Rute:1', 'Rute:2'], 1), 'pt'), 'Sua parte de hoje no grupo está feita.')
check('Hoje: dia sem leitura não mostra nada', groupTodayLine(plano([], 2, { weeklyDays: [true, false, false, true, false, false, false] }), 'pt'), '')
check('Hoje: antes de começar e depois do fim, nada', [groupTodayLine(plano([], -3), 'pt'), groupTodayLine(plano([], 20), 'pt'), groupTodayLine(null, 'pt')], ['', '', ''])
const home = ler('src/screens/HomeScreen.jsx')
check('Hoje mostra a parte do grupo e leva ao grupo', home.includes('data-aviso-grupo="hoje"') && home.includes('groupTodayLine(session.groupToday, lang, { behind: !!groupBehind })') && home.includes('onOpenGroupReading'), true)
check('App monta a parte de hoje com a mesma conta do card', /session\.groupToday = session\.groupSchedule/.test(app) && app.includes('groupDayStartDone(goal.groupId, day, done)'), true)
for (const lang of ['pt', 'en']) check(`textos novos em ${lang}`, ['dailyMarkedOne', 'dailyMarkedMany', 'dailyUndo', 'homeTodayPart', 'homeTodayDone', 'homeTodayAction'].every(k => typeof STRINGS[lang].groupGoal[k] === 'string'), true)

if (failed) { console.log(`\n${failed} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
