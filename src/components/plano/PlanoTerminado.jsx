// PlanoTerminado.jsx — o cartão do fim do plano, no Hoje e no Meu Plano
// (varredura de 2026-12-29). `end` (planEndKind, plan/planEndMath.js):
//   'plan'       — tudo lido: parabéns e o que ler agora, nas telas que já
//                  existem (Organizar a leitura, recomeçar em Sua Bíblia);
//   'groupDone'  — tudo lido no desafio do grupo: voltar ao próprio plano;
//   'groupEnded' — a data do desafio passou e ainda faltam capítulos.
// `group`: { name, endKey } do desafio. `wholeBible`: o plano era a Bíblia
// inteira. `onLeaveGroup()`: devolve a promessa de voltar ao próprio plano.
import { useState } from 'react'
import AppIcon from '../../icons/AppIcon'
import { t } from '../../i18n'
import { formatGoalDate, parseGoalDateKey } from '../../plan/readingGoalMath'

const FONT = 'var(--font-bento)'

export default function PlanoTerminado({ end, group = null, wholeBible = false, hasPremium = false, lang, onNavigate, onLeaveGroup }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!end) return null
  const P = (k, vars) => t(`planEnd.${k}`, vars, lang)
  const withGroup = end !== 'plan'
  async function leaveGroup() {
    if (busy) return
    setBusy(true)
    setFailed(false)
    try { await onLeaveGroup?.() } catch (err) {
      console.error('[plano] voltar ao meu plano', err)
      setFailed(true)
    }
    setBusy(false)
  }
  const label = withGroup ? (group?.name ? P('groupLabel', { group: group.name }) : P('groupLabelNoName')) : P('planLabel')
  const title = end === 'plan' ? P(wholeBible ? 'bibleTitle' : 'planTitle')
    : end === 'groupDone' ? P('groupDoneTitle')
      : P('groupEndedTitle', { date: formatGoalDate(parseGoalDateKey(group.endKey), lang) })
  const text = P({ plan: 'planText', groupDone: 'groupDoneText', groupEnded: 'groupEndedText' }[end])
  return (
    <section style={s.card} aria-label={label} data-plano-terminado={end}>
      <p style={s.label}><AppIcon name="Award" size={13} strokeWidth={2.4} color="var(--bento-sand-ink)" />{label}</p>
      <p style={s.title}>{title}</p>
      <p style={s.text}>{text}</p>
      <div style={s.actions}>
        {withGroup ? (
          <button type="button" style={end === 'groupDone' ? s.primary : s.secondary} onClick={leaveGroup} disabled={busy} data-acao="voltar-ao-meu-plano">{P('backToMyPlan')}</button>
        ) : (
          <>
            <button type="button" style={s.primary} onClick={() => onNavigate?.(hasPremium ? 'readingOrganize' : 'journey')} data-acao="escolher-leitura">{P(hasPremium ? 'choose' : 'openBible')}</button>
            <button type="button" style={s.secondary} onClick={() => onNavigate?.('suaBiblia')} data-acao="recomecar">{P('restart')}</button>
          </>
        )}
      </div>
      {failed && <p style={s.error} role="alert">{P('backFailed')}</p>}
    </section>
  )
}

const btn = { minHeight: 44, padding: '10px 16px', borderRadius: 14, border: 'none', fontFamily: FONT, fontSize: 13, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' }
const s = {
  card: { flexShrink: 0, borderRadius: 24, background: 'var(--bento-sand)', padding: '18px 18px 16px' },
  label: { display: 'flex', alignItems: 'center', gap: 6, fontFamily: FONT, fontSize: 10, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--bento-sand-ink)', margin: 0 },
  title: { fontFamily: FONT, fontSize: 19, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-.5px', color: 'var(--bento-sand-ink-strong)', margin: '8px 0 0' },
  text: { fontFamily: FONT, fontSize: 13, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-sand-ink)', margin: '6px 0 0' },
  actions: { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  primary: { ...btn, background: 'var(--bento-accent)' },
  secondary: { ...btn, background: '#fff' },
  error: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-destructive)', margin: '10px 0 0' },
}
