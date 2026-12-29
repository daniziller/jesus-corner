// "Atividade" do painel do admin (api/_lib/activityView.js): quem usou o
// app no período, pessoas por dia e quem está parado.
// node scripts/test-admin-atividade.mjs
import { readFileSync } from 'node:fs'
import { buildActivity, brazilDayKey, brazilDayStart } from '../api/_lib/activityView.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// 20/12 às 12h de Brasília.
const now = new Date('2026-12-20T15:00:00Z')
check('dia de Brasília: 01h UTC ainda é o dia anterior', brazilDayKey(new Date('2026-12-20T01:00:00Z').getTime()), '2026-12-19')
check('o dia de Brasília começa às 03h UTC', new Date(brazilDayStart(now.getTime())).toISOString(), '2026-12-20T03:00:00.000Z')

const user = (id, name, created, signIn) => ({ id, email: `${id}@x.com`, user_metadata: { name }, created_at: created, last_sign_in_at: signIn ?? created })
const users = [
  user('a', 'Ana', '2026-10-01T10:00:00Z'), user('b', 'Bia', '2026-10-01T10:00:00Z'), user('c', 'Caio', '2026-10-01T10:00:00Z'),
  user('d', 'Davi', '2026-10-01T10:00:00Z'), user('e', 'Eva', '2026-12-18T10:00:00Z'), user('f', 'Fábio', '2026-10-01T10:00:00Z', '2026-11-01T10:00:00Z'),
]
const subscriptions = [{ user_id: 'd', status: 'active', access_type: 'recurring' }, { user_id: 'a', status: 'active', access_type: 'lifetime' }]
const origins = [
  { user_id: 'a', signup_platform: 'web', last_platform: 'app_store', last_seen_at: '2026-12-20T14:00:00Z' },
  { user_id: 'b', signup_platform: 'web', last_platform: 'web', last_seen_at: '2026-12-20T09:00:00Z' },
  { user_id: 'c', signup_platform: 'web', last_platform: 'web', last_seen_at: '2026-12-16T12:00:00Z' },
  { user_id: 'd', signup_platform: 'google_play', last_platform: 'google_play', last_seen_at: '2026-12-01T12:00:00Z' },
]
const sessions = [
  { user_id: 'a', passo: 'reading', segundos: 600, created_at: '2026-12-20T13:00:00Z' },
  { user_id: 'a', passo: 'prayer', segundos: 300, created_at: '2026-12-19T13:00:00Z' },
  { user_id: 'c', passo: 'reading', segundos: 900, created_at: '2026-12-16T12:00:00Z' },
]
const chapters = [
  { user_id: 'a', livro: 'Gênesis', capitulo: 3, created_at: '2026-12-20T13:10:00Z' },
  { user_id: 'a', livro: 'Gênesis', capitulo: 2, created_at: '2026-12-19T13:10:00Z' },
  { user_id: 'c', livro: 'Mateus', capitulo: 1, created_at: '2026-12-16T12:10:00Z' },
  // 01h UTC do dia 20 = dia 19 em Brasília.
  { user_id: 'c', livro: 'Mateus', capitulo: 2, created_at: '2026-12-20T01:00:00Z' },
]
const base = { users, subscriptions, origins, sessions, chapters, now }

// ── Hoje ────────────────────────────────────────────────────────────────
const hoje = buildActivity({ ...base, days: 1 })
check('hoje: quem leu e quem só abriu, mais recente primeiro', hoje.active.map(r => [r.userId, r.openedOnly]), [['a', false], ['b', true]])
check('hoje: só o que é de hoje entra na conta', [hoje.active[0].chapters, hoje.active[0].minutes, hoje.active[0].daysActive], [1, { prayer: 0, reading: 10, reflection: 0 }, 1])
check('hoje: totais', [hoje.totals.opened, hoje.totals.activePeople, hoje.totals.openedOnly, hoje.totals.chapters, hoje.totals.minutes], [2, 1, 1, 1, 10])

// ── 7 dias ──────────────────────────────────────────────────────────────
const semana = buildActivity({ ...base, days: 7 })
check('7 dias: quem usou', semana.active.map(r => r.userId), ['a', 'b', 'c'])
const ana = semana.active[0]
check('7 dias: dias ativos, capítulos, tempo e último capítulo', [ana.daysActive, ana.chapters, ana.minutesTotal, ana.lastChapter, ana.lastAt], [2, 2, 15, 'Gênesis 3', '2026-12-20T14:00:00.000Z'])
check('situação e plataforma mais recente', [ana.status, ana.platform], ['lifetime', 'app_store'])
const caio = semana.active[2]
check('leitura de madrugada conta no dia de Brasília', [caio.daysActive, caio.chapters, caio.lastChapter], [2, 2, 'Mateus 2'])

// ── Gráfico ─────────────────────────────────────────────────────────────
check('gráfico tem 14 dias e termina hoje', [semana.byDay.length, semana.byDay[13].day, semana.byDay[0].day], [14, '2026-12-20', '2026-12-07'])
check('pessoas por dia (16, 19 e 20)', ['2026-12-16', '2026-12-19', '2026-12-20'].map(d => semana.byDay.find(x => x.day === d).people), [1, 2, 1])

// ── Parados ─────────────────────────────────────────────────────────────
check('parados: Premium primeiro, depois quem sumiu há menos tempo', semana.inactive.map(r => [r.userId, r.premium, r.daysSince]), [['d', true, 19], ['f', false, 49]])
check('conta com menos de 7 dias não é "parada"', semana.inactive.some(r => r.userId === 'e'), false)
check('quem usou na semana não está parado', semana.inactive.some(r => ['a', 'b', 'c'].includes(r.userId)), false)
check('totais de parados', [semana.totals.inactive, semana.totals.inactivePremium, semana.totals.accounts], [2, 1, 6])
check('limite de linhas', buildActivity({ ...base, days: 7, limit: 1 }).active.length, 1)
check('sem dado nenhum não quebra', buildActivity({ now }).totals.opened, 0)

// ── Fiação ──────────────────────────────────────────────────────────────
const api = ler('api/admin/activity.js')
check('o endpoint exige admin com MFA e só aceita 1, 7 ou 30 dias', [/await requireAdmin\(req, res\)/.test(api), /new Set\(\[1, 7, 30\]\)/.test(api)], [true, true])
check('a tela abre por dentro de Pessoas, no computador e no celular', [/activity: ActivitySection/.test(ler('src/admin/AreaDetalhe.jsx')), ...['AdminScreen', 'AdminMobileShell'].map(f => /<AreaDetalhe section=\{section\}/.test(ler(`src/screens/${f}.jsx`)))], [true, true, true])
const usados = [...ler('src/admin/ActivitySection.jsx').matchAll(/A\('([a-zA-Z0-9_]+)'/g)].map(m => m[1])
for (const lang of ['pt', 'en']) {
  const tx = STRINGS[lang].admin.activity
  check(`${lang}: todo texto da tela existe`, [...usados, 'period_1', 'period_7', 'period_30', 'tab_active', 'tab_inactive', 'note_active', 'note_inactive'].filter(k => !tx[k]), [])
  check(`${lang}: o menu tem o nome da seção`, [!!STRINGS[lang].admin.areas.title_activity, !!STRINGS[lang].admin.areas.sub_activity], [true, true])
}

console.log(failures === 0 ? '\nTudo certo.' : `\n${failures} falha(s).`)
process.exit(failures === 0 ? 0 : 1)
