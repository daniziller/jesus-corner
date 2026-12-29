// Frase de aplicação da Reflexão diária (passo "Aplicar") — duas coisas
// diferentes guardadas no mesmo notesStore.js (tabela user_data, coluna
// notes), com chaves distintas:
//
// - application:{dateKey} — uma por dia, o HISTÓRICO (aparece na
//   Biblioteca, em Aplicações).
// - application:pinned — a ÚNICA frase "fixada" pro card da Home
//   (HomeScreen.jsx). Só muda quando a pessoa escreve uma frase nova E
//   confirma que quer trocar (ver ReflectionScreen.jsx) — a primeira frase
//   de todas fixa sozinha, sem perguntar, já que não tem o que comparar.
import { getNotes, saveNote, noteTextOf, noteSessionTitleOf, noteReminderRequestedOf, parseNoteKey } from '../notes/notesStore'
import { keepNote, sendNote } from '../notes/notasPendentesStore'
import { dateKey } from '../utils/dateKey'

export const PINNED_APPLICATION_KEY = 'application:pinned'

export function dailyApplicationKeyFor(date = new Date()) {
  return `application:${dateKey(date)}`
}

export async function getPinnedApplicationPhrase(email) {
  const notes = await getNotes(email)
  return noteTextOf(notes[PINNED_APPLICATION_KEY])
}

export function setPinnedApplicationPhrase(email, text) {
  return saveNote(email, PINNED_APPLICATION_KEY, text)
}

// Fixa a frase mesmo sem conexão: fica no aparelho e vai depois. `ifEmpty`:
// só se ainda não houver nenhuma fixada (a primeira de todas fixa sozinha).
export function pinPhraseWhenPossible(text, { ifEmpty = false } = {}) {
  const now = new Date().toISOString()
  keepNote(PINNED_APPLICATION_KEY, { visit: 'fixar', kind: 'set', at: now, when: now, text, ifEmpty })
  return sendNote(PINNED_APPLICATION_KEY)
}

// A frase fixada + de qual dia do histórico ela veio, para o cartão da frase
// no Hoje. A frase fixada em si não guarda essa referência (ver comentário
// em ApplicationPhrasesScreen.jsx/syncPinnedIfMatches): acha a entrada
// diária mais recente com o MESMO texto. (O "Cumpri" saiu em 2026-12-29, a
// pedido dela; o `fulfilled` das frases antigas fica guardado, sem uso.)
export async function getPinnedApplicationEntry(email) {
  const notes = await getNotes(email)
  const pinnedText = noteTextOf(notes[PINNED_APPLICATION_KEY])
  if (!pinnedText) return null
  let best = null
  for (const [key, entry] of Object.entries(notes)) {
    const parsed = parseNoteKey(key)
    if (parsed.type !== 'application-phrase') continue
    if (noteTextOf(entry) !== pinnedText) continue
    if (!best || parsed.date > best.date) best = { key, date: parsed.date, entry }
  }
  return {
    text: pinnedText,
    key: best?.key ?? null,
    date: best?.date ?? null,
    sessionTitle: best?.entry ? noteSessionTitleOf(best.entry) : null,
    reminderRequested: best?.entry ? noteReminderRequestedOf(best.entry) : false,
  }
}
