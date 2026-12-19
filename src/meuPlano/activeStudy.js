// activeStudy.js — o estudo ativo como o Meu Plano e o Ajustar mostram:
// nome, dia n de m, referência do dia, dias feitos. Único ponto com I/O
// da aba pra isso (STUDIES + ai_studies + inductive_studies, como o 35a
// já fazia), reaproveitado pelas duas telas.
import { STUDIES } from '../data/studies.js'
import { getAiStudies } from '../studies/aiStudiesStore.js'
import { getInductiveStudies } from '../studies/inductiveStudiesStore.js'
import { getCompletedStudySessions, isStudySessionDone } from '../studies/studiesProgressStore.js'
import { currentDayOf } from '../studies/estudosStore.js'
import { savedStudyEntries } from '../studies/meusEstudosMath.js'
import { dateKey } from '../utils/dateKey.js'

function isNewFormatStudy(study) { return !!study?.sessions?.[0]?.book }

export async function loadActiveStudy(activeStudyId, lang = 'pt') {
  if (!activeStudyId) return null
  const [ai, inductive, doneSet] = await Promise.all([getAiStudies(), getInductiveStudies(), getCompletedStudySessions()])
  const study = [...STUDIES, ...ai, ...inductive].find(s => s.id === activeStudyId)
  if (!study) return null
  const title = study.title ?? study.titleEn ?? ''
  if (isNewFormatStudy(study)) {
    const { index, total } = currentDayOf(study)
    const sessions = study.sessions ?? []
    // O dia concluído HOJE continua sendo "o de hoje" até virar o dia —
    // senão Hoje/Meu Plano mostravam o passo feito com a referência do dia
    // seguinte. Também nunca passa do último ("dia 8 de 7").
    const prev = index > 0 ? sessions[index - 1] : null
    const doneToday = !!prev?.completedAt && dateKey(new Date(prev.completedAt)) === dateKey()
    const shown = Math.max(0, Math.min(doneToday ? index - 1 : index, total - 1))
    const cur = sessions[shown]
    const reference = cur ? (cur.chStart === cur.chEnd ? `${cur.book} ${cur.chStart}` : `${cur.book} ${cur.chStart}–${cur.chEnd}`) : ''
    return { title, dayN: Math.min(shown + 1, Math.max(total, 1)), dayTotal: total, dayDone: Math.min(index, total), reference }
  }
  const total = study.sessions?.length ?? 0
  const done = (study.sessions ?? []).filter(s => isStudySessionDone(doneSet, study.id, s.id)).length
  const cur = (study.sessions ?? [])[Math.min(done, total - 1)]
  return { title, dayN: Math.min(done + 1, Math.max(total, 1)), dayTotal: total, dayDone: done, reference: cur ? (lang === 'en' ? (cur.passageEn ?? cur.passage) : cur.passage) : '' }
}

// "{n} salvos · {m} concluídos" do cartão Meus estudos.
export async function loadStudiesSummary(activeStudyId) {
  const [ai, inductive, doneSet] = await Promise.all([getAiStudies(), getInductiveStudies(), getCompletedStudySessions()])
  // Formato novo (dia com `book`) marca o dia em `completedAt`; o antigo e
  // o catálogo, em studies_completed. Contar tudo pelo segundo deixava os
  // estudos novos terminados sempre fora de "concluídos".
  const doneCount = study => {
    const sessions = study.sessions ?? []
    return isNewFormatStudy(study) ? sessions.filter(x => x.completedAt).length : sessions.filter(x => isStudySessionDone(doneSet, study.id, x.id)).length
  }
  let completed = 0
  for (const s of [...STUDIES, ...ai, ...inductive]) {
    const total = s.sessions?.length ?? 0
    if (total > 0 && doneCount(s) === total) completed++
  }
  // "Salvos" é a mesma lista da tela Estudos (savedStudyEntries): os da
  // pessoa e os do catálogo já começados, fora o em andamento.
  const saved = savedStudyEntries({ ai, inductive, catalog: STUDIES, isDone: (id, sid) => isStudySessionDone(doneSet, id, sid), activeStudyId }).length
  return { saved, completed }
}
