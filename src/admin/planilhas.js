// planilhas.js — as planilhas que o painel baixa: os números de hoje, os
// grupos e o registro de moderação. As mesmas no computador e no celular.
import { downloadCsvRows } from './csv.js'

const today = () => new Date().toISOString().slice(0, 10)

export function numbersRows(m) {
  return [
    ['metrica', 'valor'],
    ['contas_criadas', m.accounts?.total ?? m.users.total],
    ['contas_novas_7d', m.accounts?.last7d ?? ''],
    ['contas_novas_30d', m.accounts?.last30d ?? ''],
    ['pagando_agora', m.paid?.total ?? ''],
    ['pagando_google_play', m.paid?.byStore?.google_play ?? ''],
    ['pagando_app_store', m.paid?.byStore?.apple ?? ''],
    ['pagando_site_stripe', m.paid?.byStore?.stripe ?? ''],
    ['origem_app_play', m.origin?.signup?.google_play ?? ''],
    ['origem_app_iphone', m.origin?.signup?.app_store ?? ''],
    ['origem_site', m.origin?.signup?.web ?? ''],
    ['origem_antes_do_registro', m.origin?.signup?.unknown ?? ''],
    ['assinantes_ativos', m.subscriptions.activeTotal],
    ['mrr_brl', (m.subscriptions.mrrCents.brl / 100).toFixed(2)],
    ['mrr_usd', (m.subscriptions.mrrCents.usd / 100).toFixed(2)],
    ['dau', m.dau],
    ['em_trial', m.subscriptions.trialCount],
    ['trials_vencem_48h', m.subscriptions.trialsExpiringSoon],
    ['grupos_total', m.groups.totalCount],
    ['pct_assinantes_em_grupo', m.groups.pctSubscribersInGroup],
    ['ia_perguntas_hoje', m.ai.questionsToday],
    ['ia_respostas_reportadas', m.ai.pendingReports],
    ['pagamentos_com_erro_hoje', m.paymentErrorsToday],
    ['pagamentos_pendentes', m.pastDueSubscriptions.length],
    ...m.onboardingFunnel.steps.map(s => [`funil_${s.step}`, s.count]),
    ['funil_assinaram', m.onboardingFunnel.subscribed],
  ]
}

export async function downloadNumbers(api) {
  downloadCsvRows(`jesus-corner-admin-${today()}.csv`, numbersRows(await api.getAdminMetrics({ days: 30 })))
  return true
}

export function groupsRows(groups) {
  return [
    ['grupo', 'lideranca', 'pessoas', 'entraram_2d', 'pct_lendo_7d', 'sinalizado', 'motivo', 'parado_14d', 'denuncias_abertas', 'codigo', 'criado_em'],
    ...groups.map(g => [g.name, g.adminName, g.memberCount, g.recentJoins, g.readingPct ?? '', g.flagged ? 'sim' : 'nao', g.whyFlagged, g.stopped ? 'sim' : 'nao', g.openReportsCount, g.inviteCode, g.createdAt]),
  ]
}

export async function downloadGroups(api) {
  const { groups } = await api.getAdminGroupsList()
  if (!groups.length) return false
  downloadCsvRows(`jesus-corner-grupos-${today()}.csv`, groupsRows(groups))
  return true
}

// Devolve false quando não há nada registrado (nenhum arquivo é criado).
export async function downloadModerationLog(api) {
  const rows = await api.exportModerationLog()
  if (!rows.length) return false
  downloadCsvRows(`jesus-corner-moderacao-${today()}.csv`, [
    ['data', 'escopo', 'acao', 'motivo', 'autor', 'alvo', 'grupo'],
    ...rows.map(r => [r.createdAt, r.scope, r.action, r.reason, r.actorName, r.targetName, r.groupName]),
  ])
  return true
}
