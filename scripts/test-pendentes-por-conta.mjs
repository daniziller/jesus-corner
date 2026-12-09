// Consentimentos e escolhas do cadastro guardados no aparelho só valem para
// a conta que os criou (src/auth/pendingForAccount.js, usado por
// src/privacy/consent.js e src/onboarding/pendingOnboardingChoices.js).
import { pendingBelongsTo, accountProviders, EMAIL_PENDING_MAX_AGE_MS, PROVIDER_PENDING_MAX_AGE_MS } from '../src/auth/pendingForAccount.js'

let failures = 0
function check(name, actual, expected) {
  const ok = actual === expected
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${name}${ok ? '' : ` — esperado ${expected}, veio ${actual}`}`)
}

const now = 1_800_000_000_000
const ana = { email: 'Ana@Exemplo.com', app_metadata: { provider: 'email', providers: ['email'] } }
const bia = { email: 'bia@exemplo.com', app_metadata: { provider: 'email', providers: ['email'] } }
const biaGoogle = { email: 'bia@gmail.com', app_metadata: { provider: 'google', providers: ['google'] }, identities: [{ provider: 'google' }] }

const doCadastro = { email: 'ana@exemplo.com', savedAt: now - 60_000, consents: [] }
check('cadastro vale para o mesmo e-mail (maiúsculas e espaços não importam)', pendingBelongsTo(doCadastro, ana, now), true)
check('cadastro abandonado não vale para outra conta', pendingBelongsTo(doCadastro, bia, now), false)
check('cadastro abandonado não vale para conta do Google', pendingBelongsTo(doCadastro, biaGoogle, now), false)
check('cadastro de mais de 30 dias não vale', pendingBelongsTo({ ...doCadastro, savedAt: now - EMAIL_PENDING_MAX_AGE_MS - 1 }, ana, now), false)
check('cadastro sem data (versão anterior, já presa ao e-mail) vale', pendingBelongsTo({ email: 'ana@exemplo.com', fields: {} }, ana, now), true)

const doGoogle = { provider: 'google', savedAt: now - 5 * 60_000, consents: [] }
check('Google vale para conta que entra pelo Google', pendingBelongsTo(doGoogle, biaGoogle, now), true)
check('Google abandonado não vale para entrada com senha', pendingBelongsTo(doGoogle, bia, now), false)
check('Google de mais de 1 hora não vale', pendingBelongsTo({ ...doGoogle, savedAt: now - PROVIDER_PENDING_MAX_AGE_MS - 1 }, biaGoogle, now), false)
check('Google sem data não vale', pendingBelongsTo({ provider: 'google', consents: [] }, biaGoogle, now), false)

check('formato antigo (só a lista) não vale', pendingBelongsTo([{ purpose: 'terms', granted: true }], ana, now), false)
check('sem dono não vale', pendingBelongsTo({ savedAt: now, consents: [] }, ana, now), false)
check('nada guardado', pendingBelongsTo(null, ana, now), false)
check('sem usuário', pendingBelongsTo(doCadastro, null, now), false)
check('usuário sem e-mail', pendingBelongsTo(doCadastro, { email: '' }, now), false)

check('provedores pela identidade', accountProviders({ identities: [{ provider: 'apple' }] }).includes('apple'), true)

if (failures) { console.log(`\n${failures} falha(s)`); process.exit(1) }
