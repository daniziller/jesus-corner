// hojeMath.js — textos e estados do Hoje (redesenho de 2027-01-01). Nada
// aqui recalcula o que a gamificação e o Meu Plano já calculam: estas
// funções só dão forma (frase, rótulo, estado visual) ao que
// computeBibleProgress, weeksMath, computeMeuPlano e a Biblioteca devolvem.
// Puro, sem React nem stores — testado em scripts/test-hoje.mjs.
//
// Duas regras da página inteira: nada depende da hora em que a pessoa lê, e
// um bloco sem nada verdadeiro para dizer hoje não aparece.
import { formatInt, formatPct, deOf, monthYearLong, dayMonthLong } from '../gamification/format.js'
import { footerBook } from '../gamification/bibleProgressMath.js'
import { stopName, stopWith, TRILHA_LEVELS } from '../data/trilha.js'
import { STEP_ORDER, stepName, doneWord, stepShortDetail } from '../meuPlano/meuPlanoMath.js'
import { markedWeekdayUnion, stepsScheduledForWeekday } from '../routine/stepDaysMath.js'
import { WEEKDAY_FULL } from '../routine/weeklyDaysMath.js'
import { mondayOf, isDayGoalMet } from '../routine/routineStreak.js'
import { pauseOn } from '../plan/readingGoalMath.js'
import { splitHoursMinutes } from '../metrics/metricsSummary.js'
import { recentRows, libraryCounts, isEmptyLibrary, whenLabel } from '../biblioteca/bibliotecaMath.js'
import { dateKey } from '../utils/dateKey.js'
import { tr, trN } from '../i18n/tr.js'
import { activePedidos } from '../pedidos/pedidosMath.js'

// Textos em hojeTx (translations.js); `lang` vem de quem chama, com
// português como padrão.
const tx = (lang, key, vars) => tr(lang, `hojeTx.${key}`, vars)
const txN = (lang, base, n, vars) => trN(lang, `hojeTx.${base}`, n, vars)
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
const weekdayIdx = d => (d.getDay() + 6) % 7
const weekdayName = (idx, lang) => (WEEKDAY_FULL[lang] ?? WEEKDAY_FULL.pt)[idx]

// ── A semana (segunda a domingo) ────────────────────────────────────────
// Um dia conta como feito quando a leitura ou o estudo aconteceram — a
// mesma regra da meta semanal. Num dia que só tem oração (ou só reflexão)
// marcada, quando a pessoa faz o que estava marcado.
function dayDone(day, scheduled) {
  if (isDayGoalMet(day)) return true
  if (!scheduled.length || scheduled.includes('reading') || scheduled.includes('study')) return false
  return scheduled.every(k => !!day?.[k])
}

// Os sete dias: { key, letter, num, isToday, kind, aria }. `kind`:
//   'none'      — nada marcado: só o número;
//   'scheduled' — tem algo do plano: círculo branco (um dia que passou sem
//                 leitura continua assim, sem X e sem vermelho);
//   'done'      — feito: círculo preto com o visto;
//   'today'     — hoje, com plano por fazer: contorno laranja;
//   'todayRest' — hoje, sem nada marcado: contorno laranja, sem fundo;
//   'todayDone' — hoje, feito: laranja cheio com o visto.
// `stepDays` nulo (ainda carregando) usa os dias da meta (`weeklyDays`).
export function weekStrip({ stepDays, routineModules, weeklyDays, dailyRoutine, today = new Date(), lang = 'pt' }) {
  const active = STEP_ORDER.filter(k => (routineModules ?? []).includes(k))
  const monday = mondayOf(today)
  const todayKey = dateKey(today)
  const letters = tx(lang, 'weekLetters').split(',')
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i)
    const key = dateKey(date)
    const scheduled = stepDays ? stepsScheduledForWeekday(stepDays, active, i) : weeklyDays?.[i] ? ['reading'] : []
    const isToday = key === todayKey
    const done = key <= todayKey && dayDone(dailyRoutine?.[key], scheduled)
    const kind = isToday ? (done ? 'todayDone' : scheduled.length ? 'today' : 'todayRest') : done ? 'done' : scheduled.length ? 'scheduled' : 'none'
    const state = tx(lang, done ? 'dayDone' : scheduled.length ? 'dayPlanned' : 'dayFree')
    return {
      key, num: date.getDate(), isToday, kind, letter: isToday ? tx(lang, 'today') : letters[i],
      aria: `${weekdayName(i, lang)}${isToday ? ` (${tx(lang, 'today')})` : ''}: ${state}`,
    }
  })
}

