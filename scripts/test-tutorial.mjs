// Tutorial de primeiro uso (src/tutorial/tutorialMath.js) e o onboarding
// enxuto: o estado do tutorial, a lista "Primeiros passos", as dicas de
// tela, o convite do lembrete e os textos nos dois idiomas.
// node scripts/test-tutorial.mjs
import { readFileSync } from 'node:fs'
import {
  CHECKLIST_ITEMS, TAB_TO_ITEM, TAB_TO_TIP, emptyTutorial, freshTutorial, normalizeTutorial,
  withItemDone, checklistDoneCount, checklistVisible, checklistComplete, tipFor, withTipSeen,
  shouldAskReminder, reminderDaysFrom,
} from '../src/tutorial/tutorialMath.js'
import { STRINGS as translations } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// ── Estado ──────────────────────────────────────────────────────────────
check('quem já usava o app não vê tutorial sozinho', emptyTutorial().active, false)
check('conta nova: passeio e leitura guiada pendentes', [freshTutorial().active, freshTutorial().tour, freshTutorial().reader], [true, 'pending', 'pending'])
check('valor estragado no aparelho vira estado vazio', normalizeTutorial('lixo'), emptyTutorial())
check('estado parcial é completado', normalizeTutorial({ active: true, tour: 'pending' }), { ...emptyTutorial(), active: true, tour: 'pending' })

// ── Primeiros passos ────────────────────────────────────────────────────
let st = freshTutorial()
check('lista aparece para conta nova', checklistVisible(st), true)
check('lista não aparece sem tutorial ativo', checklistVisible(emptyTutorial()), false)
st = withItemDone(st, 'read')
check('ler o primeiro capítulo conta 1 de 5', [checklistDoneCount(st), CHECKLIST_ITEMS.length], [1, 5])
check('marcar de novo não muda o estado (mesmo objeto)', withItemDone(st, 'read') === st, true)
check('item desconhecido é ignorado', withItemDone(st, 'xyz') === st, true)
check('sem tutorial ativo nada é marcado', withItemDone(emptyTutorial(), 'read').checklist, {})
check('abrir "Meu tempo de leitura" conta o item do tempo', TAB_TO_ITEM.readingGoal, 'time')
check('abrir o Ajustar plano também', TAB_TO_ITEM.adjustPlan, 'time')
check('todo destino de aba é um item da lista', Object.values(TAB_TO_ITEM).every(i => CHECKLIST_ITEMS.includes(i)), true)
for (const item of CHECKLIST_ITEMS) st = withItemDone(st, item)
check('tudo feito', checklistComplete(st), true)
check('fechar a lista esconde', checklistVisible({ ...st, checklistHidden: true }), false)

// ── Dicas de tela ───────────────────────────────────────────────────────
st = freshTutorial()
check('primeira visita ao Meu Plano tem dica', tipFor(st, 'routine'), 'routine')
check('tela sem dica', tipFor(st, 'home'), null)
st = withTipSeen(st, 'routine')
check('dica vista não volta', tipFor(st, 'routine'), null)
check('as outras continuam', tipFor(st, 'adjustPlan'), 'adjust')
check('sem tutorial ativo não há dica', tipFor(emptyTutorial(), 'routine'), null)

// ── Convite do lembrete ─────────────────────────────────────────────────
st = freshTutorial()
check('antes da primeira leitura não convida', shouldAskReminder(st), false)
st = withItemDone(st, 'read')
check('depois da primeira leitura convida', shouldAskReminder(st), true)
check('só uma vez', shouldAskReminder({ ...st, reminderAsked: true }), false)
check('com lembrete ativo não convida', shouldAskReminder(withItemDone(st, 'reminder')), false)
check('lembrete só nos dias de leitura (seg a sex)', reminderDaysFrom([true, true, true, true, true, false, false]), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])
check('sem dia nenhum: todos os dias', reminderDaysFrom([false, false, false, false, false, false, false]).length, 7)
check('sem dado: todos os dias', reminderDaysFrom(null).length, 7)

// ── Textos nos dois idiomas ─────────────────────────────────────────────
for (const lang of ['pt', 'en']) {
  const tx = translations[lang].tutorialTx
  check(`${lang}: todo item da lista tem título e apoio`, CHECKLIST_ITEMS.every(i => tx[`item_${i}`] && tx[`item_${i}_sub`]), true)
  check(`${lang}: toda dica tem título e texto`, Object.values(TAB_TO_TIP).every(i => tx[`tip_${i}_title`] && tx[`tip_${i}_body`]), true)
}

// ── Onboarding enxuto ───────────────────────────────────────────────────
const flow = ler('src/screens/OnboardingFlow.jsx')
check('cinco paradas, sem histórico, lembrete nem resultado', /const STEPS = \['pains', 'demo', 'time', 'chooseStart', 'plans'\]/.test(flow), true)
check('o onboarding não pede mais a permissão de aviso', flow.includes('requestReminderPermission'), false)
const app = ler('src/App.jsx')
check('fim do onboarding liga o tutorial', /savePendingReminder\(answers\.reminder \?\? null\)[\s\S]{0,160}startTutorial\(\)/.test(app), true)
check('sair da conta apaga o tutorial do aparelho', /function handleLogout\(\) \{[\s\S]{0,120}clearTutorial\(\)/.test(app), true)
check('lembrete antigo pendente respeita os dias de leitura', app.includes("days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']"), false)
const signup = ler('src/screens/SignupScreen.jsx')
check('cadastro mostra o tempo escolhido, não o da tabela', signup.includes("L(days === 1 ? 'planChosenOne' : 'planChosen', { min: readingMinutes, days })"), true)
check('plano grátis não promete mais "prazo"', JSON.stringify(translations.pt).includes('você escolhe o prazo'), false)

console.log(failures === 0 ? '\nTudo certo.' : `\n${failures} falha(s).`)
process.exit(failures === 0 ? 0 : 1)
