// ActivitySection.jsx — "Atividade": quem usou o app hoje, em 7 ou em 30
// dias (o que leu, quanto tempo, último acesso), pessoas por dia nas
// últimas duas semanas e quem está parado há 7 dias ou mais. No painel do
// computador (AdminScreen, seção "activity") e no do celular (Mais →
// Atividade, com `compact`). Dados de /api/admin/activity
// (api/_lib/activityView.js).
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import PessoaNome from './PessoaNome'
import { getAdminActivity } from './adminStore'

const A = (key, vars, lang) => t(`admin.activity.${key}`, vars, lang)
const FONT = 'var(--font-bento)'
const PERIODS = [1, 7, 30]

function dateTime(iso, lang) {
  if (!iso) return A('never', undefined, lang)
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}
function minutesLabel(min) {
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`
}
function weekdayShort(dayKey, lang) {
  return new Date(`${dayKey}T12:00:00Z`).toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', { weekday: 'short', timeZone: 'UTC' }).replace('.', '').slice(0, 3)
}

export default function ActivitySection({ lang, compact = false }) {
  const [days, setDays] = useState(7)
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const [tab, setTab] = useState('active')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let alive = true
    setError(false)
    getAdminActivity({ days })
      .then(d => { if (alive) setData(d) })
      .catch(() => { if (alive) setError(true) })
    return () => { alive = false }
  }, [days, reloadKey])

  const totals = data?.totals
  const stale = data && data.days !== days
  const stats = totals ? [
    [A('statOpened', undefined, lang), totals.opened, A('statOpenedSub', { total: totals.accounts }, lang)],
    [A('statActive', undefined, lang), totals.activePeople, A('statActiveSub', undefined, lang)],
    [A('statChapters', undefined, lang), totals.chapters, null],
    [A('statTime', undefined, lang), minutesLabel(totals.minutes), null],
    [A('statInactive', undefined, lang), totals.inactive, A('statInactiveSub', { n: totals.inactivePremium }, lang)],
  ] : []
  const maxDay = Math.max(1, ...(data?.byDay ?? []).map(d => d.people))

  return (
    <div style={{ ...s.wrap, ...(compact ? s.wrapCompact : null) }}>
      {!compact && (
        <div style={s.header}>
          <div style={{ minWidth: 0 }}>
            <p style={s.title}>{A('title', undefined, lang)}</p>
            <p style={s.subtitle}>{A('subtitle', undefined, lang)}</p>
          </div>
          <button type="button" style={s.pill} onClick={() => setReloadKey(k => k + 1)}>{A('refresh', undefined, lang)}</button>
        </div>
      )}

      <div style={s.tabs} role="group" aria-label={A('periodLabel', undefined, lang)}>
        {PERIODS.map(p => (
          <button key={p} type="button" aria-pressed={days === p} style={{ ...s.tab, ...(days === p ? s.tabOn : null) }} onClick={() => setDays(p)}>
            {A(`period_${p}`, undefined, lang)}
          </button>
        ))}
      </div>

      {error && (
        <div style={s.card}>
          <p style={s.empty}>{A('loadError', undefined, lang)}</p>
          <button type="button" style={s.pill} onClick={() => setReloadKey(k => k + 1)}>{A('retry', undefined, lang)}</button>
        </div>
      )}
      {!error && !data && <p style={s.empty}>{t('admin.loading', undefined, lang)}</p>}

      {!error && data && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, opacity: stale ? .5 : 1 }}>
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
            <p style={s.kicker}>{A('chartTitle', undefined, lang)}</p>
            <div style={s.chart} role="img" aria-label={A('chartAria', { list: data.byDay.map(d => `${d.day}: ${d.people}`).join(', ') }, lang)}>
              {data.byDay.map(d => (
                <div key={d.day} style={s.barCol}>
                  <span style={s.barValue}>{d.people}</span>
                  <span style={{ ...s.bar, height: Math.max(3, Math.round((d.people / maxDay) * 64)), background: d.people ? 'var(--bento-accent)' : 'var(--bento-line)' }} />
                  <span style={s.barLabel}>{weekdayShort(d.day, lang)}</span>
                  <span style={s.barDate}>{d.day.slice(8, 10)}</span>
                </div>
              ))}
            </div>
            <p style={s.note}>{A('chartNote', undefined, lang)}</p>
          </div>

          <div style={s.tabs} role="tablist">
            {[['active', totals.opened], ['inactive', totals.inactive]].map(([id, n]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} style={{ ...s.tab, ...(tab === id ? s.tabOn : null) }} onClick={() => setTab(id)}>
                {A(`tab_${id}`, undefined, lang)} <span style={{ opacity: .6 }}>{n}</span>
              </button>
            ))}
          </div>

          <div style={s.card}>
            <p style={s.note}>{A(`note_${tab}`, undefined, lang)}</p>
            {tab === 'active' && (data.active.length === 0 ? <p style={s.empty}>{A('emptyActive', undefined, lang)}</p> : (
              <ul style={s.list}>
                {data.active.map((row, i) => (
                  <li key={row.userId} style={{ ...s.row, ...(i === data.active.length - 1 ? { borderBottom: 'none' } : null) }}>
                    <Who row={row} lang={lang} extra={row.openedOnly ? [[A('openedOnly', undefined, lang), 'muted']] : [
                      [A(row.daysActive === 1 ? 'daysOne' : 'daysMany', { n: row.daysActive }, lang)],
                      row.chapters ? [A(row.chapters === 1 ? 'chaptersOne' : 'chaptersMany', { n: row.chapters }, lang)] : null,
                      row.minutesTotal ? [minutesLabel(row.minutesTotal)] : null,
                    ]} />
                    <div style={s.rowRight}>
                      <p style={s.rightTop}>{dateTime(row.lastAt, lang)}</p>
                      {row.lastChapter && <p style={s.rightBottom}>{A('lastRead', { ref: row.lastChapter }, lang)}</p>}
                      {row.minutesTotal > 0 && <p style={s.rightBottom}>{A('split', { prayer: row.minutes.prayer, reading: row.minutes.reading, reflection: row.minutes.reflection }, lang)}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            ))}
            {tab === 'inactive' && (data.inactive.length === 0 ? <p style={s.empty}>{A('emptyInactive', undefined, lang)}</p> : (
              <ul style={s.list}>
                {data.inactive.map((row, i) => (
                  <li key={row.userId} style={{ ...s.row, ...(i === data.inactive.length - 1 ? { borderBottom: 'none' } : null) }}>
                    <Who row={row} lang={lang} extra={[]} />
                    <div style={s.rowRight}>
                      <p style={s.rightTop}>{row.daysSince == null ? A('never', undefined, lang) : A('daysAgo', { n: row.daysSince }, lang)}</p>
                      <p style={s.rightBottom}>{dateTime(row.lastAt, lang)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ))}
          </div>
          {compact && <button type="button" style={{ ...s.pill, alignSelf: 'center' }} onClick={() => setReloadKey(k => k + 1)}>{A('refresh', undefined, lang)}</button>}
        </div>
      )}
    </div>
  )
}

function Who({ row, lang, extra }) {
  const R = key => t(`admin.recent.${key}`, undefined, lang)
  const chips = [
    [R(`status_${row.status}`), row.status === 'paid' ? 'good' : null],
    row.platform ? [R(`platform_${row.platform}`)] : null,
    ...extra,
  ].filter(Boolean)
  return (
    <div style={s.rowMain}>
      <PessoaNome userId={row.userId} style={s.name}>{row.name || row.email}</PessoaNome>
      {row.email && row.name && <a href={`mailto:${row.email}`} style={s.email}>{row.email}</a>}
      <div style={s.chips}>
        {chips.map(([label, tone]) => (
          <span key={label} style={{ ...s.chip, ...(tone === 'good' ? s.chipGood : tone === 'muted' ? s.chipMuted : null) }}>{label}</span>
        ))}
      </div>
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
  stat: { borderRadius: 18, background: 'var(--bento-card)', padding: '14px 16px' },
  statValue: { fontSize: 26, fontWeight: 800, lineHeight: 1, letterSpacing: '-1px', color: 'var(--bento-ink)', margin: '0 0 6px' },
  statLabel: { fontSize: 11.5, fontWeight: 700, lineHeight: 1.3, color: 'var(--bento-t2)', margin: 0 },
  statSub: { fontSize: 11, fontWeight: 500, lineHeight: 1.3, color: 'var(--bento-t3)', margin: '3px 0 0' },
  tabs: { display: 'flex', gap: 6, flexWrap: 'wrap' },
  tab: { border: 'none', background: 'var(--bento-card)', borderRadius: 99, padding: '0 14px', minHeight: 40, cursor: 'pointer', fontFamily: FONT, fontSize: 13, fontWeight: 700, color: 'var(--bento-t2)' },
  tabOn: { background: 'var(--bento-ink)', color: '#fff' },
  card: { borderRadius: 22, background: 'var(--bento-card)', padding: '16px 18px' },
  kicker: { fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t3)', margin: '0 0 12px' },
  chart: { display: 'flex', alignItems: 'flex-end', gap: 4, margin: '0 0 10px' },
  barCol: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 },
  barValue: { fontSize: 11, fontWeight: 800, color: 'var(--bento-ink)' },
  bar: { width: '100%', maxWidth: 36, borderRadius: 6 },
  barLabel: { fontSize: 9.5, fontWeight: 600, color: 'var(--bento-t3)', textTransform: 'lowercase' },
  barDate: { fontSize: 9.5, fontWeight: 600, color: 'var(--bento-t4)' },
  note: { fontSize: 12, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)', margin: '0 0 6px' },
  empty: { fontSize: 13.5, fontWeight: 500, color: 'var(--bento-t3)', margin: '10px 0' },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  row: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, padding: '12px 0', borderBottom: '1px solid var(--bento-line)' },
  rowMain: { minWidth: 0, flex: 1 },
  name: { fontSize: 14.5, fontWeight: 700, lineHeight: 1.25, color: 'var(--bento-ink)', margin: 0, overflowWrap: 'anywhere' },
  email: { display: 'block', fontSize: 12.5, fontWeight: 500, color: 'var(--bento-t3)', textDecoration: 'none', margin: '2px 0 0', overflowWrap: 'anywhere' },
  chips: { display: 'flex', gap: 5, flexWrap: 'wrap', margin: '7px 0 0' },
  chip: { borderRadius: 99, background: 'var(--bento-line)', padding: '3px 9px', fontSize: 11, fontWeight: 700, color: 'var(--bento-t2)' },
  chipGood: { background: 'rgba(46,125,50,.14)', color: '#2E7D32' },
  chipMuted: { background: 'transparent', border: '1px dashed var(--bento-divider)', color: 'var(--bento-t3)' },
  rowRight: { flexShrink: 0, textAlign: 'right', maxWidth: '46%' },
  rightTop: { fontSize: 13, fontWeight: 800, color: 'var(--bento-ink)', margin: '0 0 3px' },
  rightBottom: { fontSize: 11.5, fontWeight: 500, lineHeight: 1.35, color: 'var(--bento-t3)', margin: 0 },
}
