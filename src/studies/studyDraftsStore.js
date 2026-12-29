// Fala com study_drafts (migração 0132; a RLS só deixa ver, mudar e apagar
// as próprias linhas). Regras em studyDraftsMath.js.
import { supabase } from '../lib/supabaseClient'
import { getSessionUserId } from '../lib/sessionUser'
import { waitForDraft } from './studyDraftsMath'

const COLUMNS = 'id, status, scope, format, days, public_to_bank, plan, error, created_at'
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

export async function listStudyDrafts() {
  const userId = await getSessionUserId()
  if (!userId) return []
  const { data, error } = await supabase.from('study_drafts').select(COLUMNS)
    .eq('user_id', userId).order('created_at', { ascending: false }).limit(10)
  if (error) throw new Error(error.message)
  return data ?? []
}

async function readDraft(id) {
  const { data, error } = await supabase.from('study_drafts').select(COLUMNS).eq('id', id).maybeSingle()
  if (error) throw new Error(error.message)
  return data
}

// Espera o estudo que o servidor continua montando (waitForDraft).
export function waitForStudyDraft(id, startedAtMs, { signal } = {}) {
  return waitForDraft(() => readDraft(id), startedAtMs, { signal })
}

// "Cancelar". O pedido pode ainda não ter aberto a linha: tenta de novo por
// alguns segundos.
export async function cancelStudyDraft(id) {
  for (let i = 0; i < 5; i++) {
    const { data, error } = await supabase.from('study_drafts').update({ status: 'cancelled' }).eq('id', id).select('id')
    if (!error && data?.length) return
    await wait(1500)
  }
}

export async function saveStudyDraftPlan(id, plan) {
  const { error } = await supabase.from('study_drafts').update({ plan }).eq('id', id)
  if (error) console.error('[studyDrafts] não guardou a troca do dia:', error.message)
}

export async function discardStudyDraft(id) {
  const { error } = await supabase.from('study_drafts').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
