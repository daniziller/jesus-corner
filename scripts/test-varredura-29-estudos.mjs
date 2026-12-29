// Varredura de 29/12/2026, área dos estudos e dos resumos: resumo do mês com
// a mesma conta da semana e das Métricas, tempo de estudo em todos os
// totais, preço só o da loja, singulares, síntese guardada no estudo e dia
// do estudo que não se perde ao sair.
// node scripts/test-varredura-29-estudos.mjs
import { readFileSync } from 'node:fs'
import { STRINGS } from '../src/i18n/translations.js'
import { monthTotals, monthRange, booksFinishedBetween, recapTiles, recapSummary } from '../src/recap/monthlyRecapMath.js'
import { chaptersReadBetween } from '../src/metrics/metricsSummary.js'
import { totalsByStep, totalsByDay, averageSessionSeconds, withStudyRows, shownMinutes } from '../src/metrics/sessionDurationMath.js'
import { isBlankWeek, weekShareCard, SUMMARY_STEPS } from '../src/recap/weeklySummaryMath.js'
import { daySeconds } from '../src/passos/diaConcluidoMath.js'
import { priceTexts } from '../src/billing/storePriceMath.js'
import { PAID_PLANS } from '../src/billing/storeTiers.js'
import { answerPatch, storedSynthesis, withSynthesis } from '../src/studies/studyDayMath.js'
import { restartedSessions } from '../src/studies/meusEstudosMath.js'
import { umaPorVez } from '../src/studies/umaPorVez.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// ── (7) Resumo do mês: o que foi lido no mês ────────────────────────────
const linha = (livro, capitulo, dia, origem = 'sessao', hora = 12) => ({ livro, capitulo, origem, created_at: new Date(2026, dia[0] - 1, dia[1], hora).toISOString() })
const chaves = (livro, a, b) => Array.from({ length: b - a + 1 }, (_, i) => `${livro}:${a + i}`)
const mes = extra => monthTotals({ monthKey: '2026-12', chapterReadRows: [], sessionRows: [], dailyRoutine: {}, completedKeys: [], ...extra })
check('o mês vai do primeiro ao último dia', [monthRange('2026-02'), monthRange('2026-12').endKey], [{ startKey: '2026-02-01', endKey: '2026-02-28' }, '2026-12-31'])

const lote = Array.from({ length: 50 }, (_, i) => linha('Gênesis', i + 1, [12, 5], 'manual'))
check('marcar Gênesis de uma vez não é leitura do mês nem livro terminado', mes({ chapterReadRows: lote, completedKeys: chaves('Gênesis', 1, 50) }), { chapters: 0, booksFinished: [], seconds: 0 })
// Rute (4 capítulos): lida em novembro, relida em dezembro depois de reiniciar.
const ruteNov = [1, 2, 3, 4].map(c => linha('Rute', c, [11, c]))
const releitura = { '2026-12-02': { planRead: ['Rute:1', 'Rute:2'] }, '2026-12-03': { planRead: ['Rute:3', 'Rute:4'] } }
check('reiniciar a leitura não zera o mês, e a releitura conta', mes({ chapterReadRows: ruteNov, dailyRoutine: releitura, completedKeys: [] }), { chapters: 4, booksFinished: ['Rute'], seconds: 0 })
check('os capítulos do mês são os mesmos da semana e das Métricas', mes({ chapterReadRows: [...ruteNov, ...lote], dailyRoutine: releitura }).chapters, chaptersReadBetween({ chapterReadRows: [...ruteNov, ...lote], dailyRoutine: releitura, sinceDate: '2026-12-01', untilDate: '2026-12-31' }).length)
check('livro lido em novembro não termina de novo em dezembro', mes({ chapterReadRows: ruteNov, completedKeys: chaves('Rute', 1, 4) }).booksFinished, [])
const fim = (chapterReadRows, extra = {}) => booksFinishedBetween({ chapterReadRows, sinceDate: '2026-12-01', untilDate: '2026-12-31', ...extra })
check('começou em novembro e leu o último em dezembro: terminou no mês', fim([linha('Rute', 1, [11, 28]), linha('Rute', 2, [11, 29]), linha('Rute', 3, [11, 30]), linha('Rute', 4, [12, 1])]), ['Rute'])
check('marcou o que já tinha lido e leu o que faltava: terminou', fim([...[1, 2, 3].map(c => linha('Rute', c, [12, 4], 'manual', 9)), linha('Rute', 4, [12, 4], 'sessao', 10)]), ['Rute'])
check('leu um capítulo e marcou o resto de uma vez: não terminou de ler agora', fim([linha('Rute', 1, [12, 4], 'sessao', 9), ...[2, 3, 4].map(c => linha('Rute', c, [12, 4], 'manual', 10))]), [])
check('capítulos de antes do registro existir valem como já lidos', fim([linha('Rute', 4, [12, 9])], { completedKeys: chaves('Rute', 1, 4) }), ['Rute'])
check('terminado em janeiro não aparece em dezembro', fim([1, 2, 3, 4].map(c => linha('Rute', c, [12, 30 + (c > 2 ? 0 : -1)])).slice(0, 3).concat({ livro: 'Rute', capitulo: 4, origem: 'sessao', created_at: new Date(2027, 0, 1, 12).toISOString() })), [])
check('o mesmo capítulo no registro e no plano do dia conta uma vez', mes({ chapterReadRows: [linha('Rute', 1, [12, 2])], dailyRoutine: { '2026-12-02': { planRead: ['Rute:1'] } } }).chapters, 1)
const store = ler('src/recap/monthlyRecapStore.js')
check('o resumo do mês não sai mais da diferença entre dois totais', [/cur\.chapters|cur\.seconds|cur\.books/.test(store), /monthTotals\(/.test(store)], [false, true])
check('sem os registros carregados, o resumo espera a próxima abertura', /!totals\.chapterReadRows \|\| !totals\.sessionRows\) return null/.test(store), true)
const app = ler('src/App.jsx')
check('a imagem compartilhada usa os mesmos números da tela', [/recapTiles\(monthRecap, lang\)/.test(app), /recapTiles\(recap, lang\)/.test(ler('src/screens/MonthRecapScreen.jsx'))], [true, true])

