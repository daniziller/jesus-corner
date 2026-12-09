// escutaMath.js — a parte pura da Bíblia em áudio (src/audio/BibleListenProvider.jsx
// e os componentes de src/components/escuta/): sem React, sem rede, sem áudio.
// Testes em scripts/test-biblia-audio.mjs.
//
// O áudio segue de capítulo em capítulo (e de livro em livro) até a pessoa
// parar — ou até o timer, se ela ligar um.
import { GAMIFICATION_BOOKS } from '../data/gamificationBlocks.js'
import { usfmForBook } from '../data/usfmCodes.js'

// Velocidades, na ordem em que o botão passa por elas.
export const LISTEN_RATES = [1, 1.25, 1.5, 2, 0.75]
export function nextRate(rate) {
  const i = LISTEN_RATES.indexOf(rate)
  return LISTEN_RATES[(i + 1) % LISTEN_RATES.length]
}
// "1×", "1,25×" (vírgula em português).
export function rateLabel(rate, lang = 'pt') {
  const n = String(rate)
  return `${lang === 'pt' ? n.replace('.', ',') : n}×`
}

// Timer para dormir: desligado, 15/30/60 minutos ou "no fim do capítulo".
export const SLEEP_OPTIONS = ['off', 15, 30, 60, 'chapter']
export function nextSleep(opt) {
  const i = SLEEP_OPTIONS.indexOf(opt)
  return SLEEP_OPTIONS[(i + 1) % SLEEP_OPTIONS.length]
}

const BOOK_INDEX = new Map(GAMIFICATION_BOOKS.map((b, i) => [b.nome, i]))

export function chaptersOf(book) {
  const i = BOOK_INDEX.get(book)
  return i == null ? 0 : GAMIFICATION_BOOKS[i].capitulos
}

// O capítulo seguinte: o próximo do livro, ou o 1 do próximo livro.
// Depois de Apocalipse 22, nulo.
export function nextChapterOf(book, chapter) {
  const i = BOOK_INDEX.get(book)
  if (i == null) return null
  if (chapter < GAMIFICATION_BOOKS[i].capitulos) return { book, chapter: chapter + 1 }
  const next = GAMIFICATION_BOOKS[i + 1]
  return next ? { book: next.nome, chapter: 1 } : null
}

// O capítulo anterior: o de antes no livro, ou o último do livro anterior.
// Antes de Gênesis 1, nulo.
export function prevChapterOf(book, chapter) {
  const i = BOOK_INDEX.get(book)
  if (i == null) return null
  if (chapter > 1) return { book, chapter: chapter - 1 }
  const prev = GAMIFICATION_BOOKS[i - 1]
  return prev ? { book: prev.nome, chapter: prev.capitulos } : null
}

// O id do capítulo na API.Bible ("GEN.42"), ou nulo.
export function chapterAudioId(book, chapter) {
  const code = usfmForBook(book)
  const n = Number(chapter)
  if (!code || !Number.isInteger(n) || n < 1 || n > chaptersOf(book)) return null
  return `${code}.${n}`
}

// Voltar/avançar 15 s, sem passar do começo nem do fim.
export function seekTarget(time, delta, duration) {
  const t = (Number(time) || 0) + delta
  const max = Number.isFinite(duration) && duration > 0 ? duration : Infinity
  return Math.max(0, Math.min(t, max))
}

// "3:12", "12:05", "1:02:03". Sem duração conhecida: "--:--".
export function formatClock(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '--:--'
  const s = Math.floor(sec)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}

// O ponto onde a pessoa parou ({ book, chapter, time }), lido do que ficou
// salvo. Inválido: nulo. Muito perto do fim (menos de 5 s): volta pro
// começo do capítulo.
export function parseLastListen(raw, duration = null) {
  let v = raw
  if (typeof v === 'string') { try { v = JSON.parse(v) } catch { return null } }
  if (!v || typeof v !== 'object') return null
  const chapter = Number(v.chapter)
  if (!chaptersOf(v.book) || !Number.isInteger(chapter) || chapter < 1 || chapter > chaptersOf(v.book)) return null
  let time = Number(v.time)
  if (!Number.isFinite(time) || time < 0) time = 0
  const dur = Number(v.duration ?? duration)
  if (Number.isFinite(dur) && dur > 0 && dur - time < 5) time = 0
  return { book: v.book, chapter, time: Math.floor(time), duration: Number.isFinite(dur) && dur > 0 ? dur : null }
}

// Progresso de 0 a 1 dentro do capítulo.
export function listenProgress(time, duration) {
  if (!Number.isFinite(duration) || duration <= 0) return 0
  return Math.max(0, Math.min(1, (Number(time) || 0) / duration))
}
