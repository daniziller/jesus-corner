// Painel do admin no computador — só monta quando session.isAdmin é true (ver
// App.jsx). Cinco áreas na barra lateral (Hoje, Pessoas, Grupos, Caixa e
// Relatórios, src/admin/areasMath.js); o que antes era uma aba própria abre
// por dentro da sua área, com o botão de voltar (src/admin/AreaDetalhe.jsx).
// Abaixo de 768px esta tela não monta e entra AdminMobileShell.jsx no lugar
// (useIsDesktop), com as mesmas áreas e os mesmos endpoints.
import { useState, useEffect, useRef, useCallback } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import BrandMark from '../components/BrandMark'
import BrandLogo from '../components/BrandLogo'
import { formatAmount } from '../billing/formatAmount'
import { getAdminMetrics } from '../admin/adminStore'
import {
  getModerationQueue, getModerationCase, decideModerationCase, exportModerationLog,
  getAdminGroupsList, getAdminGroupDetail, adminGroupAction, getGroupWall, casePerson,
} from '../admin/masterModerationStore'
import AdminMobileShell from './AdminMobileShell'
import { downloadCsvRows } from '../admin/csv'
import { downloadNumbers } from '../admin/planilhas'
import AccountsCard from '../admin/AccountsCard'
import LiveCard from '../admin/LiveCard'
import HojeSection from '../admin/HojeSection'
import PessoasSection from '../admin/PessoasSection'
import CaixaSection from '../admin/CaixaSection'
import RelatoriosSection from '../admin/RelatoriosSection'
import AreaDetalhe, { VoltarDaArea } from '../admin/AreaDetalhe'
import { AREAS, areaOf, isDetail, inboxCount } from '../admin/areasMath'
import { SectionHeader, styles } from '../admin/adminEstilo'
import { PainelProvider, usePainel } from '../admin/Painel'
import { blockBillingNote, blockBillingIsWarning } from '../admin/blockBillingNote'
import { useIsDesktop } from '../utils/useIsDesktop'

export default function AdminScreen({ session, onExitAdmin }) {
  const { lang } = session
  const [section, setSection] = useState('today')
  // O caso ou grupo que uma linha da tela Hoje (ou da ficha) mandou abrir.
  const [focus, setFocus] = useState(null)
  // Monta só uma das versões (S15): antes as duas montavam juntas e o CSS
  // escondia uma — as métricas eram buscadas duas vezes e cada abertura do
  // painel entrava em dobro no registro de acesso do admin.
  const isDesktop = useIsDesktop()

  const goTo = useCallback((id, next = null) => { setFocus(next); setSection(id) }, [])
  const openGroup = useCallback(id => goTo('groups', { id }), [goTo])
  const openCase = useCallback(c => goTo('moderation', c), [goTo])

  const area = areaOf(section)

  if (!isDesktop) return <AdminMobileShell session={session} onExitAdmin={onExitAdmin} />

  return (
    <PainelProvider lang={lang} onOpenGroup={openGroup} onOpenCase={openCase} onGo={goTo}>
      <div style={styles.shell}>
        <aside style={styles.sidebar}>
          <div style={styles.brandRow}>
            <BrandMark size={32} />
            <div>
              <BrandLogo size={14} letterSpacing="-.4px" />
              <p style={styles.brandCaption}>{t('admin.nav.brandCaption', undefined, lang)}</p>
            </div>
          </div>

          <div style={styles.navList}>
            {AREAS.map(({ id }) => {
              const active = id === area
              return (
                <button key={id} style={{ ...styles.navItem, ...(active ? styles.navItemActive : null) }} aria-current={active ? 'page' : undefined} onClick={() => goTo(id)}>
                  <span style={{ ...styles.navDot, background: active ? 'var(--bento-accent)' : 'var(--bento-t6)' }} />
                  <span style={{ ...styles.navLabel, color: active ? '#fff' : 'var(--bento-t2)' }}>{t(`admin.areas.${id}`, undefined, lang)}</span>
                  {id === 'inbox' && <InboxBadge />}
                </button>
              )
            })}
          </div>

          <div style={styles.accountChip}>
            <div style={styles.accountAvatar}>{session.avatarInitials}</div>
            <div style={{ minWidth: 0 }}>
              <p style={styles.accountName}>{session.userName}</p>
              <p style={styles.accountRole}>{t('admin.nav.superAdmin', undefined, lang)}</p>
            </div>
          </div>
        </aside>

        {/* `key`: cada tela abre no alto, não onde a anterior estava. */}
        <main key={section} style={styles.main}>
          {section === 'today' && <HojeSection lang={lang} />}
          {section === 'people' && <PessoasSection lang={lang} />}
          {section === 'groups' && <GroupsAdminSection key={focus?.id ?? 'todos'} lang={lang} focusId={focus?.id ?? null} />}
          {section === 'inbox' && <CaixaSection lang={lang} />}
          {section === 'reports' && <RelatoriosSection lang={lang} />}
          {(section === 'overview' || section === 'moderation') && <VoltarDaArea section={section} lang={lang} onBack={() => goTo(area)} />}
          {section === 'overview' && <OverviewSection lang={lang} onNavigate={goTo} />}
          {section === 'moderation' && <ModerationSection key={focus?.id ?? 'fila'} lang={lang} focus={focus} />}
          {isDetail(section) && <AreaDetalhe section={section} lang={lang} onBack={() => goTo(area)} />}
        </main>
      </div>
    </PainelProvider>
  )
}

// Quantas coisas esperam uma resposta: o mesmo total da Caixa de entrada.
function InboxBadge() {
  const { inbox } = usePainel()
  const n = inboxCount(inbox.data)
  return n > 0 ? <span style={styles.navBadge}>{n}</span> : null
}

