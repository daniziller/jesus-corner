// tutorialMath.js — as contas do tutorial de primeiro uso (sem imports,
// para rodar em Node nos testes). O estado mora em tutorialStore.js.
//
// O tutorial tem quatro partes, todas guardadas no mesmo objeto:
//  - `tour`: o passeio pelo Hoje (balões apontando cada área);
//  - `reader`: a primeira leitura guiada (balões dentro do capítulo);
//  - `checklist`: a lista "Primeiros passos" do Hoje;
//  - `tips`: a dica curta da primeira visita a cada tela.
// `active` liga tudo: nasce no fim do onboarding (conta nova) ou quando a
// pessoa toca em "Como usar o app" no Perfil. Quem já usava o app antes do
// tutorial existir não vê nada sozinho.

export const CHECKLIST_ITEMS = ['read', 'time', 'reminder', 'plan', 'bible']

// Abrir a tela já conta o item como feito.
export const TAB_TO_ITEM = { readingGoal: 'time', adjustPlan: 'time', routine: 'plan', journey: 'bible' }

// Telas com dica de primeira visita → id da dica.
export const TAB_TO_TIP = {
  routine: 'routine', journey: 'journey', readingGoal: 'time', adjustPlan: 'adjust',
  addStudy: 'studies', groups: 'groups', notes: 'library',
}

export function emptyTutorial() {
  return { active: false, tour: 'done', reader: 'done', checklist: {}, checklistHidden: false, tips: {}, reminderAsked: false }
}

export function freshTutorial() {
  return { active: true, tour: 'pending', reader: 'pending', checklist: {}, checklistHidden: false, tips: {}, reminderAsked: false }
}

export function normalizeTutorial(raw) {
  const base = emptyTutorial()
  if (!raw || typeof raw !== 'object') return base
  return {
    active: raw.active === true,
    tour: raw.tour === 'pending' ? 'pending' : 'done',
    reader: raw.reader === 'pending' ? 'pending' : 'done',
    checklist: raw.checklist && typeof raw.checklist === 'object' ? raw.checklist : {},
    checklistHidden: raw.checklistHidden === true,
    tips: raw.tips && typeof raw.tips === 'object' ? raw.tips : {},
    reminderAsked: raw.reminderAsked === true,
  }
}

export function withItemDone(state, item) {
  if (!state.active || !CHECKLIST_ITEMS.includes(item) || state.checklist[item]) return state
  return { ...state, checklist: { ...state.checklist, [item]: true } }
}

export function checklistDoneCount(state) {
  return CHECKLIST_ITEMS.filter(k => state.checklist[k]).length
}

export function checklistVisible(state) {
  return state.active && !state.checklistHidden
}

export function checklistComplete(state) {
  return checklistDoneCount(state) === CHECKLIST_ITEMS.length
}

// A dica da tela, se ainda não foi vista.
export function tipFor(state, tab) {
  const id = TAB_TO_TIP[tab]
  return state.active && id && !state.tips[id] ? id : null
}

export function withTipSeen(state, id) {
  return state.tips[id] ? state : { ...state, tips: { ...state.tips, [id]: true } }
}

// O convite do lembrete aparece uma vez, depois da primeira leitura.
export function shouldAskReminder(state) {
  return state.active && !!state.checklist.read && !state.checklist.reminder && !state.reminderAsked
}

// weeklyDays (segunda = 0, sete booleanos) → dias do lembrete ('Mon'…).
const REMINDER_KEYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export function reminderDaysFrom(weeklyDays) {
  const days = Array.isArray(weeklyDays) ? REMINDER_KEYS.filter((_, i) => weeklyDays[i]) : []
  return days.length ? days : REMINDER_KEYS.slice()
}
