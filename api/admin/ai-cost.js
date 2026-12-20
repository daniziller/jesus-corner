// POST /api/admin/ai-cost — "estudos gerados e custo de IA por pessoa":
// no mês escolhido (um dos últimos 6), quanto cada pessoa gastou em texto
// gerado, quantos estudos gerou, quantas perguntas fez e quanta voz usou;
// e o histórico de custo por mês. As contas estão em
// api/_lib/aiCostView.js. Só admin, com MFA.
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '../_lib/adminAuth.js'
import { listAllUsers } from '../_lib/adminUsers.js'
import { fetchAllPaged } from '../_lib/paged.js'
import { MONTHLY_BUDGET_MICROS } from '../_lib/aiBudget.js'
import { MAX_STUDIES_PER_MONTH } from '../../src/studies/studyGenerationQuota.js'
import { buildAiCost, lastMonths, monthRange } from '../_lib/aiCostView.js'

const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })
  const caller = await requireAdmin(req, res)
  if (!caller) return

  const now = new Date()
  const months = lastMonths(now.getTime())
  const month = months.includes(req.body?.month) ? req.body.month : months[months.length - 1]
  const [start, end] = monthRange(month)
  const startIso = new Date(start).toISOString()
  const endIso = new Date(end).toISOString()

  try {
    const [users, subs, trials, usage, featureUsage, studyGenerations, userData, chats, voice] = await Promise.all([
      listAllUsers(),
      fetchAllPaged(supabaseAdmin, 'subscriptions', 'user_id, status, access_type', { order: ['user_id'] }),
      fetchAllPaged(supabaseAdmin, 'premium_trials', 'user_id, ends_at', { order: ['user_id'] }),
      fetchAllPaged(supabaseAdmin, 'ai_usage_monthly', 'user_id, month, cost_micros, calls, input_tokens, output_tokens', { apply: q => q.gte('month', months[0]), order: ['user_id', 'month'] }),
      fetchAllPaged(supabaseAdmin, 'ai_usage_by_feature', 'user_id, month, feature, cost_micros, calls', { apply: q => q.eq('month', month), order: ['user_id', 'feature'] }),
      fetchAllPaged(supabaseAdmin, 'study_generations_monthly', 'user_id, month, generated', { apply: q => q.gte('month', months[0]), order: ['user_id', 'month'] }),
      fetchAllPaged(supabaseAdmin, 'user_data', 'user_id, theme_plans, ai_studies', { order: ['user_id'] }),
      fetchAllPaged(supabaseAdmin, 'text_ai_chats', 'id, user_id, created_at', { apply: q => q.eq('role', 'user').gte('created_at', startIso).lt('created_at', endIso) }),
      fetchAllPaged(supabaseAdmin, 'tts_daily_usage', 'user_id, day, generated', { apply: q => q.gte('day', `${month}-01`).lte('day', `${month}-31`), order: ['user_id', 'day'] }),
    ])
    const failed = [subs, trials, usage].find(r => r.error)
    if (failed) {
      console.error('admin/ai-cost query failed:', failed.error.message)
      return res.status(500).json({ error: 'query_failed' })
    }
    // Sem estas, a tela continua valendo: só sai sem a parte que faltou.
    for (const [name, r] of [['ai_usage_by_feature', featureUsage], ['study_generations_monthly', studyGenerations], ['user_data', userData], ['text_ai_chats', chats], ['tts_daily_usage', voice]]) {
      if (r.error) console.error(`admin/ai-cost ${name} query failed:`, r.error.message)
    }
    // Dos estudos salvos só a data e a origem saem do banco para a conta;
    // o conteúdo não vai para o painel.
    const slim = (userData.data ?? []).map(d => ({
      user_id: d.user_id,
      theme_plans: (d.theme_plans ?? []).map(p => ({ origin: p?.origin, createdAt: p?.createdAt })),
      ai_studies: (d.ai_studies ?? []).map(p => ({ origin: p?.origin, createdAt: p?.createdAt })),
    }))
    return res.status(200).json(buildAiCost({
      users, subscriptions: subs.data, trials: trials.data, usage: usage.data, featureUsage: featureUsage.data ?? [],
      studyGenerations: studyGenerations.data ?? [], userData: slim, chats: chats.data ?? [], voice: voice.data ?? [],
      now, month, budgetMicros: MONTHLY_BUDGET_MICROS, maxStudies: MAX_STUDIES_PER_MONTH,
    }))
  } catch (err) {
    console.error('admin/ai-cost failed:', err?.message)
    return res.status(500).json({ error: 'server_error' })
  }
}
