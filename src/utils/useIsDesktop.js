// Mesmo breakpoint do layout desktop/tablet em index.css (≥768px) —
// centralizado aqui pra qualquer componente que precise decidir o que
// MONTAR (não só o que mostrar via CSS) conforme o tamanho de tela, sem
// duplicar o listener de matchMedia em cada lugar que precisar disso.
import { useState, useEffect } from 'react'

export function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia('(min-width: 768px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)')
    const handler = e => setIsDesktop(e.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])
  return isDesktop
}

// Telas redesenhadas em colunas para laptop (dezembro de 2026): a partir de
// 1180px de janela sobram ~930px ao lado da Sidebar, o bastante para duas
// colunas. Abaixo disso (tablet, janela estreita) a tela fica em uma coluna,
// no desenho do celular. Mesmo número de --wide em index.css.
export const WIDE_MIN_WIDTH = 1180
export function useIsWide() {
  const query = `(min-width: ${WIDE_MIN_WIDTH}px)`
  const [isWide, setIsWide] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const handler = e => setIsWide(e.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [query])
  return isWide
}

// Entrada (boas-vindas, perguntas, login, cadastro): a partir de 1000px de
// janela cabe a capa da marca ao lado do formulário — ver EntradaMoldura.jsx.
export const ENTRY_PANEL_MIN_WIDTH = 1000
export function useHasEntryPanel() {
  const query = `(min-width: ${ENTRY_PANEL_MIN_WIDTH}px)`
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const handler = e => setMatches(e.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [query])
  return matches
}
