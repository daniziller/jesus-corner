// LoginScreen.jsx — Entrar (quadro 13b do redesign Bento).
//
// Cartão branco com e-mail e senha, "Esqueci minha senha" dentro do cartão,
// botão laranja "Entrar" (o único elemento colorido), divisor "ou" e os dois
// botões brancos de Google/Apple (ver loginWithProvider em authStore.js —
// dependem do provedor estar ativado no projeto Supabase). Rodapé
// "Não tem conta? Criar conta" leva ao 13c.
import { useState } from 'react'
import { login, loginWithProvider, enabledOAuthProviders } from '../auth/authStore'
import { authErrorMessage } from '../auth/authErrors'
import { savePendingConsents } from '../privacy/consent'
import ConsentChoices, { EMPTY_CHOICES, requiredChecked, consentRecords } from '../privacy/ConsentChoices'
import { pendingCampaignCode } from '../analytics/campaignCode'
import { isNativeApp } from '../lib/apiUrl'
import { t } from '../i18n'
import { getAppLanguage } from '../i18n/appLanguageStore'
import { AccountShell, AccountField, AccountPasswordField, AccountPrimaryButton, AccountError, FONT, ui } from './accountUi'

// `notice`: aviso opcional no topo (ex: a sessão caiu sozinha e o App
// trouxe a pessoa de volta pra cá — ver sessionEndedNotice em App.jsx).
export default function LoginScreen({ onAuthenticated, onBack, onGoSignup, onGoForgot, notice = null }) {
  const lang = getAppLanguage() ?? 'pt'
  const L = (k, vars) => t(`account.${k}`, vars, lang)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  // Google/Apple só aparecem com o provedor ativado no Supabase (ver
  // VITE_OAUTH_PROVIDERS em .env.example) — sem nenhum, o divisor "ou" e os
  // dois botões do quadro 13b ficam de fora até a configuração existir.
  const providers = enabledOAuthProviders()
  // Antes de ir pro Google/Apple, as caixas de consentimento (revisão de
  // LGPD, 2026-11-18): a conta pode ser criada no retorno do provedor, sem
  // passar pelo cadastro, e o consentimento tem que vir antes. As escolhas
  // ficam guardadas no aparelho e são gravadas na primeira entrada com
  // sessão (flushPendingConsents, em AuthScreen/App).
  const [consentFor, setConsentFor] = useState(null)
  const [consent, setConsent] = useState(EMPTY_CHOICES)
  // Conta nova por Google/Apple de quem chegou por um link de anúncio: a
  // caixa de campanhas aparece aqui também (o servidor só conta conta nova).
  const [campaignCode] = useState(() => pendingCampaignCode())

  async function submit(e) {
    e.preventDefault()
    if (loading) return
    setLoading(true)
    let user
    try {
      user = await login({ email, password })
      setError('')
    } catch (err) {
      setError(authErrorMessage(err, lang))
      setLoading(false)
      return
    }
    // O botão fica em "Aguarde…" até o app terminar de carregar a conta
    // (onAuthenticated espera tudo): antes ele voltava assim que a senha
    // conferia, dava pra tocar de novo e rodar tudo duas vezes — e, se o
    // carregamento falhasse, a tela ficava parada sem dizer nada.
    try {
      await onAuthenticated(user)
    } catch (err) {
      console.error('Falha ao carregar a conta depois de entrar', err)
      setError(L('errLoadAfterLogin'))
    } finally {
      setLoading(false)
    }
  }

  async function withProvider(provider) {
    setError('')
    if (!requiredChecked(consent)) { setConsentFor(provider); return }
    savePendingConsents(consentRecords(consent, { campaignCode }), { provider })
    try {
      await loginWithProvider(provider)
    } catch (err) {
      setError(authErrorMessage(err, lang, { provider: provider === 'google' ? 'Google' : 'Apple' }))
    }
  }

  const providerName = consentFor === 'google' ? 'Google' : 'Apple'
  if (consentFor) {
    return (
      <AccountShell
        onBack={() => { setConsentFor(null); setError('') }}
        body={(
          <>
            <p style={styles.title}>{L('oauthConsentTitle', { provider: providerName })}</p>
            <p style={styles.subtitle}>{L('oauthConsentBody')}</p>
            <ConsentChoices value={consent} onChange={setConsent} lang={lang} campaign={!!campaignCode} />
            <AccountError text={error} />
          </>
        )}
        bodyStyle={{ padding: '26px 20px 0' }}
        footer={<AccountPrimaryButton label={L(consentFor)} disabled={!requiredChecked(consent)} onClick={() => withProvider(consentFor)} style={{ margin: 0 }} />}
        footerStyle={{ padding: '12px 20px calc(26px + var(--safe-bottom))' }}
      />
    )
  }

  const body = (
    <>
      {notice && <p role="status" style={styles.notice}>{notice}</p>}
      <p style={styles.title}>{L('loginTitle')}</p>
      <p style={styles.subtitle}>{L('loginSubtitle')}</p>

      <form onSubmit={submit} style={{ margin: 0 }}>
        <div style={styles.card}>
          <AccountField label={L('emailLabel')} type="email" value={email} onChange={setEmail} height={52} marginBottom={16} autoComplete="email" inputMode="email" />
          <AccountPasswordField label={L('passwordLabel')} value={password} onChange={setPassword} height={52} autoComplete="current-password" />
          <button type="button" style={styles.forgotLink} onClick={onGoForgot}>{L('forgotLink')}</button>
          {/* No app de iPhone não há os botões do Google e da Apple: quem
              criou a conta por eles no site não sabia como entrar. */}
          {isNativeApp() && <p style={styles.providerHint}>{L('providerAccountHint')}</p>}
          <AccountError text={error} />
        </div>
        <AccountPrimaryButton type="submit" label={loading ? t('auth.loading', undefined, lang) : L('loginBtn')} disabled={loading} style={{ margin: '0 0 22px' }} />
      </form>

      {providers.length > 0 && (
        <>
          <div style={styles.dividerRow}>
            <div style={styles.dividerLine} />
            <span style={styles.dividerText}>{L('or')}</span>
            <div style={styles.dividerLine} />
          </div>

          <div style={styles.providers}>
            {providers.map(p => (
              <button key={p} type="button" style={styles.providerBtn} onClick={() => withProvider(p)}>
                <span style={styles.providerDot} />
                <span style={styles.providerText}>{L(p)}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </>
  )

  const footer = (
    <button type="button" style={{ ...ui.footLink, fontWeight: 600 }} onClick={onGoSignup}>
      {L('noAccount')}<span style={ui.footAccent}>{L('createAccount')}</span>
    </button>
  )

  return (
    <AccountShell
      onBack={onBack}
      body={body}
      bodyStyle={{ padding: '26px 20px 0' }}
      footer={footer}
      footerStyle={{ padding: '0 20px calc(30px + var(--safe-bottom))', textAlign: 'center' }}
    />
  )
}

// Medidas do quadro 13b.
const styles = {
  title: { fontFamily: FONT, fontSize: 30, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-1.3px', color: 'var(--bento-ink)', margin: '0 0 8px' },
  notice: { fontFamily: FONT, fontSize: 13.5, fontWeight: 600, lineHeight: 1.45, color: 'var(--bento-ink)', background: 'var(--bento-card)', borderRadius: 16, padding: '12px 14px', margin: '0 0 20px' },
  subtitle: { fontFamily: FONT, fontSize: 14, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-t3)', margin: '0 0 24px' },
  card: { borderRadius: 24, background: 'var(--bento-card)', padding: 20, margin: '0 0 12px' },
  forgotLink: { display: 'block', border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontFamily: FONT, fontSize: 12.5, fontWeight: 700, lineHeight: 1, color: 'var(--bento-accent)', margin: '16px 0 0', textAlign: 'left' },
  providerHint: { fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)', margin: '12px 0 0' },
  dividerRow: { display: 'flex', alignItems: 'center', gap: 14, margin: '0 0 16px' },
  dividerLine: { flex: 1, height: 1, background: 'var(--bento-divider)' },
  dividerText: { fontFamily: FONT, fontSize: 11.5, fontWeight: 600, lineHeight: 1, color: 'var(--bento-t4)' },
  providers: { display: 'flex', flexDirection: 'column', gap: 10 },
  providerBtn: { height: 54, borderRadius: 18, background: 'var(--bento-card)', border: 'none', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, cursor: 'pointer', width: '100%' },
  providerDot: { width: 20, height: 20, borderRadius: 99, background: 'var(--bento-line)', flex: 'none' },
  providerText: { fontFamily: FONT, fontSize: 14.5, fontWeight: 700, lineHeight: 1, color: 'var(--bento-ink)' },
}
