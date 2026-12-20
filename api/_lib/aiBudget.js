// Limite de gasto com IA por pessoa (pedido dela, 2026-11-18): cada conta
// Premium pode gastar até US$1,50 por mês em texto gerado (perguntas sobre
// o texto, resumos, planos, estudos). Acabou, esses recursos respondem
// `ai_budget_reached` até o mês seguinte. A voz natural fica FORA do
// limite: é gerada conforme o uso e guardada pra todos (api/tts.js,
// api/_lib/ttsCache.js), então cada trecho custa uma vez só, ao app. A conta
// grátis nem chega aqui — não usa IA nenhuma (api/_lib/caller.js e
// entitlement.js barram antes).
//
// Como funciona:
//   1. Antes de gerar, o endpoint chama ensureAiBudget: lê o gasto do mês
//      (ai_usage_monthly) e recusa se já bateu o teto.
//   2. A geração roda dentro de meterAi(userId, feature, fn). Antes de
//      chamar o modelo, meterAi reserva uma estimativa no gasto do mês de
//      forma atômica (reserve_ai_usage); se o teto já foi batido — por
//      pedidos em paralelo que passaram juntos pelo passo 1 — recusa.
//      Toda chamada ao modelo em api/_lib/ai.js passa por um generateText
//      medido, que soma os tokens usados ao medidor aberto por meterAi.
//   3. Ao terminar (dê certo ou não), meterAi troca a reserva pelo custo
//      real (settle_ai_usage, soma atômica no banco).
//
// O custo usa o preço de tabela do modelo, sem desconto de cache: o número
// sai igual ou um pouco ACIMA do que de fato se paga — o limite nunca é
// estourado por subestimar.
//
// O mês é o de Brasília (aaaa-mm), o mesmo fuso do resto do painel.
import { AsyncLocalStorage } from 'node:async_hooks'
import { createClient } from '@supabase/supabase-js'

// US$ por milhão de tokens. anthropic/claude-sonnet-5 no Vercel AI Gateway
// (o MODEL de api/_lib/ai.js): US$2 de entrada, US$10 de saída. Trocar o
// modelo lá exige atualizar o preço aqui — um modelo sem preço conhecido
// é cobrado pelo mais caro da tabela, nunca de graça.
export const MODEL_PRICES = {
  'anthropic/claude-sonnet-5': { inputPerM: 2, outputPerM: 10 },
}
const FALLBACK_PRICE = Object.values(MODEL_PRICES).reduce((a, b) => (b.outputPerM > a.outputPerM ? b : a))

// O teto mensal por pessoa, em dólares (era US$2; baixou para US$1,50 em
// 2026-11-18, pra sobrar margem até no plano anual vendido pela loja). Só
// texto gerado — a voz natural não entra.
export const MONTHLY_BUDGET_USD = 1.5
export const MONTHLY_BUDGET_MICROS = Math.round(MONTHLY_BUDGET_USD * 1_000_000)

const BRAZIL_OFFSET_MS = 3 * 60 * 60 * 1000

// 'aaaa-mm' no fuso de Brasília.
export function budgetMonth(nowMs = Date.now()) {
  return new Date(nowMs - BRAZIL_OFFSET_MS).toISOString().slice(0, 7)
}

// Quando o limite volta: meia-noite do dia 1 do mês seguinte, em Brasília
// (ISO, UTC).
export function budgetResetsAt(nowMs = Date.now()) {
  const br = new Date(nowMs - BRAZIL_OFFSET_MS)
  return new Date(Date.UTC(br.getUTCFullYear(), br.getUTCMonth() + 1, 1) + BRAZIL_OFFSET_MS).toISOString()
}

// Os tokens de uma resposta do AI SDK — `usage` mudou de nome entre
// versões (inputTokens/outputTokens agora; promptTokens/completionTokens
// antes). Ausente ou inválido conta como zero.
export function tokensOf(usage) {
  const n = v => (Number.isFinite(v) && v > 0 ? Math.round(v) : 0)
  return {
    input: n(usage?.inputTokens ?? usage?.promptTokens),
    output: n(usage?.outputTokens ?? usage?.completionTokens),
  }
}

// Custo em micro-dólares (1 dólar = 1.000.000), arredondado pra cima.
export function costMicros({ input = 0, output = 0 }, model) {
  const price = MODEL_PRICES[model] ?? FALLBACK_PRICE
  return Math.ceil(input * price.inputPerM + output * price.outputPerM)
}

