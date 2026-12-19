// Testa as opções de "Quanto você lê hoje?" (src/plan/todayOptionsMath.js),
// "Hoje não vou ler" e "Tenho um tempo por dia" (readingGoalMath.js).
// Roda com `node` puro (arquivos sem I/O).
import { todayPassages, todayOptions, weekBars } from '../src/plan/todayOptionsMath.js'
import {
  computeGoal, makeGoal, previewTodayTime, withTodayTime, todaySplitPoints, goalFromDailyMinutes, daysPhrase,
  withGoalStart, goalStartPoints, settleTodayTime, todayOnlyPause, withTodaySkipped, withoutTodaySkipped, pauseOn, todayOverride, isValidGoal, readingDaysUntil, goalDateKey,
} from '../src/plan/readingGoalMath.js'
import { todayReadingMinutes } from '../src/plan/readingTimes.js'
import { buildBookSessions } from '../src/data/dynamicSessions.js'

let failures = 0
function check(label, actual, expected) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`OK  ${label}`)
  else { failures++; console.error(`FALHOU  ${label}\n   esperado ${e}\n   veio     ${a}`) }
}
const ok = (label, cond, extra = '') => check(label + (cond ? '' : ` ${extra}`), !!cond, true)

const TODOS = Array(7).fill(true)
const UTEIS = [true, true, true, true, true, false, false]
const NADA = new Set()
const HOJE = new Date(2026, 11, 15, 10, 30) // terça
const lidos = n => new Set(Array.from({ length: n }, (_, i) => `Gênesis:${i + 1}`))

// ── Os trechos possíveis ──
{
  const { book, first, passages } = todayPassages({ completedSet: lidos(11), todayBook: 'Gênesis' })
  check('começa no primeiro capítulo por ler', [book, first], ['Gênesis', 12])
  ok('cada trecho termina num capítulo diferente, em ordem', passages.every((p, i) => i === 0 || p.chEnd > passages[i - 1].chEnd))
  ok('os minutos só crescem', passages.every((p, i) => i === 0 || p.minutes > passages[i - 1].minutes))
  check('o último trecho vai até o fim do livro', passages[passages.length - 1].chEnd, 50)
  // O tamanho guardado monta exatamente aquele trecho no app.
  for (const p of passages.slice(0, 12)) {
    const doApp = buildBookSessions('Gênesis', p.cap * 100, 1, 12).sessions.find(x => x.type !== 'reflection' && x.chEnd >= 12)
    check(`cap ${p.cap}: o app monta Gênesis 12–${p.chEnd}`, [doApp.chStart, doApp.chEnd], [12, p.chEnd])
    check(`cap ${p.cap}: e o cartão mostra os mesmos ${p.minutes} min`, todayReadingMinutes({ todaySession: doApp, dayEntry: {}, completedSet: lidos(11), fallback: 0 }), p.minutes)
  }
  check('Bíblia toda lida: sem trechos', todayPassages({ completedSet: NADA, books: [] }).passages, [])
}

// ── As opções da folha ──
{
  const { options, split } = todayOptions({ completedSet: lidos(11), todayBook: 'Gênesis', goalChEnd: 18, goalMinutes: 34 })
  check('quatro opções, na ordem', options.map(o => o.id), ['short', 'medium', 'goal', 'long'])
  check('a da meta é o trecho do cartão', [options[2].title, options[2].minutes], ['Gênesis 12–18', 34])
  ok('curta < média < meta < longa', options.every((o, i) => i === 0 || o.minutes > options[i - 1].minutes))
  check('todas começam onde a pessoa está', split, { book: 'Gênesis', chapter: 12 })
  ok('os títulos começam no capítulo 12', options.every(o => o.title.startsWith('Gênesis 12')))
  // A prévia de cada opção diz o mesmo tempo que a opção.
  const goal = makeGoal({ preset: 'm6', days: 183, from: HOJE })
  for (const o of options) {
    const previa = previewTodayTime({ goal, todayMinutes: o.cap, weeklyDays: TODOS, completedSet: lidos(11), todayBook: 'Gênesis', split, from: HOJE })
    check(`${o.id}: a prévia lê os mesmos ${o.minutes} min`, previa.todayReads, o.minutes)
    const salvo = withTodayTime(goal, { minutes: o.cap, restore: 49, others: previa.minutes, split, from: HOJE })
    check(`${o.id}: a troca guarda onde o trecho começa`, todaySplitPoints(salvo, HOJE), { Gênesis: 12 })
  }
  check('em inglês', todayOptions({ completedSet: lidos(11), todayBook: 'Gênesis', goalChEnd: 18, lang: 'en' }).options[2].title, 'Genesis 12–18')
  // Meta de um capítulo: não há curta nem média.
  check('meta de um capítulo: só a da meta e a longa', todayOptions({ completedSet: NADA, todayBook: 'Gênesis', goalChEnd: 1 }).options.map(o => o.id), ['goal', 'long'])
  // Livro de um capítulo: só a da meta (um trecho não junta dois livros).
  check('livro de um capítulo: só a da meta', todayOptions({ completedSet: NADA, todayBook: 'Obadias', goalChEnd: 1 }).options.map(o => o.id), ['goal'])
  // Último trecho do livro: não há longa.
  check('último trecho do livro: sem longa', todayOptions({ completedSet: lidos(47), todayBook: 'Gênesis', goalChEnd: 50 }).options.map(o => o.id).includes('long'), false)
  // Meta apontando para um capítulo que não é fim de trecho: a mais perto do tempo.
  ok('meta fora dos trechos: ainda há "a da meta"', todayOptions({ completedSet: lidos(11), todayBook: 'Gênesis', goalChEnd: 999, goalMinutes: 30 }).options.some(o => o.id === 'goal'))
}

