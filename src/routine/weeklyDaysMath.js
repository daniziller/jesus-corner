// Parte pura de weeklyDaysStore.js (sem import de I/O) — separada só pra
// poder ser testada com `node` puro, sem precisar de sessão Supabase (ver
// scripts/test-weekly-days.mjs). weeklyDaysStore.js reexporta tudo daqui.
export const DAY_KEYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export const WEEKLY_DAYS_PRESETS = {
  threeDays: [true, false, true, false, true, false, false], // Seg/Qua/Sex
  fourDays: [true, false, true, false, true, false, true], // Seg/Qua/Sex/Dom (padrão do exemplo do ADENDO)
  weekdays: [true, true, true, true, true, false, false],
  everyDay: [true, true, true, true, true, true, true],
}

export function countTrue(days) {
  return days.filter(Boolean).length
}

// Abreviação de 3 letras (Seg/Ter/Qua…) e nome cheio — usados no grid "Esta
// semana" de HomeDashboard.jsx (30a), que agora mostra só os dias marcados
// em vez de sempre 7, então precisa do nome de cada um, não só uma letra
// ambígua.
export const WEEKDAY_ABBR3 = {
  pt: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
}
export const WEEKDAY_FULL = {
  pt: ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'],
  en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
}

// "Seg, qua e sex" (35j: "Seg, qua e sex voltam a ser leitura contínua") —
// lista de dias como FRASE, não como rótulo compacto. Diferente do simples
// `abbr.filter(...).join(', ')` usado em rótulos curtos como "ter, qui,
// sáb" (35c/35i, ver readingSummary/dayBlockLabel) — que nunca capitaliza
// e nunca usa "e", porque ali é só uma etiqueta, não o sujeito de uma
// frase. Em português, só a 1ª abreviação mantém a maiúscula (o resto é
// substantivo comum no meio da frase); em inglês as abreviações de dia
// ficam sempre capitalizadas, então não abaixa o caso.
export function naturalDayListSentence(days, abbr, lang) {
  const picked = abbr.filter((_, i) => days[i])
  if (picked.length === 0) return ''
  const items = lang === 'en' ? picked : picked.map((d, i) => (i === 0 ? d : d.toLowerCase()))
  if (items.length === 1) return items[0]
  const conj = lang === 'en' ? 'and' : 'e'
  return `${items.slice(0, -1).join(', ')} ${conj} ${items[items.length - 1]}`
}

// "Ritmo da semana" (5a/26d) — só escolhe QUANTOS dias (3 a 7), não QUAIS;
// vira um array de 7 booleanos usando os presets de cima quando existe um
// exato (3/4/5/7), ou o padrão "de segunda pra cá, sem domingo" pra 6 (o
// único descanso natural de 1 dia). O quadro 27a (Bloco 8) troca isso por
// escolha dia a dia; até lá, este é um ponto de partida sensato, nunca
// inventado à toa.
export function daysArrayForCount(n) {
  if (n === 3) return WEEKLY_DAYS_PRESETS.threeDays
  if (n === 4) return WEEKLY_DAYS_PRESETS.fourDays
  if (n === 5) return WEEKLY_DAYS_PRESETS.weekdays
  if (n === 7) return WEEKLY_DAYS_PRESETS.everyDay
  return [true, true, true, true, true, true, false] // 6 — descansa domingo
}

// Dias da meta semanal (weekly_days / weekly_goal_days) a partir dos dias
// de cada passo escolhidos em "Ajustar plano" (decisão de 2026-12-09): a
// meta é o número de dias de LEITURA escolhidos (1 a 7); quem desligou a
// leitura e só faz estudo tem a meta pelos dias de estudo. Antes, mudar os
// dias no Ajustar só gravava os dias de cada passo e a meta antiga ficava
// para trás — Hoje, resumos e o e-mail de domingo usavam outra meta.
// `stepDays` já resolvido (resolveStepDays); `fallback` são os weekly_days
// atuais, usados quando o passo não tem nenhum dia marcado.
export function goalWeekDays(stepDays, routineModules, fallback) {
  const modules = Array.isArray(routineModules) ? routineModules : []
  const step = modules.includes('reading') || !modules.includes('study') ? 'reading' : 'study'
  const days = stepDays?.[step]
  if (Array.isArray(days) && days.length === 7 && days.some(Boolean)) return days.map(Boolean)
  return fallback
}

export function sameWeekDays(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === 7 && b.length === 7 && a.every((v, i) => !!v === !!b[i])
}
