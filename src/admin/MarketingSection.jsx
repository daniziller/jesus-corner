// MarketingSection.jsx — aba Marketing do painel: os números que a agência
// de marketing precisa (cadastros e origem, uso e retenção, funil do começo
// do app, testes grátis e assinantes). Só totais e porcentagens: nenhum
// nome, e-mail ou valor em dinheiro — o servidor (api/admin/marketing.js)
// nem manda esses dados. Aparece no painel do admin e no da agência
// (CampaignsPanelScreen), no computador e no celular (`compact`).
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { getAdminMarketing } from './adminStore'
import PeriodPicker from './PeriodPicker'
import { periodBody } from './periodMath'

const FONT = 'var(--font-bento)'
const PERIODS = [7, 30, 90]
const PLATFORMS = ['web', 'google_play', 'app_store', 'unknown']

// `fetchMarketing`: a pré-visualização em dev/marketing.jsx passa dados de exemplo.
export default function MarketingSection({ lang, compact = false, fetchMarketing = getAdminMarketing }) {
  const M = (key, vars) => t(`admin.marketing.${key}`, vars, lang)
  const nf = n => (n == null ? '—' : Number(n).toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR'))
  const pf = p => (p == null ? '—' : `${p}%`)
  // Período: { days } | { month: true } | { from, to } (periodMath.js).
  const [period, setPeriod] = useState({ days: 30 })
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let cancelled = false
    setError(false)
    fetchMarketing(periodBody(period))
      .then(d => { if (!cancelled) setData(d) })
      .catch(() => { if (!cancelled) setError(true) })
    return () => { cancelled = true }
  }, [period])

  const grid = compact ? s.gridCompact : s.grid
  // O período por extenso nos títulos: "últimos 30 dias", "este mês", "01/12/2026 a 15/12/2026".
  const df = day => { const [y, m, d] = String(day).split('-'); return lang === 'en' ? `${m}/${d}/${y}` : `${d}/${m}/${y}` }
  const pd = data?.period
  const periodText = !pd ? '' : pd.kind === 'month' ? t('admin.period.thisMonth', null, lang)
    : pd.kind === 'range' ? t('admin.period.rangeShort', { from: df(pd.since), to: df(pd.until) }, lang)
      : t('admin.period.lastDays', { n: data.days }, lang)
  const sg = data?.signups
  const maxDay = sg ? Math.max(1, ...sg.byDay.map(d => d.count)) : 1
  const platformTotal = sg ? PLATFORMS.reduce((n, p) => n + (sg.byPlatform[p] ?? 0), 0) : 0

  return (
    <div style={{ ...s.body, ...(compact ? s.bodyCompact : null) }}>
      <div>
        <h1 style={s.title}>{M('title')}</h1>
        <p style={s.subtitle}>{M('subtitle')}</p>
      </div>
      <PeriodPicker lang={lang} presets={PERIODS} presetLabel={p => M(`period.${p}`)} value={period} onChange={setPeriod} resolved={data?.period} />

      {error && <p style={s.note}>{M('loadError')}</p>}
      {!data && !error && <p style={s.note}>{M('loading')}</p>}

      {data && (
        <>
          {/* Cadastros e origem */}
          <section style={s.card}>
            <p style={s.kicker}>{M('signupsTitle')}</p>
            <div style={grid}>
              <div>
                <p style={s.big}>{nf(sg.inPeriod)}</p>
                <p style={s.sub}>{M('signupsInPeriod', { period: periodText })}</p>
                <p style={s.subMuted}>
                  {sg.changePct == null ? M('signupsNoCompare')
                    : M(sg.changePct >= 0 ? 'signupsUp' : 'signupsDown', { pct: Math.abs(sg.changePct), prev: nf(sg.prevPeriod) })}
                </p>
                <p style={s.subMuted}>{M('signupsTotal', { n: nf(sg.total) })}</p>
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={s.bars} aria-label={M('signupsByDay')}>
                  {sg.byDay.map(d => (
                    <div key={d.day} title={`${d.day}: ${d.count}`} style={{ ...s.bar, height: `${Math.max(4, Math.round((d.count / maxDay) * 100))}%` }} />
                  ))}
                </div>
                <p style={s.subMuted}>{M('signupsByDay')}</p>
              </div>
            </div>
            <p style={{ ...s.kicker, marginTop: 16 }}>{M('originTitle')}</p>
            <div style={s.originRow}>
              {PLATFORMS.filter(p => p !== 'unknown' || sg.byPlatform.unknown > 0).map(p => (
                <div key={p} style={s.originCell}>
                  <p style={s.originValue}>{pf(platformTotal ? Math.round(((sg.byPlatform[p] ?? 0) / platformTotal) * 100) : null)}</p>
                  <p style={s.subMuted}>{M(`platform.${p}`)} · {nf(sg.byPlatform[p] ?? 0)}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Uso */}
          <section style={s.card}>
            <p style={s.kicker}>{M('usageTitle')}</p>
            <div style={s.tiles}>
              <Tile label={M('onlineNow')} value={nf(data.usage.onlineNow)} />
              <Tile label={M('activeToday')} value={nf(data.usage.activeToday)} />
              <Tile label={M('active7d')} value={nf(data.usage.active7d)} />
              <Tile label={M('active30d')} value={nf(data.usage.active30d)} />
              <Tile label={M('stickiness')} value={pf(data.usage.stickinessPct)} />
            </div>
            <p style={s.subMuted}>{M('usageHint')}</p>
          </section>

          {/* Retenção */}
          <section style={s.card}>
            <p style={s.kicker}>{M('retentionTitle')}</p>
            <div style={s.tiles}>
              {['d1', 'd3', 'd7'].map(k => (
                <Tile key={k} label={M(`ret.${k}`)} value={pf(data.retention[k].pct)} sub={M('retBase', { n: nf(data.retention[k].base) })} />
              ))}
            </div>
            <p style={s.subMuted}>{M('retentionHint', { days: data.retention.windowDays })}</p>
            <div style={{ overflowX: 'auto', marginTop: 12 }}>
              <table style={s.table}>
                <thead>
                  <tr>
                    <th style={s.th}>{M('cohortWeek')}</th>
                    <th style={s.thNum}>{M('cohortSize')}</th>
                    {[1, 2, 3, 4].map(k => <th key={k} style={s.thNum}>{M('cohortWeekN', { n: k })}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {data.retention.cohorts.map(c => (
                    <tr key={c.weekStart}>
                      <td style={s.td}>{new Date(`${c.weekStart}T12:00:00Z`).toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', { day: '2-digit', month: 'short' })}</td>
                      <td style={s.tdNum}>{nf(c.size)}</td>
                      {c.weeks.map((w, i) => (
                        <td key={i} style={{ ...s.tdNum, background: w == null ? 'transparent' : `rgba(212,160,23,${Math.min(0.85, 0.08 + w / 110)})` }}>{c.size === 0 ? '' : pf(w)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p style={s.subMuted}>{M('cohortHint')}</p>
          </section>

          {/* Funil do começo */}
          <section style={s.card}>
            <p style={s.kicker}>{M('funnelTitle', { period: periodText })}</p>
            {data.funnel.map(f => (
              <div key={f.step} style={s.funnelRow}>
                <span style={s.funnelLabel}>{M(`funnel.${f.step}`)}</span>
                <div style={s.funnelTrack}><div style={{ ...s.funnelFill, width: `${f.pct ?? 0}%` }} /></div>
                <span style={s.funnelValue}>{nf(f.count)} · {pf(f.pct)}</span>
              </div>
            ))}
            <p style={s.subMuted}>{M('funnelHint')}</p>
          </section>

          {/* Testes grátis e assinantes */}
          <section style={s.card}>
            <p style={s.kicker}>{M('premiumTitle', { period: periodText })}</p>
            <div style={s.tiles}>
              <Tile label={M('trialsStarted')} value={nf(data.premium.trialsStarted)} />
              <Tile label={M('trialsActive')} value={nf(data.premium.trialsActive)} />
              <Tile label={M('conversion')} value={pf(data.premium.conversionPct)} sub={M('conversionOf', { n: nf(data.premium.trialsConverted), total: nf(data.premium.trialsEnded) })} />
              <Tile label={M('newSubscribers')} value={nf(data.premium.newSubscribers)} />
              <Tile label={M('subscribersActive')} value={nf(data.premium.subscribersActive)} />
            </div>
            <p style={s.subMuted}>{M('premiumHint')}</p>
          </section>
        </>
      )}
    </div>
  )
}

function Tile({ label, value, sub }) {
  return (
    <div style={s.tile}>
      <p style={s.tileValue}>{value}</p>
      <p style={s.tileLabel}>{label}</p>
      {sub && <p style={s.tileSub}>{sub}</p>}
    </div>
  )
}

const s = {
  body: { padding: '24px 28px 32px', display: 'flex', flexDirection: 'column', gap: 14, fontFamily: FONT },
  bodyCompact: { padding: '16px 14px 28px' },
  title: { font: `800 24px/1.1 ${FONT}`, letterSpacing: '-.9px', color: 'var(--bento-ink)', margin: 0 },
  subtitle: { font: `500 12.5px/1.4 ${FONT}`, color: 'var(--bento-t3)', margin: '5px 0 0' },
  chips: { display: 'flex', gap: 6, flexWrap: 'wrap' },
  chip: { border: 'none', background: 'var(--bento-card)', borderRadius: 10, padding: '8px 14px', font: `700 12px/1 ${FONT}`, color: 'var(--bento-t3)', cursor: 'pointer' },
  chipOn: { background: 'var(--bento-ink)', color: '#fff' },
  note: { font: `500 13px/1.4 ${FONT}`, color: 'var(--bento-t3)', margin: 0 },
  card: { borderRadius: 22, background: 'var(--bento-card)', padding: 18 },
  kicker: { font: `800 10.5px/1 ${FONT}`, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t3)', margin: '0 0 12px' },
  grid: { display: 'grid', gridTemplateColumns: 'minmax(180px, 1fr) 2.6fr', gap: 20, alignItems: 'end' },
  gridCompact: { display: 'grid', gridTemplateColumns: '1fr', gap: 14 },
  big: { font: `800 40px/1 ${FONT}`, letterSpacing: '-1.5px', color: 'var(--bento-ink)', margin: '0 0 6px' },
  sub: { font: `600 13px/1.35 ${FONT}`, color: 'var(--bento-t2)', margin: '0 0 4px' },
  subMuted: { font: `500 11.5px/1.45 ${FONT}`, color: 'var(--bento-t3)', margin: '6px 0 0' },
  bars: { display: 'flex', alignItems: 'flex-end', gap: 2, height: 96 },
  bar: { flex: 1, minWidth: 2, borderRadius: 3, background: 'var(--bento-ink)' },
  originRow: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 },
  originCell: { borderRadius: 14, background: 'var(--bento-line)', padding: '12px 14px' },
  originValue: { font: `800 22px/1 ${FONT}`, color: 'var(--bento-ink)', margin: 0 },
  tiles: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 },
  tile: { borderRadius: 14, background: 'var(--bento-line)', padding: '12px 14px' },
  tileValue: { font: `800 24px/1 ${FONT}`, letterSpacing: '-.6px', color: 'var(--bento-ink)', margin: 0 },
  tileLabel: { font: `700 12px/1.3 ${FONT}`, color: 'var(--bento-t2)', margin: '6px 0 0' },
  tileSub: { font: `500 11px/1.3 ${FONT}`, color: 'var(--bento-t3)', margin: '3px 0 0' },
  table: { borderCollapse: 'separate', borderSpacing: 3, width: '100%', minWidth: 420 },
  th: { font: `700 11px/1.2 ${FONT}`, color: 'var(--bento-t3)', textAlign: 'left', padding: '4px 6px' },
  thNum: { font: `700 11px/1.2 ${FONT}`, color: 'var(--bento-t3)', textAlign: 'center', padding: '4px 6px' },
  td: { font: `600 12.5px/1.2 ${FONT}`, color: 'var(--bento-t2)', padding: '7px 6px', whiteSpace: 'nowrap' },
  tdNum: { font: `700 12.5px/1.2 ${FONT}`, color: 'var(--bento-ink)', textAlign: 'center', padding: '7px 6px', borderRadius: 6 },
  funnelRow: { display: 'grid', gridTemplateColumns: 'minmax(120px, 1.2fr) 2fr auto', alignItems: 'center', gap: 10, padding: '6px 0' },
  funnelLabel: { font: `600 13px/1.3 ${FONT}`, color: 'var(--bento-t2)' },
  funnelTrack: { height: 10, borderRadius: 99, background: 'var(--bento-line)', overflow: 'hidden' },
  funnelFill: { height: '100%', borderRadius: 99, background: 'var(--bento-accent)' },
  funnelValue: { font: `700 12.5px/1 ${FONT}`, color: 'var(--bento-ink)', whiteSpace: 'nowrap' },
}
