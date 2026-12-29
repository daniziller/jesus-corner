// "Plano ativo" pra fins de Home/Rotina/Plano — por padrão é sempre o plano
// fixo (Leve/Padrão/Intensivo/Livre, dono de planId/blocks/sessionsByBlock,
// que também é o que a aba Bíblia e o Progresso sempre mostram). Quando a
// pessoa escolhe um plano por tema ou o cronológico (activeAltPlan, ver
// src/plan/activePlanStore.js), só a "sessão de hoje" (e a lista "Sessões
// do plano" em PlanScreen.jsx) passam a vir de lá — blocks/sessionsByBlock
// do fixo (parâmetros desta função) continuam intactos, então Bíblia/
// Progresso nunca mudam de estrutura por causa disso.
//
// Usado tanto por App.jsx (buildSession/continueToday) quanto por
// PlanScreen.jsx (lista "Sessões do plano", que reflete sempre o plano
// ativo no momento, não só o fixo) — extraído pra cá pra não duplicar essa
// lógica nos dois lugares.
import { PLANS } from '../data/bibleBlocks.js'
import { deriveChronoProgress } from '../data/chronologicalPlan.js'
import { deriveThemeTexts, themeTextKey } from '../themePlans/themeTexts.js'
import { sessionKeys } from '../utils/progress.js'
import { planQueue, splitPointsFor, findPlanSession, planTotals } from '../reading/bibleOrderMath.js'
import { findCurrentReadingSession } from '../reading/findCurrentReadingSession.js'

// title/theme são os campos atuais/antigos do título de um plano por tema —
// planos salvos antes da tela ganhar campo de título separado do escopo
// usavam `theme`; o fallback evita que pareçam quebrados.
export function themePlanTitle(themePlan) {
  return themePlan.title ?? themePlan.theme ?? ''
}

// {done, total, totalMinutes} de um plano por tema — usado nas listas de
// PlanScreen.jsx/ThemePlanScreen.jsx. Planos com `passages` (formato atual,
// sem ritmo) derivam os textos via deriveThemeTexts e somam `minutes` real
// de cada um; planos bem antigos (só `sessions`, sem `passages`) caem no
// fallback de contagem simples, sem total de minutos (não dá pra saber sem
// re-buscar o texto).
export function themePlanProgress(themePlan, completedSet) {
  const texts = themePlan.passages ? deriveThemeTexts(themePlan.passages) : (themePlan.sessions ?? [])
  const done = texts.filter(s => sessionKeys(s).every(k => completedSet.has(k))).length
  const totalMinutes = themePlan.passages ? texts.reduce((sum, s) => sum + (s.minutes ?? 0), 0) : null
  return { done, total: texts.length, totalMinutes }
}

// Os textos de hoje de um plano por tema quando há meta de leitura: os
// próximos por ler, na ordem, enquanto couberem no tempo que a meta pede
// hoje (sempre ao menos um). null sem meta ou sem texto por ler.
export function goalThemePicks(texts, goalMinutes) {
  if (!(goalMinutes > 0)) return null
  const keys = []
  let sum = 0
  for (const s of texts) {
    if (s.status === 'done') continue
    const m = s.minutes ?? 0
    if (keys.length > 0 && sum + m > goalMinutes) break
    keys.push(themeTextKey(s))
    sum += m
  }
  return keys.length ? keys : null
}

