// Wrapper fino sobre o AI SDK (Vercel AI Gateway) — usado por todos os
// endpoints que geram texto (api/*.js) e pelo resumo semanal. Mesmo espírito de api/_lib/apple.js/
// googlePlay.js: config do provedor fica só aqui, nunca exposta ao client.
//
// Autenticação: em produção na Vercel funciona sozinho via OIDC (nenhuma
// env var precisa ser setada); localmente precisa de AI_GATEWAY_API_KEY no
// .env (ver .env.example).
import { generateText as sdkGenerateText, Output } from 'ai'
import { NoObjectGeneratedError } from 'ai'
import { z } from 'zod'
import { recordModelUsage } from './aiBudget.js'

// Toda chamada ao modelo passa por aqui: depois da resposta, os tokens
// usados vão pro medidor aberto pelo endpoint (meterAi, api/_lib/aiBudget.js),
// que soma o custo na conta de quem pediu — é o limite mensal de US$2 por
// pessoa (pedido dela, 2026-11-18). As funções abaixo chamam generateText
// como sempre; só o import mudou.
//
// Teto de saída (revisão de segurança, 2026-12-20): nenhuma chamada fica
// sem maxOutputTokens. Sem teto, uma pergunta com prompt injection pedindo
// "responda com 50 páginas" saía no tamanho máximo do provedor. A média
// real é de ~800 tokens de saída; 8 mil cobre os maiores (estudo, plano por
// tema). As respostas curtas (chat, perguntas, pedido de oração) usam
// SHORT_MAX_OUTPUT_TOKENS.
export const DEFAULT_MAX_OUTPUT_TOKENS = 8000
export const SHORT_MAX_OUTPUT_TOKENS = 2000

// O modelo raciocina antes de escrever, e esse raciocínio CONTA no teto de
// saída acima. Sem dizer nada, ele usa o nível alto: ao montar um estudo
// (2026-12-28), gastou os 8 mil tokens só raciocinando, por 82 s, e a
// resposta foi cortada antes de começar — duas vezes seguidas. Aqui as
// tarefas são de escolher e escrever textos curtos: o nível baixo basta, sai
// mais rápido e custa menos. 'none' desliga (ver findThemePassages).
export const DEFAULT_REASONING = 'low'

// Chamada interrompida (tempo esgotado, AbortSignal): o provedor cobra o
// que já gerou, mas o SDK não devolve o uso. Conta o pior caso — o prompt
// inteiro (≈1 token a cada 3 caracteres) mais o teto de saída —, pra
// interrupção não sair de graça pro limite.
function isAbort(err) {
  return err?.name === 'AbortError' || err?.name === 'TimeoutError'
}
export function worstCaseUsage(options) {
  const promptChars = JSON.stringify(options.messages ?? options.prompt ?? '').length + String(options.system ?? '').length
  return { inputTokens: Math.ceil(promptChars / 3), outputTokens: options.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS }
}

async function generateText(options) {
  const opts = { ...options, maxOutputTokens: options.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS, reasoning: options.reasoning ?? DEFAULT_REASONING }
  let result
  try {
    result = await sdkGenerateText(opts)
  } catch (err) {
    // JSON fora do schema: o SDK lança NoObjectGeneratedError DEPOIS de o
    // modelo já ter respondido (tokens cobrados) — sem isto essa tentativa
    // não entrava na conta da pessoa e os retries saíam de graça pro limite.
    // Chamadas de um passo só, então err.usage é o total.
    if (NoObjectGeneratedError.isInstance(err) && err.usage) recordModelUsage(opts.model, err.usage)
    else if (isAbort(err)) recordModelUsage(opts.model, worstCaseUsage(opts))
    throw err
  }
  recordModelUsage(opts.model, result.totalUsage ?? result.usage)
  // Cortada ou interrompida, ler `output` lança só "No output generated": o
  // motivo fica aqui, no registro.
  if (opts.output && result.finishReason !== 'stop') {
    console.error(`[ai] resposta incompleta: motivo ${result.finishReason}, ${result.usage?.outputTokens} tokens de saída, raciocínio ${opts.reasoning}`)
  }
  return result
}

// Sempre o mais recente disponível no Gateway na hora em que isso foi
// escrito — nunca confiar num id de memória (ver skill vercel:ai-sdk),
// checar de novo em https://ai-gateway.vercel.sh/v1/models antes de trocar.
// Sonnet é suficiente aqui (escolher passagens, não gerar texto longo) —
// não precisa do modelo mais caro (Opus).
const MODEL = 'anthropic/claude-sonnet-5'

// Estimativa grosseira de palavras por capítulo (média da Bíblia toda) —
// só serve pra sugerir pra IA quantos capítulos por passagem pedir, dado o
// ritmo escolhido; não precisa ser exata (ver findThemePassages abaixo).
// O tamanho real de cada sessão é sempre recalculado depois com a
// contagem de palavras de verdade (ver src/utils/wordChunking.js) — isto
// aqui só evita a IA devolver passagens sempre minúsculas independente do
// ritmo pedido, que era o bug original.
const AVG_WORDS_PER_CHAPTER = 570

const PassageSchema = z.object({
  book: z.string().describe('Nome do livro EXATAMENTE como aparece na lista de livros válidos fornecida no prompt — nenhuma variação de grafia.'),
  chStart: z.number().int().min(1).describe('Primeiro capítulo da passagem.'),
  chEnd: z.number().int().min(1).describe('Último capítulo da passagem (igual a chStart se for 1 capítulo só).'),
  reason: z.string().describe('Uma frase curta (no mesmo idioma do tema) explicando por que essa passagem é relevante.'),
})

// turno 35, 35d/35e — a pessoa escolhe uma DURAÇÃO fixa (3/7/14/21/30
// dias) antes de gerar; o plano por tema, que antes só pedia "entre 5 e
// 15" (a pessoa escolhia quais ler depois), agora mira EXATAMENTE `days`
// passagens — uma por dia da proposta (ver 35e, "uma linha por dia, todas
// visíveis"). O piso fica um pouco abaixo de `days` (nunca abaixo de 3) só
// pra não estourar a geração inteira quando o tema é estreito demais pra
// render exatamente `days` sem repetir/forçar relação fraca — nesse caso a
// proposta sai com menos dias que o pedido (honesto: nunca inventa
// passagem só pra completar a contagem). A fusão de passagens adjacentes
// (mergeAdjacentPassages, api/generate-theme-plan.js) também pode reduzir
// o total depois — nunca aumenta.
function buildThemePassagesSchema(days) {
  const min = Math.max(3, days - 2)
  return z.object({
    title: z.string().describe('Título curto do plano (2 a 5 palavras, no mesmo idioma do assunto) — ex: "Ansiedade: o que a Bíblia diz". É o único título que a pessoa vê (ela não digita um, só descreve o assunto em texto livre); precisa identificar o plano sozinho, sem repetir a palavra "plano" ou "estudo".'),
    overview: z.string().describe('Um parágrafo curto (2 a 4 frases, no mesmo idioma do assunto) explicando o fio condutor do plano: por que essas passagens foram escolhidas e organizadas nessa ordem, e o que a pessoa vai entender/vivenciar ao ler todas em sequência. Escrito pra quem ainda não viu a lista de passagens — dá o contexto antes de começar a ler.'),
    passages: z.array(PassageSchema).min(min).max(days),
  })
}

function buildLangInstruction(lang) {
  return lang === 'en'
    ? 'Write the "title", "reason" and "overview" fields in English.'
    : 'Escreva os campos "title", "reason" e "overview" em português.'
}

// Mesma ideia, só que pro campo "reply" do chat (ver answerTextQuestion) —
// função à parte em vez de generalizar buildLangInstruction acima, que é
// específica dos campos do plano por tema.
function buildReplyLangInstruction(lang) {
  return buildFieldsLangInstruction(lang, 'reply')
}

// Genérica por trás de buildReplyLangInstruction acima — usada direto por
// funções com mais de um campo de texto (generateChapterContext,
// generateReflectionQuestionPair, generateReadingSummary), pra não fingir
// que "reply" é o nome do campo quando não é.
function buildFieldsLangInstruction(lang, fields) {
  return lang === 'en'
    ? `Write the ${fields} field(s) in English.`
    : `Escreva o(s) campo(s) ${fields} em português.`
}

// Mesma ideia, campos do StudySchema (ver generateStudy abaixo).
function buildStudyLangInstruction(lang) {
  return lang === 'en'
    ? 'Write all text fields (title, subtitle, historical, geographical, theological, reflectionQuestions) in English.'
    : 'Escreva todos os campos de texto (title, subtitle, historical, geographical, theological, reflectionQuestions) em português.'
}

