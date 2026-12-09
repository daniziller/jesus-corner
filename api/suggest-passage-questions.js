// Sugestões de pergunta pro menu "Perguntar" (tela 10a do redesign Bento,
// ver design_handoff_jesus_corner/ADENDO-identidade-e-IA.md): três chips
// gerados pro trecho selecionado. Mesmo molde de api/generate-chapter-
// context.js — GET, porque o trecho é o mesmo pra quem quer que o
// selecione: o cache é a tabela ai_shared_cache (api/_lib/sharedCache.js),
// a primeira pessoa a selecionar um trecho paga a geração e as próximas
// recebem de lá, sem gastar o próprio limite. Gerar exige conta com o plano com IA (requireCaller): sem isso,
// qualquer um na internet disparava chamadas pagas variando a URL.
import { suggestPassageQuestions } from './_lib/ai.js'
import { meterAi, aiFailureResponse, ensureAiBudget } from './_lib/aiBudget.js'
import { readSharedCache, writeSharedCache, PRIVATE_CACHE_CONTROL } from './_lib/sharedCache.js'
import { requireCaller } from './_lib/caller.js'
import { BIBLE_VERSIONS } from '../src/data/bibleVersions.js'
import { BIBLE_BLOCKS } from '../src/data/bibleBlocks.js'
import { fetchBookChapters } from './_lib/bibleText.js'

const BOOK_EN_BY_PT = Object.fromEntries(
  BIBLE_BLOCKS.flatMap(b => b.books.map((name, i) => [name, b.booksEn[i]]))
)
const VALID_BOOKS = new Set(BIBLE_BLOCKS.flatMap(b => b.books))

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'method_not_allowed' })

  // O menu "Perguntar" só aparece pra quem tem o plano com IA (ver
  // ReadingBlockView); quem chama sem ele cai nas três sugestões fixas.
  // Exige o Premium; o saldo no limite mensal de IA só é conferido se for
  // preciso gerar (abaixo) — o que já está no cache sai sem custo.
  const who = await requireCaller(req, res, { needsAI: true })
  if (!who) return

  const { book, chapter, verseStart, verseEnd, lang } = req.query
  const cleanLang = lang === 'en' ? 'en' : 'pt'
  const chapterNum = Number(chapter)
  const vs = Number(verseStart)
  const ve = Number(verseEnd ?? verseStart)
  if (!book || !VALID_BOOKS.has(book) || !Number.isInteger(chapterNum) || chapterNum < 1
    || !Number.isInteger(vs) || !Number.isInteger(ve) || vs < 1 || ve < vs || ve - vs > 30) {
    return res.status(400).json({ error: 'invalid_passage' })
  }

  // Igual para quem seleciona o mesmo trecho no mesmo idioma: a primeira
  // pessoa paga a geração, as próximas recebem do cache
  // (api/_lib/sharedCache.js).
  const cacheKey = `${book}:${chapterNum}:${vs}-${ve}`
  const cached = await readSharedCache('passage-questions', cacheKey, cleanLang)
  if (cached?.questions) {
    res.setHeader('Cache-Control', PRIVATE_CACHE_CONTROL)
    return res.status(200).json({ ok: true, questions: cached.questions })
  }
  if (!(await ensureAiBudget(res, who.caller.id))) return

  const bookNameForFolder = cleanLang === 'en' ? BOOK_EN_BY_PT[book] : book
  const versions = BIBLE_VERSIONS[cleanLang] ?? BIBLE_VERSIONS.pt
  const folder = versions[0].folder

  const chapters = await fetchBookChapters(folder, bookNameForFolder)
  const verses = chapters?.[String(chapterNum)]?.verses
  if (!verses) return res.status(400).json({ error: 'invalid_passage' })
  const passageText = Array.from({ length: ve - vs + 1 }, (_, i) => verses[String(vs + i)]).filter(Boolean).join(' ')
  if (!passageText) return res.status(400).json({ error: 'invalid_passage' })

  let result
  try {
    result = await meterAi(who.caller.id, 'sugestoes-de-pergunta', () => suggestPassageQuestions({ book, chapter: chapterNum, verseRange: vs === ve ? `${vs}` : `${vs}-${ve}`, passageText, lang: cleanLang }))
  } catch (err) {
    console.error('[suggest-passage-questions] AI call failed:', err.message)
    return aiFailureResponse(res, err)
  }

  await writeSharedCache('passage-questions', cacheKey, cleanLang, { questions: result.questions })
  res.setHeader('Cache-Control', PRIVATE_CACHE_CONTROL)
  return res.status(200).json({ ok: true, questions: result.questions })
}
