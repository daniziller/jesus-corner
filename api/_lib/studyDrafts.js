// O estudo em montagem, guardado no banco (study_drafts, migração 0132):
// se o celular bloquear ou a internet cair, o servidor termina o estudo e o
// app busca quando volta. Também é por aqui que o servidor fica sabendo do
// "Cancelar" — a conexão cair, sozinha, não cancela mais nada.
//
// Um pedido sem `draftId` (app antigo) ou com o banco fora segue como
// sempre: o estudo só existe na resposta, e a conexão cair interrompe.
import { createClient } from '@supabase/supabase-js'

let admin = null
function supabaseAdmin() {
  if (!admin) admin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  return admin
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const FORMATS = ['thematic', 'crossref']
const CANCEL_CHECK_MS = 3000

// Abre a linha. Devolve o id quando deu, ou null (segue sem guardar).
export async function openStudyDraft({ id, userId, scope, format, days, publicToBank }, { db = supabaseAdmin() } = {}) {
  if (typeof id !== 'string' || !UUID.test(id)) return null
  const { error } = await db.from('study_drafts').insert({
    id, user_id: userId, scope, days,
    format: FORMATS.includes(format) ? format : 'thematic',
    public_to_bank: publicToBank === true,
  })
  if (error) {
    console.error('[studyDrafts] não abriu a linha do estudo:', error.message)
    return null
  }
  return id
}

// Olha de tempos em tempos se a pessoa cancelou. Devolve a função que para
// de olhar.
export function watchStudyDraftCancel(id, onCancel, { db = supabaseAdmin(), everyMs = CANCEL_CHECK_MS } = {}) {
  if (!id) return () => {}
  const timer = setInterval(async () => {
    try {
      const { data } = await db.from('study_drafts').select('status').eq('id', id).maybeSingle()
      if (data?.status === 'cancelled') { clearInterval(timer); onCancel() }
    } catch { /* tenta de novo na próxima volta */ }
  }, everyMs)
  return () => clearInterval(timer)
}

// Guarda o estudo pronto, só se ninguém cancelou nesse meio-tempo (a
// condição vai na própria gravação). Devolve 'stored', 'cancelled' ou
// 'error' — com 'error' o estudo ainda vai na resposta.
export async function finishStudyDraft(id, plan, { db = supabaseAdmin(), now = new Date() } = {}) {
  if (!id) return 'error'
  const { data, error } = await db.from('study_drafts')
    .update({ status: 'ready', plan, updated_at: now.toISOString() })
    .eq('id', id).eq('status', 'building').select('id')
  if (error) {
    console.error('[studyDrafts] não guardou o estudo pronto:', error.message)
    return 'error'
  }
  return data?.length ? 'stored' : 'cancelled'
}

export async function failStudyDraft(id, code, { db = supabaseAdmin(), now = new Date() } = {}) {
  if (!id) return
  const { error } = await db.from('study_drafts')
    .update({ status: 'failed', error: code, updated_at: now.toISOString() })
    .eq('id', id).eq('status', 'building')
  if (error) console.error('[studyDrafts] não marcou a falha:', error.message)
}
