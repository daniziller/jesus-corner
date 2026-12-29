// Painel do admin no celular: as mesmas cinco áreas do computador (Hoje,
// Pessoas, Grupos, Caixa e Relatórios — src/admin/areasMath.js) numa casca
// de telefone, com a barra preta embaixo. As telas de src/admin/ são as
// mesmas, com `compact`; só Grupos, o caso de moderação e "Todos os números"
// têm desenho próprio aqui. Toda ação usa os mesmos endpoints.
import { useState, useEffect, useCallback } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { formatAmount } from '../billing/formatAmount'
import AccountsCard from '../admin/AccountsCard'
import LiveCard from '../admin/LiveCard'
import HojeSection from '../admin/HojeSection'
import PessoasSection from '../admin/PessoasSection'
import CaixaSection from '../admin/CaixaSection'
import RelatoriosSection from '../admin/RelatoriosSection'
import AreaDetalhe from '../admin/AreaDetalhe'
import { AREAS, areaOf, isDetail, inboxCount } from '../admin/areasMath'
import { PainelProvider, usePainel } from '../admin/Painel'
import { getAdminMetrics } from '../admin/adminStore'
import {
  getModerationCase, decideModerationCase, casePerson,
  getAdminGroupsList, getAdminGroupDetail, adminGroupAction, getGroupWall,
} from '../admin/masterModerationStore'
import { blockBillingNote } from '../admin/blockBillingNote'

function M(key, vars, lang) { return t(`admin.mobile.${key}`, vars, lang) }
// Português pluraliza substantivo — "1 grupo" vs "3 grupos" — então onde a
// contagem pode mesmo ser 1 de verdade (não só no exemplo do quadro),
// duas chaves (Singular/Plural) em vez de uma só, mesmo padrão já usado
// em admin.groupReport.timeOpenHours/timeOpenDays.
function pluralKey(n, base) { return Math.abs(n) === 1 ? `${base}Singular` : `${base}Plural` }
// readingPct vem null quando a leitura do grupo não carregou (api/admin/groups.js)
// — mostra "leitura indisponível" em vez de "null% lendo".
function membersReadingLine(g, lang) {
  if (g.readingPct == null) return M(pluralKey(g.memberCount, 'membersReadingUnknown'), { n: g.memberCount }, lang)
  return M(pluralKey(g.memberCount, 'membersReading'), { n: g.memberCount, pct: g.readingPct }, lang)
}
function initials(name) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '·'
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase()
}
function monthYear(iso, lang) {
  if (!iso) return ''
  const d = new Date(iso)
  return d.toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', { month: 'short', year: '2-digit' }).replace('.', '')
}
function relativeTime(iso, lang) {
  if (!iso) return ''
  const ms = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(ms / 60000)
  if (mins < 60) return M('agoMinutes', { n: mins }, lang)
  const hours = Math.floor(mins / 60)
  if (hours < 24) return M('agoHours', { n: hours }, lang)
  return M('agoDays', { n: Math.floor(hours / 24) }, lang)
}
function timeOfDay(iso, lang) {
  if (!iso) return ''
  return new Date(iso).toLocaleTimeString(lang === 'en' ? 'en-US' : 'pt-BR', { hour: '2-digit', minute: '2-digit' })
}

// ══════════════════════════ casca ══════════════════════════
export default function AdminMobileShell({ session, onExitAdmin }) {
  const { lang } = session
  const [section, setSection] = useState('today')
  // O caso ou grupo que uma linha mandou abrir ({ kind, id } ou { id }).
  const [focus, setFocus] = useState(null)
  const goTo = useCallback((id, next = null) => { setFocus(next); setSection(id) }, [])
  const openGroup = useCallback(id => goTo('groups', { id }), [goTo])
  const openCase = useCallback(c => goTo('moderation', c), [goTo])
  const area = areaOf(section)
  const goBack = () => goTo(area)

  return (
    <PainelProvider lang={lang} onOpenGroup={openGroup} onOpenCase={openCase} onGo={goTo}>
    <div className="hide-on-desktop" style={styles.shell}>
      {/* `key`: cada tela abre no alto, não onde a anterior estava. */}
      <div key={section} style={styles.screenArea}>
        {section === 'today' && <div style={styles.scrollBody}><HojeSection lang={lang} compact /></div>}
        {section === 'people' && <div style={styles.scrollBody}><PessoasSection lang={lang} compact /></div>}
        {section === 'groups' && <GroupsMobile key={focus?.id ?? 'todos'} lang={lang} focusGroupId={focus?.id ?? null} />}
        {section === 'inbox' && <div style={styles.scrollBody}><CaixaSection lang={lang} compact /></div>}
        {section === 'reports' && <div style={styles.scrollBody}><RelatoriosSection lang={lang} compact /></div>}
        {section === 'overview' && <OverviewMobile lang={lang} session={session} onBack={goBack} />}
        {section === 'moderation' && focus && <ModerationCaseMobile lang={lang} kind={focus.kind} id={focus.id} resolved={!!focus.resolved} onBack={goBack} />}
        {isDetail(section) && !['overview', 'moderation'].includes(section) && (
          <div style={styles.scrollBody}><AreaDetalhe section={section} lang={lang} compact onBack={goBack} /></div>
        )}
      </div>

      <nav style={styles.bottomNav}>
        {/* Saída do painel sempre à vista, em toda tela do admin. */}
        <button type="button" style={styles.navBtn} onClick={onExitAdmin} data-sair-admin="">
          <span style={styles.navIconWrap}><AppIcon name="Home" size={22} color="var(--bento-t5)" /></span>
          <span style={{ ...styles.navLabel, color: 'var(--bento-t5)' }}>{t('admin.areas.app', undefined, lang)}</span>
        </button>
        <span style={styles.navDivider} aria-hidden="true" />
        {AREAS.map(({ id, icon }) => {
          const active = id === area
          return (
            <button key={id} type="button" style={styles.navBtn} aria-current={active ? 'page' : undefined} onClick={() => goTo(id)}>
              <span style={styles.navIconWrap}>
                <AppIcon name={icon} size={22} color={active ? '#fff' : 'var(--bento-t5)'} />
                {id === 'inbox' && <InboxBadge />}
              </span>
              <span style={{ ...styles.navLabel, color: active ? 'var(--bento-accent)' : 'var(--bento-t5)' }}>{t(`admin.areas.${id}`, undefined, lang)}</span>
            </button>
          )
        })}
      </nav>
    </div>
    </PainelProvider>
  )
}

