// GrupoLeituraPorDia.jsx — "O que ler em cada dia", no Desafio do grupo: a
// leitura do grupo repartida pelos dias de leitura da pessoa, a partir do
// que ainda falta para ela NA LEITURA DO GRUPO (progresso próprio, 0121:
// o que ela leu antes, por conta própria, não conta). Quem lê com o grupo usa os dias do
// próprio plano; quem mantém a leitura do grupo separada escolhe aqui em
// que dias da semana lê a do grupo (fica guardado no aparelho). A conta é
// de groupDailyPlan (groupGoalMath.js).
import { useMemo, useState } from 'react'
import { t } from '../../i18n'
import { e } from './estilos'
import { groupDailyPlan, groupSchedule, groupScheduleLine, groupDayRangesText, groupDayLabel, groupDailySummary, groupGoalBooks, chaptersReadIn } from '../../groups/groupGoalMath'
import { groupReadingDays, setGroupReadingDays, groupDayStartDone, groupMarkedToday, setGroupMarkedToday } from '../../groups/groupReadingAskStore'
import { WEEKDAY_ABBR3, WEEKDAY_FULL } from '../../routine/weeklyDaysMath'
import { dateKey } from '../../utils/dateKey'

const FIRST_DAYS = 7
const MORE_DAYS = 30
const realApi = { days: groupReadingDays, setDays: setGroupReadingDays, dayStart: groupDayStartDone, marked: groupMarkedToday, setMarked: setGroupMarkedToday }

