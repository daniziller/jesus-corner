// passosDoDiaMath.js — quais são os passos de hoje para esta pessoa e o que
// vem depois da leitura. Puro, sem I/O — testado em
// scripts/test-rotina-do-dia.mjs.

// Os passos de hoje. No grátis o plano do dia é a leitura (as telas dele só
// mostram ela): a Oração guiada é do Premium e nunca entra, senão terminar a
// Reflexão abria a tela de assinar. A Reflexão livre conta quando foi a
// pessoa que abriu (`reflectionOpen`) ou já fez.
// `scheduled`: os passos ligados e marcados para hoje, na ordem.
export function dayStepsFor({ scheduled, hasPremium, todayRoutine = null, reflectionOpen = false }) {
  if (hasPremium) return scheduled
  const steps = scheduled.filter(k => k === 'reading')
  return reflectionOpen || todayRoutine?.reflection ? [...steps, 'reflection'] : steps
}

// Os dois botões de "Antes de refletir", quando a leitura acaba. Cada um é um
// passo ('reflection', 'study', 'prayer'), 'finish' (Dia concluído) ou 'home'.
//   • o botão principal é o próximo passo de hoje por fazer (o que vem depois
//     da leitura primeiro); sem nenhum, terminar o dia;
//   • o segundo é sempre uma saída que não obriga a escrever nada — ou, se a
//     Reflexão não é de hoje, o convite para ela.
// Leu outro texto e a leitura de hoje segue por fazer: a saída é o Hoje.
export function afterReadingPath({ steps, todayRoutine, hasPremium = true }) {
  const done = todayRoutine ?? {}
  const reflectionFree = !done.reflection
  if (!done.reading) return reflectionFree ? { primary: 'reflection', secondary: 'home' } : { primary: 'home', secondary: null }
  const left = (steps ?? []).filter(k => k !== 'reading' && !done[k])
  const next = left.find(k => k === 'study' || k === 'reflection') ?? left[0] ?? null
  if (next === 'study' || next === 'reflection') return { primary: next, secondary: 'home' }
  if (!hasPremium && reflectionFree) return { primary: 'reflection', secondary: 'finish' }
  return { primary: next ?? 'finish', secondary: reflectionFree ? 'reflection' : next ? 'home' : null }
}

// "Voltar à leitura" a partir de "Antes de refletir": a volta não empilha —
// saem do histórico o resumo e a própria leitura, e o Voltar dela leva para
// onde a pessoa estava antes de começar a ler.
export function historyBackToReading(history, readingTab) {
  const next = [...history]
  if (next[next.length - 1] === 'readingSummary') next.pop()
  if (next[next.length - 1] === readingTab) next.pop()
  return next
}