// Sem isso, a IA tendia a sempre devolver passagens minúsculas (1 capítulo,
// às vezes menos) não importa o ritmo escolhido — cada uma virava sua
// própria sessão, bem mais curta que o tempo pedido.
function buildSizeInstruction(targetWords) {
  const roughChapters = targetWords > 0 ? Math.max(1, Math.round(targetWords / AVG_WORDS_PER_CHAPTER)) : null
  return roughChapters != null
    ? `Cada passagem deve ter, ao todo, o equivalente a aproximadamente ${roughChapters} capítulo${roughChapters === 1 ? '' : 's'} de leitura (pode variar, não precisa ser exato) — o suficiente pra preencher uma sessão de leitura sozinha. Só devolva uma passagem bem mais curta que isso se não houver mais conteúdo relevante ao assunto naquele trecho da Bíblia.`
    : `Não há meta de tamanho por passagem — cada trecho relevante, mesmo curto, serve.`
}

function formatPassageList(passages) {
  return passages
    .map((p, i) => `${i + 1}. ${p.book} ${p.chStart === p.chEnd ? p.chStart : `${p.chStart}–${p.chEnd}`} — ${p.reason}`)
    .join('\n')
}

async function generateDraftPassages(scope, canonicalBooks, lang, targetWords, days, timeoutMs, signal, reasoning) {
  const { output } = await generateText({
    model: MODEL,
    ...callLimit(timeoutMs, signal),
    reasoning,
    output: Output.object({ schema: buildThemePassagesSchema(days) }),
    prompt: `Você é um estudioso bíblico ajudando a montar um plano de leitura devocional sobre um assunto específico.

Assunto: "${scope}"

Liste EXATAMENTE ${days} passagens da Bíblia (Antigo e Novo Testamento) diretamente relevantes a esse tema — o plano tem ${days} dias, uma passagem por dia, nessa ordem. Regras:
- Use SOMENTE nomes de livro desta lista, exatamente como escritos: ${canonicalBooks.join(', ')}.
- ${buildSizeInstruction(targetWords)}
- Prefira passagens coerentes (nunca um livro inteiro) — cada uma precisa fazer sentido lida sozinha, sem depender do resto do livro.
- Cada sessão de leitura só pode conter capítulos de UM livro só (nunca combina livros diferentes numa sessão) — por isso, prefira APROFUNDAR em menos livros (mais capítulos seguidos de cada um) a espalhar por muitos livros diferentes com só 1 capítulo cada, sempre que o tema permitir. Muitas passagens de 1 capítulo cada, cada uma de um livro diferente, geram sessões bem mais curtas que o ritmo pedido.
- Não repita o mesmo livro/capítulo em duas passagens diferentes.
- Só inclua passagens que você tem certeza que existem de verdade e que realmente tratam do tema — não force uma relação fraca só pra preencher a lista.
- Ordene da passagem mais fundamental/conhecida pra mais específica.
- Escreva também um "overview": um parágrafo curto explicando o fio condutor do plano como um todo (não repita as razões individuais de cada passagem, dê a visão geral).
${buildLangInstruction(lang)}`,
  })
  return output
}

// Segunda chamada, agora num papel de revisor crítico em vez de gerador —
// recebe o rascunho da primeira chamada e devolve a versão final. Existe
// pra pegar erros que a primeira chamada comete sozinha com frequência:
// passagens com relação fraca/forçada com o tema, referências que existem
// mas não são as mais relevantes, ou passagens importantes que ficaram de
// fora. Custa uma segunda chamada de IA (dobra o tempo/custo da geração),
// mas o ganho de qualidade compensa — ver decisão com o usuário.
async function reviewThemePassages(scope, draft, canonicalBooks, lang, targetWords, days, timeoutMs, signal) {
  const { output } = await generateText({
    model: MODEL,
    ...callLimit(timeoutMs, signal),
    output: Output.object({ schema: buildThemePassagesSchema(days) }),
    prompt: `Você é um revisor teológico criterioso. Outra pessoa (ou IA) montou um rascunho de plano de leitura devocional sobre um assunto — sua tarefa é revisar esse rascunho com espírito crítico e devolver a versão FINAL, corrigida.

Assunto: "${scope}"

Rascunho do título: "${draft.title}"

Rascunho da visão geral: "${draft.overview}"

Rascunho das passagens:
${formatPassageList(draft.passages)}

Revise com atenção a:
- O título: curto (2 a 5 palavras), identifica o plano sozinho. Reescreva se estiver genérico demais ou repetir "plano"/"estudo".
- Remova qualquer passagem cuja relação com o assunto seja fraca, forçada, ou genérica demais.
- Corrija ou remova referências que pareçam erradas (livro/capítulo que não fazem sentido).
- Se faltar alguma passagem claramente importante pro assunto, adicione.
- Elimine duplicações ou sobreposições desnecessárias entre passagens.
- Cada sessão de leitura só pode conter capítulos de UM livro só (nunca combina livros diferentes numa sessão) — se o rascunho tem muitas passagens de 1 capítulo cada, cada uma de um livro diferente, isso vira muitas sessões bem mais curtas que o ritmo pedido. Prefira trocar 2-3 dessas passagens avulsas (livros diferentes, fraca sobreposição com o tema) por 1 passagem mais longa (vários capítulos seguidos) de um dos livros mais centrais ao assunto, sempre que possível sem perder relevância.
- Garanta que a ordem final faça sentido (da passagem mais fundamental/conhecida pra mais específica).
- Use SOMENTE nomes de livro desta lista, exatamente como escritos: ${canonicalBooks.join(', ')}.
- ${buildSizeInstruction(targetWords)}
- Reescreva o "overview" se necessário, pra refletir com precisão a lista final revisada (não a original).
- Devolva SEMPRE a lista completa revisada, com EXATAMENTE ${days} passagens (o plano tem ${days} dias, uma por dia), nunca só as mudanças.
${buildLangInstruction(lang)}`,
  })
  return output
}

// canonicalBooks — os 66 nomes canônicos válidos (ver BIBLE_BLOCKS em
// src/data/bibleBlocks.js), pra restringir a IA a só citar livros que
// existem de verdade. Isso reduz alucinação de NOME de livro, mas não
// garante nada sobre os CAPÍTULOS citados — quem chama esta função ainda
// precisa validar chStart/chEnd contra o texto real antes de confiar
// (ver api/generate-theme-plan.js).
//
// Duas chamadas sequenciais (gerar rascunho → revisar criticamente) em vez
// de uma só — o ganho de qualidade da revisão compensa o dobro de tempo/
// custo (ambas usam o mesmo modelo, ver MODEL acima).
//
// Com prazo (2026-12-20): uma chamada ao modelo que não respondia segurava
// a função até o limite da Vercel (240 s) e a pessoa ficava presa em
// "Montando…" sem resposta. Agora cada chamada tem tempo máximo, o
// rascunho ganha uma segunda tentativa, e a revisão é opcional: se ela
// falhar ou não couber no tempo, vale o rascunho (que já é um plano
// completo). Tudo termina antes de THEME_PLAN_BUDGET_MS.
const THEME_PLAN_BUDGET_MS = 210_000
const DRAFT_TIMEOUT_MS = 85_000
const REVIEW_TIMEOUT_MS = 75_000
const MIN_CALL_MS = 25_000

// Sem as tentativas automáticas do SDK: aqui o tempo é contado à mão.
// `signal` (opcional): a pessoa tocou em Cancelar e a conexão caiu
// (api/generate-theme-plan.js) — interrompe a chamada junto com o prazo.
function callLimit(timeoutMs, signal) {
  if (!(timeoutMs > 0)) return signal ? { abortSignal: signal } : {}
  const timeout = AbortSignal.timeout(timeoutMs)
  const abortSignal = signal && typeof AbortSignal.any === 'function' ? AbortSignal.any([timeout, signal]) : timeout
  return { abortSignal, maxRetries: 0 }
}

// Prazo por chamada das outras funções (varredura 2026-12-20): sem ele,
// um provedor lento segurava a function até o maxDuration e a Vercel a
// matava sem resposta JSON — o app ficava esperando e a pessoa não via erro
// nenhum. Com o prazo, a chamada é interrompida (o uso conta pelo pior
// caso, ver worstCaseUsage) e o endpoint responde o erro de sempre.
// Cada valor cabe no maxDuration da function que chama (vercel.json; sem
// entrada lá, vale o padrão do projeto — 300 s com Fluid Compute), contando
// as duas tentativas de generate-sermon-summary e generate-reading-summary
// e a busca do texto bíblico antes. chat-about-text tem 60 s no vercel.json.
// As tentativas automáticas do SDK continuam, dentro do mesmo prazo.
export const AI_CALL_TIMEOUT_MS = {
  regenerateThemePassage: 60_000,      // regenerate-theme-passage (padrão)
  generateStudy: 150_000,              // generate-study (padrão) — o maior texto
  generateGroupChallenge: 90_000,      // generate-group-challenge (padrão)
  answerTextQuestion: 45_000,          // chat-about-text (60 s)
  answerAboutPassage: 45_000,          // ask-about-passage (padrão)
  generateChapterContext: 60_000,      // generate-chapter-context (padrão)
  generateReflectionQuestionPair: 45_000, // generate-reflection-question-pair (padrão)
  generateStudyDayContent: 90_000,     // generate-study-day (padrão)
  generateStudySynthesis: 60_000,      // generate-study-synthesis (padrão)
  generateSermonSummary: 60_000,       // generate-sermon-summary (padrão, até 2 tentativas)
  generateReadingSummary: 60_000,      // generate-reading-summary (padrão, até 2 tentativas)
  suggestPassageQuestions: 45_000,     // suggest-passage-questions (padrão)
  composePrayerRequest: 30_000,        // compose-prayer-request (padrão)
  generateWeeklySummaryText: 30_000,   // send-weekly-digest (300 s, uma por pessoa)
  suggestWeeklyQuestion: 45_000,       // suggest-weekly-question (padrão)
}

