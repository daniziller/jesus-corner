// TempoDeHojeSheet.jsx — "Tempo de leitura de hoje" (pedido dela,
// 2026-12-17): a meta calcula a média por dia, mas num dia corrido (ou num
// dia livre) a pessoa muda quanto lê SÓ hoje. A data da meta continua a
// mesma: o que sobra ou falta é redistribuído nos outros dias, e a folha
// mostra na hora para quanto eles vão.
//
// Aberta pelo cartão "Sua leitura de hoje" (Hoje e Meu Plano do grátis) e
// pela linha da meta no plano do Premium — onNavigate('todayTime'), ver
// App.jsx. A conta está em src/plan/readingGoalMath.js (previewTodayTime,
// settleTodayTime), testada em scripts/test-meta-leitura.mjs.
import { useEffect, useMemo, useState } from 'react'
import FolhaInferior from '../FolhaInferior'
import AppIcon from '../../icons/AppIcon'
import { t } from '../../i18n'
import { getStepDays } from '../../routine/stepDaysStore'
import { getReadingGoal } from '../../plan/readingGoalStore'
import { resolveMinutes } from '../../meuPlano/meuPlanoMath'
import {
  MAX_READING_MINUTES, TODAY_MINUTES_MIN, TODAY_MINUTES_STEP, activeGoal, computeGoal, parseGoalDateKey,
  todayOverride, isGoalReadingDay, previewTodayTime, withTodayTime, settleTodayTime,
  formatDailyMinutes, formatGoalDate,
} from '../../plan/readingGoalMath'

const FONT = 'var(--font-bento)'
const snap = n => Math.min(MAX_READING_MINUTES, Math.max(TODAY_MINUTES_MIN, Math.round(n / TODAY_MINUTES_STEP) * TODAY_MINUTES_STEP))

