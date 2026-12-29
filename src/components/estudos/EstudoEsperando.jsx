// EstudoEsperando.jsx — o aviso de um estudo que está sendo montado, que
// ficou pronto e espera a decisão da pessoa, ou que não deu certo
// (src/studies/studyDraftsMath.js). Aparece no Hoje, em Meu Plano e nas
// telas de estudo; some quando não há nada esperando.
import AppIcon from '../../icons/AppIcon'
import { t } from '../../i18n'

const FONT = 'var(--font-bento)'

export default function EstudoEsperando({ lang, waiting, onOpen, style }) {
  if (!waiting) return null
  const T = (k, vars) => t(`montandoTx.${k}`, vars, lang)
  const { state, title } = waiting
  const body = (
    <>
      <span style={s.icon} aria-hidden="true"><AppIcon name="Sparkles" size={16} strokeWidth={2.2} color="var(--bento-sand-icon)" /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={s.title}>{T(`${state}Title`)}</span>
        <span style={s.sub}>{T(`${state}Sub`, { title })}</span>
      </span>
      {state !== 'building' && <AppIcon name="ChevronRight" size={14} strokeWidth={2.2} color="var(--bento-sand-icon)" />}
    </>
  )
  if (state === 'building') return <div style={{ ...s.card, ...style }} role="status" data-estudo-esperando={state}>{body}</div>
  return <button type="button" style={{ ...s.card, ...style, cursor: 'pointer' }} onClick={() => onOpen(waiting)} data-estudo-esperando={state}>{body}</button>
}

const s = {
  card: { width: '100%', boxSizing: 'border-box', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, border: 'none', borderRadius: 20, background: 'var(--bento-sand)', padding: '14px 16px', textAlign: 'left' },
  icon: { flex: 'none', display: 'flex' },
  title: { display: 'block', fontFamily: FONT, fontSize: 14, fontWeight: 800, letterSpacing: '-.2px', lineHeight: 1.25, color: 'var(--bento-sand-ink-strong)' },
  sub: { display: 'block', fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-sand-ink-strong)', marginTop: 2, overflowWrap: 'anywhere' },
}