// Quantas coisas esperam uma resposta: o mesmo total da Caixa de entrada.
function InboxBadge() {
  const { inbox } = usePainel()
  const n = inboxCount(inbox.data)
  return n > 0 ? <span style={styles.navDotBadge}>{n}</span> : null
}

// Cabeçalho preto comum a toda tela do Master no celular.
function DarkHeader({ children }) {
  return <div style={styles.darkHeader}>{children}</div>
}
function BackHeader({ title, subtitle, onBack }) {
  return (
    <DarkHeader>
      <button type="button" style={styles.backBtn} onClick={onBack} data-voltar=""><AppIcon name="ChevronLeft" size={20} color="#fff" /></button>
      <p style={styles.backHeaderTitle}>{title}</p>
      {subtitle && <p style={styles.backHeaderSub}>{subtitle}</p>}
    </DarkHeader>
  )
}
// Folha inferior com véu (Rule 2: "folhas inferiores com véu") — usada
// onde uma ação precisa de um motivo digitado antes de confirmar, sem
// sair da tela.
function Sheet({ title, onClose, children }) {
  return (
    <div style={styles.sheetVeil} onClick={onClose}>
      <div style={styles.sheetPanel} onClick={e => e.stopPropagation()}>
        <div style={styles.sheetHandle} />
        <p style={styles.cardTitle}>{title}</p>
        {children}
      </div>
    </div>
  )
}
function StatChip({ label, value, sub, tone }) {
  return (
    <div style={{ ...styles.statChip, background: tone === 'dark' ? 'var(--bento-card-soft)' : 'var(--bento-bg)' }}>
      <p style={styles.statChipValue}>{value}</p>
      <p style={styles.statChipLabel}>{sub ?? label}</p>
    </div>
  )
}

