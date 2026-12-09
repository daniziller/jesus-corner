// Limite de 4 estudos por mês, por conta (regra 4 §3), contado por
// GERAÇÃO (decisão dela, 2026-12-09 — ver src/studies/
// studyGenerationQuota.js). Vale para os dois endpoints que geram estudo:
// api/generate-theme-plan.js (todos os formatos da tela nova de criar
// estudo, o plano por tema e a proposta para o grupo) e
// api/generate-study.js. Conta admin (isAdminEmail) fica fora, nos dois.
//
// Como funciona:
//   1. Antes de gerar, readStudyQuota lê study_generations_monthly
//      (migração 0091) e, como piso da virada, os estudos criados ainda
//      salvos neste mês (user_data.theme_plans + ai_studies).
//   2. Só depois que a geração deu certo (a resposta 200 vai sair),
//      recordStudyGeneration soma uma vaga pela RPC add_study_generation
//      (soma atômica no banco). Falha da IA ou validação recusada não gasta.
//
// Duas gerações disparadas ao mesmo tempo com 3 vagas usadas podem passar
// as duas pela leitura (fica 5): a soma nunca se perde, só a checagem não
// trava em paralelo. O custo continua preso ao teto mensal de IA
// (api/_lib/aiBudget.js).
import { createClient } from '@supabase/supabase-js'
import { studyMonth, usedThisMonth, quotaState } from '../../src/studies/studyGenerationQuota.js'

let admin = null
function supabaseAdmin() {
  if (!admin) admin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  return admin
}

// { used, max, remaining, exhausted }. `savedPlans` são as listas salvas
// (theme_plans + ai_studies) já lidas pelo endpoint.
export async function readStudyQuota(userId, savedPlans, { db = supabaseAdmin(), nowMs = Date.now() } = {}) {
  const { data, error } = await db
    .from('study_generations_monthly')
    .select('generated')
    .eq('user_id', userId)
    .eq('month', studyMonth(nowMs))
    .maybeSingle()
  // Sem conseguir ler a tabela, vale ao menos a contagem pelos salvos (a
  // regra antiga) — não libera tudo às cegas nem pune quem paga por uma
  // falha nossa.
  if (error) console.error('[studyQuota] leitura das gerações falhou:', error.message)
  return quotaState(usedThisMonth(data?.generated ?? 0, savedPlans, nowMs))
}

// Gasta uma vaga. Chamado só depois de uma geração bem-sucedida. Falhar
// aqui não derruba a resposta (o estudo já foi gerado e pago): fica no log.
export async function recordStudyGeneration(userId, feature, { db = supabaseAdmin(), nowMs = Date.now() } = {}) {
  const { data, error } = await db.rpc('add_study_generation', { p_user_id: userId, p_month: studyMonth(nowMs) })
  if (error) {
    console.error(`[studyQuota] não gravou a geração (${feature}) de ${userId}:`, error.message)
    return null
  }
  return data
}
