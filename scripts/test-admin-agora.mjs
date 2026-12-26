// Testa o cartão "Agora" do painel do admin: quantas pessoas estão online
// (api/_lib/liveView.js), os últimos cadastros, o sinal que o app manda
// enquanto está aberto (src/analytics/accountPlatform.js) e a ligação no
// painel e no servidor.
import { readFileSync } from 'node:fs'
import { buildLive, ONLINE_WINDOW_MIN } from '../api/_lib/liveView.js'
import { STRINGS } from '../src/i18n/translations.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) falhas++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${label}`)
  if (!ok) console.log(`   esperado: ${JSON.stringify(expected)}\n   veio:     ${JSON.stringify(actual)}`)
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const now = new Date('2026-12-22T15:00:00Z')
const minAgo = n => new Date(now.getTime() - n * 60000).toISOString()
const users = [
  { id: 'a', email: 'a@x.com', created_at: '2026-12-20T10:00:00Z', email_confirmed_at: '2026-12-20T10:01:00Z', user_metadata: { name: 'Ana' } },
  { id: 'b', email: 'b@x.com', created_at: '2026-12-22T14:58:00Z', user_metadata: {} },
  { id: 'c', email: 'c@x.com', created_at: '2026-12-21T09:00:00Z', email_confirmed_at: 'x', user_metadata: {} },
  { id: 'd', email: null, created_at: null },
]
const origins = [
  { user_id: 'a', last_platform: 'web', last_seen_at: minAgo(1), signup_platform: 'web' },
  { user_id: 'b', last_platform: 'google_play', last_seen_at: minAgo(4.9), signup_platform: 'google_play' },
  { user_id: 'c', last_platform: 'app_store', last_seen_at: minAgo(6), signup_platform: 'app_store' },
  { user_id: 'a', last_platform: 'web', last_seen_at: minAgo(2) },
  { user_id: 'e', last_platform: 'web', last_seen_at: null },
]
const live = buildLive({ users, origins, now })
check('janela de 5 minutos', ONLINE_WINDOW_MIN, 5)
check('online: quem deu sinal nos últimos 5 min, cada pessoa uma vez', live.online, { total: 2, byPlatform: { web: 1, google_play: 1, app_store: 0 } })
check('últimos cadastros, do mais novo', live.signups.map(s => s.email), ['b@x.com', 'c@x.com', 'a@x.com'])
check('cada cadastro diz se está online, a origem e se confirmou', live.signups.map(s => [s.online, s.platform, s.confirmed]), [[true, 'google_play', false], [false, 'app_store', true], [true, 'web', true]])
check('limite da lista', buildLive({ users, origins, now, limit: 1 }).signups.length, 1)
check('ninguém online', buildLive({ users: [], origins: [], now }).online.total, 0)

// O app renova o sinal com a tela na frente.
const app = src('src/App.jsx')
check('o app manda o sinal a cada 2 min com o app na frente', /useAtualizarSozinho\(\(\) => recordPresence\(authUser\?\.id\), \{ intervalMs: PRESENCE_INTERVAL_MS/.test(app), true)
const { presenceDue, PRESENCE_INTERVAL_MS } = await import('../src/analytics/accountPlatform.js').catch(() => ({}))
if (presenceDue) {
  check('sinal a cada 2 min', PRESENCE_INTERVAL_MS, 120000)
  check('não manda dois sinais em menos de 1 min', [presenceDue(30000, 0), presenceDue(60000, 0)], [false, true])
} else {
  const plat = src('src/analytics/accountPlatform.js')
  check('sinal a cada 2 min e no máximo um por minuto', /PRESENCE_INTERVAL_MS = 2 \* 60 \* 1000/.test(plat) && /minGapMs = 60 \* 1000/.test(plat), true)
}

// Servidor e painel.
const api = src('api/admin/live.js')
check('só admin (com a segunda etapa quando ligada), e cada chamada fica no registro de acesso (devolve e-mails)', /requireAdmin\(req, res\)/.test(api) && !/log: false/.test(api) && !/allowCampaignViewer/.test(api), true)
check('lê só quem deu sinal na janela', /\.gte\('last_seen_at', sinceIso\)/.test(api), true)
const desk = src('src/screens/AdminScreen.jsx'), mob = src('src/screens/AdminMobileShell.jsx')
check('online agora na Visão geral (computador e celular)', [/<LiveCard lang=\{lang\} show="online" \/>/.test(desk), /<LiveCard lang=\{lang\} compact show="online" \/>/.test(mob)], [true, true])
check('últimos cadastros na aba Usuários, não na Visão geral', [/<LiveCard lang=\{lang\} show="signups" \/>/.test(desk.slice(desk.indexOf('function UsersSection'))), /<LiveCard lang=\{lang\} compact show="signups" \/>/.test(mob.slice(mob.indexOf('function PeopleMobile'))), (desk.match(/show="signups"/g) ?? []).length, (mob.match(/show="signups"/g) ?? []).length], [true, true, 1, 1])
check('o cartão se atualiza sozinho a cada minuto', /useAtualizarSozinho\(load, \{ intervalMs: 60000 \}\)/.test(src('src/admin/LiveCard.jsx')), true)
for (const lang of ['pt', 'en']) {
  const k = ['onlineTitle', 'onlineOne', 'onlineMany', 'onlineHint', 'onlineChip', 'signupsTitle', 'justNow', 'minutesAgo', 'hoursAgo', 'empty', 'loading', 'loadError']
  check(`textos (${lang})`, k.filter(x => typeof STRINGS[lang].admin?.live?.[x] !== 'string'), [])
}

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
