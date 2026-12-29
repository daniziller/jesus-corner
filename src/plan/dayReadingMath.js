// dayReadingMath.js — a leitura de HOJE no plano, de ponta a ponta (pedido
// dela, 2026-12-29: "o card de plano no início não está sempre mostrando o
// que será lido no dia"). Uma conta só para tudo o que fala da leitura do
// dia — o cartão do Hoje, o texto que abre, o fim do dia:
//
//   • o dia guarda o que foi lido NO PLANO, capítulo a capítulo
//     (daily_routine[hoje].planRead = ["Êxodo:37", …]). É daí que sai "o que
//     você leu hoje" — nunca do último texto aberto;
//   • o plano recomeça sempre de onde a pessoa está: a divisão em sessões
//     parte do que já estava lido ANTES da leitura de hoje, então o trecho
//     do dia não muda enquanto ela lê, e quem para antes (ou fica um dia sem
//     ler) encontra, na próxima vez, um dia inteiro a partir dali.
//
// Puro, sem I/O — testado em scripts/test-leitura-do-dia.mjs.
import { readingWpm } from './readingSpeed.js'
import { getChapterWords } from '../data/chapterWordCounts.js'
import { BOOK_EN_BY_PT, makeSession } from '../data/dynamicSessions.js'
import { bookNameFor } from '../utils/progress.js'
import { tr } from '../i18n/tr.js'

const chapterOf = key => {
  const i = typeof key === 'string' ? key.lastIndexOf(':') : -1
  const chapter = i > 0 ? Number(key.slice(i + 1)) : NaN
  return Number.isInteger(chapter) && chapter > 0 ? { book: key.slice(0, i), chapter } : null
}

// ── O que foi lido hoje ─────────────────────────────────────────────────

// As chaves ("Livro:capítulo") lidas no plano no dia de `entry`.
export function planReadOf(entry) {
  return Array.isArray(entry?.planRead) ? entry.planRead.filter(chapterOf) : []
}

// A lista do dia com capítulos a mais (ou a menos, quando a pessoa
// desmarca). A reflexão de fim de livro não é capítulo e fica de fora.
export function withPlanRead(list, keys, done = true) {
  const now = Array.isArray(list) ? list : []
  const changed = keys.filter(chapterOf)
  if (!done) return now.filter(k => !changed.includes(k))
  return [...now, ...changed.filter((k, i) => !now.includes(k) && changed.indexOf(k) === i)]
}

// A entrada do dia com a lista nova (sem deixar uma lista vazia guardada).
export function withPlanReadEntry(entry, keys, done = true) {
  const { planRead, ...rest } = entry ?? {}
  const next = withPlanRead(planRead, keys, done)
  return next.length ? { ...rest, planRead: next } : rest
}

// De um trecho concluído, o que foi lido AGORA: um texto do plano por tema
// pode ter capítulos lidos em outro dia, que não são leitura de hoje. Tudo
// já lido (a pessoa leu de novo): o trecho todo. `planSet`: antes de marcar.
export function keysReadNow(keys, planSet, todayKeys = []) {
  const now = keys.filter(k => !planSet.has(k) || todayKeys.includes(k))
  return now.length ? now : keys
}

// Os minutos de uma lista de capítulos.
export function keysMinutes(keys) {
  const words = passagesOf(keys).reduce((sum, p) => sum + makeSession(0, p.book, p.chStart, p.chEnd, getChapterWords(p.book)).words, 0)
  return words ? Math.max(1, Math.round(words / readingWpm())) : null
}

// Os trechos contínuos de uma lista de chaves, na ordem em que cada livro
// apareceu: [{ book, chStart, chEnd }].
export function passagesOf(keys) {
  const byBook = new Map()
  for (const key of keys ?? []) {
    const at = chapterOf(key)
    if (!at) continue
    if (!byBook.has(at.book)) byBook.set(at.book, new Set())
    byBook.get(at.book).add(at.chapter)
  }
  const passages = []
  for (const [book, chapters] of byBook) {
    for (const ch of [...chapters].sort((a, b) => a - b)) {
      const last = passages[passages.length - 1]
      if (last && last.book === book && last.chEnd === ch - 1) last.chEnd = ch
      else passages.push({ book, chStart: ch, chEnd: ch })
    }
  }
  return passages
}

const range = p => (p.chStart === p.chEnd ? `${p.chStart}` : `${p.chStart}–${p.chEnd}`)

// "Êxodo 37–39" · "Gênesis 50 · Êxodo 1–2" · "Êxodo 37, 39".
export function readLabel(keys, lang = 'pt') {
  const parts = []
  for (const p of passagesOf(keys)) {
    const last = parts[parts.length - 1]
    if (last?.book === p.book) last.text += `, ${range(p)}`
    else parts.push({ book: p.book, text: `${bookNameFor(p.book, lang)} ${range(p)}` })
  }
  return parts.map(p => p.text).join(' · ')
}

