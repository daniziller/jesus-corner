// Área Campanhas do painel (2026-12-15): os links de anúncio e o relatório
// por código. Ver supabase/migrations/0103_campanhas.sql e
// src/admin/campaignMath.js.
//
// Quem entra: admin e quem está em CAMPAIGN_VIEWER_EMAILS (a agência), os
// dois com a segunda etapa — requireCampaignAccess. O relatório só tem
// TOTAIS por código: nunca o id, o e-mail ou o nome de uma conta. As contas
// são lidas aqui dentro só para somar. A exceção é a op 'contacts', que
// tem regra de acesso própria.
//
// POST { op }
//   'report'  { days: 7|30|90|0 } | { period: 'month' } | { from, to }
//             -> { rows, totals, unknown, daily, currencies, days, period, role }
//             (período: src/admin/periodMath.js)
//             só contagens: os valores em dinheiro saem (withoutMoney)
//             rows/totals: por anúncio; unknown: origem não identificada;
//             daily: uma linha por dia e por anúncio
//   'create'  { name, code, channels } -> { link } — com channels: true, cria
//             também um código por rede (Meta, TikTok, Web; migração 0126)
//   'archive' { code, archived: bool } -> { ok } — arquiva as redes junto
//   'contacts'                         -> { contacts } — contato publicitário:
//             nome, e-mail e telefone SÓ de quem autorizou esse contato; só
//             admin e CAMPAIGN_CONTACT_VIEWER_EMAILS (canSeeAdContacts)
import { createClient } from '@supabase/supabase-js'
import { requireCampaignAccess, canSeeAdContacts } from '../_lib/adminAuth.js'
import { listAllUsers } from '../_lib/adminUsers.js'
import { fetchAllPaged } from '../_lib/paged.js'
import { brazilToday } from '../_lib/brazilDay.js'
import { resolvePeriod, addDays } from '../../src/admin/periodMath.js'
import { TRACK_DAYS, daysBetween, PERIODS, normalizeCode, isValidCode, cleanName, validateLink, campaignLink, channelCodes, buildReport, withoutMoney, brazilDay, buildContacts, AD_CONTACT_PURPOSES } from '../../src/admin/campaignMath.js'

const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

