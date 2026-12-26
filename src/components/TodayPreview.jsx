// TodayPreview.jsx — amostra de como é o dia no app, na boas-vindas
// (WelcomeScreen.jsx) e na capa do computador (EntradaMoldura.jsx).
// `L` lê as chaves de welcome.* (previewLabel, previewTitle…).
import AppIcon from '../icons/AppIcon'

// Amostra do app (2026-12-26): o cartão da leitura de hoje, como aparece
// no Hoje, e a semana com três dias feitos. É ilustração — os números são
// de exemplo e a pessoa escolhe o tempo dela na tela seguinte.
const WEEK_MONDAY = Date.UTC(2026, 0, 5) // uma segunda-feira qualquer
function weekLetters(lang) {
  const fmt = new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'pt-BR', { weekday: 'narrow', timeZone: 'UTC' })
  return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(WEEK_MONDAY + i * 86400000)).toUpperCase())
}

export default function TodayPreview({ L, lang, style }) {
  const letters = weekLetters(lang)
  return (
    <div style={{ ...styles.preview, ...style }} role="img" aria-label={L('previewAria')}>
      <div style={styles.previewTop}>
        <p style={styles.previewKicker}>{L('previewLabel')}</p>
        <p style={styles.previewMinutes}>{L('previewMinutes')}</p>
      </div>
      <p style={styles.previewTitle}>{L('previewTitle')}</p>
      <div style={styles.previewTrack}><span style={styles.previewFill} /></div>
      <p style={styles.previewWeekLabel}>{L('previewWeek')}</p>
      <div style={styles.previewWeek} aria-hidden="true">
        {letters.map((d, i) => {
          const done = i < 3
          const today = i === 3
          return (
            <span key={i} style={{ ...styles.previewDay, ...(done ? styles.previewDayDone : null), ...(today ? styles.previewDayToday : null) }}>
              {done ? <AppIcon name="Check" size={11} strokeWidth={3.2} color="var(--bento-ink)" /> : d}
            </span>
          )
        })}
      </div>
    </div>
  )
}

const styles = {
  preview: { borderRadius: 22, background: 'var(--bento-card)', padding: '15px 18px', margin: '0 0 18px', boxShadow: '0 12px 30px rgba(0,0,0,.25)' },
  previewTop: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, margin: '0 0 6px' },
  previewKicker: { fontFamily: 'var(--font-bento)', fontSize: 10, fontWeight: 800, lineHeight: 1, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: 0 },
  previewMinutes: { fontFamily: 'var(--font-bento)', fontSize: 11.5, fontWeight: 800, lineHeight: 1, color: 'var(--bento-t3)', margin: 0, padding: '5px 9px', borderRadius: 99, background: 'var(--bento-line)' },
  previewTitle: { fontFamily: 'var(--font-bento)', fontSize: 21, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-.6px', color: 'var(--bento-ink)', margin: '0 0 12px' },
  previewTrack: { height: 6, borderRadius: 99, background: 'var(--bento-line)', overflow: 'hidden', margin: '0 0 14px' },
  previewFill: { display: 'block', width: '42%', height: '100%', borderRadius: 99, background: 'var(--bento-accent)' },
  previewWeekLabel: { fontFamily: 'var(--font-bento)', fontSize: 11, fontWeight: 700, lineHeight: 1, color: 'var(--bento-t4)', margin: '0 0 8px' },
  previewWeek: { display: 'flex', gap: 6 },
  previewDay: { flex: 1, height: 28, borderRadius: 9, background: 'var(--bento-line)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-bento)', fontSize: 10.5, fontWeight: 800, color: 'var(--bento-t4)', boxSizing: 'border-box' },
  previewDayDone: { background: 'var(--bento-accent)' },
  previewDayToday: { background: 'transparent', border: '2px solid var(--bento-accent)', color: 'var(--bento-ink)' },
}