export default function TempoDeHojeSheet({ session, completedSet, stepMinutes, stepDays: stepDaysProp, onSave, onOpenGoal, onClose }) {
  const { lang, plan, planBooks, todaySession } = session
  const M = (k, vars) => t(`metaTx.${k}`, vars, lang)
  const books = planBooks ?? null
  const [goal, setGoal] = useState(undefined) // undefined = carregando
  const [stepDays, setStepDays] = useState(stepDaysProp ?? null)
  const [minutes, setMinutes] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  const current = resolveMinutes(stepMinutes, plan).reading

  useEffect(() => {
    let alive = true
    Promise.allSettled([getReadingGoal(), stepDaysProp ? Promise.resolve(stepDaysProp) : getStepDays()]).then(([g, sd]) => {
      if (!alive) return
      const active = g.status === 'fulfilled' ? activeGoal(g.value) : null
      const days = sd.status === 'fulfilled' ? sd.value : null
      if (days) setStepDays(days)
      // Abre no tempo do trecho de hoje (arredondado para cima), não no
      // tamanho máximo da sessão: é o número que a pessoa reconhece.
      const now = active && days ? previewTodayTime({ goal: active, todayMinutes: current, weeklyDays: days.reading, completedSet, books, todayBook: todaySession?.book ?? null }) : null
      const start = now?.todayReads ? Math.ceil(now.todayReads / TODAY_MINUTES_STEP) * TODAY_MINUTES_STEP : current
      setMinutes(snap(todayOverride(active)?.minutes ?? start))
      setGoal(active)
    })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const weeklyDays = stepDays?.reading ?? null
  const override = goal ? todayOverride(goal) : null
  const readingDay = goal && weeklyDays ? isGoalReadingDay(goal, weeklyDays) : false
  // O que a meta pede hoje, sem troca nenhuma — a comparação da folha.
  const base = useMemo(
    () => (goal && weeklyDays ? computeGoal({ end: parseGoalDateKey(goal.endKey), weeklyDays, completedSet, books, pauses: goal.pauses }) : null),
    [goal, weeklyDays, completedSet, books],
  )
  const preview = useMemo(
    () => (goal && weeklyDays && minutes ? previewTodayTime({ goal, todayMinutes: minutes, weeklyDays, completedSet, books, todayBook: todaySession?.book ?? null }) : null),
    [goal, weeklyDays, minutes, completedSet, books, todaySession?.book],
  )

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
  const canSave = !saving && (preview?.status === 'ok' || preview?.status === 'done')
  const save = () => canSave && run({ goal: withTodayTime(goal, { minutes, restore: override?.restore ?? current, others: preview.minutes ?? null }), minutes })
  const undo = () => run(settleTodayTime({ goal, weeklyDays, completedSet, books }))

  const date = goal ? formatGoalDate(parseGoalDateKey(goal.endKey), lang) : ''
  const loading = goal === undefined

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
      ) : !readingDay && !override ? (
        <>
          <p style={s.text}>{M('todayNotReadingDay')}</p>
          <button type="button" style={s.secondary} onClick={onClose}>{M('todayClose')}</button>
        </>
      ) : (
        <>
          <p style={s.text}>{M('todayIntro', { date })}</p>
          <div style={s.stepper}>
            <button type="button" style={{ ...s.stepBtn, opacity: minutes <= TODAY_MINUTES_MIN ? 0.35 : 1 }} disabled={minutes <= TODAY_MINUTES_MIN} onClick={() => setMinutes(m => snap(m - TODAY_MINUTES_STEP))} aria-label={M('todayLess')}>
              <AppIcon name="Minus" size={18} strokeWidth={2.6} color="var(--bento-ink)" />
            </button>
            <div style={s.value} aria-live="polite">
              <p style={s.valueBig}>{formatDailyMinutes(minutes)}</p>
              <p style={s.valueSub}>{M('todayToday')}</p>
              {preview?.todayReads > 0 && <p style={s.valueSub}>{M('todayReads', { min: formatDailyMinutes(preview.todayReads) })}</p>}
            </div>
            <button type="button" style={{ ...s.stepBtn, opacity: minutes >= MAX_READING_MINUTES ? 0.35 : 1 }} disabled={minutes >= MAX_READING_MINUTES} onClick={() => setMinutes(m => snap(m + TODAY_MINUTES_STEP))} aria-label={M('todayMore')}>
              <AppIcon name="Plus" size={18} strokeWidth={2.6} color="var(--bento-ink)" />
            </button>
          </div>

          <div style={s.result} aria-live="polite">
            {preview?.status === 'ok' ? (
              <>
                <p style={s.resultLabel}>{M('todayOthersLabel')}</p>
                <p style={s.resultBig}>
                  {formatDailyMinutes(preview.averageMinutes)}
                  <span style={s.resultSub}> {M('perDayAvg')}</span>
                </p>
                {base?.status === 'ok' && (
                  <p style={s.resultLine}>
                    {preview.averageMinutes === base.averageMinutes
                      ? M('todayOthersSame')
                      : M(preview.averageMinutes > base.averageMinutes ? 'todayOthersUp' : 'todayOthersDown', { before: formatDailyMinutes(base.averageMinutes) })}
                  </p>
                )}
                {preview.minutes > preview.averageMinutes && <p style={s.resultLine}>{M('longest', { max: formatDailyMinutes(preview.minutes) })}</p>}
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
          <button type="button" style={{ ...s.primary, opacity: canSave ? 1 : 0.45 }} disabled={!canSave} onClick={save}>
            {saving ? M('saving') : M('todaySave')}
          </button>
          {override && (
            <button type="button" style={s.secondary} disabled={saving} onClick={undo}>{M('todayUndo')}</button>
          )}
        </>
      )}
    </FolhaInferior>
  )
}

const s = {
  title: { fontFamily: FONT, fontSize: 19, fontWeight: 800, letterSpacing: '-.6px', color: 'var(--bento-ink)', margin: '6px 0 8px' },
  text: { fontFamily: FONT, fontSize: 13, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t2)', margin: '0 0 16px' },
  stepper: { display: 'flex', alignItems: 'center', gap: 12, margin: '0 0 14px' },
  stepBtn: { width: 52, height: 52, flexShrink: 0, borderRadius: 17, border: 'none', background: 'var(--bento-line)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  value: { flex: 1, minWidth: 0, textAlign: 'center' },
  valueBig: { fontFamily: FONT, fontSize: 30, fontWeight: 800, lineHeight: 1.05, letterSpacing: '-1px', color: 'var(--bento-ink)', margin: 0 },
  valueSub: { fontFamily: FONT, fontSize: 11.5, fontWeight: 600, color: 'var(--bento-t3)', margin: '4px 0 0' },
  result: { borderRadius: 20, background: 'var(--bento-ink)', padding: '14px 16px', margin: '0 0 14px' },
  resultLabel: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'rgba(255,255,255,.5)', margin: '0 0 8px' },
  resultBig: { fontFamily: FONT, fontSize: 22, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.6px', color: '#fff', margin: '0 0 6px' },
  resultSub: { fontSize: 12.5, fontWeight: 600, letterSpacing: 0, color: 'rgba(255,255,255,.6)' },
  resultLine: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.45, color: 'rgba(255,255,255,.65)', margin: 0 },
  resultMsg: { fontFamily: FONT, fontSize: 13, fontWeight: 600, lineHeight: 1.45, color: '#fff', margin: 0 },
  error: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-danger, #b3261e)', margin: '0 0 10px' },
  primary: { width: '100%', height: 54, borderRadius: 18, border: 'none', background: 'var(--bento-accent)', fontFamily: FONT, fontSize: 14.5, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' },
  secondary: { width: '100%', height: 48, marginTop: 8, borderRadius: 16, border: 'none', background: 'var(--bento-line)', fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },
}
