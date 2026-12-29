// A senha da conta: as regras aparecem todas antes de a pessoa enviar, e dá
// para trocar a senha pelo Perfil (src/auth/passwordRules.js).
// node scripts/test-senha.mjs
import { readFileSync } from 'node:fs'
import { PASSWORD_RULES, passwordRequirements, isValidPassword } from '../src/auth/passwordRules.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

const faltam = senha => { const r = passwordRequirements(senha); return PASSWORD_RULES.filter(k => !r[k]) }
check('cada regra é conferida', ['', 'abcdefgh', 'Abcdefg1', 'Abcdef1!', 'Ab1!', undefined].map(faltam), [
  ['length', 'upper', 'lower', 'number', 'special'], ['upper', 'number', 'special'], ['special'], [], ['length'], ['length', 'upper', 'lower', 'number', 'special'],
])
check('só vale com todas', ['Abcdefg1', 'Abcdef1!'].map(isValidPassword), [false, true])
check('cada regra tem texto nos dois idiomas', ['pt', 'en'].map(l => PASSWORD_RULES.filter(k => !STRINGS[l].account.passwordRules[k])), [[], []])
for (const tela of ['SignupScreen', 'ForgotPasswordScreen', 'AuthScreen']) check(`${tela}: a lista das regras fica no campo da senha nova`, /autoComplete="new-password" rules/.test(ler(`src/screens/${tela}.jsx`)), true)
check('a dica antiga ("mínimo de 8 caracteres") saiu', ['pt', 'en'].map(l => STRINGS[l].account.passwordHint ?? null), [null, null])

// ── Trocar senha no Perfil ──────────────────────────────────────────────
const folha = ler('src/components/TrocarSenhaSheet.jsx')
check('confere a senha de agora antes de gravar a nova', folha.indexOf('auth.check(current)') > -1 && folha.indexOf('auth.check(current)') < folha.indexOf('auth.change(next)'), true)
check('senha errada não troca nada', /if \(!ok\) \{ setError\(L\('wrongCurrent'\)\); setBusy\(false\); return \}/.test(folha), true)
for (const tela of ['ProfileSheet', 'ProfileScreen']) {
  const src = ler(`src/screens/${tela}.jsx`)
  check(`${tela}: "Trocar senha" só para quem tem senha`, [/\{hasPassword && <Row icon="Lock"/.test(src), /\{passwordOpen && <TrocarSenhaSheet/.test(src)], [true, true])
}
const usadas = [...folha.matchAll(/L\((?:busy \? )?'(\w+)'(?: : '(\w+)')?\)/g)].flatMap(m => [m[1], m[2]]).filter(Boolean).concat('rowLabel', 'rowSub')
check('textos da folha nos dois idiomas', ['pt', 'en'].map(l => usadas.filter(k => !STRINGS[l].changePassword[k])), [[], []])
check('"Meus dados" não promete e-mail nem senha', ['pt', 'en'].map(l => /senha|e-mail|password|email/i.test(STRINGS[l].profile.myDataSub)), [false, false])

// ── Entrar no app de iPhone com conta do Google ou da Apple ─────────────
check('a tela de entrar explica o caminho, só no app', /\{isNativeApp\(\) && <p style=\{styles\.providerHint\}>\{L\('providerAccountHint'\)\}/.test(ler('src/screens/LoginScreen.jsx')), true)

console.log(failures ? `\n${failures} falha(s).` : '\nTudo certo.')
process.exit(failures ? 1 : 0)