// ── A caminhada ─────────────────────────────────────────────────────────

// Ao lado da roda: "50 capítulos lidos" e, embaixo, "Gênesis 41 de 50" e
// "faltam 9 para o selo" — ou "Comece por onde quiser" (nada lido ainda) e
// "Terminada em setembro de 2026" (Bíblia inteira; vazio enquanto a data
// não chegou).
export function bibleSummary(progress, currentBook, finishedIso, lang = 'pt', bookLabel = b => b) {
  if (progress.capitulosLidos === 0) return { title: tx(lang, 'noneRead'), lines: [tx(lang, 'startAnywhere')] }
  const title = txN(lang, 'chaptersRead', progress.capitulosLidos, { n: formatInt(progress.capitulosLidos, lang) })
  if (progress.bibliaInteira) return { title, lines: finishedIso ? [tx(lang, 'finishedIn', { date: monthYearLong(new Date(finishedIso), lang) })] : [] }
  const book = footerBook(progress, currentBook)
  const p = book ? progress.porLivro[book] : null
  if (!p) return { title, lines: [tx(lang, 'startAnywhere')] }
  return { title, lines: [`${bookLabel(book)} ${deOf(p.lidos, p.total, lang)}`, txN(lang, 'sealLeft', p.faltam, { n: formatInt(p.faltam, lang) })] }
}

// Data em que a Bíblia foi terminada: o capítulo lido mais recente.
export function bibleFinishedIso(chapterRows) {
  let max = null
  for (const r of chapterRows ?? []) if (r?.created_at && (!max || r.created_at > max)) max = r.created_at
  return max
}

export function bibleCardAria(progress, lang = 'pt') {
  return tx(lang, 'bibleAria', { pct: formatPct(progress.percent, lang), chapters: deOf(progress.capitulosLidos, progress.totalCapitulos, lang) })
}

// "4h50" · "36 min" · "120 h" (só as horas de 100 para cima, para caber).
export function timeLabel(seconds, lang = 'pt') {
  const { h, m } = splitHoursMinutes(seconds)
  if (h >= 100) return tx(lang, 'timeH', { h: formatInt(h, lang) })
  return h > 0 ? tx(lang, 'timeHM', { h, m }) : tx(lang, 'timeM', { m: Number(m) })
}

// Os três números: semanas na meta, tempo com Deus e livros completos.
// `value` null = ainda carregando.
export function walkNumbers({ weeks, seconds, books, lang = 'pt' }) {
  return [
    { key: 'weeks', value: weeks == null ? null : formatInt(weeks, lang), label: txN(lang, 'weeksLabel', weeks ?? 0) },
    { key: 'time', value: seconds == null ? null : timeLabel(seconds, lang), label: tx(lang, 'withGod') },
    { key: 'books', value: formatInt(books, lang), label: txN(lang, 'booksLabel', books) },
  ]
}

// "Você está no Bosque" e "faltam 1.020 pontos para o Vale".
export function trailSummary(trilha, lang = 'pt') {
  const en = lang === 'en'
  const title = tx(lang, 'trailAt', { stop: en ? stopName(trilha.level, 'en') : `n${stopWith(trilha.level, 'art')}` })
  if (trilha.level >= TRILHA_LEVELS) return { title, line: tr(lang, 'trilhaTx.complete') }
  return { title, line: txN(lang, 'trailLeft', trilha.toNext, { n: formatInt(trilha.toNext, lang), stop: en ? stopName(trilha.level + 1, 'en') : stopWith(trilha.level + 1, 'art') }) }
}

// ── O cartão do dia ─────────────────────────────────────────────────────
// Tudo aqui parte do estado que computeMeuPlano já devolve (os mesmos
// passos de hoje, na mesma ordem, com o mesmo "feito") — o Hoje só escolhe
// as palavras do seu cartão.

