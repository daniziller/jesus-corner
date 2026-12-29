// monthlyRecapMath.js — as contas do resumo do mês (17b), sem React e sem
// sessão (testes em scripts/test-varredura-29-estudos.mjs). Tudo sai dos
// registros COM DATA, como a semana e as Métricas: a diferença entre dois
// totais contava a marcação em lote ("já li Gênesis" = 50 capítulos no mês)
// e, depois de reiniciar a leitura, dava zero em um mês cheio.
import { dateKey } from '../utils/dateKey.js'
import { bookInfo } from '../data/gamificationBlocks.js'
import { chaptersReadBetween } from '../metrics/metricsSummary.js'
import { totalsByStep, withStudyRows, shownMinutes } from '../metrics/sessionDurationMath.js'
import { planReadOf } from '../plan/dayReadingMath.js'
import { tr } from '../i18n/tr.js'

// { startKey, endKey } — o primeiro e o último dia de um mês "AAAA-MM".
export function monthRange(monthKey) {
  const [y, m] = monthKey.split('-').map(Number)
  return { startKey: `${monthKey}-01`, endKey: dateKey(new Date(y, m, 0)) }
}

// Os livros que a pessoa terminou de ler no período, na ordem. Segue as
// leituras dia a dia e fecha o livro quando o último capítulo que faltava é
// LIDO: se quem completa é a marcação em lote, não é leitura deste mês.
// Fechou, começa outra volta — a releitura inteira também conta. Capítulo
// marcado sem data nenhuma (de antes do registro existir) vale como lido
// antes de tudo.
export function booksFinishedBetween({ chapterReadRows = [], dailyRoutine = {}, completedKeys = [], sinceDate, untilDate, dayOf = iso => dateKey(new Date(iso)) }) {
  const byDay = new Map()
  const add = (day, event) => { if (!byDay.has(day)) byDay.set(day, []); byDay.get(day).push(event) }
  const dated = new Set()
  for (const r of chapterReadRows ?? []) {
    if (!r?.created_at) continue
    const key = `${r.livro}:${Number(r.capitulo)}`
    dated.add(key)
    add(dayOf(r.created_at), { key, at: new Date(r.created_at).getTime(), read: r.origem !== 'manual' })
  }
  for (const [day, entry] of Object.entries(dailyRoutine ?? {})) {
    for (const key of planReadOf(entry)) { dated.add(key); add(day, { key, at: Number.MAX_SAFE_INTEGER, read: true }) }
  }
  for (const key of completedKeys ?? []) if (!dated.has(key)) add('', { key, at: 0, read: false })

  const seen = new Map() // livro -> capítulos lidos nesta volta
  const finished = []
  for (const day of [...byDay.keys()].sort()) {
    if (untilDate && day > untilDate) break
    const today = new Set() // o mesmo capítulo vem do registro e do plano
    for (const { key, read } of byDay.get(day).sort((a, b) => a.at - b.at)) {
      if (today.has(key)) continue
      today.add(key)
      const i = key.lastIndexOf(':')
      const book = key.slice(0, i), chapter = Number(key.slice(i + 1))
      const total = bookInfo(book)?.capitulos
      if (!total || !(chapter >= 1 && chapter <= total)) continue
      if (!seen.has(book)) seen.set(book, new Set())
      const chapters = seen.get(book)
      chapters.add(chapter)
      if (chapters.size < total) continue
      seen.delete(book)
      if (read && (!sinceDate || day >= sinceDate)) finished.push(book)
    }
  }
  return [...new Set(finished)]
}

// Capítulos, livros e tempo de um mês. O tempo é o mesmo do Dia concluído e
// das Métricas: oração, leitura, estudo e reflexão.
export function monthTotals({ monthKey, chapterReadRows, sessionRows, dailyRoutine, completedKeys }) {
  const { startKey, endKey } = monthRange(monthKey)
  return {
    chapters: chaptersReadBetween({ chapterReadRows, dailyRoutine, sinceDate: startKey, untilDate: endKey }).length,
    booksFinished: booksFinishedBetween({ chapterReadRows, dailyRoutine, completedKeys, sinceDate: startKey, untilDate: endKey }),
    seconds: shownMinutes(totalsByStep(withStudyRows(sessionRows, dailyRoutine), startKey, endKey)) * 60,
  }
}

// Os números que sobem, na ordem da tela: servem à tela, à imagem que a
// pessoa compartilha e ao texto da Biblioteca, para nunca discordarem.
// `unit` vem menor e `rest` (os minutos de "9h05") no tamanho do número.
export function recapTiles(recap, lang) {
  const L = k => tr(lang, `recap.${k}`)
  const one = (n, base) => L(n === 1 ? `${base}One` : base)
  const tiles = []
  if (recap.chapters > 0) tiles.push({ key: 'chapters', num: String(recap.chapters), label: one(recap.chapters, 'chapters') })
  if (recap.seconds >= 60) {
    const h = Math.floor(recap.seconds / 3600), m = Math.floor((recap.seconds % 3600) / 60)
    tiles.push({ key: 'time', ...(h ? { num: String(h), unit: 'h', rest: String(m).padStart(2, '0') } : { num: String(m), unit: 'min' }), label: L('withGod') })
  }
  if (recap.weeksMet > 0) tiles.push({ key: 'weeks', accent: true, num: String(recap.weeksMet), unit: `/${recap.weeksTotal}`, label: L('weeks') })
  if (recap.highlights > 0) tiles.push({ key: 'highlights', num: String(recap.highlights), label: one(recap.highlights, 'highlights') })
  if (recap.applicationsWritten > 0) tiles.push({ key: 'applications', num: String(recap.applicationsWritten), label: one(recap.applicationsWritten, 'applications') })
  return tiles
}

// Título e números em texto corrido (Biblioteca e mensagem de compartilhar).
export function recapSummary(recap, lang, bookLabel) {
  const L = (k, vars) => tr(lang, `recap.${k}`, vars)
  const title = recap.booksFinished.length
    ? L('titleBook', { book: bookLabel(recap.booksFinished[recap.booksFinished.length - 1]) })
    : recap.chapters === 1 ? L('titleChapter')
    : recap.chapters > 1 ? L('titleChapters', { n: recap.chapters })
    : L('titleBack')
  const parts = recapTiles(recap, lang).map(x => `${x.num}${x.unit === 'min' ? ' ' : ''}${x.unit ?? ''}${x.rest ?? ''} ${x.label}`)
  return { title, parts }
}
