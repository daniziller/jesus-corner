// Campanhas: códigos, links e o relatório por código (src/admin/campaignMath.js).
import fs from 'node:fs'
import { normalizeCode, isValidCode, cleanName, validateLink, suggestCode, campaignLink, codeFromSearch, sinceDay, buildReport, reportCsvRows } from '../src/admin/campaignMath.js'

let falhas = 0
function check(nome, obtido, esperado) {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado)
  if (!ok) falhas++
  console.log(`${ok ? 'OK  ' : 'FALHOU'} ${nome}${ok ? '' : `\n       obtido:   ${JSON.stringify(obtido)}\n       esperado: ${JSON.stringify(esperado)}`}`)
}
const ler = p => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// ── Código ──────────────────────────────────────────────────────────────
check('código: maiúsculas, sem acento, só letras e números', ['vd 01', 'Vd-01', 'vídeo1', '  bio  '].map(normalizeCode), ['VD01', 'VD01', 'VIDEO1', 'BIO'])
check('código: no máximo 12 caracteres', normalizeCode('ABCDEFGHIJKLMNOP'), 'ABCDEFGHIJKL')
check('código válido tem de 2 a 12 letras ou números', ['VD01', 'A', '', 'vd01', 'VD_01', 'ABCDEFGHIJKL', 'ABCDEFGHIJKLM'].map(isValidCode), [true, false, false, false, false, true, false])
check('nome: espaços a mais saem e o tamanho é limitado', [cleanName('  Vídeo   de  demonstração '), cleanName('x'.repeat(200)).length], ['Vídeo de demonstração', 80])
check('criar link: precisa de nome', validateLink({ name: '  ', code: 'VD01' }), 'name')
check('criar link: código fora do formato', validateLink({ name: 'Vídeo', code: 'vd-01' }), 'code')
check('criar link: código já usado não pode repetir', validateLink({ name: 'Vídeo', code: 'VD01' }, ['VD01']), 'taken')
check('criar link: tudo certo', validateLink({ name: 'Vídeo', code: 'VD02' }, ['VD01']), 'ok')

// ── Sugestão de código ──────────────────────────────────────────────────
check('sugestão: iniciais do nome + 01', suggestCode('Vídeo de demonstração'), 'VD01')
check('sugestão: pula os códigos que já existem', suggestCode('Vídeo de demonstração', ['VD01', 'VD02']), 'VD03')
check('sugestão: nome de uma palavra só', suggestCode('Bio'), 'BX01')
check('sugestão: sem nome ainda', suggestCode(''), 'AD01')
check('a sugestão é sempre um código válido', ['Vídeo de demonstração', 'Bio', '', '123 teste', 'Ação de Natal · Reels'].map(n => isValidCode(suggestCode(n))), [true, true, true, true, true])

// ── Link ────────────────────────────────────────────────────────────────
check('link da página inicial', campaignLink('VD01'), 'https://jesuscorner.app/?c=VD01')
check('link de outra página do site', campaignLink('VD01', '/instalar'), 'https://jesuscorner.app/instalar?c=VD01')
check('ler o código do endereço', [codeFromSearch('?c=VD01'), codeFromSearch('?utm_source=meta&c=vd01'), codeFromSearch('?c='), codeFromSearch(''), codeFromSearch('?c=VD-01'), codeFromSearch('?c=<script>')], ['VD01', 'VD01', '', '', '', ''])

// ── Período ─────────────────────────────────────────────────────────────
check('7 dias contam o dia de hoje', sinceDay(7, '2026-12-15'), '2026-12-09')
check('desde o começo: sem corte', sinceDay(0, '2026-12-15'), null)

