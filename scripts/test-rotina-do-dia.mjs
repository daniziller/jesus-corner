// A rotina do dia de ponta a ponta (varredura de 29/12): os passos de hoje, o
// que vem depois da leitura, capítulo já lido no meio do caminho, leitura que
// passa da meia-noite, mãos-livres (o que começa desligado e o tempo que
// tocou), o tempo do estudo e a releitura da conta ao voltar ao app.
import { readFileSync } from 'node:fs'
import { dayStepsFor, afterReadingPath, historyBackToReading } from '../src/passos/passosDoDiaMath.js'
import { daySeconds, dayRows } from '../src/passos/diaConcluidoMath.js'
import { buildBookSessions } from '../src/data/dynamicSessions.js'
import { remainingReading } from '../src/plan/readingGoalMath.js'
import { passageMinutes, todayPassage, unreadPassageTitle, todayReadingMinutes } from '../src/plan/readingTimes.js'
import { closesReadingDay, nextPlanEntry, alreadyReadChapters, chapterPlace, stopOptions } from '../src/plan/dayReadingMath.js'
import { handsFreePrefs, handsFreeChoices, handsFreeOffToday, createPlayedClock } from '../src/audio/onTheGoMath.js'
import { awayLongEnough, canRefreshAccount, createWriteTracker, AWAY_MS } from '../src/backend/refreshMath.js'
import { BIBLE_BLOCKS } from '../src/data/bibleBlocks.js'
import { getChapterWords } from '../src/data/chapterWordCounts.js'
import { STRINGS } from '../src/i18n/translations.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) falhas++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${label}${ok ? '' : `\n   esperado: ${JSON.stringify(expected)}\n   veio:     ${JSON.stringify(actual)}`}`)
}
const ler = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const app = ler('src/App.jsx')
const caps = (book, a, b) => Array.from({ length: b - a + 1 }, (_, i) => `${book}:${a + i}`)

// ── Passos de hoje ──
const TODOS = ['prayer', 'reading', 'study', 'reflection']
check('Premium: os passos marcados para hoje', dayStepsFor({ scheduled: TODOS, hasPremium: true }), TODOS)
check('grátis: só a leitura, nunca a Oração', dayStepsFor({ scheduled: TODOS, hasPremium: false }), ['reading'])
check('grátis: a Reflexão entra quando a pessoa a abre, ou já fez', [dayStepsFor({ scheduled: TODOS, hasPremium: false, reflectionOpen: true }), dayStepsFor({ scheduled: TODOS, hasPremium: false, todayRoutine: { reflection: true } })], [['reading', 'reflection'], ['reading', 'reflection']])

// ── Depois da leitura ──
const lida = { reading: true }
check('o próximo é a Reflexão, e há uma saída sem escrever', afterReadingPath({ steps: TODOS.filter(s => s !== 'study'), todayRoutine: { ...lida, prayer: true } }), { primary: 'reflection', secondary: 'home' })
check('estudo hoje: ele vem primeiro', afterReadingPath({ steps: TODOS, todayRoutine: lida }).primary, 'study')
check('falta a Oração: vai para ela', afterReadingPath({ steps: ['prayer', 'reading'], todayRoutine: lida }), { primary: 'prayer', secondary: 'reflection' })
check('nada por fazer: terminar o dia, com a Reflexão como convite', afterReadingPath({ steps: ['reading'], todayRoutine: lida }), { primary: 'finish', secondary: 'reflection' })
check('tudo feito, Reflexão inclusive', afterReadingPath({ steps: ['reading', 'reflection'], todayRoutine: { reading: true, reflection: true } }), { primary: 'finish', secondary: null })
check('grátis: refletir ou terminar o dia, nunca a Oração', afterReadingPath({ steps: ['reading'], todayRoutine: lida, hasPremium: false }), { primary: 'reflection', secondary: 'finish' })
check('a leitura de hoje segue por fazer: a saída é o Hoje', afterReadingPath({ steps: TODOS, todayRoutine: {} }), { primary: 'reflection', secondary: 'home' })
check('voltar à leitura não empilha', [historyBackToReading(['home', 'journey', 'readingSummary'], 'journey'), historyBackToReading(['home', 'readingSummary'], 'journey'), historyBackToReading([], 'journey')], [['home'], ['home'], []])

