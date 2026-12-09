// EscutaCapitulosSheet.jsx — a folha "Escolha o capítulo para ouvir" de um
// livro, aberta pelas pastilhas da aba Bíblia no modo Ouvir. Tocar num
// número começa a tocar ali e abre o player de tela cheia (o toque é o
// gesto que destrava o áudio no iOS). O capítulo tocando agora fica
// laranja; o último ouvido (onde parou), contornado.
import AppIcon from '../../icons/AppIcon'
import FolhaInferior from '../FolhaInferior'
import { t } from '../../i18n'
import { useBibleListen } from '../../audio/BibleListenProvider'
import { chaptersOf } from '../../audio/escutaMath'
import { bookNameFor } from '../../utils/progress'

const FONT = 'var(--font-bento)'

export default function EscutaCapitulosSheet({ lang, book, onClose }) {
  const L = (k, vars) => t(`escuta.${k}`, vars, lang)
  const listen = useBibleListen()
  const total = chaptersOf(book)
  const label = bookNameFor(book, lang)
  const lastHere = listen.last?.book === book ? listen.last.chapter : null

  function choose(n) {
    listen.play(book, n, { open: true })
    onClose?.()
  }

  return (
    <FolhaInferior fixed form onClose={onClose} labelledBy="escuta-capitulos-titulo">
      <div style={s.head}>
        <span style={s.icon}><AppIcon name="Headphones" size={18} strokeWidth={2.2} color="var(--bento-ink)" /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p id="escuta-capitulos-titulo" style={s.title}>{label}</p>
          <p style={s.sub}>{L('pickChapter')} · {L('chaptersCount', { n: total })}</p>
        </div>
      </div>
      <div style={s.grid}>
        {Array.from({ length: total }, (_, i) => i + 1).map(n => {
          const now = listen.isCurrent(book, n)
          const last = !now && lastHere === n
          return (
            <button
              key={n} type="button" onClick={() => choose(n)} aria-label={L('chapterAria', { book: label, n })}
              aria-current={now ? 'true' : undefined}
              style={{ ...s.num, ...(now ? s.numNow : null), ...(last ? s.numLast : null) }}
            >
              {now ? <AppIcon name="AudioLines" size={16} strokeWidth={2.4} color="var(--bento-ink)" /> : n}
            </button>
          )
        })}
      </div>
    </FolhaInferior>
  )
}

const s = {
  head: { display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 },
  icon: { width: 42, height: 42, borderRadius: 14, background: 'var(--bento-card)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  title: { fontFamily: FONT, fontSize: 20, fontWeight: 800, letterSpacing: '-.5px', color: 'var(--bento-ink)', margin: 0 },
  sub: { fontFamily: FONT, fontSize: 12, fontWeight: 600, color: 'var(--bento-t3)', margin: '3px 0 0' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 7 },
  num: { height: 46, borderRadius: 13, border: 'none', background: 'var(--bento-card)', fontFamily: FONT, fontSize: 14, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontVariantNumeric: 'tabular-nums' },
  numNow: { background: 'var(--bento-accent)' },
  numLast: { boxShadow: 'inset 0 0 0 2px var(--bento-accent)' },
}
