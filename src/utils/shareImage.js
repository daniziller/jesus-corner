// Compartilhar uma imagem gerada (cartões no estilo do Instagram): a folha
// de compartilhar do sistema com o arquivo. Devolve 'shared', 'cancelled'
// (a pessoa fechou a folha), 'opened' (abriu a imagem numa aba ou na
// visualização do iPhone), 'downloaded' ou 'failed' (o app de iPhone não
// conseguiu, e a pessoa já foi avisada).
//
// Só o cancelamento (AbortError) conta como "a pessoa desistiu". Outro erro
// (ex.: NotAllowedError, quando o desenho demora e o navegador já não
// aceita o toque como pedido da pessoa) cai em salvar o arquivo — antes
// nada acontecia, sem aviso. Sem folha que aceite arquivos (computador),
// abre a imagem numa aba nova, como sempre foi.
import { Capacitor } from '@capacitor/core'
import { saveBlobAsFile } from './saveFile'
import { saveFailed } from './saveFailed'

export async function shareImageBlob(blob, fileName, { title, text } = {}) {
  if (!blob) return 'cancelled'
  const file = new File([blob], fileName, { type: blob.type || 'image/png' })
  if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], ...(title ? { title } : {}), ...(text ? { text } : {}) })
      return 'shared'
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled'
      console.error('[shareImage] folha de compartilhar falhou, salvando o arquivo:', err)
      return saveBlobAsFile(blob, fileName, { title })
    }
  }
  if (typeof window === 'undefined') return 'cancelled'
  // No app de iPhone não existe outra janela onde abrir a imagem.
  if (Capacitor.getPlatform() === 'ios') return saveFailed()
  const url = URL.createObjectURL(blob)
  window.open(url, '_blank', 'noopener')
  setTimeout(() => URL.revokeObjectURL(url), 60000)
  return 'opened'
}
