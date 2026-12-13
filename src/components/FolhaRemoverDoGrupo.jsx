// FolhaRemoverDoGrupo.jsx — o moderador tira alguém do grupo (do "…" de um
// recado no mural e do "…" de uma pessoa na lista do grupo). A pessoa sai e
// fica bloqueada daquele grupo: não volta pelo código de convite nem por
// convite de um membro comum — só um moderador a traz de volta (migração
// 0101). O motivo é obrigatório: vai no aviso que a pessoa recebe e fica no
// histórico de moderação.
// `api` é trocável na pré-visualização.
import { useState } from 'react'
import FolhaInferior from './FolhaInferior'
import AppIcon from '../icons/AppIcon'
import { t } from '../i18n'
import { removeGroupMember } from '../groups/groupsStore'

const FONT = 'var(--font-bento)'
const realApi = { remove: removeGroupMember }

export default function FolhaRemoverDoGrupo({ lang, groupId, groupName, userId, name, onClose, onRemoved, api = realApi }) {
  const L = (k, vars) => t(`groupRemoval.${k}`, vars, lang)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const ready = reason.trim().length > 0 && !busy

  async function confirm() {
    if (!ready) return
    setBusy(true)
    setFailed(false)
    try {
      await api.remove(groupId, userId, reason.trim())
      onRemoved?.(userId)
    } catch (err) {
      console.error('[grupo] remover', err)
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <FolhaInferior onClose={busy ? () => {} : onClose} labelledBy="remover-do-grupo-titulo" fixed over>
      <div data-folha="remover-do-grupo">
        <h2 style={s.title} id="remover-do-grupo-titulo">{L('title', { name })}</h2>
        <p style={s.text}>{L('text', { name, group: groupName })}</p>
        <div style={s.keeps}>
          <AppIcon name="Info" size={17} strokeWidth={2.4} color="var(--bento-sand-icon)" style={{ flexShrink: 0, marginTop: 1 }} />
          <p style={s.keepsText}>{L('keeps')}</p>
        </div>
        <label style={s.field}>
          <span style={s.label}>{L('reasonLabel')}</span>
          <input
            className="passo-campo" style={s.input} value={reason} maxLength={300}
            onChange={ev => setReason(ev.target.value)} placeholder={L('reasonPlaceholder')} data-campo="motivo"
          />
        </label>
        {failed && <p style={s.error} role="alert">{L('failed')}</p>}
        <button type="button" style={{ ...s.confirm, ...(ready ? null : { opacity: 0.45 }) }} onClick={confirm} disabled={!ready}>
          {busy ? L('working') : L('confirm')}
        </button>
        <button type="button" style={s.cancel} onClick={onClose} disabled={busy}>{t('confirmSheet.cancel', undefined, lang)}</button>
      </div>
    </FolhaInferior>
  )
}

const s = {
  title: { fontFamily: FONT, fontSize: 22, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.8px', color: 'var(--bento-ink)', margin: '2px 0 8px' },
  text: { fontFamily: FONT, fontSize: 13.5, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-quote-ink)', margin: '0 0 14px' },
  keeps: { borderRadius: 20, background: 'var(--bento-sand)', padding: '14px 16px', marginBottom: 14, display: 'flex', gap: 10, alignItems: 'flex-start' },
  keepsText: { fontFamily: FONT, fontSize: 13, fontWeight: 600, lineHeight: 1.45, color: 'var(--bento-sand-ink-strong)', margin: 0 },
  field: { display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 },
  label: { fontFamily: FONT, fontSize: 12, fontWeight: 800, color: 'var(--bento-t2)' },
  input: { height: 50, borderRadius: 16, border: 'none', outline: 'none', background: 'var(--bento-line)', padding: '0 16px', fontFamily: FONT, fontSize: 14, fontWeight: 600, color: 'var(--bento-ink)' },
  error: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-now-text)', margin: '0 0 12px' },
  confirm: { width: '100%', height: 54, border: 'none', borderRadius: 18, background: 'var(--bento-destructive)', color: '#fff', fontFamily: FONT, fontSize: 15, fontWeight: 800, cursor: 'pointer' },
  cancel: { width: '100%', height: 48, marginTop: 4, border: 'none', background: 'none', fontFamily: FONT, fontSize: 14, fontWeight: 700, color: 'var(--bento-quote-ink)', cursor: 'pointer' },
}
