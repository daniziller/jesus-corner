// FloatingTimerPill.jsx — pedido dela (2026-10-22): "o relógio continua
// mesmo se ela sair [de Oração/Reflexão] e for pra outra área do app",
// minimizado, como a pílula do relógio nos passos. Oração e Reflexão já ficam sempre montadas em segundo plano
// (prayerVisitedRef/reflectionVisitedRef, App.jsx) — o relógio em si
// nunca parou de contar ao trocar de aba, só não tinha onde aparecer.
//
// Mora no nível do App, numa faixa acima da tela (como o PlanClockBar),
// para não cobrir o título nem os botões do cabeçalho, e tem o PRÓPRIO
// intervalo de atualização — chama `controlsRef.current.computeElapsed()`
// direto na instância de useStepTimer que já está rodando dentro da tela
// escondida, em vez de duplicar o motor do relógio ou forçar o App
// inteiro a re-renderizar a cada tick (só este componente, pequeno,
// atualiza por segundo).
//
// Pausada, fica na tela para retomar de qualquer lugar; no lugar do Parar
// (que conclui o passo) vem o X, que só a tira da frente.
import { useState, useEffect } from 'react'
import { formatClock } from '../../timer/formatClock'
import { clockDisplay } from '../../passos/passosMath.js'
import { t } from '../../i18n'
import AppIcon from '../../icons/AppIcon'

export default function FloatingTimerPill({ lang, running, controlsRef, onOpen, onDismiss }) {
  const [elapsed, setElapsed] = useState(() => controlsRef.current?.computeElapsed?.() ?? 0)

  useEffect(() => {
    setElapsed(controlsRef.current?.computeElapsed?.() ?? 0)
    if (!running) return
    const id = setInterval(() => setElapsed(controlsRef.current?.computeElapsed?.() ?? 0), 1000)
    return () => clearInterval(id)
  }, [running, controlsRef])

  const { label, totalSeconds } = controlsRef.current ?? {}
  const hasTarget = typeof totalSeconds === 'number' && totalSeconds > 0
  // O mesmo número da pílula do cabeçalho (RelogioDoPasso): o que falta
  // e, depois de zerar, quanto passou — antes parava em 00:00 aqui
  // enquanto o cabeçalho seguia contando.
  const shown = hasTarget ? clockDisplay(totalSeconds, elapsed) : { text: formatClock(elapsed), overtime: false }
  const display = shown.text

  return (
    <div style={styles.strip}>
    <div style={styles.wrap}>
      <button type="button" style={styles.toggleBtn} onClick={e => { e.stopPropagation(); controlsRef.current?.toggle?.() }} aria-label={running ? t('timer.pauseFloating', undefined, lang) : t('timer.resumeFloating', undefined, lang)}>
        <AppIcon name={running ? 'Pause' : 'Play'} size={13} strokeWidth={2.4} color="var(--bento-ink)" fill="var(--bento-ink)" />
      </button>
      <button type="button" style={styles.body} onClick={onOpen} aria-label={t('timer.floatingOpenLabel', { step: label }, lang)}>
        <span style={{ ...styles.clock, ...(shown.overtime ? { opacity: 0.6 } : null) }}>{display}</span>
        <span style={styles.label}>{label}</span>
      </button>
      {running ? (
        <button type="button" style={styles.stopBtn} onClick={e => { e.stopPropagation(); controlsRef.current?.finish?.() }} aria-label={t('timer.stopBtn', undefined, lang)}>
          <AppIcon name="Square" size={12} color="rgba(255,255,255,.7)" fill="rgba(255,255,255,.7)" />
        </button>
      ) : (
        <button type="button" style={styles.stopBtn} onClick={e => { e.stopPropagation(); onDismiss?.() }} aria-label={t('timer.dismissFloating', undefined, lang)}>
          <AppIcon name="X" size={14} strokeWidth={2.4} color="rgba(255,255,255,.7)" />
        </button>
      )}
    </div>
    </div>
  )
}

const FONT = 'var(--font-bento)'
const styles = {
  strip: { flexShrink: 0, display: 'flex', justifyContent: 'center', padding: '10px 16px 0', background: 'var(--bento-bg)' },
  wrap: {
    display: 'flex', alignItems: 'center', gap: 2,
    height: 42, borderRadius: 21, background: 'var(--bento-ink)', boxShadow: '0 6px 16px rgba(0,0,0,.16)',
    padding: 3,
  },
  toggleBtn: { flexShrink: 0, width: 34, height: 34, border: 'none', borderRadius: '50%', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  body: { flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8, border: 'none', background: 'none', padding: '0 10px', cursor: 'pointer' },
  clock: { fontFamily: FONT, fontSize: 14, fontWeight: 800, color: '#fff', fontVariantNumeric: 'tabular-nums' },
  label: { fontFamily: FONT, fontSize: 11.5, fontWeight: 700, color: 'rgba(255,255,255,.55)', whiteSpace: 'nowrap' },
  stopBtn: { flexShrink: 0, width: 34, height: 34, border: 'none', borderRadius: '50%', background: 'rgba(255,255,255,.14)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
}
