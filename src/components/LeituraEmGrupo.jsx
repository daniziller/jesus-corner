// LeituraEmGrupo.jsx — "Como você lê" em Ajustar meu plano: sozinho (o
// plano de sempre) ou com o grupo (a meta de leitura de um grupo, migration
// 0117). Com o grupo, o plano passa a ser os livros da meta; os dias e o
// tempo continuam da pessoa, e o cartão diz quanto tempo por dia ela
// precisa nos dias dela para terminar junto, e se está atrasada.
//
// A troca (sozinho ↔ grupo) é gravada na hora, pelo App (onChoose); o
// "Usar N min" só mexe no rascunho do Ajustar, que é salvo no rodapé.
// Só aparece para quem está num grupo com meta (ou já lê com um grupo).
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { getMyGroupsReadingGoals } from '../groups/groupGoalStore'
import { groupGoalScopeText, groupGoalDates, groupScheduleLine, groupPace, roundPaceMinutes } from '../groups/groupGoalMath'
import { formatGoalDate, parseGoalDateKey } from '../plan/readingGoalMath'

const FONT = 'var(--font-bento)'
const realApi = { goals: getMyGroupsReadingGoals }

export default function LeituraEmGrupo({ lang, groupReading, schedule, completedSet, weeklyDays, readingMinutes, minMinutes = 5, maxMinutes = 60, onChoose, onUseMinutes, label = null, groupProgress, api = realApi }) {
  const G = (k, vars) => t(`groupGoal.${k}`, vars, lang)
  const [goals, setGoals] = useState(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    api.goals().then(list => { if (alive) setGoals(list) }).catch(() => { if (alive) setGoals([]) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (goals === null) return null
  const currentId = groupReading?.groupId ?? null
  if (goals.length === 0 && !currentId) return null
  const current = goals.find(g => g.groupId === currentId) ?? null

  async function choose(groupId, goal) {
    if (busy) return
    setBusy(true); setFailed(false)
    try { await onChoose?.(groupId, goal) } catch (err) { console.error('[ajustar] leitura em grupo', err); setFailed(true) }
    setBusy(false)
  }

  // Com o progresso do grupo ainda carregando, não sugere ritmo nenhum.
  const pace = current && weeklyDays && groupProgress !== null ? groupPace({ goal: current, weeklyDays, completedSet: groupProgress ? (groupProgress[current.groupId] ?? new Set()) : completedSet }) : null
  const paceMin = pace?.status === 'ok' ? roundPaceMinutes(pace.minutes, 5, minMinutes, 600) : null
  const endLabel = current ? formatGoalDate(parseGoalDateKey(current.endKey), lang) : ''

  return (
    <div style={s.card} data-leitura-em-grupo={currentId ? 'grupo' : 'sozinho'}>
      <p style={s.label}>{label ?? G('howLabel')}</p>
      <div style={s.modeRow} role="radiogroup" aria-label={G('howLabel')}>
        {[
          ['alone', G('alone'), G('aloneSub'), !currentId, () => choose(null)],
          ['together', G('together'), G('togetherSub'), !!currentId, () => goals[0] && choose(goals[0].groupId, goals[0])],
        ].map(([id, title, sub, active, act]) => (
          <button
            key={id} type="button" role="radio" aria-checked={active} disabled={busy || (id === 'together' && goals.length === 0)}
            style={{ ...s.modeBtn, ...(active ? s.modeBtnOn : null) }} onClick={() => { if (!active) act() }} data-modo={id}
          >
            <span style={{ ...s.modeTitle, color: active ? '#fff' : 'var(--bento-ink)' }}>{title}</span>
            <span style={{ ...s.modeSub, color: active ? 'rgba(255,255,255,.55)' : 'var(--bento-t3)' }}>{sub}</span>
          </button>
        ))}
      </div>

      {currentId && goals.length > 1 && (
        <div style={s.groups} role="radiogroup" aria-label={G('pickGroup')}>
          {goals.map(g => (
            <button key={g.groupId} type="button" role="radio" aria-checked={g.groupId === currentId} disabled={busy}
              style={{ ...s.groupChip, ...(g.groupId === currentId ? s.groupChipOn : null) }} onClick={() => g.groupId !== currentId && choose(g.groupId, g)} data-grupo={g.groupId}>
              {g.groupName}
            </button>
          ))}
        </div>
      )}

      {currentId && !current && <p style={s.note}>{G('goalRemoved')}</p>}
      {current && (
        <div style={s.detail}>
          <p style={s.groupName}>{current.groupName}</p>
          <p style={s.line}>{groupGoalScopeText(current, lang)} · {groupGoalDates(current, lang)}</p>
          {schedule && <p style={{ ...s.status, ...(schedule.status === 'behind' || schedule.status === 'ended' ? s.statusLate : null) }} data-cronograma={schedule.status}>{groupScheduleLine(schedule, lang)}</p>}
          <p style={s.privacy} data-moderador-ve>{G('moderatorSees')}</p>
          {pace?.status === 'tooShort' || (paceMin && paceMin > maxMinutes)
            ? <p style={s.line}>{paceMin ? G('paceTooMuch', { n: paceMin }) : G('paceTooShort')}</p>
            : paceMin && (
              <div style={s.paceRow}>
                <p style={{ ...s.line, flex: 1, margin: 0 }}>{G('paceLine', { date: endLabel, n: paceMin })}</p>
                {paceMin === readingMinutes
                  ? <span style={s.ok}>{G('usingMinutes')}</span>
                  : onUseMinutes && <button type="button" style={s.useBtn} onClick={() => onUseMinutes?.(Math.max(minMinutes, Math.min(maxMinutes, paceMin)))} data-usar-minutos={paceMin}>{G('useMinutes', { n: paceMin })}</button>}
              </div>
            )}
          <p style={s.note}>{G('joinNote')}</p>
        </div>
      )}
      {failed && <p style={s.error} role="alert">{G('chooseError')}</p>}
    </div>
  )
}

const s = {
  card: { borderRadius: 22, background: '#fff', padding: '14px 14px 15px', flexShrink: 0 },
  label: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '0 0 9px' },
  modeRow: { display: 'flex', gap: 8 },
  modeBtn: { flex: 1, minWidth: 0, borderRadius: 14, border: 'none', background: 'var(--bento-line)', padding: '10px 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, cursor: 'pointer', minHeight: 44 },
  modeBtnOn: { background: 'var(--bento-ink)' },
  modeTitle: { fontFamily: FONT, fontSize: 13, fontWeight: 800 },
  modeSub: { fontFamily: FONT, fontSize: 10.5, fontWeight: 500, textAlign: 'center' },
  groups: { display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  groupChip: { minHeight: 40, border: 'none', borderRadius: 12, background: 'var(--bento-line)', padding: '0 12px', fontFamily: FONT, fontSize: 12.5, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },
  groupChipOn: { background: 'var(--bento-accent)', fontWeight: 800 },
  detail: { borderTop: '1px solid var(--bento-line)', marginTop: 12, paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 6 },
  groupName: { fontFamily: FONT, fontSize: 14.5, fontWeight: 800, color: 'var(--bento-ink)', margin: 0 },
  line: { fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t2)', margin: 0 },
  status: { fontFamily: FONT, fontSize: 12.5, fontWeight: 800, lineHeight: 1.4, color: 'var(--bento-ink)', margin: 0 },
  privacy: { fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t3)', margin: '6px 0 0' },
  statusLate: { color: 'var(--bento-now-text)' },
  paceRow: { display: 'flex', alignItems: 'center', gap: 10 },
  useBtn: { flexShrink: 0, height: 40, padding: '0 14px', borderRadius: 13, border: 'none', background: 'var(--bento-ink)', fontFamily: FONT, fontSize: 12.5, fontWeight: 800, color: '#fff', cursor: 'pointer' },
  ok: { flexShrink: 0, fontFamily: FONT, fontSize: 11.5, fontWeight: 700, color: 'var(--bento-t3)', maxWidth: 120, textAlign: 'right' },
  note: { fontFamily: FONT, fontSize: 11.5, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t3)', margin: '4px 0 0' },
  error: { fontFamily: FONT, fontSize: 12, fontWeight: 600, color: 'var(--bento-destructive)', margin: '8px 0 0' },
}
