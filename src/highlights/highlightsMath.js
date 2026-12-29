// highlightsMath.js — regras puras das marcações de versículo, usadas
// fora da leitura (o dia do estudo, StudyDayScreen.jsx). A leitura tem as
// suas em ReadingBlockView.jsx. Testes em scripts/test-dia-do-estudo-marcar.mjs.

// A marcação (não apagada) que cobre este versículo, ou null.
export function highlightOfVerse(highlights, { book, chapter, verse }) {
  return (highlights ?? []).find(h => !h.hidden && h.book === book && h.chapter === chapter && h.verses?.includes(verse)) ?? null
}

// Marcar um versículo sem duplicar: se já existe uma marcação sobre ele,
// ela fica (com a nota, se tiver) e só troca de cor; senão a nova entra no
// fim. `keepColor` (o "Salvar na Biblioteca" do versículo guardado): o que
// já está marcado não muda nada. Sem mudança, devolve a MESMA lista.
export function withVerseMarked(highlights, highlight, { keepColor = false, now = new Date().toISOString() } = {}) {
  const list = highlights ?? []
  const existing = highlightOfVerse(list, { book: highlight.book, chapter: highlight.chapter, verse: highlight.verses[0] })
  if (!existing) return [...list, highlight]
  if (keepColor || existing.color === highlight.color) return list
  return list.map(h => (h.id === existing.id ? { ...h, color: highlight.color, updatedAt: now } : h))
}