// todayThemePicks — `{ planId, keys }` do que a pessoa escolheu ler hoje
// (ver src/routine/dailyRoutineStore.js/setThemePicks), ou undefined/null
// se nada foi escolhido ainda hoje. Só usado pelo branch 'theme' abaixo.
// groupPlans — planos de grupo (22d) que a pessoa já ACEITOU (ver
// src/groups/groupPlansStore.js/getMyAcceptedGroupPlans), só usado pelo
// branch 'group' abaixo.
// planOrder — { mode, customOrder, position, readingOrder }: a ordem da
// leitura contínua e de onde o plano segue (ver bibleOrderMath.js). Vale
// para o plano de sempre e o cronológico; `blocks`/`sessionsByBlock` já
// chegam divididos pelo ponto de partida do plano de sempre. `readSet`: o que
// já estava lido antes da leitura de hoje, de onde a divisão segue
// (planBaseSet, dayReadingMath.js).
//
// Além dos totais, devolve `current` ({ session, block }) — a sessão onde
// o plano está — e `queue` (a fila do plano; nula nos planos por tema e
// de grupo, que não são a leitura contínua).
//
// Um plano por tema ou de grupo que já terminou (ou não tem texto, ou não
// existe mais) não segura a leitura de hoje: a pessoa volta ao plano da
// Bíblia, na ordem que escolheu — cronológica inclusive. Antes o Hoje
// ficava preso na última leitura do estudo, já lida, sem saída.
export function resolveActivePlanSessions(activeAltPlan, themePlans, completedSet, blocks, sessionsByBlock, planId, todayThemePicks, groupPlans, readingMinutesOverride, planOrder = null) {
  const queueOf = kind => planQueue(kind, planOrder?.mode ?? 'canonical', planOrder?.customOrder ?? null, planOrder?.position ?? null, planOrder?.readingOrder ?? 'ot_first')

  if (activeAltPlan?.type === 'theme') {
    const themePlan = themePlans.find(p => p.id === activeAltPlan.planId)
    if (themePlan) {
      const title = themePlanTitle(themePlan)
      // Planos com `passages` (formato atual) derivam os textos na hora —
      // já vêm com `words`/`minutes` calculados (ver
      // src/themePlans/themeTexts.js). Planos bem antigos, sem `passages`,
      // caem no fallback das sessões estáticas de sempre (sem escolha
      // diária nem tempo por texto — mesma limitação já aceita em
      // PlanScreen.jsx pro card ativo desses planos).
      const rawTexts = themePlan.passages ? deriveThemeTexts(themePlan.passages) : (themePlan.sessions ?? [])
      const texts = rawTexts.map(s => ({
        ...s,
        status: sessionKeys(s).every(k => completedSet.has(k)) ? 'done' : 'pending',
      }))
      const doneCount = texts.filter(s => s.status === 'done').length
      const percent = texts.length ? Math.round((doneCount / texts.length) * 100) : 0
      // gradientKey/icon/status extras (além de id/name/nameEn/sessionsTotal,
      // os únicos campos que ReadingBlockView.jsx de fato lê) só existem pra
      // PlanBlockSection (PlanScreen.jsx) conseguir desenhar esse "bloco"
      // sintético igual aos blocos de verdade, na lista "Sessões do plano".
      const syntheticBlock = {
        id: `theme:${themePlan.id}`, name: title, nameEn: title,
        sessionsTotal: texts.length, icon: 'Sparkles', gradientKey: 'purple', percent,
        status: doneCount > 0 ? 'active' : 'todo',
      }

      // Escolha de HOJE — soma `minutes` só dos textos escolhidos que ainda
      // não foram lidos. `hasTodayPick` distingue "ninguém escolheu nada
      // ainda" (soma 0, mas precisa MOSTRAR o convite pra escolher) de
      // "escolheu e já terminou tudo que escolheu" (soma 0 porque já leu —
      // não deveria pedir pra escolher de novo). Planos antigos sem
      // `passages` nunca pedem escolha (não têm textos com `minutes`).
      const pickedByHand = Boolean(themePlan.passages) && todayThemePicks?.planId === themePlan.id && (todayThemePicks.keys?.length ?? 0) > 0
      // Com meta de leitura (planOrder.goalMinutes = o tempo que a meta pede
      // hoje), os textos de hoje saem sozinhos: os próximos por ler, até
      // caber nesse tempo (ver goalThemePicks). Escolha feita à mão hoje
      // continua valendo.
      const goalKeys = !pickedByHand && Boolean(themePlan.passages) ? goalThemePicks(texts, planOrder?.goalMinutes) : null
      const todayKeys = pickedByHand ? todayThemePicks.keys : goalKeys
      const hasTodayPick = pickedByHand || !!goalKeys
      let readingMinutes = null
      if (hasTodayPick) {
        const pickedSet = new Set(todayKeys)
        readingMinutes = texts
          .filter(s => s.status !== 'done' && pickedSet.has(themeTextKey(s)))
          .reduce((sum, s) => sum + (s.minutes ?? 0), 0)
      }
      const needsThemePick = Boolean(themePlan.passages) && doneCount < texts.length && !hasTodayPick

      if (doneCount < texts.length) return {
        kind: 'theme',
        icon: 'Sparkles',
        label: title,
        labelEn: title,
        readingMinutes,
        needsThemePick,
        // Os textos de hoje (escolhidos à mão ou pela meta) — o leitor do
        // plano abre neles.
        todayKeys: hasTodayPick ? todayKeys : null,
        pickedByGoal: !!goalKeys,
        doneCount,
        totalCount: texts.length,
        percent,
        blocks: [syntheticBlock],
        sessionsByBlock: { [syntheticBlock.id]: texts },
        current: findCurrentReadingSession([syntheticBlock], { [syntheticBlock.id]: texts }),
        queue: null,
      }
    }
  }

  // Plano do grupo (22d) — mesma mecânica do plano por tema (mesmo formato
  // `passages`/deriveThemeTexts), só que a fonte é um plano que um
  // moderador enviou pro grupo e a pessoa aceitou (não algo que ela mesma
  // gerou). Sem "escolha do dia" (needsThemePick) — o plano de grupo
  // sempre avança na ordem, uma leitura de cada vez, igual cronológico/fixo.
  if (activeAltPlan?.type === 'group') {
    const groupPlan = groupPlans?.find(p => p.id === activeAltPlan.planId)
    const texts = groupPlan
      ? deriveThemeTexts(groupPlan.passages).map(s => ({
        ...s,
        status: sessionKeys(s).every(k => completedSet.has(k)) ? 'done' : 'pending',
      }))
      : []
    const doneCount = texts.filter(s => s.status === 'done').length
    if (doneCount < texts.length) {
      const percent = Math.round((doneCount / texts.length) * 100)
      const syntheticBlock = {
        id: `group:${groupPlan.id}`, name: groupPlan.title, nameEn: groupPlan.title,
        sessionsTotal: texts.length, icon: 'Users', gradientKey: 'purple', percent,
        status: doneCount > 0 ? 'active' : 'todo',
      }
      return {
        kind: 'group',
        icon: 'Users',
        label: groupPlan.title,
        labelEn: groupPlan.title,
        readingMinutes: null,
        doneCount,
        totalCount: texts.length,
        percent,
        blocks: [syntheticBlock],
        sessionsByBlock: { [syntheticBlock.id]: texts },
        current: findCurrentReadingSession([syntheticBlock], { [syntheticBlock.id]: texts }),
        queue: null,
      }
    }
  }

  // Daqui pra baixo, a leitura contínua. Vindo de um estudo que acabou (ver
  // acima), a ordem guardada decide se é a cronológica.
  const studyEnded = activeAltPlan?.type === 'theme' || activeAltPlan?.type === 'group'
  const chronoPaceId = activeAltPlan?.type === 'chrono' ? activeAltPlan.paceId
    : studyEnded && planOrder?.mode === 'chronological' ? (planId === 'none' ? 'standard' : planId)
    : null
  if (chronoPaceId) {
    const queue = queueOf('chrono')
    // O mesmo tamanho de sessão e os mesmos pontos de divisão do plano de
    // sempre (planOrder.extraSplit: onde a meta foi salva e a troca de
    // hoje) — a meta de leitura e "Mudar só hoje" valem aqui também.
    const startSplit = splitPointsFor(queue.start)
    const chronoSplit = startSplit || planOrder?.extraSplit ? { ...(startSplit ?? {}), ...(planOrder?.extraSplit ?? {}) } : null
    const chrono = deriveChronoProgress(completedSet, chronoPaceId, chronoSplit, readingMinutesOverride, planOrder?.readSet ?? null)
    const pace = PLANS.find(p => p.id === chronoPaceId) ?? PLANS.find(p => p.id === 'standard')
    const { done: doneCount, total: totalCount } = planTotals({ ...chrono, ...queue })
    return {
      kind: 'chrono',
      paceId: pace.id,
      icon: 'Hourglass',
      label: pace.label,
      labelEn: pace.labelEn,
      readingMinutes: readingMinutesOverride ?? pace.readingMinutes,
      doneCount,
      totalCount,
      percent: totalCount ? Math.round((doneCount / totalCount) * 100) : 0,
      blocks: chrono.blocks,
      sessionsByBlock: chrono.sessionsByBlock,
      current: findPlanSession({ ...chrono, ...queue }),
      queue,
    }
  }

  const planRaw = PLANS.find(p => p.id === planId) ?? PLANS.find(p => p.id === 'standard')
  // Lendo com o grupo (planOrder.groupKeys, ver groupPlanMath.js): a leitura
  // de hoje é a parte de hoje do grupo, que pode ter mais de um livro.
  const groupKeys = planOrder?.groupKeys ?? null
  const queue = planOrder?.readingOnly ? { ...queueOf('fixed'), readingOnly: true } : queueOf('fixed')
  // Só os livros do plano contam (em "minha ordem" a pessoa escolhe quais).
  const { done: doneCount, total: totalCount } = planTotals({ blocks, sessionsByBlock, ...queue })
  return {
    kind: 'fixed',
    icon: planRaw.icon,
    label: planRaw.label,
    labelEn: planRaw.labelEn,
    // Bloco 4 do redesign: minutos reais salvos (stepMinutesStore.js), não
    // mais o ritmo — blocks/sessionsByBlock (parâmetros desta função) já
    // vêm divididos por esse mesmo número (ver App.jsx/deriveProgress).
    readingMinutes: readingMinutesOverride ?? planRaw.readingMinutes,
    doneCount,
    totalCount,
    percent: totalCount ? Math.round((doneCount / totalCount) * 100) : 0,
    blocks,
    sessionsByBlock,
    todayKeys: groupKeys,
    current: findPlanSession({ blocks, sessionsByBlock, ...queue }),
    queue,
  }
}
