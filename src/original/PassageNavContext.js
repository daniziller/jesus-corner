// PassageNavContext.js — "Ler este capítulo" da passagem aberta por cima
// da leitura (PassageLayer.jsx). O App fornece openBiblePassage(book,
// chapter, verse); as folhas que abrem passagens (estudo do capítulo e
// "No original") ficam várias telas abaixo, então o caminho vem por
// contexto em vez de prop em cada tela que monta a leitura.
import { createContext, useContext } from 'react'

export const PassageNavContext = createContext(null)

export function usePassageNav() {
  return useContext(PassageNavContext)
}
