// Marcações de trechos específicos (versículo a versículo) — guardadas no
// backend (tabela user_data, coluna highlights, um array). Mesmo padrão de
// src/themePlans/themePlansStore.js: wrapper fino sobre fetchRow/updateRow/
// withRowLock de src/backend/userDataStore.js. Mais fino que notesStore.js
// (que é 1 nota por sessão/passagem inteira) — ver comentário em
// supabase/migrations/0032_highlights.sql pro formato de um item.
import { fetchRow, updateRow, withRowLock } from '../backend/userDataStore'
import { withVerseMarked } from './highlightsMath'

export async function getHighlights(_email) {
  const row = await fetchRow()
  return Array.isArray(row?.highlights) ? row.highlights : []
}

// Sempre acrescenta (cada marcação tem um id próprio, gerado por quem
// chama — ver ReadingBlockView.jsx) — nunca substitui outra.
export function saveHighlight(_email, highlight) {
  return withRowLock(async () => {
    const current = await getHighlights(_email)
    const next = [...current, highlight]
    const updated = await updateRow({ highlights: next })
    return updated?.highlights ?? next
  })
}

// Marca um versículo sem duplicar (withVerseMarked): lê e grava na mesma
// fila, então a marca feita agora há pouco na leitura também conta.
export function markVerse(_email, highlight, options) {
  return withRowLock(async () => {
    const current = await getHighlights(_email)
    const next = withVerseMarked(current, highlight, options)
    if (next === current) return current
    const updated = await updateRow({ highlights: next })
    return updated?.highlights ?? next
  })
}

// tags/sharedGroupIds opcionais (a nota de versículo, N4) — omitidos,
// preservam o que já existia (mesmo padrão de `color`): trocar só a cor
// de uma marcação não mexe nas etiquetas nem nos grupos.
export function updateHighlightText(_email, id, text, color, tags, sharedGroupIds) {
  return withRowLock(async () => {
    const current = await getHighlights(_email)
    const next = current.map(h => h.id === id ? {
      ...h, text, color: color ?? h.color,
      tags: tags ?? h.tags ?? [],
      sharedGroupIds: sharedGroupIds ?? h.sharedGroupIds ?? [],
      updatedAt: new Date().toISOString(),
    } : h)
    const updated = await updateRow({ highlights: next })
    return updated?.highlights ?? next
  })
}

// A nota de versículo (N4) pode ser estendida aos versículos vizinhos:
// troca só os versículos do registro.
export function updateHighlightVerses(_email, id, verses) {
  return withRowLock(async () => {
    const current = await getHighlights(_email)
    const next = current.map(h => h.id === id ? { ...h, verses, updatedAt: new Date().toISOString() } : h)
    const updated = await updateRow({ highlights: next })
    return updated?.highlights ?? next
  })
}

// "Apagar" pela interface NUNCA remove o registro de verdade — só marca
// `hidden`, escondendo de toda a UI (ver os filtros `!h.hidden` em quem lê
// highlights). O texto que a pessoa escreveu continua no banco pra
// sempre, só sai de fato se a conta inteira for cancelada (aí a linha de
// user_data inteira é apagada, ver api/delete-account.js — não precisa de
// nenhuma limpeza extra aqui).
export function hideHighlight(_email, id) {
  return withRowLock(async () => {
    const current = await getHighlights(_email)
    const next = current.map(h => h.id === id ? { ...h, hidden: true, hiddenAt: new Date().toISOString() } : h)
    const updated = await updateRow({ highlights: next })
    return updated?.highlights ?? next
  })
}
