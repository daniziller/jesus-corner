// Trechos já lidos quando um plano de leitura começa (pedido dela,
// 2026-12-20). O plano segue a sequência; se a pessoa começa um plano que
// passa por capítulos que ela já tinha marcado como lidos, o app pergunta o
// que fazer:
//   'skip'   — pular o que já está marcado: o plano vai direto ao próximo
//              capítulo ainda não lido (como sempre foi);
//   'reread' — ler mesmo assim: os capítulos CONTINUAM marcados como lidos
//              (progresso da Bíblia, selos e métricas não mudam), mas o
//              plano passa por eles de novo, em sequência;
//   'unmark' — desmarcar: os capítulos deixam de estar lidos.
//
// "Ler mesmo assim" é guardado como a lista `reread`: capítulos marcados
// que o plano ainda vai percorrer. O plano enxerga o que foi lido SEM eles
// (planSetOf); quando a pessoa conclui um deles no plano, ele sai da lista.
// Lista vazia = o plano enxerga exatamente o que está marcado.
//
// Puro: sem React, sem sessão. Capítulos como 'Livro:capítulo'.

export const ALREADY_READ_CHOICES = ['skip', 'reread', 'unmark']

export function normalizeReread(value) {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter(k => typeof k === 'string' && /^.+:\d+$/.test(k)))]
}

// O que o plano considera lido: o que está marcado, menos o que ele ainda
// vai reler. Sem nada a reler, devolve o MESMO conjunto (nada muda para
// quem nunca escolheu "ler mesmo assim").
export function planSetOf(completedSet, reread) {
  if (!reread || reread.length === 0) return completedSet
  let touched = false
  const next = new Set(completedSet)
  for (const k of reread) if (next.delete(k)) touched = true
  return touched ? next : completedSet
}

// Os capítulos destes livros que já estão marcados como lidos, na ordem.
export function alreadyReadInBooks(books, completedSet, chapterCounts) {
  const keys = []
  for (const book of books ?? []) {
    const n = chapterCounts[book] ?? 0
    for (let ch = 1; ch <= n; ch++) if (completedSet.has(`${book}:${ch}`)) keys.push(`${book}:${ch}`)
  }
  return keys
}

// Um plano inteiro já lido não tem "pular": não sobraria nada para ler.
export function alreadyReadOptions(alreadyRead, totalChapters) {
  if (alreadyRead.length === 0) return []
  return alreadyRead.length >= totalChapters ? ['reread', 'unmark'] : [...ALREADY_READ_CHOICES]
}

// O que a resposta muda: a nova lista `reread` e o que desmarcar. A lista
// é uma só para a pessoa (não por plano): a resposta só mexe nos capítulos
// do plano que começa; o que já estava para reler em outros livros fica.
export function applyAlreadyReadChoice(choice, alreadyRead, current = []) {
  const others = (current ?? []).filter(k => !alreadyRead.includes(k))
  if (choice === 'reread') return { reread: [...others, ...alreadyRead], unmark: [] }
  if (choice === 'unmark') return { reread: others, unmark: [...alreadyRead] }
  return { reread: others, unmark: [] }
}

// Capítulos concluídos (ou desmarcados) saem da lista. Devolve a MESMA
// lista quando nada sai, para quem chama saber que não precisa gravar.
export function rereadWithout(reread, keys) {
  if (!reread || reread.length === 0) return reread ?? []
  const gone = new Set(keys)
  const next = reread.filter(k => !gone.has(k))
  return next.length === reread.length ? reread : next
}
