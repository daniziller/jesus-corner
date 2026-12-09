// Fecho da leitura — tela 37e do pacote 36-37 (ver
// handoff-passos-36-37/HANDOFF-36-37-passos.md). Mesmo espírito de
// api/generate-chapter-context.js/generate-reflection-questions.js: GET
// com conta, guardado no cache compartilhado ai_shared_cache (o conteúdo é
// igual pra quem leu o mesmo trecho — implicação técnica 6 do antigo
// ADENDO-identidade-e-IA.md, reaproveitada aqui). Regra do handoff ("toda referência gerada passa
// pela checagem contra o texto da versão do usuário antes de aparecer"):
// pickMoments() (_lib/readingSummaryCheck.js) confere cada "momento"
// contra o texto bíblico real ANTES de devolver — um momento que não bate
// sai; com menos de 2 certos, a resposta é descartada (502) e não sai
// meio-verificada (mesmo espírito de verifyCitation em
// api/ask-about-passage.js).
import { generateReadingSummary } from './_lib/ai.js'
import { meterAi, aiFailureResponse, isAiBudgetReached, ensureAiBudget } from './_lib/aiBudget.js'
import { readSharedCache, writeSharedCache, PRIVATE_CACHE_CONTROL } from './_lib/sharedCache.js'
import { requireCaller } from './_lib/caller.js'
import { pickMoments, summaryHasText, verificationReport } from './_lib/readingSummaryCheck.js'
import { describeAiFailure } from './_lib/aiErrorReport.js'
import { BOOK_INFO } from '../src/data/bookInfo.js'
import { BOOK_INFO_EN } from '../src/data/bookInfo.en.js'
import { BIBLE_VERSIONS } from '../src/data/bibleVersions.js'
import { BIBLE_BLOCKS } from '../src/data/bibleBlocks.js'
import { fetchBookChapters } from './_lib/bibleText.js'

const BOOK_EN_BY_PT = Object.fromEntries(
  BIBLE_BLOCKS.flatMap(b => b.books.map((name, i) => [name, b.booksEn[i]]))
)
const VALID_BOOKS = new Set(BIBLE_BLOCKS.flatMap(b => b.books))
const MAX_CHAPTER_SPAN = 10 // mesma trava de generate-reflection-questions.js — sessões de leitura nunca passam disso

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

  // Ver o fecho exige o Premium; o saldo no limite mensal de IA só é
  // conferido se for preciso gerar (abaixo) — o que já está no cache
  // compartilhado sai sem custo.
  const who = await requireCaller(req, res, { needsAI: true })
  if (!who) return

  const { book, chStart, chEnd, lang } = req.query
  const cleanLang = lang === 'en' ? 'en' : 'pt'
  const startNum = Number(chStart)
  const endNum = Number(chEnd ?? chStart)
  if (!book || !VALID_BOOKS.has(book) || !Number.isInteger(startNum) || !Number.isInteger(endNum) || startNum < 1 || endNum < startNum || endNum - startNum >= MAX_CHAPTER_SPAN) {
    return res.status(400).json({ error: 'invalid_passage' })
  }

  // Igual para quem lê o mesmo trecho no mesmo idioma: a primeira pessoa
  // paga a geração, as próximas recebem do cache (api/_lib/sharedCache.js).
  const cacheKey = `${book}:${startNum}-${endNum}`
  const cached = await readSharedCache('reading-summary', cacheKey, cleanLang)
  if (cached) {
    res.setHeader('Cache-Control', PRIVATE_CACHE_CONTROL)
    return res.status(200).json({ ok: true, summary: cached })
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

  // Duas tentativas: a IA às vezes devolve fora do formato ou com uma
  // faixa de versículos que não existe — a segunda chamada costuma vir
  // certa. Cada momento é conferido contra o texto real
  // (readingSummaryCheck.js); os ruins saem, e o fecho vale com 2 ou 3.
  let result = null
  for (let attempt = 1; attempt <= 2 && !result; attempt++) {
    let candidate
    try {
      candidate = await meterAi(who.caller.id, 'resumo-da-leitura', () => generateReadingSummary({ book, chStart: startNum, chEnd: endNum, chapterText, bookInfo, lang: cleanLang }))
    } catch (err) {
      // O teto do mês (reserva recusada): tentar de novo não adianta.
      if (isAiBudgetReached(err)) return aiFailureResponse(res, err)
      // Só a forma do problema (qual regra do formato falhou), nunca o texto gerado.
      console.error(`[generate-reading-summary] AI call failed (attempt ${attempt}) ${book} ${startNum}-${endNum} ${cleanLang}: ${describeAiFailure(err)}`)
      continue
    }
    const moments = pickMoments(candidate?.moments, chapters, startNum, endNum)
    if (moments && summaryHasText(candidate)) result = { ...candidate, moments }
    else console.error(`[generate-reading-summary] response failed verification (attempt ${attempt}) ${book} ${startNum}-${endNum} ${cleanLang}: ${verificationReport(candidate, chapters, startNum, endNum)}`)
  }
  if (!result) return res.status(502).json({ error: 'ai_generation_failed' })

  // Só o que passou pela conferência dos momentos entra no cache.
  await writeSharedCache('reading-summary', cacheKey, cleanLang, result)
  res.setHeader('Cache-Control', PRIVATE_CACHE_CONTROL)
  return res.status(200).json({ ok: true, summary: result })
}
