// trialRecapMath.js — o que a pessoa fez nos dias de Premium grátis, para a
// tela do fim do teste. Só o que aconteceu de verdade: orações e reflexões
// concluídas e capítulos lidos no plano (os minutos do dia são os planejados,
// por isso ficam de fora). Puro, testado em scripts/test-fim-do-teste.mjs.
import { dateKey } from '../utils/dateKey.js'
import { planReadOf } from '../plan/dayReadingMath.js'

// [{ key: 'prayers' | 'chapters' | 'reflections', n }], sem os zerados.
export function trialRecap(dailyRoutine, trial) {
  const start = Date.parse(trial?.started_at ?? ''), end = Date.parse(trial?.ends_at ?? '')
  if (!Number.isFinite(start) || !Number.isFinite(end)) return []
  const from = dateKey(new Date(start)), to = dateKey(new Date(end))
  const days = Object.entries(dailyRoutine ?? {}).filter(([day]) => day >= from && day <= to).map(([, entry]) => entry)
  return [
    { key: 'prayers', n: days.filter(d => d?.prayer).length },
    { key: 'chapters', n: new Set(days.flatMap(planReadOf)).size },
    { key: 'reflections', n: days.filter(d => d?.reflection).length },
  ].filter(x => x.n > 0)
}
