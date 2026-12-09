// Começa o teste grátis de 3 dias do Premium (pedido de 2026-12-09) — sem
// cartão, uma vez por conta. O app chama logo depois do cadastro, quando a
// pessoa escolheu "Começar 3 dias grátis" no fim do onboarding (ver
// src/billing/trialStore.js / applyPendingTrial).
//
// A pessoa não escolhe nada aqui: a duração e a origem são fixas no
// servidor. Quem pode: conta nova (até TRIAL_MAX_ACCOUNT_AGE_DAYS), que
// nunca assinou e nunca teve teste — a chave primária de premium_trials é o
// que impede um segundo teste, mesmo com duas chamadas ao mesmo tempo.
import { createClient } from '@supabase/supabase-js'
import { TRIAL_DAYS, trialEndsAt, trialBlockedBy } from '../src/billing/trialMath.js'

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
  const caller = userData.user

  const [{ data: existing, error: trialErr }, { data: sub, error: subErr }] = await Promise.all([
    supabaseAdmin.from('premium_trials').select('started_at, ends_at').eq('user_id', caller.id).maybeSingle(),
    supabaseAdmin.from('subscriptions').select('status, access_type').eq('user_id', caller.id).maybeSingle(),
  ])
  if (trialErr || subErr) {
    console.error('start-trial lookup failed:', (trialErr || subErr).message)
    return res.status(500).json({ error: 'lookup_failed' })
  }
  // Já teve (ou está no) teste: devolve o que existe, sem erro — o app
  // pode chamar de novo depois de um refresh sem medo.
  if (existing) return res.status(200).json({ started: false, reason: 'already_used', trial: existing })

  const blocked = trialBlockedBy({ sub, accountCreatedAt: caller.created_at })
  if (blocked) return res.status(200).json({ started: false, reason: blocked })

  const now = Date.now()
  const row = { user_id: caller.id, started_at: new Date(now).toISOString(), ends_at: trialEndsAt(now), source: 'onboarding' }
  const { error: insertErr } = await supabaseAdmin.from('premium_trials').insert(row)
  if (insertErr) {
    // 23505 = duas chamadas ao mesmo tempo; a outra já gravou.
    if (insertErr.code === '23505') {
      const { data: again } = await supabaseAdmin.from('premium_trials').select('started_at, ends_at').eq('user_id', caller.id).maybeSingle()
      return res.status(200).json({ started: false, reason: 'already_used', trial: again })
    }
    console.error('start-trial insert failed:', insertErr.message)
    return res.status(500).json({ error: 'insert_failed' })
  }
  return res.status(200).json({ started: true, days: TRIAL_DAYS, trial: { started_at: row.started_at, ends_at: row.ends_at } })
}
