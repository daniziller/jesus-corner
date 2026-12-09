// EscutaPlayer.jsx — o player de tela cheia da Bíblia em áudio (quadro D
// dos rascunhos de 2026-12-09): capa com o livro e o capítulo, a posição
// no capítulo (arrastável), capítulo anterior/próximo, voltar/avançar 15 s,
// velocidade, timer para dormir e "Ver texto" (abre a leitura no
// capítulo). Abre ao tocar no mini-player; fecha pela seta, pelo Voltar do
// sistema ou por Esc — o áudio continua tocando.
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import AppIcon from '../../icons/AppIcon'
import { t } from '../../i18n'
import { useBibleListen } from '../../audio/BibleListenProvider'
import { formatClock, rateLabel, listenProgress } from '../../audio/escutaMath'
import { useBackHandler } from '../../navigation/systemBack'
import { bookInfo, blockColorVar } from '../../data/gamificationBlocks'
import { bookNameFor } from '../../utils/progress'

const FONT = 'var(--font-bento)'

export default function EscutaPlayer({ lang, onOpenText }) {
  const L = (k, vars) => t(`escuta.${k}`, vars, lang)
  const listen = useBibleListen()
  const { current, status, time, duration, rate, sleep, sleepEndsAt, playerOpen } = listen
  useBackHandler(listen.closePlayer, playerOpen)
  useEffect(() => {
    if (!playerOpen) return undefined
    const onKey = e => { if (e.key === 'Escape') listen.closePlayer() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [playerOpen, listen])

  if (!playerOpen || !current) return null
  const bookLabel = bookNameFor(current.book, lang)
  const playing = status === 'playing' || status === 'loading'
  const cor = bookInfo(current.book) ? blockColorVar(bookInfo(current.book).blocoId) : 'var(--bento-accent)'
  const statusLine = status === 'loading' ? L('loading') : status === 'error' ? L('error') : status === 'ended' ? L('ended') : L('version')
  const minutesLeft = sleepEndsAt ? Math.max(1, Math.ceil((sleepEndsAt - Date.now()) / 60000)) : null
  const sleepText = sleep === 'off' ? L('sleepOff') : sleep === 'chapter' ? L('sleepChapter') : L('sleepMin', { n: minutesLeft ?? sleep })
  const sleepState = sleep === 'off' ? L('sleepAriaOff') : sleep === 'chapter' ? L('sleepAriaChapter') : L('sleepMin', { n: minutesLeft ?? sleep })
  const hasDuration = Number.isFinite(duration) && duration > 0

  return createPortal(
    <div style={s.wrap} role="dialog" aria-modal="true" aria-label={L('playerLabel')}>
      <div style={s.top}>
        <button type="button" style={s.topBtn} onClick={listen.closePlayer} aria-label={L('close')} data-voltar="">
          <AppIcon name="ChevronDown" size={22} strokeWidth={2.2} color="#fff" />
        </button>
        <span style={s.topLabel}>{L('playerLabel')}</span>
        <button type="button" style={s.topBtn} onClick={listen.stop} aria-label={L('stop')}>
          <AppIcon name="X" size={19} strokeWidth={2.2} color="rgba(255,255,255,.7)" />
        </button>
      </div>

      <div style={s.body}>
        <div style={{ ...s.cover, background: `linear-gradient(150deg, var(--bento-accent) 0%, ${cor} 100%)` }} aria-hidden="true">
          <span style={s.coverBook}>{bookLabel}</span>
          <span style={s.coverNum}>{current.chapter}</span>
        </div>

        <div style={s.titles}>
          <p style={s.title}>{bookLabel} {current.chapter}</p>
          <p style={{ ...s.version, color: status === 'error' ? 'var(--bento-accent)' : 'rgba(255,255,255,.55)' }}>{statusLine}</p>
        </div>

        <div style={s.seekWrap}>
          <input
            type="range" min={0} max={hasDuration ? Math.floor(duration) : 1} step={1}
            value={hasDuration ? Math.min(Math.floor(time), Math.floor(duration)) : 0}
            disabled={!hasDuration}
            onChange={e => listen.seekTo(Number(e.target.value))}
            aria-label={L('seek')} aria-valuetext={`${formatClock(time)} / ${formatClock(duration)}`}
            style={{ ...s.seek, background: `linear-gradient(to right, var(--bento-accent) ${listenProgress(time, duration) * 100}%, rgba(255,255,255,.16) 0)` }}
          />
          <div style={s.times} aria-hidden="true">
            <span>{formatClock(time)}</span>
            <span>{hasDuration ? formatClock(duration) : '--:--'}</span>
          </div>
        </div>

        <div style={s.controls}>
          <button type="button" style={s.ctrl} onClick={listen.prev} disabled={!listen.hasPrev && time <= 5} aria-label={L('prev')}>
            <AppIcon name="SkipBack" size={26} strokeWidth={2} color="#fff" fill="#fff" />
          </button>
          <button type="button" style={s.ctrl} onClick={() => listen.seekBy(-15)} disabled={!hasDuration} aria-label={L('back15')}>
            <AppIcon name="RotateCcw" size={24} strokeWidth={2} color="rgba(255,255,255,.85)" />
            <span style={s.ctrlNum}>15</span>
          </button>
          <button type="button" style={s.pp} onClick={listen.toggle} aria-label={status === 'error' ? L('retry') : playing ? L('pause') : L('play')}>
            <AppIcon name={status === 'error' ? 'RotateCcw' : playing ? 'Pause' : 'Play'} size={30} strokeWidth={2.4} color="var(--bento-ink)" fill={playing || status === 'error' ? 'none' : 'var(--bento-ink)'} />
          </button>
          <button type="button" style={s.ctrl} onClick={() => listen.seekBy(15)} disabled={!hasDuration} aria-label={L('fwd15')}>
            <AppIcon name="RotateCw" size={24} strokeWidth={2} color="rgba(255,255,255,.85)" />
            <span style={s.ctrlNum}>15</span>
          </button>
          <button type="button" style={s.ctrl} onClick={listen.next} disabled={!listen.hasNext} aria-label={L('next')}>
            <AppIcon name="SkipForward" size={26} strokeWidth={2} color={listen.hasNext ? '#fff' : 'rgba(255,255,255,.3)'} fill={listen.hasNext ? '#fff' : 'rgba(255,255,255,.3)'} />
          </button>
        </div>

        <div style={s.chips}>
          <button type="button" style={s.chip} onClick={listen.cycleRate} aria-label={L('rateAria', { rate: rateLabel(rate, lang) })}>
            <span style={s.chipStrong}>{rateLabel(rate, lang)}</span>
          </button>
          <button type="button" style={{ ...s.chip, ...(sleep !== 'off' ? s.chipOn : null) }} onClick={listen.cycleSleep} aria-label={L('sleepAria', { state: sleepState })}>
            <AppIcon name="Moon" size={15} strokeWidth={2.2} color={sleep !== 'off' ? 'var(--bento-ink)' : '#fff'} />
            <span>{sleepText}</span>
          </button>
          {onOpenText && (
            <button type="button" style={s.chip} onClick={() => { listen.closePlayer(); onOpenText(current.book, current.chapter) }}>
              <AppIcon name="BookOpen" size={15} strokeWidth={2.2} color="#fff" />
              <span>{L('seeText')}</span>
            </button>
          )}
        </div>

        <p style={s.credit}>{L('credit')}</p>
      </div>
    </div>,
    document.body,
  )
}

const s = {
  wrap: { position: 'fixed', inset: 0, zIndex: 400, background: 'var(--bento-ink)', color: '#fff', display: 'flex', flexDirection: 'column', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'var(--safe-bottom)', overflowY: 'auto' },
  top: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 12px 0' },
  topBtn: { width: 44, height: 44, borderRadius: 14, border: 'none', background: 'rgba(255,255,255,.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  topLabel: { fontFamily: FONT, fontSize: 10, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(255,255,255,.55)' },
  body: { flex: 1, width: '100%', maxWidth: 440, margin: '0 auto', boxSizing: 'border-box', padding: '20px 24px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18 },
  cover: { width: 'min(62vw, 250px)', aspectRatio: '1 / 1', borderRadius: 40, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', boxShadow: '0 18px 40px rgba(0,0,0,.35)' },
  coverBook: { fontFamily: FONT, fontSize: 16, fontWeight: 800, color: 'rgba(255,255,255,.9)', textAlign: 'center', padding: '0 14px' },
  coverNum: { fontFamily: FONT, fontSize: 92, fontWeight: 800, lineHeight: 1, letterSpacing: '-4px', color: '#fff' },
  titles: { textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 4 },
  title: { fontFamily: FONT, fontSize: 23, fontWeight: 800, letterSpacing: '-.5px', margin: 0 },
  version: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, margin: 0 },
  seekWrap: { width: '100%' },
  seek: { width: '100%', height: 6, borderRadius: 99, appearance: 'none', WebkitAppearance: 'none', outline: 'none', accentColor: 'var(--bento-accent)', cursor: 'pointer', margin: 0 },
  times: { display: 'flex', justifyContent: 'space-between', marginTop: 8, fontFamily: FONT, fontSize: 11.5, fontWeight: 700, color: 'rgba(255,255,255,.5)', fontVariantNumeric: 'tabular-nums' },
  controls: { width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  ctrl: { position: 'relative', width: 52, height: 52, border: 'none', background: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 },
  ctrlNum: { position: 'absolute', fontFamily: FONT, fontSize: 8.5, fontWeight: 800, color: 'rgba(255,255,255,.85)', top: '50%', left: '50%', transform: 'translate(-50%, -38%)' },
  pp: { width: 78, height: 78, borderRadius: '50%', border: 'none', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 },
  chips: { width: '100%', display: 'flex', gap: 8 },
  chip: { flex: 1, minWidth: 0, height: 46, borderRadius: 15, border: 'none', background: 'rgba(255,255,255,.09)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, fontFamily: FONT, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' },
  chipOn: { background: 'var(--bento-accent)', color: 'var(--bento-ink)' },
  chipStrong: { fontWeight: 800, fontSize: 14 },
  credit: { fontFamily: FONT, fontSize: 10, fontWeight: 500, color: 'rgba(255,255,255,.4)', textAlign: 'center', margin: '4px 0 0' },
}
