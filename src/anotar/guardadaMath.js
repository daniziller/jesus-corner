// guardadaMath.js — a anotação guardada (N5, handoff-biblioteca-55
// §7A.5), parte pura: a linha do cabeçalho, a síntese (guardada no
// registro e só pedida de novo se o texto mudar; com menos de ~40
// palavras, não há síntese), os três números, os pontos, as passagens, a
// linha de "Ler a anotação inteira" e o que vai ao grupo. Testes em
// scripts/test-guardada.mjs.
import { sermonOwnWordsText, sermonOwnWordCount } from '../notes/sermonText.js'
import { formatInt, dayMonthLong } from '../gamification/format.js'
import { tr, trN } from '../i18n/tr.js'
import { DEFAULT_HIGHLIGHT_COLOR } from '../data/highlightColors.js'
import { dateKey } from '../utils/dateKey.js'
import { noteTypeName, passageLabel, untitled } from './anotarMath.js'
import { findHighlight, newNoteId } from './notaMath.js'

const tx = (lang, key, vars) => tr(lang, `notasTx.${key}`, vars)
const txN = (lang, base, n, vars) => trN(lang, `notasTx.${base}`, n, { n: formatInt(n, lang), ...vars })

const oneLine = text => String(text ?? '').replace(/\s+/g, ' ').trim()

// ── Como a anotação estava ao abrir ─────────────────────────────────────
// É o que diz a quem levar ao grupo ao fechar (ver PaginaDeAnotacao.jsx).
// Abrir a Bíblia desmonta a página e voltar a remonta; o retrato tirado
// ao abrir pela primeira vez volta junto (`target.opened`), senão o novo
// retrato já teria os grupos mudados em "Quem vê" e nada iria (ou sairia)
// do grupo.
export function openedSnapshot(draft, target) {
  if (target?.opened) return target.opened
  return { wasFinalized: !!draft?.finalizedAt, sharedGroupIds: draft?.sharedGroupIds ?? [] }
}

// ── Cabeçalho ───────────────────────────────────────────────────────────

// "2 de setembro"; de outro ano, "2 de setembro de 2025".
export function longDate(day, now = new Date(), lang = 'pt') {
  if (!day) return ''
  const [year, month, date] = String(day).slice(0, 10).split('-').map(Number)
  if (!year || !month || !date) return ''
  const text = dayMonthLong(new Date(year, month - 1, date), lang)
  if (year === now.getFullYear()) return text
  return lang === 'en' ? `${text}, ${year}` : `${text} de ${year}`
}

export const savedTitle = (note, lang = 'pt') => oneLine(note?.title) || untitled(lang)

// "{Tipo} · {Preletor} · {data}" — só o que existe. A anotação livre não
// tem preletor.
export function savedHeaderLine(note, now = new Date(), lang = 'pt') {
  const preacher = note?.noteType === 'free' ? '' : oneLine(note?.preacher)
  const day = note?.date ?? (note?.createdAt ? dateKey(new Date(note.createdAt)) : '')
  return [noteTypeName(note?.noteType, lang), preacher, longDate(day, now, lang)].filter(Boolean).join(' · ')
}

// ── A síntese ───────────────────────────────────────────────────────────

export const SUMMARY_MIN_WORDS = 40
export const summaryLabel = (lang = 'pt') => tx(lang, 'summaryLabel')
export const summaryNote = (lang = 'pt') => tx(lang, 'summaryNote')

// A impressão digital do que a pessoa escreveu: muda quando o texto muda.
export function wordsFingerprint(note) {
  const text = sermonOwnWordsText(note).trim()
  let hash = 5381
  for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0
  return `${text.length}-${hash.toString(36)}`
}

// O que fazer com a síntese ao abrir: 'none' — menos de ~40 palavras
// escritas pela pessoa, o bloco não aparece; 'stored' — a síntese guardada
// é do texto como está; 'request' — pedir (não há, ou o texto mudou).
export function summaryPlan(note) {
  if (sermonOwnWordCount(note) < SUMMARY_MIN_WORDS) return { action: 'none', summary: null }
  const fingerprint = wordsFingerprint(note)
  const stored = note?.summary
  if (stored?.highlight && stored.of === fingerprint) return { action: 'stored', summary: stored, fingerprint }
  return { action: 'request', summary: null, fingerprint, words: sermonOwnWordsText(note) }
}

