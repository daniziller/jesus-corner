// groupPlansStore.js — Plano do grupo (quadro 22d): um livro enviado pelo
// moderador como convite, que cada membro aceitava ou recusava. Plano novo
// não se envia mais — ler junto é a meta de leitura do grupo
// (groupGoalStore.js). Fica aqui o que mantém funcionando os planos já
// enviados: convites pendentes, aceitos (activeAltPlan tipo 'group', ver
// src/plan/resolveActivePlan.js) e o último plano, para o painel.
import { supabase } from '../lib/supabaseClient'
import { getSessionUserId } from '../lib/sessionUser'

function getUserId() {
  return getSessionUserId()
}

// Convites de plano de grupo ainda pendentes pra mim, em qualquer grupo do
// qual sou membro — alimenta o banner de aceitar/recusar em GroupsScreen.
export async function getMyPendingGroupPlanInvites() {
  const userId = await getUserId()
  if (!userId) return []
  const { data, error } = await supabase
    .from('group_reading_plan_members')
    .select('plan_id, group_reading_plans(id, title, book, book_en, group_id, reading_groups(name))')
    .eq('user_id', userId)
    .eq('status', 'invited')
  if (error) { console.error('[groupPlansStore] getMyPendingGroupPlanInvites failed:', error.message); return [] }
  return (data ?? [])
    .filter(row => row.group_reading_plans)
    .map(row => ({
      planId: row.plan_id,
      title: row.group_reading_plans.title,
      book: row.group_reading_plans.book,
      bookEn: row.group_reading_plans.book_en,
      groupId: row.group_reading_plans.group_id,
      groupName: row.group_reading_plans.reading_groups?.name ?? '',
    }))
}

// Planos de grupo que eu já ACEITEI — é o que resolveActivePlanSessions usa
// pra montar a leitura de hoje quando activeAltPlan.type === 'group'
// (passages já vem no formato flat que deriveThemeTexts espera).
//
// `authorName`/`acceptedCount` (turno 41, 41a "Dos seus grupos" — "Pr.
// João Silva · 12 pessoas fazendo") entraram junto: o comentário antigo de
// AddStudyScreen.jsx dizia que esse dado "não existe pra planos de grupo"
// — na verdade existe (created_by já estava na tabela desde 0048), só não
// estava selecionado aqui. `acceptedCount` conta os membros aceitos numa
// query só (não N+1 por plano).
export async function getMyAcceptedGroupPlans() {
  const userId = await getUserId()
  if (!userId) return []
  const { data, error } = await supabase
    .from('group_reading_plan_members')
    .select('group_reading_plans(id, title, book, book_en, overview, passages, group_id, created_by, author:profiles!group_reading_plans_created_by_fkey(name))')
    .eq('user_id', userId)
    .eq('status', 'accepted')
  if (error) { console.error('[groupPlansStore] getMyAcceptedGroupPlans failed:', error.message); return [] }
  const plans = (data ?? [])
    .filter(row => row.group_reading_plans)
    .map(row => ({
      id: row.group_reading_plans.id,
      title: row.group_reading_plans.title,
      book: row.group_reading_plans.book,
      bookEn: row.group_reading_plans.book_en,
      overview: row.group_reading_plans.overview,
      passages: row.group_reading_plans.passages,
      groupId: row.group_reading_plans.group_id,
      authorName: row.group_reading_plans.author?.name ?? '',
    }))
  if (!plans.length) return plans
  // Pela RPC (migração 0089): a leitura direta da tabela só enxerga a
  // própria linha (RLS), e o "N aceitaram" saía sempre 1.
  const { data: countRows, error: countError } = await supabase
    .rpc('get_group_plan_accepted_counts', { p_plan_ids: plans.map(p => p.id) })
  if (countError) { console.error('[groupPlansStore] getMyAcceptedGroupPlans member count failed:', countError.message); return plans }
  const counts = {}
  for (const row of countRows ?? []) counts[row.plan_id] = row.accepted_count
  return plans.map(p => ({ ...p, acceptedCount: counts[p.id] ?? 1 }))
}

// O plano de grupo mais recente ENVIADO num grupo (se houver) — usado por
// GroupAdminScreen (quadro 19c, linha "Plano do grupo") pro moderador ver
// status/aceite. Não existe conceito de "encerrar" um plano ainda (ver
// README) — o mais recente por created_at já é, na prática, "o" plano
// vigente do grupo.
export async function getLatestGroupPlan(groupId) {
  const { data: plan, error } = await supabase
    .from('group_reading_plans')
    .select('id, title, book, book_en, overview, weeks, passages, starts_at, created_at')
    .eq('group_id', groupId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!plan) return null

  const { data: members, error: membersError } = await supabase
    .from('group_reading_plan_members')
    .select('status')
    .eq('plan_id', plan.id)
  if (membersError) throw new Error(membersError.message)
  const counts = { invited: 0, accepted: 0, declined: 0 }
  for (const m of members ?? []) counts[m.status] = (counts[m.status] ?? 0) + 1

  return { ...plan, memberCounts: counts, totalMembers: (members ?? []).length }
}

// Aceita ou recusa um convite de plano do grupo pendente. Não mexe em
// activeAltPlan (isso é decisão de quem chama, ver App.jsx) — só grava a
// resposta.
export async function respondToGroupReadingPlan(planId, accept) {
  const { error } = await supabase.rpc('respond_to_group_reading_plan', { target_plan_id: planId, accept })
  if (error) throw new Error(error.message)
}
