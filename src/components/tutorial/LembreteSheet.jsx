// LembreteSheet.jsx — o convite do lembrete diário, feito depois da
// primeira leitura (antes ficava no onboarding, quando a pessoa ainda não
// tinha lido nada). Escolhe um horário e o app pede a permissão de avisos;
// os dias são os dias de leitura do plano.
import { useState } from 'react'
import FolhaInferior from '../FolhaInferior'
import { t } from '../../i18n'
import { REMINDERS, formatClock } from '../../onboarding/onboardingAnswers'

const FONT = 'var(--font-bento)'
const OPTIONS = ['morning', 'midday', 'night']

export default function LembreteSheet({ lang, onChoose, onClose }) {
  const L = (k, vars) => t(`tutorialTx.${k}`, vars, lang)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')

  async function choose(id) {
    if (busy) return
    setBusy(id)
    setError('')
    try {
      const ok = await onChoose(REMINDERS[id])
      if (!ok) { setError(L('reminderDenied')); setBusy(null) }
    } catch {
      setError(L('reminderFailed'))
      setBusy(null)
    }
  }

  return (
    <FolhaInferior onClose={onClose} labelledBy="lembrete-titulo" fixed>
      <div style={s.body}>
        <p id="lembrete-titulo" style={s.title}>{L('reminderTitle')}</p>
        <p style={s.sub}>{L('reminderSub')}</p>
        <div style={s.list}>
          {OPTIONS.map(id => (
            <button key={id} type="button" style={{ ...s.opt, ...(busy === id ? { opacity: .6 } : null) }} disabled={!!busy} onClick={() => choose(id)}>
              <span style={s.optTitle}>{L(`reminder_${id}`)}</span>
              <span style={s.optTime}>{formatClock(REMINDERS[id].hour, REMINDERS[id].minute)}</span>
            </button>
          ))}
        </div>
        {error && <p style={s.error} role="alert">{error}</p>}
        <button type="button" style={s.later} onClick={onClose} disabled={!!busy}>{L('reminderLater')}</button>
        <p style={s.note}>{L('reminderNote')}</p>
      </div>
    </FolhaInferior>
  )
}

const s = {
  body: { padding: '4px 22px calc(22px + var(--safe-bottom))', fontFamily: FONT },
  title: { fontSize: 22, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-.7px', color: 'var(--bento-ink)', margin: '0 0 6px', textWrap: 'pretty' },
  sub: { fontSize: 14, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-t3)', margin: '0 0 16px', textWrap: 'pretty' },
  list: { display: 'flex', flexDirection: 'column', gap: 8, margin: '0 0 12px' },
  opt: { minHeight: 56, borderRadius: 18, border: 'none', background: 'var(--bento-line)', padding: '0 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', fontFamily: FONT },
  optTitle: { fontSize: 15, fontWeight: 800, color: 'var(--bento-ink)' },
  optTime: { fontSize: 15, fontWeight: 800, color: 'var(--bento-accent)' },
  error: { fontSize: 13, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-danger, #B3261E)', margin: '0 0 10px' },
  later: { width: '100%', minHeight: 48, border: 'none', background: 'none', cursor: 'pointer', fontFamily: FONT, fontSize: 14, fontWeight: 700, color: 'var(--bento-t3)' },
  note: { fontSize: 11.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t4)', margin: '4px 0 0', textAlign: 'center' },
}
