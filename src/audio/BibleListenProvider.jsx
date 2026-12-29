// BibleListenProvider.jsx — a Bíblia em áudio: um player só, no topo do
// app, que continua tocando enquanto a pessoa navega. Quem usa:
// - a chave Ler | Ouvir da aba Bíblia (BibliaRaiz.jsx): "Continuar
//   ouvindo" e a folha de capítulos de cada livro;
// - o fone do topo da leitura (LeituraTopo.jsx) e a linha "Ouvir o
//   capítulo" das Ferramentas (ReadingBlockView.jsx);
// - o mini-player e o player de tela cheia (src/components/escuta/).
//
// Regras (pedido dela, 2026-12-09):
// - só a gravação da Nova Almeida Atualizada (API.Bible, via
//   recordedBible.js): em inglês o modo áudio fica escondido (`available`
//   falso) até haver uma gravação autorizada;
// - só Premium (`allowed`);
// - toca capítulo atrás de capítulo, livro atrás de livro, até a pessoa
//   parar — ou até o timer para dormir, se ela ligar;
// - ouvir NÃO marca capítulo como lido.
//
// Toca no <audio> compartilhado da voz (sharedAudioElement), destravado no
// gesto por primeSpeech — por isso play() e resumeLast() devem ser chamados
// dentro do toque. O modo mãos-livres para este player ao começar.
// A parte pura (capítulo seguinte, velocidade, timer, formato) está em
// escutaMath.js.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { sharedAudioElement, primeSpeech } from './premiumSpeech'
import { recordedAudioFor, recordedChapterLink, reportRecordedUse } from './recordedBible'
import { withTimeout } from './playbackWatch'
import {
  chapterAudioId, nextChapterOf, prevChapterOf, seekTarget, nextRate, nextSleep, parseLastListen, LISTEN_RATES,
} from './escutaMath'

const LAST_KEY = 'jc_listen_last'
const RATE_KEY = 'jc_listen_rate'
const SAVE_EVERY_MS = 5000
// Sem resposta nesse tempo, vira erro com "tentar de novo" (era para sempre
// "Carregando…").
const LINK_TIMEOUT_MS = 12000

const ListenContext = createContext(null)

// Fora do provider (testes de tela isolada), um player que não existe.
const NOOP = {
  available: false, allowed: false, current: null, status: 'idle', time: 0, duration: null, rate: 1, sleep: 'off',
  sleepEndsAt: null, playerOpen: false, last: null, active: false,
  play() {}, resumeLast() {}, toggle() {}, next() {}, prev() {}, seekBy() {}, seekTo() {}, cycleRate() {}, cycleSleep() {},
  stop() {}, openPlayer() {}, closePlayer() {}, isCurrent: () => false, hasNext: false, hasPrev: false,
}
export function useBibleListen() {
  return useContext(ListenContext) ?? NOOP
}

function readStore(key) {
  try { return localStorage.getItem(key) } catch { return null }
}
function writeStore(key, value) {
  try { localStorage.setItem(key, value) } catch { /* sem storage */ }
}

