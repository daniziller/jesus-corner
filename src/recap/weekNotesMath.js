// O que a pessoa escreveu numa semana, para o Resumo da semana. Puro, sem
// I/O: quem lê a linha dela é api/send-weekly-digest.js.
//
// Conta o mesmo que a Biblioteca guarda (libraryItems): notas da leitura,
// notas de versículo, marcações com nota, reflexões e pregações — mais as
// respostas dos dias de estudo, que ficam dentro do estudo. Fica de fora a
// retrospectiva do mês (é escrita pelo app) e a marcação sem texto. A frase
// de aplicação é contada à parte, como sempre foi.
//
// O texto das pregações e das reuniões nunca sai daqui: elas entram só na
// CONTAGEM — é o que outra pessoa falou, e pode ter nomes. Da reflexão vão
// só as respostas, sem a pergunta do app.
import { libraryItems, itemReference } from '../biblioteca/bibliotecaMath.js'
import { reflectionBlocks } from '../biblioteca/tiposMath.js'

// O dia (YYYY-MM-DD) de um instante no Brasil (UTC−3, sem horário de verão
// desde 2019). O servidor roda em UTC: sem isto, a noite de domingo caía na
// segunda-feira seguinte.
const BRAZIL_OFFSET_MS = 3 * 60 * 60 * 1000
export function brazilDayOf(iso) {
  const ms = new Date(iso).getTime()
  return Number.isNaN(ms) ? null : new Date(ms - BRAZIL_OFFSET_MS).toISOString().slice(0, 10)
}

// As respostas de uma reflexão, sem as perguntas do app (que só gravam a
// pergunta junto com a resposta).
export function reflectionAnswers(text) {
  return reflectionBlocks(text).map(b => b.answer).filter(Boolean).join('\n')
}

// As respostas de estudo: uma por dia concluído com resposta escrita.
export function studyAnswers(aiStudies) {
  const out = []
  for (const study of Array.isArray(aiStudies) ? aiStudies : []) {
    for (const s of study?.sessions ?? []) {
      const text = String(s?.answer ?? '').trim()
      if (!text || !s.completedAt) continue
      out.push({ type: 'estudo', at: s.completedAt, text, book: s.book ?? null, chapter: s.chStart ?? null, chapterEnd: s.chEnd ?? null })
    }
  }
  return out
}

const dayOfItem = item => item.date ?? (item.at ? brazilDayOf(item.at) : null)

// Tudo o que foi escrito de `startKey` a `endKey`, mais recente primeiro:
// { items, applications }. `items` é o que conta como nota.
export function weekWritings(row, startKey, endKey) {
  const list = v => (Array.isArray(v) ? v : [])
  const all = [
    ...libraryItems({
      notes: row?.notes && typeof row.notes === 'object' ? row.notes : {},
      highlights: list(row?.highlights),
      sermonNotes: list(row?.sermon_notes),
    }),
    ...studyAnswers(row?.ai_studies),
  ]
    .map(item => ({ ...item, day: dayOfItem(item) }))
    .filter(item => item.day && item.day >= startKey && item.day <= endKey)
  const items = all
    .filter(i => i.type !== 'aplicacao' && !(i.type === 'reflexao' && i.kind === 'mes') && !(i.type === 'marcacao' && !i.note))
    .sort((a, b) => (b.day + (b.at ?? '')).localeCompare(a.day + (a.at ?? '')))
  const applications = all.filter(i => i.type === 'aplicacao').sort((a, b) => a.day.localeCompare(b.day))
  return { items, applications }
}

const oneLine = text => String(text ?? '').replace(/\s+/g, ' ').trim()

// O texto que a pessoa escreveu num item, e de onde é (null = sem
// referência). Pregação não tem texto aqui, de propósito.
function writtenIn(item, lang) {
  if (item.type === 'pregacao') return null
  if (item.type === 'reflexao') {
    const text = reflectionAnswers(item.text)
    return text ? { text, ref: item.kind === 'livro' ? itemReference({ book: item.book, chapter: '' }, lang).trim() : null } : null
  }
  const text = item.type === 'marcacao' ? item.note : item.text
  return text ? { text, ref: item.book ? itemReference(item, lang) : null } : null
}

// A linha de cada item no texto que vai para quem escreve o resumo.
function lineFor(item, { text, ref }) {
  if (item.type === 'reflexao') return item.kind === 'livro' ? `Encerrou ${ref} com esta reflexão: "${text}"` : `Reflexão do dia ${item.day}: "${text}"`
  if (item.type === 'estudo') return `Resposta de um estudo${ref ? ` sobre ${ref}` : ''}: "${text}"`
  if (item.type === 'nota' && !item.verses?.length) return `Leu ${ref}: "${text}"`
  return `Anotou em ${ref}: "${text}"`
}

export const MAX_QUOTES = 3

// O que o resumo guarda da semana:
//   notesTotal                quantas anotações (com as pregações);
//   noteQuotes                até 3 trechos, para "O que você anotou";
//   notesText                 o que vai para o texto escrito;
//   application               a frase que ficou (a cumprida mais recente,
//                             senão a mais recente);
//   applicationsFulfilledCount / applicationsTotalCount.
export function collectWeekNotes(row, startKey, endKey, lang = 'pt') {
  const { items, applications } = weekWritings(row, startKey, endKey)
  const written = items.map(item => ({ item, out: writtenIn(item, lang) })).filter(x => x.out)
  const application = [...applications].reverse().find(a => a.fulfilled) ?? applications[applications.length - 1] ?? null
  return {
    notesTotal: items.length,
    noteQuotes: written.slice(0, MAX_QUOTES).map(({ item, out }) => ({ date: item.day, text: oneLine(out.text), ref: out.ref || null })),
    notesText: [...written].reverse().map(({ item, out }) => lineFor(item, out)).join('\n'),
    application: application ? { date: application.day, text: application.text, fulfilled: application.fulfilled } : null,
    applicationsFulfilledCount: applications.filter(a => a.fulfilled).length,
    applicationsTotalCount: applications.length,
  }
}
