// TempoLeituraScreen.jsx — "Meu tempo de leitura" (pedido dela, 2026-12-20):
// a pessoa escolhe quanto tempo lê por dia e em que dias da semana; o app
// mostra na hora em
// quanto tempo a Bíblia termina nesse ritmo. Substitui a antiga "Minha meta
// de leitura" (datas, dias, pausas e "Mudar só hoje"), que ficou complexa
// demais. Vale para o grátis e para o Premium. Push, sem barra de abas.
// A previsão é a mesma conta do resto do app (src/plan/readingProjection.js).
// Lendo com o grupo, a data é a do grupo: aqui se escolhem só os dias, e o
// tempo de cada um é calculado (groupPlanMath.js).
import { useMemo, useState } from 'react'
import AppIcon from '../icons/AppIcon'
import WeekdayChipRow from '../components/WeekdayChipRow'
import { t } from '../i18n'
import { resolveMinutes } from '../meuPlano/meuPlanoMath'
import { computeProjection, formatYearsMonths } from '../plan/readingProjection'
import { planPace } from '../plan/readingTimes'
import { DAILY_MINUTES_MIN, DAILY_MINUTES_MAX, DAILY_MINUTES_STEP, daysPerWeekText } from '../plan/readingGoalMath'

const FONT = 'var(--font-bento)'
const QUICK = [10, 15, 20, 30, 45, 60]
const ALL_DAYS = [true, true, true, true, true, true, true]
const clamp = n => Math.min(DAILY_MINUTES_MAX, Math.max(DAILY_MINUTES_MIN, n))