// Em que estado o cartão está:
//   'loading' — os dias do plano ainda não chegaram;
//   'error'   — não deu pra carregar os dias (botão de tentar de novo);
//   'noPlan'  — nenhum passo ligado tem dia marcado na semana;
//   'rest'    — nada cai hoje;
//   'before'  — nada feito; 'during' — no meio (ou passo aberto e
//               interrompido, mesmo sem nenhum feito); 'done' — tudo feito.
export function planCardKind({ loadError, stepDays, routineModules, state }) {
  if (loadError) return 'error'
  if (!stepDays || !state) return 'loading'
  const active = STEP_ORDER.filter(k => (routineModules ?? []).includes(k))
  if (!markedWeekdayUnion(stepDays, active).some(Boolean)) return 'noPlan'
  if (state.kind === 'before' && state.now?.interrupted) return 'during'
  return state.kind
}

// Os botões do cartão. `primary` = o laranja (um só na tela); `action` diz
// a quem chama o que fazer: 'plan' vai pra aba Meu Plano, 'read' abre o
// texto de hoje, 'adjust' abre o Ajustar, 'listen' o mãos-livres, 'goal' o
// tempo de leitura, 'retry' recarrega os dias. Antes e durante o plano o
// laranja leva ao Meu Plano, onde a pessoa vê o dia e escolhe como fazer
// (pedido dela, 2026-12-09).
const GOAL_EXTRA = { labelKey: 'freeBtnGoal', action: 'goal' }
const PLAN_EXTRAS = [
  { labelKey: 'btnAdjust', icon: 'SlidersHorizontal', action: 'adjust' },
  { labelKey: 'btnListen', icon: 'AudioLines', action: 'listen' },
]
const PLAN_BUTTONS = {
  before: { labelKey: 'btnStart', primary: true, arrow: true, action: 'plan', extras: PLAN_EXTRAS },
  during: { labelKey: 'btnContinue', primary: true, arrow: true, action: 'plan', extras: PLAN_EXTRAS },
  done: { labelKey: 'btnMore', primary: false, arrow: false, action: 'read' },
  rest: { labelKey: 'btnReadAnyway', primary: false, arrow: false, action: 'read' },
  noPlan: { labelKey: 'btnCreate', primary: true, arrow: true, action: 'adjust' },
  error: { labelKey: 'btnRetry', primary: false, arrow: false, action: 'retry' },
}
// No grátis o cartão é "Sua leitura de hoje" (pedido dela, 2026-12-15): só a
// leitura e o tempo dela; nada do plano guiado, que é do Premium, aparece.
const FREE_BUTTONS = {
  before: { labelKey: 'freeBtnRead', primary: true, arrow: true, action: 'read', extras: [GOAL_EXTRA] },
  during: { labelKey: 'freeBtnContinue', primary: true, arrow: true, action: 'read', extras: [GOAL_EXTRA] },
  done: PLAN_BUTTONS.done,
  rest: { ...PLAN_BUTTONS.rest, extras: [GOAL_EXTRA] },
  noPlan: { labelKey: 'freeBtnChoose', primary: true, arrow: true, action: 'goal' },
  error: PLAN_BUTTONS.error,
}
export function planButton(kind, lang = 'pt', free = false) {
  const b = (free ? FREE_BUTTONS : PLAN_BUTTONS)[kind]
  if (!b) return null
  const { labelKey, extras, ...rest } = b
  const out = { label: tx(lang, labelKey), ...rest }
  if (extras) out.extras = extras.map(({ labelKey: k, ...e }) => ({ label: tx(lang, k), ...e }))
  return out
}

// Título: a leitura de hoje ("Gênesis 42" — depois de feita, o que foi
// lido); em dia de estudo, o nome do estudo; sem leitura nem estudo hoje,
// o nome do primeiro passo por fazer.
export function planTitle(state, ctx, lang = 'pt') {
  const reading = state.steps.find(s => s.key === 'reading')
  if (reading) return (reading.status === 'done' ? ctx.readingDonePassage : ctx.readingPassage) || stepName('reading', lang)
  if (state.steps.some(s => s.key === 'study')) return ctx.study?.title || stepName('study', lang)
  return stepName((state.steps.find(s => s.status !== 'done') ?? state.steps[0]).key, lang)
}

