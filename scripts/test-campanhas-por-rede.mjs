// Testa as campanhas separadas por rede (migração 0126): um código por rede
// (VD01 → VD01ME, VD01TK, VD01WB), o relatório juntando as redes debaixo
// do anúncio, a planilha, o servidor e a tela.
import { readFileSync } from 'node:fs'
import { channelCodes, channelCode, validateLink, buildReport, reportCsvRows, CHANNEL_CODE_MAX } from '../src/admin/campaignMath.js'
import { STRINGS } from '../src/i18n/translations.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) falhas++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${label}`)
  if (!ok) console.log(`   esperado: ${JSON.stringify(expected)}\n   veio:     ${JSON.stringify(actual)}`)
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

check('códigos por rede', channelCodes('VD01'), [{ channel: 'meta', code: 'VD01ME' }, { channel: 'tiktok', code: 'VD01TK' }, { channel: 'web', code: 'VD01WB' }])
check('código de uma rede; rede desconhecida não gera código', [channelCode('VD01', 'tiktok'), channelCode('VD01', 'youtube')], ['VD01TK', ''])
check('com redes, o código vai até 10 (com as 2 letras, 12)', [CHANNEL_CODE_MAX, validateLink({ name: 'x', code: 'ABCDEFGHIJ', channels: true }), validateLink({ name: 'x', code: 'ABCDEFGHIJK', channels: true }), validateLink({ name: 'x', code: 'ABCDEFGHIJK' })], [10, 'ok', 'code', 'ok'])
check('com redes, recusa se o código de uma rede já existe', [validateLink({ name: 'x', code: 'VD01', channels: true }, ['VD01TK']), validateLink({ name: 'x', code: 'VD01' }, ['VD01TK'])], ['taken', 'ok'])

const links = [
  { code: 'VD01', name: 'Vídeo', created_at: '2026-12-01T12:00:00Z', archived_at: null, parent_code: null, channel: null },
  { code: 'VD01ME', name: 'Vídeo', created_at: '2026-12-01T12:00:00Z', archived_at: null, parent_code: 'VD01', channel: 'meta' },
  { code: 'VD01TK', name: 'Vídeo', created_at: '2026-12-01T12:00:00Z', archived_at: null, parent_code: 'VD01', channel: 'tiktok' },
  { code: 'VD01WB', name: 'Vídeo', created_at: '2026-12-01T12:00:00Z', archived_at: null, parent_code: 'VD01', channel: 'web' },
  { code: 'BIO', name: 'Bio', created_at: '2026-11-01T12:00:00Z', archived_at: null },
]
const daily = [
  { code: 'VD01ME', day: '2026-12-10', visits: 100, signups: 10 },
  { code: 'VD01TK', day: '2026-12-10', visits: 60, signups: 3 },
  { code: 'VD01WB', day: '2026-12-11', visits: 20, signups: 2 },
  { code: 'BIO', day: '2026-12-11', visits: 40, signups: 4 },
]
const accounts = [{ code: 'VD01ME', day: '2026-12-10', trialDay: '2026-12-10', trial: true, paid: true, converted: true }]
const r = buildReport({ links, daily, accounts })
check('as redes saem da lista e entram no anúncio', r.rows.map(x => x.code), ['VD01', 'BIO'])
const vd = r.rows.find(x => x.code === 'VD01')
check('o anúncio mostra a soma das redes', [vd.visits, vd.signups, vd.trials, vd.paid, vd.signupRate], [180, 15, 1, 1, 8.3])
check('cada rede com os próprios números, na ordem Meta, TikTok, Web', vd.channels.map(c => [c.channel, c.code, c.visits, c.signups]), [['meta', 'VD01ME', 100, 10], ['tiktok', 'VD01TK', 60, 3], ['web', 'VD01WB', 20, 2]])
check('a rede leva o link dela', vd.channels[0].link, 'https://jesuscorner.app/?c=VD01ME')
check('o total geral não conta nada duas vezes', [r.totals.visits, r.totals.signups], [220, 19])
const comProprio = buildReport({ links, daily: [...daily, { code: 'VD01', day: '2026-12-12', visits: 5, signups: 1 }] })
const vd2 = comProprio.rows.find(x => x.code === 'VD01')
check('código do anúncio usado direto aparece como "Sem rede" e entra na soma', [vd2.visits, vd2.channels.map(c => c.channel)], [185, ['meta', 'tiktok', 'web', 'other']])
check('anúncio comum não ganha redes', r.rows.find(x => x.code === 'BIO').channels, undefined)

const csv = reportCsvRows(r, { code: 'Código', name: 'Nome', link: 'Link', channel: 'Rede', allChannels: 'Todas as redes', channelName: ch => ({ meta: 'Meta', tiktok: 'TikTok', web: 'Web' })[ch], received: () => 'R', refunded: () => 'E' })
check('planilha: coluna Rede, o anúncio e uma linha por rede', [csv[0].slice(0, 4), csv.slice(1, 5).map(l => [l[0], l[2]])], [['Código', 'Nome', 'Rede', 'Link'], [['VD01', 'Todas as redes'], ['VD01ME', 'Meta'], ['VD01TK', 'TikTok'], ['VD01WB', 'Web']]])

const mig = src('supabase/migrations/0126_campanhas_por_rede.sql')
check('migração: colunas, redes aceitas, par anúncio/rede e uma rede por anúncio', [
  /add column if not exists parent_code text references public\.campaign_links \(code\) on delete cascade/.test(mig),
  /channel in \('meta', 'tiktok', 'web'\)/.test(mig),
  /\(parent_code is null\) = \(channel is null\)/.test(mig),
  /create unique index if not exists campaign_links_parent_channel_idx\s+on public\.campaign_links \(parent_code, channel\)/.test(mig),
], [true, true, true, true])

const api = src('api/admin/campaigns.js')
check('servidor: lê a rede, cria as redes junto (ou desfaz) e arquiva junto', [
  /select\('code, name, created_at, archived_at, parent_code, channel'\)/.test(api),
  /parent_code: code, channel: k\.channel/.test(api),
  /if \(kidsErr\) \{\n\s*await supabaseAdmin\.from\('campaign_links'\)\.delete\(\)\.eq\('code', code\)/.test(api),
  /\.or\(`code\.eq\.\$\{code\},parent_code\.eq\.\$\{code\}`\)/.test(api),
  /if \(!isValidCode\(code\)\) return res\.status\(400\)/.test(api),
], [true, true, true, true, true])

const tela = src('src/admin/CampaignsSection.jsx')
check('tela: opção ao criar (marcada), linhas por rede e links de cada rede', [
  /useState\(true\)/.test(tela.slice(tela.indexOf('function CreateLinkDialog'))),
  /channels: byChannel/.test(tela),
  /r\.channels\.map\(ch => \(\{ id: `\$\{r\.code\}\|\$\{ch\.code\}`, row: ch, ad: ch, sub: true \}\)\)/.test(tela),
  /function ChannelCell/.test(tela),
], [true, true, true, true])
for (const lang of ['pt', 'en']) {
  const c = STRINGS[lang].admin.campaigns
  check(`textos (${lang})`, [['byChannelLabel', 'byChannelHint', 'codeHintChannels', 'channelsCount', 'copySite', 'createdChannelsText', 'createdChannelsHint', 'csvChannel', 'allChannels'].filter(k => typeof c[k] !== 'string'), Object.keys(c.channel)], [[], ['meta', 'tiktok', 'web', 'other']])
}

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
