// Mantém a tela acesa enquanto `on`. O navegador solta a trava quando o app
// vai para segundo plano, então ela é pedida de novo na volta.
import { useEffect } from 'react'

export function useTelaAcesa(on = true) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock = null
    let done = false
    async function ask() {
      if (done || document.visibilityState !== 'visible') return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (done) next.release().catch(() => {})
        else { lock?.release().catch(() => {}); lock = next }
      } catch { /* bateria baixa ou sem permissão: a tela apaga como sempre */ }
    }
    ask()
    document.addEventListener('visibilitychange', ask)
    return () => {
      done = true
      document.removeEventListener('visibilitychange', ask)
      lock?.release().catch(() => {})
    }
  }, [on])
}
