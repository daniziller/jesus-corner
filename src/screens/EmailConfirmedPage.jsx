// Página que o link do e-mail de confirmação abre no navegador (ver
// src/auth/confirmLink.js). Só isso, em vez do app web inteiro: avisa que
// deu certo e leva de volta pro app.
//   iPhone/iPad: "Abrir o app Jesus' Corner" (jesuscorner://) e, embaixo,
//     "Continuar no navegador" pra quem usa só o site.
//   Outros: "Continuar" — o login que veio no link já vale neste navegador.
// O app do iPhone entra sozinho quando volta pra frente na tela "Confirme
// seu e-mail" (SignupScreen.jsx), então o botão só precisa abri-lo.
// `variant`: 'confirmed' | 'expired' (link usado de novo ou vencido).
import { t } from '../i18n'
import { getAppLanguage } from '../i18n/appLanguageStore'
import { isIosLike } from '../utils/saveMethod'
import { IOS_APP_URL } from '../auth/confirmLink'
import BrandMark from '../components/BrandMark'
import BrandLogo from '../components/BrandLogo'
import { FONT, ui } from './accountUi'

function pageLanguage() {
  const saved = getAppLanguage()
  if (saved) return saved
  const nav = typeof navigator !== 'undefined' ? navigator.language || '' : ''
  return /^pt/i.test(nav) ? 'pt' : 'en'
}

export default function EmailConfirmedPage({ variant = 'confirmed', ios }) {
  const lang = pageLanguage()
  const L = k => t(`emailConfirmed.${k}`, undefined, lang)
  const onIos = ios ?? isIosLike({
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints,
  })
  const ok = variant === 'confirmed'

  return (
    <div style={{ ...ui.screen, minHeight: '100dvh' }}>
      <div style={{ ...ui.col, flex: 1, display: 'flex', flexDirection: 'column', padding: 'calc(28px + var(--safe-top, 0px)) 22px calc(28px + var(--safe-bottom, 0px))', boxSizing: 'border-box' }}>
        <div style={styles.brand}>
          <BrandMark size={28} />
          <BrandLogo size={17} />
        </div>

        <div style={styles.center}>
          <div style={{ ...styles.badge, background: ok ? 'var(--bento-ink)' : 'var(--bento-sand)' }} aria-hidden="true">
            {ok ? (
              <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="var(--bento-accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            ) : (
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="var(--bento-sand-ink)" strokeWidth="2.6" strokeLinecap="round"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
            )}
          </div>
          <h1 style={styles.title}>{L(ok ? 'title' : 'expiredTitle')}</h1>
          <p style={styles.body}>{L(ok ? (onIos ? 'bodyIos' : 'body') : 'expiredBody')}</p>
        </div>

        <div style={styles.actions}>
          {onIos ? (
            <>
              <a href={IOS_APP_URL} style={styles.primary}>{L('openApp')}</a>
              <a href="/" style={styles.secondary}>{L(ok ? 'continueBrowser' : 'goLoginBrowser')}</a>
            </>
          ) : (
            <a href="/" style={styles.primary}>{L(ok ? 'continue' : 'goLogin')}</a>
          )}
        </div>
      </div>
    </div>
  )
}

const styles = {
  brand: { display: 'flex', alignItems: 'center', gap: 10 },
  center: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '32px 6px' },
  badge: { width: 76, height: 76, borderRadius: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  title: { fontFamily: FONT, fontSize: 30, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-1.2px', color: 'var(--bento-ink)', margin: '0 0 12px' },
  body: { fontFamily: FONT, fontSize: 15, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-t2)', margin: 0, maxWidth: 330 },
  actions: { display: 'flex', flexDirection: 'column', gap: 14 },
  primary: { display: 'flex', alignItems: 'center', justifyContent: 'center', height: 56, borderRadius: 18, background: 'var(--bento-accent)', color: 'var(--bento-ink)', fontFamily: FONT, fontSize: 15.5, fontWeight: 800, textDecoration: 'none' },
  secondary: { display: 'block', textAlign: 'center', padding: '8px 0', fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: 'var(--bento-t3)', textDecoration: 'none' },
}
