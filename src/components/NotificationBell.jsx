// Sino de notificações — na Sidebar (desktop) e, no celular, no cabeçalho
// do Hoje (variant="header", ao lado do avatar; decisão de 2026-12-09: sem
// ele, avisos que só existem aqui — moderação, acesso liberado, recado do
// grupo — nunca apareciam no celular). Ao clicar, mostra uma prévia: pedidos de amizade e
// convites de grupo pendentes (acionáveis — clicar leva pra Comunidade,
// onde dá pra responder), notificações persistidas pelo backend (hoje só o
// lembrete de contribuição — acionável, leva pra tela de assinatura e
// marca como lida) e a atividade recente dos amigos (só informativa, não é
// clicável — "permanece sem ser clicada", como pedido).
import { useState, useEffect, useRef } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import ActivityFeedItem from './ActivityFeedItem'
import { getPendingRequests } from '../friends/friendsStore'
import { getPendingGroupInvites } from '../groups/groupsStore'
import { getFriendsActivity } from '../activity/activityStore'
import { getUnreadNotifications, markNotificationRead } from '../notifications/notificationsStore'
import { avatarInitialsOf } from '../utils/avatarInitials'

export default function NotificationBell({ pendingCount, onNavigate, lang, variant = 'sidebar' }) {
  const isHeader = variant === 'header'
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [requests, setRequests] = useState([])
  const [invites, setInvites] = useState([])
  const [activity, setActivity] = useState([])
  const [notifications, setNotifications] = useState([])
  const wrapRef = useRef(null)

  // Busca as notificações persistidas já ao montar (não só ao abrir o
  // painel) pra que o badge do sino reflita o total sem precisar clicar.
  useEffect(() => {
    getUnreadNotifications().then(setNotifications).catch(err => console.error('Failed to load notifications', err))
  }, [])

  useEffect(() => {
    if (!open) return
    setLoading(true)
    Promise.all([getPendingRequests(), getPendingGroupInvites(), getFriendsActivity(5), getUnreadNotifications()])
      .then(([r, i, a, n]) => { setRequests(r); setInvites(i); setActivity(a); setNotifications(n) })
      .catch(err => console.error('Failed to load notification preview', err))
      .finally(() => setLoading(false))
  }, [open])

  function handleNotificationClick(notif) {
    setNotifications(prev => prev.filter(n => n.id !== notif.id))
    markNotificationRead(notif.id)
    setOpen(false)
    if (notif.type === 'contribution_reminder') onNavigate?.('upgrade')
    // weekly_digest ninguém mais grava, mas linhas antigas não lidas ainda
    // podem existir em produção — fica até alguém conferir/limpar.
    if (notif.type === 'weekly_digest') onNavigate?.('routine')
    // Resumo semanal (31a-c, Bloco 13) — substitui o antigo weekly_digest
    // (agora só um lembrete de reforço por email, ver send-weekly-digest.js);
    // este leva pra 1ª das 3 telas novas, não mais pra Meu Plano.
    if (notif.type === 'weekly_summary') onNavigate?.('weeklySummaryNumbers')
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

  function goToCommunity() {
    setOpen(false)
    onNavigate?.('groups')
  }

  const isEmpty = !loading && requests.length === 0 && invites.length === 0 && activity.length === 0 && notifications.length === 0
  const badgeCount = pendingCount + notifications.length
  // No cabeçalho do Hoje o sino fica no canto direito: o painel abre
  // alinhado à direita e cabe na largura do celular (360–390px).
  const panelStyle = isHeader
    ? { ...styles.panel, top: 46, right: 0, width: 'min(320px, calc((100vw - 40px) / var(--text-zoom, 1)))', maxWidth: 'none', maxHeight: 'min(420px, 70vh)', boxShadow: '0 12px 32px rgba(0,0,0,.12)' }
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
          <p style={styles.panelTitle}>{t('notifications.title', undefined, lang)}</p>

          {loading && <p style={styles.emptyHint}>{t('groups.loading', undefined, lang)}</p>}

          {isEmpty && <p style={styles.emptyHint}>{t('notifications.empty', undefined, lang)}</p>}

          {notifications.length > 0 && (
            <div style={styles.section}>
              <p style={styles.sectionLabel}>{t('notifications.remindersTitle', undefined, lang)}</p>
              {notifications.map(n => (
                <button key={n.id} style={styles.item} onClick={() => handleNotificationClick(n)}>
                  <div style={styles.itemIcon}>
                    <AppIcon name={n.type === 'admin_broadcast' ? 'Megaphone' : (n.type === 'weekly_digest' || n.type === 'weekly_summary') ? 'Sparkles' : 'HandHeart'} size={14} color="var(--bento-accent)" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={styles.itemText}>
                      <strong>{n.title}</strong> — {n.body}
                    </p>
                  </div>
                  <AppIcon name="ChevronRight" size={14} color="var(--bento-t4)" />
                </button>
              ))}
            </div>
          )}

          {(requests.length > 0 || invites.length > 0) && (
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
            </div>
          )}

          {activity.length > 0 && (
            <div style={styles.section}>
              <p style={styles.sectionLabel}>{t('notifications.activityTitle', undefined, lang)}</p>
              {activity.map(a => (
                <div key={a.id} style={styles.infoItem}>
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
  panelTitle: { fontFamily: 'var(--font-bento)', fontSize: 13, fontWeight: 800, color: 'var(--bento-ink)', marginBottom: 8 },
  emptyHint:  { fontFamily: 'var(--font-bento)', fontSize: 12.5, fontWeight: 500, color: 'var(--bento-t4)', padding: '10px 2px' },
  section:    { display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 6 },
  sectionLabel: { fontFamily: 'var(--font-bento)', fontSize: 9.5, fontWeight: 800, color: 'var(--bento-t4)', letterSpacing: 0.5, textTransform: 'uppercase', margin: '6px 2px 2px' },
  item:       { display: 'flex', alignItems: 'center', gap: 8, width: '100%', border: 'none', background: 'none', borderRadius: 12, padding: '8px 6px', cursor: 'pointer', fontFamily: 'var(--font-bento)', textAlign: 'left' },
  itemIcon:   { width: 26, height: 26, borderRadius: 8, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bento-mark)' },
  itemAvatar: { width: 26, height: 26, borderRadius: '50%', flexShrink: 0, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bento-sand)', fontSize: 11, fontWeight: 800, color: 'var(--bento-sand-icon)' },
  itemText:   { fontFamily: 'var(--font-bento)', fontSize: 12.5, fontWeight: 500, color: 'var(--bento-t2)', lineHeight: 1.4 },
  infoItem:   { padding: '8px 6px', cursor: 'default' },
}
