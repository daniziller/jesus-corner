// Testa a aba Marketing do painel (api/_lib/marketingView.js e a ligação):
// cadastros e origem, uso, retenção, funil e testes/assinantes — só totais,
// sem dados de pessoas e sem dinheiro; aberta ao admin e à agência.
import { readFileSync } from 'node:fs'
import { buildMarketing, cleanPeriod, brDay } from '../api/_lib/marketingView.js'
import { STRINGS } from '../src/i18n/translations.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) falhas++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${label}`)
  if (!ok) console.log(`   esperado: ${JSON.stringify(expected)}\n   veio:     ${JSON.stringify(actual)}`)
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// "Agora": 23/12/2026 15:00 em Brasília (18:00 UTC), uma quarta.
const now = new Date('2026-12-23T18:00:00Z')
const at = (day, hour = 12) => new Date(`${day}T${String(hour + 3).padStart(2, '0')}:00:00Z`).toISOString()

check('dia no fuso de Brasília (23h de Brasília ainda é o mesmo dia)', [brDay('2026-12-24T02:30:00Z'), brDay('2026-12-24T03:30:00Z')], ['2026-12-23', '2026-12-24'])
check('período só 7, 30 ou 90', [cleanPeriod(7), cleanPeriod('90'), cleanPeriod(365), cleanPeriod(undefined)], [7, 90, 30, 30])

const users = [
  { id: 'a', created_at: at('2026-12-23') },        // hoje, pelo site
  { id: 'b', created_at: at('2026-12-20') },        // Google Play
  { id: 'c', created_at: at('2026-12-15') },        // App Store
  { id: 'd', created_at: at('2026-12-10') },        // sem origem registrada
  { id: 'e', created_at: at('2026-11-30') },        // período anterior (7 d)
  { id: 'f', created_at: at('2026-12-01') },
]
const origins = [
  { user_id: 'a', signup_platform: 'web', last_seen_at: new Date(now.getTime() - 2 * 60000).toISOString() },
  { user_id: 'b', signup_platform: 'google_play', last_seen_at: new Date(now.getTime() - 30 * 60000).toISOString() },
  { user_id: 'c', signup_platform: 'app_store', last_seen_at: null },
  { user_id: 'e', signup_platform: 'web', last_seen_at: null },
  { user_id: 'f', signup_platform: 'web', last_seen_at: null },
]
const activity = [
  { user_id: 'a', day: '2026-12-23' },
  { user_id: 'b', day: '2026-12-21' }, { user_id: 'b', day: '2026-12-23' }, // voltou no dia 1 e no 3
  { user_id: 'c', day: '2026-12-16' }, { user_id: 'c', day: '2026-12-22' }, // dia 1 e dia 7
  { user_id: 'd', day: '2026-12-11' },                                      // só dia 1
  { user_id: 'e', day: '2026-12-01' },                                      // dia 1
]
const funnelEvents = [
  { session_id: 's1', step: 'welcome', created_at: at('2026-12-20') },
  { session_id: 's1', step: 'welcome', created_at: at('2026-12-20', 13) }, // repetido não conta 2x
  { session_id: 's2', step: 'welcome', created_at: at('2026-12-21') },
  { session_id: 's3', step: 'welcome', created_at: at('2026-12-22') },
  { session_id: 's4', step: 'welcome', created_at: at('2026-12-22') },
  { session_id: 's1', step: 'signup_completed', created_at: at('2026-12-20') },
  { session_id: 's9', step: 'welcome', created_at: at('2026-11-01') },     // fora do período
]
const trials = [
  { user_id: 'b', started_at: at('2026-12-01'), ends_at: at('2026-12-04') }, // terminou e assinou
  { user_id: 'c', started_at: at('2026-12-05'), ends_at: at('2026-12-08') }, // terminou sem assinar
  { user_id: 'a', started_at: at('2026-12-23'), ends_at: at('2026-12-26') }, // em teste
]
const subs = [
  { user_id: 'b', access_type: 'recurring', status: 'active', created_at: at('2026-12-04'), amount_cents: 1990 },
  { user_id: 'x', access_type: 'recurring', status: 'canceled', created_at: at('2026-10-01') },
  { user_id: 'y', access_type: 'lifetime', status: 'active', created_at: at('2026-12-10') }, // cortesia não conta
]