// ── Capítulo já lido no meio ──
const ex2 = new Set(['Êxodo:2'])
const mista = buildBookSessions('Êxodo', 1500, 1, null, ex2).sessions[0]
check('a leitura do dia passa por cima do capítulo já lido', [mista.chStart, mista.title, mista.chapters], [1, 'Êxodo 1, 3', [1, 3]])
check('as palavras são só as do que falta', mista.words, getChapterWords('Êxodo')[0] + getChapterWords('Êxodo')[2])
check('os minutos e o título saem do que falta', [passageMinutes(mista) > 0, unreadPassageTitle(mista, ex2, 'pt'), unreadPassageTitle(mista, ex2, 'en')], [true, 'Êxodo 1, 3', 'Exodus 1, 3'])
check('trecho de hoje com o salto: em pedaços; sem salto, inteiro', [todayPassage(mista, ex2).runs, todayPassage(mista, new Set(['Êxodo:1', 'Êxodo:2'])).runs ?? null], [[[1, 1], [3, 3]], null])
check('quatro capítulos lidos seguidos já separam as leituras', buildBookSessions('Êxodo', 99999, 1, null, new Set(caps('Êxodo', 3, 6))).sessions.filter(s => !s.type).map(s => [s.chStart, s.chEnd]), [[1, 2], [3, 6], [7, 40]])
const trecho = { book: 'Êxodo', chStart: 1, chEnd: 4 }
const velhos = alreadyReadChapters(trecho, new Set(caps('Êxodo', 1, 2)), ['Êxodo:1'])
check('dentro da leitura: conta, anterior e próximo sem o já lido', [velhos, chapterPlace(trecho, 1, velhos), chapterPlace(trecho, 3, velhos), chapterPlace(trecho, 2)], [[2], { n: 1, total: 3, prev: null, next: 3 }, { n: 2, total: 3, prev: 1, next: 4 }, { n: 2, total: 4, prev: 1, next: 3 }])
check('trecho todo já lido é releitura: nada é pulado', alreadyReadChapters(trecho, new Set(caps('Êxodo', 1, 4))), [])
check('parar no capítulo 1 não vira "até o 2" por causa do já lido', stopOptions(trecho, 1, new Set(['Êxodo:1', 'Êxodo:2']), ['Êxodo:1']).through, 1)

// A projeção (e a data de término) com capítulos soltos já lidos: mais
// minutos por dia nunca pedem mais dias, e o que falta é contado uma vez só.
const livros = BIBLE_BLOCKS.flatMap(b => b.books)
let semente = 7
const sorteio = () => (semente = (semente * 16807) % 2147483647) / 2147483647
let foraDeOrdem = 0
let contaErrada = 0
let divisaoErrada = 0
for (const parte of [0.03, 0.1, 0.3, 0.6, 0.9, 0.98]) {
  const set = new Set()
  let faltam = 0
  let palavras = 0
  for (const b of livros) getChapterWords(b).forEach((w, i) => { if (sorteio() < parte) set.add(`${b}:${i + 1}`); else { faltam++; palavras += w } })
  let antes = Infinity
  for (const minutes of [3, 5, 10, 15, 20, 30, 45, 60, 120]) {
    const r = remainingReading({ minutes, completedSet: set })
    if (r.sessions > antes) foraDeOrdem++
    antes = r.sessions
    if (r.chapters !== faltam || r.words !== palavras) contaErrada++
  }
  for (const b of livros) {
    let proximo = 1
    for (const s of buildBookSessions(b, 3000, 1, null, set).sessions.filter(x => !x.type)) {
      const lido = c => set.has(`${b}:${c}`)
      if (s.chStart !== proximo || lido(s.chStart) !== lido(s.chEnd)) divisaoErrada++
      proximo = s.chEnd + 1
    }
    if (proximo !== getChapterWords(b).length + 1) divisaoErrada++
  }
}
check('mais minutos por dia nunca dão mais leituras', foraDeOrdem, 0)
check('os capítulos e as palavras que faltam batem', contaErrada, 0)
check('nenhum capítulo se perde, se repete ou fica na ponta já lido', divisaoErrada, 0)

