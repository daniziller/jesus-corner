// RecentSection.jsx — "Assinaturas e cadastros": quem assinou, cancelou,
// está em teste grátis, ganhou acesso e se cadastrou por último, com nome,
// e-mail e data. Aparece no painel do computador (AdminScreen, seção
// "subscriptions") e no do celular (AdminMobileShell, Mais → Assinaturas,
// com `compact`). Dados de /api/admin/recent (api/_lib/recentActivity.js).
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { getAdminRecent } from './adminStore'
import PessoaNome from './PessoaNome'
import { formatAmount } from '../billing/formatAmount'

const R = (key, vars, lang) => t(`admin.recent.${key}`, vars, lang)
const TABS = ['subscribers', 'cancellations', 'trials', 'grants', 'signups']
const FONT = 'var(--font-bento)'

function dateTime(iso, lang) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
function dateOnly(iso, lang) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
}
function price(row, lang) {
  if (row.amountCents == null || !row.currency) return null
  const per = row.plan === 'annual' ? R('perYear', undefined, lang) : row.plan === 'monthly' ? R('perMonth', undefined, lang) : ''
  return `${formatAmount(row.amountCents, row.currency)}${per}`
}

export default function RecentSection({ lang, compact = false }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const [tab, setTab] = useState('subscribers')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let alive = true
    setError(false)
    getAdminRecent()
      .then(d => { if (alive) setData(d) })
      .catch(() => { if (alive) setError(true) })
    return () => { alive = false }
  }, [reloadKey])

  const totals = data?.totals
  const stats = totals ? [
    [R('statSubs7d', undefined, lang), totals.subscribers7d],
    [R('statSubs30d', undefined, lang), totals.subscribers30d],
    [R('statCancel30d', undefined, lang), totals.cancellations30d + totals.canceling],
    [R('statTrials', undefined, lang), totals.trialsActive],
    [R('statSignups7d', undefined, lang), totals.signups7d],
  ] : []

  const tabCount = id => (id === 'cancellations' ? (data?.cancellations.length ?? 0) + (data?.canceling.length ?? 0) : data?.[id]?.length ?? 0)

  return (
    <div style={{ ...s.wrap, ...(compact ? s.wrapCompact : null) }}>
      {!compact && (
        <div style={s.header}>
          <div style={{ minWidth: 0 }}>
            <p style={s.title}>{R('title', undefined, lang)}</p>
            <p style={s.subtitle}>{R('subtitle', undefined, lang)}</p>
          </div>
          <button type="button" style={s.refresh} onClick={() => setReloadKey(k => k + 1)}>{R('refresh', undefined, lang)}</button>
        </div>
      )}

      {error && (
        <div style={s.card}>
          <p style={s.empty}>{R('loadError', undefined, lang)}</p>
          <button type="button" style={s.refresh} onClick={() => setReloadKey(k => k + 1)}>{R('retry', undefined, lang)}</button>
        </div>
      )}
      {!error && !data && <p style={s.empty}>{t('admin.loading', undefined, lang)}</p>}

      {!error && data && (
        <>
          <div style={{ ...s.stats, ...(compact ? s.statsCompact : null) }}>
            {stats.map(([label, value]) => (
              <div key={label} style={s.stat}>
                <p style={s.statValue}>{value}</p>
                <p style={s.statLabel}>{label}</p>
              </div>
            ))}
          </div>

          <div style={s.tabs} role="tablist">
            {TABS.map(id => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} style={{ ...s.tab, ...(tab === id ? s.tabOn : null) }} onClick={() => setTab(id)}>
                {R(`tab_${id}`, undefined, lang)} <span style={{ opacity: .6 }}>{tabCount(id)}</span>
              </button>
            ))}
          </div>

          <div style={s.card}>
            <p style={s.note}>{R(`note_${tab}`, undefined, lang)}</p>
            {tab === 'subscribers' && <List lang={lang} rows={data.subscribers} right={row => [price(row, lang), dateTime(row.at, lang)]} chips={row => [[R(`plan_${row.plan ?? 'unknown'}`, undefined, lang)], [R(`store_${row.store ?? 'unknown'}`, undefined, lang)], row.state !== 'active' ? [R(`state_${row.state}`, undefined, lang), 'warn'] : null]} />}
            {tab === 'cancellations' && (
              <>
                {data.canceling.length > 0 && <p style={s.groupLabel}>{R('groupCanceling', undefined, lang)}</p>}
                {data.canceling.length > 0 && <List lang={lang} rows={data.canceling} hideEmpty right={row => [price(row, lang), R('until', { date: dateOnly(row.at, lang) }, lang)]} chips={row => [[R(`plan_${row.plan ?? 'unknown'}`, undefined, lang)], [R(`store_${row.store ?? 'unknown'}`, undefined, lang)]]} />}
                {data.canceling.length > 0 && <p style={s.groupLabel}>{R('groupCanceled', undefined, lang)}</p>}
                <List lang={lang} rows={data.cancellations} right={row => [price(row, lang), dateTime(row.at, lang)]} chips={row => [[R(`kind_${row.kind}`, undefined, lang), 'warn'], [R(`plan_${row.plan ?? 'unknown'}`, undefined, lang)], [R(`store_${row.store ?? 'unknown'}`, undefined, lang)]]} />
              </>
            )}
            {tab === 'trials' && <List lang={lang} rows={data.trials} right={row => [R('trialEnds', { date: dateOnly(row.endsAt, lang) }, lang), dateTime(row.at, lang)]} chips={row => [[R(`trial_${row.state}`, undefined, lang), row.state === 'converted' ? 'good' : row.state === 'ended' ? 'warn' : null]]} />}
            {tab === 'grants' && <List lang={lang} rows={data.grants} right={row => [row.endsAt ? R('until', { date: dateOnly(row.endsAt, lang) }, lang) : null, dateTime(row.at, lang)]} chips={row => [[R(`grant_${row.kind}`, undefined, lang)]]} />}
            {tab === 'signups' && <List lang={lang} rows={data.signups} right={row => [dateTime(row.at, lang), row.lastSeenAt ? R('lastSeen', { date: dateOnly(row.lastSeenAt, lang) }, lang) : '']} chips={row => [[R(`status_${row.status}`, undefined, lang), row.status === 'paid' ? 'good' : null], row.platform ? [R(`platform_${row.platform}`, undefined, lang)] : null, !row.confirmed ? [R('unconfirmed', undefined, lang), 'warn'] : null]} />}
          </div>
          {compact && <button type="button" style={{ ...s.refresh, alignSelf: 'center' }} onClick={() => setReloadKey(k => k + 1)}>{R('refresh', undefined, lang)}</button>}
        </>
      )}
    </div>
  )
}

