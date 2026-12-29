// Divisão de um livro em sessões de ~targetWords cada, capítulo a capítulo,
// sem nunca combinar dois livros na mesma sessão — a mesma heurística
// palavras/minuto de sempre (WORDS_PER_MINUTE), calculada em memória a
// partir da contagem de palavras por capítulo (chapterWordCounts.js), sem
// banco de dados nem IA.
//
// Extraído de chronologicalPlan.js (Bloco 4 do redesign, item 6 da seção 5
// — "reading_minutes vira a fonte real da leitura") pra ser reaproveitado
// por QUALQUER ordem de livros, não só a cronológica: o plano fixo
// (canônico) agora também gera sua divisão em sessões dinamicamente, a
// partir dos minutos reais salvos pela pessoa (ver stepMinutesStore.js e
// buildDynamicSessionsByBlock abaixo), em vez dos 4 ritmos fixos
// (Leve/Padrão/Intensivo — SESSIONS_BY_PLAN em bibleBlocks.js, mantido só
// pelo plano Livre e por compatibilidade de quem ainda não migrou).
import { BIBLE_BLOCKS } from './bibleBlocks.js'
import { readingWpm } from '../plan/readingSpeed.js'
import { getChapterWords } from './chapterWordCounts.js'

export const BOOK_EN_BY_PT = Object.fromEntries(
  BIBLE_BLOCKS.flatMap(b => b.books.map((name, i) => [name, b.booksEn[i]]))
)

export function makeSession(id, book, chStart, chEnd, chapterWords) {
  const bookEn = BOOK_EN_BY_PT[book]
  const range = chStart === chEnd ? `${chStart}` : `${chStart}–${chEnd}`
  const words = chapterWords.slice(chStart - 1, chEnd).reduce((s, w) => s + w, 0)
  return {
    id, book, bookEn, books: [book],
    title: `${book} ${range}`, titleEn: `${bookEn} ${range}`,
    passage: `${book} ${range}`, passageEn: `${bookEn} ${range}`,
    words, minutes: Math.max(1, Math.round(words / readingWpm())),
    chStart, chEnd,
  }
}

export function makeReflectionSession(id, book) {
  const bookEn = BOOK_EN_BY_PT[book]
  return {
    id, book, bookEn, books: [book],
    title: `Reflexão: ${book}`, titleEn: `Reflection: ${bookEn}`,
    passage: '4 perguntas de reflexão', passageEn: '4 reflection questions',
    words: 0, minutes: 10, type: 'reflection',
  }
}

// targetWords 0 (ex: sem preferência de tempo salva ainda) nunca agrupa 2
// capítulos numa sessão só — a 1ª condição do chunking ("chunkWords > 0") só
// passa depois de já ter fechado o capítulo anterior — resultando em
// exatamente 1 sessão por capítulo, igual ao plano Livre de sempre.
//
// `splitAt` (o ponto de partida do plano, quando cai no meio do livro): a
// divisão recomeça naquele capítulo — nenhuma sessão mistura o que vem
// antes do ponto de partida com o que vem depois, então a sessão de hoje
// começa exatamente onde a pessoa escolheu.
//
// `readSet` (o que já foi lido): a divisão também recomeça onde o lido
// encontra o por ler. O trecho de hoje começa (e termina) num capítulo por
// ler e tem o tamanho de um dia inteiro — pare onde parar, o plano segue dali
// (pedido dela, 2026-12-29). Sem isso a divisão era contada do capítulo 1, e
// quem parava no 38 de um trecho 37–40 via 38–40 no cartão e 37–40 na leitura.
// Poucos capítulos já lidos NO MEIO (lidos soltos, na aba Bíblia) não cortam
// o trecho: ele passa por cima deles, sem contar as palavras deles ("Êxodo 1,
// 3–4"). Cortar ali dava um dia de 2 minutos e empurrava a data de término.
export const MAX_READ_GAP = 3

// "Êxodo 1, 3–4": o nome do livro com os capítulos por ler do trecho.
export const chapterRunsLabel = runs => runs.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(', ')

