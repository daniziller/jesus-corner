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

// ── Na proposta do estudo (antes de começar) ─────────────────────────

// Palavras muito gerais para serem "a palavra do trecho": nomes de Deus e
// verbos de dizer, ser, fazer, ter, ir, vir, dar e ver (pelo número sem a
// letra do fim: G2962G é o mesmo kyrios de G2962).
const TOO_GENERAL = new Set([
  'G2316', 'G2962', 'G2424', 'G5547', 'G3004', 'G2036', 'G1510', 'G1096', 'G2192', 'G4160', 'G2064', 'G1325', 'G3708', 'G1492',
  'H3068', 'H0430', 'H0136', 'H0113', 'H0559', 'H1961', 'H6213', 'H0935', 'H1980', 'H5414', 'H7200', 'H1696',
  'G3956', 'H3605', // "todo"
])

// Raiz simples de uma palavra (pt ou en), para comparar o sentido do
// dicionário com o tema: sem acento, sem "-se", sem as terminações mais
// comuns. "preocupar-se" e "preocupar" → "preocup"; "temer" e "tema" → "tem".
export function rootOf(word) {
  let w = String(word ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/-se$/, '').replace(/[^a-z]/g, '')
  for (const suf of ['amento', 'imento', 'acao', 'coes', 'ade', 'ando', 'endo', 'indo', 'ness', 'ing', 'ar', 'er', 'ir', 'es', 'os', 'as', 'ed', 'a', 'o', 'e', 's']) {
    if (w.length - suf.length >= 3 && w.endsWith(suf)) { w = w.slice(0, -suf.length); break }
  }
  return w
}

// As raízes das palavras do tema (título, assunto, motivo do dia), sem as
// palavras comuns. Palavras de 3 letras contam ("paz").
// Nomes de Deus no tema ("confiança em Deus") não contam: casariam com
// "senhor (Deus)" em quase todo trecho.
const DIVINE_ROOTS = new Set(['deu', 'deus', 'god', 'senhor', 'lord', 'jesu', 'jesus', 'crist', 'christ', 'pai', 'father', 'biblia', 'bibl'].map(rootOf))
// Palavras comuns que não dizem nada do tema ("como", "para", "with"…):
// sem elas, "como" (raiz "com") casava com "participar com".
const THEME_STOPWORDS = new Set([
  'que', 'não', 'nao', 'com', 'sem', 'uma', 'uns', 'dos', 'das', 'nos', 'nas', 'pelo', 'pela', 'seu', 'sua', 'ser', 'ter', 'tem',
  'como', 'para', 'sobre', 'quando', 'porque', 'entre', 'depois', 'antes', 'mais', 'muito', 'muita', 'isso', 'esse', 'essa',
  'este', 'esta', 'você', 'voce', 'nós', 'nossa', 'nosso', 'minha', 'meus', 'minhas', 'seus', 'suas', 'onde', 'qual', 'quem',
  'cada', 'todo', 'toda', 'todos', 'todas', 'ainda', 'também', 'tambem', 'dia', 'dias', 'estudo', 'plano', 'diz', 'dizer',
  'the', 'and', 'for', 'how', 'why', 'you', 'your', 'our', 'are', 'was', 'has', 'its', 'who', 'all', 'can', 'not', 'but',
  'with', 'from', 'about', 'what', 'when', 'this', 'that', 'have', 'more', 'into', 'like', 'over', 'than', 'them', 'they',
  'will', 'does', 'each', 'every', 'day', 'days', 'study', 'plan', 'says',
])

export function themeRoots(text) {
  return new Set(String(text ?? '').toLowerCase().split(/[^\p{L}-]+/u)
    .filter(w => w.length >= 3 && !THEME_STOPWORDS.has(w))
    .map(rootOf).filter(r => r.length >= 3 && !DIVINE_ROOTS.has(r)))
}

function glossMatches(gloss, roots) {
  if (!gloss || !roots?.size) return false
  return String(gloss).split(/[^\p{L}-]+/u).filter(w => w.length >= 3).some(w => roots.has(rootOf(w)))
}

// Uma palavra para observar no trecho, sem IA, entre as de conteúdo
// (verbo, substantivo, adjetivo; nem rara demais nem comum demais):
// primeiro as cujo sentido no dicionário bate com o tema (`themeText`:
// título, assunto e motivo do dia — ex.: "preocupar" → merimnaō em Mt 6);
// depois a que mais se repete no trecho; no empate, a que tem explicação
// e, por fim, a menos comum na Bíblia. Vem com o primeiro versículo em que
// aparece e quantas vezes aparece no trecho.
export function passageWord(originalBook, lexicon, chStart, chEnd, themeText = '') {
  const roots = themeRoots(themeText)
  if (!originalBook || !lexicon) return null
  const found = new Map()
  for (let c = chStart; c && c <= (chEnd ?? chStart); c++) {
    const verses = Object.keys(originalBook[String(c)] ?? {}).map(Number).sort((a, b) => a - b)
    for (const v of verses) {
      for (const w of originalBook[String(c)][String(v)] ?? []) {
        const strong = normStrong(w?.[2])
        const e = strong ? lexicon[strong] : null
        if (!e || TOO_GENERAL.has(strong.replace(/[A-Z]$/, '')) || !['v', 'n', 'a'].includes(e[5])) continue
        const count = e[3] ?? 0
        if (count < 3 || count > 1500) continue
        const cur = found.get(strong)
        if (cur) cur.timesHere++
        else found.set(strong, { strong, chapter: c, verse: v, timesHere: 1, explained: !!e[6], count, theme: glossMatches(e[2], roots) })
      }
    }
  }
  const best = [...found.values()].sort((a, b) =>
    Number(b.theme) - Number(a.theme) || b.timesHere - a.timesHere || Number(b.explained) - Number(a.explained) || a.count - b.count)[0]
  if (!best) return null
  const e = lexicon[best.strong]
  return { strong: best.strong, chapter: best.chapter, verse: best.verse, timesHere: best.timesHere, lemma: e[0], translit: e[1], gloss: e[2] ?? null }
}

// O primeiro capítulo do trecho em que cristãos entendem de formas
// diferentes (estudo do capítulo), com a pergunta e as leituras.
export function passageReadings(contextBook, chStart, chEnd, lang = 'pt') {
  const key = lang === 'en' ? 'en' : 'pt'
  for (let c = chStart; c && c <= (chEnd ?? chStart); c++) {
    const entry = contextBook?.[String(c)]
    const r = (entry?.[key] ?? entry?.pt)?.leituras
    if (r?.pergunta && r?.visoes?.length) return { chapter: c, question: r.pergunta, views: r.visoes.map(v => v.nome).filter(Boolean) }
  }
  return null
}
