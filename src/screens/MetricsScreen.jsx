// MetricsScreen.jsx — "Minhas métricas" (quadro 30b, Bloco 7). Alcançada
// pelo Perfil (19a, "Minhas métricas"). Uma métrica por pergunta que a
// pessoa faz de verdade: quanto tempo com Deus, em quê, quanto já leu,
// quanto falta e quando termina (ver nota da autora no handoff).
//
// Dependência real que o handoff aponta: nada disso existia sem registrar
// duração de sessão. session_seconds (migration 0049) e a tabela já
// existiam desde o Bloco 2, mas NINGUÉM gravava nela ainda — esta rodada
// conecta finishPrayer (PrayerScreen), finishReflection (ReflectionScreen,
// os dois fluxos) e o cronômetro de leitura (ReadingBlockView) pra
// gravarem de verdade. "Capítulos lidos" por período tem a mesma lacuna:
// chapters_read (mesma migration) só recebia marcação MANUAL até agora —
// toggleSession/toggleChapter em App.jsx passam a gravar lá também
// (origem 'sessao'), ver chapterReadLog.js.
//
// Limitação real, não escondida: "30 dias"/"Este ano" só contam capítulos
// marcados A PARTIR desta mudança — quem já lia antes vê esses dois
// períodos mais baixos que o real nos primeiros dias após o lançamento.
// Nos períodos com data conta o que foi LIDO neles (chaptersReadBetween):
// a releitura entra e o "já li este livro", marcado de uma vez, não.
// "Desde o começo" nunca tem esse problema (usa completed_keys via
// countChaptersRead, não chapters_read).
import { computeBibleProgress } from '../gamification/bibleProgressMath'
import { useState, useEffect, useMemo } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import PremiumLockCard from '../components/PremiumLockCard'
import { getAllSessions } from '../metrics/sessionDurationStore'
import { totalsByStep, averageSessionSeconds, withStudyRows, shownMinutes } from '../metrics/sessionDurationMath'
import { getAllChapterReadRows } from '../bible/chapterReadLog'
import { getDailyRoutine } from '../routine/dailyRoutineStore'
import { getStepDays } from '../routine/stepDaysStore'
import { periodRange, mostCommonHour, hourRangeLabel, chaptersReadBetween, reflectionDaysInPeriod, splitHoursMinutes } from '../metrics/metricsSummary'
import { countChaptersRead, totalBibleChapters, formatYearsMonths } from '../plan/readingProjection'
import { planFinish } from '../plan/readingTimes'
import { getReadingGoal } from '../plan/readingGoalStore'
import { computeCompletedBooks } from '../utils/progress'
import { formatInt, formatPct } from '../gamification/format'

// Pedido dela (2026-09-12): "adicionar esta semana e filtro de data de
// início e fim pra filtrar as métricas" — 'week' usa a mesma segunda-feira
// de sempre (mondayOf, ver periodSinceDate em metricsSummary.js); 'custom'
// abre os dois campos de data (De/Até) em vez de um período fixo.
const PERIODS = ['week', '30d', 'year', 'all', 'custom']

// Grátis × Premium (pedido dela, 2026-12-09): no grátis ficam as métricas
// básicas — tempo com Deus no total, capítulos lidos (quanto falta e a %)
// e livros concluídos, sempre "desde o começo". O resto (períodos, tempo
// por etapa, projeção, sessão média, horário, progresso por bloco e PDF)
// é Premium e aparece resumido num cartão de desbloqueio.

