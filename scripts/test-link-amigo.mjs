// Link de amigo (/d/usuario) não manda pedido sem a pessoa saber (SH7 da
// varredura): o app pergunta "Adicionar fulano?" e mostra o resultado.
// node scripts/test-link-amigo.mjs
import { readFileSync } from 'node:fs'
import { STRINGS } from '../src/i18n/translations.js'
import { friendUsernameFromPath, friendUsernameFromUrl, appUrlForFriend, showsInvitePage } from '../src/friends/friendLinkMath.js'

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

// ── O convite no iPhone ─────────────────────────────────────────────────
check('caminho do convite', ['/d/ana', '/d/Ana_01/', '/d/ab', '/d/ana/x', '/', null].map(friendUsernameFromPath), ['ana', 'Ana_01', null, null, null, null])
check('endereços que abrem o app: site, esquema do app e o que não é convite', [
  'https://app.jesuscorner.app/d/ana', 'https://app.jesuscorner.app/d/ana/?x=1', 'jesuscorner://d/ana',
  'jesuscorner://confirmado', 'https://app.jesuscorner.app/', 'https://outro.com/d/ana', 'http://app.jesuscorner.app/d/ana', 'nada', null,
].map(friendUsernameFromUrl), ['ana', 'ana', 'ana', null, null, null, null, null, null])
check('o botão "Abrir no app" volta ao mesmo nome', friendUsernameFromUrl(appUrlForFriend('ana_01')), 'ana_01')
check('a página do convite é só do iPhone', [
  showsInvitePage('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)'), showsInvitePage('Mozilla/5.0 (Linux; Android 14; Pixel 8)'), showsInvitePage('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'), showsInvitePage(undefined),
], [true, false, false, false])
check('o app mostra a página fora do app nativo e ouve os links dentro dele', [
  /!isNativeApp\(\) && showsInvitePage\(navigator\.userAgent\) \?/.test(app),
  /if \(inviteLanding\) \{[\s\S]{0,120}<FriendInvitePage username=\{inviteLanding\}/.test(app),
  /onAppLink\(url => \{\n\s*const username = friendUsernameFromUrl\(url\)/.test(app),
  /if \(!appLinkCount \|\| !authUser\?\.id\) return\n\s*takePendingFriendLink\(authUser\.id\)/.test(app),
], [true, true, true, true])
// O link do site só abre o app se os três lados disserem a mesma coisa: o
// arquivo do site, o domínio no app e o time da assinatura no Xcode.
const pbx = ler('ios/App/App.xcodeproj/project.pbxproj')
const team = /DEVELOPMENT_TEAM = (\w+);/.exec(pbx)?.[1]
const bundle = /PRODUCT_BUNDLE_IDENTIFIER = ([\w.]+);/.exec(pbx)?.[1]
const site = JSON.parse(ler('public/.well-known/apple-app-site-association'))
check('arquivo do site: o app certo, só para os convites', site.applinks.details.map(d => [d.appIDs, d.components.map(c => c['/'])]), [[[`${team}.${bundle}`], ['/d/*']]])
check('domínio do site no app', /<string>applinks:app\.jesuscorner\.app<\/string>/.test(ler('ios/App/App/App.entitlements')), true)
const vercel = JSON.parse(ler('vercel.json'))
check('a Vercel entrega o arquivo como JSON', vercel.headers.find(h => h.source === '/.well-known/apple-app-site-association')?.headers, [{ key: 'Content-Type', value: 'application/json' }])
check('textos da página do convite nos dois idiomas', ['pt', 'en'].map(l => ['inviteTitle', 'inviteBody', 'inviteOpenApp', 'inviteDownload', 'inviteStayWeb'].filter(k => !STRINGS[l].friendLink[k])), [[], []])

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes do link de amigo passaram.')