// As linhas da lista: só os passos de hoje. `right` = "{n} min" a fazer,
// "feita"/"feito" concordando com o passo; `aria` = nome, minutos e
// feito/a fazer.
export function planSteps(state, ctx, lang = 'pt') {
  return state.steps.map(step => {
    const done = step.status === 'done'
    const detailCtx = step.key === 'reading' && done ? { ...ctx, readingPassage: ctx.readingDonePassage ?? '' } : ctx
    const name = stepName(step.key, lang)
    return {
      key: step.key, name, done,
      detail: step.key === 'prayer' && ctx.prayerMethod !== 'free' ? tx(lang, 'guided') : stepShortDetail(step.key, detailCtx, lang),
      right: done ? doneWord(step.key, lang) : `${step.minutes} min`,
      aria: txN(lang, 'stepAria', step.minutes, { name, state: done ? doneWord(step.key, lang) : tx(lang, 'toDo') }),
    }
  })
}

// O próximo dia marcado a partir de amanhã, pulando as pausas (férias) da
// meta: { date, inDays }, ou null sem dia nenhum no próximo ano.
export function nextMarkedDay(days, { pauses = null, today = new Date() } = {}) {
  if (!days?.some(Boolean)) return null
  for (let n = 1; n <= 370; n++) {
    const date = addDays(today, n)
    if (days[weekdayIdx(date)] && !pauseOn(pauses, date)) return { date, inDays: n }
  }
  return null
}

// "amanhã" · "domingo" · "próximo domingo" · "10 de janeiro".
// `inSentence`: com a preposição — "no domingo", "na próxima sexta".
export function nextDayLabel(next, lang = 'pt', inSentence = false) {
  if (next.inDays === 1) return tx(lang, 'tomorrow')
  const idx = weekdayIdx(next.date)
  const masc = idx >= 5 ? 'Masc' : 'Fem'
  const day = weekdayName(idx, lang)
  if (next.inDays < 7) return inSentence ? tx(lang, `onDay${masc}`, { day }) : day
  if (next.inDays === 7) return tx(lang, `${inSentence ? 'onNext' : 'next'}${masc}`, { day })
  const date = dayMonthLong(next.date, lang)
  return inSentence ? tx(lang, 'onDate', { date }) : date
}

// "Próxima leitura: Gênesis 43" / "domingo, 15 min". null sem próxima
// leitura conhecida (sem plano, plano terminado).
function nextReading({ stepDays, hasReading, ctx, today, lang }) {
  const next = hasReading && ctx.nextPassage ? nextMarkedDay(stepDays.reading, { pauses: ctx.pauses, today }) : null
  if (!next) return null
  return {
    title: tx(lang, 'nextReading', { passage: ctx.nextPassage }), passage: ctx.nextPassage,
    sub: [nextDayLabel(next, lang), ctx.nextMinutes > 0 ? `${ctx.nextMinutes} min` : ''].filter(Boolean).join(', '),
  }
}

