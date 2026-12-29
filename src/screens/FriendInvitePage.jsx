// Página do convite de amigo (/d/usuario) aberta no NAVEGADOR do iPhone ou
// do iPad. Quem tem o app cai direto nele (Associated Domains); quem chega
// aqui não tem o app, ou abriu o link por dentro de outro aplicativo. Antes
// o convite abria o site inteiro, e quem já usava o app precisava entrar na
// conta de novo pelo navegador.
//
// "Abrir no app" usa jesuscorner://; "Continuar pelo site" segue como antes
// (o nome do convite já ficou guardado — ver o efeito de /d/ em App.jsx).
import { t } from '../i18n'
import { getAppLanguage } from '../i18n/appLanguageStore'
import { appUrlForFriend } from '../friends/friendLinkMath'
import BrandMark from '../components/BrandMark'
import BrandLogo from '../components/BrandLogo'
import AppIcon from '../icons/AppIcon'
import { FONT, ui } from './accountUi'

function pageLanguage() {
  const saved = getAppLanguage()
  if (saved) return saved
  const nav = typeof navigator !== 'undefined' ? navigator.language || '' : ''
  return /^pt/i.test(nav) ? 'pt' : 'en'
}

export default function FriendInvitePage({ username, onStayWeb }) {
  const lang = pageLanguage()
  const L = k => t(`friendLink.${k}`, undefined, lang)
  return (
    <div style={{ ...ui.screen, minHeight: '100dvh' }}>
      <div style={styles.wrap}>
        <div style={styles.brand}>
          <BrandMark size={28} />
          <BrandLogo size={17} />
        </div>
        <div style={styles.center}>
          <div style={styles.badge} aria-hidden="true">
            <AppIcon name="UserPlus" size={30} strokeWidth={2.2} color="var(--bento-accent)" />
          </div>
          <h1 style={styles.title}>{L('inviteTitle')}</h1>
          <p style={styles.body}>{L('inviteBody')}</p>
        </div>
        <div style={styles.actions}>
          <a href={appUrlForFriend(username)} style={styles.primary}>{L('inviteOpenApp')}</a>
          {/* /baixar leva o iPhone à App Store (api/baixar.js). */}
          <a href="/baixar" style={styles.outline}>{L('inviteDownload')}</a>
          <button type="button" style={styles.secondary} onClick={onStayWeb}>{L('inviteStayWeb')}</button>
        </div>
      </div>
    </div>
  )
}

const button = { display: 'flex', alignItems: 'center', justifyContent: 'center', height: 56, borderRadius: 18, fontFamily: FONT, fontSize: 15.5, fontWeight: 800, textDecoration: 'none', color: 'var(--bento-ink)' }
const styles = {
  wrap: { ...ui.col, flex: 1, display: 'flex', flexDirection: 'column', padding: 'calc(28px + var(--safe-top, 0px)) 22px calc(28px + var(--safe-bottom, 0px))', boxSizing: 'border-box' },
  brand: { display: 'flex', alignItems: 'center', gap: 10 },
  center: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '32px 6px' },
  badge: { width: 76, height: 76, borderRadius: 24, background: 'var(--bento-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  title: { fontFamily: FONT, fontSize: 28, fontWeight: 800, lineHeight: 1.12, letterSpacing: '-1.1px', color: 'var(--bento-ink)', margin: '0 0 12px' },
  body: { fontFamily: FONT, fontSize: 15, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-t2)', margin: 0, maxWidth: 340 },
  actions: { display: 'flex', flexDirection: 'column', gap: 10 },
  primary: { ...button, background: 'var(--bento-accent)' },
  outline: { ...button, background: 'var(--bento-card)' },
  secondary: { minHeight: 44, border: 'none', background: 'none', cursor: 'pointer', fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: 'var(--bento-t3)' },
}