export default function MetricsScreen({ session, completedSet, sessionsByBlock, stepMinutes, hasWeeklySummary, onNavigate, onBack }) {
  const { lang } = session
  const full = !!session.hasPremium
  const L = (k, vars) => t(`metrics.${k}`, vars, lang)
  const [periodChoice, setPeriod] = useState('all')
  const period = full ? periodChoice : 'all'
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [sessionRows, setSessionRows] = useState([])
  const [chapterRows, setChapterRows] = useState([])
  const [dailyRoutine, setDailyRoutine] = useState({})
  const [weeklyDays, setWeeklyDays] = useState(null)

  useEffect(() => {
    let alive = true
    Promise.all([getAllSessions(), getAllChapterReadRows(), getDailyRoutine(), getStepDays()])
      .then(([sessions, chapters, routine, days]) => {
        if (!alive) return
        setSessionRows(sessions)
        setChapterRows(chapters)
        setDailyRoutine(routine)
        // Os dias da LEITURA (step_days, os que Ajustar grava) — não o
        // weekly_days antigo, que Ajustar não muda: a projeção ficava presa
        // aos dias de antes e discordava do Meu Plano.
        setWeeklyDays(days.reading)
      })
      .catch(err => console.error('Failed to load metrics data', err))
    return () => { alive = false }
  }, [])

  const { sinceDate, untilDate } = periodRange(period, customFrom, customTo)

  // O tempo de estudo fica no dia, não em session_seconds: entra aqui para o
  // total ser o mesmo do Dia concluído. O número grande é a soma dos minutos
  // que os cartões mostram.
  const timeRows = useMemo(() => withStudyRows(sessionRows, dailyRoutine), [sessionRows, dailyRoutine])
  const totals = useMemo(() => totalsByStep(timeRows, sinceDate, untilDate), [timeRows, sinceDate, untilDate])
  const totalSeconds = totals.prayer + totals.reading + totals.study + totals.reflection
  const totalHM = splitHoursMinutes(shownMinutes(totals) * 60)
  const studyDays = useMemo(() => timeRows.filter(r => r.passo === 'study' && (!sinceDate || r.data >= sinceDate) && (!untilDate || r.data <= untilDate)).length, [timeRows, sinceDate, untilDate])
  const pct = secs => totalSeconds > 0 ? Math.round((secs / totalSeconds) * 100) : 0

  const chaptersInPeriod = useMemo(
    () => (period === 'all' || (!sinceDate && !untilDate) ? countChaptersRead(completedSet) : chaptersReadBetween({ chapterReadRows: chapterRows, dailyRoutine, sinceDate, untilDate }).length),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [period, chapterRows, dailyRoutine, sinceDate, untilDate, completedSet]
  )
  const reflectionCount = useMemo(() => reflectionDaysInPeriod(dailyRoutine, sinceDate, untilDate), [dailyRoutine, sinceDate, untilDate])

  const totalChapters = totalBibleChapters()
  const chaptersRemaining = Math.max(0, totalChapters - countChaptersRead(completedSet))
  const chaptersPercent = totalChapters ? Math.round((countChaptersRead(completedSet) / totalChapters) * 1000) / 10 : 0

  const readingMinutesPerDay = stepMinutes?.reading ?? session.plan.readingMinutes
  // "Minha ordem" (item T7): a previsão conta só os livros escolhidos, igual
  // ao Meu Plano (session.planBooks; null = a Bíblia inteira). O cartão de
  // cima continua falando da Bíblia inteira, então a frase da previsão diz
  // "no seu plano" pra não parecer o mesmo número.
  const planBooks = Array.isArray(session.planBooks) ? session.planBooks : null
  // Com meta de leitura, o tempo que falta é o da meta — a mesma data do
  // Meu Plano e de Minha meta de leitura (planFinish, readingTimes.js).
  const [readingGoal, setReadingGoal] = useState(null)
  useEffect(() => {
    let alive = true
    getReadingGoal().then(g => { if (alive) setReadingGoal(g ?? null) }).catch(() => {})
    return () => { alive = false }
  }, [session.readingGoalVersion])
  const projection = weeklyDays
    ? planFinish({ goal: session.hasNoPlan ? null : readingGoal, completedSet: session.planCompletedSet ?? completedSet, readingMinutesPerDay, weeklyDays, lang, books: planBooks, start: session.planStart, readingDoneToday: session.readingDoneToday, groupGoal: session.groupPlanGoal ?? null })
    : null

  const avgSeconds = useMemo(() => averageSessionSeconds(timeRows, sinceDate, untilDate), [timeRows, sinceDate, untilDate])
  const commonHour = useMemo(() => mostCommonHour(sessionRows, 'reading', sinceDate, untilDate), [sessionRows, sinceDate, untilDate])
  // Todos os capítulos lidos = livro concluído, a mesma conta dos selos.
  const completedBooks = useMemo(() => computeBibleProgress(completedSet).livrosCompletos, [completedSet])

  const prayingHM = splitHoursMinutes(totals.prayer)
  const readingHM = splitHoursMinutes(totals.reading)
  const studyingHM = splitHoursMinutes(totals.study)
  const reflectingHM = splitHoursMinutes(totals.reflection)

  return (
    <div style={s.screen}>
      <div style={s.header}>
        <div style={s.headerTop}>
          <button style={s.backBtn} onClick={onBack} aria-label={t('a11y.goBack', undefined, lang)} data-voltar="">
            <AppIcon name="ChevronLeft" size={16} strokeWidth={2} color="var(--bento-ink)" />
          </button>
          <p style={s.title}>{L('title')}</p>
        </div>
        {full && <div style={s.periodRow}>
          {PERIODS.map(p => (
            <button key={p} style={{ ...s.periodBtn, ...(period === p ? s.periodBtnOn : {}) }} onClick={() => setPeriod(p)}>
              {L(`period_${p}`)}
            </button>
          ))}
        </div>}

        {/* "Escolher período" (pedido dela, 2026-09-12: "filtro de data de
            início e fim") — o mesmo par De/Até do período da busca da
            Biblioteca (FolhaDePeriodo.jsx). */}
        {period === 'custom' && (
          <div style={s.dateRangeRow}>
            <input
              type="date" style={s.dateInput} value={customFrom}
              onChange={e => setCustomFrom(e.target.value)}
              aria-label={L('dateFrom')}
            />
            <span style={s.dateRangeSep}>–</span>
            <input
              type="date" style={s.dateInput} value={customTo}
              onChange={e => setCustomTo(e.target.value)}
              aria-label={L('dateTo')}
            />
          </div>
        )}
      </div>

      <div style={s.body}>
        <div style={s.heroCard}>
          <p style={s.heroLabel}>{L('timeWithGod')}</p>
          <p style={s.heroValue}>{L('heroValue', { h: totalHM.h, m: totalHM.m })}</p>
          {full && <>
          <div style={s.heroBar}>
            <div style={{ ...s.heroSeg, width: `${pct(totals.prayer)}%`, background: 'var(--bento-accent)' }} />
            <div style={{ ...s.heroSeg, width: `${pct(totals.reading)}%`, background: 'var(--bento-sand)' }} />
            {totals.study > 0 && <div style={{ ...s.heroSeg, width: `${pct(totals.study)}%`, background: 'var(--bento-sand-label)' }} />}
            <div style={{ ...s.heroSeg, width: `${pct(totals.reflection)}%`, background: 'rgba(255,255,255,.3)' }} />
          </div>
          <div style={s.heroLegend}>
            <span style={s.legendItem}><span style={{ ...s.legendDot, background: 'var(--bento-accent)' }} />{L('legendPraying')}</span>
            <span style={s.legendItem}><span style={{ ...s.legendDot, background: 'var(--bento-sand)' }} />{L('legendReading')}</span>
            {totals.study > 0 && <span style={s.legendItem}><span style={{ ...s.legendDot, background: 'var(--bento-sand-label)' }} />{L('legendStudying')}</span>}
            <span style={s.legendItem}><span style={{ ...s.legendDot, background: 'rgba(255,255,255,.3)' }} />{L('legendReflecting')}</span>
          </div>
          </>}
        </div>

        {full && <div style={{ ...s.statsRow, ...(totals.study > 0 ? s.statsGrid : null) }}>
          <div style={s.statCard}>
            <p style={s.statValue}>{prayingHM.h}<span style={s.statUnit}>h</span>{prayingHM.m}</p>
            <p style={s.statSub}>{L('statPrayingLine1')}<br />{L('statPrayingLine2')}</p>
          </div>
          <div style={s.statCard}>
            <p style={s.statValue}>{readingHM.h}<span style={s.statUnit}>h</span>{readingHM.m}</p>
            <p style={s.statSub}>{L('statReadingLine1')}<br />{L(chaptersInPeriod === 1 ? 'statReadingChapterOne' : 'statReadingChaptersMany', { n: chaptersInPeriod })}</p>
          </div>
          {/* Só para quem estuda; com quatro, os cartões vão de dois em dois. */}
          {totals.study > 0 && <div style={s.statCard}>
            <p style={s.statValue}>{studyingHM.h}<span style={s.statUnit}>h</span>{studyingHM.m}</p>
            <p style={s.statSub}>{L('statStudyingLine1')}<br />{L(studyDays === 1 ? 'statStudyingDayOne' : 'statStudyingDaysMany', { n: studyDays })}</p>
          </div>}
          <div style={s.statCard}>
            <p style={s.statValue}>{reflectingHM.h}<span style={s.statUnit}>h</span>{reflectingHM.m}</p>
            <p style={s.statSub}>{L('statReflectingLine1')}<br />{L(reflectionCount === 1 ? 'statReflectingAnswerOne' : 'statReflectingAnswersMany', { n: reflectionCount })}</p>
          </div>
        </div>}

        <div style={s.chaptersCard}>
          <div style={s.chaptersTopRow}>
            <p style={s.cardLabel}>{L('chaptersLabel')}</p>
            <span style={s.chaptersPercent}>{formatPct(chaptersPercent, lang)}</span>
          </div>
          <div style={s.chaptersNumRow}>
            <p style={s.chaptersBig}>{formatInt(countChaptersRead(completedSet), lang)}</p>
            <p style={s.chaptersOf}>{L(chaptersRemaining === 1 ? 'chaptersReadRemainingOne' : countChaptersRead(completedSet) === 1 ? 'chapterReadRemaining' : 'chaptersReadRemaining', { n: formatInt(chaptersRemaining, lang) })}</p>
          </div>
          <div style={s.chaptersBarTrack}><div style={{ ...s.chaptersBarFill, width: `${chaptersPercent}%` }} /></div>
          {full && projection?.monthsRemaining != null && projection.chaptersRemaining > 0 && (
            <p style={s.projectionText}>{L(`${planBooks ? 'projectionTextPlan' : 'projectionText'}${projection.chaptersRemaining === 1 ? 'One' : ''}`, { n: formatInt(projection.chaptersRemaining, lang), time: formatYearsMonths(projection.monthsRemaining, lang) })}</p>
          )}
        </div>

        <div style={s.listCard}>
          {full && <>
          <div style={s.listRow}>
            <span style={s.listLabel}>{L('avgSessionLabel')}</span>
            <span style={s.listValue}>{avgSeconds > 0 ? L('avgSessionValue', { n: Math.round(avgSeconds / 60) }) : '—'}</span>
          </div>
          <div style={s.listRow}>
            <span style={s.listLabel}>{L('commonHourLabel')}</span>
            <span style={s.listValue}>{hourRangeLabel(commonHour) ?? '—'}</span>
          </div>
          </>}
          <div style={{ ...s.listRow, borderBottom: 'none' }}>
            <span style={s.listLabel}>{L('booksCompletedLabel')}</span>
            <span style={s.listValue}>{L('booksCompletedValue', { n: completedBooks })}</span>
          </div>
        </div>

        {!full && <PremiumLockCard lang={lang} onNavigate={onNavigate} title={L('lockTitle')} sub={L('lockSub')} />}

        {/* Resumo semanal (31a-c, Bloco 13) — só aparece depois do primeiro
            resumo (domingo à noite); antes disso não tem pra onde levar. */}
        {hasWeeklySummary && (
          <button style={s.blocksBtn} onClick={() => onNavigate?.('weeklySummaryNumbers')}>
            <span>{L('weeklySummaryRowBtn')}</span>
            <span style={{ color: 'var(--bento-accent)', fontWeight: 700 }}><AppIcon name="ArrowRight" size={16} strokeWidth={2.4} style={{ verticalAlign: '-3px' }} /></span>
          </button>
        )}
      </div>

      {full && <div style={s.footer}>
        <button style={s.blocksBtn} onClick={() => onNavigate?.('metricsBlocks')}>
          <span>{L('seeBlocksBtn')}</span>
          <span style={{ color: 'var(--bento-accent)', fontWeight: 700 }}><AppIcon name="ArrowRight" size={16} strokeWidth={2.4} style={{ verticalAlign: '-3px' }} /></span>
        </button>
      </div>}
    </div>
  )
}