// ── Continuar lendo ──
const fila = [{ session: { id: 1, book: 'Êxodo', chStart: 1, chEnd: 3, status: 'done' } }, { session: { id: 2, book: 'Êxodo', chStart: 4, chEnd: 7, status: 'pending' } }, { session: { id: 3, book: 'Êxodo', chStart: 8, chEnd: 9, status: 'pending' } }]
const seguinte = p => { const e = nextPlanEntry(fila, p); return e ? [e.session.chStart, e.session.chEnd] : null }
check('continua depois do que foi lido, mesmo com a divisão mudada', [seguinte({ book: 'Êxodo', chStart: 1, chEnd: 3 }), seguinte({ book: 'Êxodo', chStart: 4, chEnd: 5 }), seguinte({ book: 'Êxodo', chStart: 8, chEnd: 9 })], [[4, 7], [6, 7], null])

// ── Meia-noite ──
const vira = extra => closesReadingDay({ complete: false, inToday: true, today: '2026-12-30', ...extra })
check('começou ontem e terminou hoje: conta hoje', vira({ openedOn: '2026-12-29' }), true)
check('um pedaço da leitura de hoje, aberto hoje, não fecha o dia', vira({ openedOn: '2026-12-30' }), false)
check('texto de fora da leitura de hoje não fecha', vira({ openedOn: '2026-12-29', inToday: false }), false)
check('"Terminar por aqui" fecha', vira({ stop: true }), true)
check('o mãos-livres também diz o dia em que começou', /openedOn: qIdx \+ 1 >= readingQueue\.length \? startedRef\.current\?\.day : null/.test(ler('src/screens/HandsFreeScreen.jsx')) && /finishReadingFromHandsFree\(passage = null, \{ openedOn = null \} = \{\}\)/.test(app), true)

// ── Minutos da leitura feita: tudo o que foi lido hoje ──
const doisCaps = todayReadingMinutes({ dayEntry: { reading: true, readingMinutes: 1, planRead: ['Êxodo:1', 'Êxodo:3'] } })
check('leitura feita: os minutos do que foi lido hoje; sem registro, os guardados', [doisCaps, todayReadingMinutes({ dayEntry: { reading: true, readingMinutes: 9 } })], [passageMinutes(mista), 9])

// ── Mãos-livres: o que começa desligado ──
const hoje = { routineModules: TODOS, todaysSteps: ['reading', 'prayer'] }
check('oração feita, reflexão fora do dia, oração por fazer', [handsFreeOffToday('prayer', { ...hoje, todayRoutine: { prayer: true } }), handsFreeOffToday('reflection', hoje), handsFreeOffToday('prayer', hoje)], ['done', 'rest', null])
check('dias ainda carregando, ou passo fora do plano: nada a dizer', [handsFreeOffToday('reflection', { ...hoje, ready: false }), handsFreeOffToday('reflection', { ...hoje, routineModules: ['reading'] })], [null, null])
const plano = { enabled: { prayer: true, reading: true, reflection: true }, minutes: { prayer: 12, reflection: 9 } }
check('minutos do formato antigo não valem: seguem o plano', handsFreeChoices({ enabled: { prayer: false }, minutes: { prayer: 30, reflection: 30 } }, plano), { enabled: { prayer: false, reading: true, reflection: true }, minutes: { prayer: 12, reflection: 9 } })
check('só o minuto mudado à mão fica guardado', handsFreeChoices(handsFreePrefs({ v: 2, minutes: { prayer: 20 } }), plano).minutes, { prayer: 20, reflection: 9 })

// ── Mãos-livres: o tempo que tocou ──
const s = n => n * 1000
const relogio = createPlayedClock()
relogio.start('prayer', 0)
relogio.tick(s(30)); relogio.pause(s(40)); relogio.tick(s(400)); relogio.resume(s(500)); relogio.tick(s(510))
check('pausado não conta', relogio.take(s(520)), { step: 'prayer', seconds: 60 })
check('o que já foi registrado não conta de novo', relogio.take(s(900)), { step: null, seconds: 0 })
relogio.start('reading', 0)
relogio.tick(s(60))
check('leitura em lotes: cada pedaço uma vez', [relogio.take(s(60), { keepGoing: true }).seconds, relogio.take(s(75)).seconds], [60, 15])
relogio.start('reflection', 0)
check('aparelho dormindo por uma hora não vira uma hora', relogio.take(s(3600)).seconds, 90)