// A síntese como é guardada no registro: os três trechos e de que texto é.
export function storedSummary(summary, fingerprint) {
  if (!summary?.highlight) return null
  return { before: summary.before ?? '', highlight: summary.highlight, after: summary.after ?? '', of: fingerprint }
}

// A síntese em três pedaços para a tela: o que vem antes, o trecho-chave
// (em branco, 800) e o que vem depois — montada como em 34h.
export function summaryParts(summary) {
  return { before: summary.before ? `${summary.before} ` : '', highlight: summary.highlight, after: summary.after ? `. ${summary.after}` : '.' }
}

// ── Os três números, os pontos e as passagens ───────────────────────────

const minutesOf = note => {
  const seconds = note?.durationSeconds ?? 0
  return seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : 0
}
export const savedPoints = note => (note?.body ?? []).filter(seg => seg?.type === 'topic' && oneLine(seg.text)).map((seg, i) => ({ key: seg.id ?? `p${i}`, n: i + 1, text: oneLine(seg.text) }))

// "{n} min" / anotando · {n} / pontos · {n} / passagens. Um número zero
// não tem coluna; os três zerados, a lista vem vazia (o cartão não
// aparece).
export function savedNumbers(note, lang = 'pt') {
  const minutes = minutesOf(note)
  const points = savedPoints(note).length
  const passages = (note?.passages ?? []).length
  return [
    minutes > 0 && { key: 'time', value: `${formatInt(minutes, lang)} min`, label: tx(lang, 'annotating') },
    points > 0 && { key: 'points', value: formatInt(points, lang), label: tx(lang, points === 1 ? 'pointWordOne' : 'pointWordMany') },
    passages > 0 && { key: 'passages', value: formatInt(passages, lang), label: tx(lang, passages === 1 ? 'passageWordOne' : 'passageWordMany') },
  ].filter(Boolean)
}

export const pointsLabel = (lang = 'pt') => tx(lang, 'pointsLabel')
export const passagesLabel = (lang = 'pt') => tx(lang, 'passagesLabel')
export const markLabel = (lang = 'pt') => tx(lang, 'markLabel')

// As pastilhas das passagens, com a referência por extenso.
export function savedPassages(note, lang = 'pt') {
  return (note?.passages ?? []).map((p, i) => ({ key: `${p.book}-${p.chapter}-${p.verseStart ?? 0}-${p.verseEnd ?? 0}-${i}`, label: passageLabel(p, lang), book: p.book, chapter: p.chapter, verse: p.verseStart ?? null }))
}

const versesOf = p => Array.from({ length: (p.verseEnd ?? p.verseStart) - p.verseStart + 1 }, (_, i) => p.verseStart + i)

// "Marcar na Bíblia": uma marcação por passagem (cor padrão, sem nota),
// como em 34h. Não repete o que já está marcado exatamente ali, nem marca
// um capítulo inteiro (passagem sem versículo).
export function passagesToMark(note, highlights = [], now = new Date()) {
  const seen = new Set()
  const records = []
  for (const p of note?.passages ?? []) {
    if (!p?.book || !p.chapter || !p.verseStart) continue
    const verses = versesOf(p)
    const key = `${p.book}:${p.chapter}:${verses.join(',')}`
    if (seen.has(key) || findHighlight(highlights, { book: p.book, chapter: p.chapter, verses })) continue
    seen.add(key)
    records.push({ id: newNoteId(now.getTime() + records.length), book: p.book, bookEn: p.bookEn ?? null, chapter: p.chapter, verses, text: '', color: DEFAULT_HIGHLIGHT_COLOR, createdAt: now.toISOString(), date: dateKey(now), sessionMode: 'browse' })
  }
  return records
}

// Há o que marcar? Sem passagem com versículo, ou com todas já marcadas,
// a ação mostra que está feito.
export function markState(note, highlights = []) {
  const markable = (note?.passages ?? []).filter(p => p?.verseStart)
  if (markable.length === 0) return 'none'
  return passagesToMark(note, highlights).length === 0 ? 'done' : 'todo'
}

