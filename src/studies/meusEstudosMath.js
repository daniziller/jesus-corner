// meusEstudosMath.js — as ações de "Meus estudos" na tela Estudos (vieram
// da Biblioteca antiga, tela 4c), parte pura: os estudos guardados com a
// ação que cada um aceita (apagar, ou tirar da lista), os publicados por
// mim e os convites de amigos. Testes em scripts/test-meus-estudos.mjs.

// Os estudos guardados da pessoa, fora o que está em andamento: os que
// ela criou ou adotou (`ai`) e os indutivos, sempre; os do catálogo
// pronto, só os que ela já começou. `isDone(studyId, sessionId)` diz se
// uma sessão está feita.
export function savedStudyEntries({ ai = [], inductive = [], catalog = [], isDone = () => false, activeStudyId = null } = {}) {
  const entry = (study, kind) => {
    const sessions = study.sessions ?? []
    return { id: study.id, kind, study, total: sessions.length, done: sessions.filter(s => isDone(study.id, s.id)).length, sessionIds: sessions.map(s => s.id) }
  }
  return [
    ...ai.map(study => entry(study, 'ai')),
    ...inductive.map(study => entry(study, 'inductive')),
    ...catalog.map(study => entry(study, 'catalog')).filter(e => e.done > 0),
  ].filter(e => e.id !== activeStudyId)
}

// O que "tirar" um estudo guardado quer dizer: o que é da pessoa (criado,
// adotado ou indutivo) é apagado inteiro; um estudo do catálogo é conteúdo
// fixo do app — só o progresso é zerado, e ele sai da lista.
export function removalOf(entry) {
  return entry.kind === 'catalog'
    ? { action: 'clear', labelKey: 'clearBtn' }
    : { action: 'delete', labelKey: 'deleteBtn' }
}

// A linha de apoio de um estudo do catálogo já começado: "2 de 10 feitos".
export function progressLine(entry) {
  return { key: entry.done === 1 ? 'progressOne' : 'progressMany', vars: { n: entry.done, total: entry.total } }
}

// A linha de um estudo que publiquei: quem vê e quantas pessoas fizeram.
export function publishedLine(study) {
  const n = study.usesCount ?? 0
  const who = study.visibility === 'public' ? 'Public' : 'Invited'
  return { key: `published${who}${n === 0 ? 'None' : n === 1 ? 'One' : 'Many'}`, vars: { n } }
}

// Um convite de amigo: ainda por aceitar ("Aceitar") ou já aceito
// ("Continuar").
export function inviteRow({ status, study }) {
  return { id: study.id, title: study.title, authorName: study.authorName ?? '', pending: status === 'invited', study }
}

// Filtra pelo que está digitado no campo da tela (título ou autor).
export function matchesStudyQuery(query, { title = '', authorName = '' } = {}) {
  const q = String(query ?? '').trim().toLowerCase()
  return !q || String(title ?? '').toLowerCase().includes(q) || String(authorName ?? '').toLowerCase().includes(q)
}

// O rascunho da prévia (studyProposalNew) de um estudo guardado da pessoa
// — o mesmo objeto que "Salvos" já abre. `format` vem do próprio estudo:
// a prévia regrava o registro com ele, e 'thematic' fixo transformava um
// estudo de livro em temático.
export function savedStudyPreview(study) {
  return { title: study.title, overview: study.overview, format: study.format ?? 'thematic', scope: study.scope ?? null, sessions: study.sessions, sourceStudyId: study.id, origin: study.origin ?? 'created', createdAt: study.createdAt }
}

// ── O que já foi escrito num estudo ─────────────────────────────────────

const written = text => String(text ?? '').trim()

// Todos os dias feitos (estudo sem dia nenhum não está concluído).
export function studyFinished(study) {
  const sessions = study?.sessions ?? []
  return sessions.length > 0 && sessions.every(d => d?.completedAt)
}

// As respostas de outras vezes que a pessoa fez aquele dia, da mais nova
// para a mais antiga: [{ answer, at }]. `previousAnswer` é o formato de
// antes (só a última, sem data) e continua valendo.
export function previousAnswersOf(day) {
  const list = (day?.previousAnswers ?? []).map(p => ({ answer: written(p?.answer), at: p?.at ?? null })).filter(p => p.answer)
  const legacy = written(day?.previousAnswer)
  return legacy ? [...list, { answer: legacy, at: null }] : list
}

// Um dia que tem o que mostrar em leitura (StudyDayReadScreen.jsx): já
// feito, ou com resposta de outra vez.
export const dayIsReadable = day => !!day?.completedAt || !!written(day?.answer) || previousAnswersOf(day).length > 0

// O estudo no formato novo (dia com `book`) em que a pessoa já fez algo.
export function studyHasHistory(study) {
  return !!study?.sessions?.[0]?.book && study.sessions.some(dayIsReadable)
}

// "Fazer de novo": os dias voltam a "por fazer" (com `completedAt` em
// todos, o estudo abria sem dia nenhum para fazer) e a resposta de cada
// um vai para as de antes, na frente das que já estavam lá.
export function restartedSessions(sessions) {
  return (sessions ?? []).map(day => {
    const { completedAt, status, draft, durationSeconds, skippedQuestion, turnedIntoPrayer, answer, previousAnswer, previousAnswers, ...rest } = day
    const before = previousAnswersOf(day)
    const all = written(answer) ? [{ answer: written(answer), at: completedAt ?? null }, ...before] : before
    return all.length ? { ...rest, previousAnswers: all } : rest
  })
}

// As sessões com que um estudo começa. `existing`: a cópia que a pessoa já
// tem (aberto de novo pelo cartão do banco, do grupo ou do Jesus' Corner,
// cujas sessões vêm em branco) — é a dela que recomeça, senão as respostas
// se perdiam.
export function startingSessions(draftSessions, existing = null) {
  const base = existing?.sessions?.length ? existing.sessions : draftSessions
  return studyFinished({ sessions: base }) ? restartedSessions(base) : base
}

// Onde abre um estudo tocado na Biblioteca (o cartão Estudos ou um
// resultado da busca), pelo id — os mesmos destinos da tela Estudos (item
// N15): o em andamento no formato novo, em "O estudo por dentro"
// ('detail'); um concluído ou parado no meio, por dentro também, em
// leitura, com o que a pessoa escreveu ('review'); o em andamento no
// formato antigo e os do catálogo, na tela antiga de estudos ('legacy',
// ver libraryOpenStudyId em App.jsx); os outros da pessoa (criados, adotados, indutivos), na prévia ('preview',
// como em Salvos). Sem achar o estudo, a lista ('list').
export function libraryStudyDestination(studyId, { activeStudyId = null, ai = [], inductive = [], catalog = [] } = {}) {
  if (!studyId) return { kind: 'list' }
  const fromAi = ai.find(s => s?.id === studyId)
  const mine = fromAi ?? inductive.find(s => s?.id === studyId)
  const fromCatalog = catalog.find(s => s?.id === studyId)
  if (studyId === activeStudyId && fromAi && !studyFinished(fromAi)) {
    return fromAi.sessions?.[0]?.book ? { kind: 'detail', id: studyId } : { kind: 'legacy', id: studyId }
  }
  if (fromAi && studyHasHistory(fromAi)) return { kind: 'review', id: studyId }
  if (mine) return { kind: 'preview', draft: savedStudyPreview(mine) }
  if (fromCatalog) return { kind: 'legacy', id: studyId }
  return { kind: 'list' }
}
