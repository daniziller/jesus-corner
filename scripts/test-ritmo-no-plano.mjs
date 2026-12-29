// O ritmo da pessoa no plano (src/plan/readingSpeed.js) e os minutos por dia
// iguais em Meu plano, Seu plano e Ajustar plano. Roda com:
// node scripts/test-ritmo-no-plano.mjs
import { readFileSync } from 'node:fs'
import { planReadingWpm, setReadingWpm, readingWpm, samplesBefore, MIN_PLAN_WPM, MAX_PLAN_WPM } from '../src/plan/readingSpeed.js'
import { WORDS_PER_MINUTE, BIBLE_BLOCKS } from '../src/data/bibleBlocks.js'
import { METRICS_BLOCKS } from '../src/data/metricsBlocks.js'
import { bookInfo } from '../src/data/gamificationBlocks.js'
import { blockName } from '../src/biblia/bibliaMath.js'
import { deriveProgress } from '../src/utils/progress.js'
import { computeProjection } from '../src/plan/readingProjection.js'
import { planPace, passageMinutes } from '../src/plan/readingTimes.js'
import { computeGoal } from '../src/plan/readingGoalMath.js'
import { computeWeekRows } from '../src/meuPlano/seuPlanoMath.js'
import { weekMinutes, weekFooter } from '../src/meuPlano/ajustarMath.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console[ok ? 'log' : 'error'](`${ok ? 'OK' : 'FALHOU'}: ${label}${ok ? '' : ` — esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}`}`)
  if (!ok) failures++
}
const src = f => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')

const at = (day, wpm) => ({ wordsPerMinute: wpm, activeSeconds: 600, at: new Date(2026, 11, day, 12).toISOString() })
const today = '2026-12-29'
const three = [at(28, 151), at(27, 160), at(26, 140)]
check('desligado: a velocidade de sempre', planReadingWpm({ on: false, samples: three, todayKey: today }), WORDS_PER_MINUTE)
check('ligado, com 3 leituras medidas: a da pessoa', planReadingWpm({ on: true, samples: three, todayKey: today }), 150)
check('ligado, com menos de 3: a de sempre', planReadingWpm({ on: true, samples: three.slice(1), todayKey: today }), WORDS_PER_MINUTE)
check('lendo com o grupo ou por tema: a de sempre', planReadingWpm({ on: true, samples: three, todayKey: today, applies: false }), WORDS_PER_MINUTE)
check('a leitura de hoje só vale amanhã', [samplesBefore([at(29, 240), ...three], today).length, planReadingWpm({ on: true, samples: [at(29, 240), at(29, 240), at(29, 240), ...three], todayKey: today }), planReadingWpm({ on: true, samples: [at(29, 240), at(29, 240), at(29, 240), ...three], todayKey: '2026-12-30' }) > 150], [3, 150, true])
check('medida fora do comum fica na faixa', [planReadingWpm({ on: true, samples: [at(1, 900), at(2, 900), at(3, 900)], todayKey: today }), planReadingWpm({ on: true, samples: [at(1, 5), at(2, 5), at(3, 5)], todayKey: today })], [MAX_PLAN_WPM, MIN_PLAN_WPM])

const none = new Set()
const allDays = Array(7).fill(true)
const from = new Date(2026, 11, 29)
const goalOf = () => computeGoal({ days: 365, weeklyDays: allDays, completedSet: none, from }).minutes
const firstOf = () => deriveProgress(none, 'standard', 'ot_first', 20).sessionsByBlock[1][0]
const projOf = () => computeProjection({ completedSet: none, readingMinutesPerDay: 20, weeklyDays: allDays, from })
const base = { first: firstOf(), proj: projOf(), goal: goalOf(), pace: planPace({ cap: 20, completedSet: none }) }
setReadingWpm(150)
const mine = { first: firstOf(), proj: projOf(), goal: goalOf(), pace: planPace({ cap: 20, completedSet: none }) }
check('quem lê mais rápido recebe um trecho maior', mine.first.chEnd > base.first.chEnd, true)
check('o trecho maior continua cabendo no tempo escolhido', [passageMinutes(mine.first) <= 20, mine.pace.average <= 20], [true, true])
check('a data de término anda junto', [mine.proj.finishDate < base.proj.finishDate, mine.proj.chaptersPerDay > base.proj.chaptersPerDay], [true, true])
check('a meta do grupo não muda com o ritmo de uma pessoa', mine.goal, base.goal)
setReadingWpm(null)
check('sem ritmo, volta ao de sempre', [readingWpm(), firstOf().chEnd], [WORDS_PER_MINUTE, base.first.chEnd])

// Minutos por dia: a mesma conta nas três telas.
const stepDays = { prayer: allDays, reading: allDays, study: Array(7).fill(false), reflection: allDays }
const enabled = { prayer: true, reading: true, study: false, reflection: true }
const minutes = { prayer: 5, reading: 25, study: 10, reflection: 5 }
const rows = computeWeekRows({ stepDays, routineModules: ['prayer', 'reading', 'reflection'], minutes: { ...minutes, reading: 20 }, todayMinutes: { ...minutes, reading: 22 }, nextReading: 6, dailyRoutine: {}, today: from })
check('Seu plano: hoje e a próxima leitura são as de verdade; depois, a média', rows.map(r => r.minutes), [30, 32, 16, 30, 30, 30, 30])
check('Ajustar: a semana usa a média da leitura', [weekMinutes({ enabled, stepDays, minutes }, true, 20)[0], weekFooter({ enabled, stepDays, minutes }, true, null, 'pt', { readingAverage: 20 })], [30, '3 h 30 por semana'])

// Ligações
const app = src('App.jsx')
check('App decide a velocidade antes de dividir a leitura', app.indexOf('setReadingWpm(planWpm)') > 0 && app.indexOf('setReadingWpm(planWpm)') < app.indexOf('() => deriveProgress(planCompletedSet'), true)
check('o interruptor avisa o App', /onLearnedPace\?\.\(next\)/.test(src('screens/ReadingOrganizeScreen.jsx')), true)
check('Seu plano passa a próxima leitura', /nextReading: hasNoPlan/.test(src('screens/SeuPlanoScreen.jsx')), true)
const tr = src('i18n/translations.js')
check('nenhum texto promete "um capítulo por dia"', /[Uu]m capítulo por dia de leitura|[Oo]ne chapter per reading day/.test(tr), false)

// O mesmo nome para a mesma parte da Bíblia em toda tela.
check('os cinco primeiros livros são "Lei" no plano, nas métricas e na aba Bíblia', [BIBLE_BLOCKS[0].name, BIBLE_BLOCKS[0].nameEn, METRICS_BLOCKS[0].name, METRICS_BLOCKS[0].nameEn, blockName(bookInfo('Êxodo').blocoId, 'pt'), blockName(bookInfo('Êxodo').blocoId, 'en')], ['Lei', 'Law', 'Lei', 'Law', 'Lei', 'Law'])

if (failures) { console.error(`\n${failures} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
