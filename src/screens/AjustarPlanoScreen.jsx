// AjustarPlanoScreen.jsx — "Ajustar meu plano" (handoff-meu-plano-47,
// A1–A4, HANDOFF §12). Substitui AdjustPlanScreen.jsx (35c). Responde às
// mesmas perguntas — quais passos, quanto tempo, em que dias — e edita
// exatamente os mesmos campos (passo ligado/desligado, minutos, modo,
// dias de cada passo, as três opções do cronômetro), sem campo novo.
//
// Tudo o que a pessoa mexe fica num RASCUNHO em memória (App.jsx guarda
// o rascunho, pra ele sobreviver à ida e volta a 35i/35j/lembrete); o
// cartão preto, os resumos e o rodapé são derivados dele a cada toque;
// nada é gravado antes de "Salvar plano" (onSave grava pelas mesmas
// funções que 35c já usava). Voltar com mudanças pede "Sair sem salvar?".
// Um passo aberto por vez (A2/A3); A4 é a folha do cronômetro, desenhada
// aqui mesmo (mexe no mesmo rascunho; "1 mudança · cronômetro").
// Cálculo em src/meuPlano/ajustarMath.js (puro, testado).
import { useEffect, useMemo, useRef, useState } from 'react'
import AppIcon from '../icons/AppIcon'
import { t } from '../i18n'
import { getStepDays } from '../routine/stepDaysStore'
import { getPrayerMethod } from '../prayer/prayerMethodStore'
import { getReflectionMethod } from '../reflection/reflectionMethodStore'
import { getReadingClockPrefs } from '../reading/readingClockPrefsStore'
import { getMyReminderSchedule } from '../notifications/pushStore'
import { computeProjection, formatYearsMonths } from '../plan/readingProjection'
import { getReadingGoal } from '../plan/readingGoalStore'
import { activeGoal, computeGoal, goalMonthLabel, formatGoalDate, parseGoalDateKey } from '../plan/readingGoalMath'
import { planPace } from '../plan/readingTimes'
import { WEEKDAY_ABBR3 } from '../routine/weeklyDaysMath'
import { loadActiveStudy } from '../meuPlano/activeStudy'
import WeekdayChipRow from '../components/WeekdayChipRow'
import FolhaInferior from '../components/FolhaInferior'
import { chaptersPerSession } from '../reading/readingPaceMath'
import { BIBLE_TOTAL_WORDS, WORDS_PER_MINUTE } from '../data/bibleBlocks'
import { totalBibleChapters } from '../plan/readingProjection'
import { reminderLine } from '../meuPlano/seuPlanoMath'
import { stepName } from '../meuPlano/meuPlanoMath'
import {
  buildPlan, weekMinutes, daysWithSomethingCount, barHeight, stepSummary, clockSummary, canDisable, lastBibleStepMessage,
  withEnabled, withMinutes, withMethod, withDayToggled, withClock, diffPlans, changesLine, reconcileDraft, weekFooter,
  chaptersApprox, stageMinutes, perWeekLabel, MIN_MINUTES, MAX_MINUTES, MINUTES_STEP, maxMinutesFor,
} from '../meuPlano/ajustarMath'
import { STEP_KEYS } from '../routine/stepDaysMath'
import { daysWithSomething } from '../meuPlano/seuPlanoMath'
import { bookNameFor } from '../utils/progress'
import LeituraEmGrupo from '../components/LeituraEmGrupo'

const FONT = 'var(--font-bento)'
const AVG_WORDS_PER_CHAPTER = BIBLE_TOTAL_WORDS / totalBibleChapters()

