// Sino de notificações — na Sidebar (desktop) e, no celular, no cabeçalho
// do Hoje (variant="header", ao lado do avatar; decisão de 2026-12-09: sem
// ele, avisos que só existem aqui — moderação, acesso liberado, recado do
// grupo — nunca apareciam no celular). Ao clicar, mostra uma prévia: pedidos de amizade e
// convites de grupo pendentes (acionáveis — clicar leva pra Comunidade,
// onde dá pra responder), notificações persistidas pelo backend (hoje só o
// lembrete de contribuição — acionável, leva pra tela de assinatura e
// marca como lida) e a atividade recente dos amigos (só informativa, não é
// clicável — "permanece sem ser clicada", como pedido). Não lidos (avisos
// e atividade nova) levam um pontinho laranja à esquerda; "Marcar todas
// como lidas" apaga os pontinhos de uma vez (2026-12-09).
//
// `onOpenNotice(alvo)`: abre o lugar de um aviso (noticesMath.js) ou, para
// quem modera, os pedidos de entrada e as denúncias de um grupo.
// `refreshKey` muda quando um aviso foi lido por outro caminho (o resumo da
// semana aberto pelo Hoje): o sino busca de novo.
import { useState, useEffect, useRef } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import ActivityFeedItem from './ActivityFeedItem'
import { getPendingRequests } from '../friends/friendsStore'
import { getPendingGroupInvites, getModerationPending } from '../groups/groupsStore'
import { getFriendsActivity } from '../activity/activityStore'
import { getRecentNotifications, markNotificationRead, markAllNotificationsRead, getActivitySeenAt, setActivitySeenAt } from '../notifications/notificationsStore'
import { noticeTarget } from '../notifications/noticesMath'
import { avatarInitialsOf } from '../utils/avatarInitials'

