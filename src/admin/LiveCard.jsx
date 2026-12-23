// LiveCard.jsx — "Agora" (computador e celular, com `compact`): quantas
// pessoas estão com o app aberto (`show="online"`, no topo da Visão geral)
// e os últimos e-mails que criaram conta (`show="signups"`, na aba
// Usuários). Atualiza sozinho a cada minuto com o painel na frente. Dados
// de /api/admin/live (api/_lib/liveView.js).
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { getAdminLive } from './adminStore'
import { useAtualizarSozinho } from '../comunidade/useAtualizarSozinho'

const L = (key, vars, lang) => t(`admin.live.${key}`, vars, lang)
const FONT = 'var(--font-bento)'

// "há 3 min", "há 2 h", "ontem 14:05", "12 dez 09:30"
export function signupWhen(iso, now, lang) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const min = Math.floor((now.getTime() - d.getTime()) / 60000)
  if (min < 1) return L('justNow', undefined, lang)
  if (min < 60) return L('minutesAgo', { n: min }, lang)
  if (min < 24 * 60) return L('hoursAgo', { n: Math.floor(min / 60) }, lang)
  return d.toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

// `fetchLive`: a pré-visualização em dev/agora.jsx passa dados de exemplo.
export default function LiveCard({ lang, compact = false, show = 'all', fetchLive = getAdminLive }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)

  const load = () => fetchLive().then(d => { setData(d); setError(false) }).catch(() => setError(true))
  useEffect(() => { load() }, [])
  useAtualizarSozinho(load, { intervalMs: 60000 })

  const now = data ? new Date(data.generatedAt) : new Date()
  const online = data?.online
  const platforms = online ? ['web', 'google_play', 'app_store'].filter(p => online.byPlatform?.[p] > 0) : []

  return (
    <div style={{ ...s.card, ...(compact ? s.cardCompact : null) }}>
      <div style={{ ...s.grid, ...(compact || show !== 'all' ? s.gridCompact : null) }}>
        {show !== 'signups' && <div style={s.onlineBox}>
          <p style={s.kickerWhite}><span style={s.dot} />{L('onlineTitle', undefined, lang)}</p>
          <p style={s.bigValue}>{online ? online.total : '—'}</p>
          <p style={s.subWhite}>
            {error && !data ? L('loadError', undefined, lang)
              : online ? (online.total === 1 ? L('onlineOne', undefined, lang) : L('onlineMany', { n: online.total }, lang))
              : L('loading', undefined, lang)}
          </p>
          {platforms.length > 0 && (
            <p style={s.subWhiteMuted}>{platforms.map(p => `${t(`admin.recent.platform_${p}`, undefined, lang)} ${online.byPlatform[p]}`).join(' · ')}</p>
          )}
          <p style={s.subWhiteMuted}>{L('onlineHint', { min: data?.windowMin ?? 5 }, lang)}</p>
        </div>}

        {show !== 'online' && <div style={{ minWidth: 0 }}>
          <p style={s.kicker}>{L('signupsTitle', undefined, lang)}</p>
          {!data ? <p style={s.empty}>{error ? L('loadError', undefined, lang) : L('loading', undefined, lang)}</p>
            : data.signups.length === 0 ? <p style={s.empty}>{L('empty', undefined, lang)}</p>
            : (
              <ul style={s.list}>
                {data.signups.map((row, i) => (
                  <li key={row.userId ?? i} style={{ ...s.row, ...(i === data.signups.length - 1 ? { borderBottom: 'none' } : null) }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      {row.email
                        ? <a href={`mailto:${row.email}`} style={s.email}>{row.email}</a>
                        : <p style={s.email}>{t('admin.recent.deletedAccount', undefined, lang)}</p>}
                      <p style={s.meta}>
                        {[row.name, row.platform ? t(`admin.recent.platform_${row.platform}`, undefined, lang) : null, !row.confirmed ? t('admin.recent.unconfirmed', undefined, lang) : null].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <div style={s.right}>
                      {row.online && <span style={s.onlineChip}>{L('onlineChip', undefined, lang)}</span>}
                      <p style={s.when}>{signupWhen(row.at, now, lang)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
        </div>}
      </div>
    </div>
  )
}

const s = {
  card: { borderRadius: 22, background: 'var(--bento-card)', padding: 16, fontFamily: FONT },
  cardCompact: { padding: 12 },
  grid: { display: 'grid', gridTemplateColumns: 'minmax(200px, 1fr) 2.4fr', gap: 18, alignItems: 'start' },
  gridCompact: { gridTemplateColumns: '1fr', gap: 12 },
  onlineBox: { borderRadius: 18, background: 'var(--bento-ink)', padding: '16px 18px' },
  kickerWhite: { display: 'flex', alignItems: 'center', gap: 7, fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(255,255,255,.7)', margin: '0 0 10px' },
  dot: { width: 8, height: 8, borderRadius: 99, background: '#4CAF50', boxShadow: '0 0 0 3px rgba(76,175,80,.25)' },
  bigValue: { fontSize: 40, fontWeight: 800, lineHeight: 1, letterSpacing: '-1.5px', color: '#fff', margin: '0 0 8px' },
  subWhite: { fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,.85)', margin: '0 0 4px' },
  subWhiteMuted: { fontSize: 11.5, fontWeight: 500, lineHeight: 1.4, color: 'rgba(255,255,255,.55)', margin: '4px 0 0' },
  kicker: { fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t3)', margin: '4px 0 6px' },
  empty: { fontSize: 13.5, fontWeight: 500, color: 'var(--bento-t3)', margin: '10px 0' },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  row: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '9px 0', borderBottom: '1px solid var(--bento-line)' },
  email: { display: 'block', fontSize: 14, fontWeight: 700, color: 'var(--bento-ink)', textDecoration: 'none', margin: 0, overflowWrap: 'anywhere' },
  meta: { fontSize: 11.5, fontWeight: 500, color: 'var(--bento-t3)', margin: '2px 0 0', overflowWrap: 'anywhere' },
  right: { flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8 },
  onlineChip: { borderRadius: 99, background: 'rgba(46,125,50,.14)', color: '#2E7D32', padding: '3px 9px', fontSize: 11, fontWeight: 700 },
  when: { fontSize: 12, fontWeight: 600, color: 'var(--bento-t2)', margin: 0, whiteSpace: 'nowrap' },
}
