// AvisoSection.jsx — "Enviar aviso": para todos, para um grupo de pessoas ou
// para uma só, com a contagem de quem recebe antes de enviar. O mesmo no
// computador e no celular (`compact`). Abre pelo botão da Caixa de entrada.
import { useState, useEffect } from 'react'
import { t } from '../i18n'
import { SectionHeader, styles } from './adminEstilo'
import { sendBroadcast, listBroadcastLog, searchAdminUsers, listReadingGroupsForAdmin } from './adminStore'

const SEGMENT_PRESETS = ['inactive14d', 'noGroup']
const RECIPIENT_MODES = ['all', 'user', 'segment']

function segmentLabelFor(recipientMode, selectedUser, segment, lang) {
  if (recipientMode === 'all') return t('admin.broadcast.recipientMode.all', undefined, lang)
  if (recipientMode === 'user') return selectedUser?.email ?? t('admin.broadcast.recipientMode.user', undefined, lang)
  if (segment?.preset) return t(`admin.messages.preset.${segment.preset}`, undefined, lang)
  return t('admin.broadcast.recipientMode.segment', undefined, lang)
}

export default function AvisoSection({ lang, compact = false }) {
  const [titlePt, setTitlePt] = useState('')
  const [titleEn, setTitleEn] = useState('')
  const [bodyPt, setBodyPt] = useState('')
  const [bodyEn, setBodyEn] = useState('')
  const [alsoEmail, setAlsoEmail] = useState(false)
  const [alsoPush, setAlsoPush] = useState(false)
  const [sending, setSending] = useState(false)
  const [checking, setChecking] = useState(false)
  const [previewCount, setPreviewCount] = useState(null)
  const [previewEmailCount, setPreviewEmailCount] = useState(null)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [log, setLog] = useState(null)

  const [recipientMode, setRecipientMode] = useState('all')
  const [selectedUser, setSelectedUser] = useState(null)
  const [segment, setSegment] = useState({ accessType: null, plan: null, currency: null, language: null, groupId: null, preset: null })
  const [languages, setLanguages] = useState(['pt', 'en'])
  const [userQuery, setUserQuery] = useState('')
  const [userResults, setUserResults] = useState([])
  const [searchingUser, setSearchingUser] = useState(false)
  const [groups, setGroups] = useState([])

  function reloadLog() {
    setLog(null)
    listBroadcastLog().then(setLog).catch(() => setLog([]))
  }
  useEffect(reloadLog, [])

  useEffect(() => {
    if (recipientMode === 'segment') listReadingGroupsForAdmin().then(setGroups).catch(() => setGroups([]))
  }, [recipientMode])

  useEffect(() => {
    if (recipientMode !== 'user' || !userQuery.trim()) { setUserResults([]); setSearchingUser(false); return }
    let cancelled = false
    setSearchingUser(true)
    const timer = setTimeout(() => {
      searchAdminUsers(userQuery.trim())
        .then(users => { if (!cancelled) setUserResults(users) })
        .catch(() => { if (!cancelled) setUserResults([]) })
        .finally(() => { if (!cancelled) setSearchingUser(false) })
    }, 350)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [recipientMode, userQuery])

  function resetFeedback() {
    setPreviewCount(null)
    setResult(null)
  }

  function toggleLanguage(l) {
    setLanguages(prev => prev.includes(l) ? prev.filter(x => x !== l) : [...prev, l])
    resetFeedback()
  }

  function togglePreset(preset) {
    setSegment(prev => ({ ...prev, preset: prev.preset === preset ? null : preset }))
    resetFeedback()
  }

  function updateSegment(patch) {
    setSegment(prev => ({ ...prev, ...patch }))
    resetFeedback()
  }

  const recipientPayload = {
    recipientMode,
    recipientUserId: recipientMode === 'user' ? selectedUser?.id ?? null : null,
    segment: recipientMode === 'segment' ? segment : null,
    segmentLabel: segmentLabelFor(recipientMode, selectedUser, segment, lang),
  }

  // Botões nunca ficam disabled por validação (ver comentário original em
  // Bloco 11/adminStore) — valida no clique e mostra por que não deu, em
  // vez de um botão "quebrado" sem explicação.
  function validationError() {
    if (languages.length === 0) return t('admin.broadcast.missingLanguageError', undefined, lang)
    if (languages.includes('pt') && (!titlePt.trim() || !bodyPt.trim())) return t('admin.broadcast.missingFieldsError', undefined, lang)
    if (languages.includes('en') && (!titleEn.trim() || !bodyEn.trim())) return t('admin.broadcast.missingFieldsError', undefined, lang)
    if (recipientMode === 'user' && !selectedUser) return t('admin.broadcast.missingUserError', undefined, lang)
    return null
  }

  async function handleCheckRecipients() {
    if (checking) return
    const msg = validationError()
    if (msg) { setError(msg); return }
    setChecking(true)
    setError('')
    try {
      const res = await sendBroadcast({ languages, titlePt, titleEn, bodyPt, bodyEn, sendEmail: alsoEmail, sendPush: alsoPush, ...recipientPayload, dryRun: true })
      setPreviewCount(res.recipients)
      setPreviewEmailCount(alsoEmail ? res.emailRecipients ?? null : null)
    } catch (err) {
      setError(err.message)
    } finally {
      setChecking(false)
    }
  }

  async function handleSubmit() {
    if (sending) return
    const msg = validationError()
    if (msg) { setError(msg); return }
    setSending(true)
    setError('')
    setResult(null)
    try {
      // Envio não tem volta (o padrão é "todos"): confirma com a contagem
      // real, rodando a checagem de destinatários se ela ainda não rodou.
      let count = previewCount
      if (count == null) {
        const dry = await sendBroadcast({ languages, titlePt, titleEn, bodyPt, bodyEn, sendEmail: alsoEmail, sendPush: alsoPush, ...recipientPayload, dryRun: true })
        count = dry.recipients
        setPreviewCount(count)
        setPreviewEmailCount(alsoEmail ? dry.emailRecipients ?? null : null)
      }
      if (!window.confirm(t('admin.broadcast.sendConfirm', { count }, lang))) return
      const res = await sendBroadcast({ languages, titlePt, titleEn, bodyPt, bodyEn, sendEmail: alsoEmail, sendPush: alsoPush, ...recipientPayload })
      setResult(res)
      setTitlePt(''); setTitleEn(''); setBodyPt(''); setBodyEn('')
      setPreviewCount(null)
      reloadLog()
    } catch (err) {
      setError(err.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className={compact ? 'painel-compacto' : undefined} style={{ ...styles.sectionBody, ...(compact ? styles.sectionBodyCompact : null) }}>
      {!compact && <SectionHeader title={t('admin.areas.title_messages', undefined, lang)} subtitle={t('admin.areas.sub_messages', undefined, lang)} />}
    <div style={{ ...styles.twoPane, ...(compact ? styles.twoPaneCompact : null) }}>
      <div style={{ ...styles.whiteCard, flex: 1.35, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <p style={styles.fieldLabel}>{t('admin.broadcast.recipientLabel', undefined, lang)}</p>
          <div style={styles.filterRow}>
            {RECIPIENT_MODES.map(m => (
              <button key={m} type="button" style={{ ...styles.chipBtn, ...(recipientMode === m ? styles.chipBtnActive : null) }} onClick={() => { setRecipientMode(m); resetFeedback() }}>
                {t(`admin.broadcast.recipientMode.${m}`, undefined, lang)}
              </button>
            ))}
          </div>

          {recipientMode === 'user' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
              <input style={styles.input} type="text" value={selectedUser ? selectedUser.email : userQuery} onChange={e => { setSelectedUser(null); setUserQuery(e.target.value) }} placeholder={t('admin.broadcast.userSearchPlaceholder', undefined, lang)} />
              {selectedUser && <button type="button" style={styles.linkBtn} onClick={() => { setSelectedUser(null); setUserQuery('') }}>{t('admin.broadcast.clearSelection', undefined, lang)}</button>}
              {!selectedUser && searchingUser && <p style={styles.hint}>{t('admin.loading', undefined, lang)}</p>}
              {!selectedUser && userResults.length > 0 && (
                <div style={styles.userResultsBox}>
                  {userResults.map(u => (
                    <button key={u.id} type="button" style={styles.userResultItem} onClick={() => { setSelectedUser(u); setUserResults([]) }}>
                      <span style={{ fontWeight: 700 }}>{u.name ?? u.email}</span>
                      {u.name && <span style={{ color: 'var(--bento-t3)', marginLeft: 6 }}>{u.email}</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {recipientMode === 'segment' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
              <p style={styles.presetHint}>{t('admin.messages.presetHint', undefined, lang)}</p>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {SEGMENT_PRESETS.map(p => (
                  <button key={p} type="button" style={{ ...styles.pill, ...(segment.preset === p ? styles.pillActive : null) }} onClick={() => togglePreset(p)}>
                    {t(`admin.messages.preset.${p}`, undefined, lang)}
                  </button>
                ))}
              </div>
              <div style={styles.segmentGrid}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={styles.fieldLabel}>{t('admin.broadcast.segment.accessType', undefined, lang)}</span>
                  <select style={styles.select} value={segment.accessType ?? ''} onChange={e => updateSegment({ accessType: e.target.value || null })}>
                    <option value="">{t('admin.broadcast.segment.any', undefined, lang)}</option>
                    <option value="free">{t('admin.broadcast.segment.free', undefined, lang)}</option>
                    <option value="lifetime">{t('admin.broadcast.segment.lifetime', undefined, lang)}</option>
                    <option value="recurring">{t('admin.broadcast.segment.recurring', undefined, lang)}</option>
                  </select>
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={styles.fieldLabel}>{t('admin.broadcast.segment.plan', undefined, lang)}</span>
                  <select style={styles.select} value={segment.plan ?? ''} onChange={e => updateSegment({ plan: e.target.value || null })}>
                    <option value="">{t('admin.broadcast.segment.any', undefined, lang)}</option>
                    <option value="monthly">{t('admin.metric.monthly', undefined, lang)}</option>
                    <option value="annual">{t('admin.metric.annual', undefined, lang)}</option>
                  </select>
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={styles.fieldLabel}>{t('admin.broadcast.segment.language', undefined, lang)}</span>
                  <select style={styles.select} value={segment.language ?? ''} onChange={e => updateSegment({ language: e.target.value || null })}>
                    <option value="">{t('admin.broadcast.segment.any', undefined, lang)}</option>
                    <option value="pt">Português</option>
                    <option value="en">English</option>
                  </select>
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={styles.fieldLabel}>{t('admin.broadcast.segment.group', undefined, lang)}</span>
                  <select style={styles.select} value={segment.groupId ?? ''} onChange={e => updateSegment({ groupId: e.target.value || null })}>
                    <option value="">{t('admin.broadcast.segment.any', undefined, lang)}</option>
                    {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                </label>
              </div>
            </div>
          )}
        </div>

        <div>
          <p style={styles.fieldLabel}>{t('admin.broadcast.languageLabel', undefined, lang)}</p>
          <div style={styles.filterRow}>
            {['pt', 'en'].map(l => (
              <button key={l} type="button" style={{ ...styles.chipBtn, ...(languages.includes(l) ? styles.chipBtnActive : null) }} onClick={() => toggleLanguage(l)}>{t(`admin.broadcast.language.${l}`, undefined, lang)}</button>
            ))}
          </div>
        </div>

        {languages.includes('pt') && (
          <>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={styles.fieldLabel}>{t('admin.broadcast.titlePt', undefined, lang)}</span>
              <input style={styles.input} type="text" value={titlePt} onChange={e => setTitlePt(e.target.value)} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={styles.fieldLabel}>{t('admin.broadcast.bodyPt', undefined, lang)}</span>
              <textarea style={styles.textarea} rows={3} value={bodyPt} onChange={e => setBodyPt(e.target.value)} />
            </label>
          </>
        )}
        {languages.includes('en') && (
          <>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={styles.fieldLabel}>{t('admin.broadcast.titleEn', undefined, lang)}</span>
              <input style={styles.input} type="text" value={titleEn} onChange={e => setTitleEn(e.target.value)} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={styles.fieldLabel}>{t('admin.broadcast.bodyEn', undefined, lang)}</span>
              <textarea style={styles.textarea} rows={3} value={bodyEn} onChange={e => setBodyEn(e.target.value)} />
            </label>
          </>
        )}
        <p style={styles.presetHint}>{t('admin.messages.nameVarHint', undefined, lang)}</p>

        <label style={styles.checkboxRow}>
          <input type="checkbox" checked={alsoEmail} onChange={e => setAlsoEmail(e.target.checked)} />
          <span style={styles.checkboxLabel}>{t('admin.broadcast.alsoEmail', undefined, lang)}</span>
        </label>
        <label style={styles.checkboxRow}>
          <input type="checkbox" checked={alsoPush} onChange={e => setAlsoPush(e.target.checked)} />
          <span style={styles.checkboxLabel}>{t('admin.messages.sendPush', undefined, lang)}</span>
        </label>

        {error && <p style={styles.errorMsg}>{error}</p>}
        {previewCount != null && <p style={styles.hint}>{t('admin.broadcast.previewCount', { count: previewCount }, lang)}</p>}
        {previewCount != null && previewEmailCount != null && <p style={styles.hint}>{t('admin.broadcast.previewEmailCount', { count: previewEmailCount }, lang)}</p>}
        {result && (
          <p style={styles.resultMsg}>
            {t('admin.broadcast.resultWithPush', { recipients: result.recipients, sent: result.emailsSent, failed: result.emailsFailed, pushSent: result.pushSent, pushFailed: result.pushFailed }, lang)}
          </p>
        )}
        {result?.pushError && (
          <p role="alert" style={styles.errorMsg}>{t('admin.broadcast.pushPartialWarning', undefined, lang)}</p>
        )}

        <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
          <button className="btn-secondary" style={{ flex: 1 }} disabled={checking || sending} onClick={handleCheckRecipients}>{checking ? t('admin.loading', undefined, lang) : t('admin.broadcast.checkBtn', undefined, lang)}</button>
          <button className="btn-primary" style={{ flex: 1 }} disabled={sending || checking} onClick={handleSubmit}>{sending ? t('admin.sending', undefined, lang) : t('admin.broadcast.sendBtn', undefined, lang)}</button>
        </div>
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={styles.whiteCard}>
          <p style={styles.cardKicker}>{t('admin.messages.recentTitle', undefined, lang)}</p>
          {!log && <p style={styles.hint}>{t('admin.loading', undefined, lang)}</p>}
          {log?.length === 0 && <p style={styles.hint}>{t('admin.messages.recentEmpty', undefined, lang)}</p>}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {log?.map(entry => (
              <div key={entry.id} style={styles.logRow}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={styles.userRowName}>{entry.title || entry.segment_label || '—'}</p>
                  <p style={styles.userRowEmail}>
                    {entry.recipient_count} · {(entry.channels ?? []).map(c => t(`admin.messages.channels.${c}`, undefined, lang)).join(' + ')}
                  </p>
                </div>
                <span style={styles.logDate}>{new Date(entry.created_at).toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR')}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
    </div>
  )
}