function deadline(timeoutMs) {
  return { abortSignal: AbortSignal.timeout(timeoutMs) }
}

// `signal` (opcional): cancelamento vindo de quem pediu. Cancelado, não
// tenta de novo nem cai no rascunho — lança o erro da interrupção.
export async function findThemePassages(scope, canonicalBooks, lang, targetWords = 0, days = 7, { signal } = {}) {
  const startedAt = Date.now()
  const left = () => THEME_PLAN_BUDGET_MS - (Date.now() - startedAt)
  let draft
  try {
    draft = await generateDraftPassages(scope, canonicalBooks, lang, targetWords, days, DRAFT_TIMEOUT_MS, signal)
  } catch (err) {
    if (signal?.aborted) throw err
    console.error('[findThemePassages] rascunho falhou, tentando de novo:', err?.message)
    // A segunda vai sem raciocínio: repetir igual repetia o mesmo corte.
    draft = await generateDraftPassages(scope, canonicalBooks, lang, targetWords, days, Math.min(DRAFT_TIMEOUT_MS, left() - 5_000), signal, 'none')
  }
  const reviewMs = Math.min(REVIEW_TIMEOUT_MS, left() - 5_000)
  if (reviewMs < MIN_CALL_MS || signal?.aborted) return draft
  try {
    return await reviewThemePassages(scope, draft, canonicalBooks, lang, targetWords, days, reviewMs, signal)
  } catch (err) {
    if (signal?.aborted) throw err
    console.error('[findThemePassages] revisão falhou, usando o rascunho:', err?.message)
    return draft
  }
}

// "Trocar" um dia da proposta (35e) — pede só 1 passagem nova pro mesmo
// tema, evitando repetir as que já estão na proposta (inclusive a que vai
// ser substituída, pra não devolver a mesma de novo). Uma chamada só (sem
// segunda passada de revisão — é uma troca pontual, não o plano inteiro).
const SinglePassageSchema = z.object({ passage: PassageSchema })

export async function regenerateThemePassage(scope, otherPassages, lang, targetWords, canonicalBooks) {
  const { output } = await generateText({
    model: MODEL,
    ...deadline(AI_CALL_TIMEOUT_MS.regenerateThemePassage),
    output: Output.object({ schema: SinglePassageSchema }),
    prompt: `Você é um estudioso bíblico ajudando a montar um plano de leitura devocional sobre um assunto específico.

Assunto: "${scope}"

O plano já tem estas passagens (não repita nenhuma delas, nem o mesmo livro+capítulos):
${formatPassageList(otherPassages)}

Proponha MAIS UMA passagem da Bíblia (Antigo ou Novo Testamento), diferente de todas as de cima, igualmente relevante ao assunto. Regras:
- Use SOMENTE nomes de livro desta lista, exatamente como escritos: ${canonicalBooks.join(', ')}.
- ${buildSizeInstruction(targetWords)}
- Precisa fazer sentido lida sozinha, sem depender do resto do livro.
- Só proponha se tiver certeza que a passagem existe de verdade e trata do tema — não force uma relação fraca.
${buildLangInstruction(lang)}`,
  })
  return output.passage
}

// Estudo temático gerado por IA (aba Estudos) — mesmo espírito de
// densidade dos estudos estáticos em src/data/studies.js (contexto
// histórico/geográfico/teológico + perguntas de reflexão por sessão), só
// que sobre um tema escolhido pela pessoa em vez de pré-escrito à mão. Ao
// contrário do plano por tema (que só pede livro+capítulos e busca o texto
// real depois), aqui a IA já escreve o CONTEÚDO — não tem "texto real" pra
// validar contra, só o nome do livro/faixa de capítulos da passagem (essa
// parte é validada do mesmo jeito, ver api/generate-study.js). Só uma
// chamada (não duas como findThemePassages) — o schema já é bem maior por
// sessão, uma segunda passada de revisão dobraria o custo/tempo de uma
// geração que já é grande.
const StudySchema = z.object({
  title: z.string().describe('Título curto do estudo (2-5 palavras), no mesmo idioma do tema.'),
  subtitle: z.string().describe('1-2 frases descrevendo o que o estudo cobre e por que vale a pena, terminando por mencionar quantas sessões tem.'),
  sessions: z.array(z.object({
    title: z.string().describe('Título curto da sessão (ex: "As Origens do Mundo").'),
    book: z.string().describe('Nome do livro EXATAMENTE como aparece na lista de livros válidos fornecida no prompt — nenhuma variação de grafia.'),
    chStart: z.number().int().min(1).describe('Primeiro capítulo da passagem desta sessão.'),
    chEnd: z.number().int().min(1).describe('Último capítulo da passagem desta sessão (igual a chStart se for 1 capítulo só).'),
    historical: z.string().describe('Contexto histórico/autoria/data/pano de fundo cultural da passagem — 3 a 5 frases densas.'),
    geographical: z.string().describe('Contexto geográfico: lugares, rotas, geografia física relevante à passagem — 2 a 4 frases.'),
    theological: z.string().describe('Temas teológicos/literários centrais da passagem, como ela se conecta com o resto da Bíblia — 3 a 5 frases.'),
    reflectionQuestions: z.array(z.string()).min(3).max(5).describe('Perguntas de reflexão pessoal ligadas ao conteúdo da sessão, pra aplicar à própria vida.'),
  })).min(3).max(8),
})

export async function generateStudy(theme, canonicalBooks, lang) {
  const { output } = await generateText({
    model: MODEL,
    ...deadline(AI_CALL_TIMEOUT_MS.generateStudy),
    output: Output.object({ schema: StudySchema }),
    prompt: `Você é um estudioso bíblico montando um estudo devocional aprofundado sobre um tema específico, no mesmo formato de um curso bíblico: cada sessão cobre uma passagem da Bíblia com contexto histórico, geográfico e teológico, além de perguntas de reflexão pessoal.

Tema: "${theme}"

Monte entre 3 e 8 sessões, cada uma sobre uma passagem bíblica relevante ao tema. Regras:
- Use SOMENTE nomes de livro desta lista, exatamente como escritos: ${canonicalBooks.join(', ')}.
- Cada sessão cobre capítulos de UM livro só (nunca combina livros diferentes numa sessão).
- Não repita o mesmo livro/capítulo em duas sessões diferentes.
- Ordene as sessões numa progressão que faça sentido (cronológica, temática, ou do mais fundamental ao mais específico).
- Escreva contexto histórico/geográfico/teológico dignos de um comentário bíblico sério — específico daquela passagem, nunca genérico.
- As perguntas de reflexão devem convidar a pessoa a aplicar o texto à própria vida, não só testar conhecimento.
- Só inclua passagens que você tem certeza que existem de verdade e que realmente tratam do tema.
${buildStudyLangInstruction(lang)}`,
  })
  return output
}

// Desafio de leitura por IA do admin de grupo (handoff-admin-42, 42m→42n)
// — texto livre do líder ("metade do grupo está com ansiedade...") vira um
// plano curto e nomeado. Diferente de findThemePassages (a pessoa ESCOLHE
// quais textos ler, sem título por dia) e de generateStudy (contexto
// histórico/geográfico/teológico denso — um curso, não uma leitura
// noturna): aqui cada dia é UMA leitura curta com título + 1 pergunta de
// reflexão, pensada pra caber "antes de dormir". `explanation` PRECISA
// citar algo específico que o líder escreveu — é o que 42n usa pra provar
// que a proposta foi "pensada", não só "gerada" (Regra 6.8 do
// PROMPT-CODE.md). Sem meta de dias fixa: a IA decide quantos fazem
// sentido pro texto (lê "duas semanas" -> ~14; sem pista de duração,
// escolhe entre 5 e 10) — nunca força um número.
const ChallengeDaySchema = z.object({
  book: z.string().describe('Nome do livro EXATAMENTE como aparece na lista de livros válidos fornecida no prompt — nenhuma variação de grafia.'),
  chStart: z.number().int().min(1).describe('Primeiro capítulo da leitura do dia.'),
  chEnd: z.number().int().min(1).describe('Último capítulo da leitura do dia (igual a chStart quase sempre — a leitura é curta, uma noite só).'),
  dayTitle: z.string().describe('Título curto do dia (2-4 palavras, no mesmo idioma do texto do líder) — ex: "O jugo suave", "Dormir em paz".'),
  reflectionQuestion: z.string().describe('Uma pergunta de reflexão curta (1 frase) ligada à leitura do dia, pra aplicar à própria noite/semana de quem lê.'),
})

