// useAtualizarSozinho — recarrega uma tela da Comunidade sem a pessoa
// precisar sair e entrar de novo: a cada `intervalMs` enquanto o app está
// na frente, e logo que ele volta para a frente (troca de app, tela do
// celular desligada e ligada).
//
// Por quê: as telas só buscavam os recados ao abrir. Quando um moderador
// apagava o recado de alguém, ele sumia na hora para o moderador, mas quem
// escreveu continuava vendo até sair e voltar — parecia que o apagar não
// tinha funcionado. O mesmo para pedidos de oração, sala do capítulo e
// para quem é removido do grupo.
//
// `reload` deve ser silencioso (sem esqueleto/carregando), para a tela não
// piscar a cada volta.
import { useEffect, useRef } from 'react'

export const INTERVALO_PADRAO_MS = 20000

export function useAtualizarSozinho(reload, { intervalMs = INTERVALO_PADRAO_MS, enabled = true } = {}) {
  const ref = useRef(reload)
  ref.current = reload

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return undefined
    let last = Date.now()
    const run = () => {
      if (document.visibilityState !== 'visible') return
      // focus e visibilitychange costumam chegar juntos: uma vez só.
      if (Date.now() - last < 1500) return
      last = Date.now()
      try {
        const result = ref.current?.()
        if (result && typeof result.catch === 'function') result.catch(err => console.error('[atualizar sozinho]', err))
      } catch (err) {
        console.error('[atualizar sozinho]', err)
      }
    }
    const id = setInterval(run, intervalMs)
    document.addEventListener('visibilitychange', run)
    window.addEventListener('focus', run)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', run)
      window.removeEventListener('focus', run)
    }
  }, [enabled, intervalMs])
}