// ── Relatório ───────────────────────────────────────────────────────────
const links = [
  { code: 'VD01', name: 'Vídeo de demonstração', created_at: '2026-12-10T10:00:00Z', archived_at: null },
  { code: 'BIO', name: 'Link da bio', created_at: '2026-12-01T10:00:00Z', archived_at: null },
  { code: 'OLD1', name: 'Campanha antiga', created_at: '2026-11-01T10:00:00Z', archived_at: '2026-12-01T00:00:00Z' },
]
const daily = [
  { code: 'VD01', visits: 100, signups: 12 },
  { code: 'VD01', visits: 50, signups: 8 },
  { code: 'BIO', visits: 40, signups: 3 },
  { code: 'XX99', visits: 999, signups: 999 }, // código que não existe: ignorado
]
const accounts = [
  { code: 'VD01', trial: true, paid: true },
  { code: 'VD01', trial: true, paid: false },
  { code: 'VD01', trial: false, paid: false },
  { code: 'BIO', trial: true, paid: false },
]
const rel = buildReport({ links, daily, accounts })
check('uma linha por código cadastrado, arquivados no fim', rel.rows.map(r => r.code), ['VD01', 'BIO', 'OLD1'])
const vd = rel.rows[0]
check('VD01: visitas, cadastros, autorizados, testes e pagantes', [vd.visits, vd.signups, vd.linked, vd.trials, vd.paid], [150, 20, 3, 2, 1])
check('VD01: taxa de cadastro sobre as visitas', vd.signupRate, 13.3)
check('VD01: taxa de assinatura sobre quem autorizou', vd.paidRate, 33.3)
check('o link vem junto de cada linha', vd.link, 'https://jesuscorner.app/?c=VD01')
check('código sem movimento aparece zerado, sem taxa', [rel.rows[2].visits, rel.rows[2].signups, rel.rows[2].signupRate, rel.rows[2].paidRate], [0, 0, null, null])
check('totais somam todas as linhas', rel.totals, { visits: 190, signups: 23, linked: 4, trials: 3, paid: 1, signupRate: 12.1, paidRate: 25 })
check('cadastros nunca ficam abaixo das contas autorizadas', buildReport({ links, daily: [], accounts }).rows.find(r => r.code === 'VD01').signups, 3)
check('sem links: relatório vazio', buildReport({}), { rows: [], totals: { visits: 0, signups: 0, linked: 0, trials: 0, paid: 0, signupRate: null, paidRate: null } })
const semPessoas = JSON.stringify(rel)
check('o relatório não leva id de conta, e-mail nem nome de pessoa', /user_id|email|@/.test(semPessoas), false)

// ── CSV ─────────────────────────────────────────────────────────────────
const csv = reportCsvRows(rel, ['Código', 'Anúncio', 'Link', 'Visitas', 'Cadastros', 'Autorizaram', 'Testes', 'Assinaturas'])
check('CSV: cabeçalho + uma linha por código', [csv.length, csv[1]], [4, ['VD01', 'Vídeo de demonstração', 'https://jesuscorner.app/?c=VD01', 150, 20, 3, 2, 1]])

