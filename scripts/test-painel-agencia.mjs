// A conta da agência (CAMPAIGN_VIEWER_EMAILS) contra os endpoints DE VERDADE
// do painel: entra em Campanhas e no /check, e recebe 403 em todo o resto.
// Usa o Supabase de mentira dos testes de ponta a ponta para validar o token.
// node scripts/test-painel-agencia.mjs
import { readdirSync } from 'node:fs'
import { startFakeSupabase, ANON, SERVICE } from './e2e/fakeSupabase.mjs'

const PORT = 54000 + Math.floor(Math.random() * 900)
process.env.VITE_SUPABASE_URL = `http://127.0.0.1:${PORT}`
process.env.VITE_SUPABASE_ANON_KEY = ANON
process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE
process.env.ADMIN_EMAILS = 'dona@teste.dev'
process.env.CAMPAIGN_VIEWER_EMAILS = 'agencia@teste.dev'
delete process.env.ADMIN_REQUIRE_MFA
delete process.env.ADMIN_MFA_EXEMPT_EMAILS
// Chaves de mentira só para os módulos carregarem; nenhum pedido sai daqui
// (a agência é barrada antes, e nada do que passa chama esses serviços).
for (const k of ['STRIPE_SECRET_KEY', 'RESEND_API_KEY', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'CRON_SECRET']) process.env[k] ||= 'chave-de-teste'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}

const fake = await startFakeSupabase(PORT)
const jwt = aal => `x.${Buffer.from(JSON.stringify({ aal })).toString('base64url')}.${Math.random().toString(36).slice(2)}`
function conta(email) {
  const u = fake.state.addUser({ email, password: 'Senha-forte-123' })
  const tokens = { aal1: jwt('aal1'), aal2: jwt('aal2') }
  fake.state.tokens.set(tokens.aal1, u.id); fake.state.tokens.set(tokens.aal2, u.id)
  return tokens
}
const agencia = conta('agencia@teste.dev')
const dona = conta('dona@teste.dev')
const comum = conta('leitora@teste.dev')

async function call(file, token, body = {}) {
  const { default: handler } = await import(`../api/admin/${file}`)
  const res = { code: null, body: null, status(c) { this.code = c; return this }, json(b) { this.body = b; return this }, setHeader() { return this }, send(b) { this.body = b; return this }, end() { return this } }
  const silencio = console.error; console.error = () => {}
  try { await handler({ method: 'POST', url: `/api/admin/${file.replace(/\.js$/, '')}`, headers: { authorization: `Bearer ${token}` }, body, query: {} }, res) } catch { res.code ??= 'lançou' } finally { console.error = silencio }
  return res
}

const files = readdirSync(new URL('../api/admin/', import.meta.url)).filter(f => f.endsWith('.js'))
const outros = files.filter(f => !['check.js', 'campaigns.js', 'marketing.js'].includes(f))

// O resto do painel: fechado para a agência, com ou sem a segunda etapa.
const negados = []
for (const f of outros) {
  for (const t of [agencia.aal1, agencia.aal2]) {
    const r = await call(f, t)
    if (r.code !== 403 || r.body?.error !== 'forbidden') negados.push(`${f}: ${r.code} ${JSON.stringify(r.body)?.slice(0, 80)}`)
  }
}
check(`a agência recebe 403 nos ${outros.length} outros endpoints do painel`, negados, [])
check('são muitos endpoints mesmo (a lista não esvaziou)', outros.length >= 15, true)

// /check: diz o papel, sem dar admin.
const ck = await call('check.js', agencia.aal1)
check('/check da agência: papel "campaigns", isAdmin falso', [ck.code, ck.body], [200, { isAdmin: false, role: 'campaigns', mfaRequired: true, aal: 'aal1' }])
const ckDona = await call('check.js', dona.aal2)
check('/check da dona: admin', [ckDona.code, ckDona.body.isAdmin, ckDona.body.role], [200, true, 'admin'])
const ckComum = await call('check.js', comum.aal2)
check('/check de conta comum: 403', [ckComum.code, ckComum.body], [403, { error: 'forbidden' }])