// O cartão inteiro, pronto pra desenhar. `tone` diz a cara dele: 'ink' (o
// preto, com o que há para fazer), 'done' (branco, com o visto) e 'rest'
// (areia). `title` null = ainda contando o tempo de hoje.
//   ctx.spentMinutes  — minutos de verdade com Deus hoje (undefined:
//                       carregando; 0/null: nada cronometrado, e o título
//                       diz o que foi lido);
//   ctx.readToday     — leu hoje, mesmo num dia de descanso;
//   ctx.nextPassage / nextMinutes / pauses — a próxima leitura;
//   ctx.goalLine / pausedUntil / skippedToday — só no grátis.
// `free`: a conta está no grátis; `nextModules`: os passos que ainda valem
// amanhã (sem a leitura quando o plano terminou).
export function buildPlanCard({ loadError, stepDays, routineModules, nextModules = routineModules, state, ctx, today = new Date(), lang = 'pt', free = false }) {
  let kind = planCardKind({ loadError, stepDays, routineModules, state })
  if (kind === 'loading') return { kind }
  const base = { free, label: tx(lang, free ? 'freeTodayReading' : 'todayPlan'), right: null, line: null, steps: [], next: null }
  if (kind === 'error') return { ...base, kind, tone: 'ink', title: tx(lang, 'errorTitle'), line: tx(lang, 'errorLine'), button: planButton(kind, lang, free) }
  if (kind === 'noPlan') return { ...base, kind, tone: 'ink', title: tx(lang, free ? 'freeNoPlanTitle' : 'noPlanTitle'), line: free ? tx(lang, 'freeNoPlanLine') : null, button: planButton(kind, lang, free) }

  // Hoje cai numa pausa da meta (férias), ou a pessoa disse "Hoje não vou
  // ler": sem leitura marcada, mas quem quiser ler lê. Se já leu, o cartão
  // mostra a leitura feita.
  const skipped = free && !!ctx.skippedToday
  const paused = free && (!!ctx.pausedUntil || skipped) && (kind === 'before' || kind === 'during')
  if (paused) kind = 'rest'
  const hasReading = (nextModules ?? []).includes('reading')
  const restButRead = kind === 'rest' && !!ctx.readToday

  if (kind === 'done' || restButRead) {
    const spent = ctx.spentMinutes
    const withReading = restButRead || !!ctx.readToday || state.steps.some(s => s.key === 'reading')
    const did = restButRead ? ctx.readingDonePassage || stepName('reading', lang) : planTitle(state, ctx, lang)
    const button = planButton('done', lang, free)
    // Um dia sem leitura: o botão convida a ler, sem o "mais".
    if (!withReading) button.label = tx(lang, 'btnReadBible')
    return {
      ...base, kind: 'done', tone: 'done',
      label: tx(lang, restButRead ? 'restReadLabel' : free ? 'freeDoneLabel' : 'doneLabel'),
      title: spent === undefined ? null : spent > 0 ? txN(lang, 'minutesWithGod', spent, { n: formatInt(spent, lang) }) : did,
      next: nextReading({ stepDays, hasReading, ctx, today, lang }), button,
    }
  }

  if (kind === 'rest') {
    const marked = nextMarkedDay(markedWeekdayUnion(stepDays, STEP_ORDER.filter(k => (nextModules ?? []).includes(k))), { pauses: free ? ctx.pauses : null, today })
    const withPassage = marked && hasReading && ctx.nextPassage && stepDays.reading?.[weekdayIdx(marked.date)]
    const back = !marked ? null : tx(lang, withPassage ? 'backWith' : 'back', { when: nextDayLabel(marked, lang, true), passage: ctx.nextPassage })
    return {
      ...base, kind, tone: 'rest',
      title: tx(lang, paused ? (skipped ? 'freeSkippedTitle' : 'freePausedTitle') : 'restTitle'),
      line: paused ? (skipped ? tx(lang, 'freeSkippedLine') : tx(lang, 'freePausedLine', { date: ctx.pausedUntil })) : back,
      button: planButton(kind, lang, free),
    }
  }

  const reading = state.steps.find(s => s.key === 'reading')
  if (free) {
    return {
      ...base, kind, tone: 'ink', title: planTitle(state, ctx, lang), line: ctx.goalLine || null,
      right: reading ? `${ctx.readingMinutes ?? reading.minutes} min` : null, button: planButton(kind, lang, true),
    }
  }
  // Só a leitura descansa hoje (há oração ou reflexão marcada): o cartão diz
  // quando ela volta.
  const readingBack = hasReading && !reading && !state.steps.some(s => s.key === 'study') ? nextMarkedDay(stepDays.reading, { today }) : null
  return {
    ...base, kind, tone: 'ink', title: planTitle(state, ctx, lang),
    right: kind === 'during' ? txN(lang, 'leftMin', state.remainingMinutes) : `${state.totalMinutes} min`,
    steps: planSteps(state, ctx, lang),
    line: readingBack ? tx(lang, 'readingRests', { when: nextDayLabel(readingBack, lang, true) }) : null,
    button: planButton(kind, lang),
  }
}

// ── A frase e o versículo ───────────────────────────────────────────────

