// NumerosSection.jsx — Relatórios → Todos os números: a visão geral completa
// do app numa tela só, no computador e no celular. O que tem uma lista por
// trás leva a ela com um toque. Dados de /api/admin/metrics.
import { useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { formatAmount } from '../billing/formatAmount'
import { usePainel } from './Painel'
import { dateLabel, plural3 } from './hojeMath'
import AccountsCard from './AccountsCard'
import LiveCard from './LiveCard'
import { T as makeT, e, Fatos } from './painelEstilo'
import { A as makeA, a, Topo, Filtros, Falha, BotaoGaveta } from './Topo'

const FUNNEL_DAYS = [7, 30, 90, 180]
const FUNNEL_LANGUAGES = ['all', 'pt', 'en']

export default function NumerosSection({ lang, compact = false }) {
  const { api, version, inbox, open, go } = usePainel()
  const A = makeA(lang), T = makeT(lang)
  const N = (key, vars) => t(`admin.overview.${key}`, vars, lang)
  const F = (key, vars) => t(`admin.funnel.${key}`, vars, lang)
  const [loaded, setLoaded] = useState(null) // { m, at }
  const [failed, setFailed] = useState(false)
  const [days, setDays] = useState(30)
  const [language, setLanguage] = useState('all')
  const requestRef = useRef(0)

  // O filtro de idioma demora mais que o de dias: vale só a última busca.
  function load() {
    const id = ++requestRef.current
    api.getAdminMetrics({ days, language: language === 'all' ? undefined : language })
      .then(m => { if (requestRef.current === id) { setLoaded({ m, at: new Date() }); setFailed(false) } })
      .catch(() => { if (requestRef.current === id) setFailed(true) })
  }
  useEffect(() => { load(); return () => { requestRef.current++ } }, [days, language, version])

  const m = loaded?.m
  const locale = lang === 'en' ? 'en-US' : 'pt-BR'
  const nf = n => Number(n ?? 0).toLocaleString(locale)
  const pct = n => (n == null ? '—' : `${nf(n)}%`)
  const updated = loaded && N('updatedAt', { date: loaded.at.toLocaleDateString(locale, { day: 'numeric', month: 'long' }), time: loaded.at.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) })

  return (
    <div style={{ ...a.wrap, ...(compact ? a.wrapCompact : null) }}>
      {!compact && <Topo title={A('title_overview')} sub={updated || A('sub_overview')} right={<BotaoGaveta panel={{ type: 'export' }} soft>{A('exportBtn')}</BotaoGaveta>} />}
      {compact && updated && <p style={{ ...e.note, margin: 0 }}>{updated}</p>}
      {failed && <Falha lang={lang} stale={!!m} onRetry={load} />}
      {!m && !failed && <p style={e.empty}>{T('loading')}</p>}
      {m && content()}
    </div>
  )

  function content() {
    const s = m.subscriptions
    // Quem paga em dia: a mesma lista do filtro "Assinantes" de Pessoas.
    const paying = m.paid?.total ?? s.activeTotal
    const due = inbox.data?.pastDue
    const usedPct = m.users.total > 0 ? Math.round((m.dau / m.users.total) * 100) : 0
    const maxWeek = Math.max(1, ...m.weeklySignups.map(w => w.count))
    const [year, month] = m.retentionByWeek.cohortMonth.split('-').map(Number)
    const cohortMonth = new Date(year, month - 1, 1).toLocaleDateString(locale, { month: 'long' })
    const funnel = [...m.onboardingFunnel.steps.map(x => [F(`step.${x.step}`), x.count, x.pct]), [F('subscribedLabel'), m.onboardingFunnel.subscribed, m.onboardingFunnel.subscribedPct]]
    return (
      <>
        <LiveCard lang={lang} compact={compact} show="online" fetchLive={api.getAdminLive} />
        <div style={{ ...n.stats, ...(compact ? n.statsCompact : null) }}>
          <Numero label={N('subscribers')} value={nf(paying)} sub={N(s.newActivePct30d == null ? 'subscribersSub' : 'subscribersSubPct', { n: nf(s.newActiveIn30d), pct: nf(s.newActivePct30d) })} onClick={() => go('people', { filter: 'subscribers' })} />
          <Numero label={N('revenue')} value={formatAmount(s.mrrCents.brl, 'brl')} sub={formatAmount(s.mrrCents.usd, 'usd')} />
          <Numero label={N('usedToday')} value={nf(m.dau)} sub={N('usedTodaySub', { pct: usedPct })} />
          <Numero label={N('trials')} value={nf(s.trialCount)} sub={N(plural3(s.trialsExpiringSoon, 'trialsSoon'), { n: s.trialsExpiringSoon })} />
        </div>
        <AccountsCard lang={lang} accounts={m.accounts} paid={m.paid} origin={m.origin} compact={compact} />

        <div style={{ ...n.two, ...(compact ? n.one : null) }}>
          <Bloco title={N('subsTitle')}>
            <Fatos items={[
              [N('canceled30d'), pct(s.churnPct30d)],
              [N('stayed'), pct(s.trialConversionPct)],
              [N('pastDue'), nf(due ? due.total : m.pastDueSubscriptions.length), due?.total > 0 ? () => open({ type: 'list', id: 'pastDue', list: due, days: 1 }) : null],
            ]} />
          </Bloco>
          <Bloco title={N('groupsTitle')}>
            <Fatos items={[
              [N('groupsTotal'), nf(m.groups.totalCount), () => go('groups')],
              [N('groupsPct'), pct(m.groups.pctSubscribersInGroup)],
              [N('groupsTimes'), m.groups.retentionMultiplier == null ? '—' : `${nf(m.groups.retentionMultiplier)}×`],
            ]} />
          </Bloco>
          <Bloco title={N('assistantTitle')}>
            <Fatos items={[
              [N('assistantQuestions'), nf(m.ai.questionsToday)],
              [N('assistantCost'), formatAmount(Math.round((m.ai.estimatedCostTodayBrl ?? 0) * 100), 'brl')],
              [N('assistantReports'), nf(m.ai.pendingReports), m.ai.pendingReports > 0 ? () => go('inbox') : null],
            ]} />
          </Bloco>
          <Bloco title={N('contactTitle')}>
            <Fatos items={[
              [N('contactTotal'), nf(m.contact.total)],
              [N('contactWaiting'), nf(m.contact.unanswered), m.contact.unanswered > 0 ? () => go('inbox') : null],
            ]} />
          </Bloco>
          <Bloco title={N('weeklyTitle')} sub={N('weeklySub')}>
            <div style={{ ...e.card, padding: 16 }}>
              <ul style={n.bars}>
                {m.weeklySignups.map((w, i) => {
                  const label = N('weekBar', { date: dateLabel(`${w.weekStart}T12:00:00`, loaded.at, lang), n: w.count })
                  return (
                    <li key={w.weekStart} style={n.barCol} title={label} aria-label={label}>
                      <span style={n.barValue} aria-hidden="true">{w.count || ''}</span>
                      <span style={{ ...n.bar, height: Math.max(4, Math.round((w.count / maxWeek) * 90)), ...(i === m.weeklySignups.length - 1 ? { background: 'var(--bento-accent)' } : null) }} aria-hidden="true" />
                    </li>
                  )
                })}
              </ul>
            </div>
          </Bloco>
          <Bloco title={N('cohortTitle', { month: cohortMonth })} sub={N('cohortSub')}>
            <div style={{ ...e.card, padding: 16 }}>
              <ul style={n.cohort}>
                {m.retentionByWeek.weeks.map(w => (
                  <li key={w.week} style={n.cohortCol}>
                    <span style={{ ...n.cohortBox, ...(w.pct == null ? n.cohortEmpty : null) }}>{w.pct == null ? '—' : `${w.pct}%`}</span>
                    <span style={e.rightBottom}>{N('cohortWeek', { n: w.week })}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Bloco>
        </div>

        <Bloco title={N('funnelTitle')} sub={N('funnelSub')}>
          <div style={n.filters}>
            <Filtros wrap label={N('funnelDays')} value={days} onChange={setDays} items={FUNNEL_DAYS.map(d => [d, F('daysOption', { days: d }), null])} />
            <Filtros wrap label={N('funnelLanguage')} value={language} onChange={setLanguage} items={FUNNEL_LANGUAGES.map(l => [l, F(`language.${l}`), null])} />
          </div>
          <div style={e.card}><ul style={e.list}>
            {funnel.map(([label, count, share], i) => (
              <li key={label} style={{ ...e.row, minHeight: 0, ...(i === 0 ? { borderTop: 'none' } : null) }}>
                <span style={{ ...e.rowMain, gap: 6 }}>
                  <span style={e.rowName}>{label}</span>
                  <span style={n.track} aria-hidden="true"><span style={{ ...n.fill, width: `${Math.min(100, share)}%` }} /></span>
                </span>
                <span style={{ ...e.rowRight, minWidth: 56 }}>
                  <span style={{ ...e.rightTop, fontSize: 16 }}>{nf(count)}</span>
                  <span style={e.rightBottom}>{share}%</span>
                </span>
              </li>
            ))}
          </ul></div>
          <button type="button" style={e.link} onClick={() => go('onboarding')}>{N('funnelMore')}</button>
        </Bloco>
      </>
    )
  }
}

function Bloco({ title, sub, children }) {
  return (
    <section style={{ minWidth: 0 }}>
      <h2 style={{ ...e.h3, margin: '6px 0 8px' }}>{title}</h2>
      {sub && <p style={{ ...e.note, margin: '0 0 8px' }}>{sub}</p>}
      {children}
    </section>
  )
}

function Numero({ label, value, sub, onClick }) {
  const Box = onClick ? 'button' : 'div'
  return (
    <Box {...(onClick ? { type: 'button', className: 'painel-linha', onClick } : null)} style={{ ...n.stat, cursor: onClick ? 'pointer' : 'default' }}>
      <span style={n.statTop}><span style={n.statLabel}>{label}</span>{onClick && <AppIcon name="ChevronRight" size={18} color="var(--bento-t2)" />}</span>
      <span style={n.statValue}>{value}</span>
      <span style={n.statSub}>{sub}</span>
    </Box>
  )
}

const n = {
  stats: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 },
  statsCompact: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
  stat: { display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, border: 'none', borderRadius: 22, background: 'var(--bento-card)', padding: 18, textAlign: 'left', color: 'var(--bento-ink)' },
  statTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 },
  statLabel: { font: '600 14px/1.3 var(--font-bento)', color: 'var(--bento-t2)' },
  statValue: { font: '800 clamp(22px, 6vw, 30px)/1.1 var(--font-bento)', letterSpacing: '-.04em', overflowWrap: 'anywhere' },
  statSub: { font: '500 13px/1.35 var(--font-bento)', color: 'var(--bento-t2)' },
  two: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, alignItems: 'start' },
  one: { gridTemplateColumns: 'minmax(0, 1fr)' },
  bars: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', alignItems: 'flex-end', gap: 5, height: 112 },
  barCol: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 },
  barValue: { font: '700 12px/1 var(--font-bento)', color: 'var(--bento-t2)' },
  bar: { width: '100%', borderRadius: 5, background: 'var(--bento-ink)' },
  cohort: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 },
  cohortCol: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 },
  cohortBox: { width: '100%', boxSizing: 'border-box', borderRadius: 12, background: 'var(--bento-ink)', color: '#fff', textAlign: 'center', padding: '11px 0', font: '800 14px/1 var(--font-bento)' },
  cohortEmpty: { background: 'var(--bento-line)', color: 'var(--bento-t2)' },
  filters: { display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 10 },
  track: { display: 'block', height: 8, borderRadius: 5, background: 'var(--bento-line)', overflow: 'hidden' },
  fill: { display: 'block', height: '100%', borderRadius: 5, background: 'var(--bento-accent)', minWidth: 3 },
}
