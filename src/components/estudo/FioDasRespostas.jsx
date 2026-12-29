// FioDasRespostas.jsx — "O fio das suas respostas": a síntese do fim do
// estudo e a frase da pessoa em destaque. A mesma peça no estudo concluído
// (StudyCompleteScreen.jsx) e quando ele é reaberto em Meus estudos
// (StudyDetailScreen.jsx).
import { t } from '../../i18n'

const FONT = 'var(--font-bento)'

export default function FioDasRespostas({ lang, body = null, quote = null, dayIndex = null, loading = false }) {
  const L = (k, vars) => t(`studyComplete.${k}`, vars, lang)
  if (!body && !quote && !loading) return null
  return (
    <div style={s.darkCard}>
      <div style={s.darkLabelRow}>
        <span style={s.diamond} />
        <p style={s.darkLabel}>{L('threadLabel')}</p>
      </div>
      {loading && <p style={s.synthesisLoading}>{L('generatingSynthesis')}</p>}
      {body && <p style={s.synthesisBody}>{body}</p>}
      {quote && (
        <div style={s.highlightBox}>
          <p style={s.highlightLabel}>{L('highlightLabel', { n: dayIndex != null ? dayIndex + 1 : '' })}</p>
          <p style={s.highlightQuote}>&ldquo;{quote}&rdquo;</p>
        </div>
      )}
    </div>
  )
}

const s = {
  darkCard: { borderRadius: 24, background: 'var(--bento-ink)', padding: '18px 20px' },
  darkLabelRow: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 },
  diamond: { width: 10, height: 10, background: 'var(--bento-accent)', transform: 'rotate(45deg)', borderRadius: 2, flexShrink: 0 },
  darkLabel: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: 0 },
  synthesisLoading: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, color: 'rgba(255,255,255,.5)', margin: 0 },
  synthesisBody: { fontFamily: 'var(--font-bento)', fontWeight: 400, fontSize: 14.5, lineHeight: 1.6, color: 'rgba(255,255,255,.82)', margin: '0 0 14px' },
  highlightBox: { borderRadius: 16, background: 'rgba(240,102,43,.12)', padding: '14px 16px' },
  highlightLabel: { fontFamily: FONT, fontSize: 10, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: '0 0 6px' },
  highlightQuote: { fontFamily: 'var(--font-bento)', fontStyle: 'italic', fontSize: 14.5, lineHeight: 1.4, color: '#fff', margin: 0 },
}
