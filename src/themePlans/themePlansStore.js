// Planos de leitura por tema (IA) — guardados no backend (tabela user_data,
// coluna theme_plans, um array de planos). Mesmo padrão de notesStore.js/
// studiesProgressStore.js: wrapper fino sobre fetchRow/updateRow/
// withRowLock de src/backend/userDataStore.js.
import { fetchRow, updateRow, withRowLock } from '../backend/userDataStore'
import { supabase } from '../lib/supabaseClient'
import { apiUrl } from '../lib/apiUrl'

// Chama api/generate-theme-plan.js (mesmo padrão de authorizedPost em
// src/billing/subscriptionStore.js: pega o token da sessão atual, manda no
// header). Devolve o plano PRONTO — quem chamar ainda precisa salvar com
// saveThemePlan pra persistir. Sem `title` — o quadro 22a/35d só pede o
// assunto em texto livre; a própria IA propõe o título (ver
// buildThemePassagesSchema em api/_lib/ai.js). `days` (turno 35, 35d
// "Duração") é quantos dias o plano deve ter — um de ALLOWED_STUDY_DAYS.
const GENERATE_TIMEOUT_MS = 255_000

export async function generateThemePlan(scope, paceId, lang, days) {
  const { data: { session: authSession } } = await supabase.auth.getSession()
  if (!authSession) throw new Error('not_authenticated')
  // O servidor responde em até ~4 min (ver findThemePassages em
  // api/_lib/ai.js); passou disso, a conexão caiu no caminho — o app para
  // de esperar em vez de ficar preso.
  // (AbortController + setTimeout, e não AbortSignal.timeout, que não
  // existe em iPhones mais antigos.)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), GENERATE_TIMEOUT_MS)
  let res
  try {
    res = await fetch(apiUrl('/api/generate-theme-plan'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${authSession.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope, paceId, lang, days }),
      signal: controller.signal,
    })
  } catch (err) {
    throw new Error(err?.name === 'AbortError' ? 'generation_timeout' : 'network_error')
  } finally {
    clearTimeout(timer)
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.error || `request_failed_${res.status}`)
  return body.plan
}

// "Trocar" um dia da proposta (35e) — devolve só a passagem nova, pronta
// pra substituir a antiga na posição certa (quem chama decide o índice).
export async function regenerateThemePassage(scope, otherPassages, paceId, lang) {
  const { data: { session: authSession } } = await supabase.auth.getSession()
  if (!authSession) throw new Error('not_authenticated')
  const res = await fetch(apiUrl('/api/regenerate-theme-passage'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${authSession.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ scope, otherPassages, paceId, lang }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.error || `request_failed_${res.status}`)
  return body.passage
}

export async function getThemePlans(_email) {
  const row = await fetchRow()
  return row?.theme_plans ?? []
}

// Cria (ou substitui, se já existir um com o mesmo id — ex: gerar de novo)
// um plano. Entra no topo da lista, mais recente primeiro.
export function saveThemePlan(_email, plan) {
  return withRowLock(async () => {
    const plans = await getThemePlans(_email)
    const next = [plan, ...plans.filter(p => p.id !== plan.id)]
    const updated = await updateRow({ theme_plans: next })
    return updated?.theme_plans ?? next
  })
}

export function deleteThemePlan(_email, planId) {
  return withRowLock(async () => {
    const plans = await getThemePlans(_email)
    const next = plans.filter(p => p.id !== planId)
    const updated = await updateRow({ theme_plans: next })
    return updated?.theme_plans ?? next
  })
}
