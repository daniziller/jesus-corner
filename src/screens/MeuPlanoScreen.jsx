// MeuPlanoScreen.jsx — a aba Meu Plano (handoff-meu-plano-47, P1–P5):
// UMA rota, UM componente, cinco estados que saem dos dados (passos de
// hoje, o que foi feito, estudo ativo) — nunca de uma flag. Substitui
// RoutineScreen.jsx (35a/35b).
//
// A tela mostra uma coisa para fazer: o passo de agora, num cartão preto,
// com o único botão laranja da tela — que abre o passo e emenda os
// seguintes (onStartGuided → startGuidedRoutine em App.jsx, comportamento
// que já existia e não muda). O que foi feito vira uma linha; o que vem
// depois fica pequeno. Nenhuma linha de passo é tocável. Só os passos de
// hoje são renderizados (passo desligado ou fora do dia não existe aqui).
//
// Todo cálculo está em src/meuPlano/meuPlanoMath.js (puro, testado).
import { useEffect, useMemo, useState } from 'react'
import { useIsWide } from '../utils/useIsDesktop'
import EstudoEsperando from '../components/estudos/EstudoEsperando'
import AppIcon from '../icons/AppIcon'
import { t } from '../i18n'
import { formatToday } from './HomeScreen'
import { getStepDays } from '../routine/stepDaysStore'
import { getPrayerMethod } from '../prayer/prayerMethodStore'
import { getReflectionMethod } from '../reflection/reflectionMethodStore'
import { getAllSessions } from '../metrics/sessionDurationStore'
import { totalsForDay } from '../metrics/sessionDurationMath'
import { computeProjection } from '../plan/readingProjection'
import { getReadingGoal } from '../plan/readingGoalStore'
import { activeGoal, goalMonthLabel, todayOverride, goalProgress, pauseOn, todayOnlyPause, formatGoalDate, parseGoalDateKey } from '../plan/readingGoalMath'
import { minhaLeituraRows, todayReadingState } from '../plan/minhaLeituraMath'
import { goalStatusText } from '../meuPlano/planoGratisMath'
import CartaoMinhaLeitura from '../components/plano/CartaoMinhaLeitura'
import PlanoTerminado from '../components/plano/PlanoTerminado'
import ReflexaoEsperando from '../components/plano/ReflexaoEsperando'
import { modulesFor } from '../plan/planEndMath'
import { planReadOf } from '../plan/dayReadingMath'
import { minutesForToday, minutesForNext, planPace } from '../plan/readingTimes'
import { loadActiveStudy, loadStudiesSummary } from '../meuPlano/activeStudy'
import { dateKey } from '../utils/dateKey'
import { dayMonthLong } from '../gamification/format'
import BarraDoDia from '../components/passos/BarraDoDia'
import {
  computeMeuPlano, resolveMinutes, stepsCountText, barRightText, buttonLabel, nowCardLabel, nowCardMinutes, nowCardAria,
  doneLine, stepDescription, tomorrowCard, seuPlanoLine, studiesLine, stepName, minLabel, isStudyOnlyDay, doneTitle, weekCountSentence, studyReturnDate, readingPlanName,
} from '../meuPlano/meuPlanoMath'
import { useConfirmacao } from '../components/FolhaDeConfirmacao'
import { bookNameFor } from '../utils/progress'

const FONT = 'var(--font-bento)'