// ── (20) Singulares ─────────────────────────────────────────────────────
const um = { chapters: 1, seconds: 3900, weeksMet: 1, weeksTotal: 4, highlights: 1, applicationsWritten: 1, booksFinished: [] }
const varios = { chapters: 12, seconds: 2880, weeksMet: 2, weeksTotal: 5, highlights: 3, applicationsWritten: 2, booksFinished: ['Rute'] }
check('mês, números de um', ['pt', 'en'].map(l => recapSummary(um, l, b => b)), [
  { title: 'Você leu 1 capítulo.', parts: ['1 capítulo lido', '1h05 com Deus', '1/4 semanas na meta', '1 marcação', '1 frase do dia escrita'] },
  { title: 'You read 1 chapter.', parts: ['1 chapter read', '1h05 with God', '1/4 weeks on goal', '1 highlight', '1 phrase of the day written'] },
])
check('mês, vários', recapSummary(varios, 'pt', b => b), { title: 'Você terminou Rute.', parts: ['12 capítulos lidos', '48 min com Deus', '2/5 semanas na meta', '3 marcações', '2 frases do dia escritas'] })
check('só aparecem os números que subiram', recapTiles({ ...um, chapters: 0, seconds: 59, weeksMet: 0, highlights: 0, applicationsWritten: 0 }, 'pt'), [])
check('Súplica é um passo da oração, não o tempo dela', [STRINGS.pt.weeklySummary.prayerTimeLabel, STRINGS.en.weeklySummary.prayerTimeLabel], ['Tempo em oração', 'Time in prayer'])
const plurais = {
  weeklySummary: ['chaptersCountLabelOne', 'daysMarkedTagOne', 'daysMetSuffixOne', 'step_study'],
  metrics: ['chapterReadRemaining', 'chaptersReadRemainingOne', 'projectionTextOne', 'projectionTextPlanOne', 'legendStudying', 'statStudyingLine1', 'statStudyingDayOne', 'statStudyingDaysMany'],
  studyComplete: ['metaLineOne'],
  billing: ['priceBeforeConfirm'],
  onb: ['trialAfterNoPrice'],
}
check('textos novos nos dois idiomas', Object.entries(plurais).flatMap(([ns, ks]) => ks.filter(k => !STRINGS.pt[ns][k] || !STRINGS.en[ns][k])), [])
check('as telas da semana escolhem o singular', [/'chaptersCountLabelOne'/.test(ler('src/screens/WeeklySummaryTextScreen.jsx')), /'daysMarkedTagOne'/.test(ler('src/screens/WeeklySummaryNumbersScreen.jsx'))], [true, true])