// `planReadingDone`: quem lê com o grupo já terminou a leitura de hoje no
// plano — o que falta vai para os próximos dias, aqui e lá.
export default function GrupoLeituraPorDia({ lang, groupId, goal, completedSet, chapterCounts, planDays = null, planReadingDone = false, readingWithThisGroup = false, joinedKey = null, onOpenBible, onMarkRead, onUnmarkRead, api = realApi }) {
  const G = (k, vars) => t(`groupGoal.${k}`, vars, lang)
  // Os dias escolhidos só para a leitura do grupo; sem escolha, começam
  // iguais aos do plano da pessoa.
  const [ownDays, setOwnDays] = useState(() => api.days?.(groupId) ?? null)
  const [shown, setShown] = useState(FIRST_DAYS)
  const [marking, setMarking] = useState(false)
  const [markFailed, setMarkFailed] = useState(false)
  // O que foi marcado hoje com "Marcar como lido" (neste aparelho): é o
  // que o "Desfazer" devolve.
  const [markedToday, setMarkedToday] = useState(() => api.marked?.(groupId, dateKey()) ?? [])
  const fallbackDays = Array.isArray(planDays) && planDays.some(Boolean) ? planDays : [true, true, true, true, true, true, true]
  const days = readingWithThisGroup ? fallbackDays : (ownDays ?? fallbackDays)

  const plan = useMemo(() => {
    const done = chaptersReadIn(groupGoalBooks(goal), completedSet, chapterCounts)
    const doneAtDayStart = api.dayStart ? api.dayStart(groupId, dateKey(), done) : done
    return groupDailyPlan({ goal, completedSet, chapterCounts, weeklyDays: days, doneAtDayStart, todayClosed: readingWithThisGroup && planReadingDone })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readingWithThisGroup, planReadingDone, goal, completedSet, chapterCounts, days.join(), groupId])
  // Quem mantém separado não tem o cronograma do plano: a conta de quanto
  // está adiantada é feita aqui, com os dias que escolheu para o grupo.
  const ahead = useMemo(() => {
    if (readingWithThisGroup) return null
    const schedule = groupSchedule({ goal, completedSet, chapterCounts, weeklyDays: days, joinedKey })
    return schedule?.daysAhead > 0 ? schedule : null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goal, completedSet, chapterCounts, days.join(), joinedKey, readingWithThisGroup])
  if (!plan) return null

  function toggle(index) {
    const next = days.map((on, i) => (i === index ? !on : on))
    // Pelo menos um dia: sem dia nenhum não há o que repartir.
    if (!next.some(Boolean)) return
    api.setDays?.(groupId, next)
    setOwnDays(next)
    setShown(FIRST_DAYS)
  }

  // "Marcar como lido": conta a parte de hoje na leitura do grupo. Não
  // mexe na marcação pessoal da Bíblia.
  async function markToday(day) {
    if (marking || !onMarkRead) return
    const keys = day.ranges.flatMap(r => Array.from({ length: r.to - r.from + 1 }, (_, i) => `${r.book}:${r.from + i}`))
    setMarking(true); setMarkFailed(false)
    try {
      await onMarkRead(keys)
      const all = [...new Set([...markedToday, ...keys])]
      api.setMarked?.(groupId, dateKey(), all)
      setMarkedToday(all)
    } catch (err) { console.error('[grupo] marcar leitura', err); setMarkFailed(true) }
    setMarking(false)
  }

  // "Desfazer": tira da leitura do grupo o que foi marcado hoje por aqui.
  const undoable = onUnmarkRead ? markedToday.filter(k => completedSet?.has(k)) : []
  async function undoMarked() {
    if (marking || undoable.length === 0) return
    setMarking(true); setMarkFailed(false)
    try {
      await onUnmarkRead(undoable)
      api.setMarked?.(groupId, dateKey(), [])
      setMarkedToday([])
    } catch (err) { console.error('[grupo] desfazer leitura', err); setMarkFailed(true) }
    setMarking(false)
  }

  const abbr = WEEKDAY_ABBR3[lang] ?? WEEKDAY_ABBR3.pt
  const full = WEEKDAY_FULL[lang] ?? WEEKDAY_FULL.pt
  const open = plan.status === 'running' || plan.status === 'upcoming'
  const visible = plan.days.slice(0, shown)
  // A próxima parte a ler: a de hoje ou, com hoje feito (ou sem leitura
  // hoje), a do próximo dia — quem quiser adiantar, pode.
  const nextIndex = visible.findIndex(d => d.count > 0)
  return (
    <section style={e.card} data-leitura-por-dia={plan.status}>
      <p style={{ ...e.label, padding: 0 }}>{G('dailyTitle')}</p>
      {open && (readingWithThisGroup ? (
        <p style={s.hint} data-dias="do-plano">{G('dailyPlanDays')}</p>
      ) : (
        <>
          <p style={s.hint}>{G('dailyChooseDays')}</p>
          <div style={s.chips} role="group" aria-label={G('dailyChooseDays')} data-dias="do-grupo">
            {abbr.map((name, i) => (
              <button key={name} type="button" aria-pressed={!!days[i]} aria-label={full[i]} style={{ ...s.chip, ...(days[i] ? s.chipOn : null) }} onClick={() => toggle(i)} data-dia={i}>{name}</button>
            ))}
          </div>
        </>
      ))}
      <p style={s.summary} data-resumo>{groupDailySummary(plan, lang)}</p>
      {open && ahead && <p style={s.ahead} data-adiantada={ahead.daysAhead}>{groupScheduleLine(ahead, lang)}</p>}
      {open && plan.everyDayFallback && <p style={s.hint} data-todos-os-dias>{G('dailyAllDays')}</p>}
      {open && visible.length > 0 && (
        <div style={s.list}>
          {visible.map((day, i) => {
            const text = groupDayRangesText(day.ranges, lang)
            const first = day.ranges[0]
            return (
              <div key={day.dateKey} style={{ ...s.row, ...(i === visible.length - 1 ? s.rowLast : null) }} data-dia-de-leitura={day.dateKey} data-hoje={day.isToday ? 'sim' : undefined}>
                <div style={s.rowText}>
                  <p style={{ ...s.when, ...(day.isToday ? s.whenToday : null) }}>{groupDayLabel(day.dateKey, lang)}</p>
                  <p style={s.what}>{day.count === 0 ? G('dailyTodayDone') : text}</p>
                  {day.count > 0 && <p style={s.count}>{G(day.count === 1 ? 'chaptersOne' : 'chaptersMany', { n: day.count })}</p>}
                  {i === nextIndex && !day.isToday && <p style={s.count} data-pode-adiantar>{G('dailyAheadHint')}</p>}
                </div>
                {i === nextIndex && first && (
                  <div style={s.actions}>
                    {onOpenBible && <button type="button" style={s.read} onClick={() => onOpenBible(first.book, first.from)} data-acao={day.isToday ? 'ler-parte-de-hoje' : 'ler-adiantado'}>{G('dailyRead')}</button>}
                    {onMarkRead && <button type="button" disabled={marking} style={s.mark} onClick={() => markToday(day)} data-acao={day.isToday ? 'marcar-parte-de-hoje' : 'marcar-adiantado'}>{G('dailyMark')}</button>}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
      {open && undoable.length > 0 && (
        <p style={s.undo} data-desfazer={undoable.length}>
          {G(undoable.length === 1 ? 'dailyMarkedOne' : 'dailyMarkedMany', { n: undoable.length })}{' '}
          <button type="button" disabled={marking} style={s.undoBtn} onClick={undoMarked} data-acao="desfazer-marcado">{G('dailyUndo')}</button>
        </p>
      )}
      {markFailed && <p style={e.error} data-falhou>{G('dailyMarkFailed')}</p>}
      {open && plan.days.length > shown && (
        <button type="button" style={{ ...e.textBtn, marginTop: 4 }} onClick={() => setShown(n => n + MORE_DAYS)} data-acao="mais-dias">{G('dailyMore')}</button>
      )}
    </section>
  )
}

const FONT = 'var(--font-bento)'
const s = {
  hint: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t2)', margin: '8px 0 0' },
  chips: { display: 'flex', gap: 5, marginTop: 10 },
  chip: { flex: 1, minWidth: 0, height: 44, border: 'none', borderRadius: 12, background: 'var(--bento-line)', color: 'var(--bento-t2)', fontFamily: FONT, fontSize: 11.5, fontWeight: 800, padding: 0, cursor: 'pointer' },
  chipOn: { background: 'var(--bento-ink)', color: '#fff' },
  summary: { fontFamily: FONT, fontSize: 13.5, fontWeight: 800, lineHeight: 1.4, color: 'var(--bento-ink)', margin: '12px 0 0' },
  list: { marginTop: 6 },
  row: { display: 'flex', alignItems: 'center', gap: 12, padding: '11px 0', borderBottom: '1px solid var(--bento-line)' },
  rowLast: { borderBottom: 'none' },
  rowText: { flex: 1, minWidth: 0 },
  when: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--bento-t2)', margin: 0 },
  whenToday: { color: 'var(--bento-now-text)' },
  what: { fontFamily: FONT, fontSize: 14.5, fontWeight: 800, lineHeight: 1.3, color: 'var(--bento-ink)', margin: '3px 0 0' },
  count: { fontFamily: FONT, fontSize: 11.5, fontWeight: 500, color: 'var(--bento-t2)', margin: '2px 0 0' },
  undo: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t2)', margin: '10px 0 0' },
  undoBtn: { border: 'none', background: 'none', padding: '6px 2px', fontFamily: FONT, fontSize: 12.5, fontWeight: 800, color: 'var(--bento-ink)', textDecoration: 'underline', cursor: 'pointer' },
  ahead: { fontFamily: FONT, fontSize: 12.5, fontWeight: 700, lineHeight: 1.45, color: 'var(--bento-accent, var(--accent))', margin: '6px 0 0' },
  actions: { flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 6 },
  mark: { height: 44, border: 'none', borderRadius: 14, background: 'var(--bento-line)', padding: '0 12px', fontFamily: FONT, fontSize: 12, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' },
  read: { flexShrink: 0, height: 44, border: 'none', borderRadius: 14, background: 'var(--bento-accent)', padding: '0 16px', fontFamily: FONT, fontSize: 13, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' },
}
