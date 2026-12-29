// Trechos já lidos ao começar um plano (src/plan/planRereadMath.js): as
// três respostas (pular, ler mesmo assim, desmarcar), o que o plano passa a
// considerar lido e as ligações no App.
import { readFileSync } from 'node:fs'
import { normalizeReread, planSetOf, alreadyReadInBooks, alreadyReadOptions, applyAlreadyReadChoice, rereadWithout } from '../src/plan/planRereadMath.js'
import { deriveProgress, pickActiveBlock } from '../src/utils/progress.js'
import { STRINGS as translations } from '../src/i18n/translations.js'

let failed = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) { failed++; console.log('   esperado:', JSON.stringify(expected), '\n   veio:    ', JSON.stringify(actual)) }
}

const counts = { 'João': 21, 'Judas': 1, 'Rute': 4 }
const lido = new Set(['João:1', 'João:2', 'Rute:1', 'Salmos:23'])

// O que já está lido dentro do plano
check('só os capítulos dos livros do plano, na ordem', alreadyReadInBooks(['Rute', 'João'], lido, counts), ['Rute:1', 'João:1', 'João:2'])
check('nada lido no plano = nada a perguntar', alreadyReadOptions(alreadyReadInBooks(['Judas'], lido, counts), 1), [])
check('parte lida: as três opções', alreadyReadOptions(['João:1'], 21), ['skip', 'reread', 'unmark'])
check('plano inteiro já lido: não há "pular"', alreadyReadOptions(['Judas:1'], 1), ['reread', 'unmark'])

// As respostas
const jaLidos = ['João:1', 'João:2']
check('pular: nada a reler, nada a desmarcar', applyAlreadyReadChoice('skip', jaLidos), { reread: [], unmark: [] })
check('ler mesmo assim: os capítulos ficam para reler, nada é desmarcado', applyAlreadyReadChoice('reread', jaLidos), { reread: jaLidos, unmark: [] })
check('desmarcar: os capítulos saem de lidos', applyAlreadyReadChoice('unmark', jaLidos), { reread: [], unmark: jaLidos })
check('o que estava para reler em outros livros continua', applyAlreadyReadChoice('skip', jaLidos, ['Rute:1', 'João:1']), { reread: ['Rute:1'], unmark: [] })
check('ler mesmo assim não repete capítulo na lista', applyAlreadyReadChoice('reread', jaLidos, ['João:1', 'Rute:1']).reread, ['Rute:1', 'João:1', 'João:2'])

// O que o plano considera lido
check('sem nada a reler, é o MESMO conjunto', planSetOf(lido, []) === lido, true)
check('lista que não toca em nada lido também devolve o mesmo conjunto', planSetOf(lido, ['Judas:1']) === lido, true)
const doPlano = planSetOf(lido, ['João:1', 'João:2'])
check('o plano não vê como lido o que vai reler', [doPlano.has('João:1'), doPlano.has('Rute:1')], [false, true])
check('o que está marcado não muda', lido.has('João:1'), true)

// Concluir (ou desmarcar) tira da lista
const lista = ['João:1', 'João:2']
check('capítulo concluído sai da lista', rereadWithout(lista, ['João:1']), ['João:2'])
check('nada sai = a mesma lista (não regrava)', rereadWithout(lista, ['Rute:1']) === lista, true)
check('lista guardada estranha vira vazia', [normalizeReread(null), normalizeReread('x'), normalizeReread(['João:1', 3, 'João:1', 'sem número'])], [[], [], ['João:1']])

// No plano de verdade: Gênesis 1–3 lidos e "ler mesmo assim" → o plano
// começa de Gênesis 1; "pular" → começa depois deles.
const genesis = new Set(['Gênesis:1', 'Gênesis:2', 'Gênesis:3'])
const primeira = set => {
  const { blocks, sessionsByBlock } = deriveProgress(set, 'standard', 'ot_first')
  const s = sessionsByBlock[pickActiveBlock(blocks).id].find(x => x.status !== 'done')
  return `${s.book}:${s.chStart}`
}
const pular = primeira(planSetOf(genesis, applyAlreadyReadChoice('skip', [...genesis]).reread))
const reler = primeira(planSetOf(genesis, applyAlreadyReadChoice('reread', [...genesis]).reread))
check('ler mesmo assim: o plano começa do capítulo 1', reler, 'Gênesis:1')
check('pular: o plano começa depois do que já foi lido', pular === 'Gênesis:1', false)

// Ligações no App
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
const store = readFileSync(new URL('../src/reading/bibleOrderStore.js', import.meta.url), 'utf8')
check('o plano é montado com o que ELE considera lido', /deriveProgress\(planCompletedSet, planId, readingOrder/.test(app), true)
check('métricas e selos usam tudo o que está marcado', /computeGamificationStats\(trueSet,/.test(app) && /computeBibleProgress\(trueSet\)/.test(app), true)
check('ler com o grupo não pergunta: percorre também o que já foi lido', /const answer = groupRereadForGoal\(\{ goal, completedSet: completedSetRef\.current[\s\S]{0,500}saveGroupReadingChoice/.test(app), true)
check('trocar a ordem à mão pergunta (menos na ordem livre)', /async function saveBibleOrderModeByHand\(mode\) \{[\s\S]{0,400}if \(mode !== 'free'[\s\S]{0,400}askAlreadyRead/.test(app), true)
check('desistir na pergunta não muda nada', (app.match(/if \(!answer\) return/g) ?? []).length, 1)
check('concluir, desmarcar e marcar à mão tiram de "o que reler"', (app.match(/dropReread\(/g) ?? []).length >= 4, true)
check('gravar a posição leva junto "o que reler"', /persistPlanPosition\(\{ \.\.\.position, reread: planRereadRef\.current \}\)/.test(app), true)
check('a posição lida do banco traz "o que reler"', /reread: normalizeReread\(saved\.reread\)/.test(store), true)
check('a folha está no App', /<FolhaTrechosJaLidos/.test(app), true)

// Textos nos dois idiomas
const chaves = ['titleOne', 'titleMany', 'text', 'skip', 'skipHint', 'reread', 'rereadHint', 'unmark', 'unmarkHint']
for (const lang of ['pt', 'en']) {
  check(`textos da pergunta em ${lang}`, chaves.filter(k => !translations[lang].alreadyRead?.[k]), [])
}

if (failed) { console.log(`\n${failed} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