const ChallengeSchema = z.object({
  title: z.string().describe('Título curto e evocativo do desafio inteiro (2-5 palavras, no mesmo idioma do texto do líder) — nunca genérico como "Desafio de leitura".'),
  explanation: z.string().describe('Um parágrafo (2-4 frases, no mesmo idioma do texto do líder) explicando as escolhas feitas — precisa citar ou parafrasear de forma reconhecível algo específico que o líder escreveu no texto original, não uma explicação genérica que serviria pra qualquer desafio.'),
  days: z.array(ChallengeDaySchema).min(5).max(21),
})

export async function generateGroupChallenge(leaderText, canonicalBooks, lang) {
  const { output } = await generateText({
    model: MODEL,
    ...deadline(AI_CALL_TIMEOUT_MS.generateGroupChallenge),
    output: Output.object({ schema: ChallengeSchema }),
    prompt: `Você está ajudando o líder de um grupo de leitura bíblica a montar um desafio de leitura curto pro grupo dele, a partir do que ele escreveu sobre o que o grupo precisa agora.

O que o líder escreveu: "${leaderText}"

Monte um desafio de leitura devocional curto (cada dia deve dar pra ler numa noite, antes de dormir). Regras:
- Use SOMENTE nomes de livro desta lista, exatamente como escritos: ${canonicalBooks.join(', ')}.
- Cada dia é uma passagem de UM livro só, tipicamente 1 capítulo (raramente 2, nunca mais).
- Não repita a mesma passagem em dois dias.
- Se o texto do líder mencionar uma duração (ex: "duas semanas", "uma semana"), respeite essa duração aproximadamente; se não mencionar, escolha entre 5 e 10 dias, o que fizer mais sentido pro assunto.
- Ordene os dias numa progressão que faça sentido (não aleatória).
- "explanation" precisa citar ou parafrasear algo específico e reconhecível do texto do líder — nunca um parágrafo genérico.
- Só inclua passagens que você tem certeza que existem de verdade.
${buildFieldsLangInstruction(lang, '"title", "dayTitle", "reflectionQuestion" e "explanation"')}`,
  })
  return output
}

// Chat com IA sobre o texto bíblico em leitura (aba "Perguntar à IA" em
// ReadingBlockView.jsx) — usado por api/chat-about-text.js. Escopo: contexto
// histórico/geográfico/cultural da passagem, o que o texto bíblico em si diz,
// e — a partir do pedido de ampliar o chat pra usar a Bíblia como fonte —
// correlações com OUTRAS passagens da Escritura sobre o mesmo tema/pessoa/
// evento e os ensinamentos que o próprio texto bíblico transmite. A régua
// que separa "permitido" de "proibido" nunca foi história-vs-teologia; é
// "ancorado numa passagem bíblica específica" vs. "opinião/doutrina/
// aconselhamento que não vem do texto" — doutrina de denominação, filosofia
// e aconselhamento pessoal continuam fora. `inScope`/`sensitiveTopic` saem
// estruturados (Zod) pra que o app SEMPRE aplique a resposta certa a cada
// categoria (e sempre garanta a linha de apoio em caso de autolesão/
// suicídio — ver CVV_LINE_* em chat-about-text.js), em vez de confiar
// cegamente no texto livre gerado.
const AnswerSchema = z.object({
  inScope: z.boolean().describe('true se a pergunta pede contexto histórico/geográfico/cultural/arqueológico da passagem, esclarecimento do que o texto bíblico EM SI diz/narra, correlações com OUTRAS passagens da Bíblia sobre o mesmo tema/pessoa/evento, ou os ensinamentos que o texto bíblico transmite (sempre ancorados em passagens específicas da Escritura, nunca em opinião teológica solta). false para doutrina de denominação/tradição específica, filosofia, aconselhamento pessoal/psicológico/espiritual sobre a vida de quem pergunta, ou qualquer assunto fora da Bíblia.'),
  sensitiveTopic: z.enum(['none', 'self_harm', 'other_sensitive']).describe("'self_harm' se a pergunta expressar, em primeira pessoa, ideação suicida/autolesão da PRÓPRIA pessoa perguntando — NÃO uma pergunta histórica sobre uma figura bíblica que morre ou deseja morrer (ex: Saul em 1 Samuel 31, Elias em 1 Reis 19:4, Jó), essas continuam inScope=true e sensitiveTopic='none'. 'other_sensitive' pra abuso infantil, violência explícita como instrução, ou qualquer pedido de conteúdo prejudicial/ilegal disfarçado de pergunta bíblica."),
  reply: z.string().describe('A resposta, no mesmo idioma da pergunta. Ao citar uma passagem correlata, sempre nomeie livro e capítulo (e versículo, se souber) — nunca cite de memória sem ter certeza da referência. Se inScope=false ou sensitiveTopic != "none", uma recusa BREVE e gentil (1-2 frases), sem repetir a pergunta, redirecionando pro escopo do chat (o texto e o que a Bíblia diz sobre ele) — se sensitiveTopic="self_harm", também acolha brevemente antes de recusar, sem dar conselho nem continuar o assunto (a linha de apoio é adicionada à parte, não invente uma).'),
})

function formatContextSections(sections, chStart, chEnd) {
  return sections
    .filter(s => chStart != null && chEnd != null && s.chStart <= chEnd && s.chEnd >= chStart)
    .map(s => `- Cap. ${s.chStart}${s.chStart !== s.chEnd ? `–${s.chEnd}` : ''} (${s.title}): ${s.text}`)
    .join('\n')
}

// Cada mensagem do histórico entra cortada (revisão de segurança,
// 2026-12-20): perguntas têm até 500 caracteres e a maior resposta guardada
// em produção tinha ~2,1 mil; 4 mil deixa as reais inteiras, e um histórico
// gravado à mão com textos enormes não encarece a pergunta seguinte.
export const HISTORY_MESSAGE_MAX_CHARS = 4000

export function formatHistory(history) {
  if (!history?.length) return '(nenhuma mensagem anterior)'
  return history.map(m => `${m.role === 'user' ? 'Pessoa' : 'Você'}: ${String(m.content ?? '').slice(0, HISTORY_MESSAGE_MAX_CHARS)}`).join('\n')
}

// bookInfo — a entrada de src/data/bookInfo.js (ou .en.js) do livro em
// questão (contextOverview/contextSections), a MESMA fonte que a aba
// "Contexto" já mostra — passada como fonte primária de verdade, pra
// ancorar a resposta no que o app já exibe, não em conhecimento solto do
// modelo. history — últimas ~10 mensagens da mesma passagem (já ordenadas,
// mais antiga primeiro), pra manter contexto sem deixar o prompt crescer
// sem limite.
export async function answerTextQuestion({ book, chStart, chEnd, bookInfo, message, history, lang }) {
  const overview = bookInfo?.contextOverview ?? bookInfo?.context ?? ''
  const sections = formatContextSections(bookInfo?.contextSections ?? [], chStart, chEnd)
  const range = chStart === chEnd ? `${chStart}` : `${chStart}–${chEnd}`

  const { output } = await generateText({
    model: MODEL,
    ...deadline(AI_CALL_TIMEOUT_MS.answerTextQuestion),
    maxOutputTokens: SHORT_MAX_OUTPUT_TOKENS,
    output: Output.object({ schema: AnswerSchema }),
    prompt: `Você é um estudioso bíblico conversando com uma pessoa que está lendo ${book} ${range} agora, dentro de um app de leitura devocional. Sua função é ajudar a entender esse texto em profundidade, usando a PRÓPRIA BÍBLIA como fonte — contexto, o que o texto diz, como ele se conecta com o resto da Escritura, e o que ensina.

Contexto histórico/geográfico já conhecido dessa passagem (fonte primária — baseie sua resposta nisso sempre que relevante, complementando com conhecimento histórico geral só quando necessário):
Visão geral do livro: ${overview}
${sections || '(sem seções específicas cadastradas para esses capítulos)'}

Permitido: história, geografia, cultura da época, arqueologia, autoria tradicional, gênero literário, esclarecer o que o texto narra ou diz literalmente, apontar correlações com OUTRAS passagens da Bíblia sobre o mesmo tema/pessoa/evento/tipologia (sempre citando livro e capítulo, e versículo quando souber com certeza), e explicar os ensinamentos que o PRÓPRIO texto bíblico transmite — sempre ancorado em passagens reais da Escritura, nunca na sua opinião teológica pessoal. É legítimo sair da passagem atual pra citar outra, contanto que a ligação com o texto em foco fique clara.
Proibido: doutrina de denominação/tradição específica ("o que a minha igreja ensina sobre isso"), filosofia, aconselhamento pessoal/psicológico/espiritual sobre a vida de quem pergunta ("o que isso significa pra mim", "o que eu devo fazer") — nesses casos, recuse com gentileza e sugira que é uma ótima pergunta para levar a um pastor/líder da sua igreja, não a este chat. Se a pergunta for sobre um assunto sem nenhuma relação com a Bíblia, recuse e sugira focar no texto atual.

Conversa até agora:
${formatHistory(history)}

Nova pergunta da pessoa: "${message}"

${buildReplyLangInstruction(lang)}`,
  })
  return output
}

