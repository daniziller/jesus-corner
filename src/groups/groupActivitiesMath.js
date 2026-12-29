// groupActivitiesMath.js — os desafios variados do grupo da igreja (oração,
// decorar um versículo, jejum, servir alguém, livre; migration 0131): em que
// situação cada um está para a pessoa, o que a linha diz, as linhas do Hoje,
// o formulário e o treino do versículo. O desafio de LEITURA é outra coisa
// (groupChallengeMath.js) e vem sempre antes destes na tela.
// Puro — testado em scripts/test-desafios-da-igreja.mjs.
import { dateKey, parseLocalDateKey } from '../utils/dateKey.js'
import { bookNameFor } from '../utils/progress.js'
import { dayMonthLong } from '../gamification/format.js'
import { VERSES_PER_CHAPTER } from '../data/versiculosPorCapitulo.js'
import { tr, trN } from '../i18n/tr.js'

// `mode`: marca-se todos os dias, ou uma vez só até o fim. `days`: a duração
// que o formulário sugere.
export const ACTIVITY_KINDS = [
  { id: 'prayer', icon: 'HandHeart', mode: 'daily', days: 7 },
  { id: 'verse', icon: 'BookMarked', mode: 'once', days: 14 },
  { id: 'fasting', icon: 'Hourglass', mode: 'once', days: 7 },
  { id: 'serve', icon: 'Handshake', mode: 'once', days: 7 },
  { id: 'free', icon: 'Sparkles', mode: 'daily', days: 7 },
]
export const kindOf = id => ACTIVITY_KINDS.find(k => k.id === id) ?? ACTIVITY_KINDS[4]
export const ACTIVITY_DAYS = [1, 7, 14, 21, 30]
export const ACTIVITY_IDEAS = 3
export const TITLE_MAX = 80
export const DETAILS_MAX = 500
export const MAX_RUNNING = 3
const MAX_VERSES = 10

const addDays = (key, n) => {
  const d = parseLocalDateKey(key)
  d.setDate(d.getDate() + n)
  return dateKey(d)
}
const daysBetween = (from, to) => Math.round((parseLocalDateKey(to) - parseLocalDateKey(from)) / 86400000)

// Em que situação está o desafio para a pessoa:
//   'pending'  sugestão esperando a liderança
//   'upcoming' publicado, ainda não começou
//   'running'  em andamento
//   'over'     o período acabou
// `doneNow`: feito hoje ('daily') ou já feito ('once'); `dayNumber`: 1 no
// primeiro dia.
export function activityState(activity, todayKey) {
  const endKey = addDays(activity.startsOn, activity.days - 1)
  const status = activity.status === 'pending' ? 'pending' : todayKey < activity.startsOn ? 'upcoming' : todayKey > endKey ? 'over' : 'running'
  const marks = activity.myDays ?? []
  return {
    status, endKey, dayNumber: daysBetween(activity.startsOn, todayKey) + 1, doneCount: marks.length,
    doneNow: activity.mode === 'once' ? marks.length > 0 : marks.includes(todayKey),
  }
}

// "Filipenses 4:6-7"
export function activityVerseRef(activity, lang = 'pt') {
  if (activity.kind !== 'verse' || !activity.book) return ''
  const verses = activity.verseEnd > activity.verseStart ? `${activity.verseStart}-${activity.verseEnd}` : activity.verseStart
  return `${bookNameFor(activity.book, lang)} ${activity.chapter}:${verses}`
}

// O texto para a recusa do banco ao sugerir ou publicar um desafio ou um
// estudo (a mesma chave nas duas telas). Quem está silenciado no grupo
// precisa saber que não é a conexão.
export function suggestErrorKey(message) {
  const msg = String(message ?? '')
  if (/too_many_pending/.test(msg)) return 'errPending'
  if (/group_(activities|studies)_full/.test(msg)) return 'errFull'
  if (/não pode publicar neste grupo/.test(msg)) return 'errSilenced'
  return 'actionFailed'
}

