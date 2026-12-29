// Parte pura de sessionDurationStore.js (sem import de I/O) — separada só
// pra poder ser testada com `node` puro, sem sessão Supabase (ver
// scripts/test-session-duration.mjs). sessionDurationStore.js reexporta
// tudo daqui.
function sumBy(rows, keyFn) {
  const totals = {}
  for (const r of rows) {
    const k = keyFn(r)
    totals[k] = (totals[k] ?? 0) + r.segundos
  }
  return totals
}

// Filtro comum de sinceDate/untilDate (pedido dela, 2026-09-12: "filtro
// de data de início e fim") sobre a coluna `data` (YYYY-MM-DD) — usado por
// totalsByStep/totalsByDay abaixo. untilDate null = sem teto (vai até
// agora), mesmo comportamento de sempre.
function filterByRange(rows, sinceDate, untilDate) {
  if (!sinceDate && !untilDate) return rows
  return rows.filter(r => (!sinceDate || r.data >= sinceDate) && (!untilDate || r.data <= untilDate))
}

// O tempo de estudo não tem linha em session_seconds: fica no dia
// (daily_routine[dia].studySeconds, somado visita a visita). Aqui ele vira
// linhas como as outras, para a semana, o mês e as Métricas somarem o mesmo
// que o Dia concluído. O registro nunca grava estudo, então não conta duas
// vezes.
export function withStudyRows(rows, dailyRoutine) {
  const study = Object.entries(dailyRoutine ?? {})
    .filter(([, day]) => day?.studySeconds > 0)
    .map(([data, day]) => ({ data, passo: 'study', segundos: day.studySeconds }))
  return [...(rows ?? []), ...study]
}

// Os minutos do total, do jeito que as partes aparecem: a soma dos minutos
// já arredondados de cada passo. Arredondar os segundos somados dava um
// total 1 minuto diferente do que a pessoa soma na tela.
export function shownMinutes(stepSeconds) {
  return ['prayer', 'reading', 'study', 'reflection'].reduce((sum, k) => sum + Math.round(Math.max(0, stepSeconds?.[k] ?? 0) / 60), 0)
}

// { prayer, reading, study, reflection } em segundos, dentro do período
// (todas as linhas se `sinceDate`/`untilDate` forem null) — base do bloco
// escuro "Tempo com Deus" de 30b e do cartão "Tempo em cada passo" de 31a.
// `study` só vem de withStudyRows.
export function totalsByStep(rows, sinceDate = null, untilDate = null) {
  const filtered = filterByRange(rows, sinceDate, untilDate)
  const byPasso = sumBy(filtered, r => r.passo)
  return { prayer: byPasso.prayer ?? 0, reading: byPasso.reading ?? 0, study: byPasso.study ?? 0, reflection: byPasso.reflection ?? 0 }
}

// Segundos por dia (chave YYYY-MM-DD) somando os passos — usado pra achar
// "dia mais longo" (31a) e pra decidir se um dia contou pra "esta semana".
export function totalsByDay(rows, sinceDate = null, untilDate = null) {
  return sumBy(filterByRange(rows, sinceDate, untilDate), r => r.data)
}

// { prayer, reading, study, reflection } de UM dia só (dayKeyStr, formato
// YYYY-MM-DD) — usado pela Home (34a) pra "rotina cumprida" ("{capítulo}
// lido · {N} min", a linha dos tempos REAIS daquele dia, diferente dos
// minutos CONFIGURADOS que os tiles mostram antes de a rotina ser feita).
export function totalsForDay(rows, dayKeyStr) {
  return totalsByStep(rows.filter(r => r.data === dayKeyStr))
}

// Sessão média em segundos — só conta dias com pelo menos uma sessão, não
// divide pelos dias do período inteiro (um período de 30 dias com 10 dias
// de leitura tem "sessão média" sobre esses 10, não sobre 30).
export function averageSessionSeconds(rows, sinceDate = null, untilDate = null) {
  const byDay = totalsByDay(rows, sinceDate, untilDate)
  const days = Object.values(byDay)
  if (days.length === 0) return 0
  return Math.round(days.reduce((s, v) => s + v, 0) / days.length)
}
