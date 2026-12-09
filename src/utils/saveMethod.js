// Como salvar um arquivo gerado no aparelho (T-x3 da varredura). Arquivo
// sem imports, para poder ser testado em Node; quem usa é saveFile.js.
//
// No iPhone/iPad (app nativo ou navegador), um link com `download` não faz
// nada: o WebView do app ignora, e nada é salvo nem avisado. Lá o caminho
// é a folha de compartilhar do sistema, que tem "Salvar imagem" e "Salvar
// em Arquivos". Nos outros aparelhos, o download de sempre.

// `env`: { capacitorPlatform, userAgent, platform, maxTouchPoints }.
export function isIosLike(env = {}) {
  if (env.capacitorPlatform === 'ios') return true
  const ua = env.userAgent ?? ''
  if (/iPhone|iPad|iPod/.test(ua)) return true
  // iPadOS se apresenta como Mac; o que o denuncia é a tela de toque.
  return env.platform === 'MacIntel' && (env.maxTouchPoints ?? 0) > 1
}

export function chooseSaveMethod({ ios, canShareFiles }) {
  return ios && canShareFiles ? 'share' : 'download'
}