// ── (24) Tempo de estudo em todos os totais ─────────────────────────────
const sessoes = [
  { data: '2026-12-01', passo: 'prayer', segundos: 300 },
  { data: '2026-12-01', passo: 'reading', segundos: 900 },
  { data: '2026-12-01', passo: 'reflection', segundos: 200 },
  { data: '2026-12-03', passo: 'reading', segundos: 600 },
]
const rotina = { '2026-11-30': { studySeconds: 5000 }, '2026-12-01': { study: true, studySeconds: 1200 }, '2026-12-02': { studySeconds: 500 }, '2026-12-03': { reading: true } }
const tudo = withStudyRows(sessoes, rotina)
const dezembro = totalsByStep(tudo, '2026-12-01', '2026-12-31')
check('o estudo entra no período, só com os dias dele', dezembro, { prayer: 300, reading: 1500, study: 1700, reflection: 200 })
check('um dia soma o mesmo que o Dia concluído mostra', totalsByDay(tudo, '2026-12-01', '2026-12-01')['2026-12-01'], daySeconds({ prayer: 300, reading: 900, study: 1200, reflection: 200 }))
check('só estudou: o dia conta na sessão média', averageSessionSeconds(tudo, '2026-12-02', '2026-12-02'), 500)
check('juntar de novo sem estudo no dia não muda nada', withStudyRows(sessoes, {}).length, sessoes.length)
check('o total é a soma dos minutos mostrados', [shownMinutes(dezembro), [300, 1500, 1700, 200].reduce((n, x) => n + Math.round(x / 60), 0)], [61, 61])
check('o mês soma os quatro passos', mes({ sessionRows: sessoes, dailyRoutine: rotina }).seconds, 61 * 60)
check('semana só de estudo não é semana em branco', [isBlankWeek({ stepSeconds: { prayer: 0, reading: 0, study: 600, reflection: 0 }, chaptersCount: 0, notesCount: 0 }), isBlankWeek({ stepSeconds: { prayer: 0, reading: 0, reflection: 0 }, chaptersCount: 0, notesCount: 0 })], [false, true])
const L = l => k => STRINGS[l].weeklySummary[k]
const cartao = stepSeconds => { const c = weekShareCard({ summary: { daysMet: [], stepSeconds, chapters: [] }, weeklyDays: null, chaptersLabel: '', rangeLabel: 'x', L: L('pt') }); return [c.tiles.map(x => x.num), c.steps] }
check('cartão da semana: o total é a soma da barra', cartao({ prayer: 300, reading: 900, study: 1200, reflection: 200 }), [['43'], [{ label: 'Oração', minutes: 5 }, { label: 'Leitura', minutes: 15 }, { label: 'Estudo', minutes: 20 }, { label: 'Reflexão', minutes: 3 }]])
check('resumo antigo, gravado sem o estudo, continua igual', cartao({ prayer: 300, reading: 900, reflection: 200 })[0], ['23'])
check('os passos da semana, na ordem do dia', SUMMARY_STEPS, ['prayer', 'reading', 'study', 'reflection'])
const digest = ler('api/send-weekly-digest.js')
check('o cron soma o estudo, com a semana cortada', [/withStudyRows\(sessionByUser\.get\(row\.user_id\), dailyRoutine\)/.test(digest), /totalsByStep\(myTimes, startKey, endKey\)/.test(digest), /averageSessionSeconds\(myTimes, startKey, endKey\)/.test(digest)], [true, true, true])
check('Métricas e Hoje somam o estudo', ['MetricsScreen', 'HomeScreen'].map(a => /withStudyRows\(/.test(ler(`src/screens/${a}.jsx`))), [true, true])

// ── (24) Dia pulado, síntese guardada, dia preparado ao sair ────────────
check('responder depois tira a marca de pulado; apagar tudo a devolve', [answerPatch(' Confio em Deus. '), answerPatch('  ')], [{ answer: 'Confio em Deus.', skippedQuestion: false }, { answer: null, skippedQuestion: true }])
const dias = ['um', 'dois', 'três'].map((x, i) => ({ id: `d${i}`, book: 'Rute', answer: `Resposta ${x}, do coração.`, completedAt: '2026-12-10T10:00:00Z' }))
const estudo = { id: 's1', sessions: dias }
const sintese = { body: 'Você voltou à confiança.', highlightDayIndex: 1, highlightQuote: 'Resposta dois' }
const guardado = withSynthesis(estudo, sintese, 'pt', '2026-12-10T10:01:00Z')
check('a síntese fica no estudo e volta igual', [guardado.synthesis.lang, storedSynthesis(guardado)], ['pt', sintese])
check('sem síntese guardada, nada', [storedSynthesis(estudo), storedSynthesis(null)], [null, null])
check('mudou a resposta: a frase antiga some, o texto fica', storedSynthesis({ ...guardado, sessions: dias.map((d, i) => (i === 1 ? { ...d, answer: 'Outra coisa' } : d)) }), { body: sintese.body, highlightDayIndex: null, highlightQuote: null })
check('o estudo recomeçou enquanto ela era escrita: não guarda', withSynthesis({ ...estudo, sessions: restartedSessions(dias) }, sintese, 'pt').synthesis, undefined)
const fimTela = ler('src/screens/StudyCompleteScreen.jsx')
check('com a síntese guardada, o fim do estudo não gera outra', [/useState\(\(\) => storedSynthesis\(study\)\)/.test(fimTela), /answered\.length < 3 \|\| synthesis\) return/.test(fimTela)], [true, true])
check('reaberto em Meus estudos, a síntese aparece', /storedSynthesis\(study\)[\s\S]*<FioDasRespostas/.test(ler('src/screens/StudyDetailScreen.jsx')), true)