export function BibleListenProvider({ lang, hasPremium, children }) {
  const available = !!recordedAudioFor(lang)
  const allowed = available && !!hasPremium

  const [current, setCurrent] = useState(null) // { book, chapter }
  // idle | loading | playing | paused | ended | error
  const [status, setStatus] = useState('idle')
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(null)
  const [rate, setRate] = useState(() => {
    const r = Number(readStore(RATE_KEY))
    return LISTEN_RATES.includes(r) ? r : 1
  })
  const [sleep, setSleep] = useState('off')
  const [sleepEndsAt, setSleepEndsAt] = useState(null)
  const [playerOpen, setPlayerOpen] = useState(false)
  const [last, setLast] = useState(() => parseLastListen(readStore(LAST_KEY)))

  const loadIdRef = useRef(0)
  const currentRef = useRef(null)
  const rateRef = useRef(rate)
  const sleepRef = useRef(sleep)
  const lastSaveRef = useRef(0)
  // O link do capítulo ainda não chegou; e a pessoa pausou nesse meio-tempo.
  const pendingRef = useRef(false)
  const heldRef = useRef(false)
  // O <audio> já tem o capítulo da tela (senão, o tempo dele é de outro).
  const attachedRef = useRef(false)
  rateRef.current = rate
  sleepRef.current = sleep

  const el = () => sharedAudioElement()

  const saveLast = useCallback((force = false) => {
    const a = el()
    const cur = currentRef.current
    if (!a || !cur || !attachedRef.current) return
    const now = Date.now()
    if (!force && now - lastSaveRef.current < SAVE_EVERY_MS) return
    lastSaveRef.current = now
    const entry = { book: cur.book, chapter: cur.chapter, time: Math.floor(a.currentTime || 0), duration: Number.isFinite(a.duration) ? a.duration : null }
    writeStore(LAST_KEY, JSON.stringify(entry))
    setLast(parseLastListen(entry))
  }, [])

  const detach = useCallback(() => {
    const a = el()
    if (!a) return
    a.onloadedmetadata = a.ontimeupdate = a.onended = a.onerror = a.onplay = a.onpause = a.onwaiting = a.onplaying = null
  }, [])

  // Carrega e toca um capítulo. `startAt`: segundos (retomar de onde parou).
  const load = useCallback(async (book, chapter, { startAt = 0, retry = false, autoplay = true } = {}) => {
    const a = el()
    const id = chapterAudioId(book, chapter)
    if (!a || !id) return
    const myId = ++loadIdRef.current
    const isMine = () => myId === loadIdRef.current
    // O capítulo anterior para já: enquanto o link não chega, ele seguiria
    // tocando com o nome do novo na tela.
    detach()
    if (!a.paused && !a.ended && !a.src.startsWith('data:')) { try { a.pause() } catch { /* noop */ } }
    pendingRef.current = true
    attachedRef.current = false
    heldRef.current = !autoplay
    currentRef.current = { book, chapter }
    setCurrent({ book, chapter })
    setStatus('loading')
    setTime(startAt)
    if (!retry) setDuration(null)
    let link
    try {
      link = await withTimeout(recordedChapterLink(id, { fresh: retry }), LINK_TIMEOUT_MS)
    } catch {
      if (isMine()) { pendingRef.current = false; setStatus('error') }
      return
    }
    if (!isMine()) return
    pendingRef.current = false
    a.onloadedmetadata = () => {
      if (!isMine()) return
      setDuration(Number.isFinite(a.duration) ? a.duration : null)
      if (startAt > 0) { try { a.currentTime = startAt } catch { /* segue do começo */ } }
    }
    a.ontimeupdate = () => {
      if (!isMine()) return
      setTime(a.currentTime)
      if (Number.isFinite(a.duration)) setDuration(a.duration)
      saveLast()
    }
    a.onplaying = a.onplay = () => { if (isMine()) setStatus('playing') }
    a.onwaiting = () => { if (isMine() && !a.paused) setStatus('loading') }
    a.onpause = () => { if (isMine() && !a.ended) { setStatus('paused'); saveLast(true) } }
    a.onended = () => {
      if (!isMine()) return
      if (sleepRef.current === 'chapter') {
        setSleep('off'); setSleepEndsAt(null)
        setStatus('ended')
        const n = nextChapterOf(book, chapter)
        const entry = n ? { book: n.book, chapter: n.chapter, time: 0 } : { book, chapter, time: 0 }
        writeStore(LAST_KEY, JSON.stringify(entry)); setLast(parseLastListen(entry))
        return
      }
      const n = nextChapterOf(book, chapter)
      if (n) load(n.book, n.chapter)
      else setStatus('ended')
    }
    a.onerror = () => {
      if (!isMine()) return
      // O link venceu (pausa longa, por exemplo): pede outro e segue de
      // onde parou, uma vez.
      if (!retry) load(book, chapter, { startAt: a.currentTime || startAt, retry: true, autoplay: !a.paused })
      else setStatus('error')
    }
    a.src = link.url
    attachedRef.current = true
    a.playbackRate = rateRef.current
    // Pausou enquanto carregava: fica pronto, e só toca quando ela pedir.
    if (heldRef.current) setStatus('paused')
    else {
      a.play().catch(err => {
        if (!isMine() || err?.name === 'AbortError') return
        setStatus('paused')
      })
    }
    reportRecordedUse(link.fumsToken)
    const n = nextChapterOf(book, chapter)
    const nextId = n && chapterAudioId(n.book, n.chapter)
    if (nextId) recordedChapterLink(nextId).catch(() => {})
  }, [detach, saveLast])

  const play = useCallback((book, chapter, { startAt = 0, open = false } = {}) => {
    if (!allowed) return
    primeSpeech() // destrava o <audio> no iOS (dentro do toque)
    load(book, chapter, { startAt })
    if (open) setPlayerOpen(true)
  }, [allowed, load])

  const resumeLast = useCallback(({ open = false } = {}) => {
    if (!last) return
    play(last.book, last.chapter, { startAt: last.time, open })
  }, [last, play])

  const toggle = useCallback(() => {
    const a = el()
    const cur = currentRef.current
    if (!a || !cur) return
    if (status === 'ended') {
      const n = nextChapterOf(cur.book, cur.chapter)
      play(n?.book ?? cur.book, n?.chapter ?? cur.chapter)
      return
    }
    // Ainda carregando: pausar (e retomar) vale desde já.
    if (pendingRef.current) {
      heldRef.current = !heldRef.current
      setStatus(heldRef.current ? 'paused' : 'loading')
      return
    }
    if (status === 'error') { load(cur.book, cur.chapter, { startAt: time, retry: true }); return }
    if (a.paused) a.play().catch(() => setStatus('paused'))
    else a.pause()
  }, [status, time, play, load])

  const next = useCallback(() => {
    const cur = currentRef.current
    const n = cur && nextChapterOf(cur.book, cur.chapter)
    if (n) load(n.book, n.chapter)
  }, [load])
  const prev = useCallback(() => {
    const a = el()
    const cur = currentRef.current
    if (!cur) return
    // Como nos players de música: com mais de 5 s tocados, volta pro começo.
    if (a && attachedRef.current && a.currentTime > 5) { a.currentTime = 0; return }
    const p = prevChapterOf(cur.book, cur.chapter)
    if (p) load(p.book, p.chapter)
  }, [load])

  const seekTo = useCallback(sec => {
    const a = el()
    if (!a || !currentRef.current || !attachedRef.current) return
    try { a.currentTime = seekTarget(sec, 0, a.duration) } catch { /* noop */ }
    setTime(a.currentTime)
  }, [])
  const seekBy = useCallback(delta => {
    const a = el()
    if (!a || !currentRef.current) return
    seekTo(seekTarget(a.currentTime, delta, a.duration))
  }, [seekTo])

  const cycleRate = useCallback(() => {
    const r = nextRate(rateRef.current)
    setRate(r)
    writeStore(RATE_KEY, String(r))
    const a = el()
    if (a && currentRef.current) a.playbackRate = r
  }, [])

  const cycleSleep = useCallback(() => {
    const s = nextSleep(sleepRef.current)
    setSleep(s)
    setSleepEndsAt(typeof s === 'number' ? Date.now() + s * 60000 : null)
  }, [])

  // Timer para dormir em minutos: pausa quando acaba.
  useEffect(() => {
    if (!sleepEndsAt) return undefined
    const id = setTimeout(() => {
      if (pendingRef.current) { heldRef.current = true; setStatus('paused') }
      else { try { el()?.pause() } catch { /* noop */ } }
      setSleep('off'); setSleepEndsAt(null)
    }, Math.max(0, sleepEndsAt - Date.now()))
    return () => clearTimeout(id)
  }, [sleepEndsAt])

  const stop = useCallback(() => {
    if (!currentRef.current) return
    saveLast(true)
    loadIdRef.current++
    detach()
    const a = el()
    try { if (a) { a.pause(); a.removeAttribute('src'); a.load() } } catch { /* noop */ }
    currentRef.current = null
    pendingRef.current = false
    attachedRef.current = false
    setCurrent(null); setStatus('idle'); setTime(0); setDuration(null)
    setSleep('off'); setSleepEndsAt(null); setPlayerOpen(false)
  }, [detach, saveLast])

  // Sem permissão (trocou pra inglês, perdeu o Premium): para.
  useEffect(() => { if (!allowed) stop() }, [allowed, stop])

  // Botões do fone, do carro e da tela de bloqueio (Media Session).
  const actionsRef = useRef(null)
  actionsRef.current = { toggle, next, prev, seekBy, seekTo }
  useEffect(() => {
    const ms = typeof navigator !== 'undefined' ? navigator.mediaSession : null
    if (!ms || !current) return undefined
    const set = (action, fn) => { try { ms.setActionHandler(action, fn) } catch { /* ação não suportada */ } }
    set('play', () => actionsRef.current.toggle())
    set('pause', () => actionsRef.current.toggle())
    set('nexttrack', () => actionsRef.current.next())
    set('previoustrack', () => actionsRef.current.prev())
    set('seekbackward', () => actionsRef.current.seekBy(-15))
    set('seekforward', () => actionsRef.current.seekBy(15))
    set('seekto', d => { if (d?.seekTime != null) actionsRef.current.seekTo(d.seekTime) })
    try {
      if (typeof MediaMetadata !== 'undefined') {
        ms.metadata = new MediaMetadata({ title: `${current.book} ${current.chapter}`, artist: recordedAudioFor(lang)?.label ?? '', album: 'Jesus Corner' })
      }
    } catch { /* noop */ }
    return undefined
  }, [current, lang])
  useEffect(() => {
    const ms = typeof navigator !== 'undefined' ? navigator.mediaSession : null
    if (!ms || !current) return
    try { ms.playbackState = status === 'playing' ? 'playing' : 'paused' } catch { /* noop */ }
  }, [current, status])

  const value = useMemo(() => ({
    available, allowed, current, status, time, duration, rate, sleep, sleepEndsAt, playerOpen, last,
    active: !!current,
    hasNext: !!(current && nextChapterOf(current.book, current.chapter)),
    hasPrev: !!(current && prevChapterOf(current.book, current.chapter)),
    isCurrent: (book, chapter) => !!current && current.book === book && current.chapter === chapter,
    play, resumeLast, toggle, next, prev, seekBy, seekTo, cycleRate, cycleSleep, stop,
    openPlayer: () => setPlayerOpen(true),
    closePlayer: () => setPlayerOpen(false),
  }), [available, allowed, current, status, time, duration, rate, sleep, sleepEndsAt, playerOpen, last, play, resumeLast, toggle, next, prev, seekBy, seekTo, cycleRate, cycleSleep, stop])

  return <ListenContext.Provider value={value}>{children}</ListenContext.Provider>
}
