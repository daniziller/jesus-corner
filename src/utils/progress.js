import { BIBLE_BLOCKS, PLANS, SESSIONS_BY_PLAN } from '../data/bibleBlocks.js'
import { buildDynamicSessionsByBlock } from '../data/dynamicSessions.js'

// Ordem de percurso dos 8 blocos temáticos — 'ot_first' (padrão, sempre foi
// assim) ou 'nt_first' (sugestão do onboarding pra quem nunca leu a Bíblia,
// ver src/screens/AuthScreen.jsx). BIBLE_BLOCKS (metadados) não muda; só a
// ordem em que deriveProgress percorre os ids muda. Como completed_keys é
// guardado por livro:capítulo (sessionKeys, abaixo) e a numeração "Sessão X
// de Y" é por bloco (não um índice global), reordenar é seguro mesmo pra
// quem já tem progresso salvo.
const OT_FIRST_ORDER = [1, 2, 3, 4, 5, 6, 7, 8]
const NT_FIRST_ORDER = [5, 6, 7, 8, 1, 2, 3, 4]

// Os 8 blocos na ordem de percurso escolhida.
export function orderedBibleBlocks(readingOrder = 'ot_first') {
  const blockOrder = readingOrder === 'nt_first' ? NT_FIRST_ORDER : OT_FIRST_ORDER
  return blockOrder.map(id => BIBLE_BLOCKS.find(b => b.id === id))
}

// Chaves de progresso de uma sessão: capítulos individuais do livro (para
// sessões de leitura) ou uma chave única de reflexão (para a sessão que
// fecha o livro). Guardar por CAPÍTULO — não por id de sessão — é o que
// permite trocar de plano (Leve/Padrão/Intensivo) sem perder o que já foi
// lido: um mesmo capítulo pode cair em sessões diferentes em cada plano.
export function sessionKeys(session) {
  if (session.type === 'reflection') return [`${session.book}:reflection`]
  const keys = []
  for (let ch = session.chStart; ch <= session.chEnd; ch++) keys.push(`${session.book}:${ch}`)
  return keys
}

function isSessionDone(session, completedSet) {
  return sessionKeys(session).every(k => completedSet.has(k))
}

// A partir do conjunto de capítulos/reflexões já concluídos por um usuário e
// do plano escolhido (que define o TAMANHO das sessões — a ideia é sempre
// "1 sessão = 1 dia"), calcula o status de cada sessão (done/pending, com a
// primeira pendente destacada como "current") e o percentual de cada bloco.
// Todos os blocos e sessões ficam sempre acessíveis.
//
// readingMinutesPerDay (Bloco 4 do redesign, item 2/6 da seção 5) — quando
// presente (número, incl. 0), o plano fixo/canônico usa esse número REAL
// (ver stepMinutesStore.js) pra dividir as sessões dinamicamente
// (dynamicSessions.js), no lugar dos 4 ritmos fixos de SESSIONS_BY_PLAN
// (Leve/Padrão/Intensivo — mantidos só pro plano 'free', usado na
// navegação livre da aba Bíblia, e por planos/estudos por tema, que
// continuam com sua própria divisão). undefined/null preserva o
// comportamento antigo por planId, pra quem chama sem essa migração
// (ex: planos por tema, cronológico, cada um com sua própria fonte).
//
// splitPoints ({ [livro]: capítulo }) — o ponto de partida do plano, quando
// cai no meio de um livro: a divisão em sessões recomeça ali (ver
// buildBookSessions em dynamicSessions.js).
//
// readSet — o que já estava lido, para a divisão seguir de onde a pessoa
// está (planBaseSet, plan/dayReadingMath.js). É o plano dela: quem ainda não
// escolheu minutos usa os do ritmo (o Livre, um capítulo por vez) em vez da
// divisão pronta, que é contada do capítulo 1.
//
// dayCuts — lendo com o grupo, onde começa cada dia de leitura
// (groupPlanMath.js).
export function deriveProgress(completedSet, planId, readingOrder = 'ot_first', readingMinutesPerDay = null, splitPoints = null, readSet = null, dayCuts = null) {
  const minutes = readingMinutesPerDay ?? (readSet ? (PLANS.find(p => p.id === planId) ?? PLANS.find(p => p.id === 'standard')).readingMinutes ?? 0 : null)
  const sessionsSource = minutes !== null
    ? buildDynamicSessionsByBlock(minutes, splitPoints, readSet, dayCuts)
    : SESSIONS_BY_PLAN[planId] ?? SESSIONS_BY_PLAN.standard
  const orderedBlocks = orderedBibleBlocks(readingOrder)
  const blocks = []
  const sessionsByBlock = {}

  for (const block of orderedBlocks) {
    const staticSessions = sessionsSource[block.id]
    let doneCount = 0
    let anyChapterDone = false

    const sessions = staticSessions.map(s => {
      const isDone = isSessionDone(s, completedSet)
      if (isDone) doneCount++
      if (!anyChapterDone && sessionKeys(s).some(k => completedSet.has(k))) anyChapterDone = true
      return { ...s, status: isDone ? 'done' : 'pending' }
    })

    // Destaca a primeira sessão ainda não concluída como sugestão de "próxima
    // leitura" — é só um destaque visual, não trava as demais.
    const firstPending = sessions.find(s => s.status === 'pending')
    if (firstPending) firstPending.status = 'current'

    const total = sessions.length
    const percent = total ? Math.round((doneCount / total) * 1000) / 10 : 0
    const blockDone = doneCount === total

    // "todo" = nenhum capítulo desse bloco foi marcado ainda (nem parcialmente);
    // "active" assim que ao menos um capítulo é marcado, mesmo sem fechar uma sessão inteira.
    blocks.push({
      ...block,
      status: blockDone ? 'done' : anyChapterDone ? 'active' : 'todo',
      percent,
      sessionsTotal: total,
      sessionsDone: doneCount,
      sessionsLeft: total - doneCount,
      currentBook: firstPending ? firstPending.book : null,
      currentBookEn: firstPending ? firstPending.bookEn : null,
    })
    sessionsByBlock[block.id] = sessions
  }

  return { blocks, sessionsByBlock }
}

