// AreaDetalhe.jsx — as telas que se abrem por dentro de uma área e são as
// mesmas no computador e no celular. As antigas abas moram aqui: cada uma
// com o botão que devolve à sua área (src/admin/areasMath.js).
import ActivitySection from './ActivitySection'
import RecentSection from './RecentSection'
import OnboardingSection from './OnboardingSection'
import AiCostSection from './AiCostSection'
import CampaignsSection from './CampaignsSection'
import MarketingSection from './MarketingSection'
import AvisoSection from './AvisoSection'
import ConvitesSection from './ConvitesSection'
import CortesiaSection from './CortesiaSection'
import { VoltandoSection } from './RelatoriosSection'
import { areaOf } from './areasMath'
import { A as makeA, BarraVoltar } from './Topo'

const SCREENS = {
  activity: ActivitySection, subscriptions: RecentSection, access: CortesiaSection, invites: ConvitesSection,
  messages: AvisoSection,
  onboarding: OnboardingSection, retention: VoltandoSection, aiCost: AiCostSection, campaigns: CampaignsSection, marketing: MarketingSection,
}
// Estas trazem o próprio título também no celular.
const OWN_TITLE = ['campaigns', 'marketing']

export default function AreaDetalhe({ section, lang, compact = false, onBack }) {
  const A = makeA(lang)
  const Screen = SCREENS[section]
  if (!Screen) return null
  return (
    <>
      <VoltarDaArea section={section} lang={lang} compact={compact} onBack={onBack} title={compact && !OWN_TITLE.includes(section) ? A(`title_${section}`) : null} />
      <Screen lang={lang} compact={compact} />
    </>
  )
}

export function VoltarDaArea({ section, lang, compact, title, sub, onBack }) {
  return (
    <div style={compact ? undefined : { padding: '8px 12px 0' }}>
      <BarraVoltar label={makeA(lang)(areaOf(section))} title={title} sub={sub} onBack={onBack} />
    </div>
  )
}
