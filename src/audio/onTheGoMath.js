// onTheGoMath.js — parte pura do áudio gravado da NAA
// (src/audio/recordedBible.js) e do modo "Prefiro só ouvir"
// (src/screens/HandsFreeScreen.jsx): sem React, sem rede, sem áudio.
// Testes em scripts/test-on-the-go.mjs.
import { usfmForBook } from '../data/usfmCodes.js'

// Os capítulos de uma sessão de leitura no formato da API.Bible
// ("GEN.3"). Vazio se a sessão não tem capítulos ou o livro é desconhecido.
export function chapterIdsFor(session) {
  const book = usfmForBook(session?.book) ?? usfmForBook(session?.bookEn)
  const from = Number(session?.chStart)
  const to = Number(session?.chEnd ?? session?.chStart)
  if (!book || !Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from) return []
  const ids = []
  for (let ch = from; ch <= to; ch++) ids.push(`${book}.${ch}`)
  return ids
}

// Um link guardado ainda serve se vence daqui a mais de `marginSec`
// (o link da API vale cerca de uma hora). Sem data de vencimento: não serve.
export function isLinkFresh(link, nowSec, marginSec = 120) {
  return !!link?.url && Number.isFinite(link.expiresAt) && link.expiresAt - marginSec > nowSec
}

// Progresso de 0 a 1 de uma sequência de capítulos: capítulo `index` de
// `count`, tocando em `time` de `duration` segundos.
export function chapterProgress(index, count, time, duration) {
  if (!count) return 0
  const inChapter = duration > 0 && Number.isFinite(duration) ? Math.min(1, Math.max(0, time / duration)) : 0
  return Math.min(1, (index + inChapter) / count)
}

// Aviso de uso da API.Bible (FUMS): um pedido por capítulo tocado, com o
// token que veio na resposta, um id do aparelho e um da visita.
export function fumsBeaconUrl(token, deviceId, sessionId) {
  if (!token) return null
  return `https://fums.api.bible/f3?t=${encodeURIComponent(token)}&dId=${encodeURIComponent(deviceId)}&sId=${encodeURIComponent(sessionId)}`
}

// Texto falado de uma etapa da oração (ACTS) ou da reflexão: o título, a
// orientação e os passos, sem as marcas de HTML dos cartões. Onde o cartão
// fala da tela ("um toque marca…", "escreva…"), a etapa traz
// audioDescription/audioSteps, e a voz lê esses.
export function stripHtml(text) {
  return String(text ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
}
export function phaseGuidance(phase, lang) {
  if (!phase) return ''
  const pick = v => (v && typeof v === 'object' && !Array.isArray(v) ? (v[lang] ?? v.pt) : v)
  const parts = [pick(phase.title), pick(phase.audioDescription ?? phase.description), ...(pick(phase.audioSteps ?? phase.steps) ?? [])]
    .map(stripHtml)
    .filter(Boolean)
    .map(p => (/[.!?…:]$/.test(p) ? p : `${p}.`))
  return parts.join(' ')
}

// Avisar "falta um minuto" num passo cronometrado? Só se a última etapa
// começa pelo menos 45 s antes desse aviso — numa etapa final curta, o
// aviso cairia em cima da orientação dela (lida no começo da etapa).
// bounds: início de cada etapa, em segundos; total: duração do passo.
export function lastMinuteWarns(bounds, total) {
  if (!bounds?.length || total < 180) return false
  return total - 60 - bounds[bounds.length - 1] >= 45
}

// O nome da leitura para os avisos: "Gênesis 3" ou "Gênesis 3 a 5"
// ("Genesis 3 to 5").
export function readingRef(session, lang) {
  if (!session) return ''
  const book = lang === 'en' ? (session.bookEn || session.book) : session.book
  if (session.chStart == null) return book ?? ''
  const join = lang === 'en' ? 'to' : 'a'
  return session.chEnd != null && session.chEnd !== session.chStart
    ? `${book} ${session.chStart} ${join} ${session.chEnd}`
    : `${book} ${session.chStart}`
}

// Minutos falados ("1 minuto", "10 minutos" / "1 minute", "10 minutes").
export function minutesLabel(min, lang) {
  const n = Math.max(1, Math.round(min))
  if (lang === 'en') return `${n} minute${n === 1 ? '' : 's'}`
  return `${n} minuto${n === 1 ? '' : 's'}`
}
