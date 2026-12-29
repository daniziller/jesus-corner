// groupReadingChoiceMath.js — com que grupo a pessoa lê, e com qual ela vai
// ler depois. Puro — testado em scripts/test-varredura-29-comunidade.mjs.
//
// O que fica gravado (user_data.group_reading):
//   { groupId, saved, rereadAdded, goalStamp }  lendo com o grupo;
//   { groupId, waiting: true }                  esperando o grupo começar;
//   os dois podem ter `next: { groupId }`: o desafio que ela já aceitou e
//   que ainda não começou. Um app antigo ignora o campo e segue no grupo
//   atual, então o valor continua servindo para ele.
import { groupGoalBooks, chaptersIn, chaptersReadIn } from './groupGoalMath.js'

// O desafio já passou da data final (o último dia ainda vale).
export function goalOver(goal, todayKey) {
  return !!goal?.endKey && goal.endKey < todayKey
}

// Os desafios em que ainda dá para entrar.
export function openGoals(goals, todayKey) {
  return (goals ?? []).filter(g => !goalOver(g, todayKey))
}

// A pessoa já leu tudo o que o desafio pede?
export function goalAllRead(goal, keys, chapterCounts) {
  if (!goal || !keys) return false
  const books = groupGoalBooks(goal)
  const total = chaptersIn(books, chapterCounts)
  return total > 0 && chaptersReadIn(books, keys, chapterCounts) >= total
}

// Participa deste grupo: é a leitura dela agora, ou a próxima.
export function takesPart(groupReading, groupId) {
  return !!groupId && (groupReading?.groupId === groupId || groupReading?.next?.groupId === groupId)
}

// Guarda o próximo desafio sem mexer na leitura de agora.
export function withNextGroup(groupReading, groupId) {
  return { ...groupReading, next: { groupId } }
}
export function withoutNextGroup(groupReading) {
  if (!groupReading) return null
  const { next: _next, ...rest } = groupReading
  return rest
}

// O que fica gravado quando a leitura de agora acaba: se havia um próximo
// desafio aceito, ela passa a esperar por ele; senão, nada.
export function afterLeaving(groupReading) {
  const id = groupReading?.next?.groupId
  return typeof id === 'string' && id ? { groupId: id, waiting: true } : null
}

// O que fazer hoje com o próximo desafio:
//   { kind: 'start', goal } ele começou: vira a leitura do plano;
//   { kind: 'leave' }       o de agora acabou antes: volta ao próprio plano e espera;
//   { kind: 'drop' }        o próximo não existe mais, ou já acabou;
//   null                    nada muda.
// Sem achar nem o de agora na lista, a lista pode ter vindo incompleta:
// não descarta nada.
export function nextGroupStep({ groupReading, goals, todayKey }) {
  const nextId = groupReading?.next?.groupId
  if (!nextId) return null
  const find = id => (goals ?? []).find(g => g.groupId === id) ?? null
  const goal = find(nextId)
  const current = find(groupReading.groupId)
  if (!goal) return current ? { kind: 'drop' } : null
  if (goalOver(goal, todayKey)) return { kind: 'drop' }
  if (goal.startKey <= todayKey) return { kind: 'start', goal }
  return goalOver(current, todayKey) ? { kind: 'leave' } : null
}
