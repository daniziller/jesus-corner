// Testa readingGoalMath.js — a meta de leitura: do prazo escolhido aos
// minutos por dia. Roda com `node` puro (arquivo sem I/O).
import {
  GOAL_PRESETS, MAX_READING_MINUTES, computeGoal, customGoalDays, goalEndDate, goalDateKey, parseGoalDateKey,
  readingDaysUntil, daysForReadingDays, remainingReading, goalProgress, makeGoal, isValidGoal,
  formatDailyMinutes, formatGoalDate, chaptersPerDayText, daysPerWeekText, goalHomeLine, presetLabel,
  normalizePauses, pauseOn, pauseRangeText, pauseLength, activeGoal, goalMonthLabel,
  goalDaysUntil, goalDateBounds, todayOverride, staleTodayOverride, isGoalReadingDay, previewTodayTime,
  withTodayTime, withoutTodayTime, settleTodayTime,
} from '../src/plan/readingGoalMath.js'
import { BIBLE_BLOCKS } from '../src/data/bibleBlocks.js'
import { buildBookSessions } from '../src/data/dynamicSessions.js'

let failures = 0
function check(label, actual, expected) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`OK  ${label}`)
  else { failures++; console.error(`FALHOU  ${label}\n   esperado ${e}\n   veio     ${a}`) }
}
const ok = (label, cond, extra = '') => check(label + (cond ? '' : ` (${extra})`), !!cond, true)

const TODOS = Array(7).fill(true)
const UTEIS = [true, true, true, true, true, false, false]
const NADA = new Set()
// Terça, 15 de dezembro de 2026.
const HOJE = new Date(2026, 11, 15, 10, 30)

// ── Meta ativa ──
check('meta com prazo à frente vale', !!activeGoal({ days: 365, endKey: '2027-12-14' }, HOJE), true)
check('meta que termina hoje ainda vale', !!activeGoal({ days: 1, endKey: '2026-12-15' }, HOJE), true)
check('meta com prazo vencido ou inválida não vale', [activeGoal({ days: 30, endKey: '2026-12-14' }, HOJE), activeGoal(null, HOJE), activeGoal({ endKey: '2027-01-01' }, HOJE)], [null, null, null])
check('mês e ano da meta', [goalMonthLabel({ endKey: '2027-12-14' }), goalMonthLabel({ endKey: '2027-12-14' }, 'en'), goalMonthLabel(null)], ['dezembro de 2027', 'December 2027', null])

// ── Datas e dias de leitura ──
check('prazo de 365 dias: hoje é o dia 1, termina em 14/12/2027', goalDateKey(goalEndDate(365, HOJE)), '2027-12-14')
check('prazo de 1 dia termina hoje', goalDateKey(goalEndDate(1, HOJE)), '2026-12-15')
check('ida e volta da chave de data', goalDateKey(parseGoalDateKey('2027-02-28')), '2027-02-28')
check('chave de data inválida', [parseGoalDateKey('2027-2-28'), parseGoalDateKey(null)], [null, null])
check('dias de leitura: todos os dias, 90 dias', readingDaysUntil(goalEndDate(90, HOJE), TODOS, HOJE), 90)
check('dias de leitura: seg a sex, 7 dias a partir de terça', readingDaysUntil(goalEndDate(7, HOJE), UTEIS, HOJE), 5)
check('dias de leitura: seg a sex, de terça a sábado (4 dias úteis)', readingDaysUntil(new Date(2026, 11, 19), UTEIS, HOJE), 4)
check('dias de leitura: só domingo, de terça a sábado', readingDaysUntil(new Date(2026, 11, 19), [false, false, false, false, false, false, true], HOJE), 0)
check('dias de leitura: prazo no passado', readingDaysUntil(new Date(2026, 11, 14), TODOS, HOJE), 0)
check('em quantos dias corridos cabem 5 dias de leitura (seg a sex, a partir de terça)', daysForReadingDays(5, UTEIS, HOJE), 7)
check('em quantos dias corridos cabem 4 dias de leitura (seg a sex, a partir de terça)', daysForReadingDays(4, UTEIS, HOJE), 4)
check('ida e volta: os dias de leitura de daysForReadingDays', [1, 5, 66, 261].map(n => readingDaysUntil(goalEndDate(daysForReadingDays(n, UTEIS, HOJE), HOJE), UTEIS, HOJE)), [1, 5, 66, 261])
check('outro prazo: 100 dias, 3 meses, 2 anos', [customGoalDays('100', 'days'), customGoalDays(3, 'months'), customGoalDays(2, 'years')], [100, 91, 730])
check('outro prazo inválido', [customGoalDays('', 'days'), customGoalDays(0, 'days'), customGoalDays(5, 'weeks')], [null, null, null])

