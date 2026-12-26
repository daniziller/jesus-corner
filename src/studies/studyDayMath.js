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
