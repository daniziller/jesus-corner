// usePedidos.js — a lista de pedidos de oração de uma tela (Súplica, S2;
// lista, O1) e o "orei" com resposta na hora: o toque muda a tela antes de
// o servidor responder e volta atrás se a gravação falhar.
import { useState, useEffect, useRef, useCallback } from 'react'
import { pedidosApi } from './pedidosApi'
import { applyOrei, revertOrei, countsForOthers } from './pedidosMath.js'
import { EMPTY_TAGS, normalizeTags, addTag, renameTag, removeTag, assignTag } from './tagsMath.js'

const newTagId = () => globalThis.crypto?.randomUUID?.() ?? `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

// `active`: a tela está à vista. As telas dos passos ficam montadas; ao
// voltar a aparecer, a lista e as tags são lidas de novo (podem ter mudado
// noutra tela).
export function usePedidos({ api = pedidosApi, enabled = true, active = true } = {}) {
  const [list, setList] = useState(null)
  const [error, setError] = useState(false)
  // Quantas vezes orei por pedidos de outras pessoas (null: não se sabe).
  const [othersPrayed, setOthersPrayed] = useState(null)
  // Os pedidos marcados desde que a tela abriu — só esses a Súplica deixa
  // desmarcar — e como cada um estava antes da marca.
  const [sessionMarks, setSessionMarks] = useState(() => new Set())
  const beforeRef = useRef(new Map())
  // Uma gravação de cada vez por pedido: marcar e desmarcar em seguida
  // chegam ao servidor na ordem dos toques.
  const queueRef = useRef(new Map())

  // As tags da pessoa (tagsMath): a tela muda na hora; cada mudança é
  // gravada na ordem, em cima do que está no servidor (api.changeTags).
  // `tagsError`: a última gravação falhou (a mudança foi desfeita).
  const [tags, setTags] = useState(EMPTY_TAGS)
  const tagsRef = useRef(EMPTY_TAGS)
  const tagsQueueRef = useRef(Promise.resolve())
  const tagsPendingRef = useRef(0)
  const [tagsError, setTagsError] = useState(false)

  const reload = useCallback(() => api.load()
    .then(next => { setList(next.pedidos); setOthersPrayed(next.othersPrayed ?? null); setError(false) })
    .catch(err => { console.error('[pedidos] carregar', err); setError(true) }), [api])
  // Sem as tags (falha de leitura), a lista ainda vale: tudo aparece "Sem
  // tag". Com uma gravação a caminho, a leitura não passa por cima dela.
  const reloadTags = useCallback(() => {
    if (!api.loadTags) return
    api.loadTags()
      .then(loaded => { if (tagsPendingRef.current === 0) { tagsRef.current = normalizeTags(loaded); setTags(tagsRef.current) } })
      .catch(err => console.error('[pedidos] tags', err))
  }, [api])
  useEffect(() => { if (enabled && active) { reload(); reloadTags() } }, [enabled, active, reload, reloadTags])

  function patch(id, fn) {
    setList(prev => prev?.map(r => (r.id === id ? fn(r) : r)) ?? prev)
  }
  function mark(id, on) {
    setSessionMarks(prev => { const next = new Set(prev); if (on) next.add(id); else next.delete(id); return next })
  }
  // Um "orei" num pedido de outra pessoa soma (ou devolve) uma oração
  // pelos outros.
  function countOther(p, delta) {
    if (countsForOthers(p)) setOthersPrayed(n => (n == null ? n : Math.max(0, n + delta)))
  }
  function enqueue(id, job) {
    const run = (queueRef.current.get(id) ?? Promise.resolve()).then(job)
    queueRef.current.set(id, run.catch(() => {}))
    return run
  }

  function orar(p) {
    if (p.prayedToday) return
    beforeRef.current.set(p.id, p)
    patch(p.id, applyOrei)
    mark(p.id, true)
    countOther(p, 1)
    enqueue(p.id, () => api.orar(p)).catch(err => {
      console.error('[pedidos] orei', err)
      patch(p.id, r => revertOrei(r, p))
      mark(p.id, false)
      countOther(p, -1)
    })
  }

  function desfazer(p) {
    const before = beforeRef.current.get(p.id)
    if (!before || !sessionMarks.has(p.id)) return
    patch(p.id, r => revertOrei(r, before))
    mark(p.id, false)
    countOther(p, -1)
    enqueue(p.id, () => api.desfazer(before)).catch(err => {
      console.error('[pedidos] desfazer orei', err)
      patch(p.id, applyOrei)
      mark(p.id, true)
      countOther(p, 1)
    })
  }

  function changeTags(change) {
    const before = tagsRef.current
    const next = change(before)
    if (next === before) return
    tagsRef.current = next
    setTags(next)
    setTagsError(false)
    tagsPendingRef.current += 1
    const run = tagsQueueRef.current.then(() => api.changeTags(change))
    tagsQueueRef.current = run.catch(() => {})
    run.then(saved => {
      tagsPendingRef.current -= 1
      // Sem outra mudança a caminho, vale o que ficou gravado (traz o que
      // outra tela tenha mudado).
      if (tagsPendingRef.current === 0 && saved) { tagsRef.current = normalizeTags(saved); setTags(tagsRef.current) }
    }, err => {
      tagsPendingRef.current -= 1
      console.error('[pedidos] gravar tags', err)
      // Desfaz só se nada mudou depois desta.
      if (tagsRef.current === next) { tagsRef.current = before; setTags(before) }
      setTagsError(true)
    })
  }
  // Cria uma tag e devolve o id dela (null se o nome não serve).
  function criarTag(name) {
    const id = newTagId()
    changeTags(state => addTag(state, name, id))
    return tagsRef.current.tags.some(tag => tag.id === id) ? id : null
  }
  const renomearTag = (id, name) => changeTags(state => renameTag(state, id, name))
  const apagarTag = id => changeTags(state => removeTag(state, id))
  // Põe (ou, com `tagId` nulo, tira) a tag de um pedido.
  const marcarTag = (requestId, tagId) => changeTags(state => assignTag(state, requestId, tagId))

  // Apaga um pedido meu: some da tela na hora; se a gravação falhar, volta
  // (a promessa rejeita, pra a folha poder avisar).
  function apagar(p) {
    const before = list
    setList(prev => prev?.filter(r => r.id !== p.id) ?? prev)
    return api.remove(p).then(
      () => { marcarTag(p.id, null) },
      err => { console.error('[pedidos] apagar', err); setList(before); throw err },
    )
  }

  return { list, loading: enabled && list == null && !error, error, othersPrayed, sessionMarks, orar, desfazer, apagar, tags, tagsError, criarTag, renomearTag, apagarTag, marcarTag, reload }
}