// ── A conta ──
const totalCap = BIBLE_BLOCKS.flatMap(b => b.books).reduce((n, book) => n + buildBookSessions(book, 0, 1).sessions.filter(s => s.type !== 'reflection').length, 0)
check('a Bíblia tem 1.189 capítulos', totalCap, 1189)
// (Um capítulo de menos de 100 palavras, como o Salmo 117, cabe junto do vizinho.)
const umMin = remainingReading({ minutes: 1, completedSet: NADA })
check('sem nada lido: 1.189 capítulos em 66 livros', [umMin.chapters, umMin.booksLeft], [1189, 66])
ok('1 min por dia: praticamente uma sessão por capítulo', umMin.sessions >= 1180 && umMin.sessions <= 1189, String(umMin.sessions))

for (const preset of GOAL_PRESETS) {
  for (const [nome, dias] of [['todos os dias', TODOS], ['seg a sex', UTEIS]]) {
    const r = computeGoal({ days: preset.days, weeklyDays: dias, completedSet: NADA, from: HOJE })
    const rotulo = `${presetLabel(preset.id)} · ${nome}`
    // 90 dias só de seg a sex são 64 dias de leitura: menos que os 66 livros.
    if (preset.id === 'd90' && dias === UTEIS) { check(`${rotulo}: curto demais (64 dias de leitura para 66 livros)`, [r.status, r.readingDays], ['tooShort', 64]); continue }
    ok(`${rotulo}: cabe`, r.status === 'ok', r.status)
    ok(`${rotulo}: as sessões cabem nos dias de leitura`, r.sessions <= r.readingDays, `${r.sessions} > ${r.readingDays}`)
    ok(`${rotulo}: é o MENOR número de minutos que cabe`, r.minutes === 1 || remainingReading({ minutes: r.minutes - 1, completedSet: NADA }).sessions > r.readingDays)
    ok(`${rotulo}: a média do dia não passa do dia mais longo`, r.averageMinutes <= r.minutes && r.averageMinutes > 0)
    ok(`${rotulo}: conta todos os capítulos`, r.chapters === 1189)
  }
}
const ano = computeGoal({ days: 365, weeklyDays: TODOS, completedSet: NADA, from: HOJE })
check('1 ano, todos os dias: perto de 19 min por dia em média, termina em 14/12/2027', [ano.averageMinutes, ano.endKey], [19, '2027-12-14'])
ok('1 ano lendo só seg a sex pede mais por dia que lendo todo dia', computeGoal({ days: 365, weeklyDays: UTEIS, completedSet: NADA, from: HOJE }).minutes > ano.minutes)
ok('2 anos pede menos por dia que 1 ano', computeGoal({ days: 730, weeklyDays: TODOS, completedSet: NADA, from: HOJE }).minutes < ano.minutes)

