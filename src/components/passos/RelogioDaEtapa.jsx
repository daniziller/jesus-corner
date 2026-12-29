// RelogioDaEtapa.jsx — o relógio da etapa da oração ACTS, onde quer que
// ele apareça (o cartão preto, a folha dos pedidos da Súplica, o pedido
// aberto). Pedido dela (2026-12-29: "os cronômetros precisam conversar"):
// é o MESMO relógio do cabeçalho, então tocar nele pausa e retoma a
// oração inteira (`clock.onToggle`), e pausado mostra o ▶ — antes era só
// um número, e quem tocava nele não via nada acontecer.
// `clock` vem de PrayerScreen (passosMath.js/stageClock + aria + running
// + onToggle). Sem `onToggle`, só mostra.
import AppIcon from '../../icons/AppIcon'

export default function RelogioDaEtapa({ clock, ariaLabel, style, timeStyle, overtimeStyle }) {
  const paused = clock.running === false
  const content = (
    <>
      {clock.onToggle && paused && <AppIcon name="Play" size={11} strokeWidth={2.6} color="#fff" fill="#fff" style={{ marginRight: 6, flexShrink: 0 }} />}
      <span style={{ ...timeStyle, ...(clock.overtime ? overtimeStyle : null), opacity: paused ? 0.6 : 1 }} aria-hidden="true">{clock.text}</span>
    </>
  )
  if (!clock.onToggle) {
    return <span style={style} role="img" aria-label={ariaLabel}>{content}</span>
  }
  return (
    <button type="button" className="passo-alvo" style={{ ...style, border: 'none', cursor: 'pointer', font: 'inherit' }} onClick={clock.onToggle} aria-label={ariaLabel} aria-live="off">
      {content}
    </button>
  )
}
