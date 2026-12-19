// MetaLeituraScreen.jsx — "Minha meta de leitura" (pedido dela, 2026-12-15):
// a pessoa escolhe EM QUANTO TEMPO quer ler a Bíblia (90 dias, 6 meses,
// 1 ano, 2 anos, outro prazo ou a data exata de término) e em que dias da
// semana lê; o app mostra na
// hora quanto fica por dia e quando termina, e ao salvar esse número vira a
// leitura de cada dia. Vale para o grátis e para o Premium. Push, sem barra
// de abas. A conta inteira está em src/plan/readingGoalMath.js (pura,
// testada em scripts/test-meta-leitura.mjs).
import { useEffect, useMemo, useRef, useState } from 'react'
import AppIcon from '../icons/AppIcon'
import ReiniciarLeituraSheet from '../components/biblia/ReiniciarLeituraSheet'
import { t } from '../i18n'
import { getStepDays } from '../routine/stepDaysStore'
import { getReadingGoal } from '../plan/readingGoalStore'
import { resolveMinutes } from '../meuPlano/meuPlanoMath'
import { WEEKDAY_ABBR3, WEEKDAY_FULL } from '../routine/weeklyDaysMath'
import {
  GOAL_PRESETS, MIN_GOAL_DAYS, MAX_GOAL_DAYS, computeGoal, customGoalDays, goalProgress, makeGoal,
  formatDailyMinutes, formatGoalDate, presetLabel, chaptersPerDayText, daysPerWeekText,
  normalizePauses, pauseRangeText, pauseLength, goalDateKey, parseGoalDateKey, goalDaysUntil, goalDateBounds,
  goalFromDailyMinutes, daysPhrase, DAILY_MINUTES_MIN, DAILY_MINUTES_MAX, DAILY_MINUTES_STEP,
} from '../plan/readingGoalMath'

const FONT = 'var(--font-bento)'
const UNITS = ['days', 'months', 'years']
// A partir daqui (em média, por dia) a tela avisa que a meta é puxada.
const HEAVY_MINUTES = 60
const NOTHING_READ = new Set()