export default function NotificationBell({ pendingCount, onNavigate, onOpenNotice, refreshKey = 0, lang, variant = 'sidebar', placement = 'down' }) {
  const isHeader = variant === 'header'
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [requests, setRequests] = useState([])
  const [invites, setInvites] = useState([])
  const [moderation, setModeration] = useState([])
  const [activity, setActivity] = useState([])
  const [notifications, setNotifications] = useState([])
  const [activitySeenAt, setActivitySeenAtState] = useState(getActivitySeenAt)
  const wrapRef = useRef(null)

  // Busca as notificações persistidas já ao montar (não só ao abrir o
  // painel) pra que o badge do sino reflita o total sem precisar clicar.
  useEffect(() => {
    getRecentNotifications().then(setNotifications).catch(err => console.error('Failed to load notifications', err))
  }, [refreshKey])

  useEffect(() => {
    if (!open) return
    setLoading(true)
    Promise.all([getPendingRequests(), getPendingGroupInvites(), getFriendsActivity(5), getRecentNotifications(), getModerationPending()])
      .then(([r, i, a, n, m]) => { setRequests(r); setInvites(i); setActivity(a); setNotifications(n); setModeration(m) })
      .catch(err => console.error('Failed to load notification preview', err))
      .finally(() => setLoading(false))
  }, [open])

  function handleNotificationClick(notif) {
    if (!notif.read) {
      setNotifications(prev => prev.map(n => (n.id === notif.id ? { ...n, read: true } : n)))
      markNotificationRead(notif.id)
    }
    // Sem tela para abrir, o aviso é para ler aqui: o painel fica aberto.
    if (!noticeTarget(notif)) return
    setOpen(false)
    onOpenNotice?.(notif)
  }

  function openModeration(kind, groupId) {
    setOpen(false)
    onOpenNotice?.({ type: kind, group_id: groupId })
  }

  useEffect(() => {
    if (!open) return
    function handleOutside(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('touchstart', handleOutside, { passive: true })
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('touchstart', handleOutside)
    }
  }, [open])

  function markAllRead() {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })))
    markAllNotificationsRead()
    const newest = activity.reduce((max, a) => (a.createdAt > max ? a.createdAt : max), new Date().toISOString())
    setActivitySeenAtState(setActivitySeenAt(newest))
  }

  function goToCommunity() {
    setOpen(false)
    onNavigate?.('groups')
  }

  const isEmpty = !loading && requests.length === 0 && invites.length === 0 && moderation.length === 0 && activity.length === 0 && notifications.length === 0
  const unreadCount = notifications.filter(n => !n.read).length
  const isNewActivity = a => !!a.createdAt && a.createdAt > activitySeenAt
  const hasUnread = unreadCount > 0 || activity.some(isNewActivity)
  const badgeCount = pendingCount + unreadCount
  // No cabeçalho do Hoje o sino fica no canto direito: o painel abre
  // alinhado à direita e cabe na largura do celular (360–390px).
  const panelStyle = isHeader
    ? { ...styles.panel, top: 46, right: 0, width: 'min(320px, calc((100vw - 40px) / var(--text-zoom, 1)))', maxWidth: 'none', maxHeight: 'min(420px, 70vh)', boxShadow: '0 12px 32px rgba(0,0,0,.12)' }
    // No rodapé da Sidebar (placement="up") o painel abre para cima e para
    // a direita, por cima do conteúdo.
    : placement === 'up'
      ? { ...styles.panel, bottom: 40, left: 0, maxHeight: 'min(480px, 70vh)', boxShadow: '0 12px 32px rgba(0,0,0,.12)' }
      : { ...styles.panel, top: 38, left: 0 }

  return (
    <div style={{ position: 'relative' }} ref={wrapRef}>
      <button style={isHeader ? styles.headerBtn : styles.bellBtn} onClick={() => setOpen(v => !v)} aria-label={t('notifications.title', undefined, lang)} aria-expanded={open}>
        <AppIcon name="Bell" size={isHeader ? 18 : 17} color="var(--bento-t3)" />
        {badgeCount > 0 && (
          <span style={styles.bellBadge}>{badgeCount > 9 ? '9+' : badgeCount}</span>
        )}
      </button>

      {open && (
        <div style={panelStyle}>
          <div style={styles.panelHead}>
            <p style={styles.panelTitle}>{t('notifications.title', undefined, lang)}</p>
            {hasUnread && (
              <button style={styles.markAll} onClick={markAllRead}>{t('notifications.markAllRead', undefined, lang)}</button>
            )}
          </div>

          {loading && <p style={styles.emptyHint}>{t('groups.loading', undefined, lang)}</p>}

          {isEmpty && <p style={styles.emptyHint}>{t('notifications.empty', undefined, lang)}</p>}

          {notifications.length > 0 && (
            <div style={styles.section}>
              <p style={styles.sectionLabel}>{t('notifications.remindersTitle', undefined, lang)}</p>
              {notifications.map(n => (
                <button key={n.id} style={styles.item} onClick={() => handleNotificationClick(n)} aria-label={n.read ? undefined : `${t('notifications.unread', undefined, lang)}: ${n.title}`}>
                  {!n.read && <span style={styles.unreadDot} aria-hidden="true" />}
                  <div style={styles.itemIcon}>
                    <AppIcon name={n.type === 'admin_broadcast' ? 'Megaphone' : n.type === 'weekly_summary' ? 'Sparkles' : n.type === 'group_joined' ? 'Users' : n.type === 'group_study' ? 'BookOpen' : n.type === 'group_challenge' || n.type === 'group_activity' ? 'Award' : 'HandHeart'} size={14} color="var(--bento-accent)" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ ...styles.itemText, ...(n.read ? styles.itemTextRead : null) }}>
                      <strong style={n.read ? styles.strongRead : styles.strongUnread}>{n.title}</strong> — {n.body}
                    </p>
                  </div>
                  {noticeTarget(n) && <AppIcon name="ChevronRight" size={14} color="var(--bento-t4)" />}
                </button>
              ))}
            </div>
          )}

          {(requests.length > 0 || invites.length > 0 || moderation.length > 0) && (
            <div style={styles.section}>
              <p style={styles.sectionLabel}>{t('notifications.actionableTitle', undefined, lang)}</p>
              {requests.map(r => (
                <button key={r.friendshipId} style={styles.item} onClick={goToCommunity}>
                  <div style={styles.itemAvatar}>
                    {r.avatarUrl
                      ? <img src={r.avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      : avatarInitialsOf(r.name)}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={styles.itemText}>
                      <strong>{r.name}</strong> {t('groups.friendRequestReceived', undefined, lang)}
                    </p>
                  </div>
                  <AppIcon name="ChevronRight" size={14} color="var(--bento-t4)" />
                </button>
              ))}
              {invites.map(inv => (
                <button key={inv.groupId} style={styles.item} onClick={goToCommunity}>
                  <div style={styles.itemIcon}>
                    <AppIcon name="Users" size={14} color="var(--bento-accent)" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={styles.itemText}>
                      <strong>{inv.groupName}</strong> — {t('groups.invitedBy', { name: inv.invitedByName }, lang)}
                    </p>
                  </div>
                  <AppIcon name="ChevronRight" size={14} color="var(--bento-t4)" />
                </button>
              ))}
              {moderation.flatMap(g => [
                g.joinRequests > 0 && { id: `${g.groupId}:entrar`, kind: 'join_requests', groupId: g.groupId, name: g.groupName, icon: 'Users', line: t(g.joinRequests === 1 ? 'community.waitingJoinOne' : 'community.waitingJoinMany', { n: g.joinRequests }, lang) },
                g.reports > 0 && { id: `${g.groupId}:denuncias`, kind: 'group_reports', groupId: g.groupId, name: g.groupName, icon: 'Shield', line: t(g.reports === 1 ? 'community.waitingReportOne' : 'community.waitingReportMany', { n: g.reports }, lang) },
              ]).filter(Boolean).map(row => (
                <button key={row.id} style={styles.item} onClick={() => openModeration(row.kind, row.groupId)}>
                  <div style={styles.itemIcon}>
                    <AppIcon name={row.icon} size={14} color="var(--bento-accent)" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={styles.itemText}>
                      <strong>{row.name}</strong> — {row.line}
                    </p>
                  </div>
                  <AppIcon name="ChevronRight" size={14} color="var(--bento-t4)" />
                </button>
              ))}
            </div>
          )}

          {activity.length > 0 && (
            <div style={styles.section}>
              <p style={styles.sectionLabel}>{t('notifications.activityTitle', undefined, lang)}</p>
              {activity.map(a => (
                <div key={a.id} style={styles.infoItem}>
                  {isNewActivity(a) && <span style={styles.unreadDot} aria-hidden="true" />}
                  <ActivityFeedItem activity={a} lang={lang} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const styles = {
  bellBtn:    { position: 'relative', width: 30, height: 30, borderRadius: '50%', border: 'none', background: 'var(--bento-line)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, padding: 0 },
  // Mesmas medidas do avatar do cabeçalho do Hoje (38px, raio 13).
  headerBtn:  { position: 'relative', width: 38, height: 38, borderRadius: 13, border: 'none', background: 'var(--bento-card)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, padding: 0 },
  bellBadge:  { position: 'absolute', top: -3, right: -3, minWidth: 16, height: 16, borderRadius: 8, background: 'var(--bento-accent)', color: 'var(--bento-ink)', fontFamily: 'var(--font-bento)', fontSize: 9.5, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 3px', border: '2px solid var(--bento-card)' },
  panel:      { position: 'absolute', width: 320, maxWidth: '85vw', maxHeight: 420, overflowY: 'auto', background: 'var(--bento-card)', borderRadius: 20, padding: 14, zIndex: 50 },
  panelHead:  { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 24, marginBottom: 8 },
  panelTitle: { fontFamily: 'var(--font-bento)', fontSize: 13, fontWeight: 800, color: 'var(--bento-ink)' },
  markAll:    { border: 'none', background: 'none', padding: '4px 0', cursor: 'pointer', fontFamily: 'var(--font-bento)', fontSize: 11.5, fontWeight: 700, color: 'var(--bento-accent)', whiteSpace: 'nowrap' },
  // Pontinho dos não lidos, na margem esquerda da linha.
  unreadDot:  { position: 'absolute', left: -5, top: '50%', marginTop: -3.5, width: 7, height: 7, borderRadius: '50%', background: 'var(--bento-accent)' },
  emptyHint:  { fontFamily: 'var(--font-bento)', fontSize: 12.5, fontWeight: 500, color: 'var(--bento-t4)', padding: '10px 2px' },
  section:    { display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 6 },
  sectionLabel: { fontFamily: 'var(--font-bento)', fontSize: 9.5, fontWeight: 800, color: 'var(--bento-t4)', letterSpacing: 0.5, textTransform: 'uppercase', margin: '6px 2px 2px' },
  item:       { position: 'relative', display: 'flex', alignItems: 'center', gap: 8, width: '100%', border: 'none', background: 'none', borderRadius: 12, padding: '8px 6px', cursor: 'pointer', fontFamily: 'var(--font-bento)', textAlign: 'left' },
  itemIcon:   { width: 26, height: 26, borderRadius: 8, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bento-mark)' },
  itemAvatar: { width: 26, height: 26, borderRadius: '50%', flexShrink: 0, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bento-sand)', fontSize: 11, fontWeight: 800, color: 'var(--bento-sand-icon)' },
  itemText:   { fontFamily: 'var(--font-bento)', fontSize: 12.5, fontWeight: 500, color: 'var(--bento-t2)', lineHeight: 1.4 },
  itemTextRead: { color: 'var(--bento-t3)' },
  strongUnread: { color: 'var(--bento-ink)', fontWeight: 800 },
  strongRead:   { fontWeight: 700 },
  infoItem:   { position: 'relative', padding: '8px 6px', cursor: 'default' },
}
