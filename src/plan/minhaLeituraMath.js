// minhaLeituraMath.js — o cartão "Minha leitura" do Meu Plano (pedido dela,
// 2026-12-19): a meta, o ritmo e a leitura de hoje num lugar só, na ordem
// em que a conta acontece (meta → ritmo → hoje), cada linha com UMA ação e
// um nome só no app inteiro: "Mudar a meta", "Dias e pausas", "Mudar só
// hoje". Puro, sem I/O — testado em scripts/test-minha-leitura.mjs.
import { tr } from '../i18n/tr.js'
import { formatDailyMinutes, todayOverride, todayOnlyPause, pauseOn } from './readingGoalMath.js'

const tx = (lang, key, vars) => tr(lang, `planoTx.${key}`, vars)
// A partir de quantos minutos de diferença entre o trecho de hoje e a média o
// cartão explica que o tempo de cada dia varia.
export const TODAY_VARIES_MIN = 3
const weekdayIdx = date => (date.getDay() + 6) % 7

// Como está a leitura de HOJE:
//   'done'    — já foi feita;
//   'reflected' — um dia antigo, feito só da reflexão do fim de um livro
//     (até 2026-12-29): nada foi lido, então não se diz "Leitura feita";
//   'skipped' — "Hoje não vou ler" (pausa só de hoje);
//   'paused'  — hoje cai numa pausa da meta (férias);
//   'rest'    — hoje não é dia de leitura;
//   'changed' — a pessoa mudou o trecho só hoje;
//   'goal'    — o que a meta pede;  'plan' — sem meta, a leitura do plano.
export function todayReadingState({ goal = null, weeklyDays = null, dayEntry = null, from = new Date() }) {
  if (dayEntry?.reading) return dayEntry.bookReflection && !dayEntry.planRead?.length ? 'reflected' : 'done'
  if (goal && todayOnlyPause(goal, from)) return 'skipped'
  if (goal && pauseOn(goal.pauses, from)) return 'paused'
  if (weeklyDays && !weeklyDays[weekdayIdx(new Date(from))]) return 'rest'
  if (goal && todayOverride(goal, from)) return 'changed'
  return goal ? 'goal' : 'plan'
}

// As linhas do cartão: [{ key, label, value, sub, action: { id, label } | null }].
// Desde 2026-12-20 (pedido dela) a pessoa escolhe só o TEMPO de leitura por
// dia, e o app diz quando termina:
//   minutes — o tempo de leitura por dia;  finishLabel — "12 de março de 2029";
//   todayTitle/todayMinutes — o trecho de hoje;  state — todayReadingState(...).
// A única ação é 'goal' (Meu tempo de leitura — TempoLeituraScreen.jsx).
// `average` (planPace(...).average): a média de verdade dos trechos que
// faltam. O tempo escolhido é o MÁXIMO de cada dia — a leitura não corta
// capítulo e cada livro fecha num dia só dele, então quase todo dia fica
// abaixo (escolhe 30, a média dá 24). A linha mostra a média e o máximo
// (varredura 2026-12-26; antes dizia "30 min por dia, em média").
// `withGroup`: lendo com o grupo, a data é a do grupo e o que se muda são os
// dias da semana.
// `donePassage`: o que foi feito hoje na leitura; `started`: já leu parte do
// trecho de hoje (os minutos são só os que faltam).
export function minhaLeituraRows({ minutes = null, average = null, finishLabel = null, todayTitle = '', todayMinutes = null, state = 'plan', lang = 'pt', withGroup = false, donePassage = '', started = false }) {
  const rows = []
  // ── Tempo ──
  rows.push({
    key: 'time', label: tx(lang, 'mlTempo'),
    value: !(minutes > 0) ? tx(lang, 'mlNoPace')
      : average > 0 && average < minutes ? tx(lang, 'mlTimeValueMax', { min: formatDailyMinutes(average), max: formatDailyMinutes(minutes) })
      : tx(lang, 'mlTimeValue', { min: formatDailyMinutes(minutes) }),
    sub: !finishLabel ? '' : withGroup ? tr(lang, 'groupGoal.finishLine', { date: finishLabel }) : tx(lang, 'mlNoGoalEnds', { date: finishLabel }),
    action: { id: 'goal', label: withGroup ? tr(lang, 'groupGoal.changeDays') : tx(lang, 'mlChangeTime') },
  })
  // ── Hoje ──
  const passage = [todayTitle, todayMinutes ? formatDailyMinutes(todayMinutes) : null].filter(Boolean).join(' · ')
  // O tempo escolhido é uma MÉDIA (pedido dela, 2026-12-24): a leitura não
  // corta capítulo e cada livro termina num dia só dele, então o trecho de
  // hoje pode sair bem acima ou abaixo (o fim de Êxodo dá 23 min com 30 por
  // dia). Quando a diferença da média aparece (3 min ou mais), o cartão
  // explica — não quando o tempo é menor só porque ela já leu uma parte.
  const usual = average > 0 && average < minutes ? average : minutes
  const varies = (state === 'plan' || state === 'goal') && !started && usual > 0 && todayMinutes > 0 && Math.abs(todayMinutes - usual) >= TODAY_VARIES_MIN
  const today = {
    done: { value: [tx(lang, 'mlTodayDone'), todayMinutes ? formatDailyMinutes(todayMinutes) : null].filter(Boolean).join(' · '), sub: '' },
    reflected: { value: [donePassage, todayMinutes ? formatDailyMinutes(todayMinutes) : null].filter(Boolean).join(' · '), sub: '' },
    rest: { value: tx(lang, 'mlTodayRest'), sub: '' },
    plan: { value: passage, sub: tx(lang, 'mlTodayPlan') },
  }[state] ?? { value: passage, sub: '' }
  if (varies) today.sub = tx(lang, 'mlTodayVaries')
  rows.push({ key: 'today', label: tx(lang, 'mlHoje'), ...today, action: null })
  return rows.filter(r => r.value)
}
