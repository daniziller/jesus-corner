// MetricsScreen.jsx — "Minhas métricas" (redesenho de 2027-01-01, no mesmo
// desenho do Hoje). Aberta pelo Hoje (semanas e tempo), pelo Perfil e pelo
// fim do mãos-livres. De cima para baixo, no celular:
//   1. o período (Premium) e, logo abaixo, só o que ele muda: o tempo com
//      Deus e o jeito de ler;
//   2. o que é sempre "desde o começo": as semanas na meta e a Bíblia;
//   3. para ver mais: progresso por bloco (com o PDF) e resumo da semana.
// No laptop (useIsWide), 1 fica à esquerda e 2 à direita, terminando juntas.
//
// Grátis × Premium (pedido dela, 2026-12-09): no grátis ficam as métricas
// básicas, sempre "desde o começo" — o tempo com Deus no total, as semanas na
// meta (o número que o Hoje grátis mostra e que abre esta tela), capítulos e
// livros. O resto é Premium e aparece resumido no cartão de desbloqueio.
//
// Limitação conhecida: o registro de leitura com data (chapters_read) começou
// em 2026-09; nos períodos com data conta só o que foi LIDO neles
// (chaptersReadBetween): a releitura entra, e "já li este livro", marcado de
// uma vez, não. "Tudo" usa os capítulos marcados e não tem esse limite.
import { useState, useEffect, useMemo } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import PremiumLockCard from '../components/PremiumLockCard'
import RodaDaBiblia from '../components/gamificacao/RodaDaBiblia'
import { useIsWide } from '../utils/useIsDesktop'
import { dateKey } from '../utils/dateKey'
import { bookNameFor } from '../utils/progress'
import { bookInfo } from '../data/gamificationBlocks'
import { computeBibleProgress } from '../gamification/bibleProgressMath'
import { computeWeekCapsules, computeWeeksInGoal } from '../gamification/weeksMath'
import { firstActivityIso } from '../gamification/projectionMath'
import { getGamificationRow } from '../gamification/achievementsStore'
import { formatInt, formatPct } from '../gamification/format'
import { bibleCardAria, bibleFinishedIso, bibleSummary } from '../hoje/hojeMath'
import { getAllSessions } from '../metrics/sessionDurationStore'
import { totalsByStep, averageSessionSeconds, withStudyRows } from '../metrics/sessionDurationMath'
import { periodRange, mostCommonHour, chaptersReadBetween, reflectionDaysInPeriod } from '../metrics/metricsSummary'
import { timeCard, weeksCard, readingDaysBetween, habitTiles, finishLine } from '../metrics/metricasMath'
import { getAllChapterReadRows } from '../bible/chapterReadLog'
import { getStepDays } from '../routine/stepDaysStore'
import { planFinish } from '../plan/readingTimes'
import { getReadingGoal } from '../plan/readingGoalStore'

// Os quatro períodos; o quinto, 'custom', é o botão do calendário.
const PERIODS = ['week', '30d', 'year', 'all']

// A cor de cada passo na barra do tempo, sobre o preto.
const STEP_COLOR = { prayer: 'var(--bento-accent)', reading: '#fff', study: 'var(--bento-sand)', reflection: 'var(--bento-sand-label)' }

const settle = (promise, fallback, what) => promise.catch(err => { console.error(`[metrics] ${what}`, err); return fallback })

