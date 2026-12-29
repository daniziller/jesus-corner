// Painel do admin — só monta quando session.isAdmin é true (ver App.jsx).
// Uma casca só para o computador e o celular: cinco áreas (Hoje, Pessoas,
// Grupos, Caixa e Relatórios, src/admin/areasMath.js) no mesmo menu, que
// fica do lado na tela larga e vira a barra preta de baixo no celular.
// `compact` só aperta o espaço: as telas de src/admin/ são as mesmas. O que
// antes era uma aba própria abre por dentro da sua área
// (src/admin/AreaDetalhe.jsx), e fichas e listas abrem na gaveta
// (src/admin/Painel.jsx). Campanhas e Marketing são outro painel
// (CampaignsPanelScreen), a um toque daqui pela troca Admin | Marketing.
import { useState, useCallback } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import BrandMark from '../components/BrandMark'
import BrandLogo from '../components/BrandLogo'
import PanelSwitch from '../components/PanelSwitch'
import HojeSection from '../admin/HojeSection'
import PessoasSection from '../admin/PessoasSection'
import GruposSection from '../admin/GruposSection'
import CaixaSection from '../admin/CaixaSection'
import RelatoriosSection from '../admin/RelatoriosSection'
import AreaDetalhe from '../admin/AreaDetalhe'
import { AREAS, areaOf, isDetail, inboxCount } from '../admin/areasMath'
import { PainelProvider, usePainel } from '../admin/Painel'
import { useIsDesktop } from '../utils/useIsDesktop'

const SCREENS = { today: HojeSection, people: PessoasSection, groups: GruposSection, inbox: CaixaSection, reports: RelatoriosSection }

export default function AdminScreen({ session, onExitAdmin, onSwitchPanel }) {
  const { lang } = session
  // `filter`: a lista com que a área já abre (de um número clicado).
  const [{ section, filter }, setPlace] = useState({ section: 'today', filter: null })
  const goTo = useCallback((id, next) => setPlace({ section: id, filter: next?.filter ?? null }), [])
  const compact = !useIsDesktop()
  const area = areaOf(section)
  const Area = SCREENS[section]
  const panelSwitch = onSwitchPanel ? <PanelSwitch current="admin" lang={lang} onChange={onSwitchPanel} style={compact ? s.switchPhone : side.switch} /> : null

  return (
    <PainelProvider lang={lang} onGo={goTo}>
      <div style={{ ...s.shell, ...(compact ? s.shellPhone : null) }}>
        <Menu session={session} area={area} compact={compact} onGo={goTo} onExit={onExitAdmin} panelSwitch={panelSwitch} />
        {/* `key`: cada tela abre no alto, não onde a anterior estava. */}
        <main key={section} style={{ ...s.main, ...(compact ? s.mainPhone : null) }}>
          {compact && !isDetail(section) && panelSwitch}
          {isDetail(section)
            ? <AreaDetalhe section={section} lang={lang} compact={compact} onBack={() => goTo(area)} />
            : <Area lang={lang} compact={compact} {...(filter ? { initialFilter: filter } : null)} />}
        </main>
      </div>
    </PainelProvider>
  )
}

// O menu das áreas, com a saída do painel sempre à vista.
function Menu({ session, area, compact, onGo, onExit, panelSwitch }) {
  const { lang } = session
  const A = key => t(`admin.areas.${key}`, undefined, lang)
  const look = compact ? phone : side
  const item = (id, icon, label, active, onClick, extra) => (
    <button key={id} type="button" style={{ ...look.item, ...(active ? look.itemOn : null) }} aria-current={active ? 'page' : undefined} onClick={onClick} {...extra}>
      <span style={{ position: 'relative', display: 'flex' }}>
        <AppIcon name={icon} size={compact ? 22 : 19} color={active ? '#fff' : look.off} />
        {compact && id === 'inbox' && <InboxBadge style={look.badge} />}
      </span>
      <span style={{ ...look.label, color: active ? look.on : look.off }}>{label}</span>
      {!compact && id === 'inbox' && <InboxBadge style={look.badge} />}
    </button>
  )
  const exit = item('app', 'Home', A(compact ? 'app' : 'backToApp'), false, onExit, { 'data-sair-admin': '' })
  const areas = AREAS.map(({ id, icon }) => item(id, icon, A(id), id === area, () => onGo(id)))

  if (compact) return <nav style={phone.nav} aria-label={A('menuLabel')}>{exit}<span style={phone.divider} aria-hidden="true" />{areas}</nav>
  return (
    <nav style={side.nav} aria-label={A('menuLabel')}>
      <div style={side.brand}>
        <BrandMark size={32} />
        <div>
          <BrandLogo size={14} letterSpacing="-.4px" />
          <p style={side.caption}>{t('admin.nav.brandCaption', undefined, lang)}</p>
        </div>
      </div>
      {panelSwitch}
      {areas}
      <div style={side.foot}>
        {exit}
        <div style={side.account}>
          <span style={side.avatar} aria-hidden="true">{session.avatarInitials}</span>
          <span style={{ minWidth: 0 }}>
            <span style={side.name}>{session.userName}</span>
            <span style={side.role}>{t('admin.nav.superAdmin', undefined, lang)}</span>
          </span>
        </div>
      </div>
    </nav>
  )
}