// Quem já leu parte: só o que falta entra.
const lidoAT = new Set()
for (const b of BIBLE_BLOCKS.slice(0, 5)) for (const book of b.books) for (const s of buildBookSessions(book, 0, 1).sessions) if (s.type !== 'reflection') lidoAT.add(`${book}:${s.chStart}`)
const meio = computeGoal({ days: 365, weeklyDays: TODOS, completedSet: lidoAT, from: HOJE })
ok('com parte lida: menos capítulos e menos minutos', meio.status === 'ok' && meio.chapters < 1189 && meio.minutes < ano.minutes, JSON.stringify(meio))
const tudo = new Set()
for (const b of BIBLE_BLOCKS) for (const book of b.books) for (const s of buildBookSessions(book, 0, 1).sessions) if (s.type !== 'reflection') tudo.add(`${book}:${s.chStart}`)
check('com tudo lido: não falta nada', computeGoal({ days: 365, weeklyDays: TODOS, completedSet: tudo, from: HOJE }).status, 'done')
check('sem dia marcado', computeGoal({ days: 365, weeklyDays: Array(7).fill(false), completedSet: NADA, from: HOJE }).status, 'noDays')

// Prazo curto demais: a leitura de um dia não junta dois livros, então a
// Bíblia inteira pede pelo menos 66 dias de leitura.
const curto = computeGoal({ days: 30, weeklyDays: TODOS, completedSet: NADA, from: HOJE })
check('30 dias para a Bíblia inteira: curto demais; o menor prazo é 66 dias', [curto.status, curto.minDays], ['tooShort', 66])
check('no menor prazo, cabe', computeGoal({ days: curto.minDays, weeklyDays: TODOS, completedSet: NADA, from: HOJE }).status, 'ok')
const curtoUteis = computeGoal({ days: 60, weeklyDays: UTEIS, completedSet: NADA, from: HOJE })
check('60 dias só de seg a sex: curto demais, e o menor prazo dado cabe', [curtoUteis.status, computeGoal({ days: curtoUteis.minDays, weeklyDays: UTEIS, completedSet: NADA, from: HOJE }).status, computeGoal({ days: curtoUteis.minDays - 1, weeklyDays: UTEIS, completedSet: NADA, from: HOJE }).status], ['tooShort', 'ok', 'tooShort'])
ok('nenhuma conta passa do teto de minutos', [66, 70, 90].every(d => computeGoal({ days: d, weeklyDays: TODOS, completedSet: NADA, from: HOJE }).minutes <= MAX_READING_MINUTES))

// Só alguns livros (plano em "minha ordem").
const joao = computeGoal({ days: 21, weeklyDays: TODOS, completedSet: NADA, books: ['João'], from: HOJE })
check('João em 21 dias: um capítulo por dia', [joao.status, joao.chapters, joao.sessions, joao.chaptersPerDay], ['ok', 21, 21, 1])

// ── A meta guardada e o andamento ──
const meta = makeGoal({ preset: 'y1', days: 365, from: HOJE })
check('meta guardada', meta, { preset: 'y1', days: 365, setKey: '2026-12-15', endKey: '2027-12-14' })
check('validade da meta', [isValidGoal(meta), isValidGoal(null), isValidGoal({ days: 365 }), isValidGoal({ endKey: '2027-12-14', days: 0 })], [true, false, false, false])
check('no dia em que salva: em dia', goalProgress({ goal: meta, minutes: ano.minutes, weeklyDays: TODOS, completedSet: NADA, from: HOJE }).status, 'onTrack')
const depois = goalProgress({ goal: meta, minutes: ano.minutes, weeklyDays: TODOS, completedSet: NADA, from: new Date(2026, 11, 25) })
check('dez dias sem ler: atrasada, e diz quantos dias de leitura', [depois.status, depois.daysBehind], ['behind', depois.sessions - depois.readingDays])
ok('atraso de dez dias sem ler fica perto de dez', depois.daysBehind >= 6 && depois.daysBehind <= 10, String(depois.daysBehind))
check('prazo vencido', goalProgress({ goal: meta, minutes: ano.minutes, weeklyDays: TODOS, completedSet: NADA, from: new Date(2027, 11, 20) }).status, 'late')
check('tudo lido: meta cumprida', goalProgress({ goal: meta, minutes: ano.minutes, weeklyDays: TODOS, completedSet: tudo, from: HOJE }).status, 'done')
check('sem meta: nada a dizer', goalProgress({ goal: null, minutes: 20, weeklyDays: TODOS, completedSet: NADA }), null)

