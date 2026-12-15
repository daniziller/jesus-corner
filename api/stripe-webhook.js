// Recebe eventos do Stripe (não passa pela auth de sessão — é o Stripe
// quem chama isso direto, autenticado pela assinatura HMAC do webhook, não
// por Bearer token). Único lugar que escreve na tabela subscriptions,
// usando a service role key (bypassa RLS de propósito — ver
// supabase/migrations/0016_subscriptions.sql pro motivo de segurança:
// nenhum client autenticado pode escrever ali, só isso aqui).
//
// bodyParser desligado de propósito: a verificação de assinatura do Stripe
// precisa do corpo bruto da requisição, byte a byte — se o Vercel já
// parseasse pra JSON antes, a assinatura não bateria mais.
export const config = { api: { bodyParser: false } }

import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { stripeCancelEvent, stripeSwitchEvent, recordBillingEvents } from './_lib/billingLedger.js'

// apiVersion fixado pra bater com o que a conta Stripe já usa (checado via
// header stripe-version numa chamada de teste) — evita o SDK e a conta
// divergirem sobre o formato dos objetos (ex: onde current_period_end mora
// na Subscription, que mudou de lugar entre versões da API do Stripe).
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: '2026-06-24.dahlia' })
const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

async function readRawBody(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  return Buffer.concat(chunks)
}

function planFromInterval(interval) {
  return interval === 'year' ? 'annual' : 'monthly'
}

