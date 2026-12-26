// A barra "Passo N de 3" da entrada no app (OnboardingFlow): as três telas
// — tempo e dias, onde começar e planos — mostram a mesma barra, para a
// pessoa ver que é rápido (antes só a primeira mostrava).
import { t } from '../i18n'

const FONT = 'var(--font-bento)'

export default function OnboardingStepBar({ n, total, lang, style }) {
  return (
    <div style={style}>
      <div style={s.progress}>
        {Array.from({ length: total }, (_, i) => (
          <div key={i} style={{ ...s.segment, background: i < n ? 'var(--bento-accent)' : 'var(--bento-divider)' }} />
        ))}
      </div>
      <p style={s.label}>{t('onb.questionOf', { n, total }, lang)}</p>
    </div>
  )
}

const s = {
  progress: { display: 'flex', gap: 5, margin: '0 0 22px', flex: 'none' },
  segment: { flex: 1, height: 5, borderRadius: 99 },
  label: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, lineHeight: 1, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: '0 0 14px' },
}
