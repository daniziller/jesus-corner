// MeuPlanoGratisScreen.jsx — a aba Meu Plano de quem está no grátis (pedido
// dela, 2026-12-15): o plano de LEITURA que sai da meta. Três blocos — a
// meta (prazo, quanto já foi lido, se está em dia), a leitura de hoje (o
// mesmo cartão "Sua leitura de hoje" do Hoje) e as próximas leituras, dia a
// dia, pulando os dias sem leitura e as pausas. No fim, uma linha só sobre
// o plano guiado, que é do Premium (MeuPlanoScreen.jsx).
//
// As contas estão em src/meuPlano/planoGratisMath.js e
// src/plan/readingGoalMath.js (puras, testadas).
import { useEffect, useMemo, useState } from 'react'
import AppIcon from '../icons/AppIcon'
import { t } from '../i18n'
import { formatToday } from './HomeScreen'
import CartaoPlano from '../components/hoje/CartaoPlano'
import { getStepDays } from '../routine/stepDaysStore'
import { getReadingGoal } from '../plan/readingGoalStore'
import { dateKey } from '../utils/dateKey'
import { useIsWide } from '../utils/useIsDesktop'
import { computeMeuPlano, resolveMinutes, tomorrowCard } from '../meuPlano/meuPlanoMath'
import { buildPlanCard } from '../hoje/hojeMath'
import { goalProgress, pauseOn, normalizePauses, formatGoalDate, parseGoalDateKey, formatDailyMinutes, daysPerWeekText, todayOverride } from '../plan/readingGoalMath'
import { upcomingReadings, upcomingRowsText, goalStatusText, sessionMinutes } from '../meuPlano/planoGratisMath'
import { minutesForToday, planPace } from '../plan/readingTimes'

const FONT = 'var(--font-bento)'
const READING_ONLY = ['reading']
// Quantas leituras a lista mostra (a de hoje fica no cartão de cima).
const NEXT_COUNT = 7

