// Área Campanhas do painel (2026-12-15): os links de anúncio e o relatório
// por código. Ver supabase/migrations/0103_campanhas.sql e
// src/admin/campaignMath.js.
//
// Quem entra: admin e quem está em CAMPAIGN_VIEWER_EMAILS (a agência), os
// dois com a segunda etapa — requireCampaignAccess. A resposta só tem
// TOTAIS por código: nunca o id, o e-mail ou o nome de uma conta. As contas
// são lidas aqui dentro só para somar.
//
// POST { op }
//   'report'  { days: 7|30|90|0 }      -> { rows, totals, days, role }
//   'create'  { name, code }           -> { link }
//   'archive' { code, archived: bool } -> { ok }
import { createClient } from '@supabase/supabase-js'
import { requireCampaignAccess } from '../_lib/adminAuth.js'
import { fetchAllPaged } from '../_lib/paged.js'
import { brazilToday } from '../_lib/brazilDay.js'
import { PERIODS, normalizeCode, cleanName, validateLink, campaignLink, sinceDay, buildReport } from '../../src/admin/campaignMath.js'

const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

async function report(days) {
  const { dateKey: todayKey } = brazilToday()
  const since = sinceDay(days, todayKey)

  const [linksRes, dailyRes, originsRes] = await Promise.all([
    supabaseAdmin.from('campaign_links').select('code, name, created_at, archived_at').order('created_at', { ascending: false }).limit(500),
    fetchAllPaged(supabaseAdmin, 'campaign_daily', 'code, day, visits, signups', { apply: q => (since ? q.gte('day', since) : q), order: ['code', 'day'] }),
    fetchAllPaged(supabaseAdmin, 'account_origin', 'user_id, campaign_code, created_at', {
      apply: q => (since ? q.not('campaign_code', 'is', null).gte('created_at', `${since}T03:00:00Z`) : q.not('campaign_code', 'is', null)),
      order: ['user_id'],
    }),
  ])
  for (const r of [linksRes, dailyRes, originsRes]) if (r.error) throw new Error(r.error.message)
  const daily = dailyRes.data ?? []
  const origins = originsRes.data ?? []

  // Testes e assinaturas só das contas com código (quem autorizou).
  const ids = origins.map(o => o.user_id)
  const trialIds = new Set()
  const paidIds = new Set()
  for (let i = 0; i < ids.length; i += 200) {
    const slice = ids.slice(i, i + 200)
    const [trials, subs] = await Promise.all([
      supabaseAdmin.from('premium_trials').select('user_id').in('user_id', slice),
      supabaseAdmin.from('subscriptions').select('user_id, access_type, status').in('user_id', slice),
    ])
    if (trials.error) throw new Error(trials.error.message)
    if (subs.error) throw new Error(subs.error.message)
    for (const t of trials.data ?? []) trialIds.add(t.user_id)
    // Mesmo critério do cartão "Contas e origem": assinatura recorrente ativa.
    for (const s of subs.data ?? []) if (s.access_type === 'recurring' && s.status === 'active') paidIds.add(s.user_id)
  }

  // Daqui para fora, só o código e dois sim/não por conta — sem id.
  const accounts = origins.map(o => ({ code: o.campaign_code, trial: trialIds.has(o.user_id), paid: paidIds.has(o.user_id) }))
  return buildReport({ links: linksRes.data ?? [], daily, accounts })
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })

  const caller = await requireCampaignAccess(req, res)
  if (!caller) return

  const body = req.body && typeof req.body === 'object' ? req.body : {}
  const op = body.op ?? 'report'

  try {
    if (op === 'report') {
      const days = PERIODS.includes(Number(body.days)) ? Number(body.days) : 30
      const { rows, totals } = await report(days)
      return res.status(200).json({ rows, totals, days, role: caller.role })
    }

    if (op === 'create') {
      const name = cleanName(body.name)
      const code = normalizeCode(body.code)
      const { data: existing, error: listErr } = await supabaseAdmin.from('campaign_links').select('code').limit(1000)
      if (listErr) throw new Error(listErr.message)
      const problem = validateLink({ name, code }, (existing ?? []).map(l => l.code))
      if (problem !== 'ok') return res.status(400).json({ error: `invalid_${problem}` })
      const { error } = await supabaseAdmin.from('campaign_links').insert({ code, name, created_by: caller.id })
      // Duas pessoas criando o mesmo código ao mesmo tempo: a chave primária decide.
      if (error?.code === '23505') return res.status(400).json({ error: 'invalid_taken' })
      if (error) throw new Error(error.message)
      return res.status(200).json({ link: { code, name, url: campaignLink(code) } })
    }

    if (op === 'archive') {
      const code = normalizeCode(body.code)
      const { error } = await supabaseAdmin.from('campaign_links').update({ archived_at: body.archived === false ? null : new Date().toISOString() }).eq('code', code)
      if (error) throw new Error(error.message)
      return res.status(200).json({ ok: true })
    }

    return res.status(400).json({ error: 'unknown_op' })
  } catch (err) {
    console.error('[admin/campaigns]', op, err?.message ?? err)
    return res.status(500).json({ error: 'query_failed' })
  }
}
