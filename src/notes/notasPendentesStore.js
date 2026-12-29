// notasPendentesStore.js — guarda no aparelho, na hora, o que a pessoa
// escreve, e envia para a conta (user_data.notes). A cópia só sai do
// aparelho quando a conta confirma; o que sobrou de uma visita anterior vai
// ao abrir o app e quando a internet volta. Regras em notasPendentesMath.js.
//
// Uma cópia por conta (a chave leva o id da pessoa): nunca atravessa contas,
// e some ao sair e ao excluir a conta (leavePendingNotes).
import { fetchRow, updateRow, getUserId, withRowLock } from '../backend/userDataStore'
import { applyChanges, markTried, putChange, removeSent } from './notasPendentesMath.js'

const KEY = 'jc_notes_pending'
const GUEST = 'guest'
let owner = GUEST
// A última versão de cada conta, para quando o aparelho não deixa guardar
// (sem espaço, modo privado) — aí o texto só dura enquanto o app está aberto.
const memory = new Map()
const leaving = new Set()

const storageKey = who => `${KEY}:${who}`

export function setNotesOwner(id) {
  owner = id ?? GUEST
  if (id) leaving.delete(id)
}

function read(who) {
  if (memory.has(who)) return memory.get(who)
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(who)) ?? 'null')
    return saved && typeof saved === 'object' ? saved : {}
  } catch { return {} }
}

// true: está mesmo guardado no aparelho.
function write(who, map) {
  const clean = Object.fromEntries(Object.entries(map).filter(([, list]) => list?.length))
  if (leaving.has(who)) {
    if (memory.has(who)) memory.set(who, clean)
    return false
  }
  try {
    if (Object.keys(clean).length) localStorage.setItem(storageKey(who), JSON.stringify(clean))
    else localStorage.removeItem(storageKey(who))
    memory.delete(who)
    return true
  } catch { /* fica só na memória */ }
  memory.set(who, clean)
  return false
}

// Guarda uma mudança. Devolve se ficou no aparelho.
export function keepNote(key, change) {
  const map = read(owner)
  return write(owner, { ...map, [key]: putChange(map[key], change) })
}

export function pendingChanges(key) {
  return read(owner)[key] ?? []
}

export function hasPendingNotes(who = owner) {
  return Object.keys(read(who)).length > 0
}

// Envia o que falta de uma chave, na fila da linha da pessoa: lê o que está
// na conta agora, soma e grava. Rejeita se não deu; a cópia continua.
export function sendNote(key, who = owner) {
  return withRowLock(async () => {
    if (!read(who)[key]?.length) return null
    if (((await getUserId()) ?? GUEST) !== who) throw new Error('other_account')
    const map = read(who)
    const changes = (map[key] ?? []).map(markTried)
    if (!changes.length) return null
    write(who, { ...map, [key]: changes })
    const row = await fetchRow()
    const notes = { ...(row?.notes ?? {}) }
    const before = notes[key] ?? null
    const entry = applyChanges(before, changes, new Date().toISOString())
    if (entry !== before) {
      if (entry) notes[key] = entry
      else delete notes[key]
      if (!(await updateRow({ notes }))) throw new Error('not_saved')
    }
    const after = read(who)
    write(who, { ...after, [key]: removeSent(after[key], changes) })
    return entry
  })
}

// Tudo o que ficou de antes. Devolve quantas chaves foram enviadas.
export async function sendAllNotes(who = owner) {
  let sent = 0
  for (const key of Object.keys(read(who))) {
    try { await sendNote(key, who); sent++ } catch (err) { console.error('[notas] enviar', err); return sent }
  }
  return sent
}

// Para abrir uma tela: envia o que faltava e lê as notas da conta, já com o
// que ainda não foi. Rejeita se a conta não pôde ser lida.
export async function loadNotesWithPending() {
  await sendAllNotes()
  const notes = { ...((await fetchRow())?.notes ?? {}) }
  for (const [key, changes] of Object.entries(read(owner))) {
    const entry = applyChanges(notes[key], changes, new Date().toISOString())
    if (entry) notes[key] = entry
    else delete notes[key]
  }
  return notes
}

// O que está só no aparelho, para mostrar quando a conta não responde.
export function pendingEntry(key) {
  return applyChanges(null, pendingChanges(key), new Date().toISOString())
}

// Sair da conta (ou excluí-la): a cópia sai do aparelho na hora e fica na
// memória só para uma última tentativa de envio, enquanto a sessão existe.
export async function leavePendingNotes(who) {
  if (!who) return
  const map = read(who)
  leaving.add(who)
  try { localStorage.removeItem(storageKey(who)) } catch { /* sem localStorage */ }
  memory.set(who, map)
  await sendAllNotes(who)
}
export function forgetPendingNotes(who) {
  if (!who) return
  memory.delete(who)
}
