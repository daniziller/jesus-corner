// Aviso de quando uma imagem ou um arquivo não pôde ser salvo nem
// compartilhado. No app de iPhone não há janela nova onde abrir o arquivo
// (o caminho do Safari): sem este aviso, o toque não fazia nada.
import { t } from '../i18n'

export function saveFailed() {
  window.alert?.(t('saveFile.failed'))
  return 'failed'
}
