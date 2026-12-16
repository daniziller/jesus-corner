// Botão "Entrar" do site → app.jesuscorner.app/?entrar=1 abre direto no login.
// node scripts/test-link-entrar.mjs
import { readFileSync } from 'node:fs'
import { wantsLogin, searchWithoutLogin, LOGIN_LINK } from '../src/auth/loginLink.js'
import { searchWithoutCampaign } from '../src/analytics/campaignCode.js'
import { codeFromSearch } from '../src/admin/campaignMath.js'

let failures = 0
function check(name, cond) {
  console.log(`${cond ? 'OK    ' : 'FALHOU'} ${name}`)
  if (!cond) failures++
}

check('?entrar=1 pede o login', wantsLogin('?entrar=1'))
check('?login=1 também (link em inglês)', wantsLogin('?login=1'))
check('?entrar sem valor também', wantsLogin('?entrar'))
check('?entrar=0 não pede', !wantsLogin('?entrar=0'))
check('endereço comum não pede', !wantsLogin('') && !wantsLogin('?c=VD01') && !wantsLogin('?checkout=success'))
check('nome parecido não pede', !wantsLogin('?entrarei=1') && !wantsLogin('?x=entrar'))

check('limpa só o pedido de login', searchWithoutLogin('?entrar=1') === '' && searchWithoutLogin('?c=VD01&entrar=1') === '?c=VD01')
check('mantém os outros parâmetros', searchWithoutLogin('?checkout=success&login=1&continuar=1') === '?checkout=success&continuar=1')

// O site manda o código do anúncio junto: os dois convivem no endereço,
// seja qual for a ordem em que cada parte limpa o seu.
check('código do anúncio continua legível com ?entrar=1', codeFromSearch('?c=VD01&entrar=1') === 'VD01')
check('tirar o código mantém o pedido de login', wantsLogin(searchWithoutCampaign('?c=VD01&entrar=1')))
check('tirar o login mantém o código', codeFromSearch(searchWithoutLogin('?c=VD01&entrar=1')) === 'VD01')

check('fora do navegador não pede login', LOGIN_LINK === false)

const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
check('App começa no login quando o link pede', app.includes('useState(LOGIN_LINK)') && app.includes("initialMode={authScreenForced ? 'login' : undefined}"))

if (failures) { console.log(`\n${failures} falha(s).`); process.exit(1) }
console.log('\nTudo certo.')