// ── O desenho da semana ──
{
  const bars = weekBars({ today: 21, others: 38, weeklyDays: UTEIS, from: HOJE })
  check('sete dias, hoje primeiro', [bars.length, bars[0].isToday, bars[0].minutes], [7, true, 21])
  check('sábado e domingo ficam vazios', bars.filter(b => b.minutes === 0).map(b => b.weekdayIdx), [5, 6])
  check('a barra mais alta é a dos outros dias', bars[1].height, 1)
  ok('a de hoje é menor', bars[0].height < 1)
  check('hoje sem leitura: barra vazia', weekBars({ today: 0, others: 38, weeklyDays: TODOS, from: HOJE })[0].minutes, 0)
  check('dia em pausa fica vazio', weekBars({ today: 20, others: 38, weeklyDays: TODOS, isPaused: d => d.getDate() === 17, from: HOJE })[2].minutes, 0)
}

// ── "Hoje não vou ler" ──
{
  const goal = withTodayTime(makeGoal({ preset: 'y1', days: 365, from: HOJE, pauses: [{ startKey: '2027-01-10', endKey: '2027-01-20' }] }), { minutes: 10, restore: 24, from: HOJE })
  const pulado = withTodaySkipped(goal, HOJE)
  ok('hoje vira uma pausa de um dia', !!todayOnlyPause(pulado, HOJE))
  check('a troca de hoje sai', todayOverride(pulado, HOJE), null)
  check('as férias continuam', pulado.pauses.length, 2)
  check('a data da meta não muda', pulado.endKey, goal.endKey)
  ok('continua uma meta válida', isValidGoal(pulado))
  const antes = computeGoal({ days: 365, weeklyDays: TODOS, completedSet: NADA, from: HOJE, pauses: goal.pauses })
  const depois = computeGoal({ days: 365, weeklyDays: TODOS, completedSet: NADA, from: HOJE, pauses: pulado.pauses })
  check('um dia de leitura a menos', depois.readingDays, antes.readingDays - 1)
  ok('os outros dias não ficam menores', depois.minutes >= antes.minutes)
  const desfeito = withoutTodaySkipped(pulado, HOJE)
  check('desfazer tira só a pausa de hoje', desfeito.pauses, [{ startKey: '2027-01-10', endKey: '2027-01-20' }])
  check('desfazer sem outras pausas não deixa lista vazia', 'pauses' in withoutTodaySkipped(withTodaySkipped(makeGoal({ preset: 'y1', days: 365, from: HOJE }), HOJE), HOJE), false)
  check('amanhã a pausa de hoje não vale', pauseOn(pulado.pauses, new Date(2026, 11, 16)), null)
  // Férias que começam AMANHÃ: a pausa de hoje emenda nelas, e mesmo assim
  // "hoje" continua reconhecido e pode ser desfeito sem apagar as férias.
  const comFerias = makeGoal({ preset: 'y1', days: 365, from: HOJE, pauses: [{ startKey: '2026-12-16', endKey: '2026-12-30' }] })
  const puladoFerias = withTodaySkipped(comFerias, HOJE)
  check('a pausa de hoje emenda nas férias de amanhã', puladoFerias.pauses, [{ startKey: '2026-12-15', endKey: '2026-12-30' }])
  ok('e ainda é reconhecida como "hoje não vou ler"', !!todayOnlyPause(puladoFerias, HOJE))
  check('desfazer devolve só as férias', withoutTodaySkipped(puladoFerias, HOJE).pauses, [{ startKey: '2026-12-16', endKey: '2026-12-30' }])
  check('desfazer tira a marca', 'skip' in withoutTodaySkipped(puladoFerias, HOJE), false)
  check('no dia seguinte são só férias', todayOnlyPause(puladoFerias, new Date(2026, 11, 16)), null)
  // Férias que começam hoje não são "hoje não vou ler".
  check('férias não contam como pular hoje', todayOnlyPause(makeGoal({ preset: 'y1', days: 365, from: HOJE, pauses: [{ startKey: '2026-12-15', endKey: '2026-12-20' }] }), HOJE), null)
}

