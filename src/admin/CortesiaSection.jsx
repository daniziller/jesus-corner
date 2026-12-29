// CortesiaSection.jsx — acesso de cortesia para quem já tem conta: conceder,
// e quem tem, por quê e até quando. Abre por Pessoas → Dar acesso.
import { useState, useEffect } from 'react'
import { t } from '../i18n'
import { SectionHeader, styles } from './adminEstilo'
import { usePainel } from './Painel'
import { e, PersonRow } from './painelEstilo'
import { getAccessGrants, grantAccess, GRANT_ERRORS } from './masterModerationStore'

const ACCESS_DURATIONS = ['3_months', '6_months', '12_months', 'lifetime']

export default function CortesiaSection({ lang, compact = false }) {
  const A = (k, vars) => t(`admin.access.${k}`, vars, lang)
  const { openPerson } = usePainel()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [emailOrName, setEmailOrName] = useState('')
  const [kind, setKind] = useState('12_months')
  const [reason, setReason] = useState('')
  const [granting, setGranting] = useState(false)
  const [grantError, setGrantError] = useState('')
  const [granted, setGranted] = useState(false)

  function reload() {
    getAccessGrants().then(setData).catch(() => setError(t('admin.today.loadFailed', undefined, lang)))
  }
  useEffect(reload, [])

  async function handleGrant() {
    if (!emailOrName.trim() || !reason.trim() || granting) return
    setGranting(true)
    setGrantError('')
    try {
      await grantAccess({ emailOrName: emailOrName.trim(), kind, reason: reason.trim() })
      setEmailOrName('')
      setReason('')
      setGranted(true)
      setTimeout(() => setGranted(false), 1800)
      reload()
    } catch (err) {
      setGrantError(GRANT_ERRORS[err.message] ? A(GRANT_ERRORS[err.message]) : err.message)
    } finally {
      setGranting(false)
    }
  }

  const grants = data?.grants ?? []

  return (
    <div className={compact ? 'painel-compacto' : undefined} style={{ ...styles.sectionBody, ...(compact ? styles.sectionBodyCompact : null) }}>
      <SectionHeader
        title={compact ? null : t('admin.areas.title_access', undefined, lang)}
        subtitle={data ? A('subtitle', { n: data.totalAccounts, brl: data.abdicatedMonthlyBrl.toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }) : ''}
      />
      {error && <p style={styles.errorMsg}>{error}</p>}

      <div style={{ ...styles.twoPane, ...(compact ? { ...styles.twoPaneCompact, flexDirection: 'column-reverse' } : null) }}>
        <div style={{ ...(compact ? null : { flex: 1 }), minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div style={styles.userDetailStatBox}>
              <p style={styles.replyPreviewLabel}>{A('lifetimeLabel')}</p>
              <p style={styles.userRowName}>{data?.lifetimeCount ?? '—'}</p>
            </div>
            <div style={styles.userDetailStatBox}>
              <p style={styles.replyPreviewLabel}>{A('periodLabel')}</p>
              <p style={styles.userRowName}>{data?.periodCount ?? '—'}</p>
              {data && <p style={styles.replyPreviewBody}>{A('periodExpiringSoon', { n: data.periodExpiringSoonCount })}</p>}
            </div>
          </div>

          <div style={e.card}>
            {!data && !error && <p style={e.empty}>{t('admin.loading', undefined, lang)}</p>}
            {data && grants.length === 0 && <p style={e.empty}>{t('admin.recent.empty', undefined, lang)}</p>}
            <ul style={e.list}>
              {grants.map((g, i) => {
                const daysLeft = g.expiresAt ? Math.ceil((new Date(g.expiresAt).getTime() - Date.now()) / 86400000) : null
                const until = daysLeft == null ? null : daysLeft <= 30 ? A('expiresInDays', { n: Math.max(0, daysLeft) }) : new Date(g.expiresAt).toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR')
                return (
                  <PersonRow key={g.id} lang={lang} row={g} first={i === 0} text={g.reason} onOpen={openPerson}
                    tags={[[A(`kind.${g.kind}`), daysLeft != null && daysLeft <= 30 ? 'warn' : null]]}
                    right={[until, A('usage', { pct: g.usagePct })]} />
                )
              })}
            </ul>
          </div>
        </div>

        <div style={compact ? undefined : { width: 320, flexShrink: 0 }}>
          <div style={styles.whiteCard}>
            <p style={styles.userRowName}>{A('grantTitle')}</p>
            <p style={{ ...styles.fieldLabel, marginTop: 14 }}>{A('forWhomLabel')}</p>
            <input style={styles.input} value={emailOrName} onChange={ev => setEmailOrName(ev.target.value)} placeholder={A('forWhomPlaceholder')} />

            <p style={{ ...styles.fieldLabel, marginTop: 14 }}>{A('durationLabel')}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {ACCESS_DURATIONS.map(d => (
                <button key={d} style={{ ...styles.chipBtn, ...(kind === d ? styles.chipBtnActive : null) }} onClick={() => setKind(d)}>{A(`kind.${d}`)}</button>
              ))}
            </div>

            <p style={{ ...styles.fieldLabel, marginTop: 14 }}>{A('reasonRequiredLabel')}</p>
            <textarea style={styles.textarea} rows={3} value={reason} onChange={ev => setReason(ev.target.value)} placeholder={A('reasonPlaceholder')} />

            <div style={{ ...styles.replyPreview, marginTop: 10 }}>
              <p style={styles.replyPreviewBody}>{A('noticeText')}</p>
            </div>

            {grantError && <p style={styles.errorMsg}>{grantError}</p>}
            <button
              className="btn-primary" style={{ marginTop: 12, opacity: granting || !emailOrName.trim() || !reason.trim() ? .6 : 1 }}
              disabled={granting || !emailOrName.trim() || !reason.trim()} onClick={handleGrant}
            >
              {granted ? A('grantedBtn') : granting ? A('grantingBtn') : A('grantBtn')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
