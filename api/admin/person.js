// Painel do Master — 42d "Pessoa" (handoff-admin-42, Bloco 5). Detalhe de
// UMA pessoa pro Master agir: mesmo cálculo de progresso/sequência de
// api/admin/user-detail.js (não duplica), mais o que só esta tela precisa —
// grupos, registro de moderação da pessoa, e as duas ações que só o Master
// tem (Regra 5): "Dar acesso grátis" já existe em api/admin/access.js
// (grantAccess aceita e-mail, sem endpoint novo); "Entrar como este
// usuário" é nova, fica aqui. ("Estender trial" saiu em 2026-12-09: o app
// não cria período de teste, então o botão nunca tinha o que estender.)
import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '../_lib/adminAuth.js'
import { userLanguage } from '../_lib/userLang.js'
import { eraseAccount } from '../_lib/eraseAccount.js'
import { readDeletedEmailInfo, sendAccountDeletedEmail } from '../_lib/accountDeletedEmail.js'
import { stopBillingOnBlock } from '../_lib/blockBilling.js'
import { deriveProgress, computeOverallStats } from '../../src/utils/progress.js'
import { computeRoutineStreak } from '../../src/routine/routineStreak.js'
import { accountStatus } from '../_lib/recentActivity.js'

const supabaseAdmin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: '2026-06-24.dahlia' })
const BRAZIL_UTC_OFFSET_MS = -3 * 60 * 60 * 1000
function brazilReferenceDate() { return new Date(Date.now() + BRAZIL_UTC_OFFSET_MS) }

const NINETY_DAYS_MS = 90 * 86400000

async function personDetail(res, userId) {
  const [authUserRes, subRes, userDataRes, groupsRes, blockedRes, modRes, readsRes, trialRes, originRes, billingRes] = await Promise.all([
    supabaseAdmin.auth.admin.getUserById(userId),
    supabaseAdmin.from('subscriptions').select('status, plan, tier, currency, amount_cents, access_type, billing_provider, cancel_at_period_end, current_period_end, created_at').eq('user_id', userId).maybeSingle(),
    supabaseAdmin.from('user_data').select('completed_keys, plan_id, daily_routine').eq('user_id', userId).maybeSingle(),
    supabaseAdmin.from('reading_group_members').select('role, group:reading_groups!reading_group_members_group_id_fkey(id, name)').eq('user_id', userId).eq('status', 'joined'),
    supabaseAdmin.from('blocked_accounts').select('reason, blocked_at').eq('user_id', userId).maybeSingle(),
    supabaseAdmin.from('moderation_actions').select('created_at, action, reason, scope, actor:profiles!moderation_actions_actor_id_fkey(name), group:reading_groups!moderation_actions_group_id_fkey(name)').eq('target_user_id', userId).order('created_at', { ascending: false }).limit(20),
    // "Constância" (42d) — % de dias com leitura nos últimos 90 dias, mesma
    // ideia de computeUsagePct (api/admin/access.js) mas na janela de 42d.
    supabaseAdmin.from('chapters_read').select('created_at').eq('user_id', userId).gte('created_at', new Date(Date.now() - NINETY_DAYS_MS).toISOString()),
    // Teste grátis, origem da conta e pagamentos: a história da pessoa. Se
    // um deles falhar, a ficha abre mesmo assim, sem aquela parte.
    supabaseAdmin.from('premium_trials').select('started_at, ends_at').eq('user_id', userId).maybeSingle(),
    supabaseAdmin.from('account_origin').select('signup_platform, last_platform, last_seen_at').eq('user_id', userId).maybeSingle(),
    supabaseAdmin.from('billing_events').select('kind, plan, provider, amount_cents, currency, occurred_at').eq('user_id', userId).order('occurred_at', { ascending: false }).limit(12),
  ])
  if (authUserRes.error || !authUserRes.data?.user) return res.status(404).json({ error: 'user_not_found' })
  const activeDays = new Set((readsRes.data ?? []).map(r => r.created_at.slice(0, 10))).size
  const constancyPct = Math.round((activeDays / 90) * 100)

  const authUser = authUserRes.data.user
  const userData = userDataRes.data
  let biblePercent = 0
  if (userData) {
    const completedSet = new Set(userData.completed_keys ?? [])
    const { blocks } = deriveProgress(completedSet, userData.plan_id ?? 'standard')
    biblePercent = computeOverallStats(blocks).biblePercent
  }
  const sub = subRes.data
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString()
  const chapters30d = (readsRes.data ?? []).filter(r => r.created_at >= thirtyDaysAgo).length

  return res.status(200).json({
    id: authUser.id, email: authUser.email, name: authUser.user_metadata?.name ?? null,
    createdAt: authUser.created_at, lastSignInAt: authUser.last_sign_in_at,
    language: authUser.user_metadata?.language === 'en' ? 'en' : 'pt',
    // A mesma situação das listas do painel (paid | trial | gift | lifetime | free).
    accountStatus: accountStatus(sub, trialRes.data, Date.now()),
    lastSeenAt: originRes.data?.last_seen_at ?? authUser.last_sign_in_at ?? null,
    signupPlatform: originRes.data?.signup_platform ?? null,
    trial: trialRes.data ? { startedAt: trialRes.data.started_at, endsAt: trialRes.data.ends_at } : null,
    billingHistory: (billingRes.data ?? []).map(b => ({ kind: b.kind, plan: b.plan, store: b.provider, amountCents: b.amount_cents, currency: b.currency, at: b.occurred_at })),
    subscription: sub ? {
      status: sub.status, plan: sub.plan, tier: sub.tier, accessType: sub.access_type,
      currentPeriodEnd: sub.current_period_end, createdAt: sub.created_at,
      currency: sub.currency, amountCents: sub.amount_cents,
      store: sub.billing_provider ?? null, cancelAtPeriodEnd: !!sub.cancel_at_period_end,
    } : null,
    progress: {
      streak: userData ? computeRoutineStreak(userData.daily_routine ?? {}, brazilReferenceDate()) : 0,
      biblePercent, planId: userData?.plan_id ?? 'standard', constancyPct, chapters30d,
    },
    groups: (groupsRes.data ?? []).map(g => ({ id: g.group?.id, name: g.group?.name ?? '', role: g.role })),
    blocked: blockedRes.data ? { reason: blockedRes.data.reason, blockedAt: blockedRes.data.blocked_at } : null,
    moderationHistory: (modRes.data ?? []).map(m => ({
      createdAt: m.created_at, action: m.action, reason: m.reason ?? '', scope: m.scope,
      actorName: m.actor?.name ?? '', groupName: m.group?.name ?? '',
    })),
  })
}