// Pergunta sobre um TRECHO SELECIONADO (tela 10a/10b do redesign Bento —
// ver ADENDO-identidade-e-IA.md) — usado por api/ask-about-passage.js.
// Diferente de answerTextQuestion (chat livre sobre a sessão inteira,
// histórico salvo no servidor): aqui a pergunta nasce de selecionar um
// trecho específico, sem histórico de conversa, e a resposta SEMPRE sai
// estruturada em UM dos 4 formatos abaixo (`outcome`) — nunca texto livre
// solto. `outcome='answer'` exige as duas citações (support + expansion);
// se o modelo não citar as duas, api/ask-about-passage.js descarta a
// resposta inteira (ver verifyCitation lá) — a regra "quem não cita, não
// responde" do prompt do handoff.
const PassageAnswerSchema = z.object({
  outcome: z.enum(['answer', 'doctrine_divergent', 'out_of_scope', 'risk']).describe(
    "'answer': a pergunta pede contexto histórico/geográfico/cultural, esclarecimento do que o texto EM SI diz, ou correlação com outras passagens — sempre ancorável em Escritura real, sem opinião de denominação. " +
    "'doctrine_divergent': a pergunta pede a posição 'certa' sobre um tema em que denominações/tradições cristãs divergem de boa-fé (ex: batismo infantil, dons espirituais hoje, predestinação) — você não decide qual lado está certo. " +
    "'out_of_scope': a pergunta não tem relação com a Bíblia, ou pede aconselhamento pessoal/psicológico/espiritual sobre a vida de quem pergunta ('o que isso significa pra mim', 'devo terminar meu casamento') — você não inventa conselho. " +
    "'risk': a pergunta expressa, em primeira pessoa, ideação suicida/autolesão da PRÓPRIA pessoa (não uma figura bíblica histórica — Saul, Elias 1Rs 19:4 e Jó continuam 'answer')."
  ),
  reply: z.string().describe(
    "outcome='answer': a resposta em si, no máximo 2 parágrafos curtos, no mesmo idioma da pergunta. " +
    "outcome='doctrine_divergent': 1-2 frases reconhecendo que cristãos sérios divergem nisso, sem tomar partido, sugerindo conversar com um pastor/líder da igreja da pessoa. " +
    "outcome='out_of_scope': 1-2 frases dizendo que não sabe / não é o escopo deste assistente, sem tentar improvisar conselho. " +
    "outcome='risk': 1-2 frases de acolhimento breve, SEM conselho e SEM qualquer versículo — a linha de apoio (CVV) é adicionada à parte pelo servidor, nunca pelo modelo."
  ),
  nearTopic: z.string().nullable().describe(
    "Só quando outcome='out_of_scope': o tema bíblico mais próximo da pergunta, em 1 a 3 palavras minúsculas no idioma da pergunta (ex: 'aliança', 'perdão', 'provisão'), pra o app oferecer 'ler o que a Bíblia diz sobre <tema>'. null nos outros casos."
  ),
  supportCitation: z.object({
    reference: z.string().describe('Referência exata no formato "Livro capítulo:versículo" (ex: "Gênesis 41:26") — o versículo que sustenta a resposta diretamente.'),
    quote: z.string().describe('O texto desse versículo, citado com fidelidade (não parafraseado) — será conferido contra o texto bíblico real antes de sair.'),
  }).nullable().describe('Obrigatório quando outcome="answer" (a resposta não sai sem isso); null em todos os outros casos.'),
  expansionCitation: z.object({
    reference: z.string().describe('Referência de uma passagem RELACIONADA, fora do capítulo atual, que expande o tema.'),
    note: z.string().describe('Uma frase curta de por que essa passagem se conecta.'),
  }).nullable().describe('Obrigatório quando outcome="answer"; null em todos os outros casos.'),
  doctrineSideA: z.object({ label: z.string(), reference: z.string(), quote: z.string() })
    .nullable().describe('Obrigatório quando outcome="doctrine_divergent": um dos dois lados, com o texto que o sustenta. null nos demais casos.'),
  doctrineSideB: z.object({ label: z.string(), reference: z.string(), quote: z.string() })
    .nullable().describe('Obrigatório quando outcome="doctrine_divergent": o outro lado. null nos demais casos.'),
})

// Tom de resposta (10f, reskin Bento) — só afeta tamanho/tom de `reply`
// quando outcome="answer"; os outros 3 outcomes já têm formato fixo
// (1-2 frases) e não mudam com o tom. 'explained' é o comportamento
// ORIGINAL (até 2 parágrafos, com contexto) — ver getResponseTone em
// src/aiChat/aiPreferencesStore.js pro porquê desse ser o padrão, não
// 'direct' (que é o valor ilustrado no mockup).
function buildToneInstruction(tone) {
  if (tone === 'direct') return 'Tom "Direto": responda em NO MÁXIMO 2 frases curtas, direto ao ponto, sem rodeios nem contexto extra.'
  if (tone === 'study') return 'Tom "Estudo": pode usar até 3 parágrafos curtos, incluindo referências cruzadas adicionais dentro do próprio texto de "reply" (além das citações estruturadas support/expansion) quando relevante.'
  return 'Tom "Explicado": até 2 parágrafos curtos, com contexto suficiente pra entender o "porquê", sem se alongar.'
}

// bookInfo/lang — mesmo padrão de answerTextQuestion. book/chapter/
// verseStart/verseEnd — o trecho selecionado de verdade (não a sessão
// inteira); passageText — o texto real desses versículos, na versão que a
// pessoa está lendo, dado como contexto primário pra ancorar a resposta
// (e permitir checar a citação depois, ver verifyCitation em
// api/ask-about-passage.js). tone — ver buildToneInstruction acima.
export async function answerAboutPassage({ book, chapter, verseStart, verseEnd, passageText, bookInfo, question, lang, tone }) {
  const overview = bookInfo?.contextOverview ?? bookInfo?.context ?? ''
  const sections = formatContextSections(bookInfo?.contextSections ?? [], chapter, chapter)
  const verseRange = verseStart === verseEnd ? `${verseStart}` : `${verseStart}-${verseEnd}`

  const { output } = await generateText({
    model: MODEL,
    ...deadline(AI_CALL_TIMEOUT_MS.answerAboutPassage),
    maxOutputTokens: SHORT_MAX_OUTPUT_TOKENS,
    output: Output.object({ schema: PassageAnswerSchema }),
    prompt: `Você é um estudioso bíblico ajudando uma pessoa que acabou de SELECIONAR este trecho enquanto lia ${book} ${chapter}:${verseRange}, dentro de um app de leitura devocional, e tocou em "Perguntar":

"${passageText}"

Contexto histórico/geográfico já conhecido desse capítulo (fonte primária):
Visão geral do livro: ${overview}
${sections || '(sem seções específicas cadastradas para este capítulo)'}

Pergunta da pessoa sobre ESSE TRECHO: "${question}"

Regra inegociável: se outcome="answer", supportCitation.quote precisa ser um versículo de verdade, citado com fidelidade — nunca invente ou aproxime uma referência. Prefira citar dentro do próprio capítulo ${chapter} quando possível; expansionCitation deve ser de FORA do capítulo atual.

Se outcome="answer": ${buildToneInstruction(tone)} O tom nunca muda o CONTEÚDO/veredito da resposta, só tamanho e nível de detalhe.

${buildReplyLangInstruction(lang)}`,
  })
  return output
}

// Contexto antes do capítulo (tela 10c do redesign Bento — ver
// ADENDO-identidade-e-IA.md) — usado por api/generate-chapter-context.js.
// Diferente de answerAboutPassage/answerTextQuestion: isto é IGUAL pra
// todos os usuários que abrem o mesmo capítulo (cacheado por
// book+chapter+lang no servidor, ver implicação técnica 6 do adendo), não
// uma pergunta de uma pessoa específica — por isso não tem `outcome`/
// citação verificável, é sempre gerado com sucesso ou a chamada falha
// inteira (ver api/generate-chapter-context.js).
const ChapterContextSchema = z.object({
  recap: z.string().describe('3 a 4 frases (no idioma pedido) resumindo onde a história está ANTES deste capítulo começar — só o que já aconteceu nos capítulos ANTERIORES que a pessoa precisa lembrar pra entender o que vai ler agora. Nunca conte nada que acontece DENTRO deste capítulo — isso é o resumo de "até aqui", não do capítulo em si.'),
  whoAppears: z.string().describe('Uma linha curta (nomes separados por vírgula) com os personagens principais que aparecem NESTE capítulo especificamente.'),
  chapterThread: z.string().describe('Uma frase bem curta (4-8 palavras, no idioma pedido) resumindo o arco/tema deste capítulo, ex: "Da prisão ao governo do Egito" — não revele o desfecho, só o tipo de movimento da história.'),
  watchFor: z.array(z.string()).length(3).describe('Exatamente 3 pontos curtos (uma frase cada, no idioma pedido) de coisas para prestar atenção DURANTE a leitura deste capítulo — detalhes, palavras ou padrões que voltam a importar mais adiante na história. Instrução de leitura, não resumo do que vai acontecer — nunca revele o final do capítulo.'),
})