// ── O tempo do estudo no Dia concluído ──
check('o dia soma os quatro passos', [daySeconds({ prayer: 60, reading: 120, study: 300, reflection: 30 }), daySeconds({ reading: 120 }), daySeconds(null)], [510, 120, 0])
check('o dia do estudo avisa o App nas três saídas', (ler('src/screens/StudyDayScreen.jsx').match(/onStudyTime\?\.\(/g) || []).length, 3)
check('a imagem para compartilhar também traz o estudo', /\['study', L\.study\]/.test(ler('src/routine/dayCompleteImage.js')), true)

// ── Voltar ao app ──
check('só depois de alguns minutos fora', [awayLongEnough(null, 1e9), awayLongEnough(0, AWAY_MS - 1), awayLongEnough(0, AWAY_MS)], [false, false, true])
check('só nas telas de início', ['home', 'routine', 'journey', 'reflection', 'handsFree', 'adjustPlan', 'themePlan', 'physicalReading'].map(tab => canRefreshAccount({ tab })), [true, true, true, false, false, false, false, false])
check('nunca no meio de algo', [canRefreshAccount({ tab: 'journey', inBibleText: true }), canRefreshAccount({ tab: 'home', guided: true }), canRefreshAccount({ tab: 'home', timerRunning: true })], [false, false, false])
const gravacoes = createWriteTracker()
check('sem gravação: pode ler', gravacoes.seen(), 0)
let terminar
gravacoes.track(new Promise(r => { terminar = r }))
check('gravando: espera', gravacoes.seen(), null)
terminar()
await new Promise(r => setTimeout(r))
check('gravou: pode, e o número mudou', gravacoes.seen(), 1)
await gravacoes.track(Promise.reject(new Error('sem rede'))).catch(() => {})
check('uma gravação falhou: não lê por cima dela', gravacoes.seen(), null)

// ── Ligações ──
check('"Ler agora" abre a leitura de hoje, no Hoje e no Meu plano grátis', [(app.match(/onReadToday=\{continueToday\}/g) || []).length, ...['HomeScreen', 'MeuPlanoGratisScreen'].map(f => /onReadToday\?\.\(\)/.test(ler(`src/screens/${f}.jsx`)))], [2, true, true])
check('leitores por tema, cronológico e de grupo recebem o mesmo da leitura de sempre', ['ThemePlanScreen', 'ChronologicalPlanScreen', 'GroupPlanReaderScreen'].map(f => ['stepMinutes', 'onOpenGroupRoom', 'onApplicationChanged'].every(p => ler(`src/screens/${f}.jsx`).includes(`${p}={${p}}`) && new RegExp(`<${f}[^\\n]*\\b${p}=`).test(app))), [true, true, true])
check('a seta deles volta para onde a pessoa estava, fora do modo guiado', [/function leaveReader\(\) \{\s*exitGuidedRoutine\(\)\s*goBack\(\)/.test(app), (app.match(/onExitReading=\{leaveReader\}|onBack=\{leaveReader\}/g) || []).length], [true, 3])
check('a bênção diz o tempo que a oração durou', [/onPrayerCompleted\?\.\(elapsed\)/.test(ler('src/screens/PrayerScreen.jsx')), /prayerSeconds=\{lastPrayerSeconds\}/.test(app)], [true, true])
const chaves = { readingSummary: ['pageTitleDone', 'goToPrayerBtn', 'writeReflectionBtn', 'finishDayBtn', 'laterBtn', 'backHomeBtn'], handsFree: ['stepOffDone', 'stepOffRest', 'seeMyDay'], blessing: ['doneTagNoTime'] }
check('textos novos nos dois idiomas', ['pt', 'en'].flatMap(l => Object.entries(chaves).flatMap(([ns, ks]) => ks.filter(k => !STRINGS[l][ns][k]).map(k => `${l}.${ns}.${k}`))), [])
check('Dia concluído: o estudo com tempo mostra os minutos', dayRows({ steps: ['study'], seconds: { study: 480 } }).map(x => x.minutes), ['8 min'])

console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo')
process.exit(falhas ? 1 : 0)
