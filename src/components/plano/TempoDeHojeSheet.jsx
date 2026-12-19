// TempoDeHojeSheet.jsx — "Quanto você lê hoje?" (pedido dela, 2026-12-17;
// redesenhada em 2026-12-19): a meta calcula a leitura de cada dia, mas num
// dia corrido (ou num dia livre) a pessoa muda quanto lê SÓ hoje. A data da
// meta continua a mesma: o que sobra ou falta vai para os outros dias.
//
// Em vez de minutos "no máximo", a folha oferece TRECHOS DE VERDADE — curto,
// médio, o que a meta pede, longo — cada um com o tempo exato, e "Hoje não
// vou ler". Um toque escolhe; o desenho da semana mostra o efeito nos
// outros dias.
//
// Aberta por "Mudar só hoje" (cartão do Hoje, Meu Plano, Seu plano, Minha
// meta) — onNavigate('todayTime'), ver App.jsx. As contas estão em
// src/plan/todayOptionsMath.js e src/plan/readingGoalMath.js.
import { useEffect, useMemo, useState } from 'react'
import FolhaInferior from '../FolhaInferior'
import { t } from '../../i18n'
import { getStepDays } from '../../routine/stepDaysStore'
import { getReadingGoal } from '../../plan/readingGoalStore'
import { resolveMinutes } from '../../meuPlano/meuPlanoMath'
import { WEEKDAY_ABBR3 } from '../../routine/weeklyDaysMath'
import {
  activeGoal, computeGoal, parseGoalDateKey, todayOverride, isGoalReadingDay, previewTodayTime, withTodayTime, settleTodayTime,
  todayOnlyPause, withTodaySkipped, withoutTodaySkipped, pauseOn, formatDailyMinutes, formatGoalDate,
} from '../../plan/readingGoalMath'
import { todayOptions, weekBars } from '../../plan/todayOptionsMath'
import { buildBookSessions } from '../../data/dynamicSessions'
import { WORDS_PER_MINUTE } from '../../data/bibleBlocks'

const FONT = 'var(--font-bento)'

