// test-meta-unico-ler-junto.mjs — a meta de leitura é o único "ler junto":
// plano de grupo novo não se envia mais (quem já tinha um continua), e o
// painel do moderador define a meta ali mesmo.
import { readFileSync, existsSync } from 'node:fs'
import { STRINGS } from '../src/i18n/translations.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) { falhas++; console.log('  esperado:', JSON.stringify(expected), '\n  recebido:', JSON.stringify(actual)) }
}
const ler = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const app = ler('src/App.jsx')
const painel = ler('src/screens/GroupAdminScreen.jsx')
const store = ler('src/groups/groupPlansStore.js')

// Não há mais caminho para enviar um plano de grupo novo.
check('telas de criar estudo não têm o formato "Para o grupo"',
  [/id: 'group'/.test(ler('src/screens/CreateStudyScreen.jsx')), /id: 'group'/.test(ler('src/screens/CreateAiStudyScreen.jsx'))], [false, false])
check('a tela de proposta do plano de grupo saiu',
  [existsSync(new URL('../src/screens/GroupPlanProposalScreen.jsx', import.meta.url)), /groupPlanProposal/.test(app)], [false, false])
check('o app não chama mais o envio de plano de grupo', /send_group_reading_plan|sendGroupReadingPlan/.test(app + store), false)

// Quem já tinha um plano de grupo continua: convite, aceite e leitor ficam.
check('convites e planos aceitos continuam funcionando',
  [/respondToGroupPlanInvite/.test(app), /groupPlanReader:/.test(app), /export async function getMyAcceptedGroupPlans/.test(store), /export async function respondToGroupReadingPlan/.test(store)],
  [true, true, true, true])

// Painel do moderador: a meta se define ali; plano antigo só aparece se existir.
check('painel mostra o cartão da meta, como moderador', /<GrupoMeta[\s\S]{0,200}isModerator/.test(painel), true)
check('mudar a meta no painel avisa o app', [/onGoalChanged\?\.\(\)/.test(painel), /<GroupAdminScreen[^\n]*onGoalChanged=\{\(\) => setGroupGoalVersion/.test(app)], [true, true])
check('linha do plano antigo só com plano em andamento', /\{groupPlan && <button[\s\S]{0,200}onOpenGroupPlan/.test(painel), true)
check('painel não leva mais a criar plano de grupo', /createStudy/.test(painel), false)

for (const lang of ['pt', 'en']) {
  const g = STRINGS[lang].groupAdmin
  check(`${lang}: textos da meta no painel`, [typeof g.goalLabel, typeof g.goalNone], ['string', 'string'])
  check(`${lang}: textos de criar plano de grupo saíram`, [g.groupPlanNone, g.createStudyBtn, STRINGS[lang].groupPlanProposal], [undefined, undefined, undefined])
}

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