// ── Banco e servidor ────────────────────────────────────────────────────
const sql = ler('supabase/migrations/0103_campanhas.sql')
check('a migration cria as tabelas fechadas (RLS sem policy)', [/create table if not exists public\.campaign_links/.test(sql), /create table if not exists public\.campaign_daily/.test(sql), (sql.match(/enable row level security/g) ?? []).length, /create policy/.test(sql)], [true, true, 2, false])
check('o formato do código é o mesmo no banco e no app', /check \(code ~ '\^\[A-Z0-9\]\{2,12\}\$'\)/.test(sql), true)
const api = ler('api/admin/campaigns.js')
check('o servidor exige acesso ao painel e usa as mesmas contas', [/requireCampaignAccess\(req, res\)/.test(api), /buildReport\(/.test(api), /validateLink\(/.test(api)], [true, true, true])
check('o servidor nunca devolve conta, e-mail ou nome de pessoa', /user_id\s*:|email\s*:/.test(api.split('return res.status(200)').slice(1).join('')), false)

// ── Passo 2: o código chega ao cadastro ─────────────────────────────────
const { storedCampaign, parseStoredCampaign, searchWithoutCampaign, CAMPAIGN_TTL_DAYS } = await import('../src/analytics/campaignCode.js')
const DIA = 24 * 60 * 60 * 1000
const agora = Date.UTC(2026, 11, 15)
check('código guardado no aparelho vale por 30 dias', [
  CAMPAIGN_TTL_DAYS,
  parseStoredCampaign(storedCampaign('VD01', agora), agora + 29 * DIA),
  parseStoredCampaign(storedCampaign('VD01', agora), agora + 31 * DIA),
], [30, 'VD01', ''])
check('aparelho: lixo, formato errado ou data no futuro não viram código', [
  parseStoredCampaign('', agora), parseStoredCampaign('{', agora), parseStoredCampaign('"VD01"', agora),
  parseStoredCampaign(JSON.stringify({ code: 'vd-01', at: agora }), agora),
  parseStoredCampaign(storedCampaign('VD01', agora + DIA), agora),
], ['', '', '', '', ''])
check('o ?c= sai do endereço e o resto fica', [searchWithoutCampaign('?c=VD01'), searchWithoutCampaign('?c=VD01&lang=en'), searchWithoutCampaign('?checkout=success')], ['', '?lang=en', '?checkout=success'])
const main = ler('src/main.jsx')
check('o app guarda o código ao abrir, antes de montar a tela', main.indexOf('captureCampaignFromUrl()\n') > 0 && main.indexOf('captureCampaignFromUrl()\n') < main.indexOf('createRoot('), true)

// A caixa do cadastro
const caixas = ler('src/privacy/ConsentChoices.jsx')
check('a caixa de campanhas nasce desmarcada e só aparece para quem veio de anúncio', [
  /EMPTY_CHOICES = \{[^}]*campaign: false/.test(caixas),
  /\{campaign && <Row checked=\{!!value\.campaign\}/.test(caixas),
  /campaign = false \}\)/.test(caixas),
], [true, true, true])
check('a caixa de campanhas não é obrigatória', /return c\.adult && c\.terms && c\.sensitive\n/.test(caixas), true)
check('o código só segue no registro quando existe', /\.\.\.\(campaignCode \? \[\{ purpose: PURPOSES\.CAMPAIGN_MEASUREMENT, granted: !!c\.campaign, campaignCode \}\] : \[\]\)/.test(caixas), true)
check('cadastro e entrada por Google/Apple mostram a caixa; a tela de política nova, não', [
  /campaign=\{!!campaignCode\}/.test(ler('src/screens/SignupScreen.jsx')),
  /campaign=\{!!campaignCode\}/.test(ler('src/screens/LoginScreen.jsx')),
  /campaign/.test(ler('src/screens/ConsentRefreshScreen.jsx')),
], [true, true, false])
const consent = ler('src/privacy/consent.js')
check('depois de enviado (ou guardado para a primeira entrada), o código sai do aparelho', (consent.match(/if \(carriesCampaign\) clearCampaignCode\(\)/g) ?? []).length, 2)
check('Privacidade: só quem autorizou vê a opção, e desligar não tem volta', [
  /if \(latest\[PURPOSES\.CAMPAIGN_MEASUREMENT\]\?\.granted\) state\[PURPOSES\.CAMPAIGN_MEASUREMENT\] = true/.test(consent),
  /disabled=\{!campaign \|\| busy === PURPOSES\.CAMPAIGN_MEASUREMENT\}/.test(ler('src/screens/ProfileScreen.jsx')),
], [true, true])

// O servidor
const { planCampaignConsent, applyCampaignPlan, hasCampaignAnswer, isActiveCampaign, SIGNUP_WINDOW_DAYS } = await import('../api/_lib/campaignConsent.js')
const criada = new Date(agora - 2 * DIA).toISOString()
const plano = (record, extra = {}) => planCampaignConsent({ record, userCreatedAt: criada, alreadyAnswered: false, now: agora, ...extra })
check('sem caixa de campanha no envio, nada acontece', plano(undefined), { kind: 'none' })
check('conta nova que autorizou: soma o cadastro e guarda o código', plano({ granted: true, campaignCode: 'VD01' }), { kind: 'signup', code: 'VD01', link: true })
check('conta nova que NÃO autorizou: soma o cadastro, sem guardar na conta', plano({ granted: false, campaignCode: 'VD01' }), { kind: 'signup', code: 'VD01', link: false })
check('código fora do formato é descartado', [plano({ granted: true, campaignCode: 'vd01' }), plano({ granted: true, campaignCode: 'VD 01' }), plano({ granted: true, campaignCode: 123 })].map(p => p.kind), ['drop', 'drop', 'drop'])
check(`conta com mais de ${SIGNUP_WINDOW_DAYS} dias não conta como cadastro do anúncio`, plano({ granted: true, campaignCode: 'VD01' }, { userCreatedAt: new Date(agora - 8 * DIA).toISOString() }).kind, 'drop')
check('cada conta conta uma vez só', plano({ granted: true, campaignCode: 'VD01' }, { alreadyAnswered: true }).kind, 'drop')
check('desligar em Privacidade (sem código, desmarcada) retira', plano({ granted: false }), { kind: 'revoke' })
check('religar sem código não grava nada', plano({ granted: true }).kind, 'drop')

// Banco de mentira: registra o que foi pedido.
function fakeDb({ origin = null, link = null, answers = [], insertFails = false } = {}) {
  const log = []
  const state = { origin: origin ? { ...origin } : null }
  return {
    log, state,
    rpc: async (fn, args) => { log.push(['rpc', fn, args]); return { error: null } },
    from: table => {
      const q = { op: 'select' }
      q.select = () => q
      q.limit = () => Promise.resolve({ data: answers, error: null })
      q.maybeSingle = async () => ({ data: link, error: null })
      q.update = values => { q.op = 'update'; q.values = values; return q }
      q.insert = async values => {
        log.push(['insert', table, values])
        if (insertFails) { state.origin = { user_id: values.user_id, signup_platform: 'web' }; return { error: { message: 'duplicate key' } } }
        state.origin = { ...values }
        return { error: null }
      }
      q.eq = () => q
      q.then = (resolve, reject) => {
        if (q.op !== 'update') return Promise.resolve({ data: [], error: null }).then(resolve, reject)
        log.push(['update', table, q.values])
        if (!state.origin) return Promise.resolve({ data: [], error: null }).then(resolve, reject)
        Object.assign(state.origin, q.values)
        return Promise.resolve({ data: [{ user_id: 'u1' }], error: null }).then(resolve, reject)
      }
      return q
    },
  }
}
let db = fakeDb({ origin: { user_id: 'u1', signup_platform: 'google_play' } })
await applyCampaignPlan(db, 'u1', { kind: 'signup', code: 'VD01', link: true }, 'web')
check('autorizou: soma o cadastro e grava o código na linha de origem que já existia', [db.log[0], db.state.origin], [['rpc', 'record_campaign_signup', { p_code: 'VD01' }], { user_id: 'u1', signup_platform: 'google_play', campaign_code: 'VD01' }])
db = fakeDb()
await applyCampaignPlan(db, 'u1', { kind: 'signup', code: 'VD01', link: true }, 'google_play')
check('autorizou e a linha de origem ainda não existia: cria com a plataforma do app', db.state.origin, { user_id: 'u1', signup_platform: 'google_play', last_platform: 'google_play', campaign_code: 'VD01' })
db = fakeDb()
await applyCampaignPlan(db, 'u1', { kind: 'signup', code: 'VD01', link: true }, 'qualquer-coisa')
check('plataforma desconhecida vira "unknown"', [db.state.origin.signup_platform, db.state.origin.last_platform], ['unknown', null])
db = fakeDb({ insertFails: true })
await applyCampaignPlan(db, 'u1', { kind: 'signup', code: 'VD01', link: true }, 'web')
check('o app criou a linha no meio do caminho: atualiza de novo, sem trocar a origem', db.state.origin, { user_id: 'u1', signup_platform: 'web', campaign_code: 'VD01' })
db = fakeDb({ origin: { user_id: 'u1', signup_platform: 'web' } })
await applyCampaignPlan(db, 'u1', { kind: 'signup', code: 'VD01', link: false }, 'web')
check('não autorizou: só a soma, nada na conta', [db.log.length, db.state.origin], [1, { user_id: 'u1', signup_platform: 'web' }])
db = fakeDb({ origin: { user_id: 'u1', signup_platform: 'web', campaign_code: 'VD01' } })
await applyCampaignPlan(db, 'u1', { kind: 'revoke' }, 'web')
check('retirada: o código sai da conta e nada é somado', [db.state.origin.campaign_code, db.log.some(l => l[0] === 'rpc')], [null, false])
db = fakeDb(); await applyCampaignPlan(db, 'u1', { kind: 'drop' }, 'web'); await applyCampaignPlan(db, 'u1', { kind: 'none' }, 'web')
check('descartado ou sem campanha: o banco não é tocado', db.log, [])
check('conferências antes de gravar', [
  await hasCampaignAnswer(fakeDb({ answers: [{ id: 'x' }] }), 'u1'), await hasCampaignAnswer(fakeDb(), 'u1'),
  await isActiveCampaign(fakeDb({ link: { code: 'VD01', archived_at: null } }), 'VD01'),
  await isActiveCampaign(fakeDb({ link: { code: 'VD01', archived_at: '2026-12-01' } }), 'VD01'),
  await isActiveCampaign(fakeDb(), 'VD99'),
], [true, false, true, false, false])

const registro = ler('api/record-consent.js')
check('o registro de consentimento aceita a finalidade nova e decide antes de gravar', [
  /'weekly_email', CAMPAIGN_PURPOSE\]/.test(registro),
  registro.indexOf('planCampaignConsent(') < registro.indexOf("from('consents').insert(rows)"),
  registro.indexOf('applyCampaignPlan(') > registro.indexOf("from('consents').insert(rows)"),
], [true, true, true])
check('caixa descartada não entra no histórico de consentimento', /campaignPlan\.kind === 'drop' \? consents\.filter\(c => c\.purpose !== CAMPAIGN_PURPOSE\) : consents/.test(registro), true)
check('o código nunca é gravado na tabela de consentimentos', /campaignCode|campaign_code/.test(registro.slice(registro.indexOf('const rows = toRecord.map'), registro.indexOf("from('consents').insert(rows)"))), false)

