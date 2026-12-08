// Lógica de concessão de acesso grátis compartilhada entre
// api/redeem-invite-code.js (resgate manual, por código) e
// api/apply-pending-invite.js (automático, por e-mail no login) — as duas
// vias precisam terminar exatamente na mesma gravação, então fica num só
// lugar em vez de duplicar (isso mexe com acesso/dinheiro, divergir os dois
// caminhos seria fácil de não notar).
import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

// Criado só quando precisa: o SDK do Stripe lança erro no construtor sem
// chave, e a maioria dos convites nunca chega a falar com o Stripe.
let stripeClient = null
function getStripe() {
  if (!stripeClient) stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: '2026-06-24.dahlia' })
  return stripeClient
}

// Status em que a assinatura já acabou de vez. Qualquer outro (inclusive
// 'unpaid' = Play em espera/ON_HOLD e 'incomplete' = compra pendente) ainda
// pode voltar a cobrar, então conta como assinatura viva aqui — não só os
// status que dão acesso.
const ENDED = new Set(['canceled', 'incomplete_expired'])

function subscriptionStillLive(current) {
  if (!current || current.access_type !== 'recurring') return false
  if (ENDED.has(current.status)) return false
  // Cancelada pela pessoa e já passou do fim do período: acabou, mesmo que
  // o aviso de expiração da loja não tenha chegado (mesma regra de
  // api/_lib/entitlement.js). Sem isso, a linha ficava 'active' pra sempre e
  // o convite nunca entrava.
  if (current.cancel_at_period_end && current.current_period_end && Date.parse(current.current_period_end) <= Date.now()) return false
  return true
}

export async function grantFreeAccessFromInvite(invite, userId) {
  // Quem já paga não pode ganhar o vitalício por cima e continuar sendo
  // cobrado: o upsert abaixo só troca as colunas que manda, então a
  // assinatura antiga seguia viva (e, depois do vitalício, os eventos dela
  // são ignorados pela RPC da 0088 — ninguém mais cancelava).
  const { data: current, error: currentErr } = await supabaseAdmin
    .from('subscriptions')
    .select('access_type, status, billing_provider, stripe_subscription_id, cancel_at_period_end, current_period_end')
    .eq('user_id', userId)
    .maybeSingle()
  if (currentErr) throw new Error(`lookup_failed: ${currentErr.message}`)

  const paying = subscriptionStillLive(current)
  // Assinatura de loja só a própria pessoa cancela, no Play/App Store — o
  // servidor não consegue. Recusa ANTES de reivindicar, pro convite ficar
  // pendente e entrar num login (ou novo resgate) depois que a assinatura da
  // loja terminar.
  if (paying && (current.billing_provider === 'google_play' || current.billing_provider === 'apple')) {
    throw new Error('store_subscription_active')
  }
  const stripeSubscriptionToCancel = paying
    && (current.billing_provider === 'stripe' || current.billing_provider == null)
    && current.stripe_subscription_id
    ? current.stripe_subscription_id
    : null

  // Reivindica o convite PRIMEIRO, de forma atômica (.eq('status','pending')
  // no UPDATE + .select() pra saber quantas linhas realmente mudaram) — e só
  // concede acesso se essa reivindicação realmente afetou a linha. Na ordem
  // antiga (conceder acesso, depois marcar como reivindicado), um UPDATE que
  // não casa nenhuma linha não vira erro no PostgREST, então duas chamadas
  // simultâneas pro mesmo código (de uso único) passavam as duas pelo
  // "claimErr" silencioso e as duas ganhavam acesso vitalício grátis.
  const { data: claimed, error: claimErr } = await supabaseAdmin
    .from('admin_invites')
    .update({ status: 'claimed', claimed_by: userId, claimed_at: new Date().toISOString() })
    .eq('id', invite.id)
    .eq('status', 'pending')
    .select('id')
  if (claimErr) throw new Error(`claim_failed: ${claimErr.message}`)
  if (!claimed || claimed.length === 0) throw new Error('already_claimed')

  const { error: upsertErr } = await supabaseAdmin.from('subscriptions').upsert({
    user_id: userId,
    access_type: 'lifetime',
    tier: 'premium_ai',
    status: 'active',
    updated_at: new Date().toISOString(),
  })
  if (upsertErr) {
    // Não deixa o convite "queimado" sem ninguém ter recebido o benefício —
    // devolve pro estado pendente pra próxima tentativa poder reivindicar.
    // Sem `.catch` encadeado: o builder do PostgREST não tem .catch (só
    // then) — era TypeError e o convite ficava "queimado" exatamente no
    // caso que este bloco quer evitar (varredura 2026-10-25).
    const { error: rollbackErr } = await supabaseAdmin.from('admin_invites')
      .update({ status: 'pending', claimed_by: null, claimed_at: null })
      .eq('id', invite.id)
    if (rollbackErr) console.error('[invites] rollback failed:', rollbackErr.message)
    throw new Error(`grant_failed: ${upsertErr.message}`)
  }

  // Só cancela DEPOIS de o vitalício estar gravado — se o cancelamento
  // viesse antes e a gravação falhasse, a pessoa ficava sem nada. O
  // customer.subscription.deleted que o Stripe manda em seguida já é
  // ignorado pela RPC (linha vitalícia). Falha aqui não desfaz o acesso:
  // fica no log pra cancelar à mão no painel do Stripe.
  if (stripeSubscriptionToCancel) {
    try {
      await getStripe().subscriptions.cancel(stripeSubscriptionToCancel)
    } catch (err) {
      // Já cancelada/inexistente no Stripe é o resultado que queríamos.
      if (err?.code !== 'resource_missing') {
        console.error(`[invites] ATENÇÃO: vitalício concedido mas a assinatura Stripe ${stripeSubscriptionToCancel} (user ${userId}) NÃO foi cancelada — cancelar à mão:`, err?.message ?? err)
      }
    }
  }
}

export { supabaseAdmin }