// eventCreatedSeconds: quando o EVENTO do Stripe foi criado (event.created,
// unix seconds) — não quando este handler processou ele. Bug real
// (varredura geral, 2026-09-19): Stripe não garante ordem de entrega de
// webhook; um upsert incondicional deixava um evento ATRASADO (ex: o
// cancelamento da assinatura antiga, disparado DEPOIS de uma troca de
// plano — ver checkout.session.completed abaixo) sobrescrever um estado
// mais novo já gravado, se chegasse fora de ordem. A RPC
// upsert_subscription_from_stripe_event (migration 0073) só aplica a
// escrita quando este evento é igual ou mais novo que o último já
// aplicado — mecanismo padrão do próprio Stripe pra isso.
async function upsertFromSubscription(subscription, eventCreatedSeconds) {
  const userId = subscription.metadata?.supabase_user_id
  if (!userId) {
    console.error('Stripe subscription missing supabase_user_id metadata:', subscription.id)
    return
  }
  const item = subscription.items?.data?.[0]
  const plan = subscription.metadata?.plan ?? planFromInterval(item?.price?.recurring?.interval)
  // Tier vem do metadata gravado em api/create-checkout-session.js. Sem ele
  // (assinaturas antigas, criadas quando havia plano único), assume o
  // pacote completo — era o que aquele plano dava. Desde 2026-11-18 o tier
  // é só registro: qualquer assinatura ativa dá tudo (ver
  // api/_lib/entitlement.js).
  const tier = subscription.metadata?.tier === 'premium' ? 'premium' : 'premium_ai'
  // Nas versões atuais da API do Stripe, current_period_end mora no item da
  // assinatura, não mais na Subscription — mas mantém o fallback pro campo
  // antigo pra não quebrar se a conta usar uma apiVersion mais velha.
  const periodEndSeconds = item?.current_period_end ?? subscription.current_period_end

  const { error } = await supabaseAdmin.rpc('upsert_subscription_from_stripe_event', {
    p_user_id: userId,
    p_stripe_customer_id: subscription.customer,
    p_stripe_subscription_id: subscription.id,
    p_status: subscription.status,
    p_plan: plan,
    p_tier: tier,
    p_access_type: 'recurring',
    p_amount_cents: item?.price?.unit_amount ?? null,
    p_currency: item?.price?.currency ?? null,
    p_current_period_end: periodEndSeconds ? new Date(periodEndSeconds * 1000).toISOString() : null,
    p_event_at: new Date(eventCreatedSeconds * 1000).toISOString(),
    // Cancelada pelo portal, valendo até o fim do período (2026-11-19). O
    // portal grava cancel_at_period_end; versões novas da API podem gravar
    // cancel_at (uma data) no lugar — os dois contam.
    p_cancel_at_period_end: !!(subscription.cancel_at_period_end || subscription.cancel_at),
  })
  // Conta já excluída: a única FK de subscriptions é user_id → auth.users,
  // então 23503 só pode ser isso (ex: o customer.subscription.deleted que
  // eraseAccount provoca chegando depois do deleteUser). Tentar de novo
  // nunca resolveria — responder erro só fazia o Stripe insistir por dias.
  if (error?.code === '23503') {
    console.warn('Stripe subscription event for a deleted account, ignoring:', subscription.id)
    return
  }
  // Falhou: responde erro pro Stripe tentar de novo (ver o catch do
  // handler) — antes respondia "ok" e o pagante ficava sem acesso.
  if (error) throw new Error(`Failed to upsert subscription: ${error.message}`)

  // Livro de pagamentos (relatório de Campanhas): anota o cancelamento. As
  // cobranças e os reembolsos entram por api/billing-reconcile.js. Nunca
  // lança — o acesso acima já está gravado.
  await recordBillingEvents(supabaseAdmin, stripeCancelEvent(subscription, { userId, plan, eventCreatedSeconds }))
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).end()
  }

  const signature = req.headers['stripe-signature']
  const rawBody = await readRawBody(req)

  let event
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, process.env.STRIPE_WEBHOOK_SECRET)
  } catch (err) {
    console.error('Stripe webhook signature verification failed:', err.message)
    return res.status(400).send(`Webhook Error: ${err.message}`)
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object
        if (session.subscription) {
          const subscription = await stripe.subscriptions.retrieve(session.subscription)
          await upsertFromSubscription(subscription, event.created)
          // Convite de desconto aplicado nesta sessão (ver
          // api/create-checkout-session.js): só agora, com o pagamento
          // fechado, ele conta como usado. Falha aqui só loga — não vale
          // fazer o Stripe reenviar o evento inteiro por causa disso.
          const inviteId = session.metadata?.invite_id
          if (inviteId) {
            const { error: inviteErr } = await supabaseAdmin
              .from('admin_invites')
              .update({
                status: 'claimed',
                claimed_by: session.metadata?.supabase_user_id ?? session.client_reference_id ?? null,
                claimed_at: new Date().toISOString(),
              })
              .eq('id', inviteId)
              .eq('status', 'pending')
            if (inviteErr) console.error('Failed to mark discount invite as claimed:', inviteErr.message)
          }
          // Só cancela a assinatura antiga (troca de valor/periodicidade)
          // depois que a nova já está confirmada e gravada — ver o
          // comentário em api/create-checkout-session.js sobre por que essa
          // ordem importa (evita ficar sem assinatura nenhuma se o checkout
          // for abandonado).
          const previousId = session.metadata?.previous_subscription_id
          if (previousId && previousId !== subscription.id) {
            // Antes de cancelar: marca no livro que é troca de plano, não
            // cancelamento (ver stripeSwitchEvent).
            await recordBillingEvents(supabaseAdmin, stripeSwitchEvent(previousId, {
              userId: session.metadata?.supabase_user_id ?? session.client_reference_id ?? null,
              eventCreatedSeconds: event.created,
            }))
            await stripe.subscriptions.cancel(previousId).catch((err) => {
              console.error('Failed to cancel previous subscription after upgrade:', err.message)
            })
          }
        } else if (session.mode === 'payment') {
          // O app só vende assinatura e, conferido no Stripe em 9/12/2026
          // (D2), não há link de pagamento avulso. Uma compra assim seria
          // inesperada: fica registrada para alguém olhar, sem dar acesso.
          console.error('Unexpected one-time Stripe checkout (no subscription):', session.id, session.payment_status)
        }
        break
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        await upsertFromSubscription(event.data.object, event.created)
        break
      }
      default:
        break
    }
    return res.status(200).json({ received: true })
  } catch (err) {
    console.error('Stripe webhook handling error:', err.message)
    return res.status(500).json({ error: 'webhook_handler_failed' })
  }
}
