// Os preços que a loja vai cobrar, para as telas que mostram valor (tela de
// assinar e a do fim do Premium de teste). Fora da App Store e do Google
// Play não busca nada. Regra em storePriceMath.js.
import { useEffect, useState } from 'react'
import { GOOGLE_PLAY_PRODUCT_IDS, PAID_PLANS } from './storeTiers'
import { getIOSProducts, getPlaySkuDetails } from './subscriptionStore'
import { loadPricesWithRetry } from './storePriceMath'

const LOADERS = {
  // Um produto por plano; o Digital Goods API devolve um item por produto.
  google_play: () => getPlaySkuDetails(GOOGLE_PLAY_PRODUCT_IDS),
  apple: () => getIOSProducts(Object.values(PAID_PLANS).map(pl => pl.appleProductId)),
}

// `unavailable`: a loja não informou os preços, nem na segunda tentativa.
export function useStorePrices(storeContext) {
  const [state, setState] = useState({ storePrices: {}, unavailable: false })
  useEffect(() => {
    const load = LOADERS[storeContext]
    if (!load) return undefined
    let cancelled = false
    loadPricesWithRetry(load, storeContext).then(({ prices, complete }) => {
      if (!cancelled) setState({ storePrices: prices, unavailable: !complete })
    })
    return () => { cancelled = true }
  }, [storeContext])
  return state
}
