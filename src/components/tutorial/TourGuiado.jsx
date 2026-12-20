// TourGuiado.jsx — o passeio guiado: escurece a tela, deixa um recorte
// sobre o elemento da vez e mostra um balão com título, texto e os botões
// "Pular" e "Próximo". Usado no passeio do Hoje e na primeira leitura.
//
// `steps`: [{ target, title, body }]. `target` é um seletor CSS (os alvos
// levam `data-tour="..."`); sem alvo, ou com alvo fora da tela (a barra de
// abas não existe no computador), o balão aparece no centro.
// `onFinish` roda no botão do último passo; `onSkip` em "Pular" e Esc.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

const FONT = 'var(--font-bento)'
const PAD = 6
const GAP = 14

function visibleRect(selector) {
  if (!selector) return null
  for (const el of document.querySelectorAll(selector)) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) return { el, rect: r }
  }
  return null
}

export default function TourGuiado({ steps, labels, onFinish, onSkip }) {
  const [idx, setIdx] = useState(0)
  const [box, setBox] = useState(null) // { top, left, width, height } | null
  const cardRef = useRef(null)
  const [cardH, setCardH] = useState(180)
  const step = steps[idx]
  const last = idx === steps.length - 1

  useEffect(() => {
    let alive = true
    function measure() {
      if (!alive) return
      const found = visibleRect(step.target)
      if (!found) { setBox(null); return }
      const r = found.el.getBoundingClientRect()
      const vh = window.innerHeight
      // Alvo mais alto que a tela: recorta só a parte visível.
      const top = Math.max(8, r.top - PAD)
      const bottom = Math.min(vh - 8, r.bottom + PAD)
      setBox({ top, left: Math.max(6, r.left - PAD), width: Math.min(window.innerWidth - 12, r.width + PAD * 2), height: Math.max(0, bottom - top) })
    }
    const found = visibleRect(step.target)
    found?.el.scrollIntoView?.({ block: 'center', behavior: 'auto' })
    measure()
    // A rolagem e as imagens ainda podem mexer no lugar do alvo.
    const timers = [80, 250, 600].map(ms => setTimeout(measure, ms))
    window.addEventListener('resize', measure)
    return () => { alive = false; timers.forEach(clearTimeout); window.removeEventListener('resize', measure) }
  }, [idx, step.target])

  useLayoutEffect(() => {
    if (cardRef.current) setCardH(cardRef.current.offsetHeight)
  }, [idx, box])

  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape') onSkip?.() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onSkip])

  useEffect(() => { cardRef.current?.querySelector('[data-tour-next]')?.focus?.() }, [idx])

  const vh = typeof window !== 'undefined' ? window.innerHeight : 800
  let cardStyle
  if (!box) {
    cardStyle = { top: '50%', transform: 'translateY(-50%)' }
  } else {
    const below = box.top + box.height + GAP
    const above = box.top - GAP - cardH
    if (below + cardH <= vh - 12) cardStyle = { top: below }
    else if (above >= 12) cardStyle = { top: above }
    else cardStyle = { top: Math.max(12, vh - cardH - 24) }
  }

  return createPortal(
    <div style={s.root} role="dialog" aria-modal="true" aria-label={step.title}>
      {box
        ? <div style={{ ...s.hole, top: box.top, left: box.left, width: box.width, height: box.height }} />
        : <div style={s.veil} />}
      <div ref={cardRef} style={{ ...s.card, ...cardStyle }}>
        <p style={s.count}>{labels.count.replace('{n}', idx + 1).replace('{total}', steps.length)}</p>
        <p style={s.title}>{step.title}</p>
        <p style={s.body}>{step.body}</p>
        <div style={s.actions}>
          {!last && <button type="button" style={s.skip} onClick={onSkip}>{labels.skip}</button>}
          {last && step.later && <button type="button" style={s.skip} onClick={onSkip}>{step.later}</button>}
          {idx > 0 && !last && <button type="button" style={s.back} onClick={() => setIdx(i => i - 1)}>{labels.back}</button>}
          <button type="button" data-tour-next="" style={s.next} onClick={() => (last ? onFinish?.() : setIdx(i => i + 1))}>
            {last ? (step.cta ?? labels.done) : labels.next}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

const s = {
  root: { position: 'fixed', inset: 0, zIndex: 4000, fontFamily: FONT },
  veil: { position: 'absolute', inset: 0, background: 'rgba(20,17,14,.74)' },
  hole: { position: 'absolute', borderRadius: 20, boxShadow: '0 0 0 9999px rgba(20,17,14,.74)', outline: '2px solid var(--bento-accent)', outlineOffset: 0, transition: 'top .2s, left .2s, width .2s, height .2s' },
  card: { position: 'absolute', left: 16, right: 16, maxWidth: 420, margin: '0 auto', boxSizing: 'border-box', borderRadius: 24, background: 'var(--bento-card)', padding: '18px 20px 16px', boxShadow: '0 18px 50px rgba(0,0,0,.35)' },
  count: { fontSize: 10.5, fontWeight: 800, lineHeight: 1, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: '0 0 10px' },
  title: { fontSize: 19, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-.5px', color: 'var(--bento-ink)', margin: '0 0 6px', textWrap: 'pretty' },
  body: { fontSize: 14, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-t2)', margin: '0 0 16px', textWrap: 'pretty' },
  actions: { display: 'flex', alignItems: 'center', gap: 8 },
  skip: { border: 'none', background: 'none', padding: '0 4px', minHeight: 44, cursor: 'pointer', fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: 'var(--bento-t3)', marginRight: 'auto' },
  back: { border: 'none', background: 'var(--bento-line)', borderRadius: 14, padding: '0 16px', minHeight: 44, cursor: 'pointer', fontFamily: FONT, fontSize: 14, fontWeight: 700, color: 'var(--bento-ink)' },
  next: { border: 'none', background: 'var(--bento-ink)', borderRadius: 14, padding: '0 20px', minHeight: 44, cursor: 'pointer', fontFamily: FONT, fontSize: 14.5, fontWeight: 800, color: '#fff', marginLeft: 'auto' },
}