// "Bloquear conta" direto do rodapé de 42d — sem denúncia associada (a
// mesma ação já existe em api/admin/moderation.js, mas presa a um caso da
// fila; aqui é a pessoa em si, motivo digitado na hora). Mesmo mecanismo
// (ban_duration + blocked_accounts) e mesmo registro/aviso de
// decideCase, só sem o `table`/status de denúncia pra atualizar. Depois
// do bloqueio, a assinatura do Stripe é cancelada na hora, sem reembolso
// (api/_lib/blockBilling.js); a resposta conta o que houve em `billing`.
async function blockAccount(req, res, callerId) {
  const { userId, reason } = req.body ?? {}
  if (!userId) return res.status(400).json({ error: 'missing_user_id' })
  if (!(reason ?? '').trim()) return res.status(400).json({ error: 'reason_required' })
  // Mesma trava de deleteAccountOnRequest: o Master não se tranca pra fora.
  if (userId === callerId) return res.status(400).json({ error: 'cannot_block_self' })

  // Se o ban do Auth falhar, para aqui — antes o erro era ignorado e a
  // pessoa recebia "Sua conta foi bloqueada" sem estar bloqueada de fato.
  const { error: banError } = await supabaseAdmin.auth.admin.updateUserById(userId, { ban_duration: '876000h' })
  if (banError) return res.status(500).json({ error: 'block_failed' })
  await supabaseAdmin.from('blocked_accounts').upsert({ user_id: userId, blocked_by: callerId, reason: reason.trim(), blocked_at: new Date().toISOString() })
  await supabaseAdmin.from('moderation_actions').insert({
    scope: 'platform', actor_id: callerId, target_user_id: userId,
    action: 'blocked_account', reason: reason.trim(), source: 'manual',
  })
  const en = await userLanguage(supabaseAdmin, userId) === 'en'
  await supabaseAdmin.from('notifications').insert({
    user_id: userId, type: 'moderation_decision',
    title: en ? 'Your account was blocked' : 'Sua conta foi bloqueada',
    body: (en ? 'Reason: ' : 'Motivo: ') + reason.trim(),
  })
  // A conta já está bloqueada: falha no Stripe não desfaz isso, só volta
  // na resposta pro painel avisar.
  const billing = await stopBillingOnBlock(userId, { db: supabaseAdmin, stripe })
  return res.status(200).json({ ok: true, ...billing })
}

