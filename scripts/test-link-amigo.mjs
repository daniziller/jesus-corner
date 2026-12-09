// Link de amigo (/d/usuario) não manda pedido sem a pessoa saber (SH7 da
// varredura): o app pergunta "Adicionar fulano?" e mostra o resultado.
// node scripts/test-link-amigo.mjs
import { readFileSync } from 'node:fs'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// ── A loja só descobre de quem é o link ─────────────────────────────────
const store = ler('src/friends/inviteLinkStore.js')
const take = store.slice(store.indexOf('export async function takePendingFriendLink'))
check('nada sai sozinho: a função do link não manda pedido', [/redeemPendingFriendUsername/.test(store), /sendFriendRequest/.test(take)], [false, false])
check('a chave guardada é limpa antes de qualquer coisa', take.indexOf('localStorage.removeItem(PENDING_USERNAME_KEY)') < take.indexOf('await resolveUsername(username)'), true)
check('link inexistente vira aviso; o próprio link não pergunta nada', [/if \(!target\) return \{ status: 'notFound', username \}/.test(take), /if \(myUserId && target\.userId === myUserId\) return null/.test(take)], [true, true])

// ── O app pergunta e mostra o resultado ─────────────────────────────────
const app = ler('src/App.jsx')
check('nenhum lugar do app manda o pedido do link sozinho', /redeemPendingFriendUsername/.test(app), false)
check('ao abrir o app e ao entrar, o link abre a folha', (app.match(/takePendingFriendLink\(user\.id\)/g) ?? []).length, 2)
check('o pedido só sai pelo botão da folha', /<FriendLinkSheet[\s\S]*?onSend=\{\(\) => sendFriendRequestByUserId\(friendLink\.userId\)\}[\s\S]*?onClose=\{\(\) => setFriendLink\(null\)\}/.test(app), true)

const sheet = ler('src/components/FriendLinkSheet.jsx')
check('a folha: confirmar, e depois enviado, já existia ou não encontrado', [
  /<FolhaDeConfirmacao/.test(sheet),
  /await onSend\(\)\n\s*setResult\('sent'\)/.test(sheet),
  /if \(err\?\.code === 'already_exists'\) \{ setResult\('exists'\); return \}/.test(sheet),
  /throw err/.test(sheet),
  /useState\(link\.status === 'notFound' \? 'notFound' : null\)/.test(sheet),
], [true, true, true, true, true])
check('falha no envio: a folha fica aberta e avisa (FolhaDeConfirmacao)', /setFailed\(true\)/.test(ler('src/components/FolhaDeConfirmacao.jsx')), true)

// ── Os textos ───────────────────────────────────────────────────────────
const keys = ['confirmTitle', 'confirmText', 'send', 'notNow', 'sentTitle', 'sentText', 'existsTitle', 'existsText', 'notFoundTitle', 'notFoundText', 'ok']
check('textos nos dois idiomas', ['pt', 'en'].map(l => keys.filter(k => !STRINGS[l].friendLink?.[k])), [[], []])
check('o nome aparece na pergunta', ['pt', 'en'].map(l => STRINGS[l].friendLink.confirmTitle.includes('{name}')), [true, true])

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes do link de amigo passaram.')
