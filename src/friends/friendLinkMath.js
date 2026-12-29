// O endereço do link de amigo — regras puras, sem React e sem sessão
// (scripts/test-link-amigo.mjs). O mesmo convite chega por três caminhos:
//   https://app.jesuscorner.app/d/ana  no navegador (App.jsx lê o caminho);
//   o mesmo endereço, aberto direto no app de iPhone (Associated Domains,
//     ver ios/App/App/App.entitlements e public/.well-known);
//   jesuscorner://d/ana, o botão "Abrir no app" da página do convite
//     (src/screens/FriendInvitePage.jsx).
const APP_HOST = 'app.jesuscorner.app'
const IOS_SCHEME = 'jesuscorner:'
// O mesmo formato que o banco aceita (profiles_username_format).
const USERNAME = '([a-z0-9_]{3,20})'
const PATH = new RegExp(`^/d/${USERNAME}/?$`, 'i')

// '/d/ana' → 'ana'; qualquer outro caminho → null.
export function friendUsernameFromPath(pathname) {
  return PATH.exec(String(pathname ?? ''))?.[1] ?? null
}

// Um endereço inteiro que abriu o app → o nome do convite, ou null se não é
// um link de amigo deste site (o app também abre por jesuscorner://confirmado).
export function friendUsernameFromUrl(url) {
  let parsed
  try { parsed = new URL(String(url ?? '')) } catch { return null }
  if (parsed.protocol === IOS_SCHEME) return friendUsernameFromPath(`/${parsed.host}${parsed.pathname}`)
  if (parsed.protocol !== 'https:' || parsed.host !== APP_HOST) return null
  return friendUsernameFromPath(parsed.pathname)
}

// A página que oferece "Abrir no app" é só para o navegador do iPhone e do
// iPad que se apresenta como tal: um iPad no modo computador recebe o site,
// e /baixar também o mandaria para lá.
export function showsInvitePage(userAgent) {
  return /iPhone|iPad|iPod/.test(String(userAgent ?? ''))
}

export function appUrlForFriend(username) {
  return `${IOS_SCHEME}//d/${username}`
}