// "Entrar como este usuário" (Regra 6.11) — somente leitura: não gera
// sessão nem credencial nenhuma da pessoa (isso seria logar como ela de
// verdade, um passo bem mais sensível do que o quadro pede). O que a tela
// mostra depois é o MESMO personDetail acima, envolto numa faixa
// permanente de "vendo como fulano" no cliente. Fica no registro dos
// dois: aqui (moderation_actions, o que o Master exporta em 42f) e do
// lado da pessoa (notifications, o mesmo canal já usado em toda a leva
// pra avisar a conta de algo que aconteceu com ela).
async function enterAs(req, res, callerId) {
  const { userId } = req.body ?? {}
  if (!userId) return res.status(400).json({ error: 'missing_user_id' })
  await supabaseAdmin.from('moderation_actions').insert({
    scope: 'platform', actor_id: callerId, target_user_id: userId,
    action: 'viewed_as_user', reason: null, source: 'manual',
  })
  const viewEn = await userLanguage(supabaseAdmin, userId) === 'en'
  await supabaseAdmin.from('notifications').insert({
    user_id: userId, type: 'admin_viewed_account',
    title: viewEn ? "The Jesus' Corner team viewed your account" : 'A equipe do Jesus Corner visualizou sua conta',
    body: viewEn ? 'In read-only mode, to provide support. No changes were made.' : 'Em modo somente leitura, para dar suporte. Nenhuma alteração foi feita.',
  })
  return res.status(200).json({ ok: true })
}

// "Excluir conta a pedido" — quando a pessoa pede a exclusão por e-mail
// (caminho da página pública jesuscorner.app/excluir-conta, sem precisar
// do app). Faz exatamente o que a exclusão no app faz (eraseAccount). A
// equipe precisa digitar o e-mail da conta pra confirmar, igual à pessoa.
// Fica registrado em moderation_actions — a linha de profiles sobrevive
// como "Conta removida", então o registro continua apontando pra ela.
async function deleteAccountOnRequest(req, res, callerId) {
  const { userId, confirmEmail } = req.body ?? {}
  if (!userId) return res.status(400).json({ error: 'missing_user_id' })
  if (userId === callerId) return res.status(400).json({ error: 'cannot_delete_self' })
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId)
  if (error || !data?.user) return res.status(404).json({ error: 'user_not_found' })
  const email = data.user.email ?? ''
  if (!email || (confirmEmail ?? '').trim().toLowerCase() !== email.toLowerCase()) {
    return res.status(400).json({ error: 'confirmation_mismatch' })
  }
  const info = await readDeletedEmailInfo({ db: supabaseAdmin, userId, meta: data.user.user_metadata ?? {} })
  const result = await eraseAccount({ userId, email, db: supabaseAdmin, stripe })
  if (!result.ok) return res.status(500).json({ error: 'deletion_incomplete', steps: result.steps })
  // A mesma confirmação por e-mail da exclusão pelo app.
  await sendAccountDeletedEmail({ to: email, lang: info.lang, name: info.name, stripeCanceled: result.stripeCanceled, storeProvider: result.storeProvider })
  await supabaseAdmin.from('moderation_actions').insert({
    scope: 'platform', actor_id: callerId, target_user_id: userId,
    action: 'deleted_account_on_request', reason: null, source: 'manual',
  })
  return res.status(200).json({ ok: true, storeSubscription: !!result.storeSubscription })
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })
  const caller = await requireAdmin(req, res)
  if (!caller) return

  const op = req.body?.op
  if (op === 'detail') return personDetail(res, req.body?.userId)
  if (op === 'enter_as') return enterAs(req, res, caller.id)
  if (op === 'block_account') return blockAccount(req, res, caller.id)
  if (op === 'delete_account') return deleteAccountOnRequest(req, res, caller.id)
  return res.status(400).json({ error: 'invalid_op' })
}
