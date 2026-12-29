// "Lendo hoje" no painel do moderador e a linha de cada pessoa em Membros.
// Contam a leitura do grupo de agora (a meta); o plano de grupo antigo só
// vale enquanto durar um que já tinha sido enviado. Puro, testado em
// scripts/test-painel-lendo-hoje.mjs.
import { parseLocalDateKey } from '../utils/dateKey.js'

// O plano antigo tem uma passagem por dia: depois da última, acabou.
export function groupPlanRunning(plan, now = new Date()) {
  const days = plan?.passages?.length ?? 0
  if (!days || !plan.starts_at) return false
  const end = parseLocalDateKey(plan.starts_at)
  end.setDate(end.getDate() + days)
  return now < end
}

const pctOf = (cells, people) => (people > 0 ? Math.round((cells / (people * 7)) * 100) : 0)

// O cartão do painel:
//   { kind: 'today', n, total, pct } — quantos leram hoje e a semana;
//   { kind: 'onTrack', n, total } — banco sem a 0129: quem está em dia;
//   null — o grupo não tem leitura em andamento: não há o que contar.
// `panel` vem de groupGoalPanel (null sem meta, ou banco sem a função);
// `totals`, de getGroupReadingPulse: só os números, sem quem leu.
export function groupPulse({ goal, panel, totals = null, plan, activity = [], now = new Date() }) {
  if (goal) {
    if (totals) return { kind: 'today', n: totals.readToday, total: totals.following, pct: pctOf(totals.weekDays, totals.following) }
    if (!panel) return null
    return { kind: 'onTrack', n: panel.onTrack.length, total: panel.members.filter(m => m.following).length }
  }
  if (!groupPlanRunning(plan, now)) return null
  return {
    kind: 'today', total: activity.length,
    n: activity.filter(a => a.daysActiveLast7[a.daysActiveLast7.length - 1]).length,
    pct: pctOf(activity.reduce((sum, a) => sum + a.daysActiveLast7.filter(Boolean).length, 0), activity.length),
  }
}

// A linha de uma pessoa em Membros: { key, vars } do texto, ou null quando
// não há o que dizer (grupo sem leitura em andamento).
export function memberReadingLine({ userId, goal, panel, plan, activity = [], now = new Date() }) {
  if (goal) {
    const m = panel?.members.find(x => x.userId === userId)
    if (!m) return null
    return m.following
      ? { key: 'groupGoal.panelMemberProgress', vars: { done: m.done, total: panel.total } }
      : { key: 'groupGoal.panelMemberNotFollowing' }
  }
  if (!groupPlanRunning(plan, now)) return null
  const a = activity.find(x => x.userId === userId)
  if (!a) return null
  if (a.status === 'stopped') {
    const n = a.daysSinceLastRead
    if (n == null) return { key: 'groupAdmin.neverReadNote' }
    return { key: n === 1 ? 'groupAdmin.stoppedDaysAgoOne' : 'groupAdmin.stoppedDaysAgoMany', vars: { n } }
  }
  const n = a.planDayCount ?? 0
  return { key: `groupAdmin.readingDaysAgo${a.isMe ? 'Self' : ''}${n === 1 ? 'One' : 'Many'}`, vars: { n } }
}