let vezes = 0
let entregar
const gerar = () => { vezes++; return new Promise(resolve => { entregar = resolve }) }
const primeira = umaPorVez('dia:1', gerar)
const segunda = umaPorVez('dia:1', gerar)
await Promise.resolve()
entregar('pronto')
check('sair e voltar espera o mesmo pedido', [vezes, await primeira, await segunda], [1, 'pronto', 'pronto'])
const erro = await umaPorVez('dia:2', () => { throw new Error('rede') }).catch(e => e.message)
check('depois de um erro dá para tentar de novo', [erro, await umaPorVez('dia:2', async () => 'ok')], ['rede', 'ok'])
const diaTela = ler('src/screens/StudyDayScreen.jsx')
const depois = diaTela.slice(diaTela.indexOf('prepareStudyDay(authUser.email'))
check('o conteúdo que chega com a tela fechada é aproveitado', depois.indexOf('onStudyUpdated?.(studies)') > 0 && depois.indexOf('onStudyUpdated?.(studies)') < depois.indexOf('if (cancelled) return'), true)

// ── (19) Preço: só o da loja ────────────────────────────────────────────
const { month, year } = PAID_PLANS
const daLoja = (m, y, currency) => ({ [month.appleProductId]: { value: m, currency }, [year.appleProductId]: { value: y, currency }, [month.googlePlayProductId]: { value: m, currency }, [year.googlePlayProductId]: { value: y, currency } })
const texto = (storeContext, storePrices, lang = 'pt') => priceTexts({ storeContext, storePrices, currency: 'brl', lang })
check('sem resposta da loja, sem valor nenhum', ['apple', 'google_play', 'google_play_update', 'checking'].map(c => texto(c, {})), [null, null, null, null])
check('só um dos preços também não basta', texto('apple', { [month.appleProductId]: { value: '8.99', currency: 'EUR' } }), null)
check('com a loja, o preço e a economia são os dela', [texto('apple', daLoja('8.99', '89.99', 'EUR')), texto('google_play', daLoja('8.99', '107.88', 'EUR')).annualLine], [{ month: '€8.99', annualLine: 'ou €89.99/ano — 2 meses grátis' }, 'ou €107.88/ano'])
const semEspaco = x => ({ month: x.month.replace(/\s/g, ' '), annualLine: x.annualLine.replace(/\s/g, ' ') })
check('no site fica como estava', semEspaco(texto('stripe', {})), { month: 'R$ 29,90', annualLine: 'ou R$ 299,90/ano — 2 meses grátis' })
for (const a of ['OnboardingPlans', 'TrialEndedScreen']) {
  const tela = ler(`src/screens/${a}.jsx`)
  check(`${a}: pergunta quem cobra e diz algo quando não há preço`, [/useStoreContext\(\)/.test(tela), /priceBeforeConfirm/.test(tela)], [true, true])
}
check('no lugar do preço, nenhuma loja é citada nem valor', ['pt', 'en'].map(l => /Apple|App Store|Google|\d/.test(STRINGS[l].billing.priceBeforeConfirm + STRINGS[l].onb.trialAfterNoPrice)), [false, false])

console.log(failures ? `\n${failures} falha(s).` : '\nTudo certo.')
process.exit(failures ? 1 : 0)
