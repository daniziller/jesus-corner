import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { messagesBadgeText, communityTabLabel } from '../groups/messagesBadge'

// 5 abas — o máximo que cabe com alvos de toque e rótulos legíveis nessa
// largura. "journey" (Bíblia) fica no centro da fileira. À esquerda dela:
// "home" ("Hoje") e "routine" ("Meu Plano" — montar o dia antes de agir).
// À direita: "notes" (Biblioteca) e "groups" (Comunidade).
// Redesign 1e/etapa 6 — Progresso saiu da barra (decisão confirmada com a
// autora) pra abrir espaço pra Biblioteca: o resumo da semana e o bloco
// atual já aparecem na Home, e o detalhe completo continua a 1 toque dali
// (ver HomeScreen.jsx). Biblioteca (antes só "Notas") reúne notas,
// marcações, sermões e estudos — ver BibliotecaScreen.jsx.
// O que mais saiu da barra e onde vive agora:
//  - Estudos → dentro da própria Biblioteca (não tem slot próprio) + card
//    em "Meu Plano" (MeuPlanoScreen) + item em Perfil.
//  - Oração → dentro de "Meu Plano" (é o passo 1 do dia) e do card de
//    rotina da Home.
// Todas continuam navegáveis por navigateTo(), só não ocupam mais um
// slot fixo na barra.
//
// Visual: identidade Bento (rodapé dos quadros 3c/4b/4c/5b/5f do
// design_handoff_jesus_corner/Jesus Corner Redesign.dc.html) — barra branca
// de 76px, ícones 21px, rótulo Manrope 11px; a aba ativa se marca pela cor,
// pelo peso e pelo traço mais grosso. A Bíblia é a aba em destaque (pedido
// dela, 2026-12-31): o ícone branco num retângulo preto, dentro da barra, que
// fica laranja quando a pessoa está nela (medidas em index.css, .bottom-nav).
const TAB_IDS = ['home', 'routine', 'journey', 'notes', 'groups']
// Equivalentes Lucide dos traçados do protótipo: casa, prancheta com
// linhas, livro aberto, capelo (Biblioteca) e pessoas.
const TAB_ICONS = { home: 'Home', routine: 'ClipboardList', journey: 'BookOpen', notes: 'GraduationCap', groups: 'Users' }
// Estudos (41a, "barra de abas só em 41a" com Meu Plano ativo — o hub é
// alcançado por dentro de Meu Plano, não tem slot próprio na barra) —
// telas cuja aba "de verdade" é 'routine'. Só 'addStudy' (41a) mostra
// esta barra hoje; as sub-telas de Estudos (41b em diante) ficam em
// navHidden (App.jsx), sem barra nenhuma.
const ROUTINE_ALIAS_TABS = ['addStudy']

// A aba Admin não fica mais na nav — vira um item da lista de Configurações
// no Perfil, visível só pra quem tem a permissão (ver ProfileScreen.jsx).
// disabledTabs — a aba nem funciona (idade); fica esmaecida e sem clique.
// lockedTabs — a aba existe mas exige Premium (App.navigateTo encaminha o
// clique pra 'upgrade'); o cadeado em si NÃO aparece aqui (redesign 1e —
// "tirar os cadeados da barra", confirmado com a autora).
// groupsUnread — total de mensagens novas (handoff-hoje-50 §7): número
// laranja sobre o ícone da Comunidade ("99+" acima de 99, nada com zero),
// no lugar do quadrado "Mensagens novas" que o Hoje tinha. É a ÚNICA
// mudança da barra; a bolinha de pedidos/convites (groupsHasPending)
// continua igual quando não há mensagem nova.
export default function BottomNav({ activeTab, onNavigate, groupsHasPending, groupsUnread = 0, disabledTabs = [], lang }) {
  const unread = messagesBadgeText(groupsUnread)
  return (
    <nav className="bottom-nav">
      {TAB_IDS.map(id => {
        // Passa lang explícito (vem de session.lang, que já atualiza na hora
        // ao trocar idioma) em vez de deixar t() cair no fallback
        // currentLanguage() — esse fallback lê um cache que só é atualizado
        // depois que o Supabase confirma a troca, alguns instantes depois do
        // resto da UI já ter mudado.
        const label = t(`nav.${id}`, undefined, lang)
        const active = activeTab === id || (id === 'routine' && ROUTINE_ALIAS_TABS.includes(activeTab))
        const disabled = disabledTabs.includes(id)
        const featured = id === 'journey'
        return (
          <button
            key={id}
            data-tour={`nav-${id}`}
            className={`nav-item ${featured ? 'featured' : ''} ${active ? 'active' : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={() => !disabled && onNavigate(id)}
            disabled={disabled}
            aria-label={id === 'groups' && !disabled ? communityTabLabel(label, groupsUnread) : label}
            style={{ border: 'none', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.4 : 1 }}
          >
            <span className="nav-icon" style={{ position: 'relative' }}>
              <AppIcon name={TAB_ICONS[id]} size={featured ? 23 : 21} strokeWidth={featured ? 2.1 : active ? 2.3 : 1.9} color={featured && !active ? '#fff' : active ? 'var(--bento-ink)' : 'var(--bento-t3)'} />
              {id === 'groups' && !disabled && (unread
                ? <span className="nav-unread-count" aria-hidden="true">{unread}</span>
                : groupsHasPending && <span className="nav-pending-dot" />)}
            </span>
            <span className="nav-label">{label}</span>
          </button>
        )
      })}
    </nav>
  )
}
