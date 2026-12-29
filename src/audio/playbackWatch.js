// playbackWatch.js — o modo mãos-livres não pode parar esperando um toque
// (pedido dela, 2026-12-29: "deixar tudo de forma contínua"). Três coisas o
// deixavam mudo no meio do caminho:
//   • o áudio travava (a internet caiu) ou o aparelho o pausava sozinho (uma
//     ligação) e ninguém o retomava — watchPlayback;
//   • um pedido à internet que nunca respondia — withTimeout;
//   • nos minutos em silêncio da oração, sem nenhum som tocando, o celular
//     suspendia o app com a tela apagada — keepAwake.
// `withTimeout` e `playbackVerdict` são puros (scripts/test-maos-livres-continuo.mjs).

export function withTimeout(promise, ms) {
  let timer
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), ms) })
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer))
}

export const STALL_SECONDS = 20
const RESUME_SECONDS = 3

// O que fazer com um áudio que devia estar tocando. `still`: há quantos
// segundos ele não anda; `held`: a pessoa pausou.
//   'ok' | 'resume' (foi pausado por fora: toca de novo) | 'stalled'
export function playbackVerdict({ paused, ended, held, still }) {
  if (held || ended) return 'ok'
  if (still >= STALL_SECONDS) return 'stalled'
  return paused && still >= RESUME_SECONDS ? 'resume' : 'ok'
}

// Confere o áudio a cada segundo, enquanto ele for o do elemento (`isMine`).
// Devolve a função que para de conferir.
export function watchPlayback(el, { isMine, isHeld, onStalled }) {
  let last = el.currentTime
  let still = 0
  const id = setInterval(() => {
    if (!isMine()) { clearInterval(id); return }
    if (isHeld() || el.currentTime !== last) { last = el.currentTime; still = 0; return }
    still++
    const verdict = playbackVerdict({ paused: el.paused, ended: el.ended, held: isHeld(), still })
    if (verdict === 'resume') el.play().catch(() => {})
    else if (verdict === 'stalled') { clearInterval(id); onStalled() }
  }, 1000)
  return () => clearInterval(id)
}

// Um som grave demais e baixo demais para se ouvir, em volta contínua: com
// áudio tocando, o celular não suspende o app nos minutos em silêncio, e os
// botões do fone seguem valendo. Começa dentro do toque em "Iniciar".
let _quiet = null
function quietUrl() {
  const rate = 8000
  const samples = rate * 5
  const view = new DataView(new ArrayBuffer(44 + samples * 2))
  const text = (at, s) => { for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i)) }
  text(0, 'RIFF'); view.setUint32(4, 36 + samples * 2, true); text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true)
  text(36, 'data'); view.setUint32(40, samples * 2, true)
  // 40 Hz a -66 dB; 200 voltas completas em 5 s, então a emenda não estala.
  for (let i = 0; i < samples; i++) view.setInt16(44 + i * 2, Math.round(16 * Math.sin((2 * Math.PI * 40 * i) / rate)), true)
  return URL.createObjectURL(new Blob([view.buffer], { type: 'audio/wav' }))
}
export function keepAwake(on) {
  try {
    if (!on) { _quiet?.pause(); return }
    if (!_quiet) {
      if (typeof Audio === 'undefined') return
      _quiet = new Audio(quietUrl())
      _quiet.loop = true
    }
    _quiet.play().catch(() => {})
  } catch { /* sem isso, segue com a tela acesa */ }
}