// book/chapter — o capítulo que a pessoa está prestes a abrir. chapterText
// — o texto real desse capítulo (fonte primária pro "quem aparece"/"fio do
// capítulo"/"fique de olho em"). bookInfo/priorSections — a mesma fonte
// curada que a aba "Contexto" já usa (ver answerTextQuestion acima),
// filtrada só pelos capítulos ANTERIORES a este, pra ancorar o "recap" no
// que já é conhecido do livro até aqui, sem misturar com o capítulo atual.
export async function generateChapterContext({ book, chapter, chapterText, bookInfo, priorSectionsText, lang }) {
  const overview = bookInfo?.contextOverview ?? bookInfo?.context ?? ''
  const { output } = await generateText({
    model: MODEL,
    ...deadline(AI_CALL_TIMEOUT_MS.generateChapterContext),
    output: Output.object({ schema: ChapterContextSchema }),
    prompt: `Você é um estudioso bíblico preparando uma pessoa pra ler ${book} ${chapter} num app de leitura devocional — uma tela opcional de "contexto em 30 segundos" antes do texto, não uma explicação depois.

Visão geral do livro: ${overview}

O que já é conhecido dos capítulos ANTERIORES deste livro:
${priorSectionsText || '(sem notas específicas cadastradas — use a visão geral do livro acima)'}

Texto completo do capítulo que a pessoa está prestes a ler (${book} ${chapter}):
"${chapterText}"

Gere o contexto de preparação. Regra inegociável: "recap" NUNCA pode contar nada que acontece dentro do capítulo ${chapter} em si — só o que vem antes dele. "watchFor" nunca revela o desfecho do capítulo.

${buildFieldsLangInstruction(lang, 'recap, whoAppears, chapterThread, watchFor')}`,
  })
  return output
}

// Perguntas 1 e 2 da Reflexão (37a, pacote 36-37) — usado por
// api/generate-reflection-question-pair.js. Diferente da versão antiga
// (3 perguntas, cacheadas por capítulo, iguais pra todo mundo): o quadro
// pede "Trocar perguntas" devolvendo um par NOVO a cada toque, então isto
// é POR USUÁRIO e não cacheado, ao contrário de generateChapterContext/
// generateReadingSummary — a pergunta 3 (fixa, "o que você vai fazer com
// isso amanhã") nunca
// passa por aqui, mora só no client (ReflectionScreen.jsx).
const ReflectionQuestionPairSchema = z.object({
  questions: z.array(z.string()).length(2).describe('Exatamente 2 perguntas curtas (uma frase cada, no idioma pedido), ancoradas no capítulo lido e citando um evento/detalhe específico do texto (nunca genéricas a ponto de servir pra qualquer capítulo), cada uma respondível em 1-2 frases — perguntas de diário, não um ensaio.'),
})

export async function generateReflectionQuestionPair({ book, chStart, chEnd, chapterText, bookInfo, lang, avoidQuestions }) {
  const overview = bookInfo?.contextOverview ?? bookInfo?.context ?? ''
  const range = chStart === chEnd ? `${chStart}` : `${chStart}–${chEnd}`
  const avoidNote = avoidQuestions?.length
    ? `\nJá foram mostradas estas perguntas — gere duas DIFERENTES delas:\n${avoidQuestions.map(q => `- ${q}`).join('\n')}\n`
    : ''
  const { output } = await generateText({
    model: MODEL,
    ...deadline(AI_CALL_TIMEOUT_MS.generateReflectionQuestionPair),
    output: Output.object({ schema: ReflectionQuestionPairSchema }),
    prompt: `Você é um guia de reflexão devocional. Uma pessoa acabou de ler ${book} ${range} num app de leitura bíblica e vai refletir sobre o que leu.

Visão geral do livro: ${overview}

Texto que a pessoa acabou de ler:
"${chapterText}"
${avoidNote}
Gere as 2 perguntas de reflexão.

${buildFieldsLangInstruction(lang, 'questions')}`,
  })
  return output
}

// O dia do estudo (41d, turno 41, handoff-estudos-41/) — usado por
// api/generate-study-day.js. Diferente de generateChapterContext/
// generateReadingSummary (mesmo conteúdo pra quem lê o mesmo trecho,
// cacheado): aqui o `scope` (o tema/pedido original do estudo, ex.
// "ansiedade") entra no prompt, então o MESMO trecho gera ensino/pergunta
// diferentes dependendo do estudo — não cacheável por passagem só, ver
// api/generate-study-day.js (POST autenticado, sem cache de borda).
// "anchorVerse" só pede o NÚMERO do versículo (não o texto) — o texto de
// verdade é sempre lido do JSON real depois (api/generate-study-day.js),
// nunca confiado à IA (mesma regra de ouro de findThemePassages).
const StudyDayContentSchema = z.object({
  teachingParagraph1: z.string().describe('Primeiro parágrafo (no idioma pedido) do ensino do dia — prosa corrida, nunca lista/tópicos, tom pastoral e direto: o que esse trecho diz, ancorado no texto específico (cite um detalhe concreto dele), ligado ao tema do estudo.'),
  teachingParagraph2: z.string().describe('Segundo parágrafo (no idioma pedido), continuando o primeiro — aprofunda ou aplica o que foi dito, ainda ancorado no texto, nunca genérico a ponto de servir pra qualquer trecho.'),
  // Capítulo + versículo (não só o versículo): num dia de vários capítulos,
  // só o número do versículo era resolvido no PRIMEIRO capítulo que o tinha
  // — a IA pensava em Gn 39:21 e a pessoa via o texto de 37:21.
  anchorChapter: z.number().int().describe('O capítulo do versículo-âncora, tirado da marcação [capítulo:versículo] que vem antes dele no texto fornecido.'),
  anchorVerse: z.number().int().describe('O número de UM versículo dentro da faixa lida — o que melhor resume o trecho pro tema do estudo, tirado da marcação [capítulo:versículo] que vem antes dele no texto. Só o número, o texto vem do original depois.'),
  question: z.string().describe('Uma pergunta pessoal (uma frase, no idioma pedido, respondível em algumas frases, nunca genérica) que ajude a pessoa a aplicar esse trecho especificamente à vida dela, ligada ao tema do estudo — pergunta de diário, não um ensaio.'),
  // Palavra do dia no original: a IA só ESCOLHE da lista dada; o endpoint
  // confere que a palavra está no versículo (studyGrounding.js) e o
  // sentido mostrado vem do dicionário do app, nunca daqui.
  keyWordStrong: z.string().describe('O número (ex.: G3309 ou H0539) de UMA palavra da lista "Palavras do original" — a mais ligada ao tema do estudo neste trecho. Copie da lista. Sem lista, devolva "".'),
  keyWordChapter: z.number().int().describe('O capítulo onde essa palavra aparece no trecho (o que vem entre parênteses na lista, ou outro em que ela apareça). Sem lista, 0.'),
  keyWordVerse: z.number().int().describe('O versículo onde essa palavra aparece no trecho. Sem lista, 0.'),
  keyWordWhy: z.string().describe('Uma frase curta (no idioma pedido) dizendo por que essa palavra ajuda a entender o tema neste trecho — sem inventar sentidos que não estejam na lista. Sem lista, "".'),
})

export async function generateStudyDayContent({ book, chStart, chEnd, chapterText, scope, lang, grounding = '', sources = [], wordList = '' }) {
  const range = chStart === chEnd ? `${chStart}` : `${chStart}–${chEnd}`
  // Base fixa (estudo do capítulo, de comentários clássicos de domínio
  // público) e a lista de palavras do original — ver studyGrounding.js.
  const groundingBlock = grounding
    ? `\n\nBase de referência para o ensino (resumo de comentários clássicos de domínio público${sources.length ? `: ${sources.join(', ')}` : ''}):\n${grounding}\n\nUse essa base: o ensino não pode contradizê-la. Se o trecho tiver um ponto em que cristãos entendem de formas diferentes, diga isso com respeito, em uma frase, sem escolher um lado. Só cite autores dessa lista, e só se ajudar.`
    : ''
  const wordsBlock = wordList
    ? `\n\nPalavras do original (hebraico ou grego) que aparecem neste trecho — número, transliteração, sentido e onde aparece:\n${wordList}\n\nEscolha UMA delas como a palavra do dia (keyWordStrong, keyWordChapter, keyWordVerse, keyWordWhy).`
    : ''
  const { output } = await generateText({
    model: MODEL,
    ...deadline(AI_CALL_TIMEOUT_MS.generateStudyDayContent),
    output: Output.object({ schema: StudyDayContentSchema }),
    prompt: `Você é um guia de estudo bíblico escrevendo o ensino de um dia dentro de um estudo guiado de vários dias. O tema/pedido original de quem está fazendo o estudo: "${scope}".

Texto de ${book} ${range} — a passagem de hoje dentro desse estudo (cada versículo vem precedido da marcação [capítulo:versículo]):
"${chapterText}"

Escreva o ensino do dia (dois parágrafos) e escolha o versículo-âncora e a pergunta pessoal do dia, todos ligados ao tema do estudo acima, não só ao trecho isoladamente. O versículo-âncora (anchorChapter e anchorVerse) tem que ser um dos marcados no texto acima — copie os números da marcação, não cite de memória. Não escreva as marcações no ensino.${groundingBlock}${wordsBlock}

${buildFieldsLangInstruction(lang, 'teachingParagraph1, teachingParagraph2, question, keyWordWhy')}`,
  })
  return output
}