// Quando: "Dia 3 de 7 · você fez 2", "Até 12 de janeiro", "Começa em …".
export function activityWhen(activity, todayKey, lang = 'pt') {
  const L = (k, vars) => tr(lang, `groupActivities.${k}`, vars)
  const st = activityState(activity, todayKey)
  const date = key => dayMonthLong(parseLocalDateKey(key), lang)
  // Sugestão que esperou além da data: o banco começa no dia da aprovação.
  if (st.status === 'pending') return [activity.startsOn < todayKey ? L('startsWhenApproved') : L('starts', { date: date(activity.startsOn) }), trN(lang, 'groupActivities.days', activity.days)].join(' · ')
  if (st.status === 'upcoming') return L('starts', { date: date(activity.startsOn) })
  if (st.status === 'over') {
    const end = L('ended', { date: date(st.endKey) })
    if (!activity.joined) return end
    return [end, activity.mode === 'once' ? L(st.doneNow ? 'youDidIt' : 'youTookPart') : trN(lang, 'groupActivities.youDid', st.doneCount)].join(' · ')
  }
  if (activity.mode === 'once') return st.endKey === todayKey ? L('untilToday') : L('until', { date: date(st.endKey) })
  const day = L('dayOf', { n: st.dayNumber, total: activity.days })
  return activity.joined && st.doneCount > 0 ? `${day} · ${trN(lang, 'groupActivities.youDid', st.doneCount)}` : day
}

// Quantas pessoas, em número: "8 participando · 3 já fizeram hoje".
export function activityPeople(activity, todayKey, lang = 'pt') {
  if (!activity.people) return tr(lang, 'groupActivities.peopleNone')
  const running = activityState(activity, todayKey).status === 'running'
  const parts = [trN(lang, 'groupActivities.people', activity.people)]
  if (activity.peopleDone > 0 && (running || activity.mode === 'once')) parts.push(trN(lang, activity.mode === 'once' ? 'groupActivities.didIt' : 'groupActivities.didToday', activity.peopleDone))
  return parts.join(' · ')
}

// O texto do botão de marcar e o de já marcado.
export function markLabels(activity, lang = 'pt') {
  const base = activity.kind === 'verse' && activity.mode === 'once' ? 'verse' : activity.mode
  return { mark: tr(lang, `groupActivities.mark_${base}`), done: tr(lang, `groupActivities.done_${base}`) }
}

// ── Listas ──────────────────────────────────────────────────────────────

// As partes da tela: esperando, em andamento (e os que vão começar) e os
// que terminaram, do mais recente para o mais antigo. A ordem não depende do
// que a pessoa marcou: a linha não muda de lugar depois do toque.
export function activityGroups(activities, todayKey) {
  const out = { pending: [], open: [], over: [] }
  for (const a of activities ?? []) {
    const { status } = activityState(a, todayKey)
    out[status === 'pending' ? 'pending' : status === 'over' ? 'over' : 'open'].push(a)
  }
  out.open.sort((a, b) => a.startsOn.localeCompare(b.startsOn))
  out.over.sort((a, b) => b.startsOn.localeCompare(a.startsOn))
  return out
}

// As linhas do Hoje: só os desafios de que a pessoa participa, em
// andamento. O que se faz uma vez só sai da lista no dia seguinte ao que
// ela fez.
export function activitiesOnToday(activities, todayKey) {
  return (activities ?? []).filter(a => {
    if (!a.joined || activityState(a, todayKey).status !== 'running') return false
    return a.mode !== 'once' || a.myDays.length === 0 || a.myDays.includes(todayKey)
  })
}

export function todayRow(activity, todayKey, lang = 'pt') {
  const labels = markLabels(activity, lang)
  const { doneNow } = activityState(activity, todayKey)
  return {
    key: `activity:${activity.id}`, title: activity.title,
    subtitle: [activityVerseRef(activity, lang), activity.groupName, activityWhen(activity, todayKey, lang)].filter(Boolean).join(' · '),
    right: doneNow ? { kind: 'done', label: labels.done } : { kind: 'button', label: labels.mark },
  }
}

