// Botão/gesto Voltar do sistema no Android (SH3, varredura de dez/2026).
//
// O app não usa rotas: a navegação interna não entra no histórico do
// navegador, então o Voltar do Android fechava o app (ou voltava para a
// página do Stripe/Google). No Android instalado, App.jsx deixa uma entrada
// extra no histórico e, a cada Voltar, chama handleSystemBack, que tenta,
// nesta ordem:
//
// 1. a última folha/painel aberto que se registrou (useBackHandler);
// 2. o botão de voltar/fechar visível da tela (marcado com data-voltar) —
//    assim o Voltar do sistema faz exatamente o que a seta da tela faz:
//    a Reflexão salva a nota, a Oração sai do modo guiado, as subtelas da
//    Bíblia, da Biblioteca e da Comunidade voltam um nível;
// 3. o `fallback` de App.jsx (ir para Hoje).
//
// Se nada disso se aplica (Hoje, sem nada aberto), devolve false e o
// Voltar segue para o sistema, que fecha o app.
import { useEffect, useRef } from 'react'

const handlers = []

export function pushBackHandler(fn) {
  const entry = { fn }
  handlers.push(entry)
  rearmSystemBack()
  return () => {
    const i = handlers.indexOf(entry)
    if (i >= 0) handlers.splice(i, 1)
  }
}

// Registra `fn` enquanto `enabled` — o registrado por último roda primeiro
// (uma folha aberta por cima de outra fecha antes). `fn` pode devolver
// false para deixar o Voltar seguir adiante.
export function useBackHandler(fn, enabled = true) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    if (!enabled) return undefined
    return pushBackHandler(() => ref.current?.())
  }, [enabled])
}

function isShown(el) {
  if (!el || el.disabled) return false
  if (!(el.offsetWidth || el.offsetHeight || el.getClientRects().length)) return false
  const style = typeof getComputedStyle === 'function' ? getComputedStyle(el) : null
  return !style || (style.visibility !== 'hidden' && style.pointerEvents !== 'none')
}

// O botão de voltar/fechar visível que está mais "por cima": o último no
// documento (folhas e painéis são renderizados depois da tela).
export function findVisibleBackButton(root = typeof document !== 'undefined' ? document : null) {
  if (!root) return null
  const all = [...root.querySelectorAll('[data-voltar]')]
  for (let i = all.length - 1; i >= 0; i--) {
    if (isShown(all[i])) return all[i]
  }
  return null
}

export function handleSystemBack({ fallback } = {}) {
  for (let i = handlers.length - 1; i >= 0; i--) {
    if (handlers[i].fn() !== false) return true
  }
  const button = findVisibleBackButton()
  if (button) { button.click(); return true }
  return fallback ? fallback() === true : false
}

// Só no Android, e só com o app instalado (tela cheia, ou o app da Play
// Store, que abre a página com referrer android-app://). No navegador
// comum, o Voltar do navegador continua sendo do navegador.
export function shouldTrapSystemBack(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return false
  const ua = win.navigator?.userAgent ?? ''
  if (!/Android/i.test(ua)) return false
  const standalone = !!win.matchMedia?.('(display-mode: standalone)')?.matches
    || !!win.matchMedia?.('(display-mode: fullscreen)')?.matches
  const fromPlayApp = (win.document?.referrer ?? '').startsWith('android-app://')
  return standalone || fromPlayApp
}

// Liga a armadilha do Voltar: deixa uma entrada a mais no histórico e, a
// cada Voltar, tenta tratar dentro do app; se tratou, repõe a entrada. Se
// não (Hoje, nada aberto), segue o Voltar para trás — o app sai, como num
// app nativo. Ao abrir uma folha ou trocar de tela depois disso, a entrada
// volta (rearmSystemBack).
let armedWin = null
let armed = false

export function rearmSystemBack() {
  if (!armedWin || armed) return
  try { armedWin.history.pushState({ jcBack: true }, ''); armed = true } catch { /* ignora */ }
}

export function installSystemBack({ fallback, win = window } = {}) {
  armedWin = win
  armed = false
  rearmSystemBack()
  function onPopState() {
    armed = false
    if (handleSystemBack({ fallback })) { rearmSystemBack(); return }
    try { win.history.back() } catch { /* ignora */ }
  }
  win.addEventListener('popstate', onPopState)
  return () => {
    win.removeEventListener('popstate', onPopState)
    if (armedWin === win) armedWin = null
  }
}
