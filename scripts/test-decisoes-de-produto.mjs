// Decisões de produto da varredura (X12, X13, N8, T7) — o que ficou no
// código e nos textos. O N15 está em test-meus-estudos.mjs e o R9 em
// test-audio-capitulo.mjs.
// node scripts/test-decisoes-de-produto.mjs
import { readFileSync } from 'node:fs'
import { STRINGS } from '../src/i18n/translations.js'
import { studyDaysOf, DEFAULT_STUDY_DAYS } from '../src/studies/studyDurationOptions.js'

let failures = 0
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}`)
  if (!ok) console.log(`    esperado: ${JSON.stringify(want)}\n    recebido: ${JSON.stringify(got)}`)
}
const ler = f => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')

// X12 — "Quem entra" ao criar grupo vira texto fixo
const criarGrupo = ler('components/CreateGroupSheet.jsx')
check('X12: os botões "Só com meu convite"/"Com o código" saíram, e o estado que eles mudavam também',
  [/inviteOnly|withCode|joinPolicy|joinBtn/.test(criarGrupo), /L\('joinHint'\)/.test(criarGrupo)], [false, true])
check('X12: as chaves dos botões saíram nos dois idiomas',
  ['pt', 'en'].flatMap(l => ['inviteOnly', 'withCode'].filter(k => k in STRINGS[l].createGroup)), [])
check('X12: o texto fala do código com aprovação e do convite de membro',
  [/código/.test(STRINGS.pt.createGroup.joinHint) && /aprova/.test(STRINGS.pt.createGroup.joinHint), /code/.test(STRINGS.en.createGroup.joinHint) && /approve/.test(STRINGS.en.createGroup.joinHint)], [true, true])

// X13 — "Aviso do grupo" escondido até o envio existir
const ajustesIa = ler('screens/AiSettingsScreen.jsx')
check('X13: a chave "Aviso do grupo" está escondida (e não busca nada à toa), mas o store continua',
  [/const SHOW_GROUP_NOTICE = false/.test(ajustesIa), /if \(!SHOW_GROUP_NOTICE\) return/.test(ajustesIa), /groupNoticeStore/.test(ajustesIa)], [true, true, true])

// N8 — formatos antigos fora da tela antiga; "Refazer" manda a duração
const criarEstudo = ler('screens/CreateStudyScreen.jsx')
check('N8: a tela antiga só tem Livro (o plano de grupo deu lugar à meta), sem IA',
  [/id: 'thematic'|id: 'crossref'/.test(criarEstudo), /generateThemePlan/.test(criarEstudo), /buildBookPlan\(selectedBook, lang\)/.test(criarEstudo), /id: 'group'/.test(criarEstudo)], [false, false, true, false])
check('N8: a duração da proposta, se válida; senão a padrão da tela nova',
  [studyDaysOf({ days: 14 }), studyDaysOf({ days: 9 }), studyDaysOf({}), studyDaysOf(null), studyDaysOf({ days: '21' })], [14, DEFAULT_STUDY_DAYS, DEFAULT_STUDY_DAYS, DEFAULT_STUDY_DAYS, 21])
const app = ler('App.jsx')
const proposta = ler('screens/StudyProposalScreen.jsx')
check('N8: "Refazer", "Trocar" e "+" da proposta antiga mandam os dias',
  [/generateThemePlan\(currentPlan\.scope, 'standard', session\.lang, studyDaysOf\(currentPlan\)\)/.test(app), (proposta.match(/studyDaysOf\(currentPlan\)/g) ?? []).length], [true, 2])

// T7 — Métricas com "Minha ordem"
const metricas = ler('screens/MetricsScreen.jsx')
check('T7: a previsão das Métricas usa os livros do plano e a frase própria',
  [/books: planBooks/.test(metricas), /hasPlanBooks: !!planBooks/.test(metricas)], [true, true])
check('T7: a frase de "Minha ordem" fala do plano, não da Bíblia, nos dois idiomas',
  [STRINGS.pt.metrics.projectionTextPlan.includes('no seu plano'), STRINGS.en.metrics.projectionTextPlan.includes('in your plan')], [true, true])

console.log(failures === 0 ? '\nTudo certo.' : `\n${failures} falha(s).`)
if (failures) process.exit(1)