export default function AjustarPlanoScreen({ onOpenProfile, session, completedSet, stepMinutes, draftState, onDraftChange, onClearDraft, onSave, onChooseGroupReading, onBack, onNavigate, initialOpenStep = null, scrollToDays = false }) {
  const { lang, plan, routineModules, activeStudyId, currentBlock, hasNoPlan } = session
  const P = (k, vars) => t(`planoTx.${k}`, vars, lang)
  const [saved, setSaved] = useState(null)
  const [activeStudy, setActiveStudy] = useState(null)
  const [reminder, setReminder] = useState(null)
  const [openKey, setOpenKey] = useState(initialOpenStep)
  const [warningKey, setWarningKey] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [leaveAsk, setLeaveAsk] = useState(false)
  const [clockOpen, setClockOpen] = useState(false)
  // A meta de leitura, se ainda vale: os minutos da Leitura vêm dela.
  const [goal, setGoal] = useState(null)
  // A carga do salvo pode falhar (sem rede): sem isto a tela ficava no
  // esqueleto para sempre, sem aviso nem como tentar de novo.
  const [loadError, setLoadError] = useState(false)
  const [loadTry, setLoadTry] = useState(0)
  const clockRowRef = useRef(null)
  const bodyRef = useRef(null)
  const rowRefs = useRef({})
  const daysRefs = useRef({})
  const pendingScrollRef = useRef(initialOpenStep ? { key: initialOpenStep, days: scrollToDays } : null)

  // Carrega o salvo e monta (ou reconcilia) o rascunho — ver reconcileDraft.
  useEffect(() => {
    let alive = true
    // O lembrete vem à parte: depende do service worker e nunca pode
    // segurar o rascunho (sem push, a promessa pode nem resolver).
    setLoadError(false)
    getMyReminderSchedule().then(r => { if (alive) setReminder(r) }).catch(() => {})
    Promise.all([getStepDays(), getReadingClockPrefs().catch(() => ({})), loadActiveStudy(activeStudyId, lang).catch(() => null), getReadingGoal().catch(() => null)])
      .then(([stepDays, clockPrefs, study, savedGoal]) => {
        if (!alive) return
        const g = hasNoPlan ? null : activeGoal(savedGoal)
        setGoal(g)
        const fresh = buildPlan({ routineModules, stepMinutes, plan, prayerMethod: getPrayerMethod(), reflectionMethod: getReflectionMethod(), stepDays, clockPrefs, readingByGoal: !!g })
        setSaved(fresh)
        setActiveStudy(study)
        const d = draftState?.draft ? reconcileDraft(draftState.draft, draftState.saved, fresh) : fresh
        onDraftChange?.({ saved: fresh, draft: d })
        // "Mudar meus dias" (P6): abre a Leitura; desligada, o primeiro
        // passo ligado (HANDOFF §12.4).
        if (initialOpenStep) {
          const target = d.enabled[initialOpenStep] ? initialOpenStep : STEP_KEYS.find(k => d.enabled[k]) ?? null
          setOpenKey(target)
          pendingScrollRef.current = target ? { key: target, days: scrollToDays } : null
        }
      })
      .catch(err => { console.error('[ajustar] carregar', err); if (alive) setLoadError(true) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadTry])

  const draft = draftState?.draft ?? null
  const hasActiveStudy = !!activeStudy
  const changes = useMemo(() => (saved && draft ? diffPlans(saved, draft, lang) : []), [saved, draft, lang])
  // Lendo com o grupo, a data é a do grupo: mudar os dias da semana refaz na
  // hora o tempo de cada leitura (groupPlanMath.js), que aqui não se escolhe.
  const groupGoal = session.groupPlanGoal ?? null
  // A leitura entra na semana pela MÉDIA de um dia comum, o mesmo número de
  // Meu plano e Seu plano; o tempo escolhido no cartão é o máximo, e o texto
  // do passo aberto explica os dois.
  const readingPace = useMemo(
    () => (draft?.enabled.reading && !hasNoPlan ? planPace({ cap: draft.minutes.reading, goal, completedSet, books: session.planBooks ?? null, groupGoal, weeklyDays: draft.stepDays.reading, readingDoneToday: session.readingDoneToday }) : null),
    [draft?.enabled.reading, draft?.minutes.reading, draft?.stepDays.reading, groupGoal, session.readingDoneToday, hasNoPlan, goal, completedSet, session.planBooks, session.readingWpm],
  )
  const mins = useMemo(
    () => (draft ? weekMinutes(draft, hasActiveStudy, readingPace?.average ?? null) : null),
    [draft, hasActiveStudy, readingPace],
  )
  const proj = draft && draft.enabled.reading && !hasNoPlan
    ? computeProjection({ completedSet, readingMinutesPerDay: draft.minutes.reading, weeklyDays: draft.stepDays.reading, lang, books: session.planBooks, start: session.planStart, readingDoneToday: session.readingDoneToday, groupGoal })
    : null
  // Os minutos que o cartão de cada passo mostra.
  const shownMinutes = key => (key === 'reading' && groupGoal && readingPace ? readingPace.average : draft.minutes[key])
  // Com meta de leitura, a data do rodapé é a da meta.
  const finishLabel = (goal && !groupGoal && draft?.enabled.reading ? goalMonthLabel(goal, lang) : null) ?? proj?.finishDateLabel ?? null
  const readingPassage = !hasNoPlan && currentBlock?.book && currentBlock?.chapter ? `${bookNameFor(currentBlock.book, lang)} ${currentBlock.chapter}` : ''
  const summaryCtx = { readingPassage, study: activeStudy ? { title: activeStudy.title, dayN: activeStudy.dayN, dayTotal: activeStudy.dayTotal } : null }

  function update(next) { onDraftChange?.({ saved, draft: next }) }

  function toggleStep(key, on) {
    if (!draft) return
    if (!on && !canDisable(draft, key)) { setWarningKey(key); setOpenKey(key); return }
    setWarningKey(null)
    const next = withEnabled(draft, key, on)
    update(next)
    if (!on && openKey === key) setOpenKey(null)
  }

  function toggleOpen(key) {
    if (!draft?.enabled[key]) return
    const opening = openKey !== key
    setOpenKey(opening ? key : null)
    if (opening) pendingScrollRef.current = { key, days: false }
  }

  // Ao abrir, a tela rola pro topo do cartão ficar visível (ou até "EM
  // QUE DIAS", vindo de "Mudar meus dias"). Sem animação forçada: o
  // navegador respeita prefers-reduced-motion com behavior 'auto'.
  useEffect(() => {
    const p = pendingScrollRef.current
    if (!p || openKey !== p.key) return
    pendingScrollRef.current = null
    const el = p.days ? daysRefs.current[p.key] : rowRefs.current[p.key]
    el?.scrollIntoView({ block: p.days ? 'center' : 'start', behavior: 'auto' })
  }, [openKey, draft])

  function setMinutes(key, delta) {
    if (!draft) return
    update(withMinutes(draft, key, draft.minutes[key] + delta))
  }
  function setDays(key, days) {
    if (!draft) return
    // Desmarcar o último dia desliga o passo e fecha (HANDOFF §12.3).
    const idx = days.findIndex((v, i) => v !== draft.stepDays[key][i])
    if (idx < 0) return
    // ...mas só se o switch deixaria: o último dia da Leitura com o Estudo
    // desligado (ou vice-versa) não pode tirar os dois do plano.
    const emptying = draft.stepDays[key][idx] && draft.stepDays[key].filter(Boolean).length === 1
    if (emptying && !canDisable(draft, key)) { setWarningKey(key); return }
    setWarningKey(null)
    const r = withDayToggled(draft, key, idx)
    // Com meta de leitura, mudar os dias recalcula os minutos: a data da
    // meta fica, o que muda é quanto se lê em cada dia.
    if (key === 'reading' && goal && !r.disabled) {
      const calc = computeGoal({ end: parseGoalDateKey(goal.endKey), weeklyDays: r.plan.stepDays.reading, completedSet, books: session.planBooks ?? null, pauses: goal.pauses })
      if (calc.status === 'ok') r.plan = { ...r.plan, minutes: { ...r.plan.minutes, reading: calc.minutes } }
    }
    update(r.plan)
    if (r.disabled) setOpenKey(null)
  }

  // Texto de apoio de QUANTO TEMPO (HANDOFF §12.3).
  function timeHint(key) {
    if (key === 'prayer') return draft.prayerMethod === 'acts' ? stageMinutes(draft.minutes.prayer, lang) : null
    if (key === 'reading') {
      // Montando pelo ritmo da pessoa, quantos capítulos dão nesse tempo.
      if (session.readingWpm > 0 && session.readingWpm !== WORDS_PER_MINUTE) return chaptersApprox(chaptersPerSession(session.readingWpm, draft.minutes.reading, AVG_WORDS_PER_CHAPTER), lang)
      // O número ao lado é o TETO: a leitura fecha no fim do capítulo, então
      // um dia comum dá um pouco menos — e é a média que as outras telas mostram.
      return readingPace && readingPace.average < draft.minutes.reading ? P('ajReadingAvg', { avg: readingPace.average }) : null
    }
    if (key === 'reflection') return draft.reflectionMethod === 'questions' ? P('ajQuestionsHint') : null
    return null
  }

  async function save() {
    if (!saved || !draft || changes.length === 0 || saving) return
    setSaving(true); setSaveError(false)
    try {
      await onSave?.(saved, draft)
      onClearDraft?.()
      onBack?.()
    } catch (err) {
      console.error('[ajustar] salvar', err)
      setSaveError(true)
      setSaving(false)
    }
  }

  function back() {
    if (clockOpen) { setClockOpen(false); return }
    if (changes.length > 0) { setLeaveAsk(true); return }
    onClearDraft?.()
    onBack?.()
  }
  function discard() { setLeaveAsk(false); onClearDraft?.(); onBack?.() }

  const abbr = WEEKDAY_ABBR3[lang] ?? WEEKDAY_ABBR3.pt

  return (
    <div style={s.screen}>
      <div style={s.header}>
        <button style={s.backBtn} onClick={back} aria-label={t('a11y.goBack', undefined, lang)} data-voltar="">
          <AppIcon name="ChevronLeft" size={16} strokeWidth={2} color="var(--bento-ink)" />
        </button>
        <p style={s.title}>{P('ajTitle')}</p>
      </div>

      <div ref={bodyRef} style={s.body}>
        {!draft && loadError ? (
          <div style={s.loadError} role="alert">
            <p style={s.loadErrorTitle}>{t('hojeTx.errorTitle', undefined, lang)}</p>
            <p style={s.loadErrorLine}>{t('hojeTx.errorLine', undefined, lang)}</p>
            <button type="button" style={s.loadErrorBtn} onClick={() => setLoadTry(n => n + 1)}>{t('hojeTx.btnRetry', undefined, lang)}</button>
          </div>
        ) : !draft ? (
          <>
            <div className="rb-context-skeleton" style={{ ...s.skeleton, height: 210, borderRadius: 26 }} />
            {[0, 1, 2, 3].map(i => <div key={i} className="rb-context-skeleton" style={{ ...s.skeleton, height: 70 }} />)}
          </>
        ) : (
          <>
            <div style={s.weekCard} aria-label={P('ajWeekAria', { text: daysWithSomething(daysWithSomethingCount(draft), lang) })}>
              <div style={s.weekHead}>
                <p style={s.weekLabel}>{P('ajWeekLabel')}</p>
                <p style={s.weekCount}>{daysWithSomething(daysWithSomethingCount(draft), lang)}</p>
              </div>
              <div style={s.cols}>
                {mins.map((m, i) => (
                  <div key={i} style={s.col}>
                    <span style={{ ...s.colMin, color: m > 0 ? '#fff' : 'rgba(255,255,255,.3)' }}>{m > 0 ? m : '—'}</span>
                    {m > 0
                      ? <span style={{ ...s.barFill, height: barHeight(m) }} />
                      : <span style={s.barEmpty} />}
                    <span style={s.colAbbr}>{abbr[i]}</span>
                  </div>
                ))}
              </div>
              <p style={s.weekFooter}>{weekFooter(draft, hasActiveStudy, finishLabel, lang, { customPlan: Array.isArray(session.planBooks), readingAverage: readingPace?.average ?? null })}</p>
            </div>

            {/* Sozinho ou com o grupo (meta de leitura do grupo, 0117). */}
            {!hasNoPlan && (
              <LeituraEmGrupo
                lang={lang} groupReading={session.groupReading} schedule={session.groupSchedule} groupProgress={session.groupGoalProgress}
                completedSet={completedSet} weeklyDays={draft.stepDays.reading} readingDoneToday={session.readingDoneToday}
                maxMinutes={MAX_MINUTES} onChoose={onChooseGroupReading}
              />
            )}

            <p style={s.sectionLabel}>{P('ajStepsLabel')}</p>

            {STEP_KEYS.map(key => {
              const on = draft.enabled[key]
              const open = on && openKey === key
              const name = stepName(key, lang)
              const summary = stepSummary(key, draft, summaryCtx, lang)
              return (
                <div key={key} ref={el => { rowRefs.current[key] = el }} style={{ ...s.row, ...(open ? s.rowOpen : {}) }}>
                  <div
                    style={s.rowHead} role="button" tabIndex={on ? 0 : -1} aria-expanded={on ? open : undefined}
                    aria-label={on ? P('ajRowAriaOn', { name, n: shownMinutes(key), state: P(open ? 'ajRowOpen' : 'ajRowClosed') }) : P('ajRowAriaOff', { name })}
                    onClick={() => toggleOpen(key)}
                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleOpen(key) } }}
                  >
                    <span style={s.minBox}>
                      {on ? <><span style={s.minNum}>{shownMinutes(key)}</span><span style={s.minUnit}>min</span></> : <span style={s.minDash}>—</span>}
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ ...s.rowName, fontWeight: open ? 800 : 700, color: 'var(--bento-ink)' }}>{name}</span>
                      <span style={{ ...s.rowSummary, color: 'var(--bento-t3)' }}>{summary}</span>
                    </span>
                    {on && <AppIcon name={open ? 'ChevronUp' : 'ChevronDown'} size={14} strokeWidth={2} color="var(--bento-t3)" />}
                    <button
                      type="button" role="switch" aria-checked={on} aria-label={`${name}: ${P(on ? 'ajSwitchOn' : 'ajSwitchOff')}`}
                      style={{ ...s.switch, background: on ? 'var(--bento-ink)' : 'var(--bento-t6)', justifyContent: on ? 'flex-end' : 'flex-start' }}
                      onClick={e => { e.stopPropagation(); toggleStep(key, !on) }}
                    >
                      <span style={{ ...s.thumb, background: on ? 'var(--bento-accent)' : '#fff' }} />
                    </button>
                  </div>
                  {warningKey === key && (
                    <p style={s.warning}>{lastBibleStepMessage(lang)}</p>
                  )}
                  {open && (key === 'prayer' || key === 'reflection') && (
                    <div style={s.section}>
                      <p style={s.sectionTitle}>{P('ajHow')}</p>
                      <div style={s.modeRow} role="radiogroup" aria-label={P('ajHow')}>
                        {(key === 'prayer'
                          ? [['acts', 'ACTS', P('ajActsSub')], ['free', P('ajFreeCap'), P('ajFreeTimer')]]
                          : [['questions', P('ajQuestionsCap'), P('ajQuestionsSub')], ['free', P('ajFreeCap'), P('ajFreeBlank')]]
                        ).map(([id, title, sub]) => {
                          const active = (key === 'prayer' ? draft.prayerMethod : draft.reflectionMethod) === id
                          return (
                            <button key={id} type="button" role="radio" aria-checked={active} style={{ ...s.modeBtn, ...(active ? s.modeBtnOn : {}) }} onClick={() => update(withMethod(draft, key, id))}>
                              <span style={{ ...s.modeTitle, color: active ? '#fff' : 'var(--bento-ink)' }}>{title}</span>
                              <span style={{ ...s.modeSub, color: active ? 'rgba(255,255,255,.55)' : 'var(--bento-t3)' }}>{sub}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
                  {open && !(key === 'study' && !activeStudy) && (
                    <div style={s.section}>
                      <p style={s.sectionTitle}>{P('ajHowLong')}</p>
                      {key === 'reading' && (goal || groupGoal) ? (
                        <div style={s.timeRow}>
                          <span style={s.timeHint}>
                            {groupGoal ? t('groupGoal.timeHint', undefined, lang) : P('ajGoalHint')}
                            {readingPace && readingPace.longest > readingPace.average ? ` ${P('ajGoalLongest', { max: readingPace.longest })}` : ''}
                          </span>
                          <span style={s.stepValue}><span style={s.stepNum}>{readingPace?.average ?? draft.minutes.reading}</span><span style={s.stepUnit}> {P('ajMinAvg')}</span></span>
                        </div>
                      ) : (
                      <div style={s.timeRow}>
                        <span style={s.timeHint}>{timeHint(key) ?? ''}</span>
                        <div style={s.stepper}>
                          <button type="button" aria-label={P('ajMinus5')} style={{ ...s.stepMinus, opacity: draft.minutes[key] <= MIN_MINUTES ? 0.4 : 1 }} disabled={draft.minutes[key] <= MIN_MINUTES} onClick={() => setMinutes(key, -MINUTES_STEP)}>
                            <AppIcon name="Minus" size={16} strokeWidth={2.4} color="var(--bento-ink)" />
                          </button>
                          <span style={s.stepValue}><span style={s.stepNum}>{draft.minutes[key]}</span><span style={s.stepUnit}> min</span></span>
                          <button type="button" aria-label={P('ajPlus5')} style={{ ...s.stepPlus, opacity: draft.minutes[key] >= maxMinutesFor(key) ? 0.4 : 1 }} disabled={draft.minutes[key] >= maxMinutesFor(key)} onClick={() => setMinutes(key, MINUTES_STEP)}>
                            <AppIcon name="Plus" size={16} strokeWidth={2.4} color="var(--bento-accent)" />
                          </button>
                        </div>
                      </div>
                      )}
                      {/* A previsão de término, refeita a cada toque no tempo
                          ou nos dias (pedido dela, 2026-12-20). */}
                      {key === 'reading' && proj?.byGroup && (
                        <div style={s.forecast} data-previsao="do-grupo">
                          <span style={s.forecastLabel}>{t('groupGoal.finishLabel', undefined, lang)}</span>
                          <span style={s.forecastValue}>{proj.finishDayLabel}</span>
                          <span style={s.forecastSub}>{t('groupGoal.finishSub', undefined, lang)}</span>
                        </div>
                      )}
                      {key === 'reading' && !proj?.byGroup && proj?.finishDateLabel && proj.chaptersRemaining > 0 && (
                        <div style={s.forecast} aria-live="polite">
                          <span style={s.forecastLabel}>{P(session.planBooks ? 'ajForecastLabelBooks' : 'ajForecastLabel')}</span>
                          <span style={s.forecastValue}>{formatYearsMonths(proj.monthsRemaining, lang)}</span>
                          <span style={s.forecastSub}>{P('ajForecastDate', { date: proj.finishDateLabel })}</span>
                        </div>
                      )}
                    </div>
                  )}
                  {open && !(key === 'study' && !activeStudy) && (
                    <div style={s.section} ref={el => { daysRefs.current[key] = el }}>
                      <div style={s.sectionHead}>
                        <p style={{ ...s.sectionTitle, margin: 0 }}>{P('ajWhichDays')}</p>
                        <span style={s.sectionValue}>{perWeekLabel(draft.stepDays[key], lang)}</span>
                      </div>
                      <WeekdayChipRow days={draft.stepDays[key]} onChange={days => setDays(key, days)} lang={lang} tone="ajustar" />
                      {key === 'reading' && <p style={s.daysNote}>{P('ajOtherDaysStudy')}</p>}
                    </div>
                  )}
                  {open && (key === 'reading' || key === 'study') && (
                    <button type="button" style={{ ...s.shortcut, ...(key === 'study' && !activeStudy ? { marginTop: 14 } : {}), }} onClick={() => onNavigate?.(key === 'reading' ? 'readingOrganize' : 'studyOrganize')}>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={s.shortcutTitle}>{P(key === 'reading' ? 'organizeReading' : 'ajOrganizeStudy')}</span>
                        <span style={s.shortcutSub}>{P(key === 'reading' ? 'organizeReadingSub' : 'ajOrganizeStudySub')}</span>
                      </span>
                      <AppIcon name="ChevronRight" size={14} strokeWidth={2} color="var(--bento-t5)" />
                    </button>
                  )}
                </div>
              )
            })}

            <div style={s.list}>
              <button ref={clockRowRef} type="button" style={{ ...s.listRow, borderBottom: '1px solid var(--bento-line)' }} onClick={() => setClockOpen(true)} aria-haspopup="dialog" aria-expanded={clockOpen}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={s.listTitle}>{P('ajClockTitle')}</span>
                  <span style={s.listSub}>{clockSummary(draft.clock, lang)}</span>
                </span>
                <AppIcon name="ChevronRight" size={14} strokeWidth={2} color="var(--bento-t5)" />
              </button>
              <button type="button" style={s.listRow} onClick={() => onOpenProfile?.()}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={s.listTitle}>{P('dailyReminder')}</span>
                  <span style={s.listSub}>{reminderLine(reminder, lang) ?? t('routine.dailyReminderOff', undefined, lang)}</span>
                </span>
                <AppIcon name="ChevronRight" size={14} strokeWidth={2} color="var(--bento-t5)" />
              </button>
            </div>
          </>
        )}
      </div>

      <div style={s.footer}>
        {saveError && <p style={s.saveError}>{P('ajSaveError')}</p>}
        {changes.length > 0 && !saveError && <p style={s.changesLine}>{changesLine(changes, lang)}</p>}
        {changes.length === 0
          ? <button type="button" style={s.saveOff} disabled>{P('ajNothingToSave')}</button>
          : <button type="button" style={{ ...s.saveOn, opacity: saving ? 0.7 : 1 }} onClick={save} disabled={saving}>{saving ? P('ajSaving') : P('ajSavePlan')}</button>}
      </div>

      {clockOpen && draft && (
        <ClockSheet
          lang={lang}
          clock={draft.clock}
          onToggle={key => update(withClock(draft, key, !draft.clock[key]))}
          onClose={() => { setClockOpen(false); clockRowRef.current?.focus?.() }}
        />
      )}

      {leaveAsk && (
        <div className="folha-veu" style={s.veil} onClick={() => setLeaveAsk(false)}>
          <div className="folha-painel" style={s.dialog} role="dialog" aria-modal="true" aria-label={P('ajLeaveTitle')} onClick={e => e.stopPropagation()}>
            <p style={s.dialogTitle}>{P('ajLeaveTitle')}</p>
            <div style={s.dialogRow}>
              <button type="button" style={s.dialogSecondary} onClick={discard}>{P('ajDiscard')}</button>
              <button type="button" style={s.dialogPrimary} onClick={() => { setLeaveAsk(false); save() }}>{P('ajSave')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// A4 — folha do cronômetro (HANDOFF §12.5). Os três interruptores de 35c,
// com os mesmos textos (routine.*) e os mesmos efeitos em 35f/35g; aqui
// mexem só no rascunho. Fecha por "Pronto", toque no véu, arrastar para
// baixo, Esc ou o voltar da tela (back() de quem a abriu). Prende o foco:
// Tab circula só dentro da folha; ao fechar, o foco volta à linha
// "Cronômetro".
const CLOCK_ROWS = [
  { key: 'showOnReading', title: 'routine.showOnReadingTitle', sub: 'routine.showOnReadingSub' },
  { key: 'warnAtZero', title: 'routine.warnAtZeroTitle', sub: 'routine.warnAtZeroSub' },
  { key: 'askToContinue', title: 'routine.askContinueTitle', sub: 'routine.askContinueSub' },
]

function ClockSheet({ lang, clock, onToggle, onClose }) {
  return (
    <FolhaInferior onClose={onClose} labelledBy="ajustar-cronometro-titulo">
      <p id="ajustar-cronometro-titulo" style={s.sheetTitle}>{t('planoTx.ajClockTitle', undefined, lang)}</p>
      <p style={s.sheetSub}>{t('planoTx.ajClockSub', undefined, lang)}</p>
      {CLOCK_ROWS.map((row, i) => {
        const on = !!clock[row.key]
        const title = t(row.title, undefined, lang)
        return (
          <div key={row.key} style={{ ...s.sheetRow, borderTop: i > 0 ? '1px solid var(--bento-line)' : 'none' }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={s.sheetRowTitle}>{title}</span>
              <span style={s.sheetRowSub}>{t(row.sub, undefined, lang)}</span>
            </span>
            <button
              type="button" role="switch" aria-checked={on} aria-label={`${title}: ${t(on ? 'planoTx.ajSwitchOn' : 'planoTx.ajSwitchOff', undefined, lang)}`}
              onClick={() => onToggle(row.key)}
              style={{ ...s.switch, background: on ? 'var(--bento-ink)' : 'var(--bento-t6)', justifyContent: on ? 'flex-end' : 'flex-start' }}
            >
              <span style={{ ...s.thumb, background: on ? 'var(--bento-accent)' : '#fff' }} />
            </button>
          </div>
        )
      })}
      <button type="button" style={s.sheetDone} onClick={onClose}>{t('planoTx.ajDone', undefined, lang)}</button>
    </FolhaInferior>
  )
}

const s = {
  screen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)', position: 'relative' },
  header: { flex: 'none', display: 'flex', alignItems: 'center', gap: 12, padding: '20px 20px 0' },
  backBtn: { width: 44, height: 44, flexShrink: 0, borderRadius: 14, border: 'none', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  title: { flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 17, fontWeight: 800, letterSpacing: '-.5px', color: 'var(--bento-ink)', margin: 0 },
  body: { flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '16px 20px 20px', display: 'flex', flexDirection: 'column', gap: 10 },
  skeleton: { borderRadius: 22, background: 'var(--bento-line)', flexShrink: 0 },
  loadError: { borderRadius: 22, background: '#fff', padding: '20px 18px', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6, flexShrink: 0 },
  loadErrorTitle: { fontFamily: FONT, fontSize: 15, fontWeight: 800, color: 'var(--bento-ink)', margin: 0 },
  loadErrorLine: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t3)', margin: 0 },
  loadErrorBtn: { marginTop: 8, height: 40, padding: '0 16px', borderRadius: 12, border: 'none', background: 'var(--bento-ink)', color: '#fff', fontFamily: FONT, fontSize: 13, fontWeight: 700, cursor: 'pointer' },
  weekCard: { borderRadius: 26, background: 'var(--bento-ink)', padding: '18px 18px 16px', flexShrink: 0 },
  weekHead: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 16 },
  weekLabel: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'rgba(255,255,255,.45)', margin: 0 },
  weekCount: { fontFamily: FONT, fontSize: 11, fontWeight: 700, color: 'var(--bento-accent)', margin: 0 },
  cols: { display: 'flex', gap: 6, alignItems: 'flex-end' },
  col: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 7 },
  colMin: { fontFamily: FONT, fontSize: 12, fontWeight: 800, lineHeight: 1 },
  barFill: { width: '100%', borderRadius: 9, background: 'var(--bento-accent)' },
  barEmpty: { width: '100%', height: 6, borderRadius: 99, boxShadow: 'inset 0 0 0 1.5px rgba(255,255,255,.2)' },
  colAbbr: { fontFamily: FONT, fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,.5)' },
  weekFooter: { fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.4, color: 'rgba(255,255,255,.6)', margin: '16px 0 0' },
  sectionLabel: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '6px 2px -2px' },
  row: { borderRadius: 22, background: '#fff', padding: '13px 14px', flexShrink: 0 },
  rowOpen: { borderRadius: 24, boxShadow: 'inset 0 0 0 2px var(--bento-ink)', padding: '13px 14px 14px' },
  rowHead: { display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', minHeight: 44 },
  minBox: { width: 44, height: 44, borderRadius: 14, background: 'var(--bento-line)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, flexShrink: 0 },
  minNum: { fontFamily: FONT, fontSize: 15, fontWeight: 800, letterSpacing: '-0.4px', lineHeight: 1, color: 'var(--bento-ink)' },
  minUnit: { fontFamily: FONT, fontSize: 8.5, fontWeight: 700, lineHeight: 1, color: 'var(--bento-t3)' },
  minDash: { fontFamily: FONT, fontSize: 15, fontWeight: 800, color: 'var(--bento-t3)' },
  rowName: { display: 'block', fontFamily: FONT, fontSize: 14.5, letterSpacing: '-0.2px' },
  rowSummary: { display: 'block', fontFamily: FONT, fontSize: 11.5, fontWeight: 500, lineHeight: 1.25, marginTop: 3 },
  switch: { width: 46, height: 28, borderRadius: 99, border: 'none', padding: 3, display: 'flex', alignItems: 'center', flexShrink: 0, cursor: 'pointer', boxSizing: 'border-box' },
  thumb: { width: 22, height: 22, borderRadius: '50%', display: 'block' },
  section: { borderTop: '1px solid var(--bento-line)', paddingTop: 14, marginTop: 14 },
  sectionTitle: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '0 0 9px' },
  sectionHead: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 9 },
  sectionValue: { fontFamily: FONT, fontSize: 11, fontWeight: 700, color: 'var(--bento-t3)' },
  modeRow: { display: 'flex', gap: 8 },
  modeBtn: { flex: 1, minWidth: 0, borderRadius: 14, border: 'none', background: 'var(--bento-line)', padding: '10px 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, cursor: 'pointer', minHeight: 44 },
  modeBtnOn: { background: 'var(--bento-ink)' },
  modeTitle: { fontFamily: FONT, fontSize: 13, fontWeight: 800 },
  modeSub: { fontFamily: FONT, fontSize: 10.5, fontWeight: 500 },
  timeRow: { display: 'flex', alignItems: 'center', gap: 12 },
  timeHint: { flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.35, color: 'var(--bento-t3)' },
  stepper: { display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 },
  stepMinus: { width: 40, height: 40, borderRadius: 13, border: 'none', background: 'var(--bento-line)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 },
  stepPlus: { width: 40, height: 40, borderRadius: 13, border: 'none', background: 'var(--bento-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 },
  stepValue: { minWidth: 54, textAlign: 'center', whiteSpace: 'nowrap' },
  stepNum: { fontFamily: FONT, fontSize: 22, fontWeight: 800, letterSpacing: '-0.8px', color: 'var(--bento-ink)' },
  stepUnit: { fontFamily: FONT, fontSize: 12, fontWeight: 600, color: 'var(--bento-t3)' },
  forecast: { display: 'flex', flexDirection: 'column', gap: 2, marginTop: 12, padding: '12px 14px', borderRadius: 16, background: 'var(--bento-ink)' },
  forecastLabel: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'rgba(255,255,255,.5)' },
  forecastValue: { fontFamily: FONT, fontSize: 20, fontWeight: 800, letterSpacing: '-.5px', color: '#fff' },
  forecastSub: { fontFamily: FONT, fontSize: 12, fontWeight: 500, color: 'rgba(255,255,255,.65)' },
  daysNote: { fontFamily: FONT, fontSize: 11.5, fontWeight: 500, color: 'var(--bento-t3)', margin: '9px 0 0' },
  shortcut: { width: '100%', display: 'flex', alignItems: 'center', gap: 10, height: 52, border: 'none', borderTop: '1px solid var(--bento-line)', background: 'none', padding: '4px 0 0', marginTop: 14, textAlign: 'left', cursor: 'pointer' },
  shortcutTitle: { display: 'block', fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: 'var(--bento-ink)' },
  shortcutSub: { display: 'block', fontFamily: FONT, fontSize: 11, fontWeight: 500, color: 'var(--bento-t3)', marginTop: 2 },
  warning: { margin: '12px 0 0', borderRadius: 12, background: 'var(--bento-sand)', padding: '10px 12px', fontFamily: FONT, fontSize: 12, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-sand-ink-strong)' },
  list: { borderRadius: 24, background: 'var(--bento-card)', padding: '6px 18px', marginTop: 2, flexShrink: 0 },
  listRow: { width: '100%', height: 56, display: 'flex', alignItems: 'center', gap: 10, border: 'none', background: 'none', padding: 0, textAlign: 'left', cursor: 'pointer' },
  listTitle: { display: 'block', fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: 'var(--bento-ink)' },
  listSub: { display: 'block', fontFamily: FONT, fontSize: 11, fontWeight: 500, color: 'var(--bento-t3)', marginTop: 2 },
  footer: { flex: 'none', background: 'var(--bento-bg)', borderTop: '1px solid rgba(0,0,0,.06)', padding: '12px 20px calc(22px + var(--safe-bottom))' },
  changesLine: { fontFamily: FONT, fontSize: 11.5, fontWeight: 600, color: 'var(--bento-t2)', textAlign: 'center', margin: '0 0 9px' },
  saveError: { fontFamily: FONT, fontSize: 11.5, fontWeight: 600, color: 'var(--bento-destructive)', textAlign: 'center', margin: '0 0 9px' },
  saveOff: { width: '100%', height: 54, borderRadius: 18, border: 'none', background: 'var(--medalha-glifo-apagado)', fontFamily: FONT, fontSize: 14.5, fontWeight: 800, color: 'var(--bento-t4)' },
  saveOn: { width: '100%', height: 54, borderRadius: 18, border: 'none', background: 'var(--bento-accent)', fontFamily: FONT, fontSize: 14.5, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' },
  veil: { position: 'absolute', inset: 0, background: 'rgba(26,23,20,.45)', display: 'flex', alignItems: 'flex-end', zIndex: 5 },
  sheetTitle: { fontFamily: FONT, fontSize: 20, fontWeight: 800, letterSpacing: '-0.6px', color: 'var(--bento-ink)', margin: 0 },
  sheetSub: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, color: 'var(--bento-t3)', margin: '4px 0 6px' },
  sheetRow: { display: 'flex', alignItems: 'center', gap: 12, padding: '14px 0' },
  sheetRowTitle: { display: 'block', fontFamily: FONT, fontSize: 14, fontWeight: 700, color: 'var(--bento-ink)' },
  sheetRowSub: { display: 'block', fontFamily: FONT, fontSize: 11.5, fontWeight: 500, color: 'var(--bento-t3)', marginTop: 2 },
  sheetDone: { width: '100%', height: 52, borderRadius: 17, border: 'none', background: 'var(--bento-ink)', fontFamily: FONT, fontSize: 15, fontWeight: 800, color: '#fff', cursor: 'pointer', marginTop: 10 },
  dialog: { width: '100%', background: '#fff', borderRadius: '32px 32px 0 0', padding: '24px 20px calc(24px + var(--safe-bottom))', boxShadow: '0 -18px 40px rgba(0,0,0,.18)' },
  dialogTitle: { fontFamily: FONT, fontSize: 20, fontWeight: 800, letterSpacing: '-0.6px', color: 'var(--bento-ink)', margin: '0 0 16px' },
  dialogRow: { display: 'flex', gap: 10 },
  dialogSecondary: { flex: 1, height: 48, borderRadius: 16, border: 'none', background: 'var(--bento-line)', fontFamily: FONT, fontSize: 14, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },
  dialogPrimary: { flex: 1, height: 48, borderRadius: 16, border: 'none', background: 'var(--bento-accent)', fontFamily: FONT, fontSize: 14, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' },
}
