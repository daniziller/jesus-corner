// Painel do admin: verificação em duas etapas e registro de acesso
// (revisão de LGPD, 2026-11-18 — art. 37 e 46).
// node scripts/test-admin-protecao.mjs
import { readFileSync, readdirSync } from 'node:fs'
const { tokenAal, adminMfaRequired, mfaRequiredFor } = await import('../api/_lib/adminAuth.js')

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')
const jwt = payload => `Bearer x.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.y`

check('lê o nível do token', [tokenAal(jwt({ aal: 'aal2' })), tokenAal(jwt({ aal: 'aal1' })), tokenAal(jwt({})), tokenAal('Bearer lixo')], ['aal2', 'aal1', 'aal1', 'aal1'])
delete process.env.ADMIN_REQUIRE_MFA
check('segunda etapa ligada por padrão', adminMfaRequired(), true)
process.env.ADMIN_REQUIRE_MFA = 'false'
check('ADMIN_REQUIRE_MFA=false desliga (emergência)', adminMfaRequired(), false)
delete process.env.ADMIN_REQUIRE_MFA
check('a segunda etapa vale para qualquer conta', [mfaRequiredFor('dona@exemplo.com'), mfaRequiredFor('agencia@exemplo.com'), mfaRequiredFor(null)], [true, true, true])
// A lista de dispensa foi retirada: a variável antiga não dispensa mais ninguém.
process.env.ADMIN_MFA_EXEMPT_EMAILS = ' Dona@Exemplo.com , '
check('a variável antiga de dispensa não é mais lida', [mfaRequiredFor('dona@exemplo.com'), mfaRequiredFor('DONA@exemplo.com'), mfaRequiredFor('agencia@exemplo.com')], [true, true, true])
delete process.env.ADMIN_MFA_EXEMPT_EMAILS

