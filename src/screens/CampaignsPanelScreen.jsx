// Painel de Marketing: Campanhas (links e o que cada anúncio trouxe) e
// Marketing (só totais, sem pessoas e sem dinheiro), em duas abas.
//
// Entram aqui a superadmin e a agência (lista CAMPAIGN_VIEWER_EMAILS do
// servidor, api/_lib/adminAuth.js). `onSwitchPanel` só vem para a
// superadmin, que também tem o painel Admin. Esconder o resto da agência é
// só arrumação: o que protege é o servidor, que recusa essa conta em todo
// endpoint que não seja o de Campanhas e o de Marketing.
import { useState } from 'react'
import { t } from '../i18n'
import BrandMark from '../components/BrandMark'
import BrandLogo from '../components/BrandLogo'
import PanelSwitch from '../components/PanelSwitch'
import CampaignsSection from '../admin/CampaignsSection'
import MarketingSection from '../admin/MarketingSection'
import { useIsDesktop } from '../utils/useIsDesktop'

const FONT = 'var(--font-bento)'

// `campaignsApi`/`fetchMarketing`: só a pré-visualização (dev/painel-agencia.jsx)
// passa dados de exemplo; no app ficam vazios e cada área fala com o servidor.
export default function CampaignsPanelScreen({ session, onOpenApp, onLogout, onSwitchPanel, campaignsApi, fetchMarketing }) {
  const { lang } = session
  const L = k => t(`admin.campaignsPanel.${k}`, undefined, lang)
  const isDesktop = useIsDesktop()
  const [tab, setTab] = useState('campaigns')
  const panelSwitch = onSwitchPanel ? <PanelSwitch current="marketing" lang={lang} onChange={onSwitchPanel} style={isDesktop ? styles.switch : styles.switchPhone} /> : null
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
        {isDesktop && panelSwitch}
        <div style={styles.actions}>
          {isDesktop && <span style={styles.who}>{session.userName}</span>}
          <button type="button" style={styles.ghost} onClick={onOpenApp} data-sair-admin="">{L('openApp')}</button>
          {!onSwitchPanel && <button type="button" style={styles.exit} onClick={onLogout}>{L('logout')}</button>}
        </div>
      </header>
      {!isDesktop && panelSwitch}
      <nav style={{ ...styles.tabs, padding: isDesktop ? '10px 28px 0' : '10px 16px 0' }} role="tablist">
        {['campaigns', 'marketing'].map(id => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} style={{ ...styles.tab, ...(tab === id ? styles.tabOn : null) }} onClick={() => setTab(id)}>
            {L(`tab_${id}`)}
          </button>
        ))}
      </nav>
      <main style={styles.main}>
        {tab === 'campaigns' ? <CampaignsSection lang={lang} compact={!isDesktop} api={campaignsApi} /> : <MarketingSection lang={lang} compact={!isDesktop} fetchMarketing={fetchMarketing} />}
      </main>
    </div>
  )
}

const styles = {
  shell: { display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--bento-bg)', fontFamily: FONT },
  bar: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottom: '1px solid rgba(0,0,0,.05)', flexShrink: 0 },
  brand: { display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 },
  caption: { font: `800 9px/1 ${FONT}`, letterSpacing: '.16em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '3px 0 0' },
  switch: { width: 260, flexShrink: 0 },
  switchPhone: { margin: '12px 16px 0', flexShrink: 0 },
  actions: { display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 },
  who: { font: `600 12.5px/1 ${FONT}`, color: 'var(--bento-t3)', marginRight: 8 },
  ghost: { height: 36, padding: '0 12px', border: 'none', borderRadius: 12, background: 'transparent', font: `700 12.5px/1 ${FONT}`, color: 'var(--bento-t2)', cursor: 'pointer' },
  exit: { height: 36, padding: '0 14px', border: 'none', borderRadius: 12, background: 'var(--bento-card)', font: `700 12.5px/1 ${FONT}`, color: 'var(--bento-ink)', cursor: 'pointer' },
  tabs: { display: 'flex', gap: 6, flexShrink: 0 },
  tab: { height: 34, padding: '0 14px', border: 'none', borderRadius: 10, background: 'var(--bento-card)', font: `700 12.5px/1 ${FONT}`, color: 'var(--bento-t3)', cursor: 'pointer' },
  tabOn: { background: 'var(--bento-ink)', color: '#fff' },
  main: { flex: 1, minWidth: 0, minHeight: 0, overflowY: 'auto' },
}
