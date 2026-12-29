// Gera um plano de leitura por tema (IA) — a pessoa escolhe um título e
// descreve o escopo (ex: "textos sobre lidar com ansiedade e confiar em
// Deus"); este endpoint pede pra IA uma lista de passagens relevantes ao
// escopo (só livro + faixa de capítulos, nunca o texto em si), valida cada
// uma contra o texto bíblico real, funde as adjacentes/sobrepostas do mesmo
// livro (mergeAdjacentPassages) e devolve cada uma já com o tempo de
// leitura calculado (mesma heurística de palavras/minuto de sempre — ver
// SESSIONS_BY_PLAN/plano cronológico). Cada passagem final é um "texto" do
// plano — a pessoa escolhe quais ler a cada dia (ver
// src/themePlans/themeTexts.js/PlanScreen.jsx), não existe mais um "ritmo"
// dividindo isso em sessões de tamanho fixo. `paceId` ainda é aceito só
// como dica de tamanho pro prompt da IA (ver targetWords abaixo). Devolve o
// plano montado pro client salvar (ver src/themePlans/themePlansStore.js).
// Com `draftId` no pedido, o plano também fica guardado em study_drafts
// (api/_lib/studyDrafts.js) até a pessoa decidir o que fazer com ele.
import { createClient } from '@supabase/supabase-js'
import { findThemePassages } from './_lib/ai.js'
import { ensureAiBudget, meterAi, aiFailureResponse, isAiBudgetReached } from './_lib/aiBudget.js'
import { ALLOWED_STUDY_DAYS } from '../src/studies/studyDurationOptions.js'
import { fetchEntitlement } from './_lib/entitlement.js'
import { isAdminEmail } from './_lib/adminAuth.js'
import { waitUntil } from '@vercel/functions'
import { openStudyDraft, watchStudyDraftCancel, finishStudyDraft, failStudyDraft } from './_lib/studyDrafts.js'
import { readStudyQuota, recordStudyGeneration } from './_lib/studyQuota.js'
import { BIBLE_BLOCKS, WORDS_PER_MINUTE, PLANS } from '../src/data/bibleBlocks.js'
import { BIBLE_VERSIONS } from '../src/data/bibleVersions.js'
import { fetchBookChapters } from './_lib/bibleText.js'

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY

const ALLOWED_PACE_IDS = PLANS.map(p => p.id)
const MAX_TITLE_LENGTH = 60
const MAX_SCOPE_LENGTH = 200
// Igual ao MAX_CHAPTER_SPAN de api/generate-study-day.js: um dia maior que isso nunca é gerado.
const MAX_DAY_CHAPTERS = 10

// Nome canônico (pt, o mesmo usado em session.book em todo o app) -> nome
// em inglês — monta bookEn nas sessões geradas sem precisar pedir os dois
// idiomas pra IA (menos superfície pra alucinar).
const BOOK_EN_BY_PT = Object.fromEntries(
  BIBLE_BLOCKS.flatMap(b => b.books.map((name, i) => [name, b.booksEn[i]]))
)
const CANONICAL_BOOKS = Object.keys(BOOK_EN_BY_PT)

function wordCount(text) {
  return text.trim().split(/\s+/).filter(Boolean).length
}

function chapterWordCount(chapterData) {
  if (!chapterData?.verses) return 0
  return Object.values(chapterData.verses).reduce((sum, v) => sum + wordCount(v), 0)
}

function buildText(id, book, chStart, chEnd, reason, words) {
  const bookEn = BOOK_EN_BY_PT[book]
  const range = chStart === chEnd ? `${chStart}` : `${chStart}–${chEnd}`
  return {
    id,
    book,
    bookEn,
    chStart,
    chEnd,
    title: `${book} ${range}`,
    titleEn: `${bookEn} ${range}`,
    passage: `${book} ${range}`,
    passageEn: `${bookEn} ${range}`,
    reason,
    words,
    minutes: Math.max(1, Math.round(words / WORDS_PER_MINUTE)),
    status: 'pending',
  }
}

export default function handler(req, res) {
  // A função continua viva até o fim mesmo que a conexão caia no meio.
  const work = generatePlan(req, res)
  waitUntil(work.catch(() => {}))
  return work
}

