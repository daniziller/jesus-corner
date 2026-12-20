// Campanhas — os passos de quem chegou por um anúncio (2026-12-15).
//
// O aparelho de quem se cadastrou por um link de anúncio guarda o código
// por até 30 dias (src/analytics/campaignTrack.js) e chama aqui quando o
// app abre. Este endpoint confere NA CONTA de quem chamou o que aconteceu
// de verdade (quantos dias tem a conta, se começou o teste, se assina) e
// soma no anúncio: primeira abertura, volta no 3º e no 7º dia, teste
// grátis, assinatura mensal/anual.
//
// É uma soma por anúncio e por dia (campaign_daily). O servidor não fica
// sabendo, depois, de qual anúncio a conta veio — isso só acontece para
// quem marcou a caixa no cadastro (account_origin). O aparelho diz o que já
// foi contado (`counted`), e o banco guarda só QUAIS passos a conta já
// contou, sem o código do anúncio (campaign_ping_counted, 0123), para a
// mesma conta não somar o mesmo passo duas vezes.
//
// POST { code, counted: [] } -> { counted: [], done: bool }
import { createClient } from '@supabase/supabase-js'
import { isValidCode, planPing, brazilDay, daysBetween } from '../src/admin/campaignMath.js'

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY
const supabaseAdmin = createClient(SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })

  const authHeader = req.headers.authorization
  if (!authHeader) return res.status(401).json({ error: 'unauthorized' })
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: authHeader } } })
  const { data: userData, error: userErr } = await supabase.auth.getUser()
  if (userErr || !userData?.user) return res.status(401).json({ error: 'unauthorized' })
  const user = userData.user

  const { code, counted } = req.body ?? {}
  if (typeof code !== 'string' || !isValidCode(code)) return res.status(400).json({ error: 'invalid_code' })
  if (counted !== undefined && !Array.isArray(counted)) return res.status(400).json({ error: 'invalid_payload' })

  try {
    const ageDays = daysBetween(brazilDay(user.created_at), brazilDay(Date.now()))
    const [trial, sub] = await Promise.all([
      supabaseAdmin.from('premium_trials').select('user_id').eq('user_id', user.id).maybeSingle(),
      supabaseAdmin.from('subscriptions').select('plan, status, access_type').eq('user_id', user.id).maybeSingle(),
    ])
    if (trial.error) throw new Error(trial.error.message)
    if (sub.error) throw new Error(sub.error.message)
    // Mesmo critério do painel: assinatura recorrente ativa.
    const subPlan = sub.data?.access_type === 'recurring' && sub.data?.status === 'active' ? sub.data.plan : null

    const plan = planPing({ ageDays, counted: (counted ?? []).slice(0, 10), hasTrial: !!trial.data, subPlan })
    // Tudo num comando só: ou somam todos os passos, ou nenhum.
    if (plan.events.length) {
      // Cada passo conta uma vez por conta (migration 0123): repetir a
      // chamada sem a lista `counted` não soma de novo. Sem a função no
      // banco, vale a soma antiga (0104).
      let { error } = await supabaseAdmin.rpc('record_campaign_events_once', { p_user_id: user.id, p_code: code, p_events: plan.events })
      if (error && (error.code === 'PGRST202' || error.code === '42883')) {
        ({ error } = await supabaseAdmin.rpc('record_campaign_events', { p_code: code, p_events: plan.events }))
      }
      if (error) throw new Error(error.message)
    }
    return res.status(200).json({ counted: plan.counted, done: plan.done })
  } catch (err) {
    console.error('[campaign-ping]', err?.message ?? err)
    return res.status(500).json({ error: 'ping_failed' })
  }
}
