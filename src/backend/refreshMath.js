// refreshMath.js — quando reler o plano e o progresso ao voltar ao app (ver
// refreshAccount em App.jsx). Regras puras, sem React.

// Fora do app por menos que isto, nada é relido.
export const AWAY_MS = 5 * 60 * 1000

export function awayLongEnough(hiddenAt, now, awayMs = AWAY_MS) {
  return hiddenAt != null && now - hiddenAt >= awayMs
}

// Só nas telas de início, onde trocar os dados por baixo não atrapalha: nada
// aberto pela metade (leitura, oração, reflexão, áudio) nem rascunho na tela
// (Ajustar plano). Na aba Bíblia, só na raiz.
const REFRESH_TABS = ['home', 'routine', 'suaBiblia', 'journey']

export function canRefreshAccount({ tab, guided = false, timerRunning = false, inBibleText = false }) {
  if (guided || timerRunning || !REFRESH_TABS.includes(tab)) return false
  return tab !== 'journey' || !inBibleText
}

// As gravações da conta em andamento. `seen()`: quantas já começaram, ou null
// quando ler agora não é seguro — há gravação no meio, ou alguma falhou (o
// que está na tela pode não estar em mais lugar nenhum).
export function createWriteTracker() {
  let started = 0
  let pending = 0
  let failed = false
  return {
    track(promise) {
      started++
      pending++
      promise.then(() => { pending-- }, () => { pending--; failed = true })
      return promise
    },
    seen: () => (pending === 0 && !failed ? started : null),
  }
}
