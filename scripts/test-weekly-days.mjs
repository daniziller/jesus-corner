// Bloco 2 do redesign — testa a parte pura de src/routine/weeklyDaysMath.js
// (getWeeklyDays/setWeeklyDays, em weeklyDaysStore.js, fazem I/O de rede —
// verificados manualmente em modo convidado no navegador, não aqui).
// Roda com: node scripts/test-weekly-days.mjs
import { DAY_KEYS, WEEKLY_DAYS_PRESETS, countTrue, goalWeekDays, sameWeekDays } from '../src/routine/weeklyDaysMath.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) {
    console.error(`FALHOU: ${label} — esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}`)
    failures++
  } else {
    console.log(`OK: ${label} = ${JSON.stringify(actual)}`)
  }
}

check('DAY_KEYS tem 7 dias, começando em Mon', DAY_KEYS, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
check('countTrue([])', countTrue([false, false, false, false, false, false, false]), 0)
check('countTrue(todos)', countTrue([true, true, true, true, true, true, true]), 7)

for (const [name, preset] of Object.entries(WEEKLY_DAYS_PRESETS)) {
  if (preset.length !== 7) { console.error(`FALHOU: preset ${name} não tem 7 posições`); failures++ }
}
check('preset threeDays == 3 dias', countTrue(WEEKLY_DAYS_PRESETS.threeDays), 3)
check('preset fourDays == 4 dias', countTrue(WEEKLY_DAYS_PRESETS.fourDays), 4)
check('preset weekdays == 5 dias', countTrue(WEEKLY_DAYS_PRESETS.weekdays), 5)
check('preset everyDay == 7 dias', countTrue(WEEKLY_DAYS_PRESETS.everyDay), 7)
// Persona do ADENDO: "4 dias marcados por semana (seg, qua, sex, dom)".
check('preset fourDays bate com a persona (seg/qua/sex/dom)', WEEKLY_DAYS_PRESETS.fourDays, [true, false, true, false, true, false, true])

// Meta semanal a partir dos dias do Ajustar (goalWeekDays).
const seg_qua = [true, false, true, false, false, false, false]
const ter_qui = [false, true, false, true, false, false, false]
const vazio = [false, false, false, false, false, false, false]
const atual = [true, true, true, true, true, false, false]
check('meta segue os dias de leitura', goalWeekDays({ reading: seg_qua, study: ter_qui }, ['prayer', 'reading'], atual), seg_qua)
check('meta de 1 dia vale', countTrue(goalWeekDays({ reading: [false, false, false, false, false, false, true] }, ['reading'], atual)), 1)
check('só estudo: meta pelos dias de estudo', goalWeekDays({ reading: seg_qua, study: ter_qui }, ['prayer', 'study'], atual), ter_qui)
check('nem leitura nem estudo: usa leitura', goalWeekDays({ reading: seg_qua, study: ter_qui }, ['prayer'], atual), seg_qua)
check('passo sem nenhum dia: mantém a meta atual', goalWeekDays({ reading: vazio }, ['reading'], atual), atual)
check('sameWeekDays compara posição a posição', [sameWeekDays(seg_qua, [...seg_qua]), sameWeekDays(seg_qua, ter_qui)], [true, false])

if (failures > 0) {
  console.error(`\n${failures} verificação(ões) falharam.`)
  process.exit(1)
}
console.log('\nTodos os testes de weeklyDaysStore (parte pura) passaram.')