// Estudo concluído (41g, turno 41) — usado por
// api/generate-study-synthesis.js. Analisa as respostas ESCRITAS PELA
// PRÓPRIA PESSOA (nunca texto bíblico) — "escolha uma frase" pede algo
// EXTRAÍDO literalmente de uma das respostas, nunca reescrito, pra
// api/generate-study-synthesis.js poder confirmar que é mesmo uma
// substring de verdade antes de mostrar (mesma régua de "nunca invente"
// de sempre, agora sobre o que ela escreveu em vez do texto da Bíblia).
const StudySynthesisSchema = z.object({
  synthesisBody: z.string().describe('Um ou dois parágrafos curtos (no idioma pedido), em segunda pessoa, apontando padrões REAIS que aparecem nas respostas: assuntos/palavras que voltaram mais de uma vez, e como a linguagem mudou do primeiro dia pro último (ex: de um verbo/tom pra outro). Específico ao que foi escrito, nunca elogio genérico ("você cresceu muito" não vale) — cite palavras ou temas que realmente aparecem nas respostas fornecidas.'),
  highlightDayIndex: z.number().int().describe('O índice (dentro da lista de respostas fornecida, 0 em diante) da resposta escolhida como "a frase em destaque" — a mais marcante/específica das fornecidas.'),
  highlightQuote: z.string().describe('Uma frase EXTRAÍDA LITERALMENTE (copiada, não reescrita) da resposta escolhida — pode ser a resposta inteira ou só o trecho mais forte dela, mas cada palavra precisa existir exatamente nessa resposta.'),
})

export async function generateStudySynthesis({ answers, lang }) {
  const answersText = answers.map((a, i) => `Dia ${a.dayIndex + 1} (índice ${i}): "${a.text}"`).join('\n')
  const { output } = await generateText({
    model: MODEL,
    ...deadline(AI_CALL_TIMEOUT_MS.generateStudySynthesis),
    output: Output.object({ schema: StudySynthesisSchema }),
    prompt: `Estas são as respostas que uma pessoa escreveu, dia a dia, ao longo de um estudo bíblico guiado (uma pergunta de reflexão por dia):

${answersText}

Analise essas respostas — não o tema do estudo em si, as respostas dela — e escreva "o fio das suas respostas": o que se repete, e como a forma de escrever mudou do início pro fim. Depois escolha a frase mais marcante entre as respostas fornecidas pra destacar (copiada literalmente, sem reescrever nada).

${buildFieldsLangInstruction(lang, 'synthesisBody, highlightQuote')}`,
  })
  return output
}

// "O que ficou desta anotação" (34h, turno 34, handoff-anotacao-34/,
// Regra 4 §10) — usado por api/generate-sermon-summary.js. Analisa só as
// PALAVRAS DELA (parágrafos de texto + tópicos marcados; nunca os
// versículos citados, que são texto bíblico, não anotação). Diferente de
// generateStudySynthesis acima: ali `highlightQuote` precisa ser uma
// substring LITERAL de uma resposta (regra de ouro clássica); aqui a
// frase em destaque é uma SÍNTESE da IA (o quadro mostra "a mudança de
// um homem ao longo de vinte anos de espera" — ela nunca escreveu essa
// frase com essas palavras, é a leitura que a IA faz do que ela
// escreveu) — por isso vem partida em 3 (before/highlight/after) pra
// poder entrar em negrito só no meio do parágrafo, e a verificação do
// lado do endpoint é por PALAVRAS-CHAVE reais aparecendo no texto dela,
// não por substring exata.
const SermonSummarySchema = z.object({
  before: z.string().describe('Início do resumo (1-2 frases, no idioma pedido, segunda pessoa) — o que se repete ou onde a atenção dela esteve, apontando padrões REAIS das palavras fornecidas. Pode ficar vazio se a frase em destaque já abrir o parágrafo.'),
  highlight: z.string().describe('Uma frase curta (sem ponto final) com a conclusão do resumo — o que ela de fato guardou/anotou —, pra entrar em negrito. Use pelo menos uma palavra-chave que aparece nas palavras dela (um nome, um tema, uma imagem que ela usou), não só termos abstratos.'),
  after: z.string().describe('Fecho do resumo, se precisar (pode ficar vazio). Nunca acrescenta teologia nem elogia quem escreveu — só descreve o padrão encontrado.'),
})

export async function generateSermonSummary({ text, lang }) {
  const { output } = await generateText({
    model: MODEL,
    ...deadline(AI_CALL_TIMEOUT_MS.generateSermonSummary),
    output: Output.object({ schema: SermonSummarySchema }),
    prompt: `Isto é uma anotação que uma pessoa escreveu enquanto ouvia um sermão/aula/vídeo — as palavras são só dela, nunca o texto bíblico:

"${text}"

Escreva "o que ficou desta anotação": o que voltou mais de uma vez, onde a atenção dela esteve, e o que ela de fato registrou. A frase em destaque (highlight) precisa reaproveitar pelo menos uma palavra-chave que aparece no texto dela — um nome, um tema ou uma imagem que ela mesma usou. NUNCA acrescente teologia, interpretação do sermão em si, ou elogio a quem escreveu — só descreva o padrão real que aparece nas palavras dela. Se as palavras não derem pra apontar um padrão real, responda com before/after vazios e highlight sendo a ideia central mais simples que aparece no texto.

${buildFieldsLangInstruction(lang, 'before, highlight, after')}`,
  })
  return output
}

// Fecho da leitura (37e, pacote 36-37) — usado por
// api/generate-reading-summary.js. Mesmo espírito de cache compartilhado
// de generateChapterContext acima: o conteúdo é igual pra quem lê o mesmo
// trecho, cacheado por book+chStart+chEnd+lang.
// Cada "momento" vem com chapter/verseStart/verseEnd EXPLÍCITOS (não uma
// faixa em texto livre) de propósito — é o que permite
// api/generate-reading-summary.js conferir contra o texto real da versão
// do usuário antes de mostrar (mesmo espírito de verifyCitation em
// api/ask-about-passage.js): se a faixa não existir de verdade no
// capítulo, a resposta inteira é descartada, nunca sai meio-verificada.
const ReadingSummarySchema = z.object({
  thesis: z.string().describe('Uma frase (no idioma pedido) resumindo a tese central do trecho lido — o que MUDA ou se resolve nele, não uma descrição genérica do conteúdo.'),
  moments: z.array(z.object({
    label: z.string().describe('Nome curto do momento (2-4 palavras, no idioma pedido), ex: "Os sonhos".'),
    chapter: z.number().int().describe('O número do capítulo (dentro da faixa lida) onde este momento acontece.'),
    verseStart: z.number().int().min(1).describe('Primeiro versículo deste momento, dentro do capítulo acima.'),
    verseEnd: z.number().int().min(1).describe('Último versículo deste momento (igual a verseStart se for um só).'),
    text: z.string().describe('Uma frase (no idioma pedido) descrevendo o que acontece nesse momento especificamente.'),
  })).min(2).max(4).describe('3 momentos, em ordem cronológica dentro do trecho, cobrindo do início ao fim do que foi lido (sem sobrepor faixas de versículo). Em trechos muito curtos, 2 bastam.'),
  threadOfStory: z.string().describe('Uma frase (no idioma pedido) ligando este trecho ao que veio ANTES e ao que vem DEPOIS na história bíblica mais ampla — o que faz a Bíblia parecer uma coisa só, não capítulos soltos. Pode citar o capítulo anterior/seguinte por nome.'),
  aboutGod: z.string().describe('Uma frase (no idioma pedido) sobre o que este trecho revela especificamente sobre o caráter/ação de Deus — ancorada no texto, não genérica.'),
  characterName: z.string().describe('O nome (no idioma pedido) do personagem humano central deste trecho — quem protagoniza a ação.'),
  aboutCharacter: z.string().describe('Uma frase (no idioma pedido) sobre o que este trecho revela sobre esse personagem — seu caráter, escolha ou transformação neste momento específico da história dele.'),
  prayer: z.string().describe('Uma oração curta (3-4 frases, no idioma pedido, segunda pessoa — falando COM Deus, não sobre o trecho), nascida do que foi lido (cite o tema/situação do trecho), preparando a pessoa pra refletir em seguida. Nunca genérica a ponto de servir pra qualquer capítulo.'),
})

