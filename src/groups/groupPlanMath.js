// groupPlanMath.js — o plano de quem lê com o grupo (pedido dela,
// 2026-12-29: "quando a leitura é em grupo, se eu aumentar os dias da semana,
// só diminui o tempo de cada dia. Todo mundo começa e termina junto").
//
// A data final é a do grupo e não muda. Cada pessoa escolhe só em que dias
// da semana lê; o que falta para ela é repartido por esses dias até a data
// final — a MESMA conta de "O que ler em cada dia", no Desafio
// (groupDailyPlan) —, então o Hoje, o Meu Plano, a leitura e o mãos-livres
// mostram os mesmos capítulos do grupo. O tempo por dia sai da conta; o tempo
// que a pessoa tinha escolhido fica guardado para quando ela ler sozinha.
//
// Um dia pode passar de um livro para outro ("Rute 4, Jonas 1–2"): aí a
// leitura de hoje tem mais de um trecho.
//
// Puro, sem I/O — testado em scripts/test-plano-do-grupo.mjs.
import { groupDailyPlan, groupGoalBooks } from './groupGoalMath.js'
import { parseGoalDateKey, readingDaysUntil } from '../plan/readingGoalMath.js'
import { getChapterWords } from '../data/chapterWordCounts.js'
import { readingWpm } from '../plan/readingSpeed.js'

// "Livro:a-b", como os textos de hoje do plano por tema.
export const rangeKey = r => `${r.book}:${r.from}-${r.to}`

// O grupo só começa a ler no dia combinado: quem entrou antes segue no
// próprio plano até lá.
export function groupGoalWaits(goal, todayKey) {
  return !!goal?.startKey && goal.startKey > todayKey
}

// O plano da pessoa na leitura do grupo. `readSet`: o que o plano considera
// lido, sem o que foi lido hoje enquanto a leitura de hoje não terminou
// (planBaseSet, dayReadingMath.js) — é o que mantém a parte de hoje igual
// enquanto ela lê. `readingDone`: a leitura de hoje já terminou.
//
// Devolve null quando não há o que repartir (sem meta, antes do início,
// depois do fim ou com tudo lido); senão:
//   endKey    a data final do grupo;
//   daily     a conta inteira (groupDailyPlan);
//   ranges    os trechos da leitura de hoje — ou da próxima, se a de hoje já
//             terminou ou hoje não é dia de ler;
//   todayKeys os mesmos, como "Livro:a-b";
//   next      os trechos da leitura seguinte a esta;
//   cuts      { livro: Set(capítulos em que começa um dia novo) }.
export function groupPlanFor({ goal, readSet, weeklyDays, today = new Date(), readingDone = false }) {
  const books = groupGoalBooks(goal)
  if (books.length === 0) return null
  const chapterCounts = Object.fromEntries(books.map(b => [b, getChapterWords(b)?.length ?? 0]))
  const daily = groupDailyPlan({ goal, completedSet: readSet, chapterCounts, weeklyDays, today, todayClosed: readingDone })
  if (daily?.status !== 'running') return null
  const days = daily.days.filter(d => d.count > 0)
  if (days.length === 0) return null
  const cuts = {}
  for (const book of books) cuts[book] = new Set()
  for (const day of days) {
    const seen = new Set()
    for (const r of day.ranges) {
      if (seen.has(r.book)) continue
      seen.add(r.book)
      cuts[r.book].add(r.from)
    }
  }
  return { endKey: goal.endKey, daily, ranges: days[0].ranges, todayKeys: days[0].ranges.map(rangeKey), next: days[1]?.ranges ?? null, cuts }
}

// Os capítulos de uma lista de trechos: ["Rute:4", "Jonas:1", …].
export function rangesChapters(ranges) {
  return (ranges ?? []).flatMap(r => Array.from({ length: r.to - r.from + 1 }, (_, i) => `${r.book}:${r.from + i}`))
}

// O tempo de um dia de leitura para terminar `books` na data do grupo, lendo
// nos dias marcados. Mais dias na semana, menos tempo em cada dia. null sem
// nada para ler ou com a data já passada.
//   minutes   o tempo de um dia comum;
//   days      quantos dias de leitura restam;
//   chapters  quantos capítulos faltam.
// `readingDoneToday`: a leitura de hoje já foi feita, conta a partir de
// amanhã. Dias marcados que não caem mais até o fim: valem todos.
export function groupDayPace({ goal, weeklyDays, completedSet, books = null, today = new Date(), readingDoneToday = false }) {
  const end = parseGoalDateKey(goal?.endKey)
  const list = books ?? groupGoalBooks(goal)
  if (!end || list.length === 0) return null
  let words = 0
  let chapters = 0
  for (const book of list) {
    ;(getChapterWords(book) ?? []).forEach((w, i) => {
      if (completedSet?.has(`${book}:${i + 1}`)) return
      words += w
      chapters++
    })
  }
  if (chapters === 0) return null
  const start = parseGoalDateKey(goal.startKey)
  const from = new Date(today)
  from.setHours(0, 0, 0, 0)
  if (start && start > from) from.setTime(start.getTime())
  else if (readingDoneToday && from < end) from.setDate(from.getDate() + 1)
  if (from > end) return null
  const every = [true, true, true, true, true, true, true]
  const marked = Array.isArray(weeklyDays) && weeklyDays.some(Boolean) ? weeklyDays : every
  const left = readingDaysUntil(end, marked, from) || readingDaysUntil(end, every, from)
  // Menos capítulos que dias: alguns dias ficam sem parte.
  const days = Math.min(left, chapters)
  return { minutes: Math.max(1, Math.round(words / days / readingWpm())), days, chapters }
}
