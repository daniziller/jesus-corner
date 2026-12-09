// Endereço das rotas do servidor (api/), na web e no app nativo de iPhone
// (pendência SH4, caminho b).
//
// Na web, o site e a API moram no mesmo domínio, então o caminho relativo
// ('/api/tts') já chega certo — e continua exatamente assim, sem mudança
// nenhuma de comportamento.
//
// No app nativo (Capacitor), o site vem embutido no aparelho e roda em
// capacitor://localhost: um caminho relativo apontaria para o próprio
// aparelho, onde não existe servidor nenhum. Lá o caminho ganha na frente a
// origem de produção. A liberação de CORS para capacitor://localhost fica
// em middleware.js, na raiz.
//
// VITE_API_ORIGIN permite apontar o app nativo para outro endereço (um
// deploy de preview, por exemplo) sem mexer no código; vazio, vale o
// domínio de produção.
const DEFAULT_API_ORIGIN = 'https://app.jesuscorner.app'

// window.Capacitor é posto pelo próprio Capacitor no app nativo, antes de o
// site carregar; no navegador não existe (ou, se existir, diz que não é
// nativo).
export function isNativeApp() {
  return typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.() === true
}

export function apiOrigin() {
  const configured = typeof import.meta.env === 'undefined' ? '' : import.meta.env.VITE_API_ORIGIN
  return String(configured || DEFAULT_API_ORIGIN).replace(/\/+$/, '')
}

// path: sempre começando com '/api/' (pode ter query string). Devolve o
// mesmo caminho na web e o endereço completo no app nativo.
export function apiUrl(path) {
  return isNativeApp() ? `${apiOrigin()}${path}` : path
}