export default function MeuPlanoGratisScreen({ session, completedSet, stepMinutes, upcomingSessions, onNavigate }) {
  const { lang, plan, dailyRoutine, hasNoPlan, todaySession } = session
  const P = (k, vars) => t(`planoTx.${k}`, vars, lang)
  // No laptop, a tela abre em duas colunas (a leitura e as próximas de um
  // lado, a meta e o plano guiado do outro); no telefone, a ordem de sempre.
  const wide = useIsWide()
  const [stepDays, setStepDays] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [goal, setGoal] = useState(undefined) // undefined = carregando

  function load() {
    setLoadError(false)
    getStepDays().then(setStepDays).catch(err => { console.error('[meu plano grátis] dias', err); setLoadError(true) })
    getReadingGoal().then(g => setGoal(g ?? null)).catch(err => { console.error('[meu plano grátis] meta', err); setGoal(null) })
  }
  // (Relê a meta quando a troca de "tempo de hoje" é gravada.)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [session.readingGoalVersion])

  const today = new Date()
  const todayIdx = (today.getDay() + 6) % 7
  // `minutes`: o tamanho das sessões (a conta da meta). O cartão mostra o
  // trecho de hoje de verdade (src/plan/readingTimes.js).
  const minutes = useMemo(() => resolveMinutes(stepMinutes, plan), [stepMinutes, plan])
  const todayMinutes = useMemo(() => minutesForToday(minutes, session), [minutes, session.todayReadingMinutes])
  const state = useMemo(
    () => (stepDays ? computeMeuPlano({ routineModules: READING_ONLY, stepDays, minutes: todayMinutes, dayEntry: dailyRoutine?.[dateKey(today)], todayIdx }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stepDays, todayMinutes, dailyRoutine, todayIdx],
  )
  const books = session.planBooks ?? null
  const progress = useMemo(
    () => (goal && stepDays ? goalProgress({ goal, minutes: minutes.reading, weeklyDays: stepDays.reading, completedSet, books }) : null),
    [goal, stepDays, minutes.reading, completedSet, books],
  )
  const pauseToday = goal ? pauseOn(goal.pauses) : null
  const pausedUntil = pauseToday ? formatGoalDate(parseGoalDateKey(pauseToday.endKey), lang) : ''
  const pauses = goal ? normalizePauses(goal.pauses) : []

  // O cartão de hoje: o mesmo do Hoje, sem a linha e o botão da meta (a
  // meta tem o cartão dela logo acima).
  const todayTitle = todaySession && !todaySession.needsThemePick && todaySession.type !== 'reflection'
    ? (lang === 'en' ? (todaySession.titleEn || todaySession.title) : todaySession.title) : ''
  const fullCard = buildPlanCard({
    loadError, stepDays, routineModules: READING_ONLY, state, free: true,
    ctx: { readingPassage: hasNoPlan ? '' : todayTitle, readingDonePassage: '', goalLine: '', pausedUntil, readingMinutes: session.todayReadingMinutes ?? sessionMinutes(todaySession) },
    nextWeekdayIdx: stepDays ? (tomorrowCard({ routineModules: READING_ONLY, stepDays, minutes, todayIdx })?.weekdayIdx ?? null) : null,
    lang,
  })
  const card = fullCard.button ? { ...fullCard, button: { ...fullCard.button, extras: undefined } } : fullCard

  function handleAction(action) {
    if (action === 'read') onNavigate?.(hasNoPlan ? 'readingGoal' : 'journey')
    else if (action === 'goal') onNavigate?.('readingGoal')
    else if (action === 'retry') load()
  }

  // As próximas leituras: a de hoje (se ainda não foi feita) já está no
  // cartão, então a lista começa na seguinte.
  const nextRows = useMemo(() => {
    if (!stepDays || hasNoPlan || !upcomingSessions?.length) return []
    // (Com a reflexão de fim de livro na vez, o cartão não mostra um
    // trecho: a leitura seguinte continua na lista, como a de hoje.)
    const todayPending = (fullCard.kind === 'before' || fullCard.kind === 'during') && !!todayTitle
    const rows = upcomingReadings({ sessions: upcomingSessions, weeklyDays: stepDays.reading, pauses: goal?.pauses, skipToday: fullCard.kind === 'done' })
    const list = todayPending ? rows.filter(r => !(r.kind === 'reading' && r.isToday)) : rows
    // Uma pausa no fim da lista, sem leitura depois, não diz nada.
    const text = upcomingRowsText(list, lang, new Date(), completedSet)
    let readings = 0
    const cut = []
    for (const row of text) {
      if (row.kind === 'reading') { if (readings === NEXT_COUNT) break; readings++ }
      cut.push(row)
    }
    while (cut.length && cut[cut.length - 1].kind === 'pause') cut.pop()
    return cut
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepDays, hasNoPlan, upcomingSessions, goal, fullCard.kind, todayTitle, lang])

  const loading = goal === undefined || (stepDays === null && !loadError)
  // Pelos capítulos (o mesmo número da linha), não pelas sessões.
  const percent = session.totalChapters ? Math.round((session.chaptersRead / session.totalChapters) * 1000) / 10 : 0
  const fmt = n => Number(n ?? 0).toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR')
  const pace = useMemo(
    () => (goal && !hasNoPlan ? planPace({ cap: minutes.reading, goal, completedSet, books }) : null),
    [goal, hasNoPlan, minutes.reading, completedSet, books],
  )
  const facts = goal && stepDays ? [
    // A MÉDIA por dia — o mesmo número de Minha meta de leitura. (Com o
    // tempo de hoje trocado, a dos outros dias.)
    pace ? P('freeGoalAbout', { min: formatDailyMinutes(pace.average) }) : null,
    daysPerWeekText(stepDays.reading.filter(Boolean).length, lang),
    pauses.length ? P(pauses.length === 1 ? 'freePausesOne' : 'freePausesMany', { n: pauses.length }) : null,
  ].filter(Boolean) : []
  const status = goalStatusText({ progress, pausedUntil, lang })
  // Hoje com o tempo trocado: as próximas leituras mudam de tamanho
  // amanhã, então a lista de hoje não valeria.
  const changedTodayActive = !!(goal && todayOverride(goal))

  const blocoMeta = (
    goal && progress ? (
      <div style={s.card}>
        <p style={s.label}>{P('freeGoalLabel')}</p>
        <p style={s.goalTitle}>{P(books ? 'freeGoalTitleBooks' : 'freeGoalTitle', { date: formatGoalDate(progress.end, lang) })}</p>
        {!books && (
          <>
            <div style={s.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={P('freeGoalProgressAria', { percent: fmt(percent) })}>
              <div style={{ ...s.barFill, width: `${Math.max(percent, percent > 0 ? 2 : 0)}%` }} />
            </div>
            <p style={s.goalProgress}>{P('freeGoalProgress', { percent: fmt(percent), read: fmt(session.chaptersRead), total: fmt(session.totalChapters) })}</p>
          </>
        )}
        {status && <p style={s.goalStatus}>{status}</p>}
        {facts.length > 0 && <p style={s.goalFacts}>{facts.join(' · ')}</p>}
        <button type="button" style={s.secondary} onClick={() => onNavigate?.('readingGoal')}>
          <AppIcon name="Calendar" size={15} strokeWidth={2} color="var(--bento-ink)" />
          {P('freeGoalAdjust')}
        </button>
      </div>
    ) : (
      <div style={s.card}>
        <p style={s.label}>{P('freeGoalLabel')}</p>
        <p style={s.goalTitle}>{P('freeNoGoalTitle')}</p>
        <p style={s.goalText}>{P('freeNoGoalText')}</p>
        <button type="button" style={s.primary} onClick={() => onNavigate?.('readingGoal')}>{P('freeNoGoalButton')}</button>
      </div>
    )
  )
  // "Tempo de hoje": com meta valendo e leitura por fazer, a pessoa muda
  // quanto lê só hoje — os outros dias absorvem (TempoDeHojeSheet.jsx).
  const canSetToday = !hasNoPlan && (card.kind === 'before' || card.kind === 'during')
  const changedToday = goal ? todayOverride(goal) : null
  const blocoHoje = (
    <>
      <CartaoPlano card={card} wide={wide} onOpenPlan={() => handleAction(card.button?.action ?? 'read')} onAction={handleAction} />
      {canSetToday && (
        <button type="button" style={{ ...s.secondary, marginTop: 0, background: 'var(--bento-card)' }} onClick={() => onNavigate?.('todayTime')}>
          <AppIcon name="Clock" size={15} strokeWidth={2} color="var(--bento-ink)" />
          {changedToday ? P('freeTodayChanged', { min: formatDailyMinutes(changedToday.minutes) }) : P('freeTodayChange')}
        </button>
      )}
    </>
  )
  const blocoProximas = changedTodayActive ? (
    <div style={s.card}>
      <p style={s.label}>{P('freeNextLabel')}</p>
      <p style={s.goalText}>{P('freeNextAfterToday')}</p>
    </div>
  ) : (
    nextRows.length > 0 && (
      <div style={s.card}>
        <p style={s.label}>{P('freeNextLabel')}</p>
        <ul style={s.list}>
          {nextRows.map((row, i) => (
            <li key={row.key} style={{ ...s.row, borderBottom: i < nextRows.length - 1 ? '1px solid var(--bento-line)' : 'none' }}>
              <span style={s.rowDay}>{row.day}</span>
              <span style={{ ...s.rowTitle, ...(row.kind === 'pause' ? s.rowPause : null) }}>{row.title}</span>
              {row.right && <span style={s.rowRight}>{row.right}</span>}
            </li>
          ))}
        </ul>
      </div>
    )
  )
  const blocoGuiado = (
    <div style={s.guided}>
      <div style={s.guidedHead}>
        <p style={{ ...s.label, margin: 0 }}>{P('freeGuidedLabel')}</p>
        <span style={s.badge}>PREMIUM</span>
      </div>
      <p style={s.guidedText}>{P('freeGuidedText')}</p>
      <button type="button" style={s.guidedBtn} onClick={() => onNavigate?.('upgrade')}>
        {P('freeGuidedButton')}
        <AppIcon name="ArrowRight" size={14} strokeWidth={2.2} color="var(--bento-ink)" />
      </button>
    </div>
  )

  return (
    <div style={s.screen}>
      <div style={s.scroll}>
        <div style={wide ? s.headerWide : s.header}>
          <p style={wide ? s.titleWide : s.title}>{P('title')}</p>
          <p style={wide ? s.dateWide : s.date}>{formatToday(lang)}</p>
        </div>

        {loading ? (
          <div style={wide ? s.bodyWide : s.body}>
            <div className="rb-context-skeleton" style={{ ...s.skeleton, height: 170 }} />
            <div className="rb-context-skeleton" style={{ ...s.skeleton, height: 150 }} />
            <div className="rb-context-skeleton" style={{ ...s.skeleton, height: 220 }} />
          </div>
        ) : wide ? (
          <div style={s.bodyWide}>
            <div style={s.columns}>
              <div style={s.col}>{blocoHoje}{blocoProximas}</div>
              <div style={s.col}>{blocoMeta}{blocoGuiado}</div>
            </div>
          </div>
        ) : (
          <div style={s.body}>{blocoMeta}{blocoHoje}{blocoProximas}{blocoGuiado}</div>
        )}
      </div>
    </div>
  )
}

const s = {
  screen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)' },
  scroll: { flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: 'calc(var(--nav-height) + 16px)' },
  header: { padding: '22px 20px 0' },
  title: { fontFamily: FONT, fontSize: 21, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-0.7px', color: 'var(--bento-ink)', margin: 0 },
  date: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.2, color: 'var(--bento-t3)', margin: '4px 0 0' },
  body: { padding: '18px 20px 0', display: 'flex', flexDirection: 'column', gap: 12 },
  headerWide: { padding: '36px 36px 0' },
  titleWide: { fontFamily: FONT, fontSize: 30, fontWeight: 800, lineHeight: 1.05, letterSpacing: '-1.1px', color: 'var(--bento-ink)', margin: 0 },
  dateWide: { fontFamily: FONT, fontSize: 14, fontWeight: 500, lineHeight: 1.2, color: 'var(--bento-t2)', margin: '7px 0 0' },
  bodyWide: { padding: '26px 36px 24px', display: 'flex', flexDirection: 'column', gap: 12 },
  columns: { display: 'grid', gridTemplateColumns: 'minmax(0, 1.55fr) minmax(300px, 1fr)', gap: 28, alignItems: 'start' },
  col: { minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 },
  skeleton: { borderRadius: 24, background: 'var(--bento-line)' },
  card: { borderRadius: 24, background: 'var(--bento-card)', padding: '18px 18px 16px' },
  label: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '0 0 9px' },
  goalTitle: { fontFamily: FONT, fontSize: 18, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-.5px', color: 'var(--bento-ink)', margin: 0 },
  goalText: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t2)', margin: '7px 0 0' },
  bar: { height: 8, borderRadius: 99, background: 'var(--bento-line)', overflow: 'hidden', margin: '14px 0 7px' },
  barFill: { height: '100%', borderRadius: 99, background: 'var(--bento-accent)' },
  goalProgress: { fontFamily: FONT, fontSize: 12, fontWeight: 700, color: 'var(--bento-ink)', margin: 0 },
  goalStatus: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-ink)', margin: '12px 0 0' },
  goalFacts: { fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t3)', margin: '3px 0 0' },
  secondary: { width: '100%', height: 46, marginTop: 14, borderRadius: 15, border: 'none', background: 'var(--bento-line)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, fontFamily: FONT, fontSize: 13, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },
  primary: { width: '100%', height: 50, marginTop: 14, borderRadius: 16, border: 'none', background: 'var(--bento-accent)', fontFamily: FONT, fontSize: 14, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  row: { display: 'flex', alignItems: 'baseline', gap: 10, padding: '11px 0' },
  rowDay: { width: 104, flexShrink: 0, fontFamily: FONT, fontSize: 12, fontWeight: 600, color: 'var(--bento-t3)' },
  rowTitle: { flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: 'var(--bento-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  rowPause: { fontWeight: 600, color: 'var(--bento-t3)' },
  rowRight: { flexShrink: 0, fontFamily: FONT, fontSize: 12, fontWeight: 600, color: 'var(--bento-t3)' },
  guided: { borderRadius: 24, background: 'var(--bento-line)', padding: '16px 18px' },
  guidedHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  badge: { height: 20, padding: '0 8px', borderRadius: 99, background: 'var(--bento-accent)', display: 'inline-flex', alignItems: 'center', fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.08em', color: 'var(--bento-ink)' },
  guidedText: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t2)', margin: 0 },
  guidedBtn: { height: 40, marginTop: 12, padding: '0 14px', borderRadius: 13, border: 'none', background: '#fff', display: 'inline-flex', alignItems: 'center', gap: 7, fontFamily: FONT, fontSize: 12.5, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },
}
