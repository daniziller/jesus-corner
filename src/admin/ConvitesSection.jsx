// ConvitesSection.jsx — convites por e-mail: acesso grátis ou desconto. Um
// código vale para um e-mail, uma vez só. Abre por Pessoas → Dar acesso.
import { useState, useEffect } from 'react'
import { t } from '../i18n'
import { SectionHeader, styles } from './adminEstilo'
import { createInvite, listAdminInvites, revokeInvite } from './adminStore'

export default function ConvitesSection({ lang, compact = false }) {
  const [email, setEmail] = useState('')
  const [kind, setKind] = useState('free')
  const [discountPercent, setDiscountPercent] = useState('50')
  const [discountDuration, setDiscountDuration] = useState('forever')
  const [emailLanguages, setEmailLanguages] = useState(['pt', 'en'])
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState(null)
  const [invites, setInvites] = useState(null)
  const [listFailed, setListFailed] = useState(false)

  function toggleEmailLanguage(l) {
    setEmailLanguages(prev => prev.includes(l) ? prev.filter(x => x !== l) : [...prev, l])
  }

  function reload() {
    setInvites(null)
    setListFailed(false)
    listAdminInvites().then(setInvites).catch(() => setListFailed(true))
  }
  useEffect(reload, [])

  async function handleCreate() {
    if (creating || !email.trim()) return
    if (emailLanguages.length === 0) { setError(t('admin.invites.missingLanguageError', undefined, lang)); return }
    setCreating(true)
    setError('')
    setCreated(null)
    try {
      const res = await createInvite({
        email: email.trim(),
        kind,
        discountPercent: kind === 'discount' ? Number(discountPercent) : undefined,
        discountDuration: kind === 'discount' ? discountDuration : undefined,
        languages: emailLanguages,
      })
      setCreated(res)
      setEmail('')
      reload()
    } catch (err) {
      setError(err.message)
    } finally {
      setCreating(false)
    }
  }

  async function handleRevoke(invite) {
    if (!window.confirm(t('admin.invites.revokeConfirm', undefined, lang))) return
    setError('')
    try {
      await revokeInvite({ id: invite.id })
      reload()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className={compact ? 'painel-compacto' : undefined} style={{ ...styles.sectionBody, ...(compact ? styles.sectionBodyCompact : null) }}>
      {!compact && <SectionHeader title={t('admin.areas.title_invites', undefined, lang)} subtitle={t('admin.areas.sub_invites', undefined, lang)} />}
      <div style={{ ...styles.twoPane, ...(compact ? styles.twoPaneCompact : null) }}>
        <div style={{ ...styles.whiteCard, flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={styles.fieldLabel}>{t('admin.invites.emailLabel', undefined, lang)}</span>
            <input style={styles.input} type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="pessoa@exemplo.com" />
          </label>

          <div>
            <p style={styles.fieldLabel}>{t('admin.invites.kindLabel', undefined, lang)}</p>
            <div style={styles.filterRow}>
              {['free', 'discount'].map(k => (
                <button key={k} type="button" style={{ ...styles.chipBtn, ...(kind === k ? styles.chipBtnActive : null) }} onClick={() => setKind(k)}>{t(`admin.invites.kind.${k}`, undefined, lang)}</button>
              ))}
            </div>
          </div>

          {kind === 'discount' && (
            <div style={styles.segmentGrid}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={styles.fieldLabel}>{t('admin.invites.discountPercentLabel', undefined, lang)}</span>
                <input style={styles.input} type="number" min="1" max="100" value={discountPercent} onChange={e => setDiscountPercent(e.target.value)} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={styles.fieldLabel}>{t('admin.invites.discountDurationLabel', undefined, lang)}</span>
                <select style={styles.select} value={discountDuration} onChange={e => setDiscountDuration(e.target.value)}>
                  <option value="once">{t('admin.invites.durationOnce', undefined, lang)}</option>
                  <option value="forever">{t('admin.invites.durationForever', undefined, lang)}</option>
                </select>
              </label>
            </div>
          )}

          <div>
            <p style={styles.fieldLabel}>{t('admin.invites.emailLanguageLabel', undefined, lang)}</p>
            <div style={styles.filterRow}>
              {['pt', 'en'].map(l => (
                <button key={l} type="button" style={{ ...styles.chipBtn, ...(emailLanguages.includes(l) ? styles.chipBtnActive : null) }} onClick={() => toggleEmailLanguage(l)}>{t(`admin.broadcast.language.${l}`, undefined, lang)}</button>
              ))}
            </div>
          </div>

          {error && <p style={styles.errorMsg}>{error}</p>}
          {created && (
            <p style={styles.resultMsg}>
              {t('admin.invites.createdResult', { code: created.code }, lang)}
              {!created.emailSent && ` ${t('admin.invites.emailFailedNote', undefined, lang)}`}
            </p>
          )}

          <button className="btn-primary" disabled={creating || !email.trim()} onClick={handleCreate}>{creating ? t('admin.sending', undefined, lang) : t('admin.invites.createBtn', undefined, lang)}</button>
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={styles.whiteCard}>
            {!invites && <p style={styles.hint}>{t(listFailed ? 'admin.today.loadFailed' : 'admin.loading', undefined, lang)}</p>}
            {invites?.length === 0 && <p style={styles.hint}>{t('admin.invites.empty', undefined, lang)}</p>}
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {invites?.map(inv => (
                <div key={inv.id} style={styles.logRow}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={styles.userRowName}>{inv.email}</p>
                    <p style={styles.userRowEmail}>
                      {t(`admin.invites.kind.${inv.kind}`, undefined, lang)}
                      {inv.kind === 'discount' && ` · ${inv.discount_percent}% · ${t(`admin.invites.duration${inv.discount_duration === 'once' ? 'Once' : 'Forever'}`, undefined, lang)}`}
                      {' · '}{inv.code}
                    </p>
                  </div>
                  <span style={inv.status === 'claimed' ? styles.answeredBadge : styles.pendingBadge}>{t(`admin.invites.status.${inv.status}`, undefined, lang)}</span>
                  {inv.status === 'pending' && (
                    <button style={{ ...styles.deleteBtn, marginTop: 0 }} onClick={() => handleRevoke(inv)}>{t('admin.invites.revokeBtn', undefined, lang)}</button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
