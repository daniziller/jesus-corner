// prayerRequestFormat.js — formatação pura de tempo pros pedidos de oração
// (pacote handoff-oracao-pedidos): tempo desde uma data ("há 2 h"/"há 3
// dias"), usado no pedido e nos comentários (PD1/PD3) e em pedidosMath.
// Regra 4 do handoff: "até 24 h em horas, depois em dias, a partir de ~60
// dias em meses."
const MONTH_THRESHOLD_DAYS = 60

// "2 h" / "3 dias" / "8 meses" — tempo desde uma DATA (não um número
// pronto), pra "há {span}" (tempo desde a publicação de um pedido de
// outra pessoa). Nunca mostra "0 h": um pedido postado agora mesmo já
// mostra "1 h", como o resto do app faz em textos de "há pouco".
// `now` é opcional (padrão: agora) — só existe pra dar pra testar.
export function relativeTimeSpan(iso, lang, now = Date.now()) {
  const diffMs = Math.max(0, now - new Date(iso).getTime())
  const hours = Math.floor(diffMs / 3600000)
  if (hours < 24) return `${Math.max(1, hours)} h`
  const days = Math.floor(diffMs / 86400000)
  if (days < MONTH_THRESHOLD_DAYS) {
    return lang === 'en' ? `${days} day${days === 1 ? '' : 's'}` : `${days} dia${days === 1 ? '' : 's'}`
  }
  const months = Math.max(1, Math.round(days / 30))
  return lang === 'en' ? `${months} month${months === 1 ? '' : 's'}` : `${months} ${months === 1 ? 'mês' : 'meses'}`
}