const FONT = 'var(--font-bento)'
const s = {
  screen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)' },
  header: { flex: 'none', padding: '22px 20px 12px' },
  headerTop: { display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 },
  backBtn: { width: 44, height: 44, flexShrink: 0, borderRadius: 14, border: 'none', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  title: { fontFamily: FONT, fontSize: 18, fontWeight: 800, letterSpacing: '-.6px', color: 'var(--bento-ink)', margin: 0 },
  // 5 pílulas (week/30d/year/all/custom) rolam horizontal em telas
  // estreitas em vez de espremer o texto — scrollbar escondida global
  // (index.css, ::-webkit-scrollbar { display: none }).
  periodRow: { display: 'flex', gap: 6, overflowX: 'auto' },
  periodBtn: { flexShrink: 0, whiteSpace: 'nowrap', fontFamily: FONT, fontSize: 11.5, fontWeight: 700, lineHeight: 1, color: 'var(--bento-t2)', background: '#fff', border: 'none', borderRadius: 99, padding: '9px 13px', cursor: 'pointer' },
  periodBtnOn: { fontWeight: 800, color: '#fff', background: 'var(--bento-ink)' },
  dateRangeRow: { display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 },
  dateRangeSep: { fontFamily: FONT, fontSize: 12, fontWeight: 700, color: 'var(--bento-t4)' },
  dateInput: { flex: 1, minWidth: 0, border: 'none', borderRadius: 11, padding: '9px 10px', fontFamily: FONT, fontSize: 11.5, fontWeight: 600, color: 'var(--bento-ink)', background: '#fff' },

  body: { flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '0 20px 4px', display: 'flex', flexDirection: 'column', gap: 10 },

  heroCard: { borderRadius: 26, background: 'var(--bento-ink)', padding: 20 },
  heroLabel: { fontFamily: FONT, fontSize: 10, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(255,255,255,.42)', margin: '0 0 10px' },
  heroValue: { fontFamily: FONT, fontSize: 38, fontWeight: 800, letterSpacing: '-1.8px', color: '#fff', margin: '0 0 16px' },
  heroBar: { display: 'flex', gap: 3, height: 10, margin: '0 0 14px' },
  heroSeg: { borderRadius: 99 },
  heroLegend: { display: 'flex', gap: 14, flexWrap: 'wrap' },
  legendItem: { display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: FONT, fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,.6)' },
  legendDot: { width: 8, height: 8, borderRadius: 3, flexShrink: 0 },

  statsRow: { display: 'flex', gap: 8 },
  statsGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr' },
  statCard: { flex: 1, minWidth: 0, borderRadius: 20, background: '#fff', padding: '14px 14px' },
  statValue: { fontFamily: FONT, fontSize: 24, fontWeight: 800, letterSpacing: '-1px', color: 'var(--bento-ink)', margin: '0 0 6px' },
  statUnit: { fontSize: 14 },
  statSub: { fontFamily: FONT, fontSize: 10.5, fontWeight: 600, lineHeight: 1.25, color: 'var(--bento-t2)', margin: 0 },

  chaptersCard: { borderRadius: 24, background: '#fff', padding: '18px 20px' },
  chaptersTopRow: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', margin: '0 0 12px' },
  cardLabel: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: 0 },
  chaptersPercent: { fontFamily: FONT, fontSize: 12, fontWeight: 800, color: 'var(--bento-accent)' },
  chaptersNumRow: { display: 'flex', alignItems: 'baseline', gap: 10, margin: '0 0 12px' },
  chaptersBig: { fontFamily: FONT, fontSize: 30, fontWeight: 800, letterSpacing: '-1.3px', color: 'var(--bento-ink)', margin: 0 },
  chaptersOf: { fontFamily: FONT, fontSize: 12, fontWeight: 600, color: 'var(--bento-t2)', margin: 0 },
  chaptersBarTrack: { height: 10, borderRadius: 99, background: 'var(--bento-line)', margin: '0 0 10px' },
  chaptersBarFill: { height: 10, borderRadius: 99, background: 'var(--bento-accent)' },
  projectionText: { fontFamily: FONT, fontSize: 11, fontWeight: 500, lineHeight: 1.3, color: 'var(--bento-t2)', margin: 0 },

  listCard: { borderRadius: 24, background: '#fff', padding: '0 20px' },
  listRow: { display: 'flex', alignItems: 'center', gap: 12, height: 44, borderBottom: '1px solid var(--bento-line)' },
  listLabel: { flex: 1, fontFamily: FONT, fontSize: 12.5, fontWeight: 600, color: 'var(--bento-t2)' },
  listValue: { fontFamily: FONT, fontSize: 13, fontWeight: 800, color: 'var(--bento-ink)' },

  footer: { flex: 'none', padding: '12px 20px calc(20px + var(--safe-bottom))' },
  blocksBtn: { width: '100%', height: 50, borderRadius: 17, border: 'none', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer', fontFamily: FONT, fontSize: 13.5, fontWeight: 800, color: 'var(--bento-ink)' },
}