// O que sobra no mês, a partir do gasto (micro-dólares).
export function budgetState(spentMicros, nowMs = Date.now()) {
  const spent = Math.max(0, Number(spentMicros) || 0)
  return {
    spentMicros: spent,
    limitMicros: MONTHLY_BUDGET_MICROS,
    remainingMicros: Math.max(0, MONTHLY_BUDGET_MICROS - spent),
    exhausted: spent >= MONTHLY_BUDGET_MICROS,
    resetsAt: budgetResetsAt(nowMs),
  }
}

let admin = null
function supabaseAdmin() {
  if (!admin) admin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  return admin
}

export async function readBudget(userId, { db = supabaseAdmin(), nowMs = Date.now() } = {}) {
  const { data, error } = await db
    .from('ai_usage_monthly')
    .select('cost_micros')
    .eq('user_id', userId)
    .eq('month', budgetMonth(nowMs))
    .maybeSingle()
  // Sem conseguir ler o gasto, não libera às cegas — mas também não pune
  // quem paga por uma falha nossa: deixa passar e registra o erro. O teto
  // continua valendo assim que a leitura voltar.
  if (error) console.error('[aiBudget] leitura do gasto falhou:', error.message)
  return budgetState(data?.cost_micros ?? 0, nowMs)
}

// Consentimento da escrita assistida (revisão de LGPD, 2026-11-18). Tudo
// que passa por aqui manda texto que a pessoa escreveu (perguntas,
// anotações, pedidos de oração, respostas de estudo) para o modelo, fora do
// Brasil — e texto de fé é dado sensível (art. 5º II). Isso pede um
// consentimento próprio, específico e destacado (art. 11 I e art. 33 VIII),
// separado do aceite geral: ai_processing, opt-in, que a pessoa pode
// desligar em Perfil → Privacidade. A linha mais recente vence.
export async function readAiConsent(userId, { db = supabaseAdmin() } = {}) {
  const { data, error } = await db.from('consents')
    .select('granted')
    .eq('user_id', userId).eq('purpose', 'ai_processing')
    .order('created_at', { ascending: false })
    .limit(1).maybeSingle()
  if (error) throw error
  return data?.granted === true
}

// Confere, antes de gerar: (1) o consentimento da escrita assistida — sem
// ele, 403 `ai_consent_required` (o app pede o consentimento ali mesmo, ver
// src/privacy/aiConsentGate.js); (2) o teto do mês — bateu, 429 com quando
// volta. Devolve false nos dois casos (`if (!(await ensureAiBudget(res,
// id))) return`). Todo endpoint que manda texto da pessoa pra IA passa por
// aqui (direto ou por requireCaller com budget: true).
export async function ensureAiBudget(res, userId, opts) {
  let consented
  try {
    consented = await readAiConsent(userId, opts)
  } catch (err) {
    // Sem conseguir confirmar o consentimento, não manda texto pra fora.
    console.error('[aiBudget] leitura do consentimento falhou:', err.message)
    res.status(503).json({ error: 'consent_check_failed' })
    return false
  }
  if (!consented) {
    res.status(403).json({ error: 'ai_consent_required' })
    return false
  }
  const state = await readBudget(userId, opts)
  if (!state.exhausted) return true
  res.status(429).json({ error: 'ai_budget_reached', resetsAt: state.resetsAt })
  return false
}

// ── O medidor ───────────────────────────────────────────────────────────
const meterStore = new AsyncLocalStorage()

// Chamado pelo generateText medido de api/_lib/ai.js a cada resposta do
// modelo. Fora de um meterAi (não deveria acontecer), só avisa no log.
export function recordModelUsage(model, usage) {
  const meter = meterStore.getStore()
  const tokens = tokensOf(usage)
  if (!meter) {
    console.warn('[aiBudget] chamada de IA fora de meterAi — custo não atribuído a ninguém:', model, tokens)
    return
  }
  meter.input += tokens.input
  meter.output += tokens.output
  meter.micros += costMicros(tokens, model)
}

// Quanto reservar antes de cada geração, em micro-dólares. No fim, a
// reserva é trocada pelo custo real. A média real em produção fica perto de
// US$0,016 por chamada (2026-12), mas a reserva cobre o PIOR caso de uma
// chamada — teto de 8 mil tokens de saída (US$0,08, DEFAULT_MAX_OUTPUT_TOKENS
// em api/_lib/ai.js) mais a entrada. Era US$0,02 até a revisão de segurança
// de 2026-12-20: com a reserva abaixo do custo possível, ~75 pedidos em
// paralelo passavam juntos e o mês estourava várias vezes o teto; e quando
// a função era encerrada por tempo (sem acertar no fim), ficava gravado só
// US$0,02 de uma chamada que custou mais.
export const DEFAULT_RESERVE_MICROS = 100_000

