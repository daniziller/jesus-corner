// Botão "Entrar" do site (jesuscorner.app) → app.jesuscorner.app/?entrar=1.
// Sem isso, quem já tem conta mas nunca entrou neste navegador caía nas
// boas-vindas de quem está chegando e precisava achar o "Já tenho conta".
// Com o parâmetro, o app abre direto na tela de login. Quem já está com a
// sessão aberta entra no app normalmente — o parâmetro só é tirado do
// endereço.
//
// Arquivo sem imports, para poder ser testado em Node.

const LOGIN_PARAMS = ['entrar', 'login']

export function wantsLogin(search = '') {
  const params = new URLSearchParams(String(search ?? '').replace(/^\?/, ''))
  return LOGIN_PARAMS.some((name) => params.has(name) && params.get(name) !== '0')
}

// O endereço sem o pedido de login (o resto — código de anúncio e outros
// parâmetros — fica como estava).
export function searchWithoutLogin(search = '') {
  const params = new URLSearchParams(String(search ?? '').replace(/^\?/, ''))
  for (const name of LOGIN_PARAMS) params.delete(name)
  const rest = params.toString()
  return rest ? `?${rest}` : ''
}

// Lido uma vez, quando este módulo carrega; limpa o endereço em seguida,
// para que recarregar a página não force o login de novo.
function consumeLoginLink() {
  if (typeof window === 'undefined') return false
  try {
    const { search, pathname, hash } = window.location
    if (!wantsLogin(search)) return false
    window.history.replaceState(window.history.state, '', `${pathname}${searchWithoutLogin(search)}${hash}`)
    return true
  } catch {
    return false
  }
}

export const LOGIN_LINK = consumeLoginLink()