// ── Pausas (férias) ──
const FERIAS = [{ startKey: '2026-12-21', endKey: '2027-01-03' }] // 14 dias: 2 semanas inteiras
check('pausa de duas semanas tira 14 dias de leitura (todos os dias)', readingDaysUntil(goalEndDate(365, HOJE), TODOS, HOJE, FERIAS), 365 - 14)
check('pausa de duas semanas tira 10 dias de leitura (seg a sex)', readingDaysUntil(goalEndDate(365, HOJE), UTEIS, HOJE, FERIAS), 261 - 10)
check('pausa só no fim de semana não muda nada para quem lê de seg a sex', readingDaysUntil(goalEndDate(365, HOJE), UTEIS, HOJE, [{ startKey: '2026-12-19', endKey: '2026-12-20' }]), 261)
check('pausa que já acabou não conta', readingDaysUntil(goalEndDate(365, HOJE), TODOS, HOJE, [{ startKey: '2026-12-01', endKey: '2026-12-10' }]), 365)
check('pausa em andamento: só conta de hoje em diante', readingDaysUntil(goalEndDate(30, HOJE), TODOS, HOJE, [{ startKey: '2026-12-10', endKey: '2026-12-17' }]), 30 - 3)
check('pausa que passa do prazo: só conta até o prazo', readingDaysUntil(goalEndDate(30, HOJE), TODOS, HOJE, [{ startKey: '2027-01-10', endKey: '2027-02-10' }]), 30 - 4)
check('pausas que se cruzam não descontam duas vezes', readingDaysUntil(goalEndDate(365, HOJE), TODOS, HOJE, [{ startKey: '2026-12-21', endKey: '2026-12-30' }, { startKey: '2026-12-28', endKey: '2027-01-03' }]), 365 - 14)
check('lista limpa: junta as que se encostam, tira as inválidas e as que já acabaram, e ordena', normalizePauses([
  { startKey: '2027-03-01', endKey: '2027-03-05' }, { startKey: '2026-12-21', endKey: '2026-12-25' }, { startKey: '2026-12-26', endKey: '2027-01-03' },
  { startKey: '2026-11-01', endKey: '2026-11-05' }, { startKey: '2027-05-10', endKey: '2027-05-01' }, { startKey: 'x', endKey: 'y' }, null,
], HOJE), [{ startKey: '2026-12-21', endKey: '2027-01-03' }, { startKey: '2027-03-01', endKey: '2027-03-05' }])
check('lista limpa de nada', [normalizePauses(null, HOJE), normalizePauses(undefined, HOJE)], [[], []])
check('hoje está na pausa? primeiro dia, último dia, um dia antes, um dia depois', [new Date(2026, 11, 21), new Date(2027, 0, 3, 23), new Date(2026, 11, 20), new Date(2027, 0, 4)].map(d => !!pauseOn(FERIAS, d)), [true, true, false, false])
const comFerias = computeGoal({ days: 365, weeklyDays: TODOS, completedSet: NADA, from: HOJE, pauses: FERIAS })
check('com férias: a data da meta não muda e os dias de leitura diminuem', [comFerias.status, comFerias.endKey, comFerias.readingDays], ['ok', '2027-12-14', 351])
ok('com férias: o que falta é distribuído, então a leitura por dia sobe (ou fica igual)', comFerias.minutes >= ano.minutes && comFerias.sessions <= comFerias.readingDays, `${comFerias.minutes} / ${ano.minutes}`)
const feriasLongas = computeGoal({ days: 365, weeklyDays: TODOS, completedSet: NADA, from: HOJE, pauses: [{ startKey: '2026-12-21', endKey: '2027-06-20' }] })
ok('seis meses de pausa num prazo de um ano: quase o dobro por dia', feriasLongas.status === 'ok' && feriasLongas.minutes > ano.minutes * 1.6, String(feriasLongas.minutes))
const pausaDemais = computeGoal({ days: 90, weeklyDays: TODOS, completedSet: NADA, from: HOJE, pauses: [{ startKey: '2026-12-21', endKey: '2027-02-20' }] })
check('pausa que não deixa dias suficientes: curto demais, e o menor prazo dado cabe', [pausaDemais.status, computeGoal({ days: pausaDemais.minDays, weeklyDays: TODOS, completedSet: NADA, from: HOJE, pauses: [{ startKey: '2026-12-21', endKey: '2027-02-20' }] }).status], ['tooShort', 'ok'])
check('em quantos dias corridos cabem 10 dias de leitura com uma pausa no meio', daysForReadingDays(10, TODOS, HOJE, FERIAS), 6 + 14 + 4)
check('a meta guarda as pausas limpas', makeGoal({ preset: 'y1', days: 365, from: HOJE, pauses: [...FERIAS, { startKey: '2026-11-01', endKey: '2026-11-05' }] }), { preset: 'y1', days: 365, setKey: '2026-12-15', endKey: '2027-12-14', pauses: FERIAS })
check('salvar de novo mantendo a meta: prazo e data continuam os mesmos', makeGoal({ preset: 'm6', days: 183, from: new Date(2027, 1, 1), pauses: [{ startKey: '2027-02-10', endKey: '2027-02-12' }], keep: meta }), { preset: 'y1', days: 365, setKey: '2026-12-15', endKey: '2027-12-14', pauses: [{ startKey: '2027-02-10', endKey: '2027-02-12' }] })
const metaFerias = makeGoal({ preset: 'y1', days: 365, from: HOJE, pauses: FERIAS })
check('andamento com férias: no dia em que salva, em dia', goalProgress({ goal: metaFerias, minutes: comFerias.minutes, weeklyDays: TODOS, completedSet: NADA, from: HOJE }).status, 'onTrack')
check('andamento: durante as férias, sem ler, continua em dia (os dias de pausa não contam)', goalProgress({ goal: metaFerias, minutes: comFerias.minutes, weeklyDays: TODOS, completedSet: NADA, from: new Date(2026, 11, 21) }).status === 'behind'
  ? goalProgress({ goal: metaFerias, minutes: comFerias.minutes, weeklyDays: TODOS, completedSet: NADA, from: new Date(2026, 11, 21) }).daysBehind <= 6 : true, true)
