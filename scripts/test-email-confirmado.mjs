// Link do e-mail de confirmação → página "E-mail confirmado" (2026-12-14).
// node scripts/test-email-confirmado.mjs
import { readFileSync } from 'node:fs'
import { parseConfirmLink, IOS_APP_URL } from '../src/auth/confirmLink.js'
import { isIosLike } from '../src/utils/saveMethod.js'

let failures = 0
function check(name, cond) {
  console.log(`${cond ? 'OK    ' : 'FALHOU'} ${name}`)
  if (!cond) failures++
}

check('link de cadastro confirmado', parseConfirmLink('#access_token=a.b.c&expires_in=3600&refresh_token=r&token_type=bearer&type=signup') === 'confirmed')
check('link vencido ou já usado', parseConfirmLink('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired') === 'expired')
check('erro vencido na query também', parseConfirmLink('', '?error=access_denied&error_code=otp_expired') === 'expired')
check('link de redefinir senha não vira a página', parseConfirmLink('#access_token=a&type=recovery') === null)
check('outros erros (login Google/Apple) não viram a página', parseConfirmLink('#error=server_error&error_code=unexpected_failure') === null)
check('endereço comum não vira a página', parseConfirmLink('') === null && parseConfirmLink('#/biblia') === null)
check('type=signup sem token não vira a página', parseConfirmLink('#type=signup') === null)

check('iPhone mostra "Abrir o app"', isIosLike({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X)' }))
check('Android não', !isIosLike({ userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 8)' }))

const plist = readFileSync(new URL('../ios/App/App/Info.plist', import.meta.url), 'utf8')
const scheme = IOS_APP_URL.split(':')[0]
check('esquema do app registrado no Info.plist', plist.includes('<key>CFBundleURLSchemes</key>') && plist.includes(`<string>${scheme}</string>`))

const main = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8')
check('main.jsx lê o link antes de carregar o App', main.indexOf("from './auth/confirmLink'") > -1 && main.indexOf("from './auth/confirmLink'") < main.indexOf("from './App.jsx'"))

const signup = readFileSync(new URL('../src/screens/SignupScreen.jsx', import.meta.url), 'utf8')
check('tela "Confirme seu e-mail" tenta entrar ao voltar pro app', /visibilitychange/.test(signup) && /login\(\{ email, password \}\)/.test(signup))
check('senha não é guardada no aparelho', !/localStorage\.setItem\([^)]*password/i.test(signup) && !/sessionStorage/.test(signup))

const tr = readFileSync(new URL('../src/i18n/translations.js', import.meta.url), 'utf8')
check('textos da página em pt e en', (tr.match(/emailConfirmed: \{/g) || []).length === 2)

if (failures) { console.log(`\n${failures} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
