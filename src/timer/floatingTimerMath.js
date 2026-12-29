// floatingTimerMath.js — qual relógio (Oração ou Reflexão) aparece na pílula
// flutuante, fora da tela dele. Andando, sempre; pausado, enquanto houver
// tempo feito e o passo não estiver concluído, para dar para retomar de
// qualquer tela (antes a pílula sumia ao pausar) — a não ser que a pessoa a
// tenha dispensado. `prayer`/`reflection`: { running, elapsed, done, dismissed }.

// Onde um relógio parado só atrapalharia: os próprios passos e as telas que
// tomam conta do momento.
const QUIET_TABS = new Set(['prayer', 'reflection', 'handsFree', 'blessing', 'routineComplete', 'admin', 'marketing'])

export function floatingTimerFor({ inPlan, activeTab, prayer, reflection }) {
  // Dentro do plano guiado quem flutua é o relógio do plano.
  if (inPlan) return null
  const clocks = [['prayer', prayer], ['reflection', reflection]].filter(([tab]) => tab !== activeTab)
  const running = clocks.find(([, c]) => c?.running)
  if (running) return { tab: running[0], running: true }
  if (QUIET_TABS.has(activeTab)) return null
  const paused = clocks.find(([, c]) => c && c.elapsed >= 1 && !c.done && !c.dismissed)
  return paused ? { tab: paused[0], running: false } : null
}