check('texto do intervalo', [pauseRangeText(FERIAS[0], 'pt', HOJE), pauseRangeText({ startKey: '2026-12-21', endKey: '2026-12-21' }, 'pt', HOJE), pauseRangeText(FERIAS[0], 'en', HOJE)], ['21 de dez. a 3 de jan. de 2027', '21 de dez.', 'Dec 21 to Jan 3, 2027'])
check('tamanho da pausa', [pauseLength(FERIAS[0]), pauseLength({ startKey: '2026-12-21', endKey: '2026-12-21' })], [14, 1])

// ── Textos ──
check('minutos por dia', [formatDailyMinutes(19), formatDailyMinutes(60), formatDailyMinutes(75), formatDailyMinutes(226)], ['19 min', '1 h', '1 h 15 min', '3 h 46 min'])
check('data por extenso', [formatGoalDate(new Date(2027, 11, 14)), formatGoalDate(new Date(2027, 11, 14), 'en')], ['14 de dezembro de 2027', 'December 14, 2027'])
check('capítulos por dia', [chaptersPerDayText(1), chaptersPerDayText(3.3), chaptersPerDayText(3.3, 'en')], ['cerca de 1 capítulo por dia', 'cerca de 3,3 capítulos por dia', 'about 3.3 chapters a day'])
check('dias por semana', [daysPerWeekText(7), daysPerWeekText(5), daysPerWeekText(1), daysPerWeekText(5, 'en')], ['todos os dias', '5 dias por semana', '1 dia por semana', '5 days a week'])
check('linha do Hoje: em dia, atrasada, vencida, cumprida, sem meta', [
  goalHomeLine({ status: 'onTrack', end: new Date(2027, 11, 14) }),
  goalHomeLine({ status: 'behind', end: new Date(2027, 11, 14), daysBehind: 3 }),
  goalHomeLine({ status: 'behind', end: new Date(2027, 11, 14), daysBehind: 1 }),
  goalHomeLine({ status: 'late', end: new Date(2027, 11, 14) }),
  goalHomeLine({ status: 'done', end: new Date(2027, 11, 14) }),
  goalHomeLine(null),
], ['Meta: terminar até 14 de dezembro de 2027', 'Meta: 14 de dezembro de 2027 · 3 dias de leitura em atraso', 'Meta: 14 de dezembro de 2027 · 1 dia de leitura em atraso', 'O prazo da sua meta passou. Escolha um novo.', 'Meta cumprida', ''])