export default function TempoLeituraScreen({ session, completedSet, stepMinutes, stepDays, onSave, onBack }) {
  const { lang, plan, planBooks } = session
  const T = (k, vars) => t(`tempoTx.${k}`, vars, lang)
  const saved = resolveMinutes(stepMinutes, plan).reading
  const [minutes, setMinutes] = useState(() => clamp(saved > 0 ? saved : 20))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)

  // Os dias da semana em que a pessoa lê (pedido dela, 2026-12-20).
  const [days, setDays] = useState(() => (stepDays?.reading?.some(Boolean) ? [...stepDays.reading] : ALL_DAYS))
  const weeklyDays = days
  const noDays = !days.some(Boolean)
  const groupGoal = session.groupPlanGoal ?? null
  const G = (k, vars) => t(`groupGoal.${k}`, vars, lang)
  const groupMinutes = groupGoal && !noDays ? planPace({ cap: minutes, completedSet, books: planBooks ?? null, groupGoal, weeklyDays: days, readingDoneToday: session.readingDoneToday })?.average ?? null : null
  const proj = useMemo(
    () => computeProjection({ completedSet, readingMinutesPerDay: minutes, weeklyDays, lang, books: planBooks ?? null, start: session.planStart, readingDoneToday: session.readingDoneToday, groupGoal }),
    [groupGoal, completedSet, minutes, weeklyDays, lang, planBooks, session.planStart?.book, session.planStart?.chapter, session.readingDoneToday, session.readingWpm],
  )
  const finished = proj.chaptersRemaining === 0

  // Os botões − e + andam de 5 em 5; um tempo salvo fora da grade (ex.: 37)
  // cai no múltiplo de 5 seguinte na direção do toque.
  function step(dir) {
    setMinutes(m => clamp(dir > 0 ? Math.floor(m / DAILY_MINUTES_STEP) * DAILY_MINUTES_STEP + DAILY_MINUTES_STEP : Math.ceil(m / DAILY_MINUTES_STEP) * DAILY_MINUTES_STEP - DAILY_MINUTES_STEP))
  }

  async function save() {
    if (saving || noDays) return
    setSaving(true)
    setError(false)
    try {
      await onSave?.({ minutes: groupGoal ? null : minutes, readingDays: days })
      onBack?.()
    } catch (err) {
      console.error('[tempo de leitura] salvar', err)
      setError(true)
      setSaving(false)
    }
  }

  return (
    <div style={s.screen}>
      <div style={s.header}>
        <button type="button" style={s.backBtn} onClick={onBack} aria-label={T('back')}>
          <AppIcon name="ChevronLeft" size={18} strokeWidth={2.2} color="var(--bento-ink)" />
        </button>
        <h1 style={s.title}>{T('title')}</h1>
      </div>

      <div style={s.body}>
        <p style={s.intro}>{groupGoal ? G('tempoIntro') : T('intro')}</p>

        <div style={s.card}>
          <p style={s.label}>{T('perDayLabel')}</p>
          {groupGoal ? <>
            <p style={s.value} aria-live="polite" data-tempo-do-grupo={groupMinutes ?? ''}>{groupMinutes ?? '—'}<span style={s.unit}> {T('min')}</span></p>
            <p style={s.groupHint}>{G('timeHint')}</p>
          </> : <>
          <div style={s.stepper}>
            <button type="button" style={{ ...s.stepBtn, opacity: minutes <= DAILY_MINUTES_MIN ? 0.35 : 1 }} onClick={() => step(-1)} disabled={minutes <= DAILY_MINUTES_MIN} aria-label={T('less')}>
              <AppIcon name="Minus" size={18} strokeWidth={2.4} color="var(--bento-ink)" />
            </button>
            <p style={s.value} aria-live="polite">{minutes}<span style={s.unit}> {T('min')}</span></p>
            <button type="button" style={{ ...s.stepBtn, opacity: minutes >= DAILY_MINUTES_MAX ? 0.35 : 1 }} onClick={() => step(1)} disabled={minutes >= DAILY_MINUTES_MAX} aria-label={T('more')}>
              <AppIcon name="Plus" size={18} strokeWidth={2.4} color="var(--bento-ink)" />
            </button>
          </div>
          <div style={s.quick}>
            {QUICK.map(q => (
              <button key={q} type="button" style={{ ...s.chip, ...(q === minutes ? s.chipOn : null) }} onClick={() => setMinutes(q)} aria-pressed={q === minutes}>
                {q}
              </button>
            ))}
          </div>
          </>}
        </div>

        <div style={s.card}>
          <div style={s.cardHead}>
            <p style={s.label}>{T('daysLabel')}</p>
            <p style={s.headRight}>{noDays ? '' : daysPerWeekText(days.filter(Boolean).length, lang)}</p>
          </div>
          <WeekdayChipRow days={days} onChange={setDays} lang={lang} tone="ajustar" />
        </div>

        <div style={s.result}>
          <p style={s.resultLabel}>{proj.byGroup ? G('finishLabel') : T(planBooks ? 'resultLabelBooks' : 'resultLabel')}</p>
          {noDays ? (
            <p style={s.resultMsg}>{T('noDays')}</p>
          ) : finished ? (
            <p style={s.resultMsg}>{T('finished')}</p>
          ) : proj.byGroup ? (
            <>
              <p style={s.big}>{proj.finishDayLabel}</p>
              <p style={s.resultLine}>{G('finishSub')}</p>
              <p style={s.resultLine}>{T('chaptersLeft', { n: Number(proj.chaptersRemaining).toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR') })}</p>
            </>
          ) : proj.finishDateLabel ? (
            <>
              <p style={s.big}>{formatYearsMonths(proj.monthsRemaining, lang)}</p>
              <p style={s.resultLine}>{T('endsIn', { date: proj.finishDateLabel })}</p>
              <p style={s.resultLine}>{T('chaptersLeft', { n: Number(proj.chaptersRemaining).toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR') })}</p>
            </>
          ) : (
            <p style={s.resultMsg}>{T('noEstimate')}</p>
          )}
        </div>

        <p style={s.help}>{groupGoal ? G('tempoHelp') : T('help')}</p>
        {error && <p style={s.error} role="alert">{T('saveError')}</p>}
      </div>

      <div style={s.footer}>
        <button type="button" style={{ ...s.save, opacity: saving || noDays ? 0.6 : 1 }} onClick={save} disabled={saving || noDays}>
          {saving ? T('saving') : groupGoal ? G('tempoSave') : T('save')}
        </button>
      </div>
    </div>
  )
}

const s = {
  screen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)' },
  header: { flex: 'none', display: 'flex', alignItems: 'center', gap: 12, padding: '20px 20px 0' },
  backBtn: { width: 44, height: 44, flexShrink: 0, borderRadius: 14, border: 'none', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  title: { flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 17, fontWeight: 800, letterSpacing: '-.5px', color: 'var(--bento-ink)', margin: 0 },
  body: { flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '14px 20px 16px', display: 'flex', flexDirection: 'column', gap: 12 },
  intro: { fontFamily: FONT, fontSize: 13, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t2)', margin: '0 2px' },
  card: { borderRadius: 24, background: 'var(--bento-card)', padding: '18px 16px 16px', flexShrink: 0 },
  label: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '0 2px 12px' },
  cardHead: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' },
  headRight: { fontFamily: FONT, fontSize: 11, fontWeight: 700, color: 'var(--bento-t3)', margin: '0 2px 12px' },
  stepper: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  stepBtn: { width: 52, height: 52, flexShrink: 0, borderRadius: 17, border: 'none', background: 'var(--bento-line)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  value: { fontFamily: FONT, fontSize: 40, fontWeight: 800, lineHeight: 1, letterSpacing: '-1.5px', color: 'var(--bento-ink)', margin: 0 },
  unit: { fontSize: 15, fontWeight: 700, letterSpacing: 0, color: 'var(--bento-t3)' },
  groupHint: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t2)', margin: '10px 0 0' },
  quick: { display: 'flex', gap: 6, marginTop: 14 },
  chip: { flex: 1, minWidth: 0, height: 44, borderRadius: 13, border: 'none', background: 'var(--bento-line)', padding: 0, fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },
  chipOn: { background: 'var(--bento-ink)', color: '#fff' },
  result: { borderRadius: 24, background: 'var(--bento-ink)', padding: 18, flexShrink: 0 },
  resultLabel: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'rgba(255,255,255,.5)', margin: '0 0 10px' },
  big: { fontFamily: FONT, fontSize: 28, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-1px', color: '#fff', margin: '0 0 8px' },
  resultLine: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.45, color: 'rgba(255,255,255,.65)', margin: 0 },
  resultMsg: { fontFamily: FONT, fontSize: 13.5, fontWeight: 600, lineHeight: 1.45, color: '#fff', margin: 0 },
  help: { fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)', margin: '0 2px' },
  error: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-danger, #b3261e)', margin: '0 2px' },
  footer: { flex: 'none', padding: '10px 20px calc(16px + env(safe-area-inset-bottom, 0px))' },
  save: { width: '100%', height: 54, borderRadius: 18, border: 'none', background: 'var(--bento-accent)', fontFamily: FONT, fontSize: 14.5, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' },
}
