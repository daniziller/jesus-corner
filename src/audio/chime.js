// Som de aviso do modo "Prefiro só ouvir" (HandsFreeScreen.jsx): duas
// notas curtas e suaves antes de cada troca de etapa, para quem está
// dirigindo ou caminhando saber que vem um aviso. Gerado na hora com Web
// Audio — sem arquivo para baixar, funciona offline.
let ctx = null

// Cria/destrava o contexto de áudio. Chamar dentro do toque em "Iniciar"
// (o iOS só libera áudio a partir de um gesto).
export function primeChime() {
  try {
    if (!ctx) {
      const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null
      if (!AC) return
      ctx = new AC()
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  } catch { /* sem Web Audio: os avisos seguem só com a voz */ }
}

// Toca o aviso e resolve quando ele termina (~1 s). Sem Web Audio, resolve
// na hora.
export function playChime() {
  return new Promise(resolve => {
    try {
      primeChime()
      if (!ctx) return resolve()
      const now = ctx.currentTime
      // Mi e Si (uma quinta), a segunda nota um pouco depois.
      for (const [freq, at] of [[659.25, 0], [987.77, 0.18]]) {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.value = freq
        gain.gain.setValueAtTime(0.0001, now + at)
        gain.gain.exponentialRampToValueAtTime(0.22, now + at + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.9)
        osc.connect(gain).connect(ctx.destination)
        osc.start(now + at)
        osc.stop(now + at + 0.95)
      }
      setTimeout(resolve, 1100)
    } catch {
      resolve()
    }
  })
}