async function generatePlan(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })

  const authHeader = req.headers.authorization
  if (!authHeader) return res.status(401).json({ error: 'unauthorized' })

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data: userData, error: userErr } = await supabase.auth.getUser()
  if (userErr || !userData?.user) return res.status(401).json({ error: 'unauthorized' })
  const caller = userData.user

  // Primeiro endpoint que gera custo de IA por chamada — reconfere
  // assinatura no servidor (mesma lógica de isPremiumActive, ver
  // src/billing/subscriptionStore.js) em vez de confiar só na trava
  // client-side, que qualquer um consegue contornar chamando a API direto.
  // Recurso de IA — reconfere no servidor (não confia só na trava do
  // client) e exige o tier Premium + IA.
  const ent = await fetchEntitlement(supabase, caller.id)
  if (!ent.hasAI) return res.status(403).json({ error: 'subscription_required' })
  // Limite mensal de IA por pessoa (api/_lib/aiBudget.js).
  if (!(await ensureAiBudget(res, caller.id))) return

  // Limite de 4 estudos por mês, por conta (regra 4 §3) — reconfere aqui,
  // não confia só na trava do client. Cota é POR CONTA, não por
  // mecanismo: soma este endpoint e api/generate-study.js. Desde
  // 2026-12-09 conta cada GERAÇÃO que deu certo (Refazer e proposta não
  // salva também), em study_generations_monthly (api/_lib/studyQuota.js) —
  // antes contava a lista salva, e apagar um estudo devolvia a vaga. Conta
  // admin (api/_lib/adminAuth.js) fica de fora do limite — usa a função
  // pra testar sem esperar o mês virar.
  const countsTowardQuota = !isAdminEmail(caller.email)
  if (countsTowardQuota) {
    // Os salvos entram só como piso da virada (o que foi criado neste mês
    // antes da contagem por geração existir).
    const { data: userRow } = await supabase
      .from('user_data')
      .select('theme_plans, ai_studies')
      .eq('user_id', caller.id)
      .maybeSingle()
    const quota = await readStudyQuota(caller.id, [...(userRow?.theme_plans ?? []), ...(userRow?.ai_studies ?? [])])
    if (quota.exhausted) {
      return res.status(429).json({ error: 'plan_limit_reached' })
    }
  }

  // Quadro 22a/35d: só um campo de texto livre (o assunto) — não existe
  // mais título digitado à parte; a IA propõe o título junto com o resto
  // (ver buildThemePassagesSchema em api/_lib/ai.js). `days` (turno 35,
  // 35d "Duração") é quantos dias o plano tem — a proposta final (35e)
  // mostra uma linha por dia, então o schema da IA mira nesse número.
  const { scope, paceId, lang, days, draftId: askedDraftId, format, publicToBank } = req.body ?? {}
  const cleanScope = (scope ?? '').trim()
  if (!cleanScope || cleanScope.length > MAX_SCOPE_LENGTH) {
    return res.status(400).json({ error: 'invalid_scope' })
  }
  if (!ALLOWED_PACE_IDS.includes(paceId)) {
    return res.status(400).json({ error: 'invalid_pace' })
  }
  const cleanDays = ALLOWED_STUDY_DAYS.includes(days) ? days : null
  if (!cleanDays) {
    return res.status(400).json({ error: 'invalid_days' })
  }
  const cleanLang = lang === 'en' ? 'en' : 'pt'
  const folder = BIBLE_VERSIONS[cleanLang][0].folder
  const pace = PLANS.find(p => p.id === paceId)
  // Só usado como dica de tamanho pro prompt da IA (ver buildSizeInstruction
  // em api/_lib/ai.js) — o client sempre manda 'standard' aqui, já que não
  // existe mais ritmo escolhido pela pessoa pra plano por tema.
  const targetWords = pace.readingMinutes == null ? 0 : pace.readingMinutes * WORDS_PER_MINUTE

  // "Cancelar" na espera do estudo: a geração para de verdade (o sinal vai
  // até a chamada ao modelo) e a vaga do mês NÃO é gasta. O app avisa pela
  // linha do estudo (study_drafts, status 'cancelled'); a conexão cair
  // (tela bloqueada, sem internet) não interrompe nada, porque o estudo
  // pronto fica guardado e o app busca na volta.
  // Sem linha (app antigo, banco fora), vale a regra de antes: a conexão
  // cair é o único sinal de que a pessoa desistiu. `res` 'close' antes de a
  // resposta terminar é a desconexão numa function Node; 'aborted' cobre
  // Node antigo.
  const draftId = await openStudyDraft({ id: askedDraftId, userId: caller.id, scope: cleanScope, format, days: cleanDays, publicToBank })
  const clientGone = new AbortController()
  const onClientGone = () => {
    if (draftId) return
    if (!res.writableEnded) clientGone.abort()
  }
  req.on?.('aborted', onClientGone)
  res.on?.('close', onClientGone)
  const stopWatching = watchStudyDraftCancel(draftId, () => clientGone.abort())

  let passages, overview, aiTitle
  try {
    const aiResult = await meterAi(caller.id, 'plano-por-tema', () => findThemePassages(cleanScope, CANONICAL_BOOKS, cleanLang, targetWords, cleanDays, { signal: clientGone.signal }))
    passages = aiResult.passages
    overview = (aiResult.overview ?? '').trim()
    // Cap defensivo — a IA já recebe a instrução de ser curta, mas isso
    // nunca é a única linha de defesa contra um campo maior do que a UI
    // (22a, um título só, sem quebra de linha) espera exibir.
    aiTitle = (aiResult.title ?? '').trim().slice(0, MAX_TITLE_LENGTH)
  } catch (err) {
    stopWatching()
    if (clientGone.signal.aborted) {
      // Quem pediu cancelou antes do fim: sem resposta pra dar e sem vaga
      // gasta (recordStudyGeneration só roda lá embaixo).
      console.warn('[generate-theme-plan] cancelado por quem pediu antes do fim da geração')
      if (!res.writableEnded) res.end()
      return
    }
    console.error('[generate-theme-plan] AI call failed:', err.message)
    await failStudyDraft(draftId, isAiBudgetReached(err) ? 'ai_budget_reached' : 'ai_generation_failed')
    return aiFailureResponse(res, err)
  }

  // Passagens validadas (livro + faixa de capítulos JÁ dentro do range
  // real, sem o texto em si). Busca o texto de todos os livros citados EM
  // PARALELO (Promise.all) em vez de um de cada vez — com até 20 passagens
  // em livros diferentes, sequencial somava vários segundos à toa.
  const canonicalPassages = passages.filter(p => CANONICAL_BOOKS.includes(p.book))
  const bookDataByPassage = await Promise.all(
    canonicalPassages.map(p => {
      // O arquivo de texto de cada versão é nomeado no idioma DELA (ex:
      // pt-nvt/mateus.json, en-nlt/matthew.json) — não sempre pelo nome
      // canônico (pt) que a IA devolveu, senão a busca falha pra en-nlt.
      const bookNameForFolder = cleanLang === 'en' ? BOOK_EN_BY_PT[p.book] : p.book
      return fetchBookChapters(folder, bookNameForFolder)
    })
  )

  const validatedPassages = []
  canonicalPassages.forEach((p, i) => {
    const bookData = bookDataByPassage[i]
    if (!bookData) return

    // Prende chStart/chEnd dentro da faixa real de capítulos do livro —
    // a IA pode errar o número, o livro em si (já filtrado acima) não.
    const availableChapters = Object.keys(bookData).map(Number).sort((a, b) => a - b)
    const maxChapter = availableChapters[availableChapters.length - 1]
    if (!maxChapter) return
    const chStart = Math.max(1, Math.min(Math.round(p.chStart) || 1, maxChapter))
    // No máximo MAX_DAY_CHAPTERS capítulos por dia: acima disso o dia nunca
    // conseguia ser gerado depois (api/generate-study-day.js recusa a faixa).
    const chEnd = Math.min(chStart + MAX_DAY_CHAPTERS - 1, Math.max(chStart, Math.min(Math.round(p.chEnd) || chStart, maxChapter)))
    // Mesma passagem repetida pela IA não vira dois dias iguais.
    if (validatedPassages.some(v => v.book === p.book && v.chStart === chStart && v.chEnd === chEnd)) return
    validatedPassages.push({ book: p.book, chStart, chEnd, reason: p.reason })
  })

  if (validatedPassages.length === 0) {
    stopWatching()
    await failStudyDraft(draftId, 'no_valid_passages')
    return res.status(502).json({ error: 'no_valid_passages' })
  }

  // Cada passagem da IA é UM dia do estudo (a pessoa escolheu a duração).
  // Antes as adjacentes do mesmo livro eram fundidas ("Mateus 5" + "Mateus
  // 6" = 1 dia): o estudo saía com menos dias que o pedido e, fundindo
  // muitos, com um dia grande demais pra ser gerado.
  const mergedPassages = validatedPassages

  // Mesmos livros já buscados (e em cache) na validação acima — em paralelo
  // de novo, mas na prática já resolve na hora (mesma promise cacheada).
  const bookDataByMerged = await Promise.all(
    mergedPassages.map(p => {
      const bookNameForFolder = cleanLang === 'en' ? BOOK_EN_BY_PT[p.book] : p.book
      return fetchBookChapters(folder, bookNameForFolder)
    })
  )
  const texts = mergedPassages.map((p, i) => {
    const bookData = bookDataByMerged[i]
    let words = 0
    for (let ch = p.chStart; ch <= p.chEnd; ch++) {
      words += chapterWordCount(bookData[String(ch)])
    }
    return buildText(i + 1, p.book, p.chStart, p.chEnd, p.reason, words)
  })

  const plan = {
    id: `theme-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: aiTitle || cleanScope.slice(0, MAX_TITLE_LENGTH),
    scope: cleanScope,
    overview,
    lang: cleanLang,
    createdAt: new Date().toISOString(),
    // `days` pedido (35d) — pode ser maior que passages.length de verdade
    // (ver comentário em buildThemePassagesSchema, api/_lib/ai.js: um tema
    // estreito às vezes não sustenta o número pedido; o cliente (35e)
    // mostra o total REAL, nunca finge o pedido original).
    days: cleanDays,
    passages: texts,
  }

  // Guarda o estudo pronto. Se a pessoa cancelou até aqui, ele não vai
  // aparecer para ela: sai sem gastar a vaga.
  stopWatching()
  if (draftId && await finishStudyDraft(draftId, plan) === 'cancelled') {
    console.warn('[generate-theme-plan] cancelado por quem pediu, com o estudo já montado')
    if (!res.writableEnded) res.end()
    return
  }

  // Deu certo: gasta uma vaga do mês (mesmo que a pessoa nunca salve).
  if (countsTowardQuota) await recordStudyGeneration(caller.id, 'plano-por-tema')
  return res.status(200).json({ ok: true, plan })
}