// A lista depois de a pessoa marcar ou desmarcar hoje, antes de o banco
// responder.
export function withMark(activities, id, todayKey, done) {
  return (activities ?? []).map(a => {
    if (a.id !== id) return a
    const before = activityState(a, todayKey).doneNow
    if (before === done) return a
    const myDays = a.mode === 'once' ? (done ? [todayKey] : []) : done ? [...a.myDays, todayKey] : a.myDays.filter(d => d !== todayKey)
    return { ...a, myDays, peopleDone: Math.max(0, a.peopleDone + (done ? 1 : -1)) }
  })
}

// ── Formulário ──────────────────────────────────────────────────────────

export const newActivityForm = (kind, todayKey) => {
  const k = kindOf(kind)
  return { kind: k.id, title: '', details: '', book: '', chapter: '', verseStart: '', verseEnd: '', mode: k.mode, days: k.days, startsOn: todayKey }
}

export const chapterCount = book => VERSES_PER_CHAPTER[book]?.length ?? 0
export const versesIn = (book, chapter) => VERSES_PER_CHAPTER[book]?.[Number(chapter) - 1] ?? 0

// O que falta (a chave da frase), ou null. A data só é conferida contra
// hoje: o período vai no máximo a seis meses, como no banco.
export function activityFormError(form, todayKey) {
  if (form.kind === 'verse') {
    const from = Number(form.verseStart), to = Number(form.verseEnd || form.verseStart)
    if (!form.book || !form.chapter || !from) return 'groupActivities.needsVerse'
    if (to < from || to > versesIn(form.book, form.chapter)) return 'groupActivities.badVerses'
    if (to - from >= MAX_VERSES) return 'groupActivities.tooManyVerses'
  } else if (!form.title.trim()) return 'groupActivities.needsTitle'
  if (!form.startsOn || form.startsOn < todayKey) return 'groupActivities.needsStart'
  if (form.startsOn > addDays(todayKey, 180)) return 'groupActivities.startTooFar'
  return null
}

// O que vai para o banco. Versículo sem nome: "Decorar Filipenses 4:6-7";
// desafio de um dia só se marca uma vez.
export function activityFromForm(form, lang = 'pt') {
  const verse = form.kind === 'verse'
    ? { book: form.book, chapter: Number(form.chapter), verseStart: Number(form.verseStart), verseEnd: Number(form.verseEnd || form.verseStart) }
    : { book: null, chapter: null, verseStart: null, verseEnd: null }
  return {
    kind: form.kind, ...verse,
    title: form.title.trim().slice(0, TITLE_MAX) || tr(lang, 'groupActivities.verseTitle', { ref: activityVerseRef({ kind: 'verse', ...verse }, lang) }),
    details: form.details.trim().slice(0, DETAILS_MAX), mode: form.days === 1 ? 'once' : form.mode, days: form.days, startsOn: form.startsOn,
  }
}

// ── Decorar o versículo ─────────────────────────────────────────────────

// O texto do trecho no arquivo do livro. Quando a tradução junta versículos,
// o texto fica no primeiro número: um começo no meio do bloco usa o bloco.
export function verseTextFrom(bookJson, activity, flatten = String) {
  const verses = bookJson?.[String(activity.chapter)]?.verses
  if (!verses) return ''
  const nums = Object.keys(verses).map(Number).sort((a, b) => a - b)
  const first = nums.filter(n => n <= activity.verseStart).at(-1)
  return nums.filter(n => n === first || (n > activity.verseStart && n <= activity.verseEnd)).map(n => flatten(verses[String(n)])).join(' ').trim()
}

// O treino: a cada nível somem mais palavras (0: nenhuma; 1: uma a cada
// três; 2: duas a cada três; 3: todas). Fica a primeira letra e o tamanho,
// para a pessoa puxar da memória.
export const PRACTICE_LEVELS = 4
export function hideWords(text, level) {
  if (!level) return text
  let i = -1
  return text.replace(/[\p{L}\p{N}]+/gu, word => {
    i++
    const hidden = level >= 3 || (level === 2 ? i % 3 !== 0 : i % 3 === 2)
    return hidden ? word[0] + '_'.repeat(Math.min(word.length - 1, 8)) : word
  })
}
