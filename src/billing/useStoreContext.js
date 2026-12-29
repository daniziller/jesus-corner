// Quem cobra neste aparelho, para as telas que só MOSTRAM o preço (entrada
// do app e fim do teste): 'apple' | 'google_play' | 'stripe' (site) |
// 'google_play_update' (app da Play antigo, sem a cobrança do Google) |
// 'checking' (ainda perguntando). Só no 'stripe' vale a tabela do app; nos
// outros, o valor aparece quando a loja informa (priceTexts). A tela de
// assinar (UpgradeScreen) faz a própria detecção, porque também compra.
import { useEffect, useState } from 'react'
import { getDigitalGoodsService, isIOSApp } from './subscriptionStore'
import { isPlayApp } from './playApp'

function initialContext() {
  if (isIOSApp()) return 'apple'
  if (isPlayApp()) return 'google_play_update'
  // O Chrome do Android tem a função também fora do app da Play: enquanto
  // ela não responde, nada de preço da tabela piscando na tela.
  return typeof window !== 'undefined' && 'getDigitalGoodsService' in window ? 'checking' : 'stripe'
}

export function useStoreContext() {
  const [storeContext, setStoreContext] = useState(initialContext)
  useEffect(() => {
    if (isIOSApp()) return undefined
    let cancelled = false
    getDigitalGoodsService().then(service => {
      if (cancelled) return
      if (service) setStoreContext('google_play')
      else if (!isPlayApp()) setStoreContext('stripe')
    }).catch(() => { if (!cancelled && !isPlayApp()) setStoreContext('stripe') })
    return () => { cancelled = true }
  }, [])
  return storeContext
}