// Campanhas: a agência passa — mas só com a segunda etapa.
const semMfa = await call('campaigns.js', agencia.aal1, { op: 'report', days: 30 })
check('Campanhas sem a segunda etapa: 403 mfa_required', [semMfa.code, semMfa.body], [403, { error: 'mfa_required' }])
const comMfa = await call('campaigns.js', agencia.aal2, { op: 'report', days: 30 })
check('Campanhas com a segunda etapa: passa do portão e responde como "campaigns"', [comMfa.code, comMfa.body?.role, Array.isArray(comMfa.body?.rows)], [200, 'campaigns', true])
const comumCamp = await call('campaigns.js', comum.aal2, { op: 'report', days: 30 })
check('conta comum em Campanhas: 403', [comumCamp.code, comumCamp.body], [403, { error: 'forbidden' }])

// Marketing: a agência passa com a segunda etapa; conta comum não.
const mkSemMfa = await call('marketing.js', agencia.aal1, { days: 30 })
const mkComum = await call('marketing.js', comum.aal2, { days: 30 })
const mk = await call('marketing.js', agencia.aal2, { days: 30 })
check('Marketing: sem a segunda etapa 403, conta comum 403, agência passa do portão', [mkSemMfa.body?.error, mkComum.body?.error, mk.body?.error !== 'forbidden' && mk.body?.error !== 'mfa_required'], ['mfa_required', 'forbidden', true])

// Contato publicitário: a única lista com pessoas. Estar em Campanhas não
// basta — precisa estar também em CAMPAIGN_CONTACT_VIEWER_EMAILS.
delete process.env.CAMPAIGN_CONTACT_VIEWER_EMAILS
const semLista = await call('campaigns.js', agencia.aal2, { op: 'contacts' })
check('agência sem permissão de contato: o relatório diz que não vê e a lista responde 403', [comMfa.body?.contacts, semLista.code, semLista.body], [false, 403, { error: 'forbidden' }])
process.env.CAMPAIGN_CONTACT_VIEWER_EMAILS = 'agencia@teste.dev, leitora@teste.dev'
const comLista = await call('campaigns.js', agencia.aal2, { op: 'contacts' })
const comListaRel = await call('campaigns.js', agencia.aal2, { op: 'report', days: 30 })
check('agência com permissão de contato: vê a lista', [comLista.code, Array.isArray(comLista.body?.contacts), comListaRel.body?.contacts], [200, true, true])
const listaSemMfa = await call('campaigns.js', agencia.aal1, { op: 'contacts' })
check('lista de contato sem a segunda etapa: 403', [listaSemMfa.code, listaSemMfa.body], [403, { error: 'mfa_required' }])
const comumLista = await call('campaigns.js', comum.aal2, { op: 'contacts' })
check('estar só na lista de contato, sem Campanhas, não dá acesso', [comumLista.code, comumLista.body], [403, { error: 'forbidden' }])
const donaLista = await call('campaigns.js', dona.aal2, { op: 'contacts' })
check('a dona sempre vê a lista de contato', [donaLista.code, Array.isArray(donaLista.body?.contacts)], [200, true])

// Não existe mais conta dispensada da segunda etapa: nem a dona entra sem
// o código, mesmo com a variável antiga preenchida.
process.env.ADMIN_MFA_EXEMPT_EMAILS = 'dona@teste.dev'
const donaSemCodigo = await call('campaigns.js', dona.aal1, { op: 'report', days: 30 })
const donaCk = await call('check.js', dona.aal1)
const agenciaSemCodigo = await call('campaigns.js', agencia.aal1, { op: 'report', days: 30 })
check('a dona não entra sem a segunda etapa, mesmo com a variável antiga', [donaSemCodigo.code, donaSemCodigo.body, donaCk.body?.mfaRequired], [403, { error: 'mfa_required' }, true])
check('a agência também não', [agenciaSemCodigo.code, agenciaSemCodigo.body], [403, { error: 'mfa_required' }])
delete process.env.ADMIN_MFA_EXEMPT_EMAILS

// Tirar o e-mail da lista tira o acesso na hora.
process.env.CAMPAIGN_VIEWER_EMAILS = ''
const fora = await call('campaigns.js', agencia.aal2, { op: 'report', days: 30 })
const foraCk = await call('check.js', agencia.aal2)
check('fora da lista: 403 em Campanhas e no /check', [fora.code, foraCk.code], [403, 403])

// O acesso da agência fica no registro de acesso.
check('o acesso da agência ficou registrado', fake.state.log.some(l => /POST \/rest\/v1\/admin_access_log.*\[service\]/.test(l)), true)

fake.close()
console.log(failures ? `\n${failures} teste(s) falharam.` : '\nTodos os testes do painel da agência passaram.')
process.exit(failures ? 1 : 0)