// ── "Tenho um tempo por dia" ──
for (const [min, semana] of [[10, TODOS], [20, UTEIS], [30, TODOS], [60, UTEIS]]) {
  const g = goalFromDailyMinutes({ minutes: min, weeklyDays: semana, completedSet: NADA, from: HOJE })
  check(`${min} min por dia: dá uma data`, g.status, 'ok')
  ok(`${min} min por dia: a média fica perto do pedido`, Math.abs(g.averageMinutes - min) <= 2, `${g.averageMinutes}`)
  // Daí em diante é uma meta como as outras: a conta fecha na mesma data.
  const meta = computeGoal({ days: g.days, weeklyDays: semana, completedSet: NADA, from: HOJE })
  check(`${min} min por dia: a meta com esse prazo fecha`, [meta.status, meta.endKey], ['ok', g.endKey])
  ok(`${min} min por dia: e pede perto dos mesmos minutos`, Math.abs(meta.averageMinutes - min) <= 3, `${meta.averageMinutes}`)
  ok(`${min} min por dia: o último dia é dia de leitura`, semana[(g.end.getDay() + 6) % 7])
}
{
  const a = goalFromDailyMinutes({ minutes: 20, weeklyDays: TODOS, completedSet: NADA, from: HOJE })
  const b = goalFromDailyMinutes({ minutes: 40, weeklyDays: TODOS, completedSet: NADA, from: HOJE })
  const c = goalFromDailyMinutes({ minutes: 20, weeklyDays: UTEIS, completedSet: NADA, from: HOJE })
  ok('mais minutos por dia termina antes', b.days < a.days)
  ok('menos dias por semana termina depois', c.days > a.days)
  const comPausa = goalFromDailyMinutes({ minutes: 20, weeklyDays: TODOS, completedSet: NADA, from: HOJE, pauses: [{ startKey: '2027-01-01', endKey: '2027-01-10' }] })
  check('uma pausa de 10 dias empurra a data 10 dias', comPausa.days, a.days + 10)
  check('os dias de leitura até a data são os mesmos', readingDaysUntil(comPausa.end, TODOS, HOJE, [{ startKey: '2027-01-01', endKey: '2027-01-10' }]), readingDaysUntil(a.end, TODOS, HOJE))
  check('sem dia marcado', goalFromDailyMinutes({ minutes: 20, weeklyDays: Array(7).fill(false), completedSet: NADA }).status, 'noDays')
  check('sem nada para ler', goalFromDailyMinutes({ minutes: 20, weeklyDays: TODOS, completedSet: NADA, books: [] }).status, 'done')
  const salvo = makeGoal({ preset: 'time', days: a.days, perDay: 20, from: HOJE })
  check('a meta guarda os minutos escolhidos', [salvo.preset, salvo.perDay, salvo.endKey], ['time', 20, goalDateKey(a.end)])
  check('mexer nos dias mantém os minutos', makeGoal({ keep: salvo, from: HOJE }).perDay, 20)
  check('meta por data não guarda minutos', 'perDay' in makeGoal({ preset: 'y1', days: 365, perDay: 20, from: HOJE }), false)
}
// ── Onde a meta foi salva (a primeira leitura começa onde a pessoa está) ──
{
  const meta = withGoalStart(makeGoal({ preset: 'time', days: 150, perDay: 45, from: HOJE }), { book: 'Gênesis', chapter: 12 })
  check('a meta guarda onde a leitura estava', goalStartPoints(meta, HOJE), { Gênesis: 12 })
  ok('continua uma meta válida', isValidGoal(meta))
  // Com o corte, o primeiro trecho começa no 12 e tem o tamanho de um dia.
  const s = buildBookSessions('Gênesis', 62 * 100, 1, 12).sessions.find(x => x.type !== 'reflection' && x.chEnd >= 12)
  check('o primeiro trecho começa no capítulo 12', s.chStart, 12)
  ok('e não é um resto de poucos minutos', s.chEnd > 12)
  check('no começo do livro não precisa de corte', goalStartPoints(withGoalStart(meta, { book: 'Êxodo', chapter: 1 }), HOJE), null)
  check('salvar de novo troca o ponto', goalStartPoints(withGoalStart(meta, { book: 'Gênesis', chapter: 20 }), HOJE), { Gênesis: 20 })
  check('"mudar só hoje" não apaga o ponto', goalStartPoints(withTodayTime(meta, { minutes: 20, restore: 62, from: HOJE }), HOJE), { Gênesis: 12 })
  check('"hoje não vou ler" também não', goalStartPoints(withoutTodaySkipped(withTodaySkipped(meta, HOJE), HOJE), HOJE), { Gênesis: 12 })
  check('meta vencida: o ponto deixa de valer', goalStartPoints(meta, new Date(2028, 0, 1)), null)
  check('sem meta', goalStartPoints(null), null)
}
check('frase dos dias: todos', daysPhrase(TODOS), 'todos os dias')
check('frase dos dias: segunda a sexta', daysPhrase(UTEIS), 'de segunda a sexta')
check('frase dos dias: três', daysPhrase([true, false, true, false, true, false, false]), '3 dias por semana')
check('frase dos dias: nenhum', daysPhrase(Array(7).fill(false)), 'nenhum dia')
check('frase dos dias em inglês', daysPhrase(UTEIS, 'en'), 'Monday to Friday')

if (failures) { console.error(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes das opções de hoje passaram.')
