// Sugestão de "pergunta da semana" pro Plano do grupo — quadro 22d do
// redesign Bento. Mesmo espírito de api/generate-reflection-questions.js:
// GET guardado no cache compartilhado ai_shared_cache (a pergunta sugerida
// é igual pra quem abrir o mesmo capítulo — o líder sempre revisa/edita antes de publicar, ver README "a
// voz na Comunidade continua humana"). Exige só uma conta: gerar custa uma
// chamada de IA, e aberto qualquer um na internet podia disparar várias.
import { suggestWeeklyQuestion } from './_lib/ai.js'
import { meterAi, aiFailureResponse, ensureAiBudget } from './_lib/aiBudget.js'
import { readSharedCache, writeSharedCache, PRIVATE_CACHE_CONTROL } from './_lib/sharedCache.js'
import { requireCaller } from './_lib/caller.js'
import { BOOK_INFO } from '../src/data/bookInfo.js'
import { BOOK_INFO_EN } from '../src/data/bookInfo.en.js'
import { BIBLE_VERSIONS } from '../src/data/bibleVersions.js'
import { BIBLE_BLOCKS } from '../src/data/bibleBlocks.js'
import { fetchBookChapters } from './_lib/bibleText.js'

const BOOK_EN_BY_PT = Object.fromEntries(
  BIBLE_BLOCKS.flatMap(b => b.books.map((name, i) => [name, b.booksEn[i]]))
)
const VALID_BOOKS = new Set(BIBLE_BLOCKS.flatMap(b => b.books))
const MAX_CHAPTER_SPAN = 10 // mesma trava de generate-reflection-questions.js — só contra abuso

function chapterFullText(chapterData) {
  if (!chapterData?.verses) return null
  return Object.keys(chapterData.verses)
    .map(Number)
    .sort((a, b) => a - b)
    .map(v => chapterData.verses[String(v)])
    .join(' ')
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'method_not_allowed' })

  // Exige o Premium; o saldo no limite mensal de IA só é conferido se for
  // preciso gerar (abaixo) — o que já está no cache sai sem custo.
  const who = await requireCaller(req, res, { needsAI: true })
  if (!who) return

  const { book, chStart, chEnd, lang } = req.query
  const cleanLang = lang === 'en' ? 'en' : 'pt'
  const startNum = Number(chStart)
  const endNum = Number(chEnd ?? chStart)
  if (!book || !VALID_BOOKS.has(book) || !Number.isInteger(startNum) || !Number.isInteger(endNum) || startNum < 1 || endNum < startNum || endNum - startNum >= MAX_CHAPTER_SPAN) {
    return res.status(400).json({ error: 'invalid_passage' })
  }

  // Igual para quem abre os mesmos capítulos no mesmo idioma: o primeiro
  // líder paga a geração, os próximos recebem do cache
  // (api/_lib/sharedCache.js). Cada um ainda edita antes de publicar.
  const cacheKey = `${book}:${startNum}-${endNum}`
  const cached = await readSharedCache('weekly-question', cacheKey, cleanLang)
  if (cached?.question) {
    res.setHeader('Cache-Control', PRIVATE_CACHE_CONTROL)
    return res.status(200).json({ ok: true, question: cached.question })
  }
  if (!(await ensureAiBudget(res, who.caller.id))) return

  const bookNameForFolder = cleanLang === 'en' ? BOOK_EN_BY_PT[book] : book
  const versions = BIBLE_VERSIONS[cleanLang] ?? BIBLE_VERSIONS.pt
  const folder = versions[0].folder

  const chapters = await fetchBookChapters(folder, bookNameForFolder)
  if (!chapters) return res.status(400).json({ error: 'invalid_passage' })
  const chapterText = Array.from({ length: endNum - startNum + 1 }, (_, i) => chapterFullText(chapters[String(startNum + i)]))
    .filter(Boolean).join(' ')
  if (!chapterText) return res.status(400).json({ error: 'invalid_passage' })

  const bookInfoSource = cleanLang === 'en' ? BOOK_INFO_EN : BOOK_INFO
  const bookInfo = bookInfoSource[book] ?? null

  let question
  try {
    question = await meterAi(who.caller.id, 'pergunta-da-semana', () => suggestWeeklyQuestion({ book, chStart: startNum, chEnd: endNum, chapterText, bookInfo, lang: cleanLang }))
  } catch (err) {
    console.error('[suggest-weekly-question] AI call failed:', err.message)
    return aiFailureResponse(res, err)
  }

  await writeSharedCache('weekly-question', cacheKey, cleanLang, { question })
  res.setHeader('Cache-Control', PRIVATE_CACHE_CONTROL)
  return res.status(200).json({ ok: true, question })
}
