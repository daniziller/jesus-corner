// studyDayMath.js — parte pura da ligação do dia de estudo com a leitura:
// os capítulos lidos num dia de estudo contam como lidos (progresso,
// selos de livro, conquistas, resumos). Testes em
// scripts/test-estudo-no-dia.mjs.
import { VERSES_PER_CHAPTER } from '../data/versiculosPorCapitulo.js'

// "Livro:capítulo" de cada capítulo do trecho do dia. Livro desconhecido,
// capítulo fora do livro ou trecho estranho (mais de 30 capítulos) → nada.
export function studyDayChapterKeys(day) {
  const book = day?.book
  const start = Number(day?.chStart)
  const end = Number(day?.chEnd ?? day?.chStart)
  const total = VERSES_PER_CHAPTER[book]?.length ?? 0
  if (!book || !total || !Number.isInteger(start) || !Number.isInteger(end)) return []
  if (start < 1 || end < start || end > total || end - start > 30) return []
  return Array.from({ length: end - start + 1 }, (_, i) => `${book}:${start + i}`)
}

// Depois de concluir o dia do estudo, no modo guiado: o próximo passo de
// hoje ainda não feito, a partir do estudo. `done`: o registro de hoje
// (passo → feito). Devolve o índice em `steps`, ou -1 (acabou o dia).
export function nextGuidedIdxAfterStudy(steps, idx, done) {
  for (let i = idx + 1; i < (steps ?? []).length; i++) {
    if (steps[i] !== 'study' && !done?.[steps[i]]) return i
  }
  return -1
}

// "Entender o trecho" no dia do estudo: o contexto do primeiro capítulo
// do dia que tem estudo, a pergunta das formas de entender (do primeiro
// capítulo que tiver uma) e os comentários clássicos usados. Sem estudo
// para nenhum capítulo do dia → null. `fns` recebe studyFor e
// chaptersWithStudy (chapterStudyMath.js), para continuar puro e testável.
export function studyDayUnderstanding(bookData, chStart, chEnd, lang, { studyFor, chaptersWithStudy }) {
  if (!bookData) return null
  const chapters = chaptersWithStudy(bookData, chStart, chEnd ?? chStart)
  if (!chapters.length) return null
  const studies = chapters.map(c => studyFor(bookData, c, lang)).filter(Boolean)
  if (!studies.length) return null
  const withReadings = studies.find(st => st.leituras?.pergunta && st.leituras?.visoes?.length)
  const sources = []
  for (const st of studies) for (const name of st.sources ?? []) if (!sources.includes(name)) sources.push(name)
  return {
    context: studies[0].contexto ?? null,
    readingsQuestion: withReadings?.leituras.pergunta ?? null,
    readingsCount: withReadings?.leituras.visoes.length ?? 0,
    sources,
  }
}

// Editar a resposta de um dia já concluído. Quem respondeu depois não pulou
// mais a pergunta; apagar tudo volta a ser um dia sem resposta.
export function answerPatch(answer) {
  const text = String(answer ?? '').trim()
  return { answer: text || null, skippedQuestion: !text }
}

// A síntese guardada no estudo ({ body, highlightDayIndex, highlightQuote }),
// ou null. A frase em destaque é da pessoa: se ela mudou a resposta daquele
// dia depois, a frase antiga não aparece mais, só o texto.
export function storedSynthesis(study) {
  const saved = study?.synthesis
  if (!saved?.body) return null
  const quote = saved.highlightQuote && String(study.sessions?.[saved.highlightDayIndex]?.answer ?? '').includes(saved.highlightQuote)
  return { body: saved.body, highlightDayIndex: quote ? saved.highlightDayIndex : null, highlightQuote: quote ? saved.highlightQuote : null }
}

// Guarda a síntese no estudo. Se ele recomeçou ("Fazer de novo") enquanto
// ela era escrita, já é outra volta: a síntese antiga fica de fora.
export function withSynthesis(study, synthesis, lang, at = new Date().toISOString()) {
  const sessions = study?.sessions ?? []
  if (!synthesis?.body || !sessions.length || !sessions.every(s => s.completedAt)) return study
  return { ...study, synthesis: { ...synthesis, lang, at } }
}

// A palavra do dia como aparece no cartão: o verbete do NOSSO dicionário
// (lema, transliteração, sentido, explicação, quantas vezes aparece) e a
// frase da IA sobre o porquê. Sem o verbete ainda (dicionário carregando),
// mostra a palavra como está no texto.
export function keyWordView(keyWord, lexicon) {
  if (!keyWord?.strong) return null
  const e = lexicon?.[keyWord.strong]
  return {
    lemma: e?.[0] ?? keyWord.word,
    translit: e?.[1] ?? keyWord.translit,
    gloss: e?.[2] ?? null,
    explanation: e?.[6] ?? null,
    count: e?.[3] ?? 0,
    why: keyWord.why ?? null,
  }
}
