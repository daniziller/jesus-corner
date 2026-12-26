// OnboardingSection.jsx — "Onboarding": onde as pessoas param, tela a
// tela, da boas-vindas até a conta criada. Período (7, 30 ou 90 dias) e
// idioma (todos, português, inglês) e onde abriu (web, Android, iPhone). No painel do computador
// (AdminScreen, seção "onboarding") e no do celular (Mais → Onboarding,
// com `compact`). Dados de /api/admin/onboarding
// (api/_lib/onboardingView.js) — sessões anônimas, sem nomes.
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { getAdminOnboarding } from './adminStore'

const O = (key, vars, lang) => t(`admin.onboardingView.${key}`, vars, lang)
const FONT = 'var(--font-bento)'
const PERIODS = [7, 30, 90]
const LANGS = ['all', 'pt', 'en']
// Onde a pessoa abriu (2026-12-26, migration 0127). Os eventos de antes não
// dizem: só entram em "Todas".
const PLATFORM_TABS = ['all', 'web', 'google_play', 'app_store']

function weekdayShort(dayKey, lang) {
  return new Date(`${dayKey}T12:00:00Z`).toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', { weekday: 'short', timeZone: 'UTC' }).replace('.', '').slice(0, 3)
}

export default function OnboardingSection({ lang, compact = false }) {
  const [days, setDays] = useState(30)
  const [who, setWho] = useState('all')
  const [platform, setPlatform] = useState('all')
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let alive = true
    setError(false)
    getAdminOnboarding({ days })
      .then(d => { if (alive) setData(d) })
      .catch(() => { if (alive) setError(true) })
    return () => { alive = false }
  }, [days, reloadKey])

  const funnelOf = (p, l) => (p === 'all' ? data?.[l] : data?.byPlatform?.[p]?.[l])
  const f = funnelOf(platform, who)
  const stale = data && data.days !== days
  const stats = f ? [
    [O('statStarted', undefined, lang), f.started, f.wentToLogin ? O('statStartedSub', { n: f.wentToLogin }, lang) : null],
    [O('statPassed', undefined, lang), f.passedWelcome, O('pctOfStarted', { pct: f.started ? Math.round((f.passedWelcome / f.started) * 100) : 0 }, lang)],
    [O('statCompleted', undefined, lang), f.completed, O('pctOfStarted', { pct: f.completedPct }, lang)],
    [O('statCheckout', undefined, lang), f.checkout, null],
    [O('statDrop', undefined, lang), f.biggestDrop ? O(`stage_${f.biggestDrop.stage}`, undefined, lang) : '—', f.biggestDrop ? O('statDropSub', { n: f.biggestDrop.stopped, pct: f.biggestDrop.stoppedPct }, lang) : O('statDropNone', undefined, lang), true],
  ] : []
  const maxDay = Math.max(1, ...(data?.byDay ?? []).map(d => d.started))

  return (
    <div style={{ ...s.wrap, ...(compact ? s.wrapCompact : null) }}>
      {!compact && (
        <div style={s.header}>
          <div style={{ minWidth: 0 }}>
            <p style={s.title}>{O('title', undefined, lang)}</p>
            <p style={s.subtitle}>{O('subtitle', undefined, lang)}</p>
          </div>
          <button type="button" style={s.pill} onClick={() => setReloadKey(k => k + 1)}>{O('refresh', undefined, lang)}</button>
        </div>
      )}

      <div style={s.tabs} role="group" aria-label={O('periodLabel', undefined, lang)}>
        {PERIODS.map(p => (
          <button key={p} type="button" aria-pressed={days === p} style={{ ...s.tab, ...(days === p ? s.tabOn : null) }} onClick={() => setDays(p)}>
            {O('period', { n: p }, lang)}
          </button>
        ))}
      </div>
      <div style={s.tabs} role="group" aria-label={O('langLabel', undefined, lang)}>
        {LANGS.map(l => (
          <button key={l} type="button" aria-pressed={who === l} style={{ ...s.tab, ...(who === l ? s.tabOn : null) }} onClick={() => setWho(l)}>
            {O(`lang_${l}`, undefined, lang)}{funnelOf(platform, l) ? <span style={{ opacity: .6 }}> {funnelOf(platform, l).started}</span> : null}
          </button>
        ))}
      </div>
      {data?.byPlatform && (
        <div style={s.tabs} role="group" aria-label={O('platformLabel', undefined, lang)}>
          {PLATFORM_TABS.map(p => (
            <button key={p} type="button" aria-pressed={platform === p} style={{ ...s.tab, ...(platform === p ? s.tabOn : null) }} onClick={() => setPlatform(p)}>
              {O(`platform_${p}`, undefined, lang)}{funnelOf(p, who) ? <span style={{ opacity: .6 }}> {funnelOf(p, who).started}</span> : null}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div style={s.card}>
          <p style={s.empty}>{O('loadError', undefined, lang)}</p>
          <button type="button" style={s.pill} onClick={() => setReloadKey(k => k + 1)}>{O('retry', undefined, lang)}</button>
        </div>
      )}
      {!error && !data && <p style={s.empty}>{t('admin.loading', undefined, lang)}</p>}

      {!error && f && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, opacity: stale ? .5 : 1 }}>
          <div style={{ ...s.stats, ...(compact ? s.statsCompact : null) }}>
            {stats.map(([label, value, sub, small]) => (
              <div key={label} style={s.stat}>
                <p style={{ ...s.statValue, ...(small ? s.statValueText : null) }}>{value}</p>
                <p style={s.statLabel}>{label}</p>
                {sub && <p style={s.statSub}>{sub}</p>}
              </div>
            ))}
          </div>

          <div style={s.card}>
            <p style={s.kicker}>{O('funnelTitle', undefined, lang)}</p>
            {f.started === 0 ? <p style={s.empty}>{O('empty', undefined, lang)}</p> : (
              <ol style={s.list}>
                {f.stages.map((row, i) => {
                  const worst = f.biggestDrop?.stage === row.stage
                  return (
                    <li key={row.stage} style={{ ...s.stage, ...(i === f.stages.length - 1 ? { borderBottom: 'none' } : null) }}>
                      <div style={s.stageTop}>
                        <p style={s.stageName}><span style={s.stageNum}>{i + 1}</span>{O(`stage_${row.stage}`, undefined, lang)}</p>
                        <p style={s.stageCount}>{row.reached} <span style={s.stagePct}>{row.pctOfStart}%</span></p>
                      </div>
                      <div style={s.track}><span style={{ ...s.fill, width: `${Math.max(row.reached ? 1.5 : 0, row.pctOfStart)}%` }} /></div>
                      <p style={s.stageHint}>{O(`hint_${row.stage}`, undefined, lang)}</p>
                      {i < f.stages.length - 1 && (
                        <p style={{ ...s.stopped, ...(worst ? s.stoppedWorst : null) }}>
                          {row.stopped === 0 ? O('stoppedNone', undefined, lang) : O(row.stopped === 1 ? 'stoppedOne' : 'stoppedMany', { n: row.stopped, pct: row.stoppedPct }, lang)}
                          {worst ? ` · ${O('worstTag', undefined, lang)}` : ''}
                        </p>
                      )}
                    </li>
                  )
                })}
              </ol>
            )}
            <p style={s.note}>{O('funnelNote', undefined, lang)}</p>
            {who === 'all' && platform === 'all' && data.directSignup > 0 && <p style={s.note}>{O(data.directSignup === 1 ? 'directOne' : 'directMany', { n: data.directSignup }, lang)}</p>}
          </div>

          <div style={s.card}>
            <p style={s.kicker}>{O('chartTitle', undefined, lang)}</p>
            <div style={s.chart} role="img" aria-label={O('chartAria', { list: data.byDay.map(d => `${d.day}: ${d.started}/${d.advanced}`).join(', ') }, lang)}>
              {data.byDay.map(d => {
                const h = Math.max(3, Math.round((d.started / maxDay) * 64))
                const hAdv = d.started ? Math.round((d.advanced / d.started) * h) : 0
                return (
                  <div key={d.day} style={s.barCol}>
                    <span style={s.barValue}>{d.started}</span>
                    <span style={{ ...s.bar, height: h, background: d.started ? 'var(--bento-divider)' : 'var(--bento-line)' }}>
                      {hAdv > 0 && <span style={{ ...s.barInner, height: Math.max(3, hAdv) }} />}
                    </span>
                    <span style={s.barLabel}>{weekdayShort(d.day, lang)}</span>
                    <span style={s.barDate}>{d.day.slice(8, 10)}</span>
                  </div>
                )
              })}
            </div>
            <div style={s.legend}>
              <span style={s.legendItem}><span style={{ ...s.dot, background: 'var(--bento-divider)' }} />{O('legendStarted', undefined, lang)}</span>
              <span style={s.legendItem}><span style={{ ...s.dot, background: 'var(--bento-accent)' }} />{O('legendAdvanced', undefined, lang)}</span>
            </div>
            <p style={s.note}>{O('chartNote', undefined, lang)}</p>
          </div>

          <div style={s.card}>
            <p style={s.kicker}>{O('readTitle', undefined, lang)}</p>
            <p style={s.note}>{O('read1', undefined, lang)}</p>
            <p style={s.note}>{O('read2', undefined, lang)}</p>
            <p style={{ ...s.note, margin: 0 }}>{O('read3', undefined, lang)}</p>
          </div>
          {compact && <button type="button" style={{ ...s.pill, alignSelf: 'center' }} onClick={() => setReloadKey(k => k + 1)}>{O('refresh', undefined, lang)}</button>}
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
  statValue: { fontSize: 26, fontWeight: 800, lineHeight: 1, letterSpacing: '-1px', color: 'var(--bento-ink)', margin: '0 0 6px' },
  statValueText: { fontSize: 16, lineHeight: 1.2, letterSpacing: '-.3px', minHeight: 26, display: 'flex', alignItems: 'center' },
  statLabel: { fontSize: 11.5, fontWeight: 700, lineHeight: 1.3, color: 'var(--bento-t2)', margin: 0 },
  statSub: { fontSize: 11, fontWeight: 500, lineHeight: 1.3, color: 'var(--bento-t3)', margin: '3px 0 0' },
  tabs: { display: 'flex', gap: 6, flexWrap: 'wrap' },
  tab: { border: 'none', background: 'var(--bento-card)', borderRadius: 99, padding: '0 14px', minHeight: 40, cursor: 'pointer', fontFamily: FONT, fontSize: 13, fontWeight: 700, color: 'var(--bento-t2)' },
  tabOn: { background: 'var(--bento-ink)', color: '#fff' },
  card: { borderRadius: 22, background: 'var(--bento-card)', padding: '16px 18px' },
  kicker: { fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t3)', margin: '0 0 12px' },
  list: { listStyle: 'none', margin: '0 0 12px', padding: 0 },
  stage: { padding: '12px 0', borderBottom: '1px solid var(--bento-line)' },
  stageTop: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, margin: '0 0 7px' },
  stageName: { fontSize: 14.5, fontWeight: 700, lineHeight: 1.25, color: 'var(--bento-ink)', margin: 0, minWidth: 0 },
  stageNum: { display: 'inline-block', minWidth: 18, fontSize: 11.5, fontWeight: 800, color: 'var(--bento-t3)' },
  stageCount: { fontSize: 15, fontWeight: 800, color: 'var(--bento-ink)', margin: 0, flexShrink: 0 },
  stagePct: { fontSize: 12, fontWeight: 700, color: 'var(--bento-t3)', marginLeft: 4 },
  track: { height: 10, borderRadius: 99, background: 'var(--bento-line)', overflow: 'hidden' },
  fill: { display: 'block', height: '100%', borderRadius: 99, background: 'var(--bento-accent)' },
  stageHint: { fontSize: 12, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t3)', margin: '7px 0 0' },
  stopped: { fontSize: 12, fontWeight: 700, lineHeight: 1.4, color: 'var(--bento-t2)', margin: '3px 0 0' },
  stoppedWorst: { color: '#B3261E' },
  chart: { display: 'flex', alignItems: 'flex-end', gap: 4, margin: '0 0 10px' },
  barCol: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 },
  barValue: { fontSize: 11, fontWeight: 800, color: 'var(--bento-ink)' },
  bar: { width: '100%', maxWidth: 36, borderRadius: 6, display: 'flex', alignItems: 'flex-end', overflow: 'hidden' },
  barInner: { display: 'block', width: '100%', background: 'var(--bento-accent)' },
  barLabel: { fontSize: 9.5, fontWeight: 600, color: 'var(--bento-t3)', textTransform: 'lowercase' },
  barDate: { fontSize: 9.5, fontWeight: 600, color: 'var(--bento-t4)' },
  legend: { display: 'flex', gap: 14, flexWrap: 'wrap', margin: '0 0 8px' },
  legendItem: { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 600, color: 'var(--bento-t2)' },
  dot: { width: 9, height: 9, borderRadius: 3, flexShrink: 0 },
  note: { fontSize: 12, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)', margin: '0 0 6px' },
  empty: { fontSize: 13.5, fontWeight: 500, color: 'var(--bento-t3)', margin: '10px 0' },
}
