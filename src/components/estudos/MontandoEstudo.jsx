// MontandoEstudo.jsx — a tela de espera de "Montar estudo" (pedido dela,
// 2026-12-20): a IA leva de meio minuto a alguns minutos, e antes a pessoa
// ficava olhando um botão "Montando…" sem saber se o app tinha travado.
// Cobre a tela inteira enquanto o estudo é montado; "Cancelar" volta para
// onde ela estava. Quem abre e fecha é o App (handleGeneratePersonalStudy).
import { useEffect, useState } from 'react'
import AppIcon from '../../icons/AppIcon'
import { t } from '../../i18n'
import { useTelaAcesa } from '../../lib/useTelaAcesa'

const FONT = 'var(--font-bento)'
// As etapas são só uma indicação do que acontece, trocadas pelo tempo.
const STEPS = ['step1', 'step2', 'step3']
const STEP_MS = 20000

export default function MontandoEstudo({ lang, onCancel }) {
  const T = (k, vars) => t(`montandoTx.${k}`, vars, lang)
  const [step, setStep] = useState(0)
  useTelaAcesa()
  useEffect(() => {
    const id = setInterval(() => setStep(n => Math.min(n + 1, STEPS.length - 1)), STEP_MS)
    return () => clearInterval(id)
  }, [])

  return (
    <div style={s.screen} role="dialog" aria-modal="true" aria-label={T('title')}>
      <style>{'@keyframes montandoGira { to { transform: rotate(360deg) } }'}</style>
      <div style={s.center}>
        <div style={s.spinner} aria-hidden="true" />
        <p style={s.title}>{T('title')}</p>
        <p style={s.text}>{T('text')}</p>
        <p style={s.step} aria-live="polite">
          <AppIcon name="Sparkles" size={14} strokeWidth={2.2} color="var(--bento-accent)" style={{ verticalAlign: '-2px', marginRight: 6 }} />
          {T(STEPS[step])}
        </p>
        <p style={s.note}>{T('keepOpen')}</p>
      </div>
      <div style={s.footer}>
        <button type="button" style={s.cancel} onClick={onCancel}>{T('cancel')}</button>
      </div>
    </div>
  )
}

const s = {
  screen: { position: 'fixed', inset: 0, zIndex: 1200, display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)', padding: 'env(safe-area-inset-top, 0px) 24px 0' },
  center: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', maxWidth: 360, margin: '0 auto' },
  spinner: { width: 46, height: 46, borderRadius: '50%', border: '4px solid var(--bento-line)', borderTopColor: 'var(--bento-accent)', animation: 'montandoGira 1s linear infinite', marginBottom: 26 },
  title: { fontFamily: FONT, fontSize: 22, fontWeight: 800, letterSpacing: '-.6px', lineHeight: 1.15, color: 'var(--bento-ink)', margin: '0 0 10px' },
  text: { fontFamily: FONT, fontSize: 14, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-t2)', margin: '0 0 22px' },
  step: { fontFamily: FONT, fontSize: 13, fontWeight: 700, lineHeight: 1.4, color: 'var(--bento-ink)', background: 'var(--bento-card)', borderRadius: 14, padding: '11px 16px', margin: '0 0 14px' },
  note: { fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)', margin: 0 },
  footer: { flex: 'none', padding: '10px 0 calc(18px + env(safe-area-inset-bottom, 0px))', display: 'flex', justifyContent: 'center' },
  cancel: { height: 48, padding: '0 26px', borderRadius: 16, border: 'none', background: 'var(--bento-line)', fontFamily: FONT, fontSize: 14, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },
}