const m = buildMarketing({ users, origins, activity, funnelEvents, trials, subs, now, days: 7 })
check('cadastros no período (17–23/12) e no anterior (10–16/12)', [m.signups.inPeriod, m.signups.prevPeriod, m.signups.total], [2, 2, 6])
check('cadastros por dia: 7 dias, o último é hoje', [m.signups.byDay.length, m.signups.byDay.at(-1)], [7, { day: '2026-12-23', count: 1 }])
check('variação sobre o período anterior', m.signups.changePct, 0)
check('sem cadastros antes: sem comparação', buildMarketing({ users: users.slice(0, 2), now, days: 7 }).signups.changePct, null)
check('origem das contas novas do período', m.signups.byPlatform, { web: 1, google_play: 1, app_store: 0, unknown: 0 })
const m30 = buildMarketing({ users, origins, activity, funnelEvents, trials, subs, now, days: 30 })
check('origem em 30 d, com a conta sem registro', m30.signups.byPlatform, { web: 3, google_play: 1, app_store: 1, unknown: 1 })
check('uso: online agora (5 min), hoje, 7 d, 30 d', [m.usage.onlineNow, m.usage.activeToday, m.usage.active7d, m.usage.active30d], [1, 2, 3, 5])
check('voltou no dia 1: b, c, d, e e f (f sem volta) — "a" ainda não teve o dia 1', m.retention.d1, { base: 5, pct: 80 })
check('voltou no dia 3: só b, entre quem já tem 3 dias', m.retention.d3, { base: 5, pct: 20 })
check('voltou no dia 7: só c (b ainda não tem 7 dias)', m.retention.d7, { base: 4, pct: 25 })
const semanaC = m.retention.cohorts.find(c => c.weekStart === '2026-12-14')
check('turma da semana de 14/12 (c e b): só c já tem a 1ª semana fechada, e usou', semanaC, { weekStart: '2026-12-14', size: 2, weeks: [100, null, null, null] })
check('8 turmas semanais, a última é a semana de hoje', [m.retention.cohorts.length, m.retention.cohorts.at(-1).weekStart], [8, '2026-12-21'])
check('funil: sessões distintas no período', m.funnel.map(f => [f.step, f.count, f.pct]), [['welcome', 4, 100], ['result', 0, 0], ['signup', 0, 0], ['signup_completed', 1, 25], ['checkout_started', 0, 0]])
check('testes e assinantes em 30 d (sem cortesia)', m30.premium, { trialsStarted: 3, trialsActive: 1, trialsEnded: 2, trialsConverted: 1, conversionPct: 50, subscribersActive: 1, newSubscribers: 1 })

// Nada de pessoas nem de dinheiro na resposta.
const json = JSON.stringify(m30)
check('a resposta não leva ids, e-mails nem valores', [/"[abcdefxy]"/.test(json), /@/.test(json), /amount|cents|mrr|revenue|price/i.test(json)], [false, false, false])
check('base vazia não quebra', buildMarketing({ now, days: 30 }).retention.d1, { base: 0, pct: null })