// ══════════════════════════ 42a — Visão geral ══════════════════════════
function OverviewMobile({ lang, session, onBack }) {
  const [metrics, setMetrics] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    getAdminMetrics({ days: 30 }).then(setMetrics).catch(() => setFailed(true))
  }, [])

  if (!metrics) {
    return (
      <div style={styles.scrollBody}>
        <BackHeader title={M('overviewTitle', undefined, lang)} onBack={onBack} />
        <div style={styles.body}><p style={styles.hint}>{t(failed ? 'admin.today.loadFailed' : 'admin.loading', undefined, lang)}</p></div>
      </div>
    )
  }
  const { subscriptions, dau, ai, groups, weeklySignups } = metrics
  const maxWeek = Math.max(1, ...weeklySignups.map(w => w.count))
  const dauPct = metrics.users.total > 0 ? Math.round((dau / metrics.users.total) * 100) : 0
  const now = new Date()
  const dateLabel = now.toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  const dateCap = dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)

  return (
    <div style={styles.scrollBody}>
      <DarkHeader>
        <div style={styles.overviewHeadRow}>
          <button type="button" style={styles.backBtn} onClick={onBack} aria-label={t('a11y.goBack', undefined, lang)} data-voltar=""><AppIcon name="ChevronLeft" size={20} color="#fff" /></button>
          <span style={styles.adminBadge}>{M('adminBadge', undefined, lang)}</span>
          <div style={{ flex: 1 }} />
          <span style={styles.avatarChip}>{session.avatarInitials}</span>
        </div>
        <p style={styles.h1White}>{M('overviewTitle', undefined, lang)}</p>
        <p style={styles.subWhite}>{M('overviewSubtitle', { date: dateCap, time: timeOfDay(now.toISOString(), lang) }, lang)}</p>
        <div style={styles.twoCol}>
          <div style={styles.darkCardChip}>
            <p style={styles.chipLabel}>{M('subscribersLabel', undefined, lang)}</p>
            <p style={styles.chipValueLg}>{subscriptions.activeTotal.toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR')}</p>
            <p style={styles.chipAccentSub}>+{subscriptions.newActiveIn30d} · {subscriptions.newActivePct30d != null ? `${subscriptions.newActivePct30d}%` : '—'}</p>
          </div>
          <div style={styles.darkCardChip}>
            <p style={styles.chipLabel}>{M('mrrLabel', undefined, lang)}</p>
            <p style={styles.chipValueLg}>{formatAmount(subscriptions.mrrCents.brl, 'brl')}</p>
            <p style={styles.chipAccentSub}>{M('churnLabel', { pct: subscriptions.churnPct30d ?? '—' }, lang)}</p>
          </div>
        </div>
      </DarkHeader>

      <div style={styles.body}>
        <div style={styles.threeCol}>
          <StatChip label={M('activeTodayLabel', undefined, lang)} value={dau} sub={M('activeTodayLabel', undefined, lang)} />
          <StatChip label={M('trialsLabel', undefined, lang)} value={subscriptions.trialCount} sub={M('trialsLabel', undefined, lang)} />
          <StatChip label={M('groupsLabel', undefined, lang)} value={groups.totalCount} sub={M('groupsLabel', undefined, lang)} />
        </div>
        <div style={styles.threeColSubs}>
          <p style={styles.chipSubMuted}>{M('pctOfBase', { pct: dauPct }, lang)}</p>
          <p style={styles.chipSubMuted}>{M('trialsConvert', { pct: subscriptions.trialConversionPct ?? '—' }, lang)}</p>
          <p style={styles.chipSubMuted}>{M('totalSuffix', undefined, lang)}</p>
        </div>

        <LiveCard lang={lang} compact show="online" />

        <AccountsCard lang={lang} accounts={metrics.accounts} paid={metrics.paid} origin={metrics.origin} compact />

        <div style={styles.whiteCard}>
          <div style={styles.cardTopRow}>
            <p style={styles.cardKicker}>{M('newSubscribersTitle', undefined, lang)}</p>
            <span style={styles.cardHeaderAside}>{M('last12Weeks', undefined, lang)}</span>
          </div>
          <div style={styles.barsRow}>
            {weeklySignups.map((w, i) => (
              <div key={w.weekStart} style={{ flex: 1, height: `${Math.max(6, Math.round((w.count / maxWeek) * 100))}%`, borderRadius: 5, background: i === weeklySignups.length - 1 ? 'var(--bento-accent)' : 'var(--bento-ink)' }} />
            ))}
          </div>
        </div>

        <div style={styles.darkCard}>
          <p style={styles.iaKicker}><AppIcon name="Sparkles" size={12} color="var(--bento-accent)" /> {M('aiTodayTitle', undefined, lang)}</p>
          <p style={styles.iaValue}>{ai.questionsToday.toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR')} <span style={styles.iaValueSub}>{M('aiQuestionsAndCost', { cost: formatAmount(Math.round(ai.estimatedCostTodayBrl * 100), 'brl') }, lang)}</span></p>
        </div>
      </div>
    </div>
  )
}

// ══════════════════════════ 42c — Denúncia ══════════════════════════
// `resolved`: já foi decidido; mostra o caso, sem os botões.
function ModerationCaseMobile({ lang, kind, id, resolved, onBack }) {
  const { changed } = usePainel()
  const [detail, setDetail] = useState(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [loadFailed, setLoadFailed] = useState(false)
  // `cancelled`: trocar de caso rápido não deixa a resposta atrasada do
  // anterior aparecer no lugar. Falha mostra o erro COM voltar — antes a
  // aba ficava presa em "Carregando" até recarregar o app.
  useEffect(() => {
    let cancelled = false
    setDetail(null)
    setLoadFailed(false)
    getModerationCase(kind, id)
      .then(d => { if (!cancelled) setDetail(d) })
      .catch(() => { if (!cancelled) setLoadFailed(true) })
    return () => { cancelled = true }
  }, [kind, id])

  if (loadFailed) {
    return (
      <div style={styles.scrollBody}>
        <BackHeader title={t('admin.moderation.caseTitle', { id: String(id ?? '').slice(0, 4).toUpperCase() }, lang)} onBack={onBack} />
        <div style={styles.body}><p role="alert" style={{ ...styles.mutedLine, color: 'var(--bento-destructive)' }}>{M('caseLoadFailed', undefined, lang)}</p></div>
      </div>
    )
  }
  if (!detail) return <div style={styles.loadingBody}><p style={styles.hint}>{t('admin.loading', undefined, lang)}</p></div>

  async function decide(decision) {
    if (decision === 'blocked_account' && !window.confirm(t('admin.moderation.blockAccountConfirm', undefined, lang))) return
    setBusy(true)
    setError('')
    try {
      const result = await decideModerationCase({ kind, id, decision, reason })
      // Bloqueio: conta o que houve com a assinatura (cancelada no Stripe,
      // falha ao cancelar, ou de loja — a pessoa cancela por lá).
      const note = decision === 'blocked_account' ? blockBillingNote(result) : null
      if (note) window.alert(t(note.key, note.vars, lang))
      changed()
      onBack()
    } catch (err) {
      setError(err.message === 'already_decided' ? t('admin.moderation.alreadyDecidedError', undefined, lang) : err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={styles.scrollBody}>
      <BackHeader title={t('admin.moderation.caseTitle', { id: (detail.id ?? '').slice(0, 4).toUpperCase() }, lang)} subtitle={resolved ? t('admin.areas.resolvedOne', undefined, lang) : M('reportOpenFor', { time: relativeTime(detail.createdAt, lang) }, lang)} onBack={onBack} />
      <div style={styles.body}>
        {detail.kind === 'message_report' && (
          <>
            <div style={styles.whiteCard}>
              <p style={styles.cardKicker}>{M('reportedMessageTitle', undefined, lang)}</p>
              <div style={styles.personRow}>
                <span style={styles.avatarSm}>{initials(detail.reportedName)}</span>
                <div>
                  <p style={styles.personName}>{detail.reportedName}</p>
                  <p style={styles.personSub}>{detail.groupName} · {new Date(detail.createdAt).toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}</p>
                </div>
              </div>
              <p style={styles.quoteBubble}>&quot;{detail.messageSnapshot}&quot;</p>
            </div>

            <div style={styles.whiteCard}>
              <p style={styles.cardKicker}>{M('reportsCountTitle', { n: detail.reportCount ?? 1 }, lang)}</p>
              {(detail.reasonBreakdown ?? []).map(rb => (
                <div key={rb.reason} style={styles.breakdownRow}>
                  <span style={styles.dotBullet} />
                  <span style={{ flex: 1 }}>{t(`report.reason.${rb.reason}`, undefined, lang)}</span>
                  <span style={styles.breakdownCount}>{rb.count}</span>
                </div>
              ))}
              <div style={styles.hairline} />
              <p style={styles.mutedLine}>{M('groupAdminDidNotAct', { name: detail.groupModeratorName }, lang)}</p>
            </div>

            <div style={styles.sandCard}>
              <p style={styles.cardKicker}>{M('historyTitle', { name: (detail.reportedName ?? '').split(' ')[0] }, lang)}</p>
              <p style={styles.sandBody}>{[M('historyLine', { n: detail.reportsIn30Days ?? 1, groups: detail.groupsCount ?? 0, groupsNoun: M(pluralKey(detail.groupsCount ?? 0, 'groupWord'), undefined, lang) }, lang), detail.subscriberSince && M('historySince', { since: monthYear(detail.subscriberSince, lang) }, lang)].filter(Boolean).join(' · ')}</p>
            </div>

            {!resolved && <textarea style={styles.textArea} placeholder={M('reasonPlaceholder', undefined, lang)} value={reason} onChange={e => setReason(e.target.value)} />}
          </>
        )}

        {detail.kind === 'admin_report' && (
          <div style={styles.whiteCard}>
            <p style={styles.cardKicker}>{detail.groupName}</p>
            <p style={styles.cardTitle}>{t(`reportProblem.category.${detail.category}`, undefined, lang)}</p>
            <p style={styles.cardDetail}>{detail.body}</p>
            {!resolved && <textarea style={styles.textArea} placeholder={M('reasonPlaceholder', undefined, lang)} value={reason} onChange={e => setReason(e.target.value)} />}
          </div>
        )}
      </div>

      {!resolved && (
        <div style={styles.footerFixed}>
          <div style={styles.fourBtnGrid}>
            {error && <p role="alert" style={{ ...styles.mutedLine, gridColumn: '1 / -1', color: 'var(--bento-destructive)' }}>{error}</p>}
            {detail.kind === 'message_report' && <button type="button" className="btn-primary" style={styles.footerBtnPrimary} disabled={busy || !reason.trim()} onClick={() => decide('deleted_message')}>{t('admin.moderation.deleteMessageBtn', undefined, lang)}</button>}
            {casePerson(detail) && <button type="button" style={styles.footerBtnSecondary} disabled={busy || !reason.trim()} onClick={() => decide('muted_user')}>{t('admin.moderation.mute7Btn', undefined, lang)}</button>}
            {casePerson(detail) && <button type="button" style={styles.footerBtnDestructive} disabled={busy || !reason.trim()} onClick={() => decide('blocked_account')}>{t('admin.moderation.blockAccountBtn', undefined, lang)}</button>}
            <button type="button" style={styles.footerBtnMuted} disabled={busy} onClick={() => decide('archived')}>{M('archiveNoActionBtn', undefined, lang)}</button>
          </div>
        </div>
      )}
    </div>
  )
}

// "Falar com admin" (42e/42g) — sem folha desenhada pro pacote de mobile,
// mas um recado enlatado seria simular a ação (Regra 6); mesma folha de
// motivo/mensagem digitada na hora que já uso em outros lugares deste
// arquivo (Sheet), aqui reaproveitada pra escrever a mensagem de verdade.
function MessageAdminSheet({ lang, groupName, onClose, onSent }) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function send() {
    if (!message.trim()) return
    setBusy(true)
    try { await onSent(message); onClose() } finally { setBusy(false) }
  }
  return (
    <Sheet title={M('talkToAdminBtn', undefined, lang)} onClose={onClose}>
      <p style={styles.mutedLine}>{groupName}</p>
      <textarea style={styles.textArea} placeholder={t('admin.groups.talkToAdminPlaceholder', undefined, lang)} value={message} onChange={e => setMessage(e.target.value)} />
      <button type="button" className="btn-primary" style={styles.footerBtnPrimary} disabled={busy || !message.trim()} onClick={send}>{t('admin.groups.sendMessageBtn', undefined, lang)}</button>
    </Sheet>
  )
}

// ══════════════════════════ 42e — Grupos ══════════════════════════
const GROUP_PILLS = ['all', 'flagged', 'largest', 'stopped']

function GroupsMobile({ lang, focusGroupId }) {
  const [data, setData] = useState(null)
  const [pctSubscribersInGroup, setPctSubscribersInGroup] = useState(null)
  const [pill, setPill] = useState('all')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState(focusGroupId)
  const [messageTarget, setMessageTarget] = useState(null)

  const reload = useCallback(() => { getAdminGroupsList().then(setData).catch(() => {}) }, [])
  useEffect(() => { reload() }, [reload])
  useEffect(() => { getAdminMetrics({ days: 30 }).then(m => setPctSubscribersInGroup(m.groups.pctSubscribersInGroup)).catch(() => {}) }, [])

  if (selectedId) return <GroupDetailMobile lang={lang} groupId={selectedId} onBack={() => { setSelectedId(null); reload() }} />
  if (!data) return <div style={styles.loadingBody}><p style={styles.hint}>{t('admin.loading', undefined, lang)}</p></div>

  let rows = data.groups
  if (pill === 'flagged') rows = rows.filter(g => g.flagged)
  else if (pill === 'largest') rows = [...rows].sort((a, b) => b.memberCount - a.memberCount).slice(0, 20)
  else if (pill === 'stopped') rows = rows.filter(g => g.stopped)
  if (query.trim()) {
    const q = query.trim().toLowerCase()
    rows = rows.filter(g => g.name.toLowerCase().includes(q) || (g.adminName ?? '').toLowerCase().includes(q))
  }
  const flaggedFirst = [...rows].sort((a, b) => (b.flagged ? 1 : 0) - (a.flagged ? 1 : 0))

  return (
    <div style={styles.scrollBody}>
      <DarkHeader>
        <p style={styles.h1White}>{t('admin.areas.groups', undefined, lang)}</p>
        <p style={styles.subWhite}>{M('groupsSubtitle', { active: data.activeCount, pct: pctSubscribersInGroup ?? '—' }, lang)}</p>
        <div style={styles.searchRow}>
          <AppIcon name="Search" size={16} color="var(--bento-t5)" />
          <input style={styles.searchInput} placeholder={M('groupsSearchPlaceholder', undefined, lang)} value={query} onChange={e => setQuery(e.target.value)} />
        </div>
      </DarkHeader>
      <div style={{ padding: '14px 20px 0' }}>
        <div style={styles.pillRow}>
          {GROUP_PILLS.map(p => (
            <button key={p} type="button" style={{ ...styles.pill, ...(pill === p ? styles.pillActive : null) }} onClick={() => setPill(p)}>{M(`groupPill.${p}`, undefined, lang)}</button>
          ))}
        </div>
      </div>

      <div style={styles.body}>
        {flaggedFirst.filter(g => g.flagged).map(g => (
          <div key={g.id} style={styles.flaggedGroupCard}>
            <div style={styles.groupHeadRow}>
              <span style={styles.avatarSm}>{initials(g.name)}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={styles.cardTitle}>{g.name}</p>
                <p style={styles.personSub}>{g.adminName} · {M('createdIn', { date: monthYear(g.createdAt, lang) }, lang)}</p>
              </div>
              <span style={styles.pillFlagged}>{M('flaggedLabel', undefined, lang)}</span>
            </div>
            <div style={styles.threeColTight}>
              <StatChip value={g.memberCount} sub={M('membersLabel', undefined, lang)} />
              <StatChip value={`+${g.recentJoins}`} sub={M('in2Days', undefined, lang)} tone="dark" />
              <StatChip value={g.openReportsCount} sub={M(pluralKey(g.openReportsCount, 'reportWord'), undefined, lang)} />
            </div>
            <div style={styles.groupBtnRow}>
              <button type="button" className="btn-primary" style={styles.footerBtnPrimary} onClick={() => setSelectedId(g.id)}>{M('openGroupBtn', undefined, lang)}</button>
              <button type="button" style={styles.footerBtnSecondary} onClick={() => setMessageTarget(g)}>{M('talkToAdminBtn', undefined, lang)}</button>
              {/* "•••" do quadro — mesmas ações extras (código, mural,
                  encerrar) já vivem na tela de detalhe; sem menu flutuante
                  novo pra não inventar uma segunda superfície pras mesmas
                  ações. */}
              <button type="button" style={styles.moreIconBtn} onClick={() => setSelectedId(g.id)} aria-label={M('openGroupBtn', undefined, lang)}>
                <AppIcon name="MoreHorizontal" size={18} color="var(--bento-t2)" />
              </button>
            </div>
          </div>
        ))}

        <div style={styles.whiteCard}>
          {flaggedFirst.filter(g => !g.flagged).map((g, i) => (
            <button key={g.id} type="button" style={{ ...styles.listRow, borderTop: i > 0 ? '1px solid var(--bento-line)' : 'none' }} onClick={() => setSelectedId(g.id)}>
              <span style={styles.avatarSm}>{initials(g.name)}</span>
              <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                <p style={styles.personName}>{g.name}</p>
                <p style={styles.personSub}>{g.stopped ? (g.lastReadDaysAgo == null ? M('stoppedForLong', undefined, lang) : M(pluralKey(g.lastReadDaysAgo, 'stoppedFor'), { n: g.lastReadDaysAgo }, lang)) : membersReadingLine(g, lang)}</p>
              </div>
              <AppIcon name="ChevronRight" size={16} color="var(--bento-t4)" />
            </button>
          ))}
        </div>
      </div>

      {messageTarget && (
        <MessageAdminSheet
          lang={lang} groupName={messageTarget.name} onClose={() => setMessageTarget(null)}
          onSent={message => adminGroupAction({ groupId: messageTarget.id, action: 'message_admin', message })}
        />
      )}
    </div>
  )
}

function GroupDetailMobile({ lang, groupId, onBack }) {
  const { open } = usePainel()
  const [group, setGroup] = useState(null)
  const [wallOpen, setWallOpen] = useState(false)
  const [wall, setWall] = useState([])
  const [confirming, setConfirming] = useState(false)
  const [typedName, setTypedName] = useState('')
  const [busy, setBusy] = useState(false)
  const [messageOpen, setMessageOpen] = useState(false)
  const [actionError, setActionError] = useState('')

  const reload = useCallback(() => { getAdminGroupDetail(groupId).then(setGroup).catch(() => {}) }, [groupId])
  useEffect(() => { reload() }, [reload])

  if (!group) return <div style={styles.loadingBody}><p style={styles.hint}>{t('admin.loading', undefined, lang)}</p></div>

  async function act(action) {
    // Código novo derruba o atual na hora: um toque sem querer não pode fazer isso.
    if (action === 'invalidate_code' && !window.confirm(M('invalidateCodeConfirm', undefined, lang))) return
    setBusy(true)
    setActionError('')
    try {
      await adminGroupAction({ groupId, action })
      // Grupo encerrado não existe mais: o reload daria 404 e a tela ficava
      // mostrando o grupo apagado. Volta pra lista.
      if (action === 'end_group') { onBack(); return }
      reload()
    } catch {
      setActionError(M('actionFailed', undefined, lang))
    } finally { setBusy(false) }
  }

  return (
    <div style={styles.scrollBody}>
      <BackHeader title={group.name} subtitle={membersReadingLine(group, lang)} onBack={onBack} />
      <div style={styles.body}>
        {actionError && <p role="alert" style={{ ...styles.mutedLine, color: 'var(--bento-destructive)' }}>{actionError}</p>}
        <div style={styles.whiteCard}>
          <button type="button" style={styles.listRow} onClick={() => open({ type: 'members', group })}>
            <div style={{ flex: 1, textAlign: 'left' }}><p style={styles.rowTitle}>{t('admin.areas.membersBtn', { n: group.memberCount }, lang)}</p></div>
            <AppIcon name="ChevronRight" size={16} color="var(--bento-t4)" />
          </button>
          <div style={styles.hairline} />
          <button type="button" style={styles.listRow} onClick={() => act('invalidate_code')} disabled={busy}>
            <div style={{ flex: 1, textAlign: 'left' }}><p style={styles.rowTitle}>{M('invalidateCodeBtn', undefined, lang)}</p><p style={styles.rowSub}>{group.inviteCode}</p></div>
          </button>
          <div style={styles.hairline} />
          <button type="button" style={styles.listRow} onClick={() => { setWallOpen(true); getGroupWall(groupId).then(setWall) }}>
            <div style={{ flex: 1, textAlign: 'left' }}><p style={styles.rowTitle}>{M('viewWallBtn', undefined, lang)}</p></div>
            <AppIcon name="ChevronRight" size={16} color="var(--bento-t4)" />
          </button>
          <div style={styles.hairline} />
          <button type="button" style={styles.listRow} onClick={() => setMessageOpen(true)}>
            <div style={{ flex: 1, textAlign: 'left' }}><p style={styles.rowTitle}>{M('talkToAdminBtn', undefined, lang)}</p><p style={styles.rowSub}>{group.adminName}</p></div>
          </button>
        </div>

        {messageOpen && (
          <MessageAdminSheet lang={lang} groupName={group.name} onClose={() => setMessageOpen(false)} onSent={message => adminGroupAction({ groupId, action: 'message_admin', message })} />
        )}

        {wallOpen && (
          <div style={styles.sandCard}>
            <p style={styles.cardKicker}>{M('wallTitle', undefined, lang)}</p>
            {wall.length === 0 && <p style={styles.mutedLine}>{M('wallEmpty', undefined, lang)}</p>}
            {wall.slice(0, 15).map(c => (
              <div key={c.id} style={{ marginBottom: 8 }}>
                <p style={styles.historyText}><b>{c.name}</b> · {relativeTime(c.createdAt, lang)}</p>
                <p style={styles.mutedLine}>{c.body}</p>
              </div>
            ))}
          </div>
        )}

        <div style={styles.endGroupCard}>
          <p style={styles.cardKickerLight}>{M('endGroupTitle', undefined, lang)}</p>
          <p style={styles.endGroupBody}>{M('endGroupBody', { n: group.memberCount }, lang)}</p>
          {!confirming ? (
            <button type="button" style={styles.footerBtnMutedOnDark} onClick={() => setConfirming(true)}>{M('endGroupBtn', undefined, lang)}</button>
          ) : (
            <>
              <input style={styles.textInputOnDark} placeholder={group.name} value={typedName} onChange={e => setTypedName(e.target.value)} />
              <button type="button" style={styles.footerBtnDestructiveOnDark} disabled={typedName !== group.name || busy} onClick={() => act('end_group')}>{M('endGroupConfirmBtn', undefined, lang)}</button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

// ══════════════════════════ estilos ══════════════════════════
const styles = {
  shell: { position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: 'var(--bento-bg)', fontFamily: 'var(--font-bento)' },
  screenArea: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' },
  scrollBody: { flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column' },
  loadingBody: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  body: { display: 'flex', flexDirection: 'column', gap: 14, padding: '16px 16px 24px' },

  darkHeader: { background: 'var(--bento-ink)', color: '#fff', padding: '16px 20px 18px', borderBottomLeftRadius: 28, borderBottomRightRadius: 28, display: 'flex', flexDirection: 'column', gap: 4 },
  overviewHeadRow: { display: 'flex', alignItems: 'center', gap: 10 },
  adminBadge: { font: '800 11px/1 var(--font-bento)', letterSpacing: '.06em', color: 'var(--bento-accent)' },
  avatarChip: { width: 34, height: 34, borderRadius: 10, background: 'var(--bento-accent)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', font: '800 12px/1 var(--font-bento)' },

  h1White: { font: '800 26px/1.1 var(--font-bento)', margin: '10px 0 0' },
  subWhite: { font: '500 13px/1.4 var(--font-bento)', color: 'var(--bento-t5)', margin: '4px 0 0' },

  twoCol: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 16 },
  darkCardChip: { background: 'rgba(255,255,255,.06)', borderRadius: 18, padding: '14px 16px' },
  chipLabel: { font: '700 10px/1 var(--font-bento)', letterSpacing: '.06em', color: 'var(--bento-t5)', margin: 0 },
  chipValueLg: { font: '800 22px/1.2 var(--font-bento)', color: '#fff', margin: '6px 0 2px' },
  chipAccentSub: { font: '700 12px/1 var(--font-bento)', color: 'var(--bento-accent)', margin: 0 },

  pillRow: { display: 'flex', gap: 8, marginTop: 14, overflowX: 'auto' },
  pill: { flexShrink: 0, padding: '9px 16px', borderRadius: 999, border: 'none', background: 'rgba(255,255,255,.08)', color: 'var(--bento-t5)', font: '700 13px/1 var(--font-bento)' },
  pillActive: { background: 'var(--bento-accent)', color: '#fff', border: 'none' },
  pillFlagged: { padding: '7px 12px', borderRadius: 999, background: 'var(--bento-mark)', color: 'var(--bento-destructive)', font: '800 11px/1 var(--font-bento)', flexShrink: 0 },

  searchRow: { display: 'flex', alignItems: 'center', gap: 10, background: 'rgba(255,255,255,.08)', borderRadius: 14, padding: '12px 14px', marginTop: 14 },
  searchInput: { flex: 1, background: 'none', border: 'none', outline: 'none', color: '#fff', font: '500 14px/1 var(--font-bento)' },

  sandCard: { borderRadius: 22, background: 'var(--bento-sand)', padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 10 },
  whiteCard: { borderRadius: 22, background: 'var(--bento-card)', padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 10 },
  darkCard: { borderRadius: 22, background: 'var(--bento-ink)', padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 6 },
  cardTopRow: { display: 'flex', alignItems: 'center', gap: 10 },
  cardKicker: { font: '700 11px/1 var(--font-bento)', letterSpacing: '.06em', color: 'var(--bento-sand-label)', margin: 0, flex: 1 },
  cardKickerLight: { font: '700 11px/1 var(--font-bento)', letterSpacing: '.06em', color: 'var(--bento-t5)', margin: 0 },
  cardTitle: { font: '700 16px/1.3 var(--font-bento)', color: 'var(--bento-ink)', margin: 0 },
  cardDetail: { font: '500 13px/1.5 var(--font-bento)', color: 'var(--bento-t2)', margin: 0 },
  cardHeaderAside: { font: '600 11px/1 var(--font-bento)', color: 'var(--bento-t4)' },

  dotBullet: { width: 6, height: 6, borderRadius: '50%', background: 'var(--bento-sand-ink)', flexShrink: 0 },

  threeCol: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 },
  threeColTight: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 },
  threeColSubs: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginTop: -8 },
  statChip: { borderRadius: 16, padding: '12px 12px', textAlign: 'center' },
  statChipValue: { font: '800 18px/1.1 var(--font-bento)', color: 'var(--bento-ink)', margin: 0 },
  statChipLabel: { font: '600 10px/1.3 var(--font-bento)', color: 'var(--bento-t3)', margin: '4px 0 0', textTransform: 'uppercase', letterSpacing: '.02em' },
  chipSubMuted: { font: '500 11px/1.3 var(--font-bento)', color: 'var(--bento-t4)', textAlign: 'center', margin: 0 },

  barsRow: { display: 'flex', alignItems: 'flex-end', gap: 5, height: 60, marginTop: 4 },
  iaKicker: { display: 'flex', alignItems: 'center', gap: 6, font: '700 11px/1 var(--font-bento)', letterSpacing: '.06em', color: 'var(--bento-t5)', margin: 0 },
  iaValue: { font: '800 24px/1.2 var(--font-bento)', color: '#fff', margin: '6px 0 0' },
  iaValueSub: { font: '500 13px/1 var(--font-bento)', color: 'var(--bento-t5)' },

  backBtn: { width: 34, height: 34, borderRadius: 10, background: 'rgba(255,255,255,.1)', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  backHeaderTitle: { font: '800 20px/1.2 var(--font-bento)', color: '#fff', margin: '10px 0 0' },
  backHeaderSub: { font: '500 13px/1.4 var(--font-bento)', color: 'var(--bento-t5)', margin: '2px 0 0' },

  mutedLine: { font: '500 13px/1.5 var(--font-bento)', color: 'var(--bento-t3)', margin: 0 },

  fourBtnGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 },
  footerFixed: { padding: '12px 16px 18px', background: 'var(--bento-bg)', borderTop: '1px solid var(--bento-divider)' },
  footerBtnPrimary: { background: 'var(--bento-ink)', color: '#fff', border: 'none', borderRadius: 16, padding: '14px 18px', font: '700 14px/1 var(--font-bento)' },
  footerBtnSecondary: { background: 'var(--bento-card-soft)', color: 'var(--bento-ink)', border: '1px solid var(--bento-divider)', borderRadius: 16, padding: '14px 18px', font: '700 14px/1 var(--font-bento)' },
  footerBtnMuted: { background: 'var(--bento-sand)', color: 'var(--bento-sand-ink)', border: 'none', borderRadius: 16, padding: '14px 18px', font: '700 14px/1 var(--font-bento)' },
  footerBtnDestructive: { background: 'var(--bento-card)', color: 'var(--bento-destructive)', border: '1px solid var(--bento-divider)', borderRadius: 16, padding: '14px 18px', font: '700 14px/1 var(--font-bento)' },
  footerBtnMutedOnDark: { background: 'rgba(255,255,255,.1)', color: '#fff', border: 'none', borderRadius: 16, padding: '14px 18px', font: '700 14px/1 var(--font-bento)', width: '100%' },
  footerBtnDestructiveOnDark: { background: 'var(--bento-destructive)', color: '#fff', border: 'none', borderRadius: 16, padding: '14px 18px', font: '700 14px/1 var(--font-bento)', width: '100%', marginTop: 8 },
  textInputOnDark: { width: '100%', background: 'rgba(255,255,255,.1)', border: 'none', outline: 'none', borderRadius: 12, height: 42, padding: '0 14px', font: '500 13px/1 var(--font-bento)', color: '#fff', marginTop: 8 },

  personRow: { display: 'flex', alignItems: 'center', gap: 10 },
  avatarSm: { width: 38, height: 38, borderRadius: 12, background: 'var(--bento-sand)', color: 'var(--bento-sand-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', font: '800 13px/1 var(--font-bento)', flexShrink: 0 },
  personName: { font: '700 14px/1.3 var(--font-bento)', color: 'var(--bento-ink)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  personSub: { font: '500 12px/1.4 var(--font-bento)', color: 'var(--bento-t3)', margin: '2px 0 0' },

  quoteBubble: { background: 'var(--bento-bg)', borderRadius: 16, padding: '14px 16px', font: '500 14px/1.55 var(--font-bento)', color: 'var(--bento-quote-ink)', margin: 0 },
  breakdownRow: { display: 'flex', alignItems: 'center', gap: 10, padding: '4px 0' },
  breakdownCount: { font: '700 13px/1 var(--font-bento)', color: 'var(--bento-t3)' },
  hairline: { height: 1, background: 'var(--bento-line)', margin: '2px 0' },
  sandBody: { font: '500 14px/1.5 var(--font-bento)', color: 'var(--bento-sand-ink)', margin: 0 },
  textArea: { width: '100%', minHeight: 64, resize: 'vertical', border: '1px solid var(--bento-divider)', outline: 'none', background: 'var(--bento-card)', borderRadius: 14, padding: '12px 14px', font: '500 13px/1.5 var(--font-bento)', color: 'var(--bento-ink)', boxSizing: 'border-box' },

  listRow: { display: 'flex', alignItems: 'center', gap: 12, padding: '12px 2px', border: 'none', background: 'none', width: '100%' },
  rowTitle: { font: '700 14px/1.3 var(--font-bento)', color: 'var(--bento-ink)', margin: 0 },
  rowSub: { font: '500 12px/1.4 var(--font-bento)', color: 'var(--bento-t3)', margin: '2px 0 0' },

  historyText: { font: '500 13px/1.4 var(--font-bento)', color: 'var(--bento-sand-ink)', margin: 0 },

  groupHeadRow: { display: 'flex', alignItems: 'center', gap: 10 },
  flaggedGroupCard: { borderRadius: 22, background: 'var(--bento-card)', padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12, border: '1.5px solid var(--bento-accent)' },
  groupBtnRow: { display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 10 },
  moreIconBtn: { width: 48, height: 48, borderRadius: 16, background: 'var(--bento-card-soft)', border: '1px solid var(--bento-divider)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },

  endGroupCard: { background: 'var(--bento-ink)', borderRadius: 22, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 8 },
  endGroupBody: { font: '500 13px/1.5 var(--font-bento)', color: 'var(--bento-t5)', margin: 0 },

  hint: { font: '500 13px/1.5 var(--font-bento)', color: 'var(--bento-t3)', textAlign: 'center', padding: '20px 0' },

  sheetVeil: { position: 'fixed', inset: 0, background: 'rgba(26,23,20,.55)', display: 'flex', alignItems: 'flex-end', zIndex: 40 },
  sheetPanel: { width: '100%', background: 'var(--bento-bg)', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: '10px 18px calc(env(safe-area-inset-bottom, 0px) + 20px)', display: 'flex', flexDirection: 'column', gap: 10 },
  sheetHandle: { width: 36, height: 4, borderRadius: 2, background: 'var(--bento-t6)', alignSelf: 'center', marginBottom: 4 },

  bottomNav: { display: 'flex', background: 'var(--bento-ink)', padding: '10px 4px calc(env(safe-area-inset-bottom, 0px) + 8px)', flexShrink: 0 },
  navBtn: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, background: 'none', border: 'none', padding: '4px 0' },
  navIconWrap: { position: 'relative' },
  navDivider: { width: 1, alignSelf: 'stretch', margin: '6px 0', background: 'rgba(255,255,255,.12)' },
  navDotBadge: { position: 'absolute', top: -6, right: -10, minWidth: 16, height: 16, borderRadius: 8, background: 'var(--bento-accent)', color: '#fff', font: '800 9px/16px var(--font-bento)', textAlign: 'center', padding: '0 3px' },
  navLabel: { font: '700 10px/1 var(--font-bento)' },
}
