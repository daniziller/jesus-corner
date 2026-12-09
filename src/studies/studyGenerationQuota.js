// studyGenerationQuota.js — a regra do limite de 4 estudos por mês, sem
// banco nem rede, usada pelos dois lados: o servidor
// (api/_lib/studyQuota.js, que confere antes de gerar em
// api/generate-theme-plan.js e api/generate-study.js) e o app
// (estudosStore.js, que mostra quantas vagas restam).
//
// Decisão dela (2026-12-09): toda geração que deu certo gasta uma vaga —
// inclusive "Refazer" e propostas que nunca foram salvas. A conta mora em
// study_generations_monthly (migração 0091), que apagar estudo não mexe;
// antes, contar pela lista salva deixava apagar e recriar sem limite.
//
// O mês é o de Brasília (aaaa-mm), o mesmo do limite de IA
// (api/_lib/aiBudget.js): vira à meia-noite do dia 1º lá, não às 21h.

export const MAX_STUDIES_PER_MONTH = 4

const BRAZIL_OFFSET_MS = 3 * 60 * 60 * 1000

// 'aaaa-mm' no fuso de Brasília — a chave da linha em
// study_generations_monthly.
export function studyMonth(nowMs = Date.now()) {
  return new Date(nowMs - BRAZIL_OFFSET_MS).toISOString().slice(0, 7)
}

// O instante (ms, UTC) em que o mês de Brasília começou.
export function studyMonthStartMs(nowMs = Date.now()) {
  const br = new Date(nowMs - BRAZIL_OFFSET_MS)
  return Date.UTC(br.getUTCFullYear(), br.getUTCMonth(), 1) + BRAZIL_OFFSET_MS
}

// Estudos CRIADOS (origin 'created') salvos neste mês, numa lista de
// theme_plans/ai_studies. Seguir do banco/grupo/Jesus Corner não conta
// (regra 4 §3); entradas antigas, de antes do campo `origin`, contam como
// criadas. Só serve de piso na virada para a contagem por geração: o que
// foi criado neste mês antes da migração 0091 não está na tabela.
export function countCreatedThisMonth(plans, nowMs = Date.now()) {
  const monthStart = studyMonthStartMs(nowMs)
  return (plans ?? []).filter(p => {
    if ((p?.origin ?? 'created') !== 'created') return false
    const created = p?.createdAt ? new Date(p.createdAt).getTime() : NaN
    return !Number.isNaN(created) && created >= monthStart
  }).length
}

// Vagas usadas no mês: as gerações contadas na tabela, nunca menos que os
// criados ainda salvos (piso da virada, ver acima).
export function usedThisMonth(generated, plans, nowMs = Date.now()) {
  const fromTable = Math.max(0, Number(generated) || 0)
  return Math.max(fromTable, countCreatedThisMonth(plans, nowMs))
}

export function quotaState(used) {
  const n = Math.max(0, Number(used) || 0)
  return { used: n, max: MAX_STUDIES_PER_MONTH, remaining: Math.max(0, MAX_STUDIES_PER_MONTH - n), exhausted: n >= MAX_STUDIES_PER_MONTH }
}