// ── A lista ─────────────────────────────────────────────────────────────

// "412 palavras · # espera · # família".
export function readLine(note, lang = 'pt') {
  const words = sermonOwnWordCount(note)
  return [txN(lang, 'words', words), ...(note?.tags ?? []).filter(Boolean).map(tag => `# ${tag}`)].join(' · ')
}

// ── Levar ao grupo ──────────────────────────────────────────────────────

// O que vai ao grupo, como hoje: o título e as palavras da pessoa, na
// sala do capítulo da primeira passagem citada. As etiquetas nunca vão.
// Sem passagem citada (ou sem texto), não há para onde ir: nulo.
export function groupPostOfNote(note) {
  const target = (note?.passages ?? [])[0]
  const body = [oneLine(note?.title), sermonOwnWordsText(note).trim()].filter(Boolean).join('\n\n')
  if (!target?.book || !target.chapter || !body) return null
  return { book: target.book, chapter: target.chapter, body }
}

// Para quais grupos a anotação vai agora. Um rascunho não vai a lugar
// nenhum; ao ser finalizado, vai aos grupos escolhidos; numa anotação já
// finalizada, só aos grupos escolhidos depois (os de antes já receberam).
export function groupsToShare({ chosen = [], wasFinalized = false, finalizedNow = false, sharedBefore = [] } = {}) {
  if (wasFinalized) return chosen.filter(id => !sharedBefore.includes(id))
  return finalizedNow ? [...chosen] : []
}

// Onde a anotação está em cada grupo: `groupPosts` ({ [groupId]: postId }),
// guardado na própria anotação. Sem isso, tirar um grupo de "Quem vê"
// numa anotação já finalizada só mudava o rótulo — a publicação ficava na
// sala, e escolher o grupo de novo publicava uma segunda vez. Quais posts
// saem agora: os dos grupos que estavam e não estão mais. Anotações
// levadas antes deste campo existir não têm o id — o post antigo fica na
// sala (não há como achá-lo com segurança só pelo texto).
export function postsToRemove({ chosen = [], wasFinalized = false, sharedBefore = [], groupPosts = {} } = {}) {
  if (!wasFinalized) return []
  return sharedBefore.filter(id => !chosen.includes(id) && groupPosts?.[id]).map(id => ({ groupId: id, postId: groupPosts[id] }))
}

// O mapa novo: entra o post de quem recebeu agora, sai o de quem foi tirado.
export function nextGroupPosts(groupPosts = {}, { added = [], removed = [] } = {}) {
  const next = { ...(groupPosts ?? {}) }
  for (const groupId of removed) delete next[groupId]
  for (const { groupId, postId } of added) if (postId) next[groupId] = postId
  return next
}

// A linha de confirmação: "Compartilhada com {grupo}." (com dois ou mais,
// "… com A e B." / "… com A, B e C.").
export function sharedLine(groups = [], ids = [], lang = 'pt') {
  const names = ids.map(id => groups.find(g => g.groupId === id)?.name).filter(Boolean)
  if (names.length === 0) return null
  const list = names.length === 1 ? names[0] : tx(lang, 'andJoin', { a: names.slice(0, -1).join(', '), b: names[names.length - 1] })
  return tx(lang, 'sharedWith', { list })
}

export const notSharedNoPassage = (lang = 'pt') => tx(lang, 'notSharedNoPassage')
export const notSharedFailed = (lang = 'pt') => tx(lang, 'notSharedFailed')

// ── Compartilhar (para fora do app) ─────────────────────────────────────

// O texto de "Compartilhar": o título, de onde veio, as palavras da
// pessoa e as passagens — como a página de anotação já compartilhava.
export function shareTextOfNote(note, lang = 'pt') {
  const source = [noteTypeName(note?.noteType, lang), note?.noteType === 'free' ? '' : oneLine(note?.preacher), oneLine(note?.church)].filter(Boolean).join(' · ')
  const passages = (note?.passages ?? []).map(p => passageLabel(p, lang)).join(', ')
  return [savedTitle(note, lang), source, sermonOwnWordsText(note).trim(), passages].filter(Boolean).join('\n\n')
}