// O banco
check('visita: qualquer um soma (o site não tem login); cadastro: só o servidor', [
  /grant execute on function public\.record_campaign_visit\(text\) to anon, authenticated/.test(sql),
  /revoke execute on function public\.record_campaign_signup\(text\) from public, anon, authenticated/.test(sql),
  /grant execute on function public\.record_campaign_signup\(text\) to service_role/.test(sql),
], [true, true, true])
check('as duas somas só valem para código cadastrado e ativo', (sql.match(/where l\.code = p_code and l\.archived_at is null/g) ?? []).length, 2)
check('as somas não devolvem nada (não dá para descobrir códigos por elas)', (sql.match(/returns void/g) ?? []).length, 2)
check('a finalidade nova entra na lista do banco, com as antigas', /'ai_processing', 'weekly_email',\n\s*'campaign_measurement'/.test(sql), true)

// ── Passo 4: direitos de quem autorizou ─────────────────────────────────
check('exportação de dados traz o código do anúncio guardado na conta', /'account_origin', '[^']*campaign_code'/.test(ler('api/export-my-data.js')), true)
check('excluir a conta leva o código junto (a linha de origem cai em cascata)', /user_id uuid primary key references auth\.users \(id\) on delete cascade/.test(ler('supabase/migrations/0100_origem_da_conta.sql')), true)
check('apagar um link do painel não apaga conta nenhuma (o código só sai dela)', /campaign_code text references public\.campaign_links \(code\) on delete set null/.test(sql), true)
const colunasDaSoma = sql.slice(sql.indexOf('create table if not exists public.campaign_daily'), sql.indexOf('alter table public.campaign_daily'))
check('as somas por anúncio não têm coluna de pessoa', /user_id|email|uuid/.test(colunasDaSoma), false)
check('a caixa do cadastro diz o que a agência vê e onde retirar, nos dois idiomas', (ler('src/i18n/translations.js').match(/agreeToCampaign: '[^\n]*(apenas totais|only sees totals)[^\n]*(Privacidade|Privacy)\./g) ?? []).length, 2)

console.log(falhas ? `\n${falhas} teste(s) falharam.` : '\nTodos os testes de campanhas passaram.')
process.exit(falhas ? 1 : 0)