// O mês já bateu o teto no momento de reservar (pedidos em paralelo que
// passaram juntos por ensureAiBudget). Os endpoints respondem 429 com
// aiFailureResponse.
export class AiBudgetReachedError extends Error {
  constructor(resetsAt) {
    super('ai_budget_reached')
    this.code = 'ai_budget_reached'
    this.resetsAt = resetsAt
  }
}

export function isAiBudgetReached(err) {
  return err?.code === 'ai_budget_reached'
}

// A resposta de erro de uma geração: 429 se foi o teto (com quando volta),
// 502 para qualquer outra falha.
export function aiFailureResponse(res, err) {
  if (isAiBudgetReached(err)) return res.status(429).json({ error: 'ai_budget_reached', resetsAt: err.resetsAt })
  return res.status(502).json({ error: 'ai_generation_failed' })
}

async function rpcSafe(db, fn, args) {
  try {
    return await db.rpc(fn, args)
  } catch (err) {
    return { data: null, error: err }
  }
}

// Roda `fn` medindo toda chamada ao modelo feita dentro dela.
//
// Antes de gerar, reserva uma estimativa no gasto do mês, de forma atômica
// no banco (reserve_ai_usage, migração 0095): vários pedidos ao mesmo
// tempo não passam todos pela conferência antes de o contador subir. Se o
// mês já bateu o teto, lança AiBudgetReachedError sem chamar o modelo.
//
// No fim (dê certo ou não), troca a reserva pelo custo real
// (settle_ai_usage) — também quando `fn` falha depois de já ter gasto
// tokens (uma resposta recusada pela verificação custou do mesmo jeito).
//
// Se a reserva falhar por erro nosso (banco fora, função ainda não criada),
// segue sem reserva, como antes, e grava só o custo real no fim — não pune
// quem paga por uma falha nossa.
export async function meterAi(userId, feature, fn, { db = supabaseAdmin(), nowMs = Date.now(), reserveMicros = DEFAULT_RESERVE_MICROS } = {}) {
  const month = budgetMonth(nowMs)
  let reserved = 0
  const reservation = await rpcSafe(db, 'reserve_ai_usage', {
    p_user_id: userId,
    p_month: month,
    p_est_micros: reserveMicros,
    p_limit_micros: MONTHLY_BUDGET_MICROS,
  })
  if (reservation.error) {
    console.error(`[aiBudget] não reservou (${feature}) de ${userId}, segue sem reserva:`, reservation.error.message)
  } else if (reservation.data === false) {
    throw new AiBudgetReachedError(budgetResetsAt(nowMs))
  } else {
    reserved = reserveMicros
  }

  const meter = { input: 0, output: 0, micros: 0 }
  try {
    return await meterStore.run(meter, fn)
  } finally {
    const used = meter.micros > 0 || meter.input > 0 || meter.output > 0
    if (reserved > 0) {
      const { error } = await rpcSafe(db, 'settle_ai_usage', {
        p_user_id: userId,
        p_month: month,
        p_reserved_micros: reserved,
        p_cost_micros: meter.micros,
        p_input_tokens: meter.input,
        p_output_tokens: meter.output,
      })
      // Sem acertar, a reserva fica como gasto: a conta sai um pouco acima,
      // nunca abaixo.
      if (error) console.error(`[aiBudget] não acertou o uso (${feature}) de ${userId}:`, error.message)
    } else if (used) {
      const { error } = await rpcSafe(db, 'add_ai_usage', {
        p_user_id: userId,
        p_month: month,
        p_cost_micros: meter.micros,
        p_input_tokens: meter.input,
        p_output_tokens: meter.output,
      })
      if (error) console.error(`[aiBudget] não gravou o uso (${feature}) de ${userId}:`, error.message)
    }
    // O mesmo gasto, aberto por recurso (migração 0114) — só para o painel
    // do admin saber em quê a IA foi usada. O limite não depende disto: se
    // falhar, o gasto do mês já ficou gravado acima.
    if (used) {
      const { error } = await rpcSafe(db, 'add_ai_feature_usage', {
        p_user_id: userId,
        p_month: month,
        p_feature: feature,
        p_cost_micros: meter.micros,
        p_input_tokens: meter.input,
        p_output_tokens: meter.output,
      })
      if (error) console.error(`[aiBudget] não gravou o uso por recurso (${feature}) de ${userId}:`, error.message)
    }
  }
}
