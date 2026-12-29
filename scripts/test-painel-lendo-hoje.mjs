// "Lendo hoje" no painel do moderador e a linha de cada um em Membros.
// node scripts/test-painel-lendo-hoje.mjs
import { readFileSync } from 'node:fs'
import { groupPulse, memberReadingLine, groupPlanRunning } from '../src/groups/groupPulseMath.js'
import { groupGoalPanel } from '../src/groups/groupGoalMath.js'
import { tr } from '../src/i18n/tr.js'

const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) console.log('   esperado:', JSON.stringify(expected), '\n   veio:    ', JSON.stringify(actual))
}

const now = new Date('2026-12-29T15:00:00Z')
const goal = { scope: 'books', books: ['Marcos'], startKey: '2026-12-21', endKey: '2027-01-05' }
const linha = (userId, following, chaptersDone) => ({ userId, name: userId, isMe: false, following, chaptersDone })
const panel = groupGoalPanel({ goal, rows: [linha('a', true, 9), linha('b', true, 1), linha('c', false, null)], chapterCounts: { Marcos: 16 }, today: now })
check('os totais do banco: quantos leram hoje e na semana', groupPulse({ goal, panel, totals: { following: 2, readToday: 1, weekDays: 4 }, now }), { kind: 'today', n: 1, total: 2, pct: 29 })
check('ninguém lê com o grupo ainda', groupPulse({ goal, panel: null, totals: { following: 0, readToday: 0, weekDays: 0 }, now }), { kind: 'today', n: 0, total: 0, pct: 0 })
check('banco sem a 0129: quem está em dia', groupPulse({ goal, panel, now }), { kind: 'onTrack', n: 1, total: 2 })
check('grupo sem leitura: nada a contar', [groupPulse({ goal: null, plan: null, activity: [{ daysActiveLast7: [] }], now }), groupPulse({ goal, panel: null, now })], [null, null])

// O plano antigo, enquanto dura.
const plano = { starts_at: '2026-12-27', passages: [{}, {}, {}] }
check('o plano dura um dia por passagem', ['2026-12-29T12:00:00', '2026-12-30T12:00:00'].map(d => groupPlanRunning(plano, new Date(d))), [true, false])
const activity = [{ userId: 'a', isMe: false, status: 'onTrack', planDayCount: 2, daysActiveLast7: [false, false, false, false, false, true, true] }, { userId: 'b', isMe: false, status: 'stopped', daysSinceLastRead: null, daysActiveLast7: Array(7).fill(false) }]
check('plano em andamento: como antes', groupPulse({ goal: null, plan: plano, activity, now }), { kind: 'today', total: 2, n: 1, pct: 14 })
check('plano que acabou não conta', groupPulse({ goal: null, plan: plano, activity, now: new Date('2027-01-10T12:00:00') }), null)

const texto = userId => { const l = memberReadingLine({ userId, goal, panel, now }); return l ? tr('pt', l.key, l.vars) : null }
check('Membros: o progresso na leitura do grupo', [texto('a'), texto('c'), texto('x')], ['9 de 16 capítulos', 'Não lê com o grupo', null])
check('sem leitura no grupo ninguém "ainda não leu"', memberReadingLine({ userId: 'b', goal: null, plan: null, activity, now }), null)
check('plano antigo: os textos de antes', ['a', 'b'].map(userId => memberReadingLine({ userId, goal: null, plan: plano, activity, now })), [{ key: 'groupAdmin.readingDaysAgoMany', vars: { n: 2 } }, { key: 'groupAdmin.neverReadNote' }])
for (const lang of ['pt', 'en']) check(`textos do cartão (${lang})`, ['readingTodayLabel', 'readingTodayNone', 'onTrackLabel', 'onTrackSub'].every(k => tr(lang, `groupAdmin.${k}`) !== `groupAdmin.${k}`), true)

// ── Banco: 0129 ──
const sql = src('supabase/migrations/0129_dias_lidos_na_leitura_do_grupo.sql')
check('coluna nova, idempotente', /add column if not exists day_log jsonb not null default '\{\}'::jsonb/.test(sql), true)
const pulso = sql.slice(sql.indexOf('function public.get_group_reading_pulse'))
check('só o moderador, e só totais: nem quem, nem quais capítulos', [/if not public\.is_group_moderator\(target_group_id\)/.test(pulso), /returns table\(following integer, read_today integer, week_days integer\)/.test(pulso)], [true, true])
for (const lang of ['pt', 'en']) check(`quem lê sabe o que a moderação vê (${lang})`, /sem os nomes|without names/.test(tr(lang, 'groupGoal.moderatorSees')), true)
check('só quem é do grupo soma', /if not public\.is_group_member\(p_group_id\)/.test(sql), true)
check('funções com search_path e fechadas para anônimos', [(sql.match(/set search_path = public/g) ?? []).length, (sql.match(/from public, anon;/g) ?? []).length], [3, 3])

console.log(failures === 0 ? '\nTudo certo.' : `\n${failures} falha(s).`)
if (failures) process.exit(1)
