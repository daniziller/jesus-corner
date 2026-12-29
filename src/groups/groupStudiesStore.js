// groupStudiesStore.js — os estudos sugeridos no grupo da igreja, no
// Supabase (migration 0130). Quem pode ver, sugerir, publicar e tirar é
// conferido no banco; aqui só se chama.
import { supabase } from '../lib/supabaseClient'

async function call(name, args) {
  const { data, error } = await supabase.rpc(name, args)
  if (error) { const err = new Error(error.message); err.code = error.code; throw err }
  return data
}

// null quando o banco ainda não tem a 0130: a tela do grupo não mostra a
// parte Estudos. Outras falhas lançam.
export async function getGroupSuggestedStudies(groupId) {
  let rows
  try {
    rows = await call('get_group_studies', { target_group_id: groupId })
  } catch (err) {
    if (err.code === 'PGRST202' || err.code === '42883') return null
    throw err
  }
  return (rows ?? []).map(r => ({
    id: r.id, title: r.title, overview: r.overview ?? '', format: r.format, passages: r.passages ?? [], note: r.note ?? '',
    status: r.status, authorName: r.author_name ?? '', isMine: !!r.is_mine, people: Number(r.people ?? 0),
    startedByMe: !!r.started_by_me, createdAt: r.created_at,
  }))
}

// Devolve 'published' (quem modera) ou 'pending' (membro: espera aprovação).
export function suggestGroupStudy(groupId, study, note) {
  return call('suggest_group_study', {
    target_group_id: groupId, p_title: study.title, p_overview: study.overview, p_format: study.format,
    p_passages: study.passages, p_note: note ?? '',
  })
}

export const publishGroupStudy = studyId => call('publish_group_study', { p_study_id: studyId })
export const removeGroupStudy = studyId => call('remove_group_study', { p_study_id: studyId })
export const startGroupStudy = studyId => call('start_group_study', { p_study_id: studyId })