// Entre aspas — sem duplicar as que o texto já traz.
export function quoted(text) {
  const t = String(text ?? '').trim()
  return /^["“]/.test(t) ? t : `“${t}”`
}

// O tamanho da letra conforme o comprimento, para um texto longo não tomar
// a tela: [até 90 letras, até 170, acima disso].
const sizeFor = (text, [a, b, c]) => (text.length <= 90 ? a : text.length <= 170 ? b : c)

// A frase da pessoa, aberta no meio da página. Ela fica até ser trocada, e
// por isso nunca diz de que dia é (pedido dela, 2026-12-31): "Sua frase de
// hoje" só no dia em que foi escrita; nos outros, "Para levar com você".
// `date`: a chave do dia em que foi escrita (AAAA-MM-DD). null sem frase,
// ou com ela desligada no Perfil — aí o versículo do dia toma o lugar.
export function homePhrase({ text, date = null, visible = true, todayKey, lang = 'pt' } = {}) {
  const clean = String(text ?? '').trim()
  if (!clean || !visible) return null
  return { label: tx(lang, date && date === todayKey ? 'phraseToday' : 'phraseKeep'), text: clean, size: sizeFor(clean, [25, 20, 17]), sizeWide: sizeFor(clean, [28, 23, 19]) }
}

export function homeVerse(verse) {
  const clean = String(verse?.text ?? '').trim()
  return clean ? { text: quoted(clean), ref: verse.ref ?? '', size: sizeFor(clean, [19, 19, 17]), sizeWide: sizeFor(clean, [21, 21, 18]) } : null
}

// ── Para você ───────────────────────────────────────────────────────────

// O resumo dos pedidos de oração: quantos estão ativos, quantos ainda não
// receberam o "orei" de hoje e o que há de novo nos pedidos da pessoa.
// `list` é a lista unificada de pedidosMath (mergePedidos); sem lista (não
// carregou, ou sem Premium), null. `seen`: quantas pessoas já tinham orado
// por cada pedido na última vez que ela abriu os pedidos neste aparelho
// (oracoesVistas.js).
export function requestsSummary(list, seen = {}) {
  if (!list) return null
  const active = activePedidos(list)
  const news = active.filter(r => r.isMine).map(r => (r.prayCount ?? 0) - (seen?.[r.id] ?? 0)).filter(n => n > 0)
  return {
    any: list.length > 0, active: active.length, pending: active.filter(r => !r.prayedToday).length,
    fromFriends: list.some(r => r.origin === 'friend'),
    // Com um pedido só, dá para dizer quantas pessoas; com vários, a mesma
    // pessoa pode ter orado por mais de um, e a linha conta os pedidos.
    newPeople: news.length === 1 ? news[0] : 0, newRequests: news.length,
  }
}

const TONES = {
  prayer: { icon: 'HandHeart', bg: '#FCDFCF', ink: '#A63C0F' },
  group: { icon: 'Users', bg: '#D5E0E9', ink: '#2B516C' },
  summary: { icon: 'Check', bg: '#E6DACB', ink: '#5A4327' },
  reading: { icon: 'BookOpen', bg: '#DFE6D2', ink: '#4B6226' },
  study: { icon: 'GraduationCap', bg: '#DFE6D2', ink: '#4B6226' },
  challenge: { icon: 'Award', bg: '#E6DACB', ink: '#5A4327' },
}
const row = (key, tone, title, subtitle, right = { kind: 'chevron' }) => ({ key, ...TONES[tone], title, subtitle, right })

function prayerRow(requests, lang) {
  if (!requests) return null
  const waiting = requests.pending > 0 ? txN(lang, 'andWaiting', requests.pending, { n: requests.pending }) : tx(lang, 'seeRequests')
  if (requests.newRequests > 1) return row('requests', 'prayer', tx(lang, 'prayedManyRequests', { n: requests.newRequests }), waiting)
  if (requests.newPeople > 0) return row('requests', 'prayer', txN(lang, 'prayedForYou', requests.newPeople, { n: formatInt(requests.newPeople, lang) }), waiting)
  if (requests.pending > 0) return row('requests', 'prayer', txN(lang, 'waiting', requests.pending, { n: requests.pending }), tx(lang, 'seeRequests'))
  return null
}

// A semana de quem está no grátis: "Faltam 2 dias para fechar a semana".
// Sem linha antes do primeiro dia e quando já não dá mais tempo de fechar.
function weekRow({ done, goal, daysLeft }, lang) {
  if (!(goal > 0) || !(done > 0)) return null
  const sub = txN(lang, 'weekDays', goal, { done, n: goal })
  if (done >= goal) return row('week', 'reading', tx(lang, 'weekClosed'), sub)
  const left = goal - done
  return left <= daysLeft ? row('week', 'reading', txN(lang, 'weekLeft', left, { n: left }), sub) : null
}

// O que há para a pessoa hoje, em no máximo três linhas (o que ela precisa
// marcar nunca é cortado): { key, icon, bg, ink, title, subtitle, right }.
// `right`: { kind: 'chevron' } · { kind: 'button', label } · { kind:
// 'done', label } (o botão depois de marcado) · { kind: 'dismiss' }.
//   challenge / activities — leitura gerada do grupo e desafios da igreja;
//   requests  — requestsSummary;
//   group     — { read, total, passage }: só para quem modera (o banco só
//               conta quem leu hoje para o moderador);
//   summary   — { seen, period }; study — { title, dayN, dayTotal };
//   invite    — quem ainda não lê com ninguém, e não dispensou o convite;
//   week      — { done, goal, daysLeft }, só no grátis.
const MAX_ROWS = 3
export function paraVoceRows({ challenge = null, activities = [], requests = null, group = null, summary = null, study = null, invite = false, week = null, lang = 'pt', free = false }) {
  const tasks = []
  if (challenge) {
    tasks.push(row('challenge', 'challenge', challenge.title, [challenge.ref, challenge.dayTitle].filter(Boolean).join(' · '),
      challenge.done ? { kind: 'done', label: tx(lang, 'challengeRead') } : { kind: 'button', label: tx(lang, 'challengeMark') }))
  }
  // Linhas prontas de todayRow (groupActivitiesMath.js).
  for (const a of activities) tasks.push({ ...TONES.challenge, ...a })
  const news = [
    free ? null : prayerRow(requests, lang),
    !free && group?.total > 0 && group.read > 0 ? row('group', 'group', txN(lang, 'groupRead', group.read, { n: formatInt(group.read, lang), total: formatInt(group.total, lang) }), [tr(lang, 'community.groupReadingLabel'), group.passage].filter(Boolean).join(' · ')) : null,
    free && week ? weekRow(week, lang) : null,
    summary && !summary.seen ? row('summary', 'summary', tx(lang, 'summaryTitle'), tx(lang, 'summaryFrom', { period: summary.period })) : null,
    !free && study ? row('study', 'study', tx(lang, 'studyTitle', { title: study.title }), tx(lang, 'studyDay', { d: study.dayN, n: study.dayTotal })) : null,
    !free && requests && !requests.any ? row('requests', 'prayer', tx(lang, 'firstRequest'), tx(lang, 'firstRequestSub')) : null,
    !free && invite ? row('invite', 'group', tx(lang, 'inviteTitle'), tx(lang, 'inviteSub'), { kind: 'dismiss' }) : null,
    // Por último, só se sobrar lugar: o caminho para os pedidos continua.
    !free && requests?.active > 0 && requests.pending === 0 && requests.newRequests === 0 ? row('requests', 'prayer', txN(lang, 'allPrayed', requests.active, { n: requests.active }), tx(lang, 'seeRequests')) : null,
  ].filter(Boolean)
  return [...tasks, ...news].slice(0, Math.max(MAX_ROWS, tasks.length))
}

// ── Suas anotações ──────────────────────────────────────────────────────
// { empty, count: '24 guardadas', rows: [{ key, item, title, sub }] } —
// `max` linhas, da mais nova para trás; só a primeira diz "última". A frase da
// pessoa fica de fora das linhas: ela já está no meio da página.
export function notesCard({ items, readByDay = {}, now = new Date(), max = 1, lang = 'pt' }) {
  if (isEmptyLibrary(items)) return { empty: true, count: null, rows: [] }
  const { total } = libraryCounts(items)
  return {
    empty: false, count: txN(lang, 'notesCount', total, { n: formatInt(total, lang) }),
    rows: recentRows(items.filter(i => i.type !== 'aplicacao'), { now, readByDay, limit: max, lang }).map((r, i) => {
      const when = whenLabel(r.item.at, now, { lang })
      return { key: r.key, item: r.item, title: r.title, sub: [r.label, when && (i === 0 ? tx(lang, 'lastNote', { when }) : when)].filter(Boolean).join(' · ') }
    }),
  }
}