// A leitura do dia para as telas que falam do que foi lido: o último trecho
// (o que a Reflexão usa) com o rótulo de tudo. null sem leitura no plano.
export function dayReading(entry, lang = 'pt') {
  const keys = planReadOf(entry)
  const passages = passagesOf(keys)
  if (!passages.length) return null
  const p = passages[passages.length - 1]
  const session = makeSession(0, p.book, p.chStart, p.chEnd, getChapterWords(p.book))
  return { book: p.book, bookEn: session.bookEn, chStart: p.chStart, chEnd: p.chEnd, words: session.words, label: readLabel(keys, lang) }
}

// O dia em que o plano pede a reflexão do fim de um livro não tem capítulo
// para ler: o dia guarda o livro (`bookReflection: "Êxodo"`), senão as telas
// mostravam o trecho SEGUINTE como lido ("Levítico 1–6", 2026-12-29).
export function withBookReflection(entry, book, done = true) {
  const { bookReflection, ...rest } = entry ?? {}
  if (done) return { ...rest, bookReflection: book }
  return bookReflection && bookReflection !== book ? entry : rest
}

// "Reflexão do livro de Êxodo".
export function bookReflectionLabel(book, lang = 'pt') {
  return book ? tr(lang, 'bookRecap.dayLabel', { book: bookNameFor(book, lang) }) : ''
}

// O que a pessoa fez hoje no passo da leitura: os capítulos lidos ou a
// reflexão do livro. '' quando o dia não registrou — a tela então não diz
// trecho nenhum, nunca o próximo do plano.
export function doneReadingLabel(entry, lang = 'pt') {
  return dayReading(entry, lang)?.label || bookReflectionLabel(entry?.bookReflection, lang)
}

// Marcar algo como lido completa a leitura de hoje quando o plano está na
// reflexão de um livro (`today`)? Só essa reflexão feita, ou a leitura do
// plano que a pessoa preferiu seguir; um capítulo avulso não.
export function bookReflectionDayComplete(today, set, plan = false) {
  return plan || set.has(`${today.book}:reflection`)
}

// ── De onde o plano recomeça ────────────────────────────────────────────

// O que conta como lido para DIVIDIR o plano em sessões. Enquanto a leitura
// de hoje não terminou, o que foi lido hoje não entra: o trecho do dia fica
// do mesmo tamanho até o fim. Terminada (inteira ou não), entra tudo, e o
// próximo trecho começa logo depois de onde a pessoa parou.
export function planBaseSet(planSet, entry) {
  const today = entry?.reading ? [] : planReadOf(entry).filter(k => planSet.has(k))
  if (!today.length) return planSet
  const base = new Set(planSet)
  for (const k of today) base.delete(k)
  return base
}

// ── A leitura capítulo a capítulo ───────────────────────────────────────

// Um capítulo do trecho, no mesmo formato de uma sessão do plano.
export function chapterSession(passage, chapter) {
  const one = makeSession(`${passage.book}:${chapter}`, passage.book, chapter, chapter, getChapterWords(passage.book))
  return { ...one, bookEn: one.bookEn ?? passage.bookEn ?? BOOK_EN_BY_PT[passage.book] }
}

// O trecho cortado no capítulo em que a pessoa parou. `whole`: o trecho
// inteiro (o plano por tema acha o texto por ele).
export function passageUpTo(passage, chapter) {
  const chEnd = Math.min(passage.chEnd, Math.max(passage.chStart, chapter))
  const { chapters: _all, ...rest } = passage
  return { ...rest, ...makeSession(passage.id, passage.book, passage.chStart, chEnd, getChapterWords(passage.book)), whole: passage.whole ?? passage }
}

// O trecho sem os primeiros capítulos lidos em outro dia (texto do plano por
// tema retomado): é dele que a Reflexão fala, o mesmo que o dia registra.
export function passageReadNow(passage, readSet, todayKeys = []) {
  if (passage.type === 'reflection') return passage
  const [first] = keysReadNow(Array.from({ length: passage.chEnd - passage.chStart + 1 }, (_, i) => `${passage.book}:${passage.chStart + i}`), readSet, todayKeys)
  const from = chapterOf(first).chapter
  return from === passage.chStart ? passage : { ...passage, ...makeSession(passage.id, passage.book, from, passage.chEnd, getChapterWords(passage.book)), whole: passage.whole ?? passage }
}

// Um trecho pelo que ele é, nunca pelo id: os ids são só a posição na
// divisão, e a divisão muda quando a pessoa lê, para antes ou troca o tempo.
export function passageKey(passage) {
  if (!passage) return ''
  return passage.type === 'reflection' ? `${passage.book}:reflection` : `${passage.book}:${passage.chStart}-${passage.chEnd}`
}

