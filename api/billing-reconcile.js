// Conferência com o Stripe (2026-12-15): lê as faturas pagas e os
// reembolsos e grava no livro de pagamentos (billing_events, migration
// 0104). É daqui que saem "novas assinaturas", "renovações" e a receita do
// relatório de Campanhas para quem assinou pelo site.
//
// Por que por conferência e não pelo webhook: o webhook do Stripe já cuida
// de liberar o acesso e não escuta faturas. Ler a lista de faturas de hora
// em hora dá o mesmo resultado sem mexer no que libera acesso, pega o
// histórico (a primeira execução volta ~13 meses) e se corrige sozinha se
// uma execução falhar — cada fatura tem uma chave única no livro.
//
// Cron de hora em hora (ver vercel.json). Só o Vercel Cron chama: ele manda
// `Authorization: Bearer $CRON_SECRET` — mesmo padrão de api/retention.js.
import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { stripeInvoiceEvent, stripeRefundEvent, userIdFromStripeInvoice, recordBillingEvents } from './_lib/billingLedger.js'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: '2026-06-24.dahlia' })
const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

const DAY = 86400
// Uma fatura pode ser paga dias depois de criada (cartão recusado, nova
// tentativa): cada execução relê uma janela para trás.
const LOOKBACK_DAYS = 35
const FIRST_RUN_DAYS = 400
const MAX_ITEMS = 5000

const customerCache = new Map()
async function userByCustomer(customerId) {
  if (!customerId) return null
  if (customerCache.has(customerId)) return customerCache.get(customerId)
  const { data } = await supabaseAdmin.from('subscriptions').select('user_id, plan').eq('stripe_customer_id', customerId).maybeSingle()
  customerCache.set(customerId, data ?? null)
  return data ?? null
}

// Só o que ainda não está no livro.
async function onlyNew(rows) {
  const known = new Set()
  for (let i = 0; i < rows.length; i += 200) {
    const keys = rows.slice(i, i + 200).map(r => r.event_key)
    const { data, error } = await supabaseAdmin.from('billing_events').select('event_key').in('event_key', keys)
    if (error) throw new Error(error.message)
    for (const d of data ?? []) known.add(d.event_key)
  }
  return rows.filter(r => !known.has(r.event_key))
}

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: 'unauthorized' })
  }

  try {
    const startedAt = Math.floor(Date.now() / 1000)
    const { data: state, error: stateErr } = await supabaseAdmin.from('billing_sync_state').select('synced_until').eq('provider', 'stripe').maybeSingle()
    if (stateErr) throw new Error(stateErr.message)
    const since = state?.synced_until
      ? Math.floor(Date.parse(state.synced_until) / 1000) - LOOKBACK_DAYS * DAY
      : startedAt - FIRST_RUN_DAYS * DAY

    const rows = []
    let invoices = 0, refunds = 0, unowned = 0

    for await (const invoice of stripe.invoices.list({ status: 'paid', created: { gte: since }, limit: 100 })) {
      if (++invoices > MAX_ITEMS) break
      const userId = userIdFromStripeInvoice(invoice) ?? (await userByCustomer(typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id))?.user_id
      if (!userId) { unowned += 1; continue }
      const row = stripeInvoiceEvent(invoice, userId)
      if (row) rows.push(row)
    }

    for await (const refund of stripe.refunds.list({ created: { gte: since }, limit: 100, expand: ['data.charge'] })) {
      if (++refunds > MAX_ITEMS) break
      const customerId = typeof refund.charge?.customer === 'string' ? refund.charge.customer : refund.charge?.customer?.id
      const owner = await userByCustomer(customerId)
      if (!owner?.user_id) { unowned += 1; continue }
      // O plano do reembolso é o da última cobrança daquela conta.
      const { data: last } = await supabaseAdmin.from('billing_events').select('plan')
        .eq('user_id', owner.user_id).eq('provider', 'stripe').in('kind', ['new', 'renewal'])
        .lte('occurred_at', new Date(refund.created * 1000).toISOString())
        .order('occurred_at', { ascending: false }).limit(1)
      const fromThisRun = [...rows].reverse().find(r => r.user_id === owner.user_id && r.kind !== 'refund')
      const row = stripeRefundEvent(refund, { userId: owner.user_id, plan: last?.[0]?.plan ?? fromThisRun?.plan ?? owner.plan })
      if (row) rows.push(row)
    }

    const fresh = await onlyNew(rows)
    const saved = await recordBillingEvents(supabaseAdmin, fresh)

    // Só avança o marcador quando leu tudo (sem estourar o teto).
    if (invoices <= MAX_ITEMS && refunds <= MAX_ITEMS) {
      const { error: saveErr } = await supabaseAdmin.from('billing_sync_state')
        .upsert({ provider: 'stripe', synced_until: new Date(startedAt * 1000).toISOString(), updated_at: new Date().toISOString() })
      if (saveErr) throw new Error(saveErr.message)
    }

    return res.status(200).json({ ok: true, invoices, refunds, new: fresh.length, saved, unowned })
  } catch (err) {
    console.error('[billing-reconcile]', err?.message ?? err)
    return res.status(500).json({ error: 'reconcile_failed' })
  }
}