// Bloco "em foco" no momento: o primeiro ainda em andamento, ou o último
// concluído caso a Bíblia inteira já tenha sido lida.
export function pickActiveBlock(blocks) {
  return (
    blocks.find(b => b.status !== 'done') ??
    [...blocks].reverse().find(b => b.status === 'done') ??
    blocks[0]
  )
}

// Percentual real (não só do bloco ativo) do Antigo/Novo Testamento e da Bíblia toda,
// ponderado pelo número de sessões de cada bloco.
export function computeOverallStats(blocks) {
  const sum = (ids, key) => ids.reduce((s, id) => s + (blocks.find(b => b.id === id)?.[key] ?? 0), 0)
  const atIds = [1, 2, 3, 4], ntIds = [5, 6, 7, 8], allIds = [...atIds, ...ntIds]

  const pct = (done, total) => (total ? Math.round((done / total) * 1000) / 10 : 0)
  const atDone = sum(atIds, 'sessionsDone'), atTotal = sum(atIds, 'sessionsTotal')
  const ntDone = sum(ntIds, 'sessionsDone'), ntTotal = sum(ntIds, 'sessionsTotal')
  const totalDone = sum(allIds, 'sessionsDone'), totalAll = sum(allIds, 'sessionsTotal')

  return {
    biblePercent: pct(totalDone, totalAll),
    atPercent: pct(atDone, atTotal),
    ntPercent: pct(ntDone, ntTotal),
    sessionsDone: totalDone,
  }
}

// Quantos capítulos tem cada livro — derivado das sessões de leitura (o
// último chEnd de cada livro), então funciona com qualquer plano, já que o
// texto por trás é sempre o mesmo, só a divisão em sessões muda.
export function computeBookChapterCounts(sessionsByBlock) {
  const counts = {}
  for (const sessions of Object.values(sessionsByBlock)) {
    for (const s of sessions) {
      if (s.type === 'reflection') continue
      counts[s.book] = Math.max(counts[s.book] ?? 0, s.chEnd)
    }
  }
  return counts
}

// Conjunto dos livros (nome em português, mesma chave usada em
// completed_keys) totalmente concluídos — todo capítulo mais a reflexão.
// Usado pra detectar, comparando antes/depois de marcar algo como lido, se
// um livro acabou de ser concluído (ver App.jsx, feed de atividade dos
// amigos) — a mesma checagem que computeGamificationStats já faz pra contar
// booksCompleted, só que devolvendo QUAIS livros, não só a contagem.
export function computeCompletedBooks(completedSet, sessionsByBlock) {
  const bookChapterCounts = computeBookChapterCounts(sessionsByBlock)
  const completed = new Set()
  for (const [book, total] of Object.entries(bookChapterCounts)) {
    let allChaptersDone = true
    for (let ch = 1; ch <= total; ch++) {
      if (!completedSet.has(`${book}:${ch}`)) { allChaptersDone = false; break }
    }
    if (allChaptersDone && completedSet.has(`${book}:reflection`)) completed.add(book)
  }
  return completed
}

// Métricas de progresso que NÃO dependem de tempo/minutos: capítulos lidos,
// livros e blocos completos — usado em Métricas e na Home. Calculava
// também um total de XP que alimentava um sistema de níveis; o campo saiu
// daqui na varredura de identidade (handoff-app-completo/specs/
// LEGADO-fluxo-do-app.md §11: "streak/XP/nível — apagados, a métrica é
// semanas na meta") — não sobrou nenhum consumidor real (o comentário
// antigo já dizia isso; agora o cálculo em si também saiu, junto com
// src/utils/levels.js e o tipo de atividade "subiu de nível" do feed de
// amigos, ver ActivityFeedItem.jsx).
export function computeGamificationStats(completedSet, sessionsByBlock, blocks) {
  const bookChapterCounts = computeBookChapterCounts(sessionsByBlock)
  const bookNames = Object.keys(bookChapterCounts)

  let chaptersRead = 0
  for (const key of completedSet) {
    const [book, part] = key.split(':')
    if (part !== 'reflection' && bookChapterCounts[book] != null) chaptersRead++
  }

  const booksCompleted = bookNames.filter(book => {
    const total = bookChapterCounts[book]
    for (let ch = 1; ch <= total; ch++) if (!completedSet.has(`${book}:${ch}`)) return false
    return completedSet.has(`${book}:reflection`)
  }).length

  const blocksCompleted = blocks.filter(b => b.status === 'done').length
  const totalChapters = bookNames.reduce((s, b) => s + bookChapterCounts[b], 0)

  return { chaptersRead, totalChapters, booksCompleted, totalBooks: bookNames.length, blocksCompleted }
}

// Nome de um livro no idioma pedido, a partir da chave em português (mesma
// usada em completed_keys/payloads de atividade) — usado pro feed de
// atividade dos amigos mostrar o nome do livro no idioma de quem está VENDO
// o feed, não no idioma de quem completou o livro.
export function bookNameFor(bookPt, lang) {
  if (lang !== 'en') return bookPt
  for (const block of BIBLE_BLOCKS) {
    const i = block.books.indexOf(bookPt)
    if (i !== -1) return block.booksEn[i]
  }
  return bookPt
}