// O trecho seguinte do plano ("Continuar lendo"). `ordered`: a fila do plano
// (orderedPlanSessions). O trecho aberto pode já não estar na divisão — ela
// muda conforme a pessoa lê —, então a seguinte é a primeira por ler DEPOIS do
// fim dele: antes voltava ao capítulo que ela acabou de ler ("Êxodo 6–7"
// depois de Êxodo 4–6). Uma sessão que começa dentro do trecho entra cortada.
export function nextPlanEntry(ordered, passage) {
  const at = ordered.findIndex(e => passageKey(e.session) === passageKey(passage))
  if (at !== -1) return ordered[at + 1] ?? null
  if (!passage || passage.type === 'reflection') return ordered.find(e => e.session.status !== 'done') ?? null
  const isChapter = e => e.session.type !== 'reflection' && e.session.book === passage.book
  let last = -1
  ordered.forEach((e, i) => { if (isChapter(e) && e.session.chStart <= passage.chEnd && e.session.chEnd >= passage.chStart) last = i })
  const inside = ordered[last]
  if (inside && inside.session.chEnd > passage.chEnd && inside.session.status !== 'done') {
    const { chapters: _all, ...session } = inside.session
    return { ...inside, session: { ...session, ...makeSession(session.id, session.book, passage.chEnd + 1, session.chEnd, getChapterWords(session.book)) } }
  }
  return ordered.slice(last + 1).find(e => e.session.status !== 'done') ?? null
}

// Em qual capítulo o trecho abre: o primeiro por ler (todo lido, o primeiro).
export function firstUnreadChapter(passage, readSet) {
  for (let ch = passage.chStart; ch <= passage.chEnd; ch++) {
    if (!readSet?.has(`${passage.book}:${ch}`)) return ch
  }
  return passage.chStart
}

// Os capítulos do trecho que a pessoa já tinha lido em outro dia (o plano
// passa por cima deles). Trecho todo já lido: nenhum — é releitura.
export function alreadyReadChapters(passage, readSet, todayKeys = []) {
  const all = Array.from({ length: passage.chEnd - passage.chStart + 1 }, (_, i) => passage.chStart + i)
  const old = all.filter(ch => readSet?.has(`${passage.book}:${ch}`) && !todayKeys.includes(`${passage.book}:${ch}`))
  return old.length === all.length ? [] : old
}

// "Capítulo 2 de 4", o anterior e o próximo dentro do trecho (null na ponta).
// `skip`: os capítulos já lidos em outro dia (alreadyReadChapters), que a
// leitura pula; o capítulo aberto conta sempre.
export function chapterPlace(passage, chapter, skip = []) {
  const all = []
  for (let ch = passage.chStart; ch <= passage.chEnd; ch++) if (ch === chapter || !skip.includes(ch)) all.push(ch)
  const i = all.indexOf(chapter)
  return { n: i + 1, total: all.length, prev: all[i - 1] ?? null, next: all[i + 1] ?? null }
}

// "Terminar a leitura por aqui": até onde a pessoa pode dizer que leu.
//   through — até o fim do capítulo aberto (ou mais, se ela já tinha lido
//             adiante e voltou);
//   before  — parou no meio dele: até o último já lido do trecho; null se
//             hoje ainda não leu nenhum (`todayKeys`: os lidos hoje; o que
//             foi lido em outro dia não é "até onde você leu").
export function stopOptions(passage, chapter, readSet, todayKeys = null) {
  let far = passage.chStart - 1
  while (far < passage.chEnd && readSet?.has(`${passage.book}:${far + 1}`)) far++
  // Os últimos já eram lidos de outro dia: a pessoa parou no de antes deles.
  if (todayKeys?.some(k => k.startsWith(`${passage.book}:`))) {
    let mine = far
    while (mine >= passage.chStart && !todayKeys.includes(`${passage.book}:${mine}`)) mine--
    if (mine >= passage.chStart) far = mine
  }
  const through = Math.max(chapter, far)
  return { through, before: far >= passage.chStart && far < through && (!todayKeys || todayKeys.includes(`${passage.book}:${far}`)) ? far : null }
}

// Concluir um trecho fecha a leitura de hoje?
//   complete — tudo o que era de hoje está lido;
//   stop     — "Terminar a leitura por aqui", num texto de hoje (`inToday`);
//   openedOn — o dia em que a pessoa abriu o trecho. Virou a meia-noite no
//     meio da leitura: o plano já montou outro trecho para o dia novo, mas
//     quem leu o seu até o fim fez a leitura do dia em que terminou.
export function closesReadingDay({ complete, stop = false, inToday = false, openedOn = null, today }) {
  return complete || (inToday && (stop || (!!openedOn && openedOn !== today)))
}

// Encerrar um trecho fecha a leitura de HOJE quando ele é (parte d)a leitura
// de hoje — ler outro texto do plano conta no progresso, não no dia.
// `todayKeys`: os textos de hoje de um plano por tema ("Livro:a-b").
export function closesToday(passage, todaySession, todayKeys = null) {
  if (!passage || passage.chStart == null) return false
  const meets = (book, a, b) => book === passage.book && passage.chStart <= b && passage.chEnd >= a
  if (todayKeys?.length) {
    return todayKeys.some(k => {
      const i = k.lastIndexOf(':')
      const [a, b] = k.slice(i + 1).split('-').map(Number)
      return meets(k.slice(0, i), a, Number.isFinite(b) ? b : a)
    })
  }
  if (!todaySession || todaySession.needsThemePick || todaySession.type === 'reflection' || todaySession.chStart == null) return false
  return meets(todaySession.book, todaySession.chStart, todaySession.chEnd ?? todaySession.chStart)
}
