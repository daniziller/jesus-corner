// Painel de quem só vê Campanhas (a agência dos anúncios): a mesma área
// Campanhas do painel do admin, sozinha — sem menu, sem as outras seções.
//
// Quem entra aqui está na lista CAMPAIGN_VIEWER_EMAILS do servidor
// (api/_lib/adminAuth.js). Esconder o resto do painel nesta tela é só
// arrumação: o que protege é o servidor, que recusa essa conta em todo
// endpoint do painel que não seja o de Campanhas.
import { t } from '../i18n'
import BrandMark from '../components/BrandMark'
import BrandLogo from '../components/BrandLogo'
import CampaignsSection from '../admin/CampaignsSection'
import { useIsDesktop } from '../utils/useIsDesktop'

const FONT = 'var(--font-bento)'

export default function CampaignsPanelScreen({ session, onOpenApp, onLogout }) {
  const { lang } = session
  const L = k => t(`admin.campaignsPanel.${k}`, undefined, lang)
  const isDesktop = useIsDesktop()
  return (
    <div style={styles.shell} data-painel="campanhas">
      <header style={{ ...styles.bar, padding: isDesktop ? '14px 28px' : 'calc(12px + var(--safe-top, 0px)) 16px 12px' }}>
        <div style={styles.brand}>
          <BrandMark size={isDesktop ? 32 : 28} />
          <div style={{ minWidth: 0 }}>
            <BrandLogo size={14} letterSpacing="-.4px" />
            <p style={styles.caption}>{L('caption')}</p>
          </div>
        </div>
        <div style={styles.actions}>
          {isDesktop && <span style={styles.who}>{session.userName}</span>}
          <button type="button" style={styles.ghost} onClick={onOpenApp}>{L('openApp')}</button>
          <button type="button" style={styles.exit} onClick={onLogout}>{L('logout')}</button>
        </div>
      </header>
      <main style={styles.main}>
        <CampaignsSection lang={lang} compact={!isDesktop} />
      </main>
    </div>
  )
}

const styles = {
  shell: { display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--bento-bg)', fontFamily: FONT },
  bar: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottom: '1px solid rgba(0,0,0,.05)', flexShrink: 0 },
  brand: { display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 },
  caption: { font: `800 9px/1 ${FONT}`, letterSpacing: '.16em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '3px 0 0' },
  actions: { display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 },
  who: { font: `600 12.5px/1 ${FONT}`, color: 'var(--bento-t3)', marginRight: 8 },
  ghost: { height: 36, padding: '0 12px', border: 'none', borderRadius: 12, background: 'transparent', font: `700 12.5px/1 ${FONT}`, color: 'var(--bento-t2)', cursor: 'pointer' },
  exit: { height: 36, padding: '0 14px', border: 'none', borderRadius: 12, background: 'var(--bento-card)', font: `700 12.5px/1 ${FONT}`, color: 'var(--bento-ink)', cursor: 'pointer' },
  main: { flex: 1, minWidth: 0, minHeight: 0, overflowY: 'auto' },
}
