// studySummaryMath.js — o resumo final de um estudo por tema (Estudo
// concluído, StudyCompleteScreen): as palavras do original que a pessoa
// conheceu e os comentários clássicos que acompanharam os dias. Puro:
// quem chama busca os arquivos fixos (bible-original/, bible-context/) e
// passa aqui. Testes em scripts/test-resumo-estudo.mjs.
import { normStrong } from './strongNumber.js'

// As palavras "explicadas" (com texto no nosso dicionário) de um versículo,
// na ordem do texto.
function explainedIn(originalBook, lexicon, chapter, verse) {
  const out = []
  for (const w of originalBook?.[String(chapter)]?.[String(verse)] ?? []) {
    const strong = normStrong(w?.[2])
    if (strong && lexicon?.[strong]?.[6] && !out.includes(strong)) out.push(strong)
  }
  return out
}

// As palavras de conteúdo (verbo, substantivo, adjetivo) de um versículo,
// da menos comum para a mais comum — sem as raríssimas (menos de 3 vezes na
// Bíblia), que quase nunca são o centro do versículo.
function contentWordsIn(originalBook, lexicon, chapter, verse) {
  const seen = new Set()
  const out = []
  for (const w of originalBook?.[String(chapter)]?.[String(verse)] ?? []) {
    const strong = normStrong(w?.[2])
    const e = strong ? lexicon?.[strong] : null
    if (!e || seen.has(strong) || !['v', 'n', 'a'].includes(e[5]) || (e[3] ?? 0) < 3) continue
    seen.add(strong)
    out.push({ strong, count: e[3] ?? 0 })
  }
  return out.sort((x, y) => x.count - y.count).map(x => x.strong)
}

// A palavra de um dia: a palavra do dia escolhida ao gerar (dias novos);
// senão, do versículo para guardar (o centro do dia): a primeira palavra
// explicada ou, sem nenhuma, a palavra de conteúdo menos comum; sem
// versículo para guardar, a primeira palavra explicada do trecho.
// `taken`: as que já entraram (para não repetir).
export function dayWord(day, originalBook, lexicon, taken = []) {
  const kw = normStrong(day?.keyWord?.strong)
  if (kw && lexicon?.[kw] && !taken.includes(kw)) return { strong: kw, chapter: day.keyWord.chapter, verse: day.keyWord.verse }
  const firstNew = (c, v) => explainedIn(originalBook, lexicon, c, v).find(s => !taken.includes(s))
  const a = day?.anchorVerse
  if (a?.chapter && a?.verse) {
    const s = firstNew(a.chapter, a.verse) ?? contentWordsIn(originalBook, lexicon, a.chapter, a.verse).find(x => !taken.includes(x))
    return s ? { strong: s, chapter: a.chapter, verse: a.verse } : null
  }
  for (let c = day?.chStart; c && c <= (day.chEnd ?? day.chStart); c++) {
    const verses = Object.keys(originalBook?.[String(c)] ?? {}).map(Number).sort((x, y) => x - y)
    for (const v of verses) {
      const s = firstNew(c, v)
      if (s) return { strong: s, chapter: c, verse: v }
    }
  }
  return null
}

// Uma palavra por dia (sem repetir), na ordem dos dias. `filesFor(book)`
// devolve { original, lexicon } daquele livro (ou nada, se não carregou).
export function summaryWords(sessions, filesFor, max = 7) {
  const out = []
  const taken = []
  ;(sessions ?? []).forEach((day, dayIndex) => {
    if (out.length >= max || !day?.book) return
    const files = filesFor(day.book)
    if (!files?.original || !files?.lexicon) return
    const w = dayWord(day, files.original, files.lexicon, taken)
    if (!w) return
    taken.push(w.strong)
    const e = files.lexicon[w.strong]
    out.push({ ...w, dayIndex, book: day.book, bookEn: day.bookEn, lemma: e[0], translit: e[1], gloss: e[2] ?? null, explanation: e[6] ?? null })
  })
  return out
}

// Os comentários clássicos por trás dos capítulos do estudo, com em
// quantos dias cada um aparece (mais frequentes primeiro), e os pontos em
// que cristãos entendem de formas diferentes (um por capítulo).
export function summaryVoices(sessions, contextFor, lang = 'pt', maxNames = 8) {
  const key = lang === 'en' ? 'en' : 'pt'
  const counts = new Map()
  const points = []
  const seenChapters = new Set()
  ;(sessions ?? []).forEach((day, dayIndex) => {
    if (!day?.book) return
    const ctx = contextFor(day.book)
    if (!ctx) return
    const names = new Set()
    for (let c = day.chStart; c && c <= (day.chEnd ?? day.chStart); c++) {
      const entry = ctx[String(c)]
      if (!entry) continue
      for (const n of entry.f?.[key] ?? entry.f?.pt ?? []) names.add(n)
      const body = entry[key] ?? entry.pt
      const r = body?.leituras
      const chKey = `${day.book}:${c}`
      if (r?.pergunta && r?.visoes?.length && !seenChapters.has(chKey)) {
        seenChapters.add(chKey)
        points.push({ dayIndex, book: day.book, bookEn: day.bookEn, chapter: c, question: r.pergunta, views: r.visoes.map(v => v.nome).filter(Boolean) })
      }
    }
    let order = counts.size
    for (const n of names) {
      const cur = counts.get(n)
      counts.set(n, cur ? { ...cur, days: cur.days + 1 } : { name: n, days: 1, first: order++ })
    }
  })
  const names = [...counts.values()].sort((a, b) => b.days - a.days || a.first - b.first).slice(0, maxNames).map(({ name, days }) => ({ name, days }))
  return { names, points }
}

// Os livros diferentes do estudo (para buscar os arquivos uma vez só).
export function studyBooks(sessions) {
  return [...new Set((sessions ?? []).map(d => d?.book).filter(Boolean))]
}
