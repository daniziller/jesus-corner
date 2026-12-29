// bookRecapMath.js — a recapitulação do fim de um livro (a sessão de
// reflexão que fecha cada livro no plano). Pedido dela, 2026-12-29: o
// resumo do livro, o que a pessoa anotou enquanto lia, quanto tempo levou
// e as perguntas de reflexão respondidas no app. Tudo puro (testes em
// scripts/test-recap-do-livro.mjs); quem busca os dados é
// components/biblia/RecapDoLivro.jsx.
//
// As respostas ficam na mesma anotação de sempre do fim do livro
// (`{Livro}:reflection` em user_data.notes — notesStore.noteKeyFor), que a
// Biblioteca já lista: `text` é o texto corrido (pergunta + resposta),
// `answers` e `free` guardam cada campo para a página reabrir preenchida.
import { dateKey, parseLocalDateKey } from '../utils/dateKey.js'
import { bookNameFor } from '../utils/progress.js'
import { bookInfo } from '../data/gamificationBlocks.js'
import { noteTextOf, parseNoteKey } from '../notes/noteKeys.js'
import { combineQaText } from '../passos/reflexaoMath.js'
import { formatInt, formatDuration, dayMonthLong } from '../gamification/format.js'
import { readingSecondsOf } from '../gamification/sealDetails.js'
import { tr, trN } from '../i18n/tr.js'

const tx = (lang, key, vars) => tr(lang, `bookRecap.${key}`, vars)
const txN = (lang, base, n, vars) => trN(lang, `bookRecap.${base}`, n, { n: formatInt(n, lang), ...vars })

// Os dias em que a pessoa leu este livro: os capítulos marcados
// (chapters_read) e as sessões de leitura com o livro (session_seconds).
export function bookReadingDays(nome, chapterRows, sessionRows) {
  const days = new Set()
  for (const r of chapterRows ?? []) if (r?.livro === nome && r.created_at) days.add(dateKey(new Date(r.created_at)))
  for (const r of sessionRows ?? []) if (r?.livro === nome && r.passo === 'reading' && typeof r.data === 'string') days.add(r.data)
  return [...days].sort()
}

// Os números do livro: capítulos, de quando a quando, em quantos dias e
// quanto tempo de leitura. O que não se sabe fica nulo (a tela esconde).
export function bookRecapStats({ nome, chapterRows, sessionRows, lang = 'pt' }) {
  const info = bookInfo(nome)
  // Só os capítulos marcados (um registro por capítulo, a primeira leitura)
  // contam os dias — a mesma conta do Livro completo e do selo, para as
  // telas não dizerem números diferentes.
  const days = bookReadingDays(nome, chapterRows, null)
  const seconds = readingSecondsOf(nome, sessionRows)
  const first = days[0] ?? null
  const last = days[days.length - 1] ?? null
  const span = first ? Math.round((parseLocalDateKey(last) - parseLocalDateKey(first)) / 86400000) + 1 : null
  return {
    chapters: info?.capitulos ?? null,
    chapterWord: info ? txN(lang, 'chapterWord', info.capitulos) : null,
    spanDays: span,
    spanLabel: span ? txN(lang, 'days', span) : null,
    seconds,
    timeLabel: seconds >= 60 ? formatDuration(seconds) : null,
    period: first
      ? (first === last ? tx(lang, 'periodOne', { date: dayMonthLong(parseLocalDateKey(first), lang) })
        : tx(lang, 'period', { from: dayMonthLong(parseLocalDateKey(first), lang), to: dayMonthLong(parseLocalDateKey(last), lang) }))
      : null,
  }
}

// O livro em resumo: a visão geral e as partes, cada uma com os capítulos.
export function bookSummary(info, nome, lang = 'pt') {
  if (!info) return null
  const name = bookNameFor(nome, lang)
  return {
    overview: info.contextOverview ?? '',
    parts: (info.contextSections ?? []).map(sec => ({
      chapters: sec.chStart === sec.chEnd ? tx(lang, 'partOne', { ch: sec.chStart }) : tx(lang, 'partMany', { a: sec.chStart, b: sec.chEnd }),
      ref: `${name} ${sec.chStart === sec.chEnd ? sec.chStart : `${sec.chStart}–${sec.chEnd}`}`,
      title: sec.title, text: sec.text,
    })),
  }
}

const verseRange = verses => {
  const v = [...verses].map(Number).filter(Number.isFinite).sort((a, b) => a - b)
  if (!v.length) return ''
  return v.length === 1 || v[0] === v[v.length - 1] ? String(v[0]) : `${v[0]}–${v[v.length - 1]}`
}

