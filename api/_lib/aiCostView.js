// aiCostView.js — "estudos gerados e custo de IA por pessoa" para o painel
// do admin (api/admin/ai-cost.js). Só contas, sem I/O — testado em
// scripts/test-admin-custo-ia.mjs.
//
// De onde vêm os números (tudo por pessoa e por MÊS de Brasília):
//  - ai_usage_monthly: custo do texto gerado, chamadas e tokens
//    (api/_lib/aiBudget.js — preço de tabela, igual ou um pouco acima do
//    que se paga de fato). O banco não guarda o custo por recurso nem por
//    dia.
//  - study_generations_monthly: estudos gerados que contam no limite de 4
//    por mês. Conta admin não entra nessa tabela (fica fora do limite),
//    então os estudos salvos criados no mês (user_data.theme_plans +
//    ai_studies) servem de piso — a mesma regra do limite
//    (src/studies/studyGenerationQuota.js).
//  - text_ai_chats: perguntas feitas ao assistente.
//  - tts_daily_usage: trechos de voz gerados (fora do teto de custo).
import { accountStatus } from './recentActivity.js'

const BRAZIL_OFFSET_MS = 3 * 60 * 60 * 1000
export const HISTORY_MONTHS = 6

export function monthKey(ms) {
  return new Date(ms - BRAZIL_OFFSET_MS).toISOString().slice(0, 7)
}
// [início, fim) do mês 'aaaa-mm' de Brasília, em UTC.
export function monthRange(month) {
  const [y, m] = month.split('-').map(Number)
  return [Date.UTC(y, m - 1, 1) + BRAZIL_OFFSET_MS, Date.UTC(y, m, 1) + BRAZIL_OFFSET_MS]
}
// Os últimos `count` meses, do mais antigo para o atual.
export function lastMonths(nowMs, count = HISTORY_MONTHS) {
  const br = new Date(nowMs - BRAZIL_OFFSET_MS)
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(br.getUTCFullYear(), br.getUTCMonth() - (count - 1 - i), 1)).toISOString().slice(0, 7))
}

function createdIn(plans, start, end) {
  return (plans ?? []).filter(p => {
    if ((p?.origin ?? 'created') !== 'created') return false
    const at = p?.createdAt ? new Date(p.createdAt).getTime() : NaN
    return Number.isFinite(at) && at >= start && at < end
  }).length
}

export function buildAiCost({
  users = [], subscriptions = [], trials = [], usage = [], studyGenerations = [], userData = [], chats = [], voice = [],
  now = new Date(), month = null, budgetMicros = 1_500_000, maxStudies = 4,
}) {
  const nowMs = now.getTime()
  const months = lastMonths(nowMs)
  const selected = months.includes(month) ? month : months[months.length - 1]
  const [start, end] = monthRange(selected)
  const subByUser = new Map(subscriptions.map(s => [s.user_id, s]))
  const trialByUser = new Map(trials.map(t => [t.user_id, t]))

  const rows = new Map()
  const entry = id => {
    if (!rows.has(id)) rows.set(id, { costMicros: 0, calls: 0, inputTokens: 0, outputTokens: 0, studies: 0, studiesSaved: 0, questions: 0, voice: 0 })
    return rows.get(id)
  }

  // Histórico: custo e pessoas por mês.
  const history = new Map(months.map(m => [m, { month: m, costMicros: 0, people: 0, studies: 0 }]))
  for (const u of usage) {
    const h = history.get(u.month)
    if (h) { h.costMicros += Number(u.cost_micros) || 0; if ((Number(u.cost_micros) || 0) > 0 || (u.calls ?? 0) > 0) h.people++ }
    if (u.month !== selected) continue
    const e = entry(u.user_id)
    e.costMicros += Number(u.cost_micros) || 0
    e.calls += u.calls ?? 0
    e.inputTokens += Number(u.input_tokens) || 0
    e.outputTokens += Number(u.output_tokens) || 0
  }

  // Estudos: o maior entre a contagem por geração e os salvos criados no mês.
  const generatedBy = new Map()
  for (const g of studyGenerations) generatedBy.set(`${g.user_id}|${g.month}`, g.generated ?? 0)
  const savedBy = new Map(userData.map(d => [d.user_id, [...(d.theme_plans ?? []), ...(d.ai_studies ?? [])]]))
  const studyUsers = new Set([...studyGenerations.map(g => g.user_id), ...savedBy.keys()])
  for (const m of months) {
    const [s, e] = monthRange(m)
    for (const id of studyUsers) {
      const n = Math.max(generatedBy.get(`${id}|${m}`) ?? 0, createdIn(savedBy.get(id), s, e))
      if (!n) continue
      history.get(m).studies += n
      if (m === selected) entry(id).studies = n
    }
  }
  for (const [id, plans] of savedBy) {
    const saved = plans.filter(p => (p?.origin ?? 'created') === 'created').length
    if (saved && rows.has(id)) rows.get(id).studiesSaved = saved
  }

  for (const c of chats) {
    const at = new Date(c.created_at).getTime()
    if (Number.isFinite(at) && at >= start && at < end) entry(c.user_id).questions++
  }
  for (const v of voice) {
    if (typeof v.day === 'string' && v.day.startsWith(selected)) entry(v.user_id).voice += v.generated ?? 0
  }

  const userById = new Map(users.map(u => [u.id, u]))
  const people = [...rows].map(([id, r]) => {
    const u = userById.get(id)
    return {
      userId: id,
      name: u?.user_metadata?.name ?? null,
      email: u?.email ?? null,
      deleted: !u,
      status: u ? accountStatus(subByUser.get(id), trialByUser.get(id), nowMs) : null,
      ...r,
      budgetPct: budgetMicros ? Math.round((r.costMicros / budgetMicros) * 100) : 0,
      studiesAtLimit: r.studies >= maxStudies,
    }
  }).sort((a, b) => b.costMicros - a.costMicros || b.studies - a.studies || b.questions - a.questions)

  const withCost = people.filter(p => p.costMicros > 0 || p.calls > 0)
  const costMicros = people.reduce((n, p) => n + p.costMicros, 0)
  return {
    generatedAt: now.toISOString(),
    month: selected,
    currentMonth: months[months.length - 1],
    budgetMicros, maxStudies,
    totals: {
      costMicros,
      people: withCost.length,
      avgMicros: withCost.length ? Math.round(costMicros / withCost.length) : 0,
      calls: people.reduce((n, p) => n + p.calls, 0),
      studies: people.reduce((n, p) => n + p.studies, 0),
      studyPeople: people.filter(p => p.studies > 0).length,
      questions: people.reduce((n, p) => n + p.questions, 0),
      voice: people.reduce((n, p) => n + p.voice, 0),
      nearLimit: people.filter(p => p.budgetPct >= 80 && p.budgetPct < 100).length,
      atLimit: people.filter(p => p.budgetPct >= 100).length,
    },
    history: [...history.values()],
    people,
  }
}
