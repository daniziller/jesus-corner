// Salva um arquivo gerado no aparelho (imagem do dia, PDF das Métricas).
// No iPhone/iPad vai pela folha de compartilhar do sistema ("Salvar
// imagem", "Salvar em Arquivos"); nos outros, download direto. Ver
// saveMethod.js (T-x3 da varredura).
import { Capacitor } from '@capacitor/core'
import { isIosLike, chooseSaveMethod } from './saveMethod'
import { saveFailed } from './saveFailed'

function currentEnv() {
  return {
    capacitorPlatform: Capacitor.getPlatform(),
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
    platform: typeof navigator !== 'undefined' ? navigator.platform : '',
    maxTouchPoints: typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0,
  }
}

// No iPhone/iPad salvar é pela folha do sistema, que só abre logo depois de
// um toque: quem demora a gerar o arquivo pede outro toque antes.
export function savesByShareSheet() {
  return isIosLike(currentEnv())
}

function download(blob, fileName) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

// Devolve 'shared', 'cancelled' (a pessoa fechou a folha), 'opened' (iPhone
// sem folha de compartilhar: abriu o arquivo), 'downloaded' ou 'failed' (o
// app de iPhone não conseguiu; a pessoa já foi avisada, a menos que `quiet`,
// para quem mostra o aviso na própria tela).
export async function saveBlobAsFile(blob, fileName, { title, quiet = false } = {}) {
  if (!blob) return 'cancelled'
  const file = new File([blob], fileName, { type: blob.type || 'application/octet-stream' })
  const canShareFiles = typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [file] })
  const ios = isIosLike(currentEnv())
  if (chooseSaveMethod({ ios, canShareFiles }) === 'share') {
    try {
      await navigator.share({ files: [file], ...(title ? { title } : {}) })
      return 'shared'
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled'
      console.error('[saveFile] folha de compartilhar falhou:', err)
    }
  }
  // No app de iPhone não existe outra janela onde abrir o arquivo.
  if (Capacitor.getPlatform() === 'ios') return quiet ? 'failed' : saveFailed()
  // No iPhone/iPad o download é ignorado: abre o arquivo, e a visualização
  // do sistema tem o botão de compartilhar/salvar.
  if (ios) {
    const url = URL.createObjectURL(blob)
    window.open(url, '_blank', 'noopener')
    setTimeout(() => URL.revokeObjectURL(url), 60000)
    return 'opened'
  }
  download(blob, fileName)
  return 'downloaded'
}
