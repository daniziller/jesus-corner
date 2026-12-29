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
// encontra o por ler. Nenhuma sessão mistura os dois, então o trecho de hoje
// começa no primeiro capítulo por ler e tem o tamanho de um dia inteiro —
// pare onde parar, o plano segue dali (pedido dela, 2026-12-29). Sem isso a
// divisão era contada do capítulo 1, e quem parava no 38 de um trecho 37–40
// via 38–40 no cartão e 37–40 na leitura.
export function buildBookSessions(book, targetWords, startId, splitAt = null, readSet = null) {
  const chapterWords = getChapterWords(book)
  const sessions = []
  let id = startId
  let chunkStart = 1
  let chunkWords = 0
  const isRead = ch => !!readSet?.has(`${book}:${ch}`)
  chapterWords.forEach((words, i) => {
    const ch = i + 1
    if (chunkWords > 0 && (chunkWords + words > targetWords || ch === splitAt || isRead(ch) !== isRead(ch - 1))) {
      sessions.push(makeSession(id++, book, chunkStart, ch - 1, chapterWords))
      chunkStart = ch
      chunkWords = 0
    }
    chunkWords += words
  })
  sessions.push(makeSession(id++, book, chunkStart, chapterWords.length, chapterWords))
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
export function buildDynamicSessionsByBlock(readingMinutesPerDay, splitPoints = null, readSet = null) {
  const targetWords = readingMinutesPerDay ? readingMinutesPerDay * readingWpm() : 0
  const sessionsByBlock = {}
  for (const block of BIBLE_BLOCKS) {
    let nextId = 1
    const sessions = []
    for (const book of block.books) {
      const { sessions: bookSessions, nextId: n } = buildBookSessions(book, targetWords, nextId, splitPoints?.[book] ?? null, readSet)
      sessions.push(...bookSessions)
      nextId = n
    }
    sessionsByBlock[block.id] = sessions
  }
  return sessionsByBlock
}