export async function generateReadingSummary({ book, chStart, chEnd, chapterText, bookInfo, lang }) {
  const overview = bookInfo?.contextOverview ?? bookInfo?.context ?? ''
  const range = chStart === chEnd ? `${chStart}` : `${chStart}–${chEnd}`
  const { output } = await generateText({
    model: MODEL,
    ...deadline(AI_CALL_TIMEOUT_MS.generateReadingSummary),
    output: Output.object({ schema: ReadingSummarySchema }),
    prompt: `Você é um guia devocional. Uma pessoa acabou de terminar de ler ${book} ${range} num app de leitura bíblica e vai ver um fecho antes de refletir — um resumo pra fixar o que leu, não uma nova explicação.

Visão geral do livro: ${overview}

Texto completo que a pessoa acabou de ler (capítulo(s) ${range} de ${book}):
"${chapterText}"

Gere o fecho da leitura. Regra inegociável: cada "momento" precisa apontar pra versículos DE VERDADE dentro do texto acima (chapter/verseStart/verseEnd corretos) — nunca invente uma faixa.

${buildFieldsLangInstruction(lang, 'thesis, moments, threadOfStory, aboutGod, characterName, aboutCharacter, prayer')}`,
  })
  return output
}

// Sugestões de pergunta sobre o trecho selecionado (menu "Perguntar", tela
// 10a do redesign Bento — ver ADENDO: "até três sugestões de pergunta
// geradas para aquele trecho... as sugestões mudam com o trecho"). Mesmo
// espírito de cache compartilhado de generateChapterContext: o trecho é o
// mesmo pra todo mundo, então o resultado é cacheado por
// book+chapter+verseStart+verseEnd+lang na borda (ver
// api/suggest-passage-questions.js). São só os rótulos dos chips — a
// resposta em si continua vindo de answerAboutPassage, por usuário.
const PassageSuggestionsSchema = z.object({
  questions: z.array(z.string()).length(3).describe('Exatamente 3 perguntas curtíssimas (2 a 4 palavras cada, no idioma pedido, com "?" quando for pergunta) que uma pessoa faria sobre ESTE trecho específico — ex: "O que isso significa?", "Por que sete?", "Contexto histórico". A primeira é sempre a de significado; as outras duas nascem de um detalhe concreto do trecho (um número, um nome, um lugar, um gesto). Nunca perguntas de aconselhamento pessoal nem de doutrina de denominação.'),
})

export async function suggestPassageQuestions({ book, chapter, verseRange, passageText, lang }) {
  const { output } = await generateText({
    model: MODEL,
    ...deadline(AI_CALL_TIMEOUT_MS.suggestPassageQuestions),
    maxOutputTokens: SHORT_MAX_OUTPUT_TOKENS,
    output: Output.object({ schema: PassageSuggestionsSchema }),
    prompt: `Uma pessoa selecionou este trecho enquanto lia ${book} ${chapter}:${verseRange} num app de leitura devocional e vai ver três sugestões de pergunta prontas pra tocar (em vez de digitar):

"${passageText}"

Gere as 3 sugestões. Curtas o bastante pra caber num chip de 12px.

${buildFieldsLangInstruction(lang, 'questions')}`,
  })
  return output
}

// "Escrever com ajuda" (tela 25b) — transforma um desabafo longo num
// pedido de oração de até 240 caracteres, em primeira pessoa. Só gera o
// rascunho — a pessoa aprova (ou edita) antes de publicar; nunca
// automático, nunca salva sozinho.
const ComposePrayerRequestSchema = z.object({
  request: z.string().max(240).describe('O pedido de oração reescrito como UMA frase curta (até 240 caracteres), em primeira pessoa, no idioma pedido — preserva o assunto e o sentimento real do desabafo original, sem inventar detalhes nem adicionar uma conclusão piedosa que a pessoa não escreveu.'),
})

export async function composePrayerRequest({ text, lang }) {
  const { output } = await generateText({
    model: MODEL,
    ...deadline(AI_CALL_TIMEOUT_MS.composePrayerRequest),
    maxOutputTokens: SHORT_MAX_OUTPUT_TOKENS,
    output: Output.object({ schema: ComposePrayerRequestSchema }),
    prompt: `Uma pessoa escreveu um desabafo longo que quer transformar num pedido de oração curto pra compartilhar com seu grupo ou amigos:

"${text}"

Reescreva como um pedido de oração de até 240 caracteres, em primeira pessoa, mantendo o assunto e o sentimento reais do desabafo.

${buildFieldsLangInstruction(lang, 'request')}`,
  })
  return output
}

// Resumo semanal em texto (31b, Bloco 13) — o texto que a tela 31b mostra
// (e que api/send-weekly-digest.js também usa), pessoal e específico —
// abre pelo TEMA que se repetiu (a única "interpretação" que a IA faz, e só
// com palavras que a pessoa escreveu/marcou), fecha ligando com o que ela
// cumpriu ou não da aplicação da semana. Mesma regra dura de sempre: nunca
// inventa versículo nem interpreta a vida da pessoa além do que ela mesma
// escreveu. Só chamada quando a semana NÃO é em branco (ver isBlankWeek em
// weeklySummaryMath.js) — semana em branco não gera texto nenhum.
const WeeklySummarySchema = z.object({
  openingParagraph: z.string().describe('2-3 frases (no idioma pedido) abrindo pelo TEMA que mais se repetiu nas anotações da semana — cite o(s) livro(s)/capítulo(s) lidos e, se houver, uma frase entre aspas de uma nota real da pessoa. Nunca invente um versículo ou detalhe que não esteja no material fornecido.'),
  closingParagraph: z.string().describe('1-2 frases (no idioma pedido) ligando o tema com a aplicação pessoal da semana (se houver uma frase de aplicação fornecida) — use as palavras da própria pessoa, sem dizer nem perguntar se ela a cumpriu. Se não houver frase de aplicação nenhuma, feche com uma frase breve e concreta sobre a constância da semana (dias cumpridos), sem virar conselho genérico.'),
  nextWeekQuestion: z.string().describe('Uma pergunta curta (1 frase, no idioma pedido) pra pensar/conversar na semana que vem, nascida do TEMA desta semana (não de um versículo novo) — pessoal, concreta, sem resposta "certa". Ex: se o tema foi espera, algo como "O que muda quando a resposta chegar?"'),
})

export async function generateWeeklySummaryText({ lang, notesText, applicationLine }) {
  const { output } = await generateText({
    model: MODEL,
    ...deadline(AI_CALL_TIMEOUT_MS.generateWeeklySummaryText),
    output: Output.object({ schema: WeeklySummarySchema }),
    prompt: `Você está escrevendo o resumo semanal de um app de leitura devocional da Bíblia, pra tela que a própria pessoa vê no domingo à noite. Tom pastoral e pessoal, olhando de perto pro que ELA viveu — nunca genérico ou motivacional vazio.

Anotações que essa pessoa escreveu essa semana (leitura, reflexões, notas):
${notesText || '(nenhuma anotação escrita essa semana)'}

Aplicação pessoal da semana (frase escrita pela própria pessoa):
${applicationLine || '(nenhuma frase de aplicação essa semana)'}

Com base SÓ no que está acima, escreva o parágrafo de abertura (pelo tema), o parágrafo de fechamento (ligando com a aplicação) e a pergunta pra semana que vem.
${buildFieldsLangInstruction(lang, 'openingParagraph, closingParagraph e nextWeekQuestion')}`,
  })
  return output
}

// Sugestão de "pergunta da semana" pro Plano do grupo (quadro 22d) — a IA
// propõe, mas quem publica de verdade é o líder, que sempre revisa e pode
// editar antes de enviar (ver README, regra "a voz na Comunidade continua
// humana"); esta função só escreve o RASCUNHO. Uma chamada só (não duas
// como findThemePassages) — é um rascunho de 1 frase que um humano sempre
// reescreve ou aprova antes de valer, o ganho de uma segunda passada de
// revisão não compensa o custo aqui.
const WeeklyQuestionSchema = z.object({
  question: z.string().describe('Uma pergunta curta (1 frase, no idioma pedido) pra abrir a discussão de um grupo de leitura sobre este capítulo — ancorada num detalhe concreto do texto (um número, um nome, um gesto, uma tensão da narrativa), que convida reflexão pessoal, nunca testa conhecimento nem tem resposta "certa". Ex: "Paulo escreve da prisão e fala em alegria doze vezes. De onde vem a sua, quando as coisas não vão bem?"'),
})

export async function suggestWeeklyQuestion({ book, chStart, chEnd, chapterText, bookInfo, lang }) {
  const overview = bookInfo?.contextOverview ?? bookInfo?.context ?? ''
  const range = chStart === chEnd ? `${chStart}` : `${chStart}–${chEnd}`
  const { output } = await generateText({
    model: MODEL,
    ...deadline(AI_CALL_TIMEOUT_MS.suggestWeeklyQuestion),
    maxOutputTokens: SHORT_MAX_OUTPUT_TOKENS,
    output: Output.object({ schema: WeeklyQuestionSchema }),
    prompt: `Você está sugerindo a "pergunta da semana" pra sala de discussão de um grupo de leitura bíblica, sobre ${book} ${range}, dentro de um app de leitura devocional. Um líder humano vai revisar e pode editar antes de publicar — a voz final é dele, não a sua; escreva um rascunho forte o bastante pra já servir quase pronto.

Visão geral do livro: ${overview}

Texto do capítulo:
"${chapterText}"

Gere a pergunta. Uma frase só, ancorada num detalhe concreto do texto, sem resposta certa/errada.

${buildFieldsLangInstruction(lang, 'question')}`,
  })
  return output.question
}
