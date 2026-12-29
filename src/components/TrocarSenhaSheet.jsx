// TrocarSenhaSheet.jsx — "Trocar senha" (Perfil → Conta e privacidade), para
// quem está dentro da conta e entra com e-mail e senha. Confere a senha de
// agora antes de gravar a nova: um celular emprestado, com o app aberto, não
// basta para tomar a conta. Quem entra só com Google ou Apple não tem senha
// para trocar, e a linha não aparece (accountHasPassword).
//
// `auth` (trocável na pré-visualização): check(senha) → true/false, ou lança
// se não deu para conferir; change(nova) grava ou lança um código de
// authErrors.js.
import { useState } from 'react'
import FolhaInferior from './FolhaInferior'
import { t } from '../i18n'
import { checkAccountPassword, changePassword } from '../auth/authStore'
import { isValidPassword } from '../auth/passwordRules'
import { authErrorMessage } from '../auth/authErrors'
import { AccountPasswordField, AccountError, FONT } from '../screens/accountUi'

const accountAuth = { check: checkAccountPassword, change: changePassword }

export default function TrocarSenhaSheet({ lang, onClose, auth = accountAuth }) {
  const L = k => t(`changePassword.${k}`, undefined, lang)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const ready = current.length > 0 && isValidPassword(next) && !busy

  async function submit(e) {
    e.preventDefault()
    if (!ready) return
    setBusy(true)
    setError('')
    let ok = false
    try {
      ok = await auth.check(current)
    } catch {
      setError(L('checkFailed'))
      setBusy(false)
      return
    }
    if (!ok) { setError(L('wrongCurrent')); setBusy(false); return }
    try {
      await auth.change(next)
      setDone(true)
    } catch (err) {
      setError(authErrorMessage(err, lang))
    }
    setBusy(false)
  }

  return (
    <FolhaInferior onClose={busy ? () => {} : onClose} labelledBy="trocar-senha" fixed form over>
      {done ? (
        <div role="status">
          <h2 style={s.title} id="trocar-senha">{L('doneTitle')}</h2>
          <p style={s.sub}>{L('doneText')}</p>
          <button type="button" style={s.primary} onClick={onClose}>{L('ok')}</button>
        </div>
      ) : (
        <form onSubmit={submit} data-folha="trocar-senha">
          <h2 style={s.title} id="trocar-senha">{L('title')}</h2>
          <p style={s.sub}>{L('sub')}</p>
          <div style={s.card}>
            <AccountPasswordField label={L('currentLabel')} value={current} onChange={v => { setCurrent(v); setError('') }} marginBottom={16} autoComplete="current-password" lang={lang} />
            <AccountPasswordField label={L('newLabel')} value={next} onChange={v => { setNext(v); setError('') }} autoComplete="new-password" rules lang={lang} />
          </div>
          <AccountError text={error} style={{ margin: '12px 2px 0' }} />
          <button type="submit" style={{ ...s.primary, ...(ready ? null : s.primaryOff) }} disabled={!ready}>{L(busy ? 'saving' : 'save')}</button>
          <button type="button" style={s.cancel} onClick={onClose} disabled={busy}>{L('cancel')}</button>
        </form>
      )}
    </FolhaInferior>
  )
}

const s = {
  title: { fontFamily: FONT, fontSize: 22, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.8px', color: 'var(--bento-ink)', margin: '0 0 5px' },
  sub: { fontFamily: FONT, fontSize: 13, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)', margin: '0 0 14px' },
  card: { borderRadius: 20, background: 'var(--bento-card)', padding: 18 },
  primary: { width: '100%', height: 54, marginTop: 14, borderRadius: 18, border: 'none', background: 'var(--bento-ink)', fontFamily: FONT, fontSize: 15.5, fontWeight: 800, lineHeight: 1, color: '#fff', cursor: 'pointer' },
  primaryOff: { opacity: 0.35, cursor: 'default' },
  cancel: { width: '100%', height: 48, marginTop: 4, border: 'none', background: 'none', fontFamily: FONT, fontSize: 14, fontWeight: 700, color: 'var(--bento-t3)', cursor: 'pointer' },
}