// Quantas coisas esperam uma resposta: o mesmo total da Caixa de entrada.
function InboxBadge({ style }) {
  const { inbox } = usePainel()
  const n = inboxCount(inbox.data)
  return n > 0 ? <span style={style}>{n}</span> : null
}

const s = {
  shell: { display: 'flex', height: '100%', background: 'var(--bento-bg)', fontFamily: 'var(--font-bento)' },
  // No celular o painel cobre o app inteiro, com o menu embaixo.
  shellPhone: { position: 'fixed', inset: 0, height: 'auto', flexDirection: 'column-reverse' },
  main: { flex: 1, minWidth: 0, height: '100%', overflowY: 'auto' },
  switchPhone: { margin: '12px 16px 0' },
  mainPhone: { minHeight: 0, height: 'auto', paddingTop: 'env(safe-area-inset-top, 0px)' },
}
const side = {
  nav: { width: 232, flexShrink: 0, boxSizing: 'border-box', padding: '22px 16px', display: 'flex', flexDirection: 'column', gap: 4, borderRight: '1px solid rgba(0,0,0,.05)', height: '100%', overflowY: 'auto' },
  brand: { display: 'flex', alignItems: 'center', gap: 10, padding: '4px 10px 22px' },
  switch: { margin: '0 0 14px', flexShrink: 0 },
  caption: { font: '700 12px/1 var(--font-bento)', color: 'var(--bento-t2)', margin: '4px 0 0' },
  item: { display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 46, padding: '0 14px', borderRadius: 14, border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' },
  itemOn: { background: 'var(--bento-ink)' },
  label: { font: '700 14.5px/1.2 var(--font-bento)' },
  on: '#fff', off: 'var(--bento-t2)',
  badge: { marginLeft: 'auto', minWidth: 22, height: 22, boxSizing: 'border-box', borderRadius: 99, background: 'var(--bento-accent)', color: 'var(--bento-ink)', font: '800 12px/22px var(--font-bento)', textAlign: 'center', padding: '0 6px' },
  foot: { marginTop: 'auto', paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 8 },
  account: { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 14, background: 'var(--bento-card)' },
  avatar: { width: 32, height: 32, borderRadius: 11, background: 'var(--bento-accent)', font: '800 12px/32px var(--font-bento)', color: 'var(--bento-ink)', textAlign: 'center', flexShrink: 0 },
  name: { display: 'block', font: '700 13.5px/1.25 var(--font-bento)', color: 'var(--bento-ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  role: { display: 'block', font: '500 12.5px/1.25 var(--font-bento)', color: 'var(--bento-t2)' },
}
const phone = {
  nav: { display: 'flex', background: 'var(--bento-ink)', padding: '8px 4px calc(env(safe-area-inset-bottom, 0px) + 6px)', flexShrink: 0 },
  item: { flex: 1, minWidth: 0, minHeight: 48, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, background: 'none', border: 'none', padding: 0, cursor: 'pointer' },
  label: { font: '700 11px/1 var(--font-bento)', whiteSpace: 'nowrap' },
  on: 'var(--bento-accent)', off: 'var(--bento-t5)',
  divider: { width: 1, alignSelf: 'stretch', margin: '6px 0', background: 'rgba(255,255,255,.12)' },
  badge: { position: 'absolute', top: -7, left: 13, minWidth: 18, height: 18, boxSizing: 'border-box', borderRadius: 9, background: 'var(--bento-accent)', color: 'var(--bento-ink)', font: '800 11px/18px var(--font-bento)', textAlign: 'center', padding: '0 4px' },
}