// period: { since, until } (dias de Brasília, inclusive; null = sem limite).
async function report({ since, until }) {
  const sinceIso = since ? `${since}T03:00:00Z` : null // meia-noite de Brasília
  const untilIso = until ? `${addDays(until, 1)}T03:00:00Z` : null // fim do último dia

  const [linksRes, dailyRes, originsRes, eventsRes, signupsRes, trialsRes] = await Promise.all([
    supabaseAdmin.from('campaign_links').select('code, name, created_at, archived_at, parent_code, channel').order('created_at', { ascending: false }).limit(2000),
    fetchAllPaged(supabaseAdmin, 'campaign_daily', 'code, day, visits, signups, signup_starts, first_opens, day3, day7, trials, subs_monthly, subs_annual', { apply: q => { let r = since ? q.gte('day', since) : q; if (until) r = r.lte('day', until); return r }, order: ['code', 'day'] }),
    // Todas as contas com código (quem autorizou), não só as do período:
    // uma renovação de hoje pode ser de quem se cadastrou meses atrás.
    fetchAllPaged(supabaseAdmin, 'account_origin', 'user_id, campaign_code, created_at', { apply: q => q.not('campaign_code', 'is', null), order: ['user_id'] }),
    fetchAllPaged(supabaseAdmin, 'billing_events', 'id, user_id, kind, plan, amount_cents, currency, occurred_at', { apply: q => { let r = sinceIso ? q.gte('occurred_at', sinceIso) : q; if (untilIso) r = r.lt('occurred_at', untilIso); return r }, order: ['id'] }),
    supabaseAdmin.rpc('admin_signups_by_day', { p_since: since }),
    supabaseAdmin.rpc('admin_trials_by_day', { p_since: since }),
  ])
  for (const r of [linksRes, dailyRes, originsRes, eventsRes, signupsRes, trialsRes]) if (r.error) throw new Error(r.error.message)
  const origins = originsRes.data ?? []
  const codeByUser = new Map(origins.map(o => [o.user_id, o.campaign_code]))
  // O aparelho só avisa os passos nos TRACK_DAYS depois do cadastro: o que
  // acontece depois disso só a conta (de quem autorizou) mostra.
  const signupDay = new Map(origins.map(o => [o.user_id, brazilDay(o.created_at)]))
  const isLate = (userId, at) => { const from = signupDay.get(userId); return Boolean(from && at) && daysBetween(from, brazilDay(at)) > TRACK_DAYS }

  // Testes, assinaturas e primeira cobrança só das contas com código.
  const ids = origins.map(o => o.user_id)
  const trialStart = new Map()
  const paidIds = new Set()
  const firstCharge = new Set()
  for (let i = 0; i < ids.length; i += 200) {
    const slice = ids.slice(i, i + 200)
    const [trials, subs, charges] = await Promise.all([
      supabaseAdmin.from('premium_trials').select('user_id, started_at').in('user_id', slice),
      supabaseAdmin.from('subscriptions').select('user_id, access_type, status').in('user_id', slice),
      supabaseAdmin.from('billing_events').select('user_id').eq('kind', 'new').in('user_id', slice),
    ])
    for (const r of [trials, subs, charges]) if (r.error) throw new Error(r.error.message)
    for (const t of trials.data ?? []) trialStart.set(t.user_id, t.started_at)
    // Mesmo critério do cartão "Contas e origem": assinatura recorrente ativa.
    for (const s of subs.data ?? []) if (s.access_type === 'recurring' && s.status === 'active') paidIds.add(s.user_id)
    for (const c of charges.data ?? []) firstCharge.add(c.user_id)
  }

  // Daqui para fora, só o código, datas e sim/não por conta — sem id.
  const inPeriod = day => (day && (!since || day >= since) && (!until || day <= until) ? day : null)
  const accounts = origins.map(o => {
    const started = trialStart.get(o.user_id)
    const paid = paidIds.has(o.user_id)
    return {
      code: o.campaign_code,
      day: inPeriod(brazilDay(o.created_at)),
      trialDay: started ? inPeriod(brazilDay(started)) : null,
      trial: Boolean(started),
      trialLate: started ? isLate(o.user_id, started) : false,
      paid,
      // Fez o teste e depois pagou (assina hoje, ou já teve uma cobrança).
      converted: Boolean(started) && (paid || firstCharge.has(o.user_id)),
    }
  })
  // 'switch' (troca de plano) não é cancelamento: fica fora do relatório.
  const events = (eventsRes.data ?? []).filter(e => e.kind !== 'switch').map(e => ({
    code: codeByUser.get(e.user_id) ?? '',
    day: brazilDay(e.occurred_at),
    kind: e.kind, plan: e.plan, amountCents: e.amount_cents, currency: e.currency,
    late: e.kind === 'new' && isLate(e.user_id, e.occurred_at),
  }))
  // As funções do banco só cortam o começo; o fim do período é cortado aqui.
  const byDay = res => Object.fromEntries((res.data ?? []).map(r => [String(r.day).slice(0, 10), Number(r.count) || 0]).filter(([d]) => !until || d <= until))
  // Sem valores em dinheiro: a área Campanhas não mostra receita.
  return withoutMoney(buildReport({ links: linksRes.data ?? [], daily: dailyRes.data ?? [], accounts, events, totalsByDay: { signups: byDay(signupsRes), trials: byDay(trialsRes) } }))
}