// ══════════════════════════ Todos os números (a antiga Visão geral, 23a) ══════════════════════════
const FUNNEL_DAY_OPTIONS = [7, 30, 90, 180]
const FUNNEL_LANGUAGE_OPTIONS = ['all', 'pt', 'en']

// readingPct vem null quando a leitura do grupo não carregou
// (api/admin/groups.js) — um traço, não "null%".
function pctOrDash(pct) {
  return pct == null ? '—' : `${pct}%`
}

function overviewDateLabel(lang) {
  const now = new Date()
  const locale = lang === 'en' ? 'en-US' : 'pt-BR'
  const dateStr = now.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })
  const capitalized = dateStr.charAt(0).toUpperCase() + dateStr.slice(1)
  const timeStr = now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
  return t('admin.overview.dateLine', { date: capitalized, time: timeStr }, lang)
}

function OverviewSection({ lang, onNavigate }) {
  const [metrics, setMetrics] = useState(null)
  const [error, setError] = useState('')
  const [funnelDays, setFunnelDays] = useState(30)
  const [funnelLanguage, setFunnelLanguage] = useState('all')
  const requestIdRef = useRef(0)
  const pastDueRef = useRef(null)

  useEffect(() => {
    // Mesma trava de request-mais-recente-vence da versão anterior — trocar
    // o filtro de idioma (que faz uma busca extra em auth.users) pode
    // demorar mais que o de dias e chegar depois, sobrescrevendo com dado
    // desatualizado se não houvesse essa checagem.
    const requestId = ++requestIdRef.current
    getAdminMetrics({ days: funnelDays, language: funnelLanguage === 'all' ? undefined : funnelLanguage })
      .then(data => { if (requestIdRef.current === requestId) { setMetrics(data); setError('') } })
      .catch(err => { if (requestIdRef.current === requestId) setError(err.message) })
  }, [funnelDays, funnelLanguage])

  if (error) return <div style={styles.sectionBody}><p style={styles.errorMsg}>{error}</p></div>
  if (!metrics) return <div style={styles.sectionBody}><p style={styles.hint}>{t('admin.loading', undefined, lang)}</p></div>

  const { users, subscriptions, contact, pastDueSubscriptions, retentionByWeek, weeklySignups, dau, ai, groups, onboardingFunnel } = metrics

  const dauPct = users.total > 0 ? Math.round((dau / users.total) * 100) : 0
  const maxWeeklySignup = Math.max(1, ...weeklySignups.map(w => w.count))

  const actionItems = [
    ai.pendingReports > 0 && { key: 'reports', label: t('admin.overview.actionReports', { count: ai.pendingReports }, lang), cta: t('admin.overview.actionReview', undefined, lang), onClick: () => onNavigate('inbox') },
    // Leva pra lista de pagamentos pendentes logo abaixo — antes ia pra
    // Usuários, que não mostra quem está com cobrança recusada, e só
    // contava as que viraram past_due HOJE.
    pastDueSubscriptions.length > 0 && { key: 'payments', label: t('admin.overview.actionPastDue', { count: pastDueSubscriptions.length }, lang), cta: t('admin.overview.actionView', undefined, lang), onClick: () => pastDueRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) },
    subscriptions.trialsExpiringSoon > 0 && { key: 'trials', label: t('admin.overview.actionTrials', { count: subscriptions.trialsExpiringSoon }, lang), cta: t('admin.overview.actionMessage', undefined, lang), onClick: () => onNavigate('messages') },
  ].filter(Boolean)

  return (
    <div style={styles.sectionBody}>
      <SectionHeader
        title={t('admin.section.overview.title', undefined, lang)}
        subtitle={overviewDateLabel(lang)}
        right={<button type="button" className="btn-secondary" style={{ width: 'auto', padding: '9px 16px' }} onClick={() => downloadNumbers({ getAdminMetrics: async () => metrics })}>{t('admin.overview.exportBtn', undefined, lang)}</button>}
      />

      <div style={styles.grid12}>
        <div style={{ gridColumn: 'span 12' }}>
          <LiveCard lang={lang} show="online" />
        </div>
        <div style={{ gridColumn: 'span 3' }}>
          <div style={styles.darkStatCard}>
            <p style={styles.darkStatLabel}>{t('admin.overview.activeSubscribers', undefined, lang)}</p>
            <p style={styles.darkStatValue}>{subscriptions.activeTotal}</p>
            <p style={styles.darkStatSub}>
              {subscriptions.newActivePct30d != null
                ? t('admin.overview.activeGrowth', { count: subscriptions.newActiveIn30d, pct: subscriptions.newActivePct30d }, lang)
                : t('admin.overview.activeGrowthNoPct', { count: subscriptions.newActiveIn30d }, lang)}
            </p>
          </div>
        </div>
        <div style={{ gridColumn: 'span 3' }}>
          <div style={styles.whiteStatCard}>
            <p style={styles.whiteStatLabel}>{t('admin.overview.mrr', undefined, lang)}</p>
            <p style={styles.whiteStatValue}>{formatAmount(subscriptions.mrrCents.brl, 'brl')}</p>
            <p style={styles.whiteStatSubMuted}>{formatAmount(subscriptions.mrrCents.usd, 'usd')}</p>
          </div>
        </div>
        <div style={{ gridColumn: 'span 3' }}>
          <div style={styles.whiteStatCard}>
            <p style={styles.whiteStatLabel}>{t('admin.overview.dau', undefined, lang)}</p>
            <p style={styles.whiteStatValue}>{dau}</p>
            <p style={styles.whiteStatSubMuted}>{t('admin.overview.pctOfUsers', { pct: dauPct }, lang)}</p>
          </div>
        </div>
        <div style={{ gridColumn: 'span 3' }}>
          <div style={styles.whiteStatCard}>
            <p style={styles.whiteStatLabel}>{t('admin.overview.trialsNow', undefined, lang)}</p>
            <p style={styles.whiteStatValue}>{subscriptions.trialCount}</p>
            <p style={styles.whiteStatSubMuted}>{t('admin.overview.trialsExpiringSub', { count: subscriptions.trialsExpiringSoon }, lang)}</p>
          </div>
        </div>

        <div style={{ gridColumn: 'span 12' }}>
          <AccountsCard lang={lang} accounts={metrics.accounts} paid={metrics.paid} origin={metrics.origin} />
        </div>

        <div style={{ gridColumn: 'span 5' }}>
          <div style={styles.whiteCard}>
            <div style={styles.cardHeaderRow}>
              <p style={styles.cardKicker}>{t('admin.overview.weeklySignups', undefined, lang)}</p>
              <span style={styles.cardHeaderAside}>{t('admin.overview.last12Weeks', undefined, lang)}</span>
            </div>
            <div style={styles.barsRow}>
              {weeklySignups.map((w, i) => (
                <div key={w.weekStart} style={{ flex: 1, height: `${Math.max(6, Math.round((w.count / maxWeeklySignup) * 100))}%`, borderRadius: 5, background: i === weeklySignups.length - 1 ? 'var(--bento-accent)' : 'var(--bento-ink)' }} title={`${w.weekStart}: ${w.count}`} />
              ))}
            </div>
          </div>
        </div>

        <div style={{ gridColumn: 'span 4' }}>
          <div style={styles.whiteCard}>
            <div style={styles.cardHeaderRow}>
              <p style={styles.cardKicker}>{t('admin.funnel.title', undefined, lang)}</p>
              <button type="button" style={styles.cardHeaderLink} onClick={() => onNavigate('onboarding')}>{t('admin.overview.viewDetail', undefined, lang)}</button>
            </div>
            <div style={styles.funnelFilters}>
              <div style={styles.funnelFilterGroup}>
                {FUNNEL_DAY_OPTIONS.map(d => (
                  <button key={d} type="button" style={{ ...styles.chipBtn, ...(funnelDays === d ? styles.chipBtnActive : null) }} onClick={() => setFunnelDays(d)}>
                    {t('admin.funnel.daysOption', { days: d }, lang)}
                  </button>
                ))}
              </div>
              <div style={styles.funnelFilterGroup}>
                {FUNNEL_LANGUAGE_OPTIONS.map(l => (
                  <button key={l} type="button" style={{ ...styles.chipBtn, ...(funnelLanguage === l ? styles.chipBtnActive : null) }} onClick={() => setFunnelLanguage(l)}>
                    {t(`admin.funnel.language.${l}`, undefined, lang)}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {onboardingFunnel.steps.slice(0, 5).map(s => (
                <FunnelRow key={s.step} label={t(`admin.funnel.step.${s.step}`, undefined, lang)} count={s.count} pct={s.pct} />
              ))}
              <FunnelRow label={t('admin.funnel.subscribedLabel', undefined, lang)} count={onboardingFunnel.subscribed} pct={onboardingFunnel.subscribedPct} highlight />
            </div>
          </div>
        </div>

        <div style={{ gridColumn: 'span 3', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ ...styles.darkCard, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <span style={styles.diamondDot} />
              <p style={styles.darkKicker}>{t('admin.overview.aiToday', undefined, lang)}</p>
            </div>
            <p style={styles.darkStatValue}>{ai.questionsToday}</p>
            <p style={styles.darkStatSub}>{t('admin.overview.aiQuestions', undefined, lang)}</p>
            {ai.pendingReports > 0 && (
              <button style={styles.darkActionRow} onClick={() => onNavigate('inbox')}>
                <span>{t('admin.overview.aiPendingReports', { count: ai.pendingReports }, lang)}</span>
                <span>{t('admin.overview.actionReview', undefined, lang)} →</span>
              </button>
            )}
          </div>
          <div style={styles.whiteCard}>
            <p style={styles.cardKicker}>{t('admin.overview.contactCard', undefined, lang)}</p>
            <div style={styles.miniStatRow}>
              <span style={styles.miniStatLabel}>{t('admin.metric.contactTotal', undefined, lang)}</span>
              <span style={styles.miniStatValue}>{contact.total}</span>
            </div>
            <div style={styles.miniStatRow}>
              <span style={styles.miniStatLabel}>{t('admin.metric.contactUnanswered', undefined, lang)}</span>
              <span style={{ ...styles.miniStatValue, color: contact.unanswered > 0 ? 'var(--bento-accent)' : 'var(--bento-ink)' }}>{contact.unanswered}</span>
            </div>
          </div>
        </div>

        <div style={{ gridColumn: 'span 4' }}>
          <div style={styles.whiteCard}>
            <div style={styles.cardHeaderRow}>
              <p style={styles.cardKicker}>{t('admin.overview.retentionCohort', { month: retentionByWeek.cohortMonth }, lang)}</p>
              <span style={styles.cardHeaderAside}>{t('admin.overview.pctActive', undefined, lang)}</span>
            </div>
            <div style={{ display: 'flex', gap: 5 }}>
              {retentionByWeek.weeks.map(w => (
                <div key={w.week} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                  <div style={{ width: '100%', height: 36, borderRadius: 8, background: w.pct == null ? 'var(--bento-line)' : w.week <= 1 ? 'var(--bento-ink)' : 'var(--bento-t3)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <span style={{ font: '800 11px/1 var(--font-bento)', color: w.pct == null ? 'var(--bento-t4)' : '#fff' }}>{w.pct ?? '—'}</span>
                  </div>
                  <span style={styles.weekLabel}>S{w.week}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div style={{ gridColumn: 'span 4' }}>
          <div style={styles.whiteCard}>
            <div style={styles.cardHeaderRow}>
              <p style={{ ...styles.cardKicker, margin: 0 }}>{t('admin.overview.groupsTitle', undefined, lang)}</p>
              <button type="button" style={styles.cardHeaderLink} onClick={() => onNavigate('groups')}>{t('admin.overview.viewAll', undefined, lang)}</button>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <div style={styles.groupStatChip}>
                <p style={styles.groupStatValue}>{groups.totalCount}</p>
                <p style={styles.groupStatLabel}>{t('admin.overview.totalGroups', undefined, lang)}</p>
              </div>
              <div style={styles.groupStatChip}>
                <p style={styles.groupStatValue}>{groups.pctSubscribersInGroup}%</p>
                <p style={styles.groupStatLabel}>{t('admin.overview.pctInGroup', undefined, lang)}</p>
              </div>
              <div style={{ ...styles.groupStatChip, background: 'var(--bento-sand)' }}>
                <p style={{ ...styles.groupStatValue, color: 'var(--bento-sand-ink-strong)' }}>{groups.retentionMultiplier != null ? `${groups.retentionMultiplier}×` : '—'}</p>
                <p style={{ ...styles.groupStatLabel, color: 'var(--bento-sand-label)' }}>{t('admin.overview.retentionMultiplier', undefined, lang)}</p>
              </div>
            </div>
          </div>
        </div>
        <div style={{ gridColumn: 'span 4' }}>
          <div style={styles.sandCard}>
            <p style={styles.sandKicker}>{t('admin.overview.needsAction', undefined, lang)}</p>
            {actionItems.length === 0 ? (
              <p style={styles.sandAllGood}>{t('admin.overview.allGood', undefined, lang)}</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {actionItems.map(item => (
                  <button key={item.key} style={styles.sandActionRow} onClick={item.onClick}>
                    <span style={styles.sandDot} />
                    <span style={styles.sandActionLabel}>{item.label}</span>
                    <span style={styles.sandActionCta}>{item.cta}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        {pastDueSubscriptions.length > 0 && (
          <div ref={pastDueRef} style={{ gridColumn: 'span 12' }}>
            <div style={styles.whiteCard}>
              <p style={styles.cardKicker}>{t('admin.pastDue.title', { count: pastDueSubscriptions.length }, lang)}</p>
              <p style={styles.userRowEmail}>{t('admin.pastDue.subtitle', undefined, lang)}</p>
              <div style={{ display: 'flex', flexDirection: 'column', marginTop: 8 }}>
                {pastDueSubscriptions.map((p, i) => (
                  <a key={`${p.email ?? ''}-${i}`} href={p.email ? `mailto:${p.email}` : undefined} style={{ ...styles.userRow, textDecoration: 'none' }}>
                    <span style={styles.userRowName}>{p.name || p.email || '—'}</span>
                    <span style={styles.userRowEmail}>
                      {[p.name ? p.email : null, (p.plan === 'monthly' || p.plan === 'annual') && t(`admin.metric.${p.plan}`, undefined, lang), p.amountCents != null && p.currency ? formatAmount(p.amountCents, p.currency) : null].filter(Boolean).join(' · ')}
                    </span>
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function FunnelRow({ label, count, pct, highlight }) {
  return (
    <div style={styles.funnelRow}>
      <span style={{ ...styles.funnelLabel, ...(highlight ? styles.funnelLabelHighlight : null) }}>{label}</span>
      <div style={styles.funnelBarTrack}>
        <div style={{ ...styles.funnelBarFill, ...(highlight ? styles.funnelBarFillHighlight : null), width: `${pct}%` }} />
      </div>
      <span style={{ ...styles.funnelCount, ...(highlight ? styles.funnelLabelHighlight : null) }}>{count}</span>
    </div>
  )
}

// ══════════════════════════ Moderação (42f, handoff-admin-42 Bloco 4) ══════════════════════════
// Fila encadeada de VERDADE (Regra 6.12: "decidir avança automaticamente
// pro próximo item da fila") — decide() chama reload(), que troca a
// seleção pro primeiro item que sobrar na lista, sem voltar pra fila
// vazia primeiro.
function relativeHoursOrDays(iso, lang) {
  const hours = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 3600000))
  if (hours < 24) return lang === 'en' ? `${hours}h` : `${hours} h`
  return lang === 'en' ? `${Math.floor(hours / 24)}d` : `${Math.floor(hours / 24)} d`
}

function downloadCsv(filename, rows) {
  if (!rows.length) return
  const headers = Object.keys(rows[0])
  downloadCsvRows(filename, [headers, ...rows.map(r => headers.map(h => r[h]))])
}

function ModerationSection({ lang, focus = null }) {
  const { changed } = usePainel()
  const M = (k, vars) => t(`admin.moderation.${k}`, vars, lang)
  const [data, setData] = useState(null)
  const [filter, setFilter] = useState(focus?.resolved ? 'resolved' : 'queue')
  const [selected, setSelected] = useState(focus)
  const [caseDetail, setCaseDetail] = useState(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Depois de bloquear: o que houve com a assinatura ({ text, warning }).
  const [billingNote, setBillingNote] = useState(null)
  const [rulesOpen, setRulesOpen] = useState(false)

  function reload() {
    getModerationQueue().then(setData).catch(err => setError(err.message))
  }
  function show(next) {
    setFilter(next)
    if (next === 'resolved') setSelected(null)
  }
  useEffect(reload, [])

  // As respostas do app reportadas abrem pela Caixa de entrada.
  const queueList = data ? data.queue.filter(q => q.kind !== 'ai_answer') : []
  const visibleList = filter === 'resolved' ? (data?.resolved ?? []) : queueList

  useEffect(() => {
    if (!data || filter === 'resolved') return
    const list = queueList
    if (list.length === 0) { setSelected(null); return }
    if (!selected || !list.find(q => q.kind === selected.kind && q.id === selected.id)) {
      setSelected({ kind: list[0].kind, id: list[0].id })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, filter])

  useEffect(() => {
    if (!selected) { setCaseDetail(null); return }
    setCaseDetail(null)
    setReason('')
    // Resposta atrasada do caso anterior não pode sobrescrever o atual.
    let cancelled = false
    getModerationCase(selected.kind, selected.id)
      .then(d => { if (!cancelled) setCaseDetail(d) })
      .catch(err => { if (!cancelled) setError(err.message) })
    return () => { cancelled = true }
  }, [selected])

  async function decide(decision) {
    if (!selected || busy) return
    if (decision !== 'archived' && !reason.trim()) return
    if (decision === 'blocked_account' && !window.confirm(M('blockAccountConfirm'))) return
    setBusy(true)
    setError('')
    setBillingNote(null)
    try {
      const result = await decideModerationCase({ kind: selected.kind, id: selected.id, decision, reason })
      // Bloqueio cancela a assinatura do Stripe na hora (sem reembolso);
      // de loja, a pessoa cancela por lá. O painel conta o que houve.
      const note = decision === 'blocked_account' ? blockBillingNote(result) : null
      if (note) setBillingNote({ text: t(note.key, note.vars, lang), warning: blockBillingIsWarning(result) })
      reload()
      changed()
    } catch (err) {
      setError(err.message === 'already_decided' ? M('alreadyDecidedError') : err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleExport() {
    try {
      const rows = await exportModerationLog()
      downloadCsv('moderacao.csv', rows)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div style={styles.sectionBody}>
      <SectionHeader
        title={M('title')}
        subtitle={data ? M('subtitle', { queue: queueList.length, escalated: data.escalatedCount, avg: data.avgResponseHours ?? '—' }) : ''}
        right={<>
          <button className="btn-secondary" style={{ width: 'auto', padding: '9px 16px' }} onClick={() => setRulesOpen(true)}>{M('contentRulesBtn')}</button>
          <button className="btn-secondary" style={{ width: 'auto', padding: '9px 16px' }} onClick={handleExport}>{M('exportBtn')}</button>
        </>}
      />
      {error && <p style={styles.errorMsg}>{error}</p>}
      {billingNote && <p role={billingNote.warning ? 'alert' : 'status'} style={billingNote.warning ? styles.errorMsg : { ...styles.errorMsg, color: 'var(--bento-t2)', background: 'var(--bento-line)' }}>{billingNote.text}</p>}
      <div style={styles.moderationLayout}>
        <div style={styles.moderationList}>
          <div style={styles.filterRow}>
            <button style={{ ...styles.chipBtn, background: 'var(--bento-card)', ...(filter === 'queue' ? styles.chipBtnActive : null) }} onClick={() => show('queue')}>{M('filterQueue', { n: queueList.length })}</button>
            <button style={{ ...styles.chipBtn, background: 'var(--bento-card)', ...(filter === 'resolved' ? styles.chipBtnActive : null) }} onClick={() => show('resolved')}>{M('filterResolved')}</button>
          </div>
          <div style={styles.whiteCard}>
            {!data && <p style={styles.hint}>{t('admin.loading', undefined, lang)}</p>}
            {data && visibleList.length === 0 && <p style={styles.hint}>{M('empty')}</p>}
            {filter !== 'resolved' && visibleList.map(item => (
              <button
                key={`${item.kind}-${item.id}`} type="button"
                style={{ ...styles.moderationRow, ...(selected?.kind === item.kind && selected?.id === item.id ? styles.moderationRowActive : {}) }}
                onClick={() => setSelected({ kind: item.kind, id: item.id })}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <p style={styles.userRowName}>
                    {`${item.reportedName}${item.groupName ? ` · ${item.groupName}` : ''}`}
                  </p>
                  <p style={styles.userRowEmail}>
                    {item.kind === 'message_report' && M('reasonWithCount', { reason: t(`report.reason.${item.reason}`, undefined, lang), n: item.reportCount })}
                    {item.kind === 'admin_report' && t(`reportProblem.category.${item.category}`, undefined, lang)}
                  </p>
                </div>
                {item.escalated ? <span style={styles.pendingBadge}>{M('escalatedBadge')}</span> : <span style={styles.moderationTime}>{relativeHoursOrDays(item.createdAt, lang)}</span>}
              </button>
            ))}
            {filter === 'resolved' && visibleList.map(item => (
              <button
                key={`${item.kind}-${item.id}`} type="button"
                style={{ ...styles.moderationRow, ...(selected?.id === item.id ? styles.moderationRowActive : {}) }}
                onClick={() => setSelected({ kind: item.kind, id: item.id })}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <p style={styles.userRowName}>{item.personName || t(`reportProblem.category.${item.category}`, undefined, lang)}</p>
                  <p style={styles.userRowEmail}>{[item.groupName, item.decision && M(`decision.${item.decision}`)].filter(Boolean).join(' · ')}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div style={styles.moderationDetail}>
          {!caseDetail && <p style={styles.hint}>{M('selectHint')}</p>}
          {caseDetail && <ModerationCaseCard detail={caseDetail} lang={lang} />}
          {caseDetail && filter !== 'resolved' && (
            <div style={styles.moderationFooter}>
              <input
                style={styles.textInput} value={reason} onChange={e => setReason(e.target.value)}
                placeholder={M('reasonPlaceholder', { name: caseDetail.reportedName || caseDetail.attachedName || '' })}
              />
              <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                {caseDetail.kind === 'message_report' && (
                  <button className="btn-primary" style={{ width: 'auto', padding: '10px 16px' }} disabled={busy || !reason.trim()} onClick={() => decide('deleted_message')}>{M('deleteMessageBtn')}</button>
                )}
                {casePerson(caseDetail) && (
                  <button className="btn-secondary" style={{ width: 'auto', padding: '10px 16px' }} disabled={busy || !reason.trim()} onClick={() => decide('muted_user')}>{M('mute7Btn')}</button>
                )}
                {casePerson(caseDetail) && (
                  <button style={styles.destructiveBtn} disabled={busy || !reason.trim()} onClick={() => decide('blocked_account')}>{M('blockAccountBtn')}</button>
                )}
                <button className="btn-secondary" style={{ width: 'auto', padding: '10px 16px' }} disabled={busy} onClick={() => decide('archived')}>{M('archiveBtn')}</button>
              </div>
            </div>
          )}
        </div>
      </div>

      {rulesOpen && (
        <AdminModal title={M('contentRulesTitle')} onClose={() => setRulesOpen(false)}>
          <p style={{ ...styles.replyPreviewBody, marginBottom: 10 }}>{M('contentRulesIntro')}</p>
          {['propaganda', 'cobranca', 'linguagem_agressiva', 'conteudo_improprio', 'outro'].map(id => (
            <div key={id} style={{ ...styles.replyPreview, marginTop: 0, marginBottom: 8 }}>
              <p style={styles.replyPreviewLabel}>{t(`report.reason.${id}`, undefined, lang)}</p>
              <p style={styles.replyPreviewBody}>{M(`contentRule.${id}`)}</p>
            </div>
          ))}
        </AdminModal>
      )}
    </div>
  )
}

function ModerationCaseCard({ detail, lang }) {
  const M = (k, vars) => t(`admin.moderation.${k}`, vars, lang)
  const locale = lang === 'en' ? 'en-US' : 'pt-BR'

  if (detail.kind === 'admin_report') {
    return (
      <div style={styles.whiteCard}>
        <p style={styles.userRowName}>{t(`reportProblem.category.${detail.category}`, undefined, lang)} · {detail.groupName}</p>
        <p style={styles.userRowEmail}>{new Date(detail.createdAt).toLocaleString(locale)}</p>
        <div style={styles.replyPreview}>
          <p style={styles.replyPreviewBody}>{detail.body}</p>
        </div>
        {detail.attachedName && (
          <div style={styles.replyPreview}>
            <p style={styles.replyPreviewLabel}>{M('attachedPersonLabel')}</p>
            <p style={styles.replyPreviewBody}>{detail.attachedName}</p>
          </div>
        )}
      </div>
    )
  }

  // message_report
  return (
    <>
      <div style={styles.whiteCard}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
          <div>
            <p style={styles.userRowName}>{M('caseTitle', { id: detail.id.slice(0, 8) })}</p>
            <p style={styles.userRowEmail}>{detail.reportedName} · {detail.groupName} · {new Date(detail.createdAt).toLocaleString(locale)}</p>
          </div>
          <span style={styles.pendingBadge}>{M('escalatedBadge')}</span>
        </div>
        <div style={styles.replyPreview}>
          <p style={styles.replyPreviewBody}>&ldquo;{detail.messageSnapshot}&rdquo;</p>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginTop: 10 }}>
          <div style={styles.userDetailStatBox}>
            <p style={styles.replyPreviewLabel}>{M('reasonsLabel')}</p>
            <p style={styles.replyPreviewBody}>{t(`report.reason.${detail.reason}`, undefined, lang)}{detail.reasonDetail ? ` — ${detail.reasonDetail}` : ''}</p>
          </div>
          <div style={styles.userDetailStatBox}>
            <p style={styles.replyPreviewLabel}>{M('groupAdminLabel')}</p>
            <p style={styles.replyPreviewBody}>{detail.groupModeratorName || '—'}</p>
          </div>
          <div style={{ ...styles.userDetailStatBox, background: 'var(--bento-sand)' }}>
            <p style={styles.replyPreviewLabel}>{M('historyLabel')}</p>
            <p style={styles.replyPreviewBody}>{M('priorReports', { n: (detail.priorReportsCount ?? 0) + 1 })}</p>
          </div>
        </div>
      </div>

      {detail.context.length > 0 && (
        <div style={styles.whiteCard}>
          <p style={styles.replyPreviewLabel}>{M('conversationContextLabel')}</p>
          {detail.context.map(c => (
            <p key={c.id} style={{ ...styles.replyPreviewBody, fontWeight: c.isReported ? 700 : 500, color: c.isReported ? 'var(--bento-ink)' : 'var(--bento-t3)', marginTop: 6 }}>
              {new Date(c.createdAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })} · {c.name} — {c.body}
            </p>
          ))}
        </div>
      )}
    </>
  )
}

// ══════════════════════════ Grupos e igrejas (42g, Bloco 4) ══════════════════════════
function GroupsAdminSection({ lang, focusId = null }) {
  const G = (k, vars) => t(`admin.groups.${k}`, vars, lang)
  const { open } = usePainel()
  const [data, setData] = useState(null)
  const [selectedId, setSelectedId] = useState(focusId)
  const [detail, setDetail] = useState(null)
  const [error, setError] = useState('')
  const [confirmName, setConfirmName] = useState('')
  const [busy, setBusy] = useState(false)
  const [changingAdmin, setChangingAdmin] = useState(false)
  const [newAdminId, setNewAdminId] = useState('')
  const [messagingAdmin, setMessagingAdmin] = useState(false)
  const [adminMessage, setAdminMessage] = useState('')
  const [messageSent, setMessageSent] = useState(false)
  const [wallOpen, setWallOpen] = useState(false)
  const [wallComments, setWallComments] = useState(null)

  function reload() {
    getAdminGroupsList().then(d => {
      setData(d)
      if (!selectedId && d.groups.find(g => g.flagged)) setSelectedId(d.groups.find(g => g.flagged).id)
    }).catch(err => setError(err.message))
  }
  useEffect(reload, [])

  useEffect(() => {
    if (!selectedId) { setDetail(null); return }
    setDetail(null)
    setConfirmName('')
    setChangingAdmin(false)
    setMessagingAdmin(false)
    setWallOpen(false)
    // Só a resposta do grupo selecionado vale: uma resposta atrasada do
    // grupo anterior mostrava o nome de um e a ação caía no outro.
    let cancelled = false
    getAdminGroupDetail(selectedId).then(d => { if (!cancelled) setDetail(d) }).catch(err => { if (!cancelled) setError(err.message) })
    return () => { cancelled = true }
  }, [selectedId])

  async function runAction(action, extra) {
    if (!selectedId || busy) return
    // O painel tem de estar mostrando o mesmo grupo em que a ação cai.
    if (detail?.id && detail.id !== selectedId) return
    setBusy(true)
    setError('')
    try {
      await adminGroupAction({ groupId: selectedId, action, ...extra })
      if (action === 'end_group') { setSelectedId(null); setDetail(null) }
      setChangingAdmin(false)
      setNewAdminId('')
      if (action === 'message_admin') {
        setMessageSent(true)
        setAdminMessage('')
        setTimeout(() => { setMessageSent(false); setMessagingAdmin(false) }, 1400)
      }
      reload()
      if (selectedId && action !== 'end_group') { const id = selectedId; getAdminGroupDetail(id).then(d => { if (d?.id === id || !d?.id) setDetail(d) }).catch(() => {}) }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function openWall() {
    setWallOpen(true)
    setWallComments(null)
    getGroupWall(selectedId).then(setWallComments).catch(err => setError(err.message))
  }

  const groups = data?.groups ?? []

  return (
    <div style={styles.sectionBody}>
      <SectionHeader
        title={G('title')}
        subtitle={data ? G('subtitle', { active: data.activeCount, flagged: data.flaggedCount, stopped: data.stoppedCount }) : ''}
        right={<button className="btn-secondary" style={{ width: 'auto', padding: '9px 16px' }} onClick={() => downloadCsv('grupos.csv', groups.map(g => ({ nome: g.name, admin: g.adminName, membros: g.memberCount, lendo: pctOrDash(g.readingPct), estado: g.flagged ? 'sinalizado' : g.stopped ? 'parado' : 'ativo' })))}>{G('exportBtn')}</button>}
      />
      {error && <p style={styles.errorMsg}>{error}</p>}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
        <div style={styles.userDetailStatBox}>
          <p style={styles.replyPreviewLabel}>{G('activeLabel')}</p>
          <p style={styles.userRowName}>{data?.activeCount ?? '—'}</p>
        </div>
        <div style={styles.userDetailStatBox}>
          <p style={styles.replyPreviewLabel}>{G('avgMembersLabel')}</p>
          <p style={styles.userRowName}>{groups.length ? Math.round(groups.reduce((s, g) => s + g.memberCount, 0) / groups.length) : '—'}</p>
        </div>
        <div style={{ ...styles.userDetailStatBox, background: 'var(--bento-sand)' }}>
          <p style={styles.replyPreviewLabel}>{G('flaggedLabel')}</p>
          <p style={styles.userRowName}>{data?.flaggedCount ?? '—'}</p>
        </div>
      </div>

      <div style={styles.twoPane}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={styles.whiteCard}>
            <div style={styles.groupTableHead}>
              <span style={{ flex: 2 }}>{G('colGroup')}</span>
              <span style={{ flex: 1 }}>{G('colAdmin')}</span>
              <span style={{ width: 70, textAlign: 'right' }}>{G('colMembers')}</span>
              <span style={{ width: 70, textAlign: 'right' }}>{G('colReading')}</span>
              <span style={{ width: 90, textAlign: 'right' }}>{G('colStatus')}</span>
            </div>
            {!data && <p style={styles.hint}>{t('admin.loading', undefined, lang)}</p>}
            {groups.map(g => (
              <button
                key={g.id} type="button" onClick={() => setSelectedId(g.id)}
                style={{ ...styles.groupTableRow, ...(g.flagged ? styles.groupTableRowFlagged : {}), ...(selectedId === g.id ? styles.moderationRowActive : {}) }}
              >
                <span style={{ flex: 2, fontWeight: 700, color: 'var(--bento-ink)' }}>{g.name}</span>
                <span style={{ flex: 1, color: 'var(--bento-t3)' }}>{g.adminName}</span>
                <span style={{ width: 70, textAlign: 'right', color: 'var(--bento-ink)', fontWeight: 700 }}>{g.memberCount}</span>
                <span style={{ width: 70, textAlign: 'right', color: 'var(--bento-t3)' }}>{pctOrDash(g.readingPct)}</span>
                <span style={{ width: 90, textAlign: 'right', color: g.flagged ? 'var(--bento-destructive)' : g.stopped ? 'var(--bento-t3)' : 'var(--bento-t3)', fontWeight: g.flagged ? 800 : 500, fontSize: 11 }}>
                  {g.flagged ? G('statusFlagged') : g.stopped ? (g.lastReadDaysAgo == null ? G('statusStoppedLong') : G('statusStopped', { n: g.lastReadDaysAgo })) : G('statusActive')}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div style={{ width: 320, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {!detail && <p style={styles.hint}>{G('selectHint')}</p>}
          {detail && (
            <>
              <div style={styles.whiteCard}>
                <p style={styles.userRowName}>{detail.name}</p>
                <p style={styles.userRowEmail}>{G('createdOn', { date: new Date(detail.createdAt).toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR') })}</p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, marginTop: 10 }}>
                  <div style={styles.userDetailStatBox}><p style={styles.replyPreviewLabel}>{G('colMembers')}</p><p style={styles.userRowName}>{detail.memberCount}</p></div>
                  <div style={styles.userDetailStatBox}><p style={styles.replyPreviewLabel}>{G('recentJoinsLabel')}</p><p style={styles.userRowName}>+{detail.recentJoins}</p></div>
                  <div style={styles.userDetailStatBox}><p style={styles.replyPreviewLabel}>{G('colReading')}</p><p style={styles.userRowName}>{pctOrDash(detail.readingPct)}</p></div>
                </div>
                {detail.flagged && (
                  <div style={{ ...styles.replyPreview, background: 'var(--bento-sand)', marginTop: 10 }}>
                    <p style={styles.replyPreviewLabel}>{G('whyFlaggedLabel')}</p>
                    <p style={styles.replyPreviewBody}>{detail.whyFlagged}</p>
                  </div>
                )}
              </div>

              <div style={styles.whiteCard}>
                {messagingAdmin ? (
                  <div style={{ marginBottom: 8 }}>
                    {messageSent ? (
                      <p style={styles.hint}>{G('messageSentHint')}</p>
                    ) : (
                      <>
                        <textarea style={styles.grantReasonInput} rows={3} value={adminMessage} onChange={e => setAdminMessage(e.target.value)} placeholder={G('talkToAdminPlaceholder')} />
                        <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                          <button className="btn-secondary" style={{ width: 'auto', padding: '8px 14px' }} disabled={busy} onClick={() => setMessagingAdmin(false)}>{t('admin.cancelBtn', undefined, lang)}</button>
                          <button className="btn-primary" style={{ width: 'auto', padding: '8px 14px' }} disabled={busy || !adminMessage.trim()} onClick={() => runAction('message_admin', { message: adminMessage })}>{G('sendMessageBtn')}</button>
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <button className="btn-secondary" style={{ ...styles.groupActionRow }} disabled={!detail.adminUserId} onClick={() => setMessagingAdmin(true)}>{G('talkToAdminBtn')}</button>
                )}
                <button className="btn-secondary" style={styles.groupActionRow} onClick={() => open({ type: 'members', group: detail })}>{t('admin.areas.membersBtn', { n: detail.memberCount }, lang)}</button>
                <button className="btn-secondary" style={styles.groupActionRow} onClick={openWall}>{G('viewWallBtn')}</button>
                {changingAdmin ? (
                  <div style={{ marginBottom: 8 }}>
                    <select style={styles.textInput} value={newAdminId} onChange={e => setNewAdminId(e.target.value)}>
                      <option value="">{G('changeAdminBtn')}</option>
                      {(detail.otherMembers ?? []).map(m => <option key={m.userId} value={m.userId}>{m.name}</option>)}
                    </select>
                    <button
                      className="btn-secondary" style={{ ...styles.groupActionRow, marginTop: 6 }}
                      disabled={busy || !newAdminId} onClick={() => runAction('change_admin', { newAdminUserId: newAdminId })}
                    >
                      {G('confirmChangeAdminBtn')}
                    </button>
                  </div>
                ) : (
                  <button className="btn-secondary" style={styles.groupActionRow} disabled={busy || (detail.otherMembers ?? []).length === 0} onClick={() => setChangingAdmin(true)}>{G('changeAdminBtn')}</button>
                )}
                <button className="btn-secondary" style={{ ...styles.groupActionRow, marginBottom: 0 }} disabled={busy} onClick={() => runAction('invalidate_code')}>{G('invalidateCodeBtn')}</button>
              </div>

              <div style={styles.endGroupCard}>
                <p style={styles.replyPreviewLabel}>{G('endGroupLabel')}</p>
                <p style={{ ...styles.replyPreviewBody, color: 'rgba(255,255,255,.7)' }}>{G('endGroupConsequence', { n: detail.memberCount })}</p>
                <input
                  style={styles.endGroupInput} value={confirmName} onChange={e => setConfirmName(e.target.value)}
                  placeholder={G('typeNameToConfirm', { name: detail.name })}
                />
                <button
                  style={{ ...styles.endGroupBtn, ...(confirmName.trim() !== detail.name ? styles.btnDisabledLook : {}) }}
                  disabled={busy || confirmName.trim() !== detail.name}
                  onClick={() => runAction('end_group')}
                >
                  {G('endGroupBtn', { name: detail.name })}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {wallOpen && (
        <AdminModal title={G('wallTitle', { name: detail?.name ?? '' })} onClose={() => setWallOpen(false)}>
          {!wallComments && <p style={styles.hint}>{t('admin.loading', undefined, lang)}</p>}
          {wallComments?.length === 0 && <p style={styles.hint}>{G('wallEmpty')}</p>}
          {wallComments?.map(c => (
            <div key={c.id} style={{ ...styles.replyPreview, marginTop: 0, marginBottom: 8 }}>
              <p style={styles.replyPreviewLabel}>{c.name} · {new Date(c.createdAt).toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR')}</p>
              <p style={styles.replyPreviewBody}>{c.body}</p>
            </div>
          ))}
        </AdminModal>
      )}
    </div>
  )
}

// Modal genérico (desktop) — sem PNG desenhando isto no pacote ("Ver
// mural do grupo"/"Regras de conteúdo" não tinham tela própria); segue a
// mesma identidade visual do resto do painel (whiteCard, tokens bento).
function AdminModal({ title, onClose, children }) {
  return (
    <div style={styles.modalBackdrop} onClick={onClose}>
      <div style={styles.modalPanel} onClick={e => e.stopPropagation()}>
        <div style={styles.modalHeader}>
          <p style={styles.sectionTitle}>{title}</p>
          <button style={styles.modalCloseBtn} onClick={onClose} aria-label="close" data-voltar="">
            <AppIcon name="X" size={16} color="var(--bento-t3)" />
          </button>
        </div>
        <div style={styles.modalBody}>{children}</div>
      </div>
    </div>
  )
}

