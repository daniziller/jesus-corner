// Regras puras do estudo do capítulo (ChapterStudySheet.jsx): contexto, o
// que observar, ligações com outras partes da Bíblia e leituras diferentes.
// O conteúdo é fixo (public/bible-context/, gerado uma vez a partir de
// comentários de domínio público — ver scripts/build-chapter-study.mjs);
// aqui só se escolhe o idioma e se transformam os trechos em referências
// tocáveis. Sem React, sem fetch.

// O estudo de um capítulo no idioma do app (o arquivo traz pt e en).
// Falta o idioma pedido? Cai no outro, para nunca mostrar a folha vazia.
export function studyFor(bookData, chapter, lang) {
  const entry = bookData?.[String(chapter)]
  if (!entry) return null
  const body = entry[lang === 'en' ? 'en' : 'pt'] ?? entry.pt ?? entry.en
  if (!body) return null
  const key = lang === 'en' ? 'en' : 'pt'
  return { ...body, sources: entry.f?.[key] ?? entry.f?.pt ?? [] }
}

// "3-7", "8", "2, 19-21", "14–16" → a referência do PRIMEIRO trecho, dentro
// do capítulo (para abrir na camada de passagem). Versos fora do capítulo
// são cortados; nada legível → null.
export function observeRef(versos, bookIndex, chapter, verseCount) {
  const first = String(versos ?? '').split(',')[0]
  const m = first.match(/(\d+)\s*(?:[-–]\s*(\d+))?/)
  if (!m) return null
  const max = verseCount ?? Infinity
  const from = Number(m[1])
  if (from < 1 || from > max) return null
  const to = m[2] ? Math.min(Number(m[2]), max) : from
  return to > from ? [bookIndex, chapter, from, chapter, to] : [bookIndex, chapter, from]
}

// Os capítulos de uma sessão de leitura que têm estudo (uma sessão do plano
// pode cobrir vários capítulos: a folha mostra um seletor).
export function chaptersWithStudy(bookData, chStart, chEnd) {
  const out = []
  for (let c = chStart; c <= (chEnd ?? chStart); c++) {
    if (bookData?.[String(c)]) out.push(c)
  }
  return out
}

// ── Ligação com o dia (estudo ⇄ leitura ⇄ reflexão) ──────────────────

// O convite no fim da leitura: a primeira frase do contexto (curta, até
// ~180 caracteres) e a pergunta das "Formas de entender", se houver.
export function studyTeaser(study) {
  if (!study) return null
  const ctx = String(study.contexto ?? '').trim()
  // ("(cap. 36)", "v. 3" e "a.C." não terminam a frase.)
  const m = ctx.match(/^.+?(?<!\b(?:caps?|vv?|ch|chap|vs|séc|a\.C|d\.C))[.!?](?=\s|$)/i)
  let intro = (m ? m[0] : ctx).trim()
  if (intro.length > 180) intro = `${intro.slice(0, 177).replace(/\s+\S*$/, '')}…`
  const question = String(study.leituras?.pergunta ?? '').trim() || null
  if (!intro && !question) return null
  return { intro, question }
}

// Capítulos cujo estudo a pessoa abriu HOJE ("Livro:capítulo"). `stored`:
// { day, keys } guardado no aparelho; de outro dia, não vale mais.
export function studiedToday(stored, today) {
  return stored && stored.day === today && Array.isArray(stored.keys) ? stored.keys : []
}

export function withStudied(stored, today, key) {
  const keys = studiedToday(stored, today)
  return { day: today, keys: keys.includes(key) ? keys : [...keys, key].slice(-20) }
}

// O capítulo do trecho lido cujo estudo foi aberto hoje (o primeiro), ou
// null — é o que leva a pergunta do estudo para a Reflexão.
export function studiedChapterIn(keys, book, chStart, chEnd) {
  if (!book || !chStart) return null
  for (let c = chStart; c <= (chEnd ?? chStart); c++) {
    if ((keys ?? []).includes(`${book}:${c}`)) return c
  }
  return null
}
