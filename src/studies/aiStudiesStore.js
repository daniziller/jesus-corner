// Estudos temáticos criados por IA — guardados no backend (tabela
// user_data, coluna ai_studies, um array de estudos). Mesmo padrão de
// themePlansStore.js: wrapper fino sobre fetchRow/updateRow/withRowLock.
import { fetchRow, updateRow, withRowLock } from '../backend/userDataStore'
import { supabase } from '../lib/supabaseClient'
import { apiUrl } from '../lib/apiUrl'

// Chama api/generate-study.js (mesmo padrão de generateThemePlan em
// themePlansStore.js). Devolve o estudo PRONTO — quem chamar ainda precisa
// salvar com saveAiStudy pra persistir.
export async function generateStudy(title, scope, lang) {
  const { data: { session: authSession } } = await supabase.auth.getSession()
  if (!authSession) throw new Error('not_authenticated')
  const res = await fetch(apiUrl('/api/generate-study'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${authSession.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, scope, lang }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.error || `request_failed_${res.status}`)
  return body.study
}

export async function getAiStudies(_email) {
  const row = await fetchRow()
  return row?.ai_studies ?? []
}

export function saveAiStudy(_email, study) {
  return withRowLock(async () => {
    const studies = await getAiStudies(_email)
    const next = [study, ...studies.filter(s => s.id !== study.id)]
    const updated = await updateRow({ ai_studies: next })
    return updated?.ai_studies ?? next
  })
}

// Lê-modifica-grava UM estudo inteiro dentro do lock. updateStudyDay usa
// isto (e não saveAiStudy) porque saveAiStudy recebe o estudo já montado
// FORA do lock: dois saves sobrepostos do mesmo estudo (autosave do
// rascunho + "Concluir") liam a mesma versão e o último apagava o patch do
// primeiro (ex: dia voltava a "não concluído"). Aqui a leitura acontece
// dentro da fila, então cada `mutate` vê o resultado do anterior. O
// estudo fica na mesma posição do array (não sobe pro topo a cada tecla).
// Não chamar saveAiStudy de dentro do `mutate` — withRowLock não é
// reentrante e travaria a fila.
export function updateAiStudy(_email, studyId, mutate) {
  return withRowLock(async () => {
    const studies = await getAiStudies(_email)
    const i = studies.findIndex(s => s.id === studyId)
    if (i < 0) throw new Error('study_not_found')
    const next = studies.map((s, j) => (j === i ? mutate(s) : s))
    const updated = await updateRow({ ai_studies: next })
    return updated?.ai_studies ?? next
  })
}

export function deleteAiStudy(_email, studyId) {
  return withRowLock(async () => {
    const studies = await getAiStudies(_email)
    const next = studies.filter(s => s.id !== studyId)
    const updated = await updateRow({ ai_studies: next })
    return updated?.ai_studies ?? next
  })
}