export default function MetaLeituraScreen({ focus = null, session, completedSet: readSet, stepMinutes, onSave, onRestartFromZero, onOpenTodayTime, onBack }) {
  const { lang, plan, planBooks } = session
  const M = (k, vars) => t(`metaTx.${k}`, vars, lang)
  const books = planBooks ?? null

  // O que está salvo hoje: os dias de leitura e a meta (se houver).
  const [loaded, setLoaded] = useState(false)
  const [savedGoal, setSavedGoal] = useState(null)
  const [days, setDays] = useState([true, true, true, true, true, true, true])
  // A escolha na tela: uma meta pronta ou "outro prazo" (número + unidade).
  const [preset, setPreset] = useState('y1')
  const [amount, setAmount] = useState('100')
  const [unit, setUnit] = useState('days')
  // "Data exata": o dia em que a pessoa quer terminar (pedido dela,
  // 2026-12-17) — o prazo sai da data, não o contrário.
  const [endDate, setEndDate] = useState('')
  // Os dois caminhos (2026-12-19): "Tenho uma data" (o app calcula o tempo
  // por dia) ou "Tenho um tempo por dia" (o app calcula a data). No
  // segundo, `perDay` são os minutos por dia, em média (preset 'time').
  const [path, setPath] = useState('date')
  const [perDay, setPerDay] = useState(20)
  const daysRef = useRef(null)
  const choiceRef = useRef(null)
  const scrollTo = ref => ref.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
  // Pausas (férias, viagem): intervalos sem leitura. O que falta é
  // distribuído nos outros dias e a data da meta continua a mesma.
  const [pauses, setPauses] = useState([])
  const [addingPause, setAddingPause] = useState(false)
  const [pauseStart, setPauseStart] = useState('')
  const [pauseEnd, setPauseEnd] = useState('')
  // Com meta já salva, enquanto a pessoa não tocar num prazo, a data
  // combinada é mantida: salvar só recalcula a leitura de cada dia.
  const [pickedNew, setPickedNew] = useState(false)
  // "Reiniciar": o prazo volta a contar de hoje e as pausas são apagadas.
  // Como tudo nesta tela, só vale ao salvar (e dá para desfazer antes).
  const [restarted, setRestarted] = useState(false)
  // Ao reiniciar, a pessoa escolhe: manter o que já leu (padrão) ou zerar.
  // Zerar não tem volta, então passa pela folha de "Reiniciar a leitura do
  // zero" (com a senha da conta) na hora de salvar.
  const [wipe, setWipe] = useState(false)
  const [confirmWipe, setConfirmWipe] = useState(false)
  const readCount = useMemo(() => [...(readSet ?? [])].filter(k => !k.endsWith(':reflection')).length, [readSet])
  const wiping = restarted && wipe && readCount > 0
  // Com "zerar", a conta já mostra a leitura inteira de novo.
  const completedSet = wiping ? NOTHING_READ : readSet
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => {
    let alive = true
    Promise.allSettled([getStepDays(), getReadingGoal()]).then(([sd, goal]) => {
      if (!alive) return
      if (sd.status === 'fulfilled' && sd.value?.reading?.some(Boolean)) setDays(sd.value.reading)
      if (goal.status === 'fulfilled' && goal.value) {
        const g = goal.value
        setSavedGoal(g)
        setPauses(normalizePauses(g.pauses))
        if (GOAL_PRESETS.some(p => p.id === g.preset)) setPreset(g.preset)
        else if (g.preset === 'date') { setPreset('date'); setEndDate(g.endKey) }
        else if (g.preset === 'time') { setPreset('time'); setPath('time'); if (g.perDay > 0) setPerDay(g.perDay) }
        else { setPreset('custom'); setAmount(String(g.days)); setUnit('days') }
      }
      setLoaded(true)
    })
    return () => { alive = false }
  }, [])

  const todayKey = goalDateKey(new Date())
  // Mantém a data da meta salva? Só se ela ainda não passou.
  const keepGoal = savedGoal && !pickedNew && savedGoal.endKey >= todayKey ? savedGoal : null
  const dateBounds = goalDateBounds()
  // "Tenho um tempo por dia": o prazo sai dos minutos (e dos dias, das
  // pausas e do que já foi lido). Sem dia marcado ou sem nada para ler, um
  // prazo qualquer deixa a conta de baixo dizer isso.
  const timeGoal = useMemo(
    () => (preset === 'time' && !keepGoal ? goalFromDailyMinutes({ minutes: perDay, weeklyDays: days, completedSet, books, pauses }) : null),
    [preset, keepGoal, perDay, days, completedSet, books, pauses],
  )
  const goalDays = keepGoal ? keepGoal.days
    : preset === 'time' ? (timeGoal?.status === 'ok' ? timeGoal.days : 365)
    : preset === 'custom' ? customGoalDays(amount, unit)
    : preset === 'date' ? goalDaysUntil(endDate)
    : GOAL_PRESETS.find(p => p.id === preset)?.days ?? null
  const validDays = goalDays != null && goalDays <= MAX_GOAL_DAYS && (goalDays >= MIN_GOAL_DAYS || (preset === 'time' && goalDays > 0) || !!keepGoal)
  const result = useMemo(
    () => (validDays ? computeGoal({ ...(keepGoal ? { end: parseGoalDateKey(keepGoal.endKey) } : { days: goalDays }), weeklyDays: days, completedSet, books, pauses }) : null),
    [validDays, goalDays, keepGoal, days, completedSet, books, pauses],
  )
  // A mesma conta sem as pausas, para mostrar o que elas mudaram.
  const noPauses = useMemo(
    () => (validDays && pauses.length ? computeGoal({ ...(keepGoal ? { end: parseGoalDateKey(keepGoal.endKey) } : { days: goalDays }), weeklyDays: days, completedSet, books }) : null),
    [validDays, goalDays, keepGoal, days, completedSet, books, pauses.length],
  )
  // Como a pessoa está em relação à meta que já tinha.
  const minutesNow = resolveMinutes(stepMinutes, plan).reading
  const current = useMemo(
    () => (savedGoal ? goalProgress({ goal: savedGoal, minutes: minutesNow, weeklyDays: days, completedSet, books }) : null),
    [savedGoal, minutesNow, days, completedSet, books],
  )

  function toggleDay(i) {
    setDays(prev => prev.map((v, idx) => (idx === i ? !v : v)))
  }

  function pickPreset(id) {
    setPreset(id)
    setPickedNew(true)
    // A data exata abre na data que já valia (a da meta salva ou a do
    // prazo que estava escolhido), para a pessoa só ajustar o dia.
    if (id === 'date' && !endDate) {
      const start = savedGoal?.endKey >= dateBounds.minKey ? savedGoal.endKey : result?.endKey
      if (start && start >= dateBounds.minKey && start <= dateBounds.maxKey) setEndDate(start)
    }
  }

  // Trocar de caminho. No "tempo por dia", abre nos minutos que a pessoa
  // já lê (a média de hoje, arredondada de 5 em 5).
  function pickPath(next) {
    if (next === path) return
    setPath(next)
    setPickedNew(true)
    if (next === 'time') {
      const avg = result?.status === 'ok' ? result.averageMinutes : 20
      setPerDay(Math.min(DAILY_MINUTES_MAX, Math.max(DAILY_MINUTES_MIN, Math.round(avg / DAILY_MINUTES_STEP) * DAILY_MINUTES_STEP)))
      setPreset('time')
    } else {
      // Volta para a data que estava valendo, para a pessoa só ajustar.
      const end = result?.endKey
      if (end && end >= dateBounds.minKey && end <= dateBounds.maxKey) { setEndDate(end); setPreset('date') }
      else setPreset('y1')
    }
  }
  function stepPerDay(delta) {
    setPickedNew(true)
    setPreset('time')
    setPerDay(v => Math.min(DAILY_MINUTES_MAX, Math.max(DAILY_MINUTES_MIN, v + delta)))
  }
  // "Dias e pausas" (Meu Plano): a tela abre nos dias de leitura.
  useEffect(() => {
    if (loaded && focus === 'days') scrollTo(daysRef)
  }, [loaded, focus])

  function closePauseForm() {
    setAddingPause(false)
    setPauseStart('')
    setPauseEnd('')
  }
  function restart() {
    setPickedNew(true)
    setPauses([])
    closePauseForm()
    setWipe(false)
    setRestarted(true)
  }
  function undoRestart() {
    setPickedNew(false)
    setPauses(normalizePauses(savedGoal?.pauses))
    if (GOAL_PRESETS.some(p => p.id === savedGoal?.preset) || ['date', 'time'].includes(savedGoal?.preset)) setPreset(savedGoal.preset)
    setPath(savedGoal?.preset === 'time' ? 'time' : 'date')
    setRestarted(false)
    setWipe(false)
  }

  const pauseValid = !!pauseStart && !!pauseEnd && pauseEnd >= pauseStart && pauseEnd >= todayKey
  function addPause() {
    if (!pauseValid) return
    setPauses(prev => normalizePauses([...prev, { startKey: pauseStart, endKey: pauseEnd }]))
    closePauseForm()
  }
  function removePause(p) {
    setPauses(prev => prev.filter(x => x.startKey !== p.startKey || x.endKey !== p.endKey))
  }

  const payload = () => ({ goal: makeGoal({ preset, days: goalDays, pauses, keep: keepGoal, perDay }), minutes: result.minutes, readingDays: days })

  async function handleSave() {
    if (saving || result?.status !== 'ok') return
    if (wiping) { setConfirmWipe(true); return }
    setSaving(true)
    setError(false)
    try {
      await onSave?.(payload())
      onBack?.()
    } catch (err) {
      console.error('[meta de leitura] salvar', err)
      setError(true)
      setSaving(false)
    }
  }

  const canSave = result?.status === 'ok' && !saving

  return (
    <div style={s.screen}>
      <div style={s.header}>
        <button style={s.backBtn} onClick={onBack} aria-label={t('a11y.goBack', undefined, lang)} data-voltar="">
          <AppIcon name="ChevronLeft" size={16} strokeWidth={2} color="var(--bento-ink)" />
        </button>
        <p style={s.title}>{M('title')}</p>
      </div>

      <div style={s.body}>
        <p style={s.intro}>{M(books ? 'introBooks' : 'intro')}</p>

        {current && current.status !== 'done' && (
          <div style={s.note}>
            {restarted ? (
              <>
                <p style={s.noteTitle}>{M('restartedTitle')}</p>
                <p style={s.noteText}>{M('restartedText')}</p>
                {readCount > 0 && (
                  <>
                    <p style={s.readLabel}>{M('readLabel')}</p>
                    <div style={s.readChoice} role="radiogroup" aria-label={M('readLabel')}>
                      <button type="button" role="radio" aria-checked={!wipe} style={{ ...s.readOption, ...(!wipe ? s.readOptionOn : {}) }} onClick={() => setWipe(false)}>{M('readKeep')}</button>
                      <button type="button" role="radio" aria-checked={wipe} style={{ ...s.readOption, ...(wipe ? s.readOptionOn : {}) }} onClick={() => setWipe(true)}>{M('readWipe')}</button>
                    </div>
                    <p style={s.noteText}>
                      {M(`${wipe ? 'readWipeHint' : 'readKeepHint'}${readCount === 1 ? 'One' : 'Many'}`, { n: readCount.toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR') })}
                    </p>
                  </>
                )}
                <button type="button" style={s.noteBtn} onClick={undoRestart}>{M('restartUndo')}</button>
              </>
            ) : (
              <>
                <p style={s.noteTitle}>{current.status === 'late' ? M('currentLate') : M('current', { date: formatGoalDate(current.end, lang) })}</p>
                {current.status === 'behind' && (
                  <p style={s.noteText}>{M(current.daysBehind === 1 ? 'currentBehindOne' : 'currentBehindMany', { n: current.daysBehind })}</p>
                )}
                {keepGoal && <p style={s.noteText}>{M('keepNote')}</p>}
                {/* Ler menos ou mais só hoje, sem mexer na meta (TempoDeHojeSheet). */}
                {keepGoal && onOpenTodayTime && (
                  <button type="button" style={{ ...s.noteBtn, marginRight: 8 }} onClick={onOpenTodayTime}>
                    <AppIcon name="Clock" size={13} strokeWidth={2.2} color="var(--bento-ink)" />
                    {M('todayOpen')}
                  </button>
                )}
                <button type="button" style={s.noteBtn} onClick={restart}>
                  <AppIcon name="RotateCcw" size={13} strokeWidth={2.2} color="var(--bento-ink)" />
                  {M('restart')}
                </button>
              </>
            )}
          </div>
        )}

        {/* Os dois caminhos e a escolha numa frase: tocar num pedaço leva
            para onde ele muda. O resultado vem logo abaixo, a cada toque. */}
        <div style={s.paths} role="radiogroup" aria-label={M('pathsAria')}>
          {['date', 'time'].map(p => (
            <button key={p} type="button" role="radio" aria-checked={path === p} style={{ ...s.path, ...(path === p ? s.pathOn : {}) }} onClick={() => pickPath(p)}>
              {M(p === 'date' ? 'pathDate' : 'pathTime')}
            </button>
          ))}
        </div>
        <p style={s.sentence}>
          {path === 'time' ? (
            <>
              {M('sentRead')}{' '}
              <button type="button" style={s.chip} onClick={() => scrollTo(choiceRef)}>{formatDailyMinutes(keepGoal && result?.status === 'ok' ? result.averageMinutes : perDay)}</button>{' '}
              {M('sentPerDay')}{' '}
              <button type="button" style={s.chip} onClick={() => scrollTo(daysRef)}>{daysPhrase(days, lang)}</button>
              {M(books ? 'sentWhatBooksEnd' : 'sentWhatEnd')}
            </>
          ) : (
            <>
              {M(books ? 'sentReadBooks' : 'sentReadBible')}{' '}
              <button type="button" style={s.chip} onClick={() => scrollTo(choiceRef)}>{result?.end ? formatGoalDate(result.end, lang) : M('sentNoDate')}</button>
              {M('sentReading')}{' '}
              <button type="button" style={s.chip} onClick={() => scrollTo(daysRef)}>{daysPhrase(days, lang)}</button>.
            </>
          )}
        </p>

        {/* O resultado: aparece na hora, a cada toque. */}
        <div style={s.result} aria-live="polite">
          <p style={s.resultLabel}>{M('resultLabel')}</p>
          {!loaded ? (
            <div className="rb-context-skeleton" style={{ height: 78, borderRadius: 12, background: 'rgba(255,255,255,.08)' }} />
          ) : !validDays ? (
            <p style={s.resultMsg}>{preset === 'time' && !keepGoal ? M('timeTooLong') : preset === 'date' && !keepGoal
              ? M(endDate ? 'dateInvalid' : 'datePick', { min: formatGoalDate(parseGoalDateKey(dateBounds.minKey), lang), max: formatGoalDate(parseGoalDateKey(dateBounds.maxKey), lang) })
              : M('invalid', { min: MIN_GOAL_DAYS, max: MAX_GOAL_DAYS / 365 })}</p>
          ) : result.status === 'noDays' ? (
            <p style={s.resultMsg}>{M('noDays')}</p>
          ) : result.status === 'done' ? (
            <p style={s.resultMsg}>{M('done')}</p>
          ) : result.status === 'tooShort' ? (
            <p style={s.resultMsg}>{M(result.minDays === 1 ? 'tooShortOne' : 'tooShortMany', { n: result.minDays })}</p>
          ) : (
            <>
              {path === 'time' ? (
                <>
                  <p style={s.resultLine}>{M('finishLead')}</p>
                  <p style={{ ...s.big, fontSize: 24, margin: '2px 0 8px' }}>{formatGoalDate(result.end, lang)}</p>
                  <p style={s.resultLine}>{M('aboutPerDay', { min: formatDailyMinutes(result.averageMinutes) })} · {chaptersPerDayText(result.chaptersPerDay, lang)}</p>
                </>
              ) : (
                <>
                  <p style={s.big}>
                    {formatDailyMinutes(result.averageMinutes)}
                    <span style={s.bigSub}> {M('perDayAvg')}</span>
                  </p>
                  <p style={s.resultLine}>{chaptersPerDayText(result.chaptersPerDay, lang)} · {daysPerWeekText(days.filter(Boolean).length, lang)}</p>
                </>
              )}
              {result.minutes > result.averageMinutes && <p style={s.resultLine}>{M('longest', { max: formatDailyMinutes(result.minutes) })}</p>}
              <div style={s.resultDivider} />
              {path !== 'time' && <p style={s.finish}>{M('finishOn', { date: formatGoalDate(result.end, lang) })}</p>}
              <p style={s.resultLine}>
                {M(result.chapters === 1 ? 'leftOne' : 'leftMany', { n: result.chapters.toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR') })}
                {' · '}
                {M(result.readingDays === 1 ? 'readingDaysOne' : 'readingDaysMany', { n: result.readingDays.toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR') })}
              </p>
              {result.averageMinutes >= HEAVY_MINUTES && <p style={s.heavy}>{M('heavy')}</p>}
            </>
          )}
        </div>


        {path === 'time' && (
          <div style={s.card} ref={choiceRef}>
            <p style={s.label}>{M('perDayLabel')}</p>
            <div style={s.perDayRow}>
              <button type="button" style={{ ...s.perDayBtn, opacity: perDay <= DAILY_MINUTES_MIN ? 0.35 : 1 }} disabled={perDay <= DAILY_MINUTES_MIN} onClick={() => stepPerDay(-DAILY_MINUTES_STEP)} aria-label={M('todayLess')}>
                <AppIcon name="Minus" size={18} strokeWidth={2.6} color="var(--bento-ink)" />
              </button>
              <div style={s.perDayValue} aria-live="polite">
                <p style={s.perDayBig}>{formatDailyMinutes(perDay)}</p>
                <p style={s.perDaySub}>{M('perDayAvg')}</p>
              </div>
              <button type="button" style={{ ...s.perDayBtn, opacity: perDay >= DAILY_MINUTES_MAX ? 0.35 : 1 }} disabled={perDay >= DAILY_MINUTES_MAX} onClick={() => stepPerDay(DAILY_MINUTES_STEP)} aria-label={M('todayMore')}>
                <AppIcon name="Plus" size={18} strokeWidth={2.6} color="var(--bento-ink)" />
              </button>
            </div>
            <p style={{ ...s.help, margin: '12px 2px 0' }}>{M(keepGoal ? 'perDayKeep' : 'perDayHelp')}</p>
          </div>
        )}

        {path === 'date' && (
        <div style={s.card} ref={choiceRef}>
          <p style={s.label}>{M('howLong')}</p>
          <div style={s.options} role="radiogroup" aria-label={M('howLong')}>
            {[...GOAL_PRESETS.map(p => ({ id: p.id, text: presetLabel(p.id, lang) })), { id: 'custom', text: M('presetCustom') }, { id: 'date', text: M('presetDate') }].map(o => {
              const on = preset === o.id && (!keepGoal || keepGoal.preset === o.id)
              return (
                <button
                  key={o.id} type="button" role="radio" aria-checked={on}
                  style={{ ...s.option, ...(on ? s.optionOn : {}) }}
                  onClick={() => pickPreset(o.id)}
                >
                  {o.text}
                </button>
              )
            })}
          </div>
          {preset === 'custom' && !keepGoal && (
            <div style={s.customRow}>
              <input
                type="text" inputMode="numeric" pattern="[0-9]*" value={amount}
                onChange={e => setAmount(e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
                style={s.amount} aria-label={M('customAmountAria')}
              />
              <div style={s.units} role="radiogroup" aria-label={M('customUnitAria')}>
                {UNITS.map(u => (
                  <button key={u} type="button" role="radio" aria-checked={unit === u} style={{ ...s.unit, ...(unit === u ? s.unitOn : {}) }} onClick={() => setUnit(u)}>
                    {M(`unit_${u}`)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {preset === 'date' && !keepGoal && (
            <label style={s.dateRow}>
              <span style={s.dateLabel}>{M('dateLabel')}</span>
              <input
                type="date" value={endDate} min={dateBounds.minKey} max={dateBounds.maxKey}
                onChange={e => setEndDate(e.target.value)} style={s.dateInput} aria-label={M('dateLabel')}
              />
            </label>
          )}
        </div>
        )}

        <div style={s.card} ref={daysRef}>
          <div style={s.cardHead}>
            <p style={s.label}>{M('whichDays')}</p>
            <p style={s.headRight}>{daysPerWeekText(days.filter(Boolean).length, lang)}</p>
          </div>
          <div style={s.days}>
            {(WEEKDAY_ABBR3[lang] ?? WEEKDAY_ABBR3.pt).map((abbr, i) => (
              <button
                key={abbr} type="button" aria-pressed={days[i]}
                aria-label={M(days[i] ? 'dayOn' : 'dayOff', { day: (WEEKDAY_FULL[lang] ?? WEEKDAY_FULL.pt)[i] })}
                style={{ ...s.day, ...(days[i] ? s.dayOn : {}) }} onClick={() => toggleDay(i)}
              >
                {abbr}
              </button>
            ))}
          </div>
        </div>

        <div style={s.card}>
          <div style={s.pauseHead}>
            <p style={s.pauseLabel}>{M('pausesLabel')}</p>
            <span style={s.optional}>{M('pausesOptional')}</span>
            <span style={{ flex: 1 }} />
            <button type="button" style={{ ...s.pausePlus, opacity: addingPause ? 0.35 : 1 }} disabled={addingPause} onClick={() => setAddingPause(true)} aria-label={M('pauseAdd')}>
              <AppIcon name="Plus" size={17} strokeWidth={2.4} color="#fff" />
            </button>
          </div>
          <p style={{ ...s.help, marginBottom: pauses.length || addingPause ? 12 : 0 }}>{M('pausesHelp')}</p>
          {pauses.map(p => {
            const range = pauseRangeText(p, lang)
            const n = pauseLength(p)
            return (
              <div key={`${p.startKey}:${p.endKey}`} style={s.pauseRow}>
                <AppIcon name="Calendar" size={15} strokeWidth={2} color="var(--bento-t3)" />
                <span style={s.pauseText}>{range}</span>
                <span style={s.pauseDays}>{M(n === 1 ? 'pauseDaysOne' : 'pauseDaysMany', { n })}</span>
                <button type="button" style={s.pauseRemove} onClick={() => removePause(p)} aria-label={M('pauseRemoveAria', { range })}>
                  <AppIcon name="X" size={14} strokeWidth={2.2} color="var(--bento-ink)" />
                </button>
              </div>
            )
          })}
          {addingPause && (
            <div style={s.pauseForm}>
              <div style={s.pauseFields}>
                <label style={s.pauseField}>
                  <span style={s.pauseFieldLabel}>{M('pauseFrom')}</span>
                  <input type="date" value={pauseStart} min={todayKey} onChange={e => { setPauseStart(e.target.value); if (!pauseEnd || pauseEnd < e.target.value) setPauseEnd(e.target.value) }} style={s.date} />
                </label>
                <label style={s.pauseField}>
                  <span style={s.pauseFieldLabel}>{M('pauseTo')}</span>
                  <input type="date" value={pauseEnd} min={pauseStart || todayKey} onChange={e => setPauseEnd(e.target.value)} style={s.date} />
                </label>
              </div>
              {(pauseStart || pauseEnd) && !pauseValid && <p style={s.pauseInvalid}>{M('pauseInvalid')}</p>}
              <div style={s.pauseActions}>
                <button type="button" style={s.pauseCancel} onClick={closePauseForm}>{M('pauseCancel')}</button>
                <button type="button" style={{ ...s.pauseConfirm, opacity: pauseValid ? 1 : 0.45 }} disabled={!pauseValid} onClick={addPause}>{M('pauseConfirm')}</button>
              </div>
            </div>
          )}
          {pauses.length > 0 && result?.status === 'ok' && noPauses?.status === 'ok' && (
            <p style={s.pauseEffect} aria-live="polite">
              {result.averageMinutes === noPauses.averageMinutes
                ? M('pauseEffectSame', { now: formatDailyMinutes(result.averageMinutes) })
                : M('pauseEffect', { now: formatDailyMinutes(result.averageMinutes), before: formatDailyMinutes(noPauses.averageMinutes) })}
            </p>
          )}
        </div>

        {error && <p style={s.error} role="alert">{M('saveError')}</p>}
      </div>

      <div style={s.footer}>
        {loaded && result?.status === 'ok' && (
          <p style={s.footSummary} aria-hidden="true">
            {M('footSummary', { min: formatDailyMinutes(result.averageMinutes), date: formatGoalDate(result.end, lang) })}
          </p>
        )}
        <button type="button" style={{ ...s.save, opacity: canSave ? 1 : 0.45, cursor: canSave ? 'pointer' : 'default' }} disabled={!canSave} onClick={handleSave}>
          {saving ? M('saving') : M(wiping ? 'saveWipe' : 'save')}
        </button>
      </div>
      {confirmWipe && (
        <ReiniciarLeituraSheet
          lang={lang}
          onClose={() => setConfirmWipe(false)}
          onRestart={extras => onRestartFromZero(extras, payload())}
          onDone={() => {}}
        />
      )}
    </div>
  )
}

const s = {
  paths: { display: 'flex', gap: 4, padding: 4, borderRadius: 16, background: 'var(--bento-line)', flexShrink: 0 },
  path: { flex: 1, minWidth: 0, minHeight: 42, padding: '6px 4px', borderRadius: 12, border: 'none', background: 'transparent', fontFamily: FONT, fontSize: 13, fontWeight: 800, color: 'var(--bento-t2)', cursor: 'pointer' },
  pathOn: { background: '#fff', color: 'var(--bento-ink)' },
  sentence: { fontFamily: FONT, fontSize: 17, fontWeight: 800, lineHeight: 1.75, letterSpacing: '-.4px', color: 'var(--bento-ink)', margin: '2px 2px 0' },
  chip: { display: 'inline', padding: '3px 9px', borderRadius: 10, border: 'none', background: 'var(--bento-mark)', fontFamily: FONT, fontSize: 17, fontWeight: 800, letterSpacing: '-.4px', color: 'var(--bento-now-text)', cursor: 'pointer' },
  perDayRow: { display: 'flex', alignItems: 'center', gap: 12 },
  perDayBtn: { width: 52, height: 52, flexShrink: 0, borderRadius: 17, border: 'none', background: 'var(--bento-line)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  perDayValue: { flex: 1, minWidth: 0, textAlign: 'center' },
  perDayBig: { fontFamily: FONT, fontSize: 30, fontWeight: 800, lineHeight: 1.05, letterSpacing: '-1px', color: 'var(--bento-ink)', margin: 0 },
  perDaySub: { fontFamily: FONT, fontSize: 11.5, fontWeight: 600, color: 'var(--bento-t3)', margin: '4px 0 0' },
  footSummary: { fontFamily: FONT, fontSize: 12, fontWeight: 700, lineHeight: 1.35, color: 'var(--bento-t2)', textAlign: 'center', margin: '0 0 8px' },
  screen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)' },
  header: { flex: 'none', display: 'flex', alignItems: 'center', gap: 12, padding: '20px 20px 0' },
  backBtn: { width: 44, height: 44, flexShrink: 0, borderRadius: 14, border: 'none', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  title: { flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 17, fontWeight: 800, letterSpacing: '-.5px', color: 'var(--bento-ink)', margin: 0 },
  body: { flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '14px 20px 16px', display: 'flex', flexDirection: 'column', gap: 12 },
  intro: { fontFamily: FONT, fontSize: 13, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t2)', margin: '0 2px' },
  note: { borderRadius: 18, background: 'var(--bento-line)', padding: '12px 16px' },
  noteTitle: { fontFamily: FONT, fontSize: 12.5, fontWeight: 700, lineHeight: 1.4, color: 'var(--bento-ink)', margin: 0 },
  noteText: { fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t2)', margin: '4px 0 0' },
  card: { borderRadius: 24, background: 'var(--bento-card)', padding: '18px 16px 16px', flexShrink: 0 },
  cardHead: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' },
  label: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '0 2px 12px' },
  headRight: { fontFamily: FONT, fontSize: 11, fontWeight: 700, color: 'var(--bento-t3)', margin: '0 2px 12px' },
  options: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 },
  option: { height: 48, borderRadius: 15, border: 'none', background: 'var(--bento-line)', fontFamily: FONT, fontSize: 14, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },
  dateRow: { display: 'block', marginTop: 8 },
  dateLabel: { display: 'block', fontFamily: FONT, fontSize: 10.5, fontWeight: 700, color: 'var(--bento-t3)', margin: '0 2px 5px' },
  dateInput: { width: '100%', height: 48, boxSizing: 'border-box', borderRadius: 15, border: '1.5px solid var(--bento-line)', background: '#fff', padding: '0 12px', fontFamily: FONT, fontSize: 15, fontWeight: 800, color: 'var(--bento-ink)', outline: 'none', WebkitAppearance: 'none', appearance: 'none' },
  optionOn: { background: 'var(--bento-ink)', color: '#fff' },
  customRow: { display: 'flex', gap: 8, marginTop: 8 },
  amount: { width: 84, height: 48, flexShrink: 0, boxSizing: 'border-box', borderRadius: 15, border: '1.5px solid var(--bento-line)', background: '#fff', padding: '0 12px', fontFamily: FONT, fontSize: 16, fontWeight: 800, color: 'var(--bento-ink)', textAlign: 'center', outline: 'none' },
  units: { flex: 1, minWidth: 0, display: 'flex', gap: 4, padding: 4, borderRadius: 15, background: 'var(--bento-line)' },
  unit: { flex: 1, minWidth: 0, borderRadius: 11, border: 'none', background: 'transparent', fontFamily: FONT, fontSize: 12.5, fontWeight: 700, color: 'var(--bento-t2)', cursor: 'pointer' },
  unitOn: { background: '#fff', color: 'var(--bento-ink)' },
  days: { display: 'flex', gap: 5 },
  day: { flex: 1, minWidth: 0, height: 44, borderRadius: 13, border: 'none', background: 'var(--bento-line)', padding: 0, fontFamily: FONT, fontSize: 11.5, fontWeight: 700, color: 'var(--bento-t3)', cursor: 'pointer' },
  dayOn: { background: 'var(--bento-accent)', color: 'var(--bento-ink)' },
  noteBtn: { marginTop: 10, height: 36, padding: '0 13px', borderRadius: 12, border: 'none', background: '#fff', display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: FONT, fontSize: 12, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },
  readLabel: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '14px 0 8px' },
  readChoice: { display: 'flex', gap: 4, padding: 4, borderRadius: 14, background: 'rgba(0,0,0,.05)', marginBottom: 6 },
  readOption: { flex: 1, minWidth: 0, height: 38, borderRadius: 11, border: 'none', background: 'transparent', fontFamily: FONT, fontSize: 13, fontWeight: 700, color: 'var(--bento-t2)', cursor: 'pointer' },
  readOptionOn: { background: '#fff', color: 'var(--bento-ink)' },
  pauseHead: { display: 'flex', alignItems: 'center', gap: 8, margin: '-4px 0 10px' },
  pauseLabel: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '0 0 0 2px' },
  optional: { height: 20, padding: '0 8px', borderRadius: 99, background: 'var(--bento-line)', display: 'inline-flex', alignItems: 'center', fontFamily: FONT, fontSize: 10.5, fontWeight: 700, color: 'var(--bento-t3)' },
  pausePlus: { width: 36, height: 36, flexShrink: 0, borderRadius: 12, border: 'none', background: 'var(--bento-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  pauseEffect: { fontFamily: FONT, fontSize: 12, fontWeight: 700, lineHeight: 1.45, color: 'var(--bento-ink)', margin: '4px 2px 0' },
  help: { fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)', margin: '0 2px 12px' },
  pauseRow: { display: 'flex', alignItems: 'center', gap: 9, height: 46, padding: '0 6px 0 12px', borderRadius: 14, background: 'var(--bento-line)', marginBottom: 8 },
  pauseText: { flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 13, fontWeight: 700, color: 'var(--bento-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  pauseDays: { flexShrink: 0, fontFamily: FONT, fontSize: 11.5, fontWeight: 600, color: 'var(--bento-t3)' },
  pauseRemove: { width: 34, height: 34, flexShrink: 0, borderRadius: 11, border: 'none', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  pauseForm: { borderRadius: 16, background: 'var(--bento-line)', padding: 10, marginBottom: 8 },
  pauseFields: { display: 'flex', gap: 8 },
  pauseField: { flex: 1, minWidth: 0, display: 'block' },
  pauseFieldLabel: { display: 'block', fontFamily: FONT, fontSize: 10.5, fontWeight: 700, color: 'var(--bento-t3)', margin: '0 2px 5px' },
  date: { width: '100%', height: 44, boxSizing: 'border-box', borderRadius: 12, border: 'none', background: '#fff', padding: '0 8px', fontFamily: FONT, fontSize: 13, fontWeight: 700, color: 'var(--bento-ink)', outline: 'none', WebkitAppearance: 'none', appearance: 'none' },
  pauseInvalid: { fontFamily: FONT, fontSize: 11.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-t2)', margin: '8px 2px 0' },
  pauseActions: { display: 'flex', gap: 8, marginTop: 10 },
  pauseCancel: { flex: 1, height: 42, borderRadius: 13, border: 'none', background: 'transparent', fontFamily: FONT, fontSize: 13, fontWeight: 700, color: 'var(--bento-t2)', cursor: 'pointer' },
  pauseConfirm: { flex: 1, height: 42, borderRadius: 13, border: 'none', background: 'var(--bento-ink)', fontFamily: FONT, fontSize: 13, fontWeight: 700, color: '#fff', cursor: 'pointer' },
  result: { borderRadius: 24, background: 'var(--bento-ink)', padding: '18px 18px 18px', flexShrink: 0 },
  resultLabel: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'rgba(255,255,255,.5)', margin: '0 0 10px' },
  big: { fontFamily: FONT, fontSize: 30, fontWeight: 800, lineHeight: 1.05, letterSpacing: '-1px', color: '#fff', margin: '0 0 8px' },
  bigSub: { fontSize: 13, fontWeight: 600, letterSpacing: 0, color: 'rgba(255,255,255,.6)' },
  resultLine: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.45, color: 'rgba(255,255,255,.65)', margin: 0 },
  resultDivider: { height: 1, background: 'rgba(255,255,255,.1)', margin: '13px 0' },
  finish: { fontFamily: FONT, fontSize: 15, fontWeight: 800, letterSpacing: '-.3px', color: '#fff', margin: '0 0 3px' },
  heavy: { fontFamily: FONT, fontSize: 12, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-accent)', margin: '10px 0 0' },
  resultMsg: { fontFamily: FONT, fontSize: 13.5, fontWeight: 600, lineHeight: 1.45, color: '#fff', margin: 0 },
  error: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-danger, #b3261e)', margin: '0 2px' },
  footer: { flex: 'none', padding: '10px 20px calc(16px + env(safe-area-inset-bottom, 0px))' },
  save: { width: '100%', height: 54, borderRadius: 18, border: 'none', background: 'var(--bento-accent)', fontFamily: FONT, fontSize: 14.5, fontWeight: 800, color: 'var(--bento-ink)' },
}
