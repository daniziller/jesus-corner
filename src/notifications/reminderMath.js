// O lembrete de leitura acompanha os dias do plano — só para quem não
// escolheu outros dias para ele. Puro, testado em
// scripts/test-lembrete-acompanha-plano.mjs.
import { reminderDaysFrom } from '../tutorial/tutorialMath.js'

// Os dias novos do lembrete quando os dias de leitura mudam de `before`
// para `after` (sete booleanos, segunda = 0), ou null se ele fica como
// está: a pessoa personalizou os dias, ou nada mudou.
export function reminderDaysAfterPlanChange(reminderDays, before, after) {
  if (!Array.isArray(reminderDays) || !Array.isArray(before) || !Array.isArray(after)) return null
  const same = (a, b) => a.length === b.length && a.every(d => b.includes(d))
  const next = reminderDaysFrom(after)
  if (!same(reminderDays, reminderDaysFrom(before)) || same(reminderDays, next)) return null
  return next
}