export default function TempoDeHojeSheet({ session, completedSet, stepMinutes, stepDays: stepDaysProp, onSave, onOpenGoal, onClose }) {
  const { lang, plan, planBooks, todaySession } = session
  const M = (k, vars) => t(`metaTx.${k}`, vars, lang)
  const books = planBooks ?? null
  const [goal, setGoal] = useState(undefined) // undefined = carregando
  const [stepDays, setStepDays] = useState(stepDaysProp ?? null)
  const [picked, setPicked] = useState(null) // id da opção tocada (null = como está)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  const current = resolveMinutes(stepMinutes, plan).reading

  useEffect(() => {
    let alive = true
    Promise.allSettled([getReadingGoal(), stepDaysProp ? Promise.resolve(stepDaysProp) : getStepDays()]).then(([g, sd]) => {
      if (!alive) return
      if (sd.status === 'fulfilled' && sd.value) setStepDays(sd.value)
      setGoal(g.status === 'fulfilled' ? activeGoal(g.value) : null)
    })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const weeklyDays = stepDays?.reading ?? null
  const override = goal ? todayOverride(goal) : null
  const skipped = goal ? !!todayOnlyPause(goal) : false
  // A meta sem a pausa de hoje ("Hoje não vou ler"): a base de toda troca.
  const cleanGoal = useMemo(() => (goal ? withoutTodaySkipped(goal) : null), [goal])
  const readingDay = cleanGoal && weeklyDays ? isGoalReadingDay(cleanGoal, weeklyDays) : false

  // O que a meta pede hoje, sem troca nenhuma.
  const base = useMemo(
    () => (cleanGoal && weeklyDays ? computeGoal({ end: parseGoalDateKey(cleanGoal.endKey), weeklyDays, completedSet, books, pauses: cleanGoal.pauses }) : null),
    [cleanGoal, weeklyDays, completedSet, books],
  )
  const todayBook = todaySession?.type !== 'reflection' ? (todaySession?.book ?? null) : null
  // Onde o trecho da META termina hoje: sem troca, é o cartão de hoje; com
  // troca (ou com hoje pulado), o trecho que a conta da meta montaria.
  const goalPassage = useMemo(() => {
    if (!cleanGoal || !todayBook) return { chEnd: null, minutes: null }
    if (!override && !skipped) return { chEnd: todaySession?.chEnd ?? null, minutes: session.todayReadingMinutes ?? null }
    const cap = base?.status === 'ok' ? base.minutes : (override?.restore ?? current)
    const s = buildBookSessions(todayBook, cap * WORDS_PER_MINUTE, 1).sessions.find(x => {
      if (x.type === 'reflection') return false
      for (let ch = x.chStart; ch <= x.chEnd; ch++) if (!completedSet.has(`${todayBook}:${ch}`)) return true
      return false
    })
    return { chEnd: s?.chEnd ?? null, minutes: null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleanGoal, todayBook, override, skipped, base, completedSet])
  const { options, split } = useMemo(
    () => (cleanGoal ? todayOptions({ completedSet, books, todayBook, goalChEnd: goalPassage.chEnd, goalMinutes: goalPassage.minutes, lang }) : { options: [], split: null }),
    [cleanGoal, completedSet, books, todayBook, goalPassage, lang],
  )
  // Como está agora: hoje pulado, a troca guardada (o trecho do cartão) ou
  // o que a meta pede.
  const currentId = skipped ? 'skip'
    : override ? (options.find(o => o.id !== 'goal' && o.chEnd === todaySession?.chEnd)?.id ?? options.find(o => o.cap === override.minutes)?.id ?? null)
    : 'goal'
  const selectedId = picked ?? currentId
  const selected = options.find(o => o.id === selectedId) ?? null

  // O efeito nos outros dias da opção escolhida.
  const preview = useMemo(() => {
    if (!cleanGoal || !weeklyDays) return null
    if (selectedId === 'skip') {
      const g = withTodaySkipped(cleanGoal)
      return { ...computeGoal({ end: parseGoalDateKey(g.endKey), weeklyDays, completedSet, books, pauses: g.pauses }), goal: g }
    }
    if (!selected || selected.id === 'goal') return base
    return previewTodayTime({ goal: cleanGoal, todayMinutes: selected.cap, weeklyDays, completedSet, books, todayBook, split })
  }, [cleanGoal, weeklyDays, selectedId, selected, base, completedSet, books, todayBook, split])

  async function run(payload) {
    if (saving) return
    setSaving(true)
    setError(false)
    try {
      await onSave?.(payload)
      onClose?.()
    } catch (err) {
      console.error('[tempo de hoje] salvar', err)
      setError(true)
      setSaving(false)
    }
  }
  const changed = selectedId != null && selectedId !== currentId
  const canSave = !saving && changed && (preview?.status === 'ok' || preview?.status === 'done')
  function save() {
    if (!canSave) return
    if (selectedId === 'skip') return run({ goal: preview.goal, minutes: preview.status === 'ok' ? preview.minutes : null })
    // "A da meta": desfaz a troca — a conta da meta volta a valer hoje.
    if (selectedId === 'goal') return run(settleTodayTime({ goal: cleanGoal, weeklyDays, completedSet, books }))
    return run({
      goal: withTodayTime(cleanGoal, { minutes: selected.cap, restore: override?.restore ?? (base?.status === 'ok' ? base.minutes : current), others: preview.minutes ?? null, split }),
      minutes: selected.cap,
    })
  }

  const date = goal ? formatGoalDate(parseGoalDateKey(goal.endKey), lang) : ''
  const loading = goal === undefined
  const todayMinutes = selectedId === 'skip' ? 0 : (selected?.minutes ?? 0)
  const bars = preview?.status === 'ok' && weeklyDays
    ? weekBars({ today: todayMinutes, others: preview.averageMinutes, weeklyDays, isPaused: d => !!pauseOn((preview.goal ?? cleanGoal)?.pauses, d) })
    : null
  const abbr = WEEKDAY_ABBR3[lang] ?? WEEKDAY_ABBR3.pt
  const saveLabel = saving ? M('saving')
    : !changed ? M('todayAsIs')
    : selectedId === 'skip' ? M('todaySkipSave')
    : M('todayReadSave', { min: formatDailyMinutes(todayMinutes) })

  const row = (id, name, detail, minutes, chip = false) => {
    const on = selectedId === id
    return (
      <button key={id} type="button" role="radio" aria-checked={on} style={{ ...s.opt, ...(on ? s.optOn : {}) }} onClick={() => setPicked(id)}>
        <span style={{ ...s.radio, ...(on ? s.radioOn : {}) }} aria-hidden="true">{on && <span style={s.radioDot} />}</span>
        <span style={s.optText}>
          <span style={s.optName}>{name}{chip && <span style={s.chip}>{M('todayOptGoalChip')}</span>}</span>
          <span style={s.optDetail}>{detail}</span>
        </span>
        {minutes != null && <span style={s.optMin}>{formatDailyMinutes(minutes)}</span>}
      </button>
    )
  }

  return (
    <FolhaInferior fixed onClose={onClose} labelledBy="tempo-de-hoje-titulo">
      <p id="tempo-de-hoje-titulo" style={s.title}>{M('todayTitle')}</p>
      {loading ? (
        <div className="rb-context-skeleton" style={{ height: 120, borderRadius: 16, background: 'var(--bento-line)' }} />
      ) : !goal ? (
        <>
          <p style={s.text}>{M('todayNoGoal')}</p>
          <button type="button" style={s.primary} onClick={() => { onClose?.(); onOpenGoal?.() }}>{M('todayChooseGoal')}</button>
        </>
      ) : !weeklyDays ? (
        <p style={s.text}>{M('saveError')}</p>
      ) : (!readingDay && !override) || !options.length ? (
        <>
          <p style={s.text}>{M('todayNotReadingDay')}</p>
          <button type="button" style={s.secondary} onClick={onClose}>{M('todayClose')}</button>
        </>
      ) : (
        <>
          <p style={s.text}>{M('todayIntro', { date })}</p>
          <div role="radiogroup" aria-label={M('todayTitle')}>
            {options.map(o => row(o.id, M(`todayOpt_${o.id}`), o.title, o.minutes, o.id === 'goal'))}
            {row('skip', M('todayOptSkip'), M('todayOptSkipSub'), null)}
          </div>

          <div style={s.result} aria-live="polite">
            {preview?.status === 'ok' ? (
              <>
                <p style={s.resultLabel}>{M(selectedId === 'goal' ? 'todayGoalLabel' : 'todayOthersLabel')}</p>
                <p style={s.resultBig}>
                  {formatDailyMinutes(preview.averageMinutes)}
                  <span style={s.resultSub}> {M('perDayAvg')}</span>
                </p>
                {selectedId !== 'goal' && base?.status === 'ok' && (
                  <p style={s.resultLine}>
                    {preview.averageMinutes === base.averageMinutes
                      ? M('todayOthersSame')
                      : M(preview.averageMinutes > base.averageMinutes ? 'todayOthersUp' : 'todayOthersDown', { before: formatDailyMinutes(base.averageMinutes) })}
                  </p>
                )}
                {bars && (
                  <div style={s.week} aria-hidden="true">
                    {bars.map((b, i) => (
                      <div key={i} style={s.weekCol}>
                        <span style={s.barArea}>
                          {b.minutes > 0
                            ? <span style={{ ...s.bar, height: `${Math.max(8, Math.round(b.height * 100))}%`, background: b.isToday ? 'var(--bento-accent)' : 'rgba(255,255,255,.28)' }} />
                            : <span style={s.barEmpty} />}
                        </span>
                        <span style={{ ...s.weekDay, color: b.isToday ? '#fff' : 'rgba(255,255,255,.55)' }}>{b.isToday ? M('todayBarToday') : abbr[b.weekdayIdx]}</span>
                      </div>
                    ))}
                  </div>
                )}
                <p style={s.resultLine}>{M('todayDateKept', { date })}</p>
              </>
            ) : preview?.status === 'done' ? (
              <p style={s.resultMsg}>{M('todayFinishes')}</p>
            ) : preview?.status === 'tooShort' ? (
              <p style={s.resultMsg}>{M('todayTooShort', { date })}</p>
            ) : (
              <p style={s.resultMsg}>{M('noDays')}</p>
            )}
          </div>

          {error && <p style={s.error} role="alert">{M('saveError')}</p>}
          <button type="button" style={{ ...s.primary, opacity: canSave ? 1 : 0.45 }} disabled={!canSave} onClick={save}>{saveLabel}</button>
        </>
      )}
    </FolhaInferior>
  )
}

const s = {
  title: { fontFamily: FONT, fontSize: 19, fontWeight: 800, letterSpacing: '-.6px', color: 'var(--bento-ink)', margin: '6px 0 6px' },
  text: { fontFamily: FONT, fontSize: 13, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t2)', margin: '0 0 14px' },
  opt: { width: '100%', display: 'flex', alignItems: 'center', gap: 11, minHeight: 56, padding: '9px 13px', marginBottom: 7, borderRadius: 16, borderWidth: 1.5, borderStyle: 'solid', borderColor: 'var(--bento-line)', background: '#fff', textAlign: 'left', cursor: 'pointer' },
  optOn: { borderColor: 'var(--bento-ink)', background: 'var(--bento-card-soft)' },
  radio: { width: 20, height: 20, flexShrink: 0, borderRadius: '50%', borderWidth: 2, borderStyle: 'solid', borderColor: 'var(--bento-divider)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' },
  radioOn: { borderColor: 'var(--bento-ink)' },
  radioDot: { width: 10, height: 10, borderRadius: '50%', background: 'var(--bento-ink)' },
  optText: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 },
  optName: { fontFamily: FONT, fontSize: 14, fontWeight: 800, letterSpacing: '-.2px', color: 'var(--bento-ink)' },
  optDetail: { fontFamily: FONT, fontSize: 12, fontWeight: 500, color: 'var(--bento-t2)' },
  optMin: { flexShrink: 0, fontFamily: FONT, fontSize: 14.5, fontWeight: 800, color: 'var(--bento-ink)', whiteSpace: 'nowrap' },
  chip: { marginLeft: 7, padding: '2px 7px', borderRadius: 99, background: 'var(--bento-mark)', fontSize: 9.5, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--bento-now-text)', verticalAlign: 'middle' },
  result: { borderRadius: 20, background: 'var(--bento-ink)', padding: '14px 16px', margin: '5px 0 12px' },
  resultLabel: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'rgba(255,255,255,.5)', margin: '0 0 8px' },
  resultBig: { fontFamily: FONT, fontSize: 21, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.6px', color: '#fff', margin: '0 0 5px' },
  resultSub: { fontSize: 12.5, fontWeight: 600, letterSpacing: 0, color: 'rgba(255,255,255,.6)' },
  resultLine: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.45, color: 'rgba(255,255,255,.65)', margin: 0 },
  resultMsg: { fontFamily: FONT, fontSize: 13, fontWeight: 600, lineHeight: 1.45, color: '#fff', margin: 0 },
  week: { display: 'flex', gap: 6, margin: '12px 0 8px' },
  weekCol: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 5 },
  barArea: { height: 46, display: 'flex', alignItems: 'flex-end' },
  bar: { width: '100%', borderRadius: '5px 5px 2px 2px', transition: 'height .2s ease' },
  barEmpty: { width: '100%', height: 3, borderRadius: 2, background: 'rgba(255,255,255,.14)' },
  weekDay: { fontFamily: FONT, fontSize: 9.5, fontWeight: 700, textAlign: 'center', textTransform: 'lowercase' },
  error: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-danger, #b3261e)', margin: '0 0 10px' },
  primary: { width: '100%', height: 54, borderRadius: 18, border: 'none', background: 'var(--bento-accent)', fontFamily: FONT, fontSize: 14.5, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' },
  secondary: { width: '100%', height: 48, marginTop: 8, borderRadius: 16, border: 'none', background: 'var(--bento-line)', fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },
}
