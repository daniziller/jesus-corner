// planEndMath.js — o fim do plano de leitura (varredura de 2026-12-29): com
// tudo lido, o plano para de pedir leitura. O dia continua valendo com os
// outros passos (oração, estudo, reflexão), e as telas dizem que o plano
// terminou e oferecem escolher o que ler agora (PlanoTerminado.jsx).
//
// Puro, sem I/O — testado em scripts/test-varredura-29-plano.mjs.

// Só o plano da Bíblia (em qualquer ordem, ou com o grupo) e o cronológico
// têm fim aqui: um estudo que termina já devolve a pessoa ao plano dela.
const ENDS = ['fixed', 'chrono']
const hasEnd = ({ planKind, hasNoPlan }) => !hasNoPlan && ENDS.includes(planKind)

// O que o cartão do fim diz:
//   'plan'       — a pessoa leu tudo o que o plano tinha;
//   'groupDone'  — leu tudo o que o grupo ia ler;
//   'groupEnded' — a data do desafio passou e ainda faltam capítulos: a
//                  leitura segue, e ela pode voltar ao próprio plano;
//   null         — o plano continua.
// `groupGoal`: a meta do grupo com quem a pessoa lê (null = lê sozinha).
export function planEndKind({ planKind, hasNoPlan = false, finished = false, groupGoal = null, todayKey }) {
  if (!hasEnd({ planKind, hasNoPlan })) return null
  if (finished) return groupGoal ? 'groupDone' : 'plan'
  return groupGoal?.endKey && groupGoal.endKey < todayKey ? 'groupEnded' : null
}

// A partir de quando não há mais leitura no plano:
//   'today'    — tudo lido antes de hoje: hoje já não tem leitura;
//   'tomorrow' — a última leitura é a de hoje (feita ou por fazer);
//   null       — ainda há leitura depois de hoje.
// `left`: quantas leituras faltam, contando a de hoje enquanto não foi feita.
export function readingOverFrom({ planKind, hasNoPlan = false, finished = false, left = null, readingDoneToday = false, readingDayToday = true }) {
  if (!hasEnd({ planKind, hasNoPlan })) return null
  if (finished) return readingDoneToday ? 'tomorrow' : 'today'
  return left === 1 && !readingDoneToday && readingDayToday ? 'tomorrow' : null
}

// Os passos ligados que ainda valem num dia: sem a leitura quando ela acabou.
export function modulesFor(modules, over, day = 'today') {
  const ended = over === 'today' || (over === 'tomorrow' && day === 'tomorrow')
  return ended ? (modules ?? []).filter(k => k !== 'reading') : modules
}