// A lista de contato publicitário: só quem autorizou, com o canal escolhido.
// Sem o anúncio de ninguém.
async function contacts() {
  const consentsRes = await fetchAllPaged(supabaseAdmin, 'consents', 'id, user_id, purpose, granted, created_at', { apply: q => q.in('purpose', AD_CONTACT_PURPOSES), order: ['created_at', 'id'] })
  if (consentsRes.error) throw new Error(consentsRes.error.message)
  const ids = [...new Set((consentsRes.data ?? []).filter(c => c.granted).map(c => c.user_id))]
  if (!ids.length) return []
  const phones = [], profiles = []
  for (let i = 0; i < ids.length; i += 200) {
    const slice = ids.slice(i, i + 200)
    const [ph, pr] = await Promise.all([
      supabaseAdmin.from('ad_contact_phones').select('user_id, phone').in('user_id', slice),
      supabaseAdmin.from('profiles').select('user_id, name, deleted_at').in('user_id', slice),
    ])
    if (ph.error) throw new Error(ph.error.message)
    if (pr.error) throw new Error(pr.error.message)
    phones.push(...(ph.data ?? []))
    profiles.push(...(pr.data ?? []))
  }
  const wanted = new Set(ids)
  const users = (await listAllUsers()).filter(u => wanted.has(u.id)).map(u => ({ id: u.id, email: u.email, name: u.user_metadata?.name ?? '' }))
  return buildContacts({ consents: consentsRes.data ?? [], phones, profiles, users })
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })

  const caller = await requireCampaignAccess(req, res)
  if (!caller) return

  const body = req.body && typeof req.body === 'object' ? req.body : {}
  const op = body.op ?? 'report'

  try {
    if (op === 'report') {
      const period = resolvePeriod(body, brazilToday().dateKey, { presets: PERIODS })
      const { rows, totals, unknown, days: daily, currencies } = await report(period)
      const days = period.kind === 'all' ? 0 : period.days
      return res.status(200).json({ rows, totals, unknown, daily, currencies, days, period, role: caller.role, contacts: canSeeAdContacts(caller.email) })
    }

    if (op === 'contacts') {
      if (!canSeeAdContacts(caller.email)) return res.status(403).json({ error: 'forbidden' })
      return res.status(200).json({ contacts: await contacts() })
    }

    if (op === 'create') {
      const name = cleanName(body.name)
      const code = normalizeCode(body.code)
      const channels = body.channels === true
      const { data: existing, error: listErr } = await supabaseAdmin.from('campaign_links').select('code').limit(5000)
      if (listErr) throw new Error(listErr.message)
      const problem = validateLink({ name, code, channels }, (existing ?? []).map(l => l.code))
      if (problem !== 'ok') return res.status(400).json({ error: `invalid_${problem}` })
      const { error } = await supabaseAdmin.from('campaign_links').insert({ code, name, created_by: caller.id })
      // Duas pessoas criando o mesmo código ao mesmo tempo: a chave primária decide.
      if (error?.code === '23505') return res.status(400).json({ error: 'invalid_taken' })
      if (error) throw new Error(error.message)
      if (!channels) return res.status(200).json({ link: { code, name, url: campaignLink(code) } })
      // As redes num único insert (entram as três ou nenhuma). Se falhar, o
      // anúncio sem as redes não fica pela metade: sai também.
      const kids = channelCodes(code)
      const { error: kidsErr } = await supabaseAdmin.from('campaign_links').insert(kids.map(k => ({ code: k.code, name, created_by: caller.id, parent_code: code, channel: k.channel })))
      if (kidsErr) {
        await supabaseAdmin.from('campaign_links').delete().eq('code', code)
        if (kidsErr.code === '23505') return res.status(400).json({ error: 'invalid_taken' })
        throw new Error(kidsErr.message)
      }
      return res.status(200).json({ link: { code, name, url: campaignLink(code), channels: kids.map(k => ({ ...k, url: campaignLink(k.code) })) } })
    }

    if (op === 'archive') {
      const code = normalizeCode(body.code)
      if (!isValidCode(code)) return res.status(400).json({ error: 'invalid_code' })
      // O anúncio e as redes dele, juntos.
      const { error } = await supabaseAdmin.from('campaign_links').update({ archived_at: body.archived === false ? null : new Date().toISOString() }).or(`code.eq.${code},parent_code.eq.${code}`)
      if (error) throw new Error(error.message)
      return res.status(200).json({ ok: true })
    }

    return res.status(400).json({ error: 'unknown_op' })
  } catch (err) {
    console.error('[admin/campaigns]', op, err?.message ?? err)
    return res.status(500).json({ error: 'query_failed' })
  }
}
