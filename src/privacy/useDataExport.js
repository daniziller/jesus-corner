// "Baixar meus dados" (LGPD), igual no Perfil do celular e no do computador.
//
// No iPhone são dois toques: o primeiro gera o arquivo; com ele pronto,
// "Salvar arquivo" abre a folha de compartilhar. A folha só abre logo depois
// de um toque, e o arquivo pode demorar mais que isso para ficar pronto.
// Nos outros aparelhos o download sai sozinho.
//
// exportState: 'idle' | 'loading' | 'ready' (falta salvar) | 'saved' |
// 'error' (não gerou) | 'saveError' (gerou, mas não salvou).
import { useRef, useState } from 'react'
import { fetchMyData } from './privacyStore'
import { saveBlobAsFile, savesByShareSheet } from '../utils/saveFile'

export function useDataExport() {
  const [exportState, setExportState] = useState('idle')
  const fileRef = useRef(null)

  async function saveExport() {
    if (!fileRef.current) return
    const { blob, fileName } = fileRef.current
    const result = await saveBlobAsFile(blob, fileName, { quiet: true })
    // Fechou a folha sem salvar: o botão continua ali.
    if (result === 'cancelled') return
    setExportState(result === 'failed' ? 'saveError' : 'saved')
  }

  async function handleExport() {
    if (exportState === 'loading') return
    setExportState('loading')
    try {
      fileRef.current = await fetchMyData()
    } catch (err) {
      console.error('Falha ao exportar dados', err)
      setExportState('error')
      return
    }
    if (savesByShareSheet()) setExportState('ready')
    else await saveExport()
  }

  return { exportState, handleExport, saveExport }
}
