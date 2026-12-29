// groupChallengeMath.js — como o desafio de leitura do grupo aparece para
// cada pessoa: UM botão principal por situação, na tela do grupo, e o
// convite no Hoje. As contas (a parte de hoje, os dias) são de
// groupGoalMath.js. Puro — testado em scripts/test-desafio-em-evidencia.mjs.
import { formatGoalDate, parseGoalDateKey } from '../plan/readingGoalMath.js'
import { tr } from '../i18n/tr.js'
import { groupGoalStamp, chaptersADay } from './groupGoalMath.js'

// Em que situação está o desafio para a pessoa, e o que ela lê agora:
//   'none'     o grupo não tem desafio
//   'ended'    a data final passou (e ela não terminou)
//   'invite'   ainda não respondeu: o botão é participar (quem já leu tudo
//              não é convidado: fica em 'done')
//   'done'     já leu tudo
//   'waiting'  participa; o grupo ainda não começou
//   'loading'  participa; o progresso ainda não chegou
//   'today'    a parte de hoje está por ler (`ranges`)
//   'todayDone' a parte de hoje está feita (`next`: o próximo dia)
//   'next'     hoje não é dia de leitura dela (`next`)
// `relation` é o de groupReadingRelation; `plan`, o de groupDailyPlan.
export function challengeState({ goal, relation, plan, todayKey }) {
  if (!goal || relation === 'none') return { state: 'none' }
  const over = !!goal.endKey && goal.endKey < todayKey
  if (relation === 'ask' && plan?.status !== 'done') return { state: over ? 'ended' : 'invite' }
  if (!plan) return { state: over ? 'ended' : 'loading' }
  if (plan.status === 'done' || plan.status === 'ended') return { state: plan.status }
  if (plan.status === 'upcoming') return { state: 'waiting' }
  const next = plan.days.find(d => !d.isToday && d.count > 0) ?? null
  const today = plan.days.find(d => d.isToday && d.count > 0)
  if (today) return { state: 'today', ranges: today.ranges, next }
  return { state: plan.today.finished ? 'todayDone' : 'next', next }
}

// Para quem ficou para trás: o que fazer para terminar junto, não o tamanho
// do atraso (o app já repartiu o que falta). '' fora do andamento.
export function catchUpLine(plan, lang = 'pt') {
  if (plan?.status !== 'running') return ''
  return tr(lang, 'groupGoal.catchUp', { date: formatGoalDate(parseGoalDateKey(plan.endKey), lang), chapters: chaptersADay(plan.perDay, lang) })
}

// A marca do desafio no cartão do plano do Hoje, para quem participa:
// { title, line, behind } ou null quando ele não está em andamento.
export function challengeOnToday({ plan, schedule, groupName = '', lang = 'pt' }) {
  if (plan?.status !== 'running') return null
  const behind = schedule?.status === 'behind'
  return {
    title: [tr(lang, 'community.groupReadingLabel'), groupName].filter(Boolean).join(' · '),
    line: behind ? catchUpLine(plan, lang) : tr(lang, 'groupGoal.homeTogether', { date: formatGoalDate(parseGoalDateKey(plan.endKey), lang) }),
    behind,
  }
}

// O desafio a que o Hoje convida: o primeiro que a pessoa ainda não
// respondeu nem dispensou, sem passar da data. Quem já lê com um grupo não
// recebe convite de outro. `dismissed`: { grupo: carimbo do desafio } —
// desafio novo (outro início ou outros livros) convida de novo. `isDone`:
// quem já leu tudo não é convidado a começar.
export function challengeInvite({ goals, readingGroupId = null, isSeparate = () => false, isDone = () => false, dismissed = {}, todayKey }) {
  if (readingGroupId) return null
  return (goals ?? []).find(g => g.groupId && g.endKey >= todayKey && !isSeparate(g.groupId) && !isDone(g) && dismissed[g.groupId] !== groupGoalStamp(g)) ?? null
}