function List({ lang, rows, right, chips, hideEmpty = false }) {
  if (!rows.length) return hideEmpty ? null : <p style={s.empty}>{R('empty', undefined, lang)}</p>
  return (
    <ul style={s.list}>
      {rows.map((row, i) => {
        const [top, bottom] = right(row)
        return (
          <li key={`${row.userId ?? 'x'}-${row.at}-${i}`} style={{ ...s.row, ...(i === rows.length - 1 ? { borderBottom: 'none' } : null) }}>
            <div style={s.rowMain}>
              <PessoaNome userId={row.userId} style={s.name}>{row.name || row.email || R('deletedAccount', undefined, lang)}</PessoaNome>
              {row.email && row.name && <a href={`mailto:${row.email}`} style={s.email}>{row.email}</a>}
              <div style={s.chips}>
                {chips(row).filter(Boolean).map(([label, tone]) => (
                  <span key={label} style={{ ...s.chip, ...(tone === 'good' ? s.chipGood : tone === 'warn' ? s.chipWarn : null) }}>{label}</span>
                ))}
              </div>
            </div>
            <div style={s.rowRight}>
              {top && <p style={s.rightTop}>{top}</p>}
              <p style={s.rightBottom}>{bottom}</p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

const s = {
  wrap: { display: 'flex', flexDirection: 'column', gap: 14, padding: '28px 32px 40px', fontFamily: FONT, maxWidth: 980 },
  wrapCompact: { padding: '14px 16px 32px', maxWidth: 'none' },
  header: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 },
  title: { fontSize: 24, fontWeight: 800, letterSpacing: '-.8px', color: 'var(--bento-ink)', margin: '0 0 4px' },
  subtitle: { fontSize: 13.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)', margin: 0 },
  refresh: { border: 'none', background: 'var(--bento-card)', borderRadius: 12, padding: '0 16px', minHeight: 44, cursor: 'pointer', fontFamily: FONT, fontSize: 13, fontWeight: 700, color: 'var(--bento-ink)', flexShrink: 0 },
  stats: { display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10 },
  statsCompact: { gridTemplateColumns: 'repeat(2, 1fr)' },
  stat: { borderRadius: 18, background: 'var(--bento-card)', padding: '14px 16px' },
  statValue: { fontSize: 26, fontWeight: 800, lineHeight: 1, letterSpacing: '-1px', color: 'var(--bento-ink)', margin: '0 0 6px' },
  statLabel: { fontSize: 11.5, fontWeight: 600, lineHeight: 1.3, color: 'var(--bento-t3)', margin: 0 },
  tabs: { display: 'flex', gap: 6, flexWrap: 'wrap' },
  tab: { border: 'none', background: 'var(--bento-card)', borderRadius: 99, padding: '0 14px', minHeight: 40, cursor: 'pointer', fontFamily: FONT, fontSize: 13, fontWeight: 700, color: 'var(--bento-t2)' },
  tabOn: { background: 'var(--bento-ink)', color: '#fff' },
  card: { borderRadius: 22, background: 'var(--bento-card)', padding: '16px 18px' },
  note: { fontSize: 12, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)', margin: '0 0 6px' },
  groupLabel: { fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t3)', margin: '14px 0 2px' },
  empty: { fontSize: 13.5, fontWeight: 500, color: 'var(--bento-t3)', margin: '10px 0' },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  row: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, padding: '12px 0', borderBottom: '1px solid var(--bento-line)' },
  rowMain: { minWidth: 0, flex: 1 },
  name: { fontSize: 14.5, fontWeight: 700, lineHeight: 1.25, color: 'var(--bento-ink)', margin: 0, overflowWrap: 'anywhere' },
  email: { display: 'block', fontSize: 12.5, fontWeight: 500, color: 'var(--bento-t3)', textDecoration: 'none', margin: '2px 0 0', overflowWrap: 'anywhere' },
  chips: { display: 'flex', gap: 5, flexWrap: 'wrap', margin: '7px 0 0' },
  chip: { borderRadius: 99, background: 'var(--bento-line)', padding: '3px 9px', fontSize: 11, fontWeight: 700, color: 'var(--bento-t2)' },
  chipGood: { background: 'rgba(46,125,50,.14)', color: '#2E7D32' },
  chipWarn: { background: 'rgba(240,102,43,.16)', color: '#B4481A' },
  rowRight: { flexShrink: 0, textAlign: 'right', maxWidth: '46%' },
  rightTop: { fontSize: 13.5, fontWeight: 800, color: 'var(--bento-ink)', margin: '0 0 3px' },
  rightBottom: { fontSize: 11.5, fontWeight: 500, lineHeight: 1.35, color: 'var(--bento-t3)', margin: 0 },
}
