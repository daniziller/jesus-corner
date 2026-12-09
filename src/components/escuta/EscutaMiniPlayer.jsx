// EscutaMiniPlayer.jsx — a barra escura da Bíblia em áudio: tocar/pausar,
// o capítulo, o fio de progresso, próximo capítulo e fechar (para o
// áudio). Tocar no meio da barra abre o player de tela cheia.
//
// Dois lugares: presa acima da barra de abas (EscutaGlobal, `floating`) e
// dentro do rodapé da leitura (ReadingBlockView, no espaço `above` do
// LeituraRodape), onde a barra de abas some.
import AppIcon from '../../icons/AppIcon'
import { t } from '../../i18n'
import { useBibleListen } from '../../audio/BibleListenProvider'
import { listenProgress } from '../../audio/escutaMath'
import { bookNameFor } from '../../utils/progress'

const FONT = 'var(--font-bento)'

export default function EscutaMiniPlayer({ lang, floating = false }) {
  const L = (k, vars) => t(`escuta.${k}`, vars, lang)
  const listen = useBibleListen()
  const { current, status } = listen
  if (!current) return null
  const title = `${bookNameFor(current.book, lang)} ${current.chapter}`
  const playing = status === 'playing' || status === 'loading'
  const sub = status === 'loading' ? L('loading') : status === 'error' ? L('error') : status === 'ended' ? L('ended') : L('version')
  const pct = listenProgress(listen.time, listen.duration) * 100

  return (
    <div className={floating ? 'escuta-mini' : undefined} style={{ ...s.bar, ...(floating ? s.floating : null) }}>
      <button type="button" style={s.pp} onClick={listen.toggle} aria-label={status === 'error' ? L('retry') : playing ? L('pause') : L('play')}>
        <AppIcon name={status === 'error' ? 'RotateCcw' : playing ? 'Pause' : 'Play'} size={17} strokeWidth={2.4} color="var(--bento-ink)" fill={playing || status === 'error' ? 'none' : 'var(--bento-ink)'} />
      </button>
      <button type="button" style={s.mid} onClick={listen.openPlayer} aria-label={`${title}. ${L('openPlayer')}`}>
        <span style={s.title}>{title}</span>
        <span style={s.sub}>{sub}</span>
        <span style={s.track} aria-hidden="true"><span style={{ ...s.fill, width: `${pct}%` }} /></span>
      </button>
      <button type="button" style={s.icon} onClick={listen.next} disabled={!listen.hasNext} aria-label={L('next')}>
        <AppIcon name="SkipForward" size={18} strokeWidth={2.2} color={listen.hasNext ? '#fff' : 'rgba(255,255,255,.3)'} />
      </button>
      <button type="button" style={s.icon} onClick={listen.stop} aria-label={L('stop')}>
        <AppIcon name="X" size={17} strokeWidth={2.2} color="rgba(255,255,255,.6)" />
      </button>
    </div>
  )
}

const s = {
  bar: { display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bento-ink)', borderRadius: 18, padding: '8px 6px 8px 8px', boxShadow: '0 6px 20px rgba(26,23,20,.22)' },
  floating: { position: 'fixed', left: 10, right: 10, zIndex: 60 },
  pp: { width: 40, height: 40, borderRadius: '50%', border: 'none', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, cursor: 'pointer' },
  mid: { flex: 1, minWidth: 0, border: 'none', background: 'none', padding: '0 2px', textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 3 },
  title: { fontFamily: FONT, fontSize: 13.5, fontWeight: 800, lineHeight: 1.1, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  sub: { fontFamily: FONT, fontSize: 11, fontWeight: 600, lineHeight: 1.1, color: 'rgba(255,255,255,.55)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  track: { display: 'block', height: 3, borderRadius: 9, background: 'rgba(255,255,255,.16)', overflow: 'hidden', marginTop: 3 },
  fill: { display: 'block', height: '100%', background: 'var(--bento-accent)', borderRadius: 9, transition: 'width .4s linear' },
  icon: { width: 38, height: 40, border: 'none', background: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, cursor: 'pointer', padding: 0 },
}
