// Planos de leitura por tema (IA) — guardados no backend (tabela user_data,
// coluna theme_plans, um array de planos). Mesmo padrão de notesStore.js/
// studiesProgressStore.js: wrapper fino sobre fetchRow/updateRow/
// withRowLock de src/backend/userDataStore.js.
import { fetchRow, updateRow, withRowLock } from '../backend/userDataStore'
import { supabase } from '../lib/supabaseClient'
import { apiUrl } from '../lib/apiUrl'
import { waitForStudyDraft, cancelStudyDraft } from '../studies/studyDraftsStore'

// Chama api/generate-theme-plan.js (mesmo padrão de authorizedPost em
// src/billing/subscriptionStore.js: pega o token da sessão atual, manda no
// header). Devolve o plano PRONTO — quem chamar ainda precisa salvar com
// saveThemePlan pra persistir. Sem `title` — o quadro 22a/35d só pede o
// assunto em texto livre; a própria IA propõe o título (ver
// buildThemePassagesSchema em api/_lib/ai.js). `days` (turno 35, 35d
// "Duração") é quantos dias o plano deve ter — um de ALLOWED_STUDY_DAYS.
const GENERATE_TIMEOUT_MS = 255_000

// `signal` (opcional): o "Cancelar" da espera. Disparado, o pedido é
// interrompido — o servidor vê a conexão cair, para a geração e não gasta
// a vaga do mês (api/generate-theme-plan.js) — e a função lança um erro
// com err.code === 'cancelled' (message 'cancelled'), que quem chama
// trata como "não mostrar erro". Sem `signal`, nada muda.
//
// `draft` (opcional): { id, format, publicToBank }. O servidor guarda o
// estudo com esse id (study_drafts, migração 0132): se a conexão cair — o
// celular bloqueou, a internet sumiu —, ele continua montando e aqui a
// espera segue pela linha guardada. Com ele, "Cancelar" avisa o servidor.
export async function generateThemePlan(scope, paceId, lang, days, { signal, draft } = {}) {
  if (signal?.aborted) throw cancelledError()
  const { data: { session: authSession } } = await supabase.auth.getSession()
  if (!authSession) throw new Error('not_authenticated')
  if (signal?.aborted) throw cancelledError()
  // O servidor responde em até ~4 min (ver findThemePassages em
  // api/_lib/ai.js); passou disso, a conexão caiu no caminho — o app para
  // de esperar em vez de ficar preso.
  // (AbortController + setTimeout, e não AbortSignal.timeout, que não
  // existe em iPhones mais antigos — nem AbortSignal.any, pelo mesmo
  // motivo: o sinal de fora só aciona este controller.)
  const controller = new AbortController()
  let cancelled = false
  const timer = setTimeout(() => controller.abort(), GENERATE_TIMEOUT_MS)
  const startedAt = Date.now()
  const onCancel = () => {
    cancelled = true
    controller.abort()
    if (draft) cancelStudyDraft(draft.id).catch(() => {})
  }
  signal?.addEventListener?.('abort', onCancel, { once: true })
  let res
  let body
  try {
    res = await fetch(apiUrl('/api/generate-theme-plan'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${authSession.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope, paceId, lang, days, draftId: draft?.id, format: draft?.format, publicToBank: draft?.publicToBank }),
      signal: controller.signal,
    })
    // Um 200 cortado no meio é conexão caída, não resposta.
    body = await res.json().catch(err => { if (res.ok) throw err; return {} })
  } catch (err) {
    if (cancelled) throw cancelledError()
    if (draft) return await waitForStudyDraft(draft.id, startedAt, { signal }).catch(e => { throw cancelled ? cancelledError() : e })
    throw new Error(err?.name === 'AbortError' ? 'generation_timeout' : 'network_error')
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener?.('abort', onCancel)
  }
  if (cancelled) throw cancelledError()
  if (!res.ok) throw new Error(body?.error || `request_failed_${res.status}`)
  return body.plan
}

function cancelledError() {
  const err = new Error('cancelled')
  err.code = 'cancelled'
  return err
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