const auth = ler('api/_lib/adminAuth.js')
check('o código não lê mais a lista de dispensa', auth.includes('process.env.ADMIN_MFA_EXEMPT_EMAILS'), false)
check('sem aal2: 403 mfa_required', /if \(!allowWithoutMfa && mfaRequiredFor\(userData\.user\.email\) && aal !== 'aal2'\) \{\n\s*res\.status\(403\)\.json\(\{ error: 'mfa_required' \}\)/.test(auth), true)
check('cada acesso fica registrado (quem, endpoint, operação, de quem)', [/from\('admin_access_log'\)\.insert\(\{/.test(auth), /if \(log\) await logAccess\(req, userData\.user, aal\)/.test(auth)], [true, true])
const checkSrc = ler('api/admin/check.js')
check('só o /check passa sem a segunda etapa (é ele que avisa que falta)', /requireAdmin\(req, res, \{ allowWithoutMfa: true, log: false, allowCampaignViewer: true \}\)/.test(checkSrc), true)
check('o /check diz o papel, e isAdmin só vale para a lista de admins', /json\(\{ isAdmin: caller\.role === 'admin', role: caller\.role, mfaRequired: mfaRequiredFor\(caller\.email\), aal: caller\.aal \}\)/.test(checkSrc), true)
const outros = readdirSync(new URL('../api/admin/', import.meta.url)).filter(f => f !== 'check.js' && f.endsWith('.js'))
check('nenhum outro endpoint do painel dispensa a segunda etapa', outros.filter(f => /allowWithoutMfa/.test(ler(`api/admin/${f}`))), [])
// Campanhas e Marketing (só totais, sem pessoas nem dinheiro) são os únicos
// endpoints que também atendem a agência dos anúncios
// (CAMPAIGN_VIEWER_EMAILS): passa por requireCampaignAccess, que é o mesmo
// requireAdmin com a lista a mais — e com a segunda etapa do mesmo jeito.
const SO_CAMPANHAS = ['campaigns.js', 'marketing.js']
check('nenhum endpoint do painel fica sem requireAdmin', outros.filter(f => !SO_CAMPANHAS.includes(f) && !/await requireAdmin\(req, res/.test(ler(`api/admin/${f}`))), [])
check('só Campanhas e Marketing aceitam a lista da agência', outros.filter(f => /requireCampaignAccess|allowCampaignViewer/.test(ler(`api/admin/${f}`))), SO_CAMPANHAS)
check('Campanhas e Marketing exigem o acesso logo na entrada', SO_CAMPANHAS.map(f => /const caller = await requireCampaignAccess\(req, res\)\n\s*if \(!caller\) return/.test(ler(`api/admin/${f}`))), [true, true])
check('a lista da agência só vale quando o endpoint pede, e não dispensa a segunda etapa', [/const role = isAdmin \? 'admin' : allowCampaignViewer && isCampaignViewerEmail\(userData\.user\.email\) \? 'campaigns' : null/.test(auth), /return requireAdmin\(req, res, \{ \.\.\.opts, allowCampaignViewer: true \}\)/.test(auth)], [true, true])
// ── Quem só vê Campanhas (a agência) ────────────────────────────────────
const { roleFromCheck } = await import('../src/admin/roleFromCheck.js')
check('o app lê o papel que o servidor mandou', [
  roleFromCheck({ isAdmin: true, role: 'admin' }), roleFromCheck({ isAdmin: false, role: 'campaigns' }),
  roleFromCheck({ isAdmin: true }), roleFromCheck({ isAdmin: false }), roleFromCheck({ role: 'outro' }), roleFromCheck({ isAdmin: true, role: 'outro' }), roleFromCheck(null),
], ['admin', 'campaigns', 'admin', null, null, null, null])
const appSrc = ler('src/App.jsx')
check('conta de Campanhas nunca vira admin no app', [/const isAdmin = adminRole === 'admin'\n/.test(appSrc), /const isCampaignViewer = adminRole === 'campaigns'\n/.test(appSrc), /setIsAdmin/.test(appSrc)], [true, true, false])
check('o painel de Marketing também fica atrás da segunda etapa e não monta o painel do admin', /\.\.\.\(isAdmin \|\| isCampaignViewer \? \{ marketing: <AdminMfaGate lang=\{session\.lang\} onExit=\{exitAdmin\} variant="campaigns"><Suspense fallback=\{null\}><CampaignsPanelScreen /.test(appSrc), true)
const painel = ler('src/screens/CampaignsPanelScreen.jsx')
check('a tela da agência só importa as áreas Campanhas e Marketing do painel', (painel.match(/^import .*$/gm) ?? []).filter(l => /admin\/|AdminScreen|AdminMobileShell/.test(l)), ["import CampaignsSection from '../admin/CampaignsSection'", "import MarketingSection from '../admin/MarketingSection'"])
check('a área Marketing só fala com o endpoint de Marketing', /import \{ getAdminMarketing \} from '\.\/adminStore'/.test(ler('src/admin/MarketingSection.jsx')) && !/getAdminMetrics|getAdminLive|searchAdminUsers|listContactMessages/.test(ler('src/admin/MarketingSection.jsx')), true)
check('a área Campanhas só fala com o endpoint de Campanhas', (ler('src/admin/CampaignsSection.jsx').match(/from '\.\/adminStore'/g) ?? []).length <= 1 && !/getAdminMetrics|listContactMessages|getModerationQueue|searchUsers/.test(ler('src/admin/CampaignsSection.jsx')), true)
const env = { ...process.env }
process.env.ADMIN_EMAILS = 'dona@teste.dev'
process.env.CAMPAIGN_VIEWER_EMAILS = ' Agencia@Teste.dev , outra@teste.dev'
const { isAdminEmail, isCampaignViewerEmail } = await import('../api/_lib/adminAuth.js')
check('listas separadas: estar na de Campanhas não dá admin', [isCampaignViewerEmail('agencia@teste.dev'), isAdminEmail('agencia@teste.dev'), isCampaignViewerEmail('dona@teste.dev'), isCampaignViewerEmail(''), isCampaignViewerEmail(null)], [true, false, false, false, false])
delete process.env.CAMPAIGN_VIEWER_EMAILS
check('sem a lista configurada, ninguém entra por ela', isCampaignViewerEmail('agencia@teste.dev'), false)
process.env.ADMIN_EMAILS = env.ADMIN_EMAILS ?? ''; if (env.ADMIN_EMAILS === undefined) delete process.env.ADMIN_EMAILS

check('o painel fica atrás da tela da segunda etapa', /<AdminMfaGate lang=\{session\.lang\} onExit=\{exitAdmin\}><Suspense fallback=\{null\}><AdminScreen /.test(ler('src/App.jsx')), true)
check('registro de acesso guardado 24 meses', /table: 'admin_access_log',\n\s*days: 730/.test(ler('api/retention.js')), true)

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes de proteção do painel passaram.')
