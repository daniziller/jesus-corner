// Link do e-mail de confirmação de cadastro (e de redefinir senha "com um
// clique"). O Supabase manda a pessoa de volta pro endereço do site
// (app.jesuscorner.app) com o resultado no fim do endereço:
//   deu certo  → #access_token=…&refresh_token=…&type=signup
//   não vale   → #error=access_denied&error_code=otp_expired&…
// Antes (caso real, 2026-12-14) isso abria o app web inteiro no navegador
// do celular — quem tinha se cadastrado no app do iPhone ficava perdido no
// Safari. Agora o site mostra só uma página "E-mail confirmado" com um botão
// que volta pro app (EmailConfirmedPage.jsx).
//
// Arquivo sem imports, para poder ser testado em Node. CONFIRM_LINK é lido
// na hora em que este módulo carrega — main.jsx o importa ANTES do App,
// porque o cliente do Supabase limpa o fim do endereço assim que lê o login
// que veio nele.

// 'confirmed' | 'expired' | null
//
// Desde que o link passou a voltar pra /confirmado (public/confirmado.html),
// esta tela do app só aparece pra link antigo que ainda cai na raiz. O
// "Continuar" de lá traz ?continuar=1: aí o app só entra com o login.
export function parseConfirmLink(hash = '', search = '') {
  const params = new URLSearchParams(String(hash).replace(/^#/, ''))
  const query = new URLSearchParams(String(search).replace(/^\?/, ''))
  if (query.has('continuar')) return null
  const errorCode = params.get('error_code') || query.get('error_code')
  if (errorCode === 'otp_expired') return 'expired'
  if (params.get('access_token') && params.get('type') === 'signup') return 'confirmed'
  return null
}

function readConfirmLink() {
  if (typeof window === 'undefined') return null
  // No app nativo o link nunca chega (ele abre no navegador); por garantia.
  if (window.Capacitor?.isNativePlatform?.() === true) return null
  try {
    return parseConfirmLink(window.location.hash, window.location.search)
  } catch {
    return null
  }
}

export const CONFIRM_LINK = readConfirmLink()

// Endereço que abre o app do iPhone (CFBundleURLTypes em
// ios/App/App/Info.plist). O app não lê nada dele: só abrir já basta, e a
// tela "Confirme seu e-mail" entra sozinha quando o app volta pra frente.
export const IOS_APP_URL = 'jesuscorner://confirmado'
