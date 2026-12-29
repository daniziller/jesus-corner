// Bíblia gravada — a Nova Almeida Atualizada narrada (BIBLE_AUDIO em
// src/data/bibleVersions.js), tocada no lugar da voz sintetizada quando o
// app está em português: na Bíblia em áudio (BibleListenProvider.jsx — a
// chave Ler | Ouvir da aba Bíblia e o fone da leitura) e no modo mãos-livres
// (HandsFreeScreen.jsx).
//
// O link do MP3 de cada capítulo vem de api/bible-audio.js (a chave da
// API.Bible fica no servidor) e vale cerca de uma hora; fica guardado na
// memória até vencer. Toca no mesmo <audio> da voz premium
// (sharedAudioElement), então primeSpeech, pauseSpeech, resumeSpeech e
// stopSpeaking valem igual. Se algo falhar, quem chama recebe onError com o
// capítulo onde parou e segue com a voz sintetizada.
import { supabase } from '../lib/supabaseClient'
import { apiUrl } from '../lib/apiUrl'
import { sharedAudioElement, isSpeechHeld } from './premiumSpeech'
import { watchPlayback, withTimeout } from './playbackWatch'
import { BIBLE_AUDIO } from '../data/bibleVersions'
import { isLinkFresh, chapterProgress, fumsBeaconUrl } from './onTheGoMath'

export { chapterIdsFor } from './onTheGoMath'

// A gravação do idioma do app, ou nulo (só há em português).
export function recordedAudioFor(lang) {
  return BIBLE_AUDIO[lang] ?? null
}

const links = new Map()
const LINK_TIMEOUT_MS = 12000

// O link (e o token do FUMS) de um capítulo ("GEN.42"), guardado até
// vencer; `fresh` pede um novo. Rejeita se a API não responder.
export function recordedChapterLink(id, opts) {
  return chapterLink(id, opts)
}

async function chapterLink(id, { fresh = false } = {}) {
  const hit = links.get(id)
  if (!fresh && hit && isLinkFresh(hit, Date.now() / 1000)) return hit
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  if (!token) throw new Error('no_auth')
  const res = await fetch(apiUrl(`/api/bible-audio?chapter=${encodeURIComponent(id)}`), {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error(`bible_audio_http_${res.status}`)
  const payload = await res.json()
  if (!payload?.url) throw new Error('bible_audio_no_url')
  links.set(id, payload)
  return payload
}

// Busca (e guarda) o link do primeiro capítulo antes de anunciar a
// gravação: se ela não responder, quem chama vai direto para a voz, sem
// prometer a gravação. Resolve true ou false, nunca rejeita.
export function recordedAvailable(ids) {
  if (!ids?.length) return Promise.resolve(false)
  return withTimeout(chapterLink(ids[0]), LINK_TIMEOUT_MS).then(() => true, () => false)
}

// FUMS (aviso de uso da API.Bible): um pedido por capítulo tocado.
const FUMS_SESSION = Math.random().toString(36).slice(2, 12)
function fumsDevice() {
  try {
    let id = localStorage.getItem('jc_fums_device')
    if (!id) {
      id = Math.random().toString(36).slice(2, 12)
      localStorage.setItem('jc_fums_device', id)
    }
    return id
  } catch {
    return FUMS_SESSION
  }
}
export function reportRecordedUse(token) {
  reportUse(token)
}
function reportUse(token) {
  const url = fumsBeaconUrl(token, fumsDevice(), FUMS_SESSION)
  if (!url || typeof Image === 'undefined') return
  try { new Image().src = url } catch { /* sem aviso, segue tocando */ }
}

// Toca um link no <audio> compartilhado e resolve no fim. Uma pausa
// durante o carregamento (o play() é interrompido) não é erro: o
// resumeSpeech retoma o mesmo elemento.
function playUrl(el, url, onTime, startAt = 0) {
  return new Promise((resolve, reject) => {
    let unwatch = () => {}
    const cleanup = () => { unwatch(); el.onended = el.onerror = el.ontimeupdate = el.onloadedmetadata = null }
    const fail = () => {
      const err = new Error('audio_error')
      err.at = el.currentTime || startAt
      cleanup()
      reject(err)
    }
    el.onended = () => { cleanup(); resolve() }
    el.onerror = fail
    el.ontimeupdate = () => onTime?.(el.currentTime, el.duration)
    if (startAt > 0) el.onloadedmetadata = () => { try { el.currentTime = startAt } catch { /* segue do começo */ } }
    el.src = url
    // Travou no meio (a internet caiu): quem chama pede outro link e, sem
    // ele, segue com a voz.
    unwatch = watchPlayback(el, { isMine: () => el.src === url, isHeld: isSpeechHeld, onStalled: fail })
    if (isSpeechHeld()) return
    el.play().catch(err => {
      if (err?.name === 'AbortError') return
      cleanup()
      reject(err)
    })
  })
}

// Toca os capítulos em sequência. Retorna { stop, done } como o
// speakSequence da voz. Opções:
//   onChapterStart(i)  — começou o capítulo i
//   onProgress(f)      — progresso de 0 a 1 da sequência inteira
//   betweenChapters(i) — antes do capítulo i (i > 0); pode devolver uma
//                        promise (o som de aviso do "Modo mãos-livres")
//   onDone()           — terminou tudo
//   onError(err, i)    — falhou no capítulo i; quem chama segue de lá com
//                        a voz sintetizada. Depois de onError, nada mais toca.
export function playRecordedChapters(ids, { onChapterStart, onProgress, betweenChapters, onDone, onError } = {}) {
  let stopped = false
  let resolveDone
  const done = new Promise(r => { resolveDone = r })
  const el = sharedAudioElement()

  ;(async () => {
    if (!el || ids.length === 0) {
      if (!stopped) { onError?.(new Error('no_audio'), 0); resolveDone() }
      return
    }
    for (let i = 0; i < ids.length; i++) {
      if (stopped) return
      let link
      try {
        link = await withTimeout(chapterLink(ids[i]), LINK_TIMEOUT_MS)
      } catch (err) {
        if (!stopped) { onError?.(err, i); resolveDone() }
        return
      }
      if (stopped) return
      if (i > 0) await betweenChapters?.(i)
      if (stopped) return
      onChapterStart?.(i)
      reportUse(link.fumsToken)
      if (ids[i + 1]) chapterLink(ids[i + 1]).catch(() => {})
      const onTime = (t, d) => onProgress?.(chapterProgress(i, ids.length, t, d))
      try {
        await playUrl(el, link.url, onTime)
      } catch (err) {
        if (stopped) return
        // O link venceu no meio (pausa longa, por exemplo): pede outro e
        // segue de onde parou, uma vez.
        try {
          const again = await withTimeout(chapterLink(ids[i], { fresh: true }), LINK_TIMEOUT_MS)
          if (stopped) return
          await playUrl(el, again.url, onTime, err.at)
        } catch (err2) {
          if (!stopped) { onError?.(err2, i); resolveDone() }
          return
        }
      }
    }
    if (!stopped) { onProgress?.(1); onDone?.(); resolveDone() }
  })()

  return {
    stop() {
      stopped = true
      try {
        if (el) {
          el.onended = el.onerror = el.ontimeupdate = el.onloadedmetadata = null
          el.pause(); el.removeAttribute('src'); el.load()
        }
      } catch { /* noop */ }
      resolveDone()
    },
    done,
  }
}
