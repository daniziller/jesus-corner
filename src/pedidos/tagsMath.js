// tagsMath.js — as TAGS dos pedidos de oração, parte pura.
//
// Pedido dela (2026-12-16): em vez de temas prontos, a própria pessoa cria
// as tags dela ("Família", "Trabalho", "Célula"…) e os pedidos se separam
// conforme ela vai criando. As tags são SÓ DELA: ficam na linha dela em
// user_data (coluna prayer_tags, migration 0106), ninguém mais vê — nem
// quem fez o pedido. Ela renomeia e apaga quando quiser.
//
// O que é guardado: { tags: [{ id, name }], byRequest: { [idDoPedido]: idDaTag } }
// — uma tag por pedido. Vale para os pedidos dela e para os de amigos; os
// pedidos feitos em GRUPO não levam tag: aparecem à parte, por grupo.

export const MAX_TAGS = 12
export const MAX_TAG_NAME = 24
export const EMPTY_TAGS = Object.freeze({ tags: [], byRequest: {} })

// Espaços a mais saem; o resto fica como a pessoa escreveu.
export function cleanTagName(name) {
  return String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TAG_NAME)
}

const same = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'accent' }) === 0

// O que veio do banco, em forma segura: só tags com id e nome, sem
// repetir id, no máximo MAX_TAGS; e só marcações que apontam para uma tag
// que existe.
export function normalizeTags(raw) {
  const tags = []
  const ids = new Set()
  for (const t of Array.isArray(raw?.tags) ? raw.tags : []) {
    const id = typeof t?.id === 'string' ? t.id : ''
    const name = cleanTagName(t?.name)
    if (!id || !name || ids.has(id) || tags.length >= MAX_TAGS) continue
    ids.add(id)
    tags.push({ id, name })
  }
  const byRequest = {}
  const src = raw?.byRequest && typeof raw.byRequest === 'object' ? raw.byRequest : {}
  for (const [requestId, tagId] of Object.entries(src)) if (ids.has(tagId)) byRequest[requestId] = tagId
  return { tags, byRequest }
}

// Por que um nome não serve: 'empty' (vazio), 'duplicate' (já existe outra
// tag com esse nome — sem contar maiúsculas) ou 'limit' (já são MAX_TAGS).
// `exceptId`: a própria tag, ao renomear. Serve: null.
export function tagNameError(state, name, exceptId = null) {
  const clean = cleanTagName(name)
  if (!clean) return 'empty'
  if (state.tags.some(t => t.id !== exceptId && same(t.name, clean))) return 'duplicate'
  if (!exceptId && state.tags.length >= MAX_TAGS) return 'limit'
  return null
}

// Cada mudança devolve um estado novo (ou o mesmo, se nada muda).
export function addTag(state, name, id) {
  if (tagNameError(state, name) || !id) return state
  return { ...state, tags: [...state.tags, { id, name: cleanTagName(name) }] }
}

export function renameTag(state, id, name) {
  if (tagNameError(state, name, id) || !state.tags.some(t => t.id === id)) return state
  return { ...state, tags: state.tags.map(t => (t.id === id ? { ...t, name: cleanTagName(name) } : t)) }
}

// Apagar uma tag não apaga pedido nenhum: os pedidos dela voltam a ficar
// sem tag.
export function removeTag(state, id) {
  if (!state.tags.some(t => t.id === id)) return state
  return {
    tags: state.tags.filter(t => t.id !== id),
    byRequest: Object.fromEntries(Object.entries(state.byRequest).filter(([, tagId]) => tagId !== id)),
  }
}

// Põe um pedido numa tag; `tagId` nulo (ou de uma tag que não existe) tira
// a tag do pedido.
export function assignTag(state, requestId, tagId) {
  const valid = state.tags.some(t => t.id === tagId)
  if ((state.byRequest[requestId] ?? null) === (valid ? tagId : null)) return state
  const byRequest = { ...state.byRequest }
  if (valid) byRequest[requestId] = tagId
  else delete byRequest[requestId]
  return { ...state, byRequest }
}

// A tag de um pedido ({ id, name }) ou null.
export function tagOf(state, requestId) {
  const id = state?.byRequest?.[requestId]
  return id ? state.tags.find(t => t.id === id) ?? null : null
}
