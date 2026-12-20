// As entradas do Perfil (dezembro de 2026): em vez de ~20 linhas no mesmo
// nível, cinco grupos — cada um abre a própria página — mais Ajuda e Sair.
// A mesma organização vale para a folha do celular (ProfileSheet.jsx) e
// para a tela do computador (ProfileScreen.jsx). "Assinatura" não é
// página: a linha abre direto a assinatura.
export const PROFILE_GROUPS = [
  { id: 'progress', icon: 'BarChart3' },
  { id: 'subscription', icon: 'Crown', action: true },
  { id: 'reading', icon: 'BookOpen' },
  { id: 'prefs', icon: 'SlidersHorizontal' },
  { id: 'account', icon: 'Shield' },
]
export const HELP_GROUP = { id: 'help', icon: 'HelpCircle' }
export const PROFILE_PAGES = ['progress', 'reading', 'prefs', 'account', 'help']
