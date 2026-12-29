// LeituraEmGrupo.jsx — "Como você lê" em Ajustar meu plano: sozinho (o
// plano de sempre) ou com o grupo (a meta de leitura de um grupo, migration
// 0117). Com o grupo, o plano passa a ser os livros da meta e todos começam
// e terminam juntos: a pessoa escolhe os dias da semana, e o tempo de cada
// dia sai da data do grupo (groupPlanMath.js). Antes do dia combinado, a
// escolha fica esperando (groupReading.waiting) e o plano dela não muda.
//
// A troca (sozinho ↔ grupo) é gravada na hora, pelo App (onChoose).
// Só aparece para quem está num grupo com meta (ou já lê com um grupo).
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { getMyGroupsReadingGoals } from '../groups/groupGoalStore'
import { groupGoalScopeText, groupGoalDates, groupScheduleLine } from '../groups/groupGoalMath'
import { openGoals } from '../groups/groupReadingChoiceMath'
import { dateKey } from '../utils/dateKey'
import { groupDayPace } from '../groups/groupPlanMath'
import { formatGoalDate, parseGoalDateKey } from '../plan/readingGoalMath'

const FONT = 'var(--font-bento)'
const realApi = { goals: getMyGroupsReadingGoals }

export default function LeituraEmGrupo({ lang, groupReading, schedule, completedSet, weeklyDays, readingDoneToday = false, maxMinutes = 60, onChoose, label = null, groupProgress, api = realApi }) {
  const G = (k, vars) => t(`groupGoal.${k}`, vars, lang)
  const [goals, setGoals] = useState(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  // Escolhendo com qual grupo ler (nada gravado ainda).
  const [picking, setPicking] = useState(false)

  useEffect(() => {
    let alive = true
    api.goals().then(list => { if (alive) setGoals(list) }).catch(() => { if (alive) setGoals([]) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (goals === null) return null
  const currentId = groupReading?.groupId ?? null
  // Desafio que já acabou não se escolhe mais.
  const open = openGoals(goals, dateKey())
  if (open.length === 0 && !currentId) return null
  const current = goals.find(g => g.groupId === currentId) ?? null

  // Com mais de um desafio aberto, a pessoa diz qual antes de gravar.
  const pickable = goals.filter(g => open.includes(g) || g.groupId === currentId)
  const nextGoal = goals.find(g => g.groupId === groupReading?.next?.groupId) ?? null

  async function choose(groupId, goal, options) {
    if (busy) return
    setBusy(true); setFailed(false)
    try { await onChoose?.(groupId, goal, options); setPicking(false) } catch (err) { console.error('[ajustar] leitura em grupo', err); setFailed(true) }
    setBusy(false)
  }

  // Lendo com o grupo, o que falta é o do plano (o mesmo número do Ajustar);
  // esperando o início, o que falta na leitura do grupo.
  const waiting = !!groupReading?.waiting
  const pace = current && weeklyDays
    ? groupDayPace({ goal: current, weeklyDays, completedSet: waiting ? groupProgress?.[current.groupId] : completedSet, readingDoneToday })
    : null
  const dateOf = key => formatGoalDate(parseGoalDateKey(key), lang)

  return (
    <div style={s.card} data-leitura-em-grupo={currentId ? 'grupo' : 'sozinho'}>
      <p style={s.label}>{label ?? G('howLabel')}</p>
      <div style={s.modeRow} role="radiogroup" aria-label={G('howLabel')}>
        {[
          ['alone', G('alone'), G('aloneSub'), !currentId, () => choose(null, null, { dropNext: true })],
          ['together', G('together'), G('togetherSub'), !!currentId, () => (open.length > 1 ? setPicking(true) : open[0] && choose(open[0].groupId, open[0]))],
        ].map(([id, title, sub, active, act]) => (
          <button
            key={id} type="button" role="radio" aria-checked={active} disabled={busy || (id === 'together' && open.length === 0)}
            style={{ ...s.modeBtn, ...(active ? s.modeBtnOn : null) }} onClick={() => { if (!active) act() }} data-modo={id}
          >
            <span style={{ ...s.modeTitle, color: active ? '#fff' : 'var(--bento-ink)' }}>{title}</span>
            <span style={{ ...s.modeSub, color: active ? 'rgba(255,255,255,.55)' : 'var(--bento-t3)' }}>{sub}</span>
          </button>
        ))}
      </div>

      {picking && !currentId && <p style={{ ...s.line, marginTop: 10 }} role="status">{G('pickGroupFirst')}</p>}
      {(picking || currentId) && pickable.length > 1 && (
        <div style={s.groups} role="radiogroup" aria-label={G('pickGroup')}>
          {pickable.map(g => (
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
          {schedule && <p style={{ ...s.status, ...(schedule.status === 'ended' ? s.statusLate : null) }} data-cronograma={schedule.status}>{groupScheduleLine(schedule, lang)}</p>}
          <p style={s.privacy} data-moderador-ve>{G('moderatorSees')}</p>
          {waiting && <p style={s.line} data-espera={current.startKey}>{G('waitNote', { date: dateOf(current.startKey) })}</p>}
          {pace && (
            <p style={s.line} data-tempo-do-grupo={pace.minutes} aria-live="polite">
              {G(pace.minutes > maxMinutes ? 'paceTooMuch' : waiting ? 'waitPaceLine' : 'paceLine', { date: dateOf(current.endKey), n: pace.minutes })}
            </p>
          )}
          <p style={s.note}>{G('joinNote')}</p>
        </div>
      )}
      {/* O próximo desafio, já aceito: começa quando o grupo dele começar. */}
      {current && nextGoal && (
        <div style={s.detail} data-proximo-grupo={nextGoal.groupId}>
          <p style={s.line}>{G('nextNote', { group: nextGoal.groupName, date: dateOf(nextGoal.startKey) })}</p>
          <button type="button" style={{ ...s.groupChip, alignSelf: 'flex-start' }} disabled={busy} onClick={() => choose(currentId, current, { dropNext: true })} data-acao="desistir-do-proximo">{G('nextCancel')}</button>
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
  note: { fontFamily: FONT, fontSize: 11.5, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t3)', margin: '4px 0 0' },
  error: { fontFamily: FONT, fontSize: 12, fontWeight: 600, color: 'var(--bento-destructive)', margin: '8px 0 0' },
}
