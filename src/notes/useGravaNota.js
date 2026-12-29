// useGravaNota.js — grava sozinho o que a pessoa escreve: na hora numa cópia
// no aparelho e, pouco depois da última tecla, na conta — e também ao
// esconder o app e ao sair da tela. Sem conexão, a cópia fica e o envio é
// tentado de novo (aqui, a cada 5 s e quando a internet volta; depois, ao
// abrir o app — ver notasPendentesStore.js).
//
// `state`: 'idle' | 'saving' | 'saved' (a conta confirmou) | 'kept' (está só
// no aparelho, será enviado) | 'error' (nem no aparelho: só nesta tela).
import { useCallback, useEffect, useRef, useState } from 'react'
import { keepNote, sendNote } from './notasPendentesStore'
import { juntarTexto, nextChange, markTried } from './notasPendentesMath.js'
import { noteTextOf } from './noteKeys.js'

const SAVE_MS = 900
const RETRY_MS = 5000
// Quanto a tela espera a conta antes de dizer que ficou no aparelho.
const WAIT_MS = 8000
const defaultStore = { keep: keepNote, send: sendNote }

export function useGravaNota(store = defaultStore) {
  const [state, setState] = useState('idle')
  const [visit] = useState(() => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`)
  const lastRef = useRef(new Map()) // chave → a última mudança desta visita
  const dirtyRef = useRef(new Set())
  const keptRef = useRef(true)
  const failedRef = useRef(false)
  const storedRef = useRef(new Map()) // chave → quem quer saber o que ficou na conta
  const timerRef = useRef(null)
  const mountedRef = useRef(true)
  const seqRef = useRef(0)

  const flush = useCallback(async ({ show = false } = {}) => {
    clearTimeout(timerRef.current)
    const keys = [...dirtyRef.current]
    if (!keys.length) {
      // Nada falta. `show`: o botão Salvar. Depois de uma falha, a resposta
      // chegou fora do limite da tela: agora está na conta.
      if ((show || failedRef.current) && mountedRef.current) setState('saved')
      failedRef.current = false
      return true
    }
    // Sem conexão, ou tentando de novo depois de falhar, o aviso continua
    // dizendo onde o texto está, em vez de voltar a "Salvando…".
    const waiting = (failedRef.current && !show) || globalThis.navigator?.onLine === false
    if (mountedRef.current) setState(!waiting ? 'saving' : keptRef.current ? 'kept' : 'error')
    const results = await Promise.all(keys.map(key => {
      const sent = lastRef.current.get(key)
      // O que vai agora pode chegar mesmo sem resposta.
      lastRef.current.set(key, markTried(sent))
      const sending = store.send(key).then(entry => {
        if (entry && mountedRef.current) storedRef.current.get(key)?.(noteTextOf(entry))
        if (lastRef.current.get(key)?.at === sent.at) dirtyRef.current.delete(key)
        return true
      })
      return Promise.race([sending, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), WAIT_MS))])
        .catch(err => { console.error('[notas] gravar', err); return false })
    }))
    const ok = results.every(Boolean)
    failedRef.current = !ok
    if (mountedRef.current) {
      if (ok) { if (!dirtyRef.current.size) setState('saved') }
      else {
        setState(keptRef.current ? 'kept' : 'error')
        clearTimeout(timerRef.current)
        timerRef.current = setTimeout(() => { flushRef.current() }, RETRY_MS)
      }
    }
    return ok
  }, [store])
  const flushRef = useRef(flush)
  flushRef.current = flush

  // Uma mudança da pessoa em `key` (formato em notasPendentesMath.js).
  const change = useCallback((key, next) => {
    seqRef.current += 1
    const made = nextChange(lastRef.current.get(key), { ...next, visit, at: `${Date.now()}-${seqRef.current}` })
    lastRef.current.set(key, made)
    dirtyRef.current.add(key)
    keptRef.current = store.keep(key, made) !== false
    setState(cur => (cur === 'saved' ? 'idle' : cur))
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => { flushRef.current() }, SAVE_MS)
  }, [store, visit])

  useEffect(() => {
    mountedRef.current = true
    const onHide = () => { if (document.visibilityState === 'hidden') flushRef.current() }
    const now = () => { flushRef.current() }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', now)
    window.addEventListener('online', now)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', now)
      window.removeEventListener('online', now)
      mountedRef.current = false
      flushRef.current()
    }
  }, [])

  const knownOf = useCallback(key => lastRef.current.get(key)?.known ?? [], [])
  const onStored = useCallback((key, fn) => { storedRef.current.set(key, fn) }, [])
  return { state, change, flush, knownOf, onStored }
}

// Um texto só, editado inteiro numa nota (a folha livre, a frase do dia):
// `text` e `write` para o campo; `loaded` quando a nota guardada chega. O que
// foi escrito antes de ela chegar, ou noutro aparelho, entra junto no campo:
// o que a pessoa vê é o que fica guardado.
export function useTextoDaNota(grava, key) {
  const [text, setText] = useState('')
  const textRef = useRef('')
  const touchedRef = useRef(false)
  const knownRef = useRef([])
  const show = value => { textRef.current = value; setText(value) }
  const send = value => grava.change(key, { kind: 'text', known: knownRef.current, text: value })
  function write(value) {
    touchedRef.current = true
    show(value)
    send(value)
  }
  function loaded(saved) {
    if (!touchedRef.current) { knownRef.current = [saved]; show(saved); return }
    const merged = juntarTexto(saved, [...knownRef.current, ...grava.knownOf(key)], textRef.current)
    if (merged === textRef.current) return
    knownRef.current = [saved]
    show(merged)
    if (merged !== saved) send(merged)
  }
  grava.onStored(key, loaded)
  return { text, write, loaded, touchedRef }
}