// Uma sessão só com `chapters` (em ordem). Com já lidos no meio, leva a lista
// (`chapters`) e as palavras só deles.
function makePartialSession(id, book, chapters, chapterWords) {
  const whole = makeSession(id, book, chapters[0], chapters[chapters.length - 1], chapterWords)
  if (chapters.length === whole.chEnd - whole.chStart + 1) return whole
  const runs = []
  for (const ch of chapters) {
    const last = runs[runs.length - 1]
    if (last && last[1] === ch - 1) last[1] = ch
    else runs.push([ch, ch])
  }
  const words = chapters.reduce((sum, ch) => sum + chapterWords[ch - 1], 0)
  const title = `${book} ${chapterRunsLabel(runs)}`
  const titleEn = `${whole.bookEn} ${chapterRunsLabel(runs)}`
  return { ...whole, title, titleEn, passage: title, passageEn: titleEn, words, minutes: Math.max(1, Math.round(words / readingWpm())), chapters }
}

// `dayCuts` (lendo com o grupo, groupPlanMath.js): os capítulos em que começa
// um dia novo de leitura. O que falta ler é dividido só neles — o tamanho de
// cada dia vem da data do grupo, não do tempo da pessoa.
export function buildBookSessions(book, targetWords, startId, splitAt = null, readSet = null, dayCuts = null) {
  const chapterWords = getChapterWords(book)
  const sessions = []
  let id = startId
  // `chunk`: os capítulos que contam da sessão em montagem (todos lidos ou
  // todos por ler); `gap`: os já lidos logo depois dela, que só ficam dentro
  // se o próximo por ler ainda couber.
  let chunk = []
  let chunkWords = 0
  let chunkRead = false
  let gap = []
  const isRead = ch => !!readSet?.has(`${book}:${ch}`)
  const target = () => (dayCuts && !chunkRead ? Infinity : targetWords)
  const start = (chapters, read) => {
    chunk = []
    chunkWords = 0
    chunkRead = read
    for (const ch of chapters) add(ch)
  }
  const close = () => { if (chunk.length) sessions.push(makePartialSession(id++, book, chunk, chapterWords)) }
  function add(ch) {
    const words = chapterWords[ch - 1]
    if (chunkWords > 0 && chunkWords + words > target()) { close(); chunk = []; chunkWords = 0 }
    chunk.push(ch)
    chunkWords += words
  }
  // O que veio depois da sessão e não entrou nela vira sessão própria.
  const closeGap = () => {
    close()
    if (gap.length) { start(gap, true); close() }
    gap = []
  }
  chapterWords.forEach((words, i) => {
    const ch = i + 1
    const read = isRead(ch)
    if (ch === splitAt || (!read && dayCuts?.has(ch))) { closeGap(); start([ch], read); return }
    if (!chunk.length) { start([ch], read); return }
    if (read === chunkRead) {
      if (gap.length && chunkWords + words > target()) { closeGap(); start([ch], read); return }
      gap = []
      add(ch)
      return
    }
    // Começou a ler um trecho por ler depois de lidos: sessão nova.
    if (!read) { closeGap(); start([ch], false); return }
    gap.push(ch)
    if (gap.length > MAX_READ_GAP) {
      close()
      const run = gap
      gap = []
      start(run, true)
    }
  })
  closeGap()
  sessions.push(makeReflectionSession(id++, book))
  return { sessions, nextId: id }
}

// Sessões do plano fixo (canônico, os 8 blocos de sempre) divididas pelos
// minutos de leitura REAIS da pessoa (readingMinutesPerDay), em vez dos 4
// ritmos fixos — item 2/6 da seção 5 (Bloco 4, decisão tomada com a
// autora: minutos livres substituem Leve/Padrão/Intensivo como fonte real
// do tamanho da sessão). null/0 cai no comportamento do plano Livre (1
// sessão por capítulo, sem meta de tempo).
// `splitPoints` ({ [livro]: capítulo }): onde a divisão de um livro
// recomeça (ver buildBookSessions). `readSet`: idem, onde o lido termina.
// `dayCuts` ({ [livro]: Set }): idem, os dias da leitura do grupo.
export function buildDynamicSessionsByBlock(readingMinutesPerDay, splitPoints = null, readSet = null, dayCuts = null) {
  const targetWords = readingMinutesPerDay ? readingMinutesPerDay * readingWpm() : 0
  const sessionsByBlock = {}
  for (const block of BIBLE_BLOCKS) {
    let nextId = 1
    const sessions = []
    for (const book of block.books) {
      const { sessions: bookSessions, nextId: n } = buildBookSessions(book, targetWords, nextId, splitPoints?.[book] ?? null, readSet, dayCuts?.[book] ?? null)
      sessions.push(...bookSessions)
      nextId = n
    }
    sessionsByBlock[block.id] = sessions
  }
  return sessionsByBlock
}