export default function MeuPlanoScreen({ session, completedSet, stepMinutes, onStartGuided, onNavigate, onOpenSeuPlano, onEndStudy, onOpenBookReflection, onLeaveGroupReading, waitingStudy = null, onOpenWaiting }) {
  const wide = useIsWide()
  const { lang, plan, routineModules, activeStudyId, dailyRoutine, currentBlock, hasNoPlan } = session
  const [perguntar, folha] = useConfirmacao(lang)
  const P = (k, vars) => t(`planoTx.${k}`, vars, lang)
  const [stepDays, setStepDays] = useState(null)
  const [methods, setMethods] = useState({ prayer: 'acts', reflection: 'questions' })
  const [activeStudy, setActiveStudy] = useState(null)
  const [studies, setStudies] = useState(null)
  const [readingSecondsToday, setReadingSecondsToday] = useState(0)
  const [tick, setTick] = useState(0) // virada de dia / volta ao primeiro plano
  const [goal, setGoal] = useState(null) // a meta de leitura, se ainda vale

  useEffect(() => {
    let alive = true
    getStepDays().then(d => { if (alive) setStepDays(d) }).catch(err => console.error('[meu plano] dias', err))
    setMethods({ prayer: getPrayerMethod(), reflection: getReflectionMethod() })
    getAllSessions().then(rows => { if (alive) setReadingSecondsToday(totalsForDay(rows, dateKey()).reading) }).catch(() => {})
    loadStudiesSummary(activeStudyId).then(s => { if (alive) setStudies(s) }).catch(() => {})
    getReadingGoal().then(g => { if (alive) setGoal(activeGoal(g)) }).catch(() => {})
    return () => { alive = false }
  }, [activeStudyId, tick, session.readingGoalVersion])

  useEffect(() => {
    let alive = true
    loadActiveStudy(activeStudyId, lang).then(s => { if (alive) setActiveStudy(s) }).catch(() => {})
    return () => { alive = false }
  }, [activeStudyId, lang])

  // Virou o dia com o app aberto: recalcula ao voltar pro primeiro plano.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') setTick(k => k + 1) }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  const today = new Date()
  const todayIdx = (today.getDay() + 6) % 7
  // `minutes`: o tamanho das sessões (a conta da projeção). O que a tela
  // MOSTRA é `todayMinutes` — a leitura é o trecho de hoje de verdade, o
  // mesmo número do cartão do Hoje e do relógio (src/plan/readingTimes.js).
  const minutes = useMemo(() => resolveMinutes(stepMinutes, plan), [stepMinutes, plan])
  const todayMinutes = useMemo(() => minutesForToday(minutes, session), [minutes, session.todayReadingMinutes])
  const dayEntry = dailyRoutine?.[dateKey(today)]
  // Plano terminado: hoje não há leitura a pedir (planEndMath.js).
  const todayModules = useMemo(() => modulesFor(routineModules, session.readingOver), [routineModules, session.readingOver])
  const state = useMemo(
    () => computeMeuPlano({ routineModules: todayModules, stepDays, minutes: todayMinutes, dayEntry, todayIdx, extraElapsed: { reading: readingSecondsToday }, hasActiveStudy: !!activeStudyId }),
    [todayModules, stepDays, todayMinutes, dayEntry, todayIdx, readingSecondsToday, activeStudyId],
  )
  const loading = stepDays === null

  // Onde a pessoa está no livro ("Gênesis 12", para "Gênesis 12 de 50").
  const positionPassage = !hasNoPlan && currentBlock?.book && currentBlock?.chapter ? `${bookNameFor(currentBlock.book, lang)} ${currentBlock.chapter}` : ''
  // O trecho de hoje, com o mesmo título do Hoje ("Gênesis 12–18").
  const readingPassage = hasNoPlan ? '' : session.todayReadingTitle || positionPassage
  const ctx = {
    prayerMethod: methods.prayer, reflectionMethod: methods.reflection, readingPassage,
    study: activeStudy, studyToday: isStudyOnlyDay(state),
    bookReflection: session.bookReflection ? bookNameFor(session.bookReflection.book, lang) : null,
  }
  // Lendo com o grupo, a data é a do grupo e o tempo por dia sai dela.
  const groupGoal = session.groupPlanGoal ?? null
  // "Amanhã": a leitura é o PRÓXIMO trecho. Com o tempo de hoje trocado, as
  // sessões mudam de tamanho amanhã — aí vale a média dos outros dias.
  const nextMinutes = useMemo(() => {
    if (!hasNoPlan && goal && !groupGoal && todayOverride(goal)) {
      const pace = planPace({ cap: minutes.reading, goal, completedSet, books: session.planBooks ?? null })
      if (pace) return { ...minutes, reading: pace.average }
    }
    return minutesForNext(minutes, session)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minutes, goal, hasNoPlan, completedSet, session.planBooks, session.nextReadingMinutes, session.readingWpm])
  const tomorrow = tomorrowCard({ routineModules: modulesFor(routineModules, session.readingOver, 'tomorrow'), stepDays, minutes: nextMinutes, todayIdx, lang })
  // Sem plano de leitura não há Bíblia a terminar (igual a Seu plano).
  const proj = stepDays && !hasNoPlan ? computeProjection({ completedSet, readingMinutesPerDay: minutes.reading, weeklyDays: stepDays.reading, lang, books: session.planBooks, start: session.planStart, readingDoneToday: session.readingDoneToday, groupGoal }) : null
  const readingDays = stepDays ? stepDays.reading.filter(Boolean).length : 0
  const planName = readingPlanName({ planBooks: session.planBooks, hasNoPlan, withGroup: !!groupGoal }, lang)
  // P3: "{Dia} já conta para a sua semana: {feitos} de {meta} dias" — a
  // mesma conta da meta semanal do Hoje (dias com leitura ou estudo, contra
  // a meta escolhida); antes contava só os dias com TODOS os passos feitos
  // e dava um número diferente do Hoje.
  const weekGoal = { doneCount: session.weekGoalDaysMet ?? 0, markedCount: session.weeklyGoalDays }

  // P5 — cartão de pausa da leitura: só em dia de estudo (estudo no
  // caminho e leitura fora dele), com estudo ativo e plano de leitura.
  const studyOnly = isStudyOnlyDay(state)
  const pause = studyOnly && activeStudy && !hasNoPlan && currentBlock?.book && currentBlock.chapter
    ? {
        title: P('pausedAt', { book: bookNameFor(currentBlock.book, lang), ch: currentBlock.chapter }),
        returnDate: stepDays ? studyReturnDate(today, stepDays.study, activeStudy.dayTotal - activeStudy.dayDone, !!dayEntry?.study) : null,
      }
    : null
  async function resumeReading() {
    if (!(await perguntar({ title: t('confirmations.resumePlanTitle', { book: bookNameFor(currentBlock.book, lang) }, lang), text: t('confirmations.resumePlanText', undefined, lang), confirmLabel: t('confirmations.resumePlanBtn', undefined, lang) }))) return
    onEndStudy?.()
  }

  // Trecho da linha de passo feito: a leitura mostra o que foi LIDO hoje no
  // plano, não o próximo (que é o do cartão "Seu plano") nem o último texto
  // aberto na aba Bíblia.
  function passageFor(key) {
    if (key === 'reading') return session.readingDonePassage ?? ''
    if (key === 'study') return activeStudy?.reference ?? ''
    return ''
  }

  const blocosDoDia = loading ? null : (
    <>
      <PlanoTerminado
        end={session.planEnd} group={session.planEndGroup} wholeBible={!session.planBooks} hasPremium
        lang={lang} onNavigate={onNavigate} onLeaveGroup={onLeaveGroupReading}
      />
      {state.kind !== 'rest' && (
        <div>
          <BarraDoDia segments={state.steps} height={6} role="progressbar" aria-valuemin={0} aria-valuemax={state.total} aria-valuenow={state.doneCount} aria-label={stepsCountText(state.doneCount, state.total, lang)} />
          <div style={s.barText}>
            <span style={s.barLeft}>{stepsCountText(state.doneCount, state.total, lang)}</span>
            <span style={s.barRight}>{barRightText(state, lang)}</span>
          </div>
        </div>
      )}

      {state.kind !== 'rest' && (
        <div style={s.path}>
          {state.steps.map((st, i) => {
            const last = i === state.steps.length - 1
            return (
              <div key={st.key} style={s.row}>
                <div style={s.rail}>
                  {st.status === 'done' && <span style={{ ...s.node, background: 'var(--bento-sand-icon)' }}><AppIcon name="Check" size={13} strokeWidth={2.6} color="#fff" /></span>}
                  {st.status === 'now' && <span style={{ ...s.node, background: 'var(--bento-accent)' }}><span style={s.nowDot} /></span>}
                  {st.status === 'upcoming' && <span style={{ ...s.node, background: '#fff', boxShadow: 'inset 0 0 0 1.5px var(--bento-t6)' }} />}
                  {!last && <span style={s.wire} />}
                </div>
                <div style={{ ...s.content, paddingBottom: last ? 0 : 14 }}>
                  {st.status === 'done' && (
                    <div style={s.lineRow}>
                      <span style={s.doneName}>{stepName(st.key, lang)}</span>
                      <span style={s.doneMeta}>{doneLine(st, passageFor(st.key), lang)}</span>
                      <span style={s.doneMin}>{minLabel(st.minutes)}</span>
                    </div>
                  )}
                  {st.status === 'upcoming' && (
                    <div style={s.lineRow}>
                      <span style={s.upName}>{stepName(st.key, lang)}</span>
                      <span style={s.upMeta}>{stepDescription(st.key, 'upcoming', ctx, lang)}</span>
                      <span style={s.upMin}>{minLabel(st.minutes)}</span>
                    </div>
                  )}
                  {st.status === 'now' && (
                    <div style={wide ? s.cardWide : s.card} role="group" aria-label={nowCardAria(state, lang)}>
                      <div style={s.cardTop}>
                        <span style={s.cardLabel}>{nowCardLabel(state, lang)}</span>
                        <span style={s.cardMin}>{minLabel(nowCardMinutes(st))}</span>
                      </div>
                      <p style={s.cardName}>{stepName(st.key, lang)}</p>
                      <p style={{ ...s.cardDesc, marginBottom: st.key === 'study' && activeStudy ? 12 : 16 }}>{stepDescription(st.key, 'now', ctx, lang)}</p>
                      {st.key === 'study' && activeStudy && activeStudy.dayTotal > 0 && (
                        <div style={s.trail} aria-hidden="true">
                          {Array.from({ length: activeStudy.dayTotal }, (_, d) => (
                            <span key={d} style={{ ...s.trailDash, background: d < activeStudy.dayDone ? 'var(--bento-accent)' : d === activeStudy.dayDone ? 'rgba(240,102,43,.4)' : 'rgba(255,255,255,.14)' }} />
                          ))}
                        </div>
                      )}
                      {/* No laptop os dois botões dividem a linha, em vez de um
                          laranja de ponta a ponta com o outro embaixo. */}
                      <div style={wide ? s.actionsWide : undefined}>
                        <button type="button" style={wide ? s.ctaWide : s.cta} onClick={() => onStartGuided?.()}>
                          <span>{buttonLabel(state, lang)}</span>
                          <AppIcon name="ArrowRight" size={16} strokeWidth={2.2} color="var(--bento-ink)" />
                        </button>
                        <button type="button" style={wide ? s.listenWide : s.listen} onClick={() => onNavigate?.('handsFree')}>
                          <AppIcon name="AudioLines" size={14} strokeWidth={2} color="rgba(255,255,255,.7)" />
                          <span>{P('listenOnly')}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {state.kind === 'done' && (
        <div style={{ ...s.bigCard, marginTop: 6 }}>
          <p style={{ ...s.bigLabel, color: 'var(--bento-sand-icon)' }}>{P('planDone')}</p>
          <p style={s.doneTitle}>{doneTitle(state.total, lang)}</p>
          {/* Só oração e reflexão fecham o dia, mas não contam na meta da semana. */}
          {(dayEntry?.reading || dayEntry?.study) && <p style={s.bigText}>{weekCountSentence(todayIdx, weekGoal.doneCount, weekGoal.markedCount, lang)}</p>}
          <button type="button" style={s.secondary} onClick={() => onNavigate?.('journey')}>{P('readMore')}</button>
        </div>
      )}

      {state.kind === 'rest' && todayModules.length > 0 && (
        <div style={{ ...s.bigCard, padding: '20px 18px 16px' }}>
          <p style={s.bigLabel}>{P('restLabel')}</p>
          <p style={s.restTitle}>{P('restTitle')}</p>
          <p style={{ ...s.bigText, marginBottom: 16 }}>{P('restText')}</p>
          <button type="button" style={s.secondary} onClick={() => onNavigate?.(hasNoPlan ? 'adjustPlan' : 'journey')}>{P('readAnyway')}</button>
        </div>
      )}

      {pause && (
        <div style={{ ...s.pauseCard, marginTop: state.kind === 'during' || state.kind === 'before' ? 6 : 0 }}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={s.pauseTitle}>{pause.title}</span>
            {pause.returnDate && <span style={s.pauseSub}>{P('returnsOn', { date: dayMonthLong(pause.returnDate.toISOString(), lang) })}</span>}
          </span>
          <button type="button" style={s.resumeBtn} onClick={resumeReading}>{P('resumeNow')}</button>
        </div>
      )}
    </>
  )
  const leituraPace = useMemo(
    () => (hasNoPlan ? null : planPace({ cap: minutes.reading, goal, completedSet, books: session.planBooks ?? null, groupGoal, weeklyDays: stepDays?.reading, readingDoneToday: session.readingDoneToday })),
    [groupGoal, stepDays, session.readingDoneToday, hasNoPlan, minutes.reading, goal, completedSet, session.planBooks, session.readingWpm],
  )
  const goalPauseNow = goal ? pauseOn(goal.pauses) : null
  const leituraRows = stepDays && !hasNoPlan && !session.planFinished ? minhaLeituraRows({
    minutes: groupGoal && leituraPace ? leituraPace.average : minutes.reading, average: leituraPace?.average ?? null, finishLabel: proj?.finishDayLabel ?? null, withGroup: !!proj?.byGroup, lang,
    todayTitle: session.todayReadingTitle ?? '', todayMinutes: session.todayReadingMinutes ?? null,
    state: todayReadingState({ weeklyDays: stepDays.reading, dayEntry }),
    donePassage: session.readingDonePassage ?? '', started: planReadOf(dayEntry).length > 0,
  }) : []
  function handleLeitura() {
    onNavigate?.('readingGoal')
  }
  const blocosDoLado = loading ? null : (
    <>
      <ReflexaoEsperando pending={session.pendingBookReflection} lang={lang} onOpen={onOpenBookReflection} />
      {tomorrow && (
        <div style={{ ...s.tomorrow, marginTop: !wide && !pause && (state.kind === 'during' || state.kind === 'before') ? 6 : 0 }}>
          <p style={s.tomorrowLabel}>{tomorrow.label}</p>
          <p style={s.tomorrowText}>{tomorrow.text}</p>
        </div>
      )}

      {!studyOnly && (
        <button type="button" style={s.planRow} onClick={() => onOpenSeuPlano?.()}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={s.planLabel}>{P('yourPlan')}</span>
            <span style={s.planTitle}>{[planName, positionPassage ? P('passageOf', { passage: positionPassage, n: currentBlock.bookChapters }) : ''].filter(Boolean).join(' · ')}</span>
            <span style={s.planLine}>{seuPlanoLine(readingDays, session.planFinished ? null : (goal && !hasNoPlan ? goalMonthLabel(goal, lang) : null) ?? proj?.finishDateLabel ?? null, lang)}</span>
          </span>
          <AppIcon name="ChevronRight" size={14} strokeWidth={2} color="var(--bento-t5)" />
        </button>
      )}

      {/* "Minha leitura": a meta, o ritmo e a leitura de hoje, cada linha
          com a sua ação (src/plan/minhaLeituraMath.js). */}
      {!studyOnly && leituraRows.length > 0 && (
        <CartaoMinhaLeitura label={P('mlLabel')} rows={leituraRows} onAction={handleLeitura} />
      )}

      <EstudoEsperando lang={lang} waiting={waitingStudy} onOpen={onOpenWaiting} />
      <div style={s.studiesCard}>
        <button type="button" style={{ ...s.studiesRow, height: 56, borderBottom: '1px solid var(--bento-line)' }} onClick={() => onNavigate?.('addStudy')}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={s.studiesTitle}>{P('myStudies')}</span>
            {studies && <span style={s.studiesSub}>{studiesLine(studies.saved, studies.completed, lang)}</span>}
          </span>
          <AppIcon name="ChevronRight" size={14} strokeWidth={2} color="var(--bento-t5)" />
        </button>
        <button type="button" style={{ ...s.studiesRow, height: 52 }} onClick={() => onNavigate?.('createAiStudy')}>
          <span style={s.diamond} aria-hidden="true" />
          <span style={{ ...s.studiesTitle, flex: 1 }}>{P('createStudy')}</span>
          <AppIcon name="ChevronRight" size={14} strokeWidth={2} color="var(--bento-t5)" />
        </button>
      </div>
    </>
  )

  return (
    <div style={s.screen}>
      <div style={s.scroll}>
        <div style={wide ? s.headerWide : s.header}>
          <div>
            <p style={wide ? s.titleWide : s.title}>{P('title')}</p>
            <p style={wide ? s.dateWide : s.date}>{formatToday(lang)}</p>
          </div>
          <button type="button" style={s.adjustBtn} onClick={() => onNavigate?.('adjustPlan')}>
            <AppIcon name="SlidersHorizontal" size={15} strokeWidth={2.2} color="var(--bento-ink)" />
            {P('adjust')}
          </button>
        </div>

        {/* No laptop (useIsWide) a tela se divide: à esquerda o dia (barra e
            passos); à direita o que vem depois (amanhã, seu plano, estudos).
            No celular, os mesmos blocos numa coluna só, na ordem de sempre. */}
        {loading ? (
          <div style={wide ? s.bodyWide : s.body}>
            <div className="rb-context-skeleton" style={{ ...s.skeleton, height: 6 }} />
            <div className="rb-context-skeleton" style={{ ...s.skeleton, height: 16, width: '40%' }} />
            <div className="rb-context-skeleton" style={{ ...s.skeleton, height: 236, borderRadius: 26 }} />
            <div className="rb-context-skeleton" style={{ ...s.skeleton, height: 16, width: '60%' }} />
          </div>
        ) : wide ? (
          <div style={s.bodyWide}>
            <div style={s.columns}>
              <div style={s.col}>{blocosDoDia}</div>
              <div style={s.col}>{blocosDoLado}</div>
            </div>
          </div>
        ) : (
          <div style={s.body}>
            {blocosDoDia}
            {blocosDoLado}
          </div>
        )}
      </div>
      {folha}
    </div>
  )
}

const s = {
  screen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)' },
  scroll: { flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: 'calc(var(--nav-height) + 16px)' },
  header: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', padding: '22px 20px 0' },
  title: { fontFamily: FONT, fontSize: 21, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-0.7px', color: 'var(--bento-ink)', margin: 0 },
  date: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.2, color: 'var(--bento-t3)', margin: '4px 0 0' },
  adjustBtn: { height: 44, flexShrink: 0, padding: '0 14px', borderRadius: 14, border: 'none', background: '#fff', display: 'flex', alignItems: 'center', gap: 7, fontFamily: FONT, fontSize: 12, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },
  body: { padding: '18px 20px 0', display: 'flex', flexDirection: 'column', gap: 12 },
  skeleton: { borderRadius: 99, background: 'var(--bento-line)' },
  barText: { display: 'flex', justifyContent: 'space-between', marginTop: 9 },
  barLeft: { fontFamily: FONT, fontSize: 12, fontWeight: 700, color: 'var(--bento-ink)' },
  barRight: { fontFamily: FONT, fontSize: 12, fontWeight: 600, color: 'var(--bento-t3)' },
  path: { paddingTop: 6 },
  row: { display: 'flex', gap: 14 },
  rail: { width: 28, flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' },
  node: { width: 28, height: 28, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  nowDot: { width: 8, height: 8, borderRadius: '50%', background: 'var(--bento-ink)' },
  wire: { width: 2, flex: 1, background: 'var(--bento-t6)', margin: '4px 0' },
  content: { flex: 1, minWidth: 0 },
  lineRow: { display: 'flex', alignItems: 'baseline', gap: 8, paddingTop: 5 },
  doneName: { fontFamily: FONT, fontSize: 14, fontWeight: 700, color: 'var(--bento-t2)' },
  doneMeta: { flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 12, fontWeight: 500, color: 'var(--bento-t4)' },
  doneMin: { fontFamily: FONT, fontSize: 12, fontWeight: 600, color: 'var(--bento-t4)', flexShrink: 0 },
  upName: { fontFamily: FONT, fontSize: 14, fontWeight: 700, color: 'var(--bento-ink)' },
  upMeta: { flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 12, fontWeight: 500, color: 'var(--bento-t3)' },
  upMin: { fontFamily: FONT, fontSize: 12, fontWeight: 600, color: 'var(--bento-t3)', flexShrink: 0 },
  card: { borderRadius: 26, background: 'var(--bento-ink)', padding: '18px 18px 16px' },
  cardTop: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 12 },
  cardLabel: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--bento-accent)' },
  cardMin: { fontFamily: FONT, fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,.55)' },
  cardName: { fontFamily: FONT, fontSize: 26, fontWeight: 800, lineHeight: 1.05, letterSpacing: '-1px', color: '#fff', margin: '0 0 6px' },
  cardDesc: { fontFamily: FONT, fontSize: 13.5, fontWeight: 500, lineHeight: 1.4, color: 'rgba(255,255,255,.6)', margin: 0 },
  trail: { display: 'flex', gap: 4, marginBottom: 16 },
  trailDash: { flex: 1, height: 5, borderRadius: 99 },
  cta: { width: '100%', height: 52, borderRadius: 17, border: 'none', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, fontFamily: FONT, fontSize: 14.5, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' },
  listen: { width: '100%', height: 40, margin: '6px 0 -6px', border: 'none', background: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontFamily: FONT, fontSize: 12.5, fontWeight: 700, color: 'rgba(255,255,255,.7)', cursor: 'pointer' },
  bigCard: { borderRadius: 26, background: 'var(--bento-card)', padding: '18px 18px 16px' },
  bigLabel: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '0 0 10px' },
  doneTitle: { fontFamily: FONT, fontSize: 20, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.6px', color: 'var(--bento-ink)', margin: '0 0 6px' },
  restTitle: { fontFamily: FONT, fontSize: 22, fontWeight: 800, lineHeight: 1.12, letterSpacing: '-0.7px', color: 'var(--bento-ink)', margin: '0 0 6px' },
  bigText: { fontFamily: FONT, fontSize: 13, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t2)', margin: '0 0 14px' },
  secondary: { width: '100%', height: 46, borderRadius: 15, border: 'none', background: 'var(--bento-line)', fontFamily: FONT, fontSize: 13, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },
  pauseCard: { borderRadius: 24, background: 'var(--bento-card)', padding: '15px 18px', display: 'flex', alignItems: 'center', gap: 12 },
  pauseTitle: { display: 'block', fontFamily: FONT, fontSize: 14, fontWeight: 700, color: 'var(--bento-ink)' },
  pauseSub: { display: 'block', fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.35, color: 'var(--bento-t3)', marginTop: 3 },
  resumeBtn: { flexShrink: 0, minHeight: 44, border: 'none', background: 'none', padding: '0 4px', fontFamily: FONT, fontSize: 12.5, fontWeight: 800, color: 'var(--bento-accent)', cursor: 'pointer' },
  tomorrow: { borderRadius: 24, background: 'var(--bento-sand)', padding: '15px 18px' },
  tomorrowLabel: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-sand-label)', margin: '0 0 7px' },
  tomorrowText: { fontFamily: FONT, fontSize: 14, fontWeight: 700, lineHeight: 1.25, color: 'var(--bento-sand-ink-strong)', margin: 0 },
  planRow: { width: '100%', borderRadius: 24, background: 'var(--bento-card)', border: 'none', padding: '16px 18px', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', cursor: 'pointer' },
  planLabel: { display: 'block', fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t4)', marginBottom: 8 },
  planTitle: { display: 'block', fontFamily: FONT, fontSize: 15, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-0.3px', color: 'var(--bento-ink)', marginBottom: 4 },
  planLine: { display: 'block', fontFamily: FONT, fontSize: 12, fontWeight: 500, color: 'var(--bento-t3)' },
  studiesCard: { borderRadius: 24, background: 'var(--bento-card)', padding: '6px 18px' },
  studiesRow: { width: '100%', display: 'flex', alignItems: 'center', gap: 10, border: 'none', background: 'none', padding: 0, textAlign: 'left', cursor: 'pointer' },
  studiesTitle: { display: 'block', fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: 'var(--bento-ink)' },
  studiesSub: { display: 'block', fontFamily: FONT, fontSize: 11, fontWeight: 500, color: 'var(--bento-t3)', marginTop: 2 },
  diamond: { width: 7, height: 7, background: 'var(--bento-accent)', transform: 'rotate(45deg)', borderRadius: 1.5, flexShrink: 0, marginRight: 4 },

  // ── Laptop (useIsWide): duas colunas ──
  headerWide: { display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', padding: '36px 36px 0' },
  titleWide: { fontFamily: FONT, fontSize: 30, fontWeight: 800, lineHeight: 1.05, letterSpacing: '-1.1px', color: 'var(--bento-ink)', margin: 0 },
  dateWide: { fontFamily: FONT, fontSize: 14, fontWeight: 500, lineHeight: 1.2, color: 'var(--bento-t2)', margin: '7px 0 0' },
  bodyWide: { padding: '26px 36px 24px', display: 'flex', flexDirection: 'column', gap: 12 },
  columns: { display: 'grid', gridTemplateColumns: 'minmax(0, 1.55fr) minmax(300px, 1fr)', gap: 28, alignItems: 'start' },
  col: { minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 },
  cardWide: { borderRadius: 26, background: 'var(--bento-ink)', padding: '22px 24px 24px' },
  actionsWide: { display: 'flex', gap: 8, marginTop: 4 },
  ctaWide: { flex: '1.6 1 0', minWidth: 0, height: 54, borderRadius: 18, border: 'none', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, fontFamily: FONT, fontSize: 14.5, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' },
  listenWide: { flex: '1 1 0', minWidth: 0, height: 54, borderRadius: 18, border: 'none', background: 'rgba(255,255,255,.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '0 10px', fontFamily: FONT, fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,.8)', cursor: 'pointer', whiteSpace: 'nowrap' },
}
