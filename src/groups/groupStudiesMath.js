// groupStudiesMath.js — os estudos sugeridos no grupo da igreja (migration
// 0130): quem modera sugere, e cada pessoa escolhe se quer fazer. Puro, sem
// React nem Supabase — testado em scripts/test-estudos-da-igreja.mjs.
import { deriveThemeTexts } from '../themePlans/themeTexts.js'

export const STUDY_NOTE_MAX = 300
// Por quantos dias um estudo novo fica em destaque na tela do grupo.
const NEW_STUDY_DAYS = 30
// A cópia da pessoa de um estudo do grupo tem o id dele com este começo.
const COPY_PREFIX = 'grupo-'

// O que vai para o grupo: só o roteiro. As respostas, os rascunhos e os
// dias feitos ficam com a pessoa (o banco confere de novo). null quando o
// estudo não tem dias com texto da Bíblia (os do catálogo antigo).
export function studyForGroup(study) {
  const passages = (study?.passages ?? study?.sessions ?? [])
    .filter(d => d?.book && d.chStart != null)
    .map(d => ({ book: d.book, chStart: d.chStart, chEnd: d.chEnd ?? d.chStart, reason: typeof d.reason === 'string' ? d.reason : '' }))
  const title = String(study?.title ?? '').trim()
  if (!title || passages.length === 0) return null
  return { title, overview: String(study.overview ?? '').trim(), format: study.format ?? 'thematic', passages }
}

// O que dá para sugerir: os estudos da pessoa e os prontos do app, cada um
// já no formato do grupo. Cópias de estudos de grupo não voltam para a
// lista. [{ id, origin: 'mine' | 'ready', days, study }]
export function suggestableStudies({ mine = [], readyMade = [] } = {}) {
  const rows = (list, origin) => (list ?? [])
    .filter(s => !String(s?.id ?? '').startsWith(COPY_PREFIX))
    .map(s => ({ id: `${origin}:${s.id}`, origin, study: studyForGroup(s) }))
    .filter(r => r.study)
    .map(r => ({ ...r, days: r.study.passages.length }))
  return [...rows(mine, 'mine'), ...rows(readyMade, 'ready')]
}

// A prévia do estudo do grupo (a mesma tela dos outros estudos). O id fixo
// faz "abrir de novo" continuar a cópia da pessoa em vez de criar outra.
export function groupStudyPreview(study, groupId) {
  return {
    title: study.title, overview: study.overview, format: study.format, scope: null,
    sessions: deriveThemeTexts(study.passages), sourceStudyId: `${COPY_PREFIX}${study.id}`, origin: 'group',
    groupStudyId: study.id, groupId,
  }
}

export const publishedStudies = studies => (studies ?? []).filter(s => s.status === 'published')
export const pendingStudies = studies => (studies ?? []).filter(s => s.status === 'pending')

// O estudo em destaque na tela do grupo: o mais novo que a pessoa ainda não
// começou nem sugeriu, do último mês. null sem nenhum.
export function newestStudyFor(studies, now = new Date()) {
  const limit = now.getTime() - NEW_STUDY_DAYS * 24 * 60 * 60 * 1000
  return publishedStudies(studies)
    .filter(s => !s.startedByMe && !s.isMine && new Date(s.createdAt).getTime() >= limit)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0] ?? null
}