// O que a pessoa anotou enquanto lia este livro, em quatro grupos:
// - reading: as notas da leitura ("Minhas notas", chave `Livro:a-b`);
// - verses: os versículos marcados no livro, com a nota quando houver;
// - reflections: a Reflexão de cada dia em que leu o livro
//   (`reflection:AAAA-MM-DD`);
// - phrases: a frase para viver desses mesmos dias (`application:…`).
// `days`: bookReadingDays. Cada item: { key, ref?, date?, text, quote? }.
export function bookRecapNotes({ nome, notes, highlights, days, lang = 'pt' }) {
  const name = bookNameFor(nome, lang)
  const daySet = new Set(days ?? [])
  const dateLabel = k => dayMonthLong(parseLocalDateKey(k), lang)
  const reading = []
  const reflections = []
  const phrases = []
  for (const [key, entry] of Object.entries(notes ?? {})) {
    const text = noteTextOf(entry).trim()
    if (!text) continue
    const parsed = parseNoteKey(key)
    if (parsed.type === 'reading' && parsed.book === nome) {
      reading.push({ key, ch: parsed.chStart, ref: `${name} ${parsed.chStart === parsed.chEnd ? parsed.chStart : `${parsed.chStart}–${parsed.chEnd}`}`, text })
    } else if (parsed.type === 'daily-reflection' && daySet.has(parsed.date)) {
      reflections.push({ key, date: parsed.date, ref: dateLabel(parsed.date), text })
    } else if (parsed.type === 'application-phrase' && daySet.has(parsed.date)) {
      phrases.push({ key, date: parsed.date, ref: dateLabel(parsed.date), text })
    }
  }
  const verses = (highlights ?? [])
    .filter(h => h && !h.hidden && h.book === nome && h.chapter && Array.isArray(h.verses) && h.verses.length > 0)
    .map(h => ({ key: h.id ?? `${h.chapter}:${h.verses.join(',')}`, ch: h.chapter, v: Math.min(...h.verses.map(Number)), ref: `${name} ${h.chapter}:${verseRange(h.verses)}`, text: String(h.text ?? '').trim() }))
    .sort((a, b) => a.ch - b.ch || a.v - b.v)
  reading.sort((a, b) => a.ch - b.ch)
  reflections.sort((a, b) => (a.date < b.date ? -1 : 1))
  phrases.sort((a, b) => (a.date < b.date ? -1 : 1))
  const strip = ({ ch, v, ...rest }) => rest // eslint-disable-line no-unused-vars
  return {
    reading: reading.map(strip), verses: verses.map(strip), reflections, phrases,
    total: reading.length + verses.length + reflections.length + phrases.length,
  }
}

// As respostas guardadas na anotação do fim do livro. Anotação antiga (só
// texto, de antes das respostas no app) vira o campo livre — nada se perde.
export function reflectionAnswersOf(entry, count) {
  const saved = entry && typeof entry === 'object' && Array.isArray(entry.answers) ? entry.answers : null
  if (saved) {
    return { answers: Array.from({ length: count }, (_, i) => String(saved[i] ?? '')), free: String(entry.free ?? '') }
  }
  return { answers: Array.from({ length: count }, () => ''), free: noteTextOf(entry) }
}

// O que gravar: o texto corrido (pergunta e resposta, como a Reflexão do
// dia — combineQaText — e o campo livre no fim) e os campos separados.
// Texto vazio = nada respondido: notesStore apaga a entrada.
export function reflectionEntry(questions, answers, free) {
  const qa = combineQaText(questions, answers)
  const extra = String(free ?? '').trim()
  return {
    text: [qa, extra].filter(Boolean).join('\n\n'),
    extra: { answers: (answers ?? []).map(a => String(a ?? '')), free: String(free ?? '') },
  }
}

// A Reflexão do dia guarda pergunta e resposta num texto só; aqui volta a
// ser [{ q, a }] para a pergunta sair mais clara que a resposta. Texto
// livre: um item só, sem pergunta.
export function splitQa(text) {
  return String(text ?? '').split(/\n{2,}/).map(b => b.trim()).filter(Boolean).map(block => {
    const at = block.indexOf('\n')
    const head = at === -1 ? '' : block.slice(0, at).trim()
    return head.endsWith('?') ? { q: head, a: block.slice(at + 1).trim() } : { q: null, a: block }
  })
}

// A reflexão do dia e a do livro numa só (pedido dela, 2026-12-29): quem
// chegou ao fim de um livro no plano da Bíblia e ainda tem a Reflexão de
// hoje por fazer faz as duas na página do fim do livro. Devolve
// { book, blockId, sessionId } da reflexão do livro, ou null (nada a juntar).
// `current`: onde o plano está ({ session, block, finished } de
// findPlanSession) — com a Bíblia toda lida ele fica parado na última
// reflexão, já feita, e aí não há o que juntar.
export function mergedBookReflection({ current, planKind, hasNoPlan = false, todaysSteps, todayRoutine }) {
  const s = current?.session
  if (hasNoPlan || planKind !== 'fixed' || s?.type !== 'reflection' || current.finished || s.status === 'done') return null
  if (!(todaysSteps ?? []).includes('reflection') || todayRoutine?.reflection) return null
  return { book: s.book, blockId: current.block.id, passage: s }
}

// Lendo com o grupo, um dia pode passar por mais de um livro, e a reflexão de
// livro que ficou para trás não volta depois: a que se junta com a de hoje é
// a do último livro que a leitura de HOJE terminou (`planRead`: os capítulos
// lidos hoje no plano). `ordered`: a fila (orderedPlanSessions). Devolve
// { session, block, finished } para mergedBookReflection, ou null.
export function bookFinishedToday(ordered, planRead) {
  const books = new Set((planRead ?? []).map(k => k.slice(0, k.lastIndexOf(':'))))
  const unread = new Set(ordered.filter(e => e.session.type !== 'reflection' && e.session.status !== 'done').map(e => e.session.book))
  const entry = ordered.filter(e => e.session.type === 'reflection' && e.session.status !== 'done' && books.has(e.session.book) && !unread.has(e.session.book)).pop()
  return entry ? { ...entry, finished: false } : null
}

// O próximo passo de hoje depois de fechar `done` (que o estado do dia
// ainda pode não mostrar); null = o dia acabou.
export function nextStepAfter(todaysSteps, todayRoutine, done) {
  return (todaysSteps ?? []).find(k => !done.includes(k) && !todayRoutine?.[k]) ?? null
}

// Já leu todos os capítulos do livro? (`completedSet`: "Livro:capítulo")
export function bookFinished(nome, completedSet) {
  const total = bookInfo(nome)?.capitulos ?? 0
  if (!total) return false
  for (let ch = 1; ch <= total; ch++) if (!completedSet?.has(`${nome}:${ch}`)) return false
  return true
}