const api = src('api/admin/marketing.js')
check('endpoint aberto ao admin e à agência, sem ler e-mail nem valores', [/requireCampaignAccess\(req, res\)/.test(api), /amount_cents|currency|email/.test(api)], [true, false])
// Dois painéis separados: Admin (só a superadmin) e Marketing (ela e a agência).
const app = src('src/App.jsx'), painelMk = src('src/screens/CampaignsPanelScreen.jsx'), painelAdmin = src('src/screens/AdminScreen.jsx')
check('Campanhas e Marketing ficam no painel de Marketing, e não dentro do Admin', [
  /<CampaignsSection lang=\{lang\} compact=\{!isDesktop\} api=\{campaignsApi\} \/>/.test(painelMk),
  /<MarketingSection lang=\{lang\} compact=\{!isDesktop\} fetchMarketing=\{fetchMarketing\} \/>/.test(painelMk),
  /CampaignsSection|MarketingSection/.test(src('src/admin/AreaDetalhe.jsx') + painelAdmin),
], [true, true, false])
check('Admin só abre para a superadmin; Marketing, para ela e a agência', [
  (app.match(/\{ admin: </g) ?? []).length, /\.\.\.\(isAdmin \? \{ admin: </.test(app),
  (app.match(/\{ marketing: </g) ?? []).length, /\.\.\.\(isAdmin \|\| isCampaignViewer \? \{ marketing: <AdminMfaGate /.test(app),
], [1, true, 1, true])
check('a agência cai direto no Marketing ao entrar', [(app.match(/adminStatus === 'campaigns'\) setActiveTab\('marketing'\)/g) ?? []).length, /adminStatus === 'campaigns'\) setActiveTab\('admin'\)/.test(app)], [2, false])
check('a troca entre os painéis só aparece para a superadmin', [/onSwitchPanel=\{isAdmin \? setActiveTab : undefined\}/.test(app), /const panelSwitch = onSwitchPanel \? <PanelSwitch current="marketing"/.test(painelMk), /<PanelSwitch current="admin"/.test(painelAdmin)], [true, true, true])
for (const f of ['ProfileScreen', 'ProfileSheet']) {
  const perfil = src(`src/screens/${f}.jsx`)
  check(`${f}: Admin só para a superadmin; Marketing para as duas contas`, [/\{isAdmin && <Row icon="Wrench"[^\n]*\('admin'\)\} \/>\}/.test(perfil), /<Row icon="TrendingUp"[^\n]*\('marketing'\)\} last \/>/.test(perfil), /\(isAdmin \|\| isCampaignViewer\) && /.test(perfil)], [true, true, true])
}
for (const lang of ['pt', 'en']) {
  const mk = STRINGS[lang].admin.marketing
  const keys = ['title', 'subtitle', 'signupsTitle', 'usageTitle', 'retentionTitle', 'funnelTitle', 'premiumTitle', 'conversionOf']
  check(`textos (${lang})`, [keys.filter(k => typeof mk[k] !== 'string'), Object.keys(mk.funnel).length, typeof STRINGS[lang].admin.panels.marketing, typeof STRINGS[lang].admin.campaignsPanel.tab_marketing], [[], 5, 'string', 'string'])
}

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')

// Varredura 26/12: assinaturas novas pelos eventos 'new' (billing_events),
// não pela data da linha de subscriptions (nasce na cortesia).
{
  const nowV = new Date('2026-12-26T15:00:00Z')
  const subsV = [{ user_id: 'u1', access_type: 'recurring', status: 'active', created_at: '2026-10-01T12:00:00Z' }]
  const trialsV = [{ user_id: 'u1', started_at: '2026-12-10T12:00:00Z', ends_at: '2026-12-17T12:00:00Z' }]
  const newSubsV = [{ user_id: 'u1', occurred_at: '2026-12-17T13:00:00Z' }]
  const sem = buildMarketing({ subs: subsV, trials: trialsV, now: nowV, days: 30 }).premium
  const com = buildMarketing({ subs: subsV, trials: trialsV, newSubs: newSubsV, now: nowV, days: 30 }).premium
  check('cortesia em outubro, assinou em dezembro: conta como nova pelos eventos', [sem.newSubscribers, com.newSubscribers], [0, 1])
  check('e conta como teste convertido', [sem.trialsConverted, com.trialsConverted], [0, 1])
}

