// studyDayStore.js — o dia do estudo (41d/41e, turno 41, handoff-estudos-
// 41/). Cada dia vive dentro de `sessions[i]` do próprio Estudo em
// ai_studies (mesmo array que 41b/41c já usam — ver App.jsx/
// CreateAiStudyScreen.jsx) — sem tabela nova: ensino/versículo-âncora/
// pergunta são campos NOVOS no mesmo objeto de sessão que já tinha book/
// chStart/chEnd/reason/minutes (buildText em api/generate-theme-plan.js).
//
// `updateStudyDay` é o único jeito de escrever aqui — lê o estudo inteiro,
// aplica o patch só no dia certo, salva de volta, tudo DENTRO do lock
// (updateAiStudy — ler fora do lock deixava dois saves sobrepostos se
// atropelarem). `updater` pode ser um objeto (mescla direto) ou uma
// função `(diaAtual) => patch` — usado quando o patch depende do valor
// atual (ex: somar segundos à duração já guardada, nunca sobrescrever).
import { supabase } from '../lib/supabaseClient'
import { updateAiStudy } from './aiStudiesStore'
import { apiUrl } from '../lib/apiUrl'
import { generateStudySynthesisFor } from './estudosStore'
import { answerPatch, withSynthesis } from './studyDayMath'
import { umaPorVez } from './umaPorVez'

// Devolve o ARRAY inteiro de estudos (mesmo formato de saveAiStudy) —
// bug real (2026-09-09, tela branca ao digitar a resposta): antes
// devolvia só o Estudo (updated.find(...)), mas toda tela chama isto e
// passa o retorno direto pra onStudyUpdated/setAiStudies, que espera o
// array. `aiStudies` virava um objeto (não mais array) na primeira
// gravação — studyReplacesReadingToday() chamando `aiStudies.find`
// quebrava (`TypeError: en.find is not a function`, 'en' era aiStudies
// minificado) assim que o rascunho salvava automaticamente.
export function updateStudyDay(email, studyId, dayId, updater) {
  return updateAiStudy(email, studyId, study => ({
    ...study,
    sessions: (study.sessions ?? []).map(s => {
      if (s.id !== dayId) return s
      const patch = typeof updater === 'function' ? updater(s) : updater
      return { ...s, ...patch }
    }),
  }))
}

// Chama api/generate-study-day.js — devolve o conteúdo PRONTO (ensino,
// versículo-âncora, pergunta). Quem guarda é prepareStudyDay, abaixo.
export async function generateStudyDayContent({ book, bookEn, chStart, chEnd, scope, lang }) {
  const { data: { session: authSession } } = await supabase.auth.getSession()
  if (!authSession) throw new Error('not_authenticated')
  const res = await fetch(apiUrl('/api/generate-study-day'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${authSession.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ book, bookEn, chStart, chEnd, scope, lang }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.error || `request_failed_${res.status}`)
  return body.day
}

// Gera e guarda o conteúdo do dia, esteja a tela aberta ou não: sair do
// dia enquanto ele é preparado jogava fora o que chegava, e a volta gerava
// (e pagava) outra vez. Quem volta com o pedido em andamento espera o
// mesmo. Se só a gravação falhar, o conteúdo fica em `unsaved`, e a próxima
// tentativa apenas regrava. Devolve { content, studies } — `studies` é o
// array gravado, ou null com `error` quando não deu para guardar.
const unsaved = new Map()
export function prepareStudyDay(email, studyId, dayId, request) {
  const key = `dia:${email}:${studyId}:${dayId}`
  return umaPorVez(key, async () => {
    const content = unsaved.get(key) ?? await generateStudyDayContent(request)
    unsaved.set(key, content)
    try {
      const studies = await updateStudyDay(email, studyId, dayId, content)
      unsaved.delete(key)
      return { content, studies }
    } catch (error) {
      return { content, studies: null, error }
    }
  })
}

// O mesmo para a síntese do fim do estudo: guardada no próprio estudo, é ela
// que aparece quando a pessoa o reabre. Sem conseguir guardar, ainda é
// mostrada agora.
export function prepareStudySynthesis(email, studyId, answers, lang) {
  return umaPorVez(`sintese:${email}:${studyId}`, async () => {
    const synthesis = await generateStudySynthesisFor(answers, lang)
    const studies = await updateAiStudy(email, studyId, study => withSynthesis(study, synthesis, lang))
      .catch(err => { console.error('Failed to save study synthesis', err); return null })
    return { synthesis, studies }
  })
}

// "Salvar e voltar depois" (41d) — rascunho + o tempo já gasto nesta
// sessão de visita (somado ao que já existia, nunca substituído — o chip
// de tempo de 41d conta só a visita atual, mas a duração TOTAL do dia,
// mostrada em "16 minutos" no fecho de 41e, acumula entre visitas).
export async function saveStudyDayDraft(email, studyId, dayId, draft, elapsedSeconds) {
  return updateStudyDay(email, studyId, dayId, day => ({
    draft,
    durationSeconds: (day.durationSeconds ?? 0) + Math.max(0, elapsedSeconds ?? 0),
  }))
}

// "Concluir o dia N" (41d) — resposta final (ou confirmação de pular),
// zera o rascunho, soma o tempo desta visita, marca concluído.
export async function completeStudyDay(email, studyId, dayId, { answer, skippedQuestion, elapsedSeconds }) {
  return updateStudyDay(email, studyId, dayId, day => ({
    answer: answer?.trim() || null,
    skippedQuestion: !!skippedQuestion,
    draft: null,
    durationSeconds: (day.durationSeconds ?? 0) + Math.max(0, elapsedSeconds ?? 0),
    completedAt: new Date().toISOString(),
    status: 'done',
  }))
}

export function markStudyDayEditing(email, studyId, dayId, answer) {
  return updateStudyDay(email, studyId, dayId, answerPatch(answer))
}

export function markStudyDayPrayerRequest(email, studyId, dayId, on) {
  return updateStudyDay(email, studyId, dayId, { turnedIntoPrayer: on })
}
