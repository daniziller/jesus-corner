// EscutaGlobal.jsx — o que a Bíblia em áudio põe por cima de qualquer tela
// (montado uma vez em App.jsx, dentro do BibleListenProvider): o
// mini-player preso acima da barra de abas, enquanto há algo tocando ou
// pausado, e o player de tela cheia quando aberto. Nas telas sem barra de
// abas (a leitura tem o seu, no rodapé) o mini-player some — o áudio segue
// e os botões do fone/tela de bloqueio continuam valendo.
import { useEffect } from 'react'
import { useBibleListen } from '../../audio/BibleListenProvider'
import EscutaMiniPlayer from './EscutaMiniPlayer'
import EscutaPlayer from './EscutaPlayer'

export default function EscutaGlobal({ lang, navHidden, onOpenText }) {
  const listen = useBibleListen()
  const showMini = listen.active && !navHidden && !listen.playerOpen
  // As telas com barra de abas somam esta altura ao respiro de baixo
  // (var(--escuta-mini-h)) pra o fim da lista não ficar atrás da barra.
  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--escuta-mini-h', showMini ? '68px' : '0px')
    return () => root.style.setProperty('--escuta-mini-h', '0px')
  }, [showMini])
  return (
    <>
      {showMini && <EscutaMiniPlayer lang={lang} floating />}
      <EscutaPlayer lang={lang} onOpenText={onOpenText} />
    </>
  )
}
