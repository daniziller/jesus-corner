// tutorialStore.js — o estado do tutorial de primeiro uso, por aparelho
// (localStorage). As regras estão em tutorialMath.js.
import { normalizeTutorial, freshTutorial, emptyTutorial } from './tutorialMath'

const KEY = 'jc_tutorial'

export function readTutorial() {
  try { return normalizeTutorial(JSON.parse(localStorage.getItem(KEY) || 'null')) } catch { return emptyTutorial() }
}

export function writeTutorial(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* ignora */ }
  return state
}

// Fim do onboarding (conta nova) ou "Como usar o app" no Perfil.
export function startTutorial() {
  return writeTutorial(freshTutorial())
}

export function clearTutorial() {
  try { localStorage.removeItem(KEY) } catch { /* ignora */ }
}
