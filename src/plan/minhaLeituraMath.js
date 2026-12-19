// minhaLeituraMath.js — o cartão "Minha leitura" do Meu Plano (pedido dela,
// 2026-12-19): a meta, o ritmo e a leitura de hoje num lugar só, na ordem
// em que a conta acontece (meta → ritmo → hoje), cada linha com UMA ação e
// um nome só no app inteiro: "Mudar a meta", "Dias e pausas", "Mudar só
// hoje". Puro, sem I/O — testado em scripts/test-minha-leitura.mjs.
import { tr } from '../i18n/tr.js'
import { formatDailyMinutes, formatGoalDate, daysPerWeekText, todayOverride, todayOnlyPause, pauseOn, parseGoalDateKey, normalizePauses, goalDateKey } from './readingGoalMath.js'

const tx = (lang, key, vars) => tr(lang, `planoTx.${key}`, vars)
const weekdayIdx = date => (date.getDay() + 6) % 7

// Como está a leitura de HOJE:
//   'done'    — já foi feita;
//   'skipped' — "Hoje não vou ler" (pausa só de hoje);
//   'paused'  — hoje cai numa pausa da meta (férias);
//   'rest'    — hoje não é dia de leitura;
//   'changed' — a pessoa mudou o trecho só hoje;
//   'goal'    — o que a meta pede;  'plan' — sem meta, a leitura do plano.
export function todayReadingState({ goal = null, weeklyDays = null, dayEntry = null, from = new Date() }) {
  if (dayEntry?.reading) return 'done'
  if (goal && todayOnlyPause(goal, from)) return 'skipped'
  if (goal && pauseOn(goal.pauses, from)) return 'paused'
  if (weeklyDays && !weeklyDays[weekdayIdx(new Date(from))]) return 'rest'
  if (goal && todayOverride(goal, from)) return 'changed'
  return goal ? 'goal' : 'plan'
}

// As linhas do cartão: [{ key, label, value, sub, action: { id, label } | null }].
//   goal — a meta que ainda vale (ou null);  statusText — "Você está em dia…";
//   pace — planPace(...) (ou null);  finishLabel — "março de 2029" sem meta;
//   weeklyDays — os dias de leitura;  todayTitle/todayMinutes — o trecho de
//   hoje;  state — todayReadingState(...);  canAdjust — sem meta, o ritmo
//   muda no Ajustar plano (Premium);  books — plano em "minha ordem".
// As ações: 'goal' (Minha meta de leitura), 'goalDays' (a mesma tela, nos
// dias e pausas), 'adjust' (Ajustar plano), 'todayTime' (a folha de hoje).
export function minhaLeituraRows({ goal = null, statusText = '', pace = null, finishLabel = null, weeklyDays = null, todayTitle = '', todayMinutes = null, state = 'plan', canAdjust = false, books = null, lang = 'pt', from = new Date() }) {
  const rows = []
  // ── Meta ──
  if (goal) {
    rows.push({
      key: 'goal', label: tx(lang, 'mlMeta'),
      value: tx(lang, books ? 'freeGoalTitleBooks' : 'freeGoalTitle', { date: formatGoalDate(parseGoalDateKey(goal.endKey), lang) }),
      sub: statusText,
      action: { id: 'goal', label: tx(lang, 'mlChangeGoal') },
    })
  } else {
    rows.push({
      key: 'goal', label: tx(lang, 'mlMeta'),
      value: tx(lang, 'mlNoGoalValue'),
      sub: finishLabel ? tx(lang, 'mlNoGoalEnds', { date: finishLabel }) : '',
      action: { id: 'goal', label: tx(lang, 'mlChooseGoal') },
    })
  }
  // ── Ritmo ──
  const daysCount = weeklyDays ? weeklyDays.filter(Boolean).length : 0
  const pauses = goal ? normalizePauses(goal.pauses, from).filter(p => !(p.startKey === goalDateKey(from) && p.endKey === goalDateKey(from))) : []
  const paceSub = [
    weeklyDays ? daysPerWeekText(daysCount, lang) : null,
    goal ? (pauses.length ? tx(lang, pauses.length === 1 ? 'freePausesOne' : 'freePausesMany', { n: pauses.length }) : tx(lang, 'mlNoPauses')) : null,
  ].filter(Boolean).join(' · ')
  rows.push({
    key: 'pace', label: tx(lang, 'mlRitmo'),
    value: pace ? tx(lang, 'mlPace', { min: formatDailyMinutes(pace.average) }) : tx(lang, 'mlNoPace'),
    sub: paceSub,
    action: goal ? { id: 'goalDays', label: tx(lang, 'mlDaysPauses') } : canAdjust ? { id: 'adjust', label: tx(lang, 'mlAdjust') } : null,
  })
  // ── Hoje ──
  const passage = [todayTitle, todayMinutes ? formatDailyMinutes(todayMinutes) : null].filter(Boolean).join(' · ')
  const paused = goal ? pauseOn(goal.pauses, from) : null
  const today = {
    done: { value: [tx(lang, 'mlTodayDone'), todayMinutes ? formatDailyMinutes(todayMinutes) : null].filter(Boolean).join(' · '), sub: '' },
    skipped: { value: tx(lang, 'mlTodaySkipped'), sub: tx(lang, 'mlTodaySkippedSub') },
    paused: { value: tx(lang, 'mlTodayPaused'), sub: paused ? tx(lang, 'mlTodayPausedSub', { date: formatGoalDate(parseGoalDateKey(paused.endKey), lang) }) : '' },
    rest: { value: tx(lang, 'mlTodayRest'), sub: '' },
    changed: { value: passage, sub: tx(lang, 'mlTodayChanged') },
    goal: { value: passage, sub: tx(lang, 'mlTodayGoal') },
    plan: { value: passage, sub: tx(lang, 'mlTodayPlan') },
  }[state] ?? { value: passage, sub: '' }
  rows.push({
    key: 'today', label: tx(lang, 'mlHoje'), ...today,
    // Mudar só hoje vale com meta e com leitura por fazer (ou pulada).
    action: goal && ['goal', 'changed', 'skipped'].includes(state) ? { id: 'todayTime', label: tx(lang, 'mlChangeToday') } : null,
  })
  return rows.filter(r => r.value)
}
