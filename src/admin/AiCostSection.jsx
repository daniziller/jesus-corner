// AiCostSection.jsx — "Custo de IA": quanto cada pessoa gastou em texto
// gerado no mês, quantos estudos gerou, quantas perguntas fez e quanta voz
// usou, mais o custo dos últimos 6 meses. No painel do computador
// (AdminScreen, seção "aiCost") e no do celular (Mais → Custo de IA, com
// `compact`). Dados de /api/admin/ai-cost (api/_lib/aiCostView.js).
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { getAdminAiCost } from './adminStore'

const C = (key, vars, lang) => t(`admin.aiCost.${key}`, vars, lang)
const FONT = 'var(--font-bento)'

function usd(micros, lang) {
  const v = (micros ?? 0) / 1_000_000
  const digits = v > 0 && v < 0.1 ? 3 : 2
  return `US$ ${v.toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
}
function monthLabel(month, lang, long = false) {
  const d = new Date(`${month}-15T12:00:00Z`)
  const text = d.toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', long ? { month: 'long', year: 'numeric', timeZone: 'UTC' } : { month: 'short', timeZone: 'UTC' }).replace('.', '')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
const count = (n, one, many, lang) => C(n === 1 ? one : many, { n }, lang)

export default function AiCostSection({ lang, compact = false }) {
  const [month, setMonth] = useState(null)
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let alive = true
    setError(false)
    getAdminAiCost({ month })
      .then(d => { if (alive) setData(d) })
      .catch(() => { if (alive) setError(true) })
    return () => { alive = false }
  }, [month, reloadKey])

  const totals = data?.totals
  const stale = data && month && data.month !== month
  const stats = totals ? [
    [C('statCost', undefined, lang), usd(totals.costMicros, lang), C('statCostSub', { n: totals.calls }, lang)],
    [C('statPeople', undefined, lang), totals.people, C('statPeopleSub', { avg: usd(totals.avgMicros, lang) }, lang)],
    [C('statStudies', undefined, lang), totals.studies, count(totals.studyPeople, 'byPeopleOne', 'byPeopleMany', lang)],
    [C('statQuestions', undefined, lang), totals.questions, C('statQuestionsSub', { n: totals.voice }, lang)],
    [C('statLimit', undefined, lang), totals.atLimit, C('statLimitSub', { n: totals.nearLimit }, lang)],
  ] : []
  const maxGroup = Math.max(1, ...(data?.byGroup ?? []).map(g => g.costMicros))
  const maxMonth = Math.max(1, ...(data?.history ?? []).map(h => h.costMicros))

  return (
    <div style={{ ...s.wrap, ...(compact ? s.wrapCompact : null) }}>
      {!compact && (
        <div style={s.header}>
          <div style={{ minWidth: 0 }}>
            <p style={s.title}>{C('title', undefined, lang)}</p>
            <p style={s.subtitle}>{C('subtitle', undefined, lang)}</p>
          </div>
          <button type="button" style={s.pill} onClick={() => setReloadKey(k => k + 1)}>{C('refresh', undefined, lang)}</button>
        </div>
      )}

      {error && (
        <div style={s.card}>
          <p style={s.empty}>{C('loadError', undefined, lang)}</p>
          <button type="button" style={s.pill} onClick={() => setReloadKey(k => k + 1)}>{C('retry', undefined, lang)}</button>
        </div>
      )}
      {!error && !data && <p style={s.empty}>{t('admin.loading', undefined, lang)}</p>}

      {!error && data && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, opacity: stale ? .5 : 1 }}>
          <div style={s.tabs} role="group" aria-label={C('monthLabel', undefined, lang)}>
            {[...data.history].reverse().map(h => (
              <button key={h.month} type="button" aria-pressed={data.month === h.month} style={{ ...s.tab, ...(data.month === h.month ? s.tabOn : null) }} onClick={() => setMonth(h.month)}>
                {monthLabel(h.month, lang)}{h.month === data.currentMonth ? ` · ${C('thisMonth', undefined, lang)}` : ''}
              </button>
            ))}
          </div>

          <div style={{ ...s.stats, ...(compact ? s.statsCompact : null) }}>
            {stats.map(([label, value, sub]) => (
              <div key={label} style={s.stat}>
                <p style={s.statValue}>{value}</p>
                <p style={s.statLabel}>{label}</p>
                {sub && <p style={s.statSub}>{sub}</p>}
              </div>
            ))}
          </div>

          <div style={s.card}>
            <p style={s.kicker}>{C('groupTitle', { month: monthLabel(data.month, lang, true) }, lang)}</p>
            {data.byGroup.length === 0 ? <p style={s.note}>{C('groupEmpty', undefined, lang)}</p> : (
              <ul style={s.list}>
                {[...data.byGroup].sort((a, b) => b.costMicros - a.costMicros).map(g => (
                  <li key={g.group} style={s.groupRow}>
                    <div style={s.rowTop}>
                      <div style={s.rowMain}>
                        <p style={s.name}>{C(`group_${g.group}`, undefined, lang)}</p>
                        <p style={s.groupHint}>{C(`groupHint_${g.group}`, undefined, lang)}</p>
                      </div>
                      <div style={s.rowRight}>
                        <p style={s.cost}>{usd(g.costMicros, lang)}</p>
                        <p style={s.rightBottom}>{count(g.calls, 'callsOne', 'callsMany', lang)} · {count(g.people, 'peopleOne', 'peopleMany', lang)}</p>
                      </div>
                    </div>
                    <div style={s.track}><span style={{ ...s.fill, width: `${Math.max(1.5, Math.round((g.costMicros / maxGroup) * 100))}%`, background: 'var(--bento-accent)' }} /></div>
                  </li>
                ))}
              </ul>
            )}
            {data.undetailedMicros > 0 && <p style={{ ...s.note, margin: '10px 0 0' }}>{C('undetailedNote', { value: usd(data.undetailedMicros, lang) }, lang)}</p>}
          </div>

          <div style={s.card}>
            <p style={s.kicker}>{C('listTitle', { month: monthLabel(data.month, lang, true) }, lang)}</p>
            <p style={s.note}>{C('listNote', { limit: usd(data.budgetMicros, lang), max: data.maxStudies }, lang)}</p>
            {data.people.length === 0 ? <p style={s.empty}>{C('empty', undefined, lang)}</p> : (
              <ul style={s.list}>
                {data.people.map((p, i) => {
                  const pct = Math.min(100, p.budgetPct)
                  const tone = p.budgetPct >= 100 ? '#B3261E' : p.budgetPct >= 80 ? '#B26A00' : 'var(--bento-accent)'
                  const chips = [
                    p.status ? [t(`admin.recent.status_${p.status}`, undefined, lang), p.status === 'paid' ? 'good' : null] : [C('deleted', undefined, lang), 'muted'],
                    p.studies ? [`${count(p.studies, 'studiesOne', 'studiesMany', lang)}${p.studiesAtLimit ? ` · ${C('studiesLimit', undefined, lang)}` : ''}`, p.studiesAtLimit ? 'warn' : null] : null,
                    p.questions ? [count(p.questions, 'questionsOne', 'questionsMany', lang)] : null,
                    p.voice ? [count(p.voice, 'voiceOne', 'voiceMany', lang)] : null,
                    p.studiesSaved ? [count(p.studiesSaved, 'savedOne', 'savedMany', lang), 'muted'] : null,
                  ].filter(Boolean)
                  return (
                    <li key={p.userId} style={{ ...s.row, ...(i === data.people.length - 1 ? { borderBottom: 'none' } : null) }}>
                      <div style={s.rowTop}>
                        <div style={s.rowMain}>
                          <p style={s.name}>{p.name || p.email || C('deletedName', undefined, lang)}</p>
                          {p.email && p.name && <a href={`mailto:${p.email}`} style={s.email}>{p.email}</a>}
                        </div>
                        <div style={s.rowRight}>
                          <p style={s.cost}>{usd(p.costMicros, lang)}</p>
                          <p style={s.rightBottom}>{C('ofLimit', { pct: p.budgetPct }, lang)} · {count(p.calls, 'callsOne', 'callsMany', lang)}</p>
                        </div>
                      </div>
                      <div style={s.track} role="img" aria-label={C('ofLimit', { pct: p.budgetPct }, lang)}><span style={{ ...s.fill, width: `${Math.max(p.costMicros ? 1.5 : 0, pct)}%`, background: tone }} /></div>
                      {p.byGroup.length > 0 && (
                        <p style={s.split}>
                          {[...p.byGroup.map(g => `${C(`group_${g.group}`, undefined, lang)} ${usd(g.costMicros, lang)}`), p.undetailedMicros > 0 ? `${C('undetailed', undefined, lang)} ${usd(p.undetailedMicros, lang)}` : null].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      <div style={s.chips}>
                        {chips.map(([label, chipTone]) => (
                          <span key={label} style={{ ...s.chip, ...(chipTone === 'good' ? s.chipGood : chipTone === 'warn' ? s.chipWarn : chipTone === 'muted' ? s.chipMuted : null) }}>{label}</span>
                        ))}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          <div style={s.card}>
            <p style={s.kicker}>{C('chartTitle', undefined, lang)}</p>
            <div style={s.chart} role="img" aria-label={C('chartAria', { list: data.history.map(h => `${h.month}: ${usd(h.costMicros, lang)}`).join(', ') }, lang)}>
              {data.history.map(h => (
                <div key={h.month} style={s.barCol}>
                  <span style={s.barValue}>{usd(h.costMicros, lang)}</span>
                  <span style={{ ...s.bar, height: Math.max(3, Math.round((h.costMicros / maxMonth) * 64)), background: h.costMicros ? (h.month === data.month ? 'var(--bento-accent)' : 'var(--bento-divider)') : 'var(--bento-line)' }} />
                  <span style={s.barLabel}>{monthLabel(h.month, lang)}</span>
                  <span style={s.barDate}>{C('chartPeople', { people: h.people, studies: h.studies }, lang)}</span>
                </div>
              ))}
            </div>
          </div>

          <div style={s.card}>
            <p style={s.kicker}>{C('readTitle', undefined, lang)}</p>
            <p style={s.note}>{C('read1', undefined, lang)}</p>
            <p style={s.note}>{C('read2', undefined, lang)}</p>
            <p style={{ ...s.note, margin: 0 }}>{C('read3', undefined, lang)}</p>
          </div>
          {compact && <button type="button" style={{ ...s.pill, alignSelf: 'center' }} onClick={() => setReloadKey(k => k + 1)}>{C('refresh', undefined, lang)}</button>}
        </div>
      )}
    </div>
  )
}

const s = {
  wrap: { display: 'flex', flexDirection: 'column', gap: 14, padding: '28px 32px 40px', fontFamily: FONT, maxWidth: 980 },
  wrapCompact: { padding: '14px 16px 32px', maxWidth: 'none' },
  header: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 },
  title: { fontSize: 24, fontWeight: 800, letterSpacing: '-.8px', color: 'var(--bento-ink)', margin: '0 0 4px' },
  subtitle: { fontSize: 13.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)', margin: 0 },
  pill: { border: 'none', background: 'var(--bento-card)', borderRadius: 12, padding: '0 16px', minHeight: 44, cursor: 'pointer', fontFamily: FONT, fontSize: 13, fontWeight: 700, color: 'var(--bento-ink)', flexShrink: 0 },
  stats: { display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10 },
  statsCompact: { gridTemplateColumns: 'repeat(2, 1fr)' },
  stat: { borderRadius: 18, background: 'var(--bento-card)', padding: '14px 16px', minWidth: 0 },
  statValue: { fontSize: 24, fontWeight: 800, lineHeight: 1.05, letterSpacing: '-.9px', color: 'var(--bento-ink)', margin: '0 0 6px', whiteSpace: 'nowrap' },
  statLabel: { fontSize: 11.5, fontWeight: 700, lineHeight: 1.3, color: 'var(--bento-t2)', margin: 0 },
  statSub: { fontSize: 11, fontWeight: 500, lineHeight: 1.3, color: 'var(--bento-t3)', margin: '3px 0 0' },
  tabs: { display: 'flex', gap: 6, flexWrap: 'wrap' },
  tab: { border: 'none', background: 'var(--bento-card)', borderRadius: 99, padding: '0 14px', minHeight: 40, cursor: 'pointer', fontFamily: FONT, fontSize: 13, fontWeight: 700, color: 'var(--bento-t2)' },
  tabOn: { background: 'var(--bento-ink)', color: '#fff' },
  card: { borderRadius: 22, background: 'var(--bento-card)', padding: '16px 18px' },
  kicker: { fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t3)', margin: '0 0 12px' },
  note: { fontSize: 12, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)', margin: '0 0 6px' },
  empty: { fontSize: 13.5, fontWeight: 500, color: 'var(--bento-t3)', margin: '10px 0' },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  row: { padding: '12px 0', borderBottom: '1px solid var(--bento-line)' },
  rowTop: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, margin: '0 0 8px' },
  rowMain: { minWidth: 0, flex: 1 },
  name: { fontSize: 14.5, fontWeight: 700, lineHeight: 1.25, color: 'var(--bento-ink)', margin: 0, overflowWrap: 'anywhere' },
  email: { display: 'block', fontSize: 12.5, fontWeight: 500, color: 'var(--bento-t3)', textDecoration: 'none', margin: '2px 0 0', overflowWrap: 'anywhere' },
  rowRight: { flexShrink: 0, textAlign: 'right' },
  cost: { fontSize: 15, fontWeight: 800, color: 'var(--bento-ink)', margin: '0 0 3px', whiteSpace: 'nowrap' },
  rightBottom: { fontSize: 11.5, fontWeight: 500, lineHeight: 1.35, color: 'var(--bento-t3)', margin: 0 },
  split: { fontSize: 12, fontWeight: 600, lineHeight: 1.45, color: 'var(--bento-t2)', margin: '8px 0 0' },
  groupRow: { padding: '10px 0' },
  groupHint: { fontSize: 12, fontWeight: 500, lineHeight: 1.35, color: 'var(--bento-t3)', margin: '2px 0 0' },
  track: { height: 8, borderRadius: 99, background: 'var(--bento-line)', overflow: 'hidden' },
  fill: { display: 'block', height: '100%', borderRadius: 99 },
  chips: { display: 'flex', gap: 5, flexWrap: 'wrap', margin: '9px 0 0' },
  chip: { borderRadius: 99, background: 'var(--bento-line)', padding: '3px 9px', fontSize: 11, fontWeight: 700, color: 'var(--bento-t2)' },
  chipGood: { background: 'rgba(46,125,50,.14)', color: '#2E7D32' },
  chipWarn: { background: 'rgba(178,106,0,.14)', color: '#8A5200' },
  chipMuted: { background: 'transparent', border: '1px dashed var(--bento-divider)', color: 'var(--bento-t3)' },
  chart: { display: 'flex', alignItems: 'flex-end', gap: 6 },
  barCol: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 },
  barValue: { fontSize: 10.5, fontWeight: 800, color: 'var(--bento-ink)', whiteSpace: 'nowrap' },
  bar: { width: '100%', maxWidth: 64, borderRadius: 6 },
  barLabel: { fontSize: 11, fontWeight: 700, color: 'var(--bento-t2)' },
  barDate: { fontSize: 9.5, fontWeight: 600, color: 'var(--bento-t4)', textAlign: 'center', lineHeight: 1.25 },
}