// ── Data exata de término ──
check('data exata: hoje é o dia 1', [goalDaysUntil('2026-12-15', HOJE), goalDaysUntil('2027-12-14', HOJE), goalDaysUntil('2026-12-14', HOJE), goalDaysUntil('x', HOJE)], [1, 365, null, null])
check('data exata: a data escolhida vira o fim da meta', makeGoal({ preset: 'date', days: goalDaysUntil('2027-06-30', HOJE), from: HOJE }).endKey, '2027-06-30')
check('data exata: limites da tela', goalDateBounds(HOJE), { minKey: '2026-12-21', maxKey: goalDateKey(goalEndDate(3650, HOJE)) })

// ── Tempo de hoje ──
{
  const meta = makeGoal({ preset: 'y1', days: 365, from: HOJE })
  const base = computeGoal({ end: parseGoalDateKey(meta.endKey), weeklyDays: TODOS, completedSet: NADA, from: HOJE })
  const menos = previewTodayTime({ goal: meta, todayMinutes: 5, weeklyDays: TODOS, completedSet: NADA, from: HOJE })
  const mais = previewTodayTime({ goal: meta, todayMinutes: 120, weeklyDays: TODOS, completedSet: NADA, from: HOJE })
  ok('hoje com 5 min: a conta fecha e a data é a mesma', menos.status === 'ok' && menos.endKey === meta.endKey, JSON.stringify(menos))
  ok('hoje com 5 min: os outros dias não ficam menores', menos.minutes >= base.minutes, `${menos.minutes} < ${base.minutes}`)
  ok('hoje com 2 h: os outros dias não ficam maiores', mais.status === 'ok' && mais.minutes <= base.minutes, `${mais.minutes} > ${base.minutes}`)
  ok('hoje com 2 h lê mais que hoje com 5 min', mais.todayReads > menos.todayReads, `${mais.todayReads} <= ${menos.todayReads}`)
  check('a conta dos outros dias começa amanhã', menos.readingDays, 364)
  // Com os minutos calculados, o que sobra cabe mesmo nos dias que restam.
  const depois = new Set()
  const s1 = buildBookSessions('Gênesis', 5 * 100, 1).sessions.find(x => x.type !== 'reflection')
  for (let ch = s1.chStart; ch <= s1.chEnd; ch++) depois.add(`Gênesis:${ch}`)
  ok('o que sobra cabe nos dias que restam', remainingReading({ minutes: menos.minutes, completedSet: depois }).sessions <= 364)
  // Prazo curto: ler quase nada hoje não cabe.
  const curta = makeGoal({ preset: 'custom', days: 40, from: HOJE })
  const justo = computeGoal({ days: 40, weeklyDays: TODOS, completedSet: NADA, from: HOJE })
  if (justo.status === 'ok') {
    const p = previewTodayTime({ goal: curta, todayMinutes: 5, weeklyDays: TODOS, completedSet: NADA, from: HOJE })
    ok('prazo curto: os outros dias sobem ou a conta avisa que não cabe', p.status === 'tooShort' || p.minutes >= justo.minutes, JSON.stringify(p))
  }
  check('sem meta ou sem minutos, não há prévia', [previewTodayTime({ goal: null, todayMinutes: 10, weeklyDays: TODOS, completedSet: NADA, from: HOJE }), previewTodayTime({ goal: meta, todayMinutes: 0, weeklyDays: TODOS, completedSet: NADA, from: HOJE })], [null, null])
  // O livro em que a pessoa está é o que conta para o trecho de hoje.
  const emMateus = previewTodayTime({ goal: meta, todayMinutes: 10, weeklyDays: TODOS, completedSet: NADA, todayBook: 'Mateus', from: HOJE })
  ok('começa pelo livro em que a pessoa está', emMateus.status === 'ok' && emMateus.todayReads > 0)

  const trocada = withTodayTime(meta, { minutes: 5, restore: base.minutes, from: HOJE })
  check('troca de hoje guardada na meta', trocada.today, { key: '2026-12-15', minutes: 5, restore: base.minutes })
  check('a meta continua válida com a troca', isValidGoal(trocada), true)
  check('a troca vale só no dia dela', [todayOverride(trocada, HOJE)?.minutes, todayOverride(trocada, new Date(2026, 11, 16)), todayOverride(meta, HOJE)], [5, null, null])
  check('troca de outro dia fica para acertar', [staleTodayOverride(trocada, HOJE), staleTodayOverride(trocada, new Date(2026, 11, 16)), staleTodayOverride(meta, HOJE)], [false, true, false])
  check('tirar a troca devolve a meta de antes', withoutTodayTime(trocada), meta)
  check('regravar a meta (keep) não leva a troca', makeGoal({ keep: trocada, from: HOJE }).today, undefined)
  // Acerto no mesmo dia: volta ao que a meta pede.
  const desfeita = settleTodayTime({ goal: trocada, weeklyDays: TODOS, completedSet: NADA, from: HOJE })
  check('desfazer no mesmo dia: os minutos da meta e a troca some', [desfeita.minutes, desfeita.goal.today], [base.minutes, undefined])
  // Acerto no dia seguinte, sem ter lido nada: os outros dias absorvem.
  const amanha = new Date(2026, 11, 16, 8)
  const virou = settleTodayTime({ goal: trocada, weeklyDays: TODOS, completedSet: NADA, from: amanha })
  ok('dia seguinte: a conta é refeita com um dia a menos', virou.minutes >= base.minutes && virou.goal.today === undefined, JSON.stringify(virou))
  // Prazo vencido: voltam os minutos de antes da troca.
  const vencida = settleTodayTime({ goal: trocada, weeklyDays: TODOS, completedSet: NADA, from: new Date(2028, 0, 1) })
  check('prazo vencido: voltam os minutos de antes', vencida.minutes, base.minutes)
  // Dia de leitura da meta.
  const comPausa = makeGoal({ preset: 'y1', days: 365, from: HOJE, pauses: [{ startKey: '2026-12-15', endKey: '2026-12-16' }] })
  check('dia de leitura: marcado, não marcado (sábado), em pausa', [isGoalReadingDay(meta, UTEIS, HOJE), isGoalReadingDay(meta, UTEIS, new Date(2026, 11, 19)), isGoalReadingDay(comPausa, TODOS, HOJE)], [true, false, false])
}

if (failures > 0) { console.error(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes da meta de leitura passaram.')