export default function MetricsScreen({ session, completedSet, stepMinutes, hasWeeklySummary, onNavigate, onBack, onOpenSuaBiblia }) {
  const { lang, todaySession, dailyRoutine, weeklyGoalDays } = session
  const full = !!session.hasPremium
  const wide = useIsWide()
  const L = (k, vars) => t(`metrics.${k}`, vars, lang)
  const [periodChoice, setPeriod] = useState('all')
  const period = full ? periodChoice : 'all'
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  // null = carregando: o tempo, as semanas e o jeito de ler esperam; a
  // Bíblia, que já está no aparelho, aparece na hora.
  const [data, setData] = useState(null)
  useEffect(() => {
    let alive = true
    Promise.all([
      settle(getAllSessions(), [], 'tempos'), settle(getAllChapterReadRows(), [], 'capítulos'),
      settle(getGamificationRow(), { goalHistory: [] }, 'metas'), settle(getStepDays(), null, 'dias'),
      settle(getReadingGoal(), null, 'meta de leitura'),
    ]).then(([sessionRows, chapterRows, row, days, readingGoal]) => {
      // Os dias da LEITURA (step_days, os que Ajustar grava), não o
      // weekly_days antigo, que Ajustar não muda.
      if (alive) setData({ sessionRows, chapterRows, goalHistory: row?.goalHistory ?? [], weeklyDays: days?.reading ?? null, readingGoal: readingGoal ?? null })
    })
    return () => { alive = false }
  }, [session.readingGoalVersion])

  const { sinceDate, untilDate } = periodRange(period, customFrom, customTo)

  // O tempo de estudo fica no dia, não em session_seconds: entra aqui para o
  // total ser o mesmo do Dia concluído. O número grande é a soma dos minutos
  // que as partes mostram.
  const timeRows = useMemo(() => withStudyRows(data?.sessionRows, dailyRoutine), [data, dailyRoutine])
  const time = data && timeCard({ totals: totalsByStep(timeRows, sinceDate, untilDate), period, lang })

  const habits = useMemo(() => {
    if (!full || !data) return []
    const { sessionRows, chapterRows } = data
    return habitTiles({
      period, lang,
      chapters: chaptersReadBetween({ chapterReadRows: chapterRows, dailyRoutine, sinceDate, untilDate }).length,
      readingDays: readingDaysBetween({ sessionRows, dailyRoutine, sinceDate, untilDate }),
      avgSeconds: averageSessionSeconds(timeRows, sinceDate, untilDate),
      hour: mostCommonHour(sessionRows, 'reading', sinceDate, untilDate),
      reflections: reflectionDaysInPeriod(dailyRoutine, sinceDate, untilDate),
    })
  }, [full, data, timeRows, dailyRoutine, period, sinceDate, untilDate, lang])

  const weeks = useMemo(() => {
    if (!data) return null
    const first = firstActivityIso(data.chapterRows, data.sessionRows, dailyRoutine)
    return weeksCard({
      weeks: computeWeeksInGoal(dailyRoutine, data.goalHistory, weeklyGoalDays),
      capsules: computeWeekCapsules(dailyRoutine, data.goalHistory, weeklyGoalDays, first ? dateKey(new Date(first)) : null),
      dailyRoutine, goalHistory: data.goalHistory, weeklyGoalDays, lang,
    })
  }, [data, dailyRoutine, weeklyGoalDays, lang])

  const progress = useMemo(() => computeBibleProgress(completedSet), [completedSet])
  const reads = useMemo(() => Object.fromEntries(Object.entries(progress.porLivro).map(([book, p]) => [book, p.lidos])), [progress])
  const currentBook = todaySession?.type !== 'reflection' && todaySession?.book && bookInfo(todaySession.book) ? todaySession.book : null
  const bible = bibleSummary(progress, currentBook, progress.bibliaInteira && data ? bibleFinishedIso(data.chapterRows) : null, lang, b => bookNameFor(b, lang))
  const chaptersRemaining = progress.totalCapitulos - progress.capitulosLidos
  const bibleLines = progress.capitulosLidos === 0 || progress.bibliaInteira ? bible.lines : [
    bible.lines[0],
    progress.livrosCompletos > 0 && L('booksOf', { n: progress.livrosCompletos }),
    L(chaptersRemaining === 1 ? 'chaptersLeftOne' : 'chaptersLeftMany', { n: formatInt(chaptersRemaining, lang) }),
  ].filter(Boolean)
  // "Minha ordem" (item T7): a previsão conta só os livros escolhidos, igual
  // ao Meu Plano (session.planBooks; null = a Bíblia inteira), e a frase diz
  // "no seu plano". Com meta, a data é a da meta (planFinish).
  const planBooks = Array.isArray(session.planBooks) ? session.planBooks : null
  const readingMinutesPerDay = stepMinutes?.reading ?? session.plan?.readingMinutes
  const projection = full && data?.weeklyDays
    ? planFinish({ goal: session.hasNoPlan ? null : data.readingGoal, completedSet: session.planCompletedSet ?? completedSet, readingMinutesPerDay, weeklyDays: data.weeklyDays, lang, books: planBooks, start: session.planStart, readingDoneToday: session.readingDoneToday, groupGoal: session.groupPlanGoal ?? null })
    : null
  // Sem nada lido ainda, não há ritmo de que falar.
  const finish = progress.capitulosLidos === 0 ? '' : finishLine({ projection, hasGoal: !!session.groupPlanGoal, hasPlanBooks: !!planBooks, lang })

  // No laptop, a Bíblia vai para onde as duas colunas terminam juntas: à
  // direita, com o jeito de ler do outro lado; à esquerda, sem ele (grátis);
  // embaixo, em linha inteira, enquanto só há os dois cartões do topo.
  const bibleSpot = (full && !data) || habits.length > 0 ? 'right' : weeks?.started ? 'left' : 'below'

  const blocoPeriodo = full && (
    <div>
      <div style={s.periods} role="group" aria-label={L('periodAria')}>
        {PERIODS.map(p => (
          <button key={p} type="button" aria-pressed={period === p} style={{ ...s.period, ...(period === p ? s.periodOn : null) }} onClick={() => setPeriod(p)}>{L(`period_${p}`)}</button>
        ))}
        <button type="button" aria-pressed={period === 'custom'} aria-label={L('period_custom')} style={{ ...s.period, ...s.calendar, ...(period === 'custom' ? s.periodOn : null) }} onClick={() => setPeriod('custom')}>
          <AppIcon name="Calendar" size={18} strokeWidth={2} color={period === 'custom' ? '#fff' : 'var(--bento-t2)'} />
        </button>
      </div>
      {period === 'custom' && (
        <div style={s.dates}>
          {[['dateFrom', customFrom, setCustomFrom], ['dateTo', customTo, setCustomTo]].map(([key, value, set]) => (
            <label key={key} style={s.date}>
              <span style={s.dateLabel}>{L(key)}</span>
              <input type="date" style={s.dateInput} value={value} onChange={e => set(e.target.value)} />
            </label>
          ))}
        </div>
      )}
    </div>
  )

  const blocoTempo = (
    <section style={{ ...s.time, ...(wide && bibleSpot === 'below' ? { flexGrow: 1 } : null) }} data-metricas="tempo" aria-busy={!time || undefined}>
      {!time ? <><span className="rb-context-skeleton" style={{ ...s.skeletonDark, width: '78%' }} /><span className="rb-context-skeleton" style={{ ...s.skeletonDark, width: '46%', marginTop: 10 }} /></> : (
        <>
          <p style={s.timeTitle}>{time.title}</p>
          {time.sub && <p style={s.timeSub}>{time.sub}</p>}
          {full && time.parts.length > 0 && (
            <>
              <div style={s.bar} aria-hidden="true">
                {time.parts.map(p => <span key={p.key} style={{ flexGrow: p.minutes, flexBasis: 0, minWidth: 8, borderRadius: 99, background: STEP_COLOR[p.key] }} />)}
              </div>
              <div style={{ ...s.parts, gridTemplateColumns: `repeat(${time.parts.length === 4 && !wide ? 2 : Math.max(3, time.parts.length)}, minmax(0, 1fr))` }}>
                {time.parts.map(p => (
                  <div key={p.key}>
                    <span style={s.partLabel}><span style={{ ...s.dot, background: STEP_COLOR[p.key] }} />{p.label}</span>
                    <span style={s.partValue}>{p.value}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </section>
  )

  const blocoJeito = habits.length > 0 && (
    <section style={{ ...s.card, ...(wide ? s.grow : null) }} data-metricas="jeito">
      <p style={s.heading}>{L(`habits_${period}`)}</p>
      <div style={{ ...s.tiles, ...(wide ? { flexGrow: 1 } : null) }}>
        {habits.map((h, i) => (
          <div key={h.key} style={{ ...s.tile, ...(i === habits.length - 1 && habits.length % 2 ? { gridColumn: '1 / -1' } : null) }}>
            <span style={s.tileValue}>{h.value}</span>
            <span style={s.tileLabel}>{h.label}</span>
          </div>
        ))}
      </div>
    </section>
  )

  const blocoSemanas = (
    <section style={{ ...s.card, ...(wide ? s.grow : null) }} data-metricas="semanas" aria-busy={!weeks || undefined}>
      {!weeks ? <><span className="rb-context-skeleton" style={{ ...s.skeleton, width: '52%' }} /><span style={{ display: 'block', height: 128 }} /></> : (
        <>
          <p style={s.heading}>{weeks.title}</p>
          {weeks.line && <p style={s.sub}>{weeks.line}</p>}
          <div style={{ ...s.weeksBox, minHeight: weeks.started ? 72 : 10, flexGrow: weeks.started ? 1 : 0 }} role="img" aria-label={L('weeksAria', { line: weeks.now })}>
            <div style={s.weeks}>
              {weeks.bars.map(b => <span key={b.key} style={{ ...s.week, height: `max(10px, ${Math.round(b.level * 100)}%)`, ...WEEK_LOOK[b.kind] }} />)}
            </div>
          </div>
          <div style={s.weekEnds}><span>{weeks.started ? weeks.from : ''}</span><span>{weeks.now}</span></div>
        </>
      )}
    </section>
  )

  const blocoBiblia = (
    <button type="button" style={{ ...s.card, ...s.bible, ...(wide && bibleSpot !== 'below' ? { flexGrow: 1 } : null) }} onClick={onOpenSuaBiblia} aria-label={`${bibleCardAria(progress, lang)}. ${finish}`.trim()} data-metricas="biblia">
      <span style={s.bibleTop}>
        <span style={{ display: 'block', flexShrink: 0 }} aria-hidden="true">
          <RodaDaBiblia reads={reads} mode="livros" size={116} currentBook={progress.bibliaInteira ? null : currentBook} centerLine1={formatPct(progress.percent, lang)} centerSize={54} centerSpacing={-2} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={s.heading}>{bible.title}</span>
          {bibleLines.map(line => <span key={line} style={{ ...s.sub, display: 'block' }}>{line}</span>)}
        </span>
      </span>
      <span style={s.bibleFoot}>
        <span style={{ flex: 1, minWidth: 0 }}>{finish || L('seeBible')}</span>
        <AppIcon name="ChevronRight" size={18} strokeWidth={2} color="var(--bento-t2)" style={{ flexShrink: 0 }} />
      </span>
    </button>
  )

  // O resumo da semana só depois do primeiro (domingo à noite): antes não há
  // para onde levar.
  const more = [
    full && { key: 'metricsBlocks', icon: 'BarChart3', title: L('seeBlocksBtn'), sub: L('seeBlocksSub') },
    hasWeeklySummary && { key: 'weeklySummaryNumbers', icon: 'Calendar', title: L('weeklySummaryRowBtn'), sub: L('weeklySummaryRowSub') },
  ].filter(Boolean)
  const blocoMais = more.length > 0 && (
    <div style={wide ? { display: 'grid', gridTemplateColumns: `repeat(${more.length}, minmax(0, 1fr))`, gap: 12 } : s.moreCard}>
      {more.map((row, i) => (
        <button key={row.key} type="button" onClick={() => onNavigate?.(row.key)} style={{ ...s.more, ...(wide ? s.moreWide : i ? { borderTop: '1px solid var(--bento-line)' } : null) }}>
          <span style={s.moreTile} aria-hidden="true"><AppIcon name={row.icon} size={18} strokeWidth={2} color="var(--bento-sand-icon)" /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={s.moreTitle}>{row.title}</span>
            <span style={s.moreSub}>{row.sub}</span>
          </span>
          <AppIcon name="ChevronRight" size={16} strokeWidth={2} color="var(--bento-t2)" style={{ flexShrink: 0 }} />
        </button>
      ))}
    </div>
  )
  const blocoPremium = !full && <PremiumLockCard large lang={lang} onNavigate={onNavigate} title={L('lockTitle')} sub={L('lockSub')} />

  return (
    <div style={s.screen}>
      <div style={{ ...s.header, ...(wide ? { padding: '28px 24px 18px', alignItems: 'flex-start' } : null) }}>
        <button type="button" style={s.back} onClick={onBack} aria-label={t('a11y.goBack', undefined, lang)} data-voltar="">
          <AppIcon name="ChevronLeft" size={18} strokeWidth={2.2} color="var(--bento-ink)" />
        </button>
        <h1 style={{ ...s.title, ...(wide ? { fontSize: 24, lineHeight: '44px' } : null) }}>{L('title')}</h1>
        {wide && blocoPeriodo && <div style={{ width: 430, marginLeft: 'auto' }}>{blocoPeriodo}</div>}
      </div>
      {wide ? (
        <div style={{ ...s.body, padding: '0 24px 28px' }}>
          <div style={s.columns}>
            <div style={s.column}>{blocoTempo}{blocoJeito}{bibleSpot === 'left' && blocoBiblia}</div>
            <div style={s.column}>{blocoSemanas}{bibleSpot === 'right' && blocoBiblia}</div>
          </div>
          {bibleSpot === 'below' && blocoBiblia}
          {blocoMais}
          {blocoPremium}
        </div>
      ) : (
        <div style={s.body}>
          {blocoPeriodo}
          {blocoTempo}
          {blocoJeito}
          {blocoSemanas}
          {blocoBiblia}
          {blocoMais}
          {blocoPremium}
        </div>
      )}
    </div>
  )
}

// As barras das semanas: preta quando bateu a meta, areia quando não, laranja
// na semana de hoje, quase invisível antes de a pessoa começar.
const WEEK_LOOK = {
  met: { background: 'var(--bento-ink)' },
  partial: { background: '#CFC5B9' },
  rest: { background: '#CFC5B9' },
  current: { background: 'var(--bento-accent)' },
  before: { background: 'var(--bento-line)' },
}

const FONT = 'var(--font-bento)'
const s = {
  screen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)' },
  header: { flex: 'none', display: 'flex', alignItems: 'center', gap: 12, padding: '20px 16px 14px' },
  back: { width: 44, height: 44, flexShrink: 0, borderRadius: 15, border: 'none', background: 'var(--bento-card)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  title: { fontFamily: FONT, fontSize: 20, fontWeight: 800, lineHeight: 1.25, letterSpacing: '-.6px', color: 'var(--bento-ink)', margin: 0 },

  periods: { display: 'flex', gap: 7 },
  period: { flexGrow: 1, flexBasis: 0, minWidth: 0, height: 44, border: 'none', borderRadius: 99, padding: 0, background: 'var(--bento-card)', fontFamily: FONT, fontSize: 13, fontWeight: 700, color: 'var(--bento-t2)', whiteSpace: 'nowrap', cursor: 'pointer' },
  periodOn: { background: 'var(--bento-ink)', color: '#fff', fontWeight: 800 },
  calendar: { flexGrow: 0, flexBasis: 44, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  dates: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 7, marginTop: 7 },
  date: { minWidth: 0, borderRadius: 18, background: 'var(--bento-card)', padding: '8px 14px 6px' },
  dateLabel: { display: 'block', fontFamily: FONT, fontSize: 12, fontWeight: 700, color: 'var(--bento-t2)' },
  // 16px: abaixo disso o iPhone aproxima a tela ao tocar no campo.
  dateInput: { width: '100%', minWidth: 0, height: 30, boxSizing: 'border-box', border: 'none', padding: 0, background: 'none', fontFamily: FONT, fontSize: 16, fontWeight: 700, color: 'var(--bento-ink)' },

  body: { flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '0 16px calc(24px + var(--safe-bottom))', display: 'flex', flexDirection: 'column', gap: 12 },
  columns: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, flexShrink: 0 },
  column: { minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 },
  grow: { flexGrow: 1, display: 'flex', flexDirection: 'column' },

  card: { flexShrink: 0, boxSizing: 'border-box', borderRadius: 26, background: 'var(--bento-card)', padding: 20 },
  heading: { display: 'block', fontFamily: FONT, fontSize: 19, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-.5px', color: 'var(--bento-ink)', margin: 0 },
  sub: { fontFamily: FONT, fontSize: 13, fontWeight: 600, lineHeight: 1.45, color: 'var(--bento-t2)', margin: '4px 0 0' },
  skeleton: { display: 'block', height: 22, borderRadius: 8, background: 'var(--bento-line)' },
  skeletonDark: { display: 'block', height: 28, borderRadius: 10, background: 'rgba(255,255,255,.14)' },

  time: { flexShrink: 0, borderRadius: 26, background: 'var(--bento-ink)', padding: '22px 20px' },
  timeTitle: { fontFamily: FONT, fontSize: 26, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-1px', color: '#fff', margin: 0, maxWidth: 380, textWrap: 'balance' },
  timeSub: { fontFamily: FONT, fontSize: 13.5, fontWeight: 600, lineHeight: 1.45, color: 'rgba(255,255,255,.76)', margin: '8px 0 0' },
  bar: { display: 'flex', gap: 4, height: 14, marginTop: 22 },
  parts: { display: 'grid', gap: '12px 8px', marginTop: 14 },
  partLabel: { display: 'flex', alignItems: 'center', gap: 6, fontFamily: FONT, fontSize: 12.5, fontWeight: 600, color: 'rgba(255,255,255,.76)' },
  partValue: { display: 'block', fontFamily: FONT, fontSize: 18, fontWeight: 800, letterSpacing: '-.5px', color: '#fff', marginTop: 3 },
  dot: { width: 9, height: 9, flexShrink: 0, borderRadius: '50%' },

  tiles: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginTop: 14 },
  tile: { minWidth: 0, borderRadius: 18, background: '#F7F3EE', padding: 14 },
  tileValue: { display: 'block', fontFamily: FONT, fontSize: 18, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-.5px', color: 'var(--bento-ink)' },
  tileLabel: { display: 'block', fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.3, color: 'var(--bento-t2)', marginTop: 3 },

  // A caixa cresce com o cartão no laptop; as barras ocupam a altura dela.
  weeksBox: { position: 'relative', marginTop: 18 },
  weeks: { position: 'absolute', inset: 0, display: 'flex', alignItems: 'flex-end', gap: 5 },
  week: { flexGrow: 1, flexBasis: 0, minWidth: 0, borderRadius: 8 },
  weekEnds: { display: 'flex', justifyContent: 'space-between', gap: 12, marginTop: 10, fontFamily: FONT, fontSize: 12.5, fontWeight: 600, color: 'var(--bento-t2)' },

  bible: { width: '100%', border: 'none', textAlign: 'left', cursor: 'pointer', fontFamily: FONT, display: 'flex', flexDirection: 'column', justifyContent: 'center' },
  bibleTop: { display: 'flex', alignItems: 'center', gap: 16, width: '100%' },
  bibleFoot: { display: 'flex', alignItems: 'center', gap: 12, width: '100%', boxSizing: 'border-box', marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--bento-line)', fontFamily: FONT, fontSize: 13.5, fontWeight: 700, lineHeight: 1.45, color: 'var(--bento-ink)' },

  moreCard: { flexShrink: 0, borderRadius: 26, background: 'var(--bento-card)', padding: '4px 18px' },
  more: { width: '100%', minHeight: 68, display: 'flex', alignItems: 'center', gap: 13, border: 'none', background: 'none', padding: '12px 0', textAlign: 'left', cursor: 'pointer', fontFamily: FONT },
  moreWide: { borderRadius: 26, background: 'var(--bento-card)', padding: '14px 20px' },
  moreTile: { width: 40, height: 40, flexShrink: 0, borderRadius: 13, background: 'var(--bento-sand)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  moreTitle: { display: 'block', fontFamily: FONT, fontSize: 14.5, fontWeight: 800, lineHeight: 1.25, color: 'var(--bento-ink)' },
  moreSub: { display: 'block', fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.35, color: 'var(--bento-t2)', marginTop: 2 },
}
