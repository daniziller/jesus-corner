import { t } from '../i18n'
import BrandMark from './BrandMark'
import BrandLogo from './BrandLogo'
import AppIcon from '../icons/AppIcon'
import NotificationBell from './NotificationBell'

// Navegação lateral exibida só em telas ≥768px (ver index.css) — substitui
// o AppHeader + BottomNav do layout de celular por uma coluna fixa com logo,
// abas e o usuário logado, no formato comum de dashboards desktop.
// 5 abas, iguais às do BottomNav mobile (ver comentário lá, inclusive a
// troca de Progresso por Biblioteca na etapa 6 do redesign). Oração e
// Estudos não têm slot fixo: vivem dentro de "Meu Plano" (Oração e um card
// de Estudos) e também aparecem como itens em Perfil.
const TAB_IDS = ['home', 'routine', 'journey', 'notes', 'groups']
const TAB_ICONS = { home: 'Home', journey: 'BookOpen', routine: 'ClipboardList', groups: 'Users', notes: 'Library' }

// Selo de destaque pra aba principal (Bíblia) — mesma ideia do círculo
// elevado no BottomNav mobile, só sem a elevação (não faz sentido numa
// lista vertical). Bento não usa gradiente (ver index.css) — laranja
// sólido, ícone escuro por cima, igual a qualquer outro selo cheio.
const sidebarFeaturedIconWrap = { position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 30, height: 30, borderRadius: '50%', background: 'var(--bento-accent)' }

// A aba Admin não fica mais na nav — vira um item da lista de Configurações
// no Perfil, visível só pra quem tem a permissão (ver ProfileScreen.jsx).
export default function Sidebar({ activeTab, onNavigate, onBack, canGoBack, avatarInitials, avatarUrl, userName, groupsHasPending, disabledTabs = [], pendingCount = 0, onOpenNotice, noticesVersion = 0, lang, largeText, onToggleLargeText }) {
  return (
    <nav className="sidebar">
      {/* Marca à esquerda; "Voltar" num botão redondo à direita, que aparece
          e some sem empurrar a lista de abas (mesma pilha de navegação do
          AppHeader do celular — ver App.jsx, tabHistory/goBack). */}
      <div className="sidebar-brand">
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer', minWidth: 0 }} onClick={() => onNavigate('home')}>
          <BrandMark size={34} />
          <BrandLogo size={17} letterSpacing="-.8px" />
        </div>
        {canGoBack && (
          <button className="sidebar-tool" onClick={onBack} aria-label={t('a11y.goBack', undefined, lang)} title={t('a11y.goBack', undefined, lang)}>
            <AppIcon name="ArrowLeft" size={16} color="var(--bento-t2)" />
          </button>
        )}
      </div>

      <div className="sidebar-nav">
        {TAB_IDS.map(id => {
          // lang explícito — ver mesmo comentário em BottomNav.jsx (o
          // fallback currentLanguage() fica um instante atrasado em relação
          // ao resto da UI logo após trocar de idioma).
          const label = t(`nav.${id}`, undefined, lang)
          const active = activeTab === id
          const disabled = disabledTabs.includes(id)
          const featured = id === 'journey'
          const tooltip = disabled ? t('groups.minAgeRestricted', undefined, lang) : undefined
          return (
            <button
              key={id}
              className={`sidebar-item ${active ? 'active' : ''}`}
              onClick={() => !disabled && onNavigate(id)}
              disabled={disabled}
              style={disabled ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}
              title={tooltip}
            >
              <span style={featured ? sidebarFeaturedIconWrap : { position: 'relative', display: 'inline-flex' }}>
                <AppIcon name={TAB_ICONS[id]} size={featured ? 17 : 18} color={featured ? 'var(--bento-ink)' : active ? 'var(--bento-sand-icon)' : 'var(--bento-t4)'} />
                {id === 'groups' && groupsHasPending && !disabled && <span className="nav-pending-dot" />}
              </span>
              <span style={featured ? { fontWeight: 700 } : undefined}>{label}</span>
            </button>
          )
        })}
      </div>

      {/* Rodapé: a pessoa logada e, ao lado, texto grande e avisos (o
          painel do sino abre para cima). */}
      <div className="sidebar-foot">
        <button className={`sidebar-profile ${activeTab === 'profile' ? 'active' : ''}`} onClick={() => onNavigate('profile')}>
          <div className="sidebar-avatar">{avatarUrl ? <img src={avatarUrl} alt="" /> : avatarInitials}</div>
          <span className="sidebar-username">{userName}</span>
        </button>
        <button
          className={`sidebar-tool ${largeText ? 'on' : ''}`}
          onClick={onToggleLargeText}
          aria-pressed={largeText}
          aria-label={t('a11y.largeTextToggle', undefined, lang)}
          title={t('a11y.largeTextToggle', undefined, lang)}
        >
          <AppIcon name="Type" size={16} color={largeText ? 'white' : 'var(--bento-t3)'} />
        </button>
        <NotificationBell pendingCount={pendingCount} onNavigate={onNavigate} onOpenNotice={onOpenNotice} refreshKey={noticesVersion} lang={lang} placement="up" />
      </div>
    </nav>
  )
}
