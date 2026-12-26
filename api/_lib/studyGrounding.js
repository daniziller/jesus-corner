// studyGrounding.js — o apoio fixo do dia de um estudo por tema (parte
// pura, testada em scripts/test-estudo-tema-completo.mjs):
//
//   · o estudo do capítulo (public/bible-context/): contexto, "no que todos
//     concordam" e as formas de entender, resumidos para servir de BASE ao
//     ensino escrito pela IA — e os nomes dos comentários clássicos usados;
//   · a palavra do dia no original (public/bible-original/): a lista de
//     palavras do trecho que a IA pode escolher e a conferência da escolha.
//     Só entra a palavra que está MESMO no versículo apontado; o sentido
//     mostrado vem do nosso dicionário, nunca da IA.

const MAX_GROUNDING_CHARS = 2400

function bodyOf(entry, lang) {
  return entry?.[lang === 'en' ? 'en' : 'pt'] ?? entry?.pt ?? null
}

// Texto de apoio para o prompt e as fontes (nomes), dos capítulos do dia.
export function chapterGrounding(contextBook, chStart, chEnd, lang = 'pt') {
  const parts = []
  const sources = []
  for (let c = chStart; c <= (chEnd ?? chStart); c++) {
    const entry = contextBook?.[String(c)]
    const body = bodyOf(entry, lang)
    if (!body) continue
    const lines = [`Capítulo ${c}.`]
    if (body.contexto) lines.push(`Contexto: ${body.contexto}`)
    const r = body.leituras
    if (r?.comum) lines.push(`No que as tradições cristãs concordam: ${r.comum}`)
    if (r?.pergunta && Array.isArray(r.visoes) && r.visoes.length) {
      lines.push(`Ponto em que cristãos entendem de formas diferentes: ${r.pergunta} (${r.visoes.map(v => v.nome).filter(Boolean).join('; ')})`)
    }
    parts.push(lines.join(' '))
    for (const name of entry?.f?.[lang === 'en' ? 'en' : 'pt'] ?? entry?.f?.pt ?? []) {
      if (name && !sources.includes(name)) sources.push(name)
    }
  }
  let text = parts.join('\n')
  if (text.length > MAX_GROUNDING_CHARS) text = `${text.slice(0, MAX_GROUNDING_CHARS).replace(/\s+\S*$/, '')}…`
  return { text, sources }
}

import { normStrong } from '../../src/studies/strongNumber.js'

export { normStrong }

// As palavras do trecho que valem como "palavra do dia": primeiro as que
// têm explicação no nosso dicionário, depois as de conteúdo (verbo,
// substantivo, adjetivo — sem nomes próprios e sem as muito comuns), até
// `max` (no máximo `maxExplained` explicadas). Cada uma com o primeiro versículo em que aparece.
export function keyWordCandidates(originalBook, lexicon, chStart, chEnd, max = 70, maxExplained = 30) {
  const seen = new Map()
  for (let c = chStart; c <= (chEnd ?? chStart); c++) {
    const verses = originalBook?.[String(c)] ?? {}
    for (const v of Object.keys(verses).map(Number).sort((a, b) => a - b)) {
      for (const w of verses[String(v)] ?? []) {
        const strong = normStrong(w?.[2])
        if (!strong || seen.has(strong)) continue
        const e = lexicon?.[strong]
        if (!e) continue
        const kind = e[5] ?? 'f'
        const explained = !!e[6]
        if (!explained && (kind === 'f' || kind === 'p' || (e[3] ?? 0) > 800)) continue
        seen.set(strong, { strong, translit: e[1] ?? w[1], gloss: e[2] ?? '', chapter: c, verse: v, explained })
      }
    }
  }
  const all = [...seen.values()]
  // As explicadas não podem tomar a lista toda: a palavra mais ligada ao
  // tema pode ainda não ter explicação (ex.: merimnaō em Fp 4:6).
  const explained = all.filter(x => x.explained).slice(0, maxExplained)
  return [...explained, ...all.filter(x => !x.explained)].slice(0, max)
}

export function candidatesPromptList(candidates) {
  return candidates.map(c => `${c.strong} ${c.translit} — ${c.gloss} (${c.chapter}:${c.verse})`).join('\n')
}

// Confere a escolha da IA: o número tem de estar na lista de candidatas e
// a palavra, no versículo apontado (ou, se a IA errou o versículo, no
// primeiro em que aparece no trecho). Um capítulo fora do trecho do dia
// (chStart–chEnd) conta como versículo errado. Devolve a palavra como está
// no texto original, ou null.
export function verifyKeyWord(raw, originalBook, candidates, chStart = null, chEnd = null) {
  const strong = normStrong(raw?.keyWordStrong)
  const cand = strong ? candidates.find(c => c.strong === strong) : null
  if (!cand) return null
  const inVerse = (c, v) => (originalBook?.[String(c)]?.[String(v)] ?? []).find(w => normStrong(w?.[2]) === strong)
  let chapter = Number(raw?.keyWordChapter)
  let verse = Number(raw?.keyWordVerse)
  const inRange = c => chStart == null || (c >= chStart && c <= (chEnd ?? chStart))
  let word = Number.isInteger(chapter) && Number.isInteger(verse) && inRange(chapter) ? inVerse(chapter, verse) : null
  if (!word) { chapter = cand.chapter; verse = cand.verse; word = inVerse(chapter, verse) }
  if (!word) return null
  const why = String(raw?.keyWordWhy ?? '').trim()
  return { strong, chapter, verse, word: word[0], translit: word[1], why: why || null }
}
