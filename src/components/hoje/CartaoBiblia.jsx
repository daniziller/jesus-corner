// CartaoBiblia.jsx — o cartão da Bíblia do Hoje (handoff-hoje-50 §3.1): a
// MESMA RodaDaBiblia, em 132px, com o percentual no centro; ao lado,
// "{lidos} de 1.189 capítulos" e o livro atual. Sem legenda e sem "Ver
// livros" (ficam em Sua Bíblia). O cartão inteiro é um alvo → Sua Bíblia.
import RodaDaBiblia from '../gamificacao/RodaDaBiblia'
import AppIcon from '../../icons/AppIcon'
import { bookInfo } from '../../data/gamificationBlocks'
import { formatPct } from '../../gamification/format'
import { chaptersLine, bibleBookLine, bibleCardAria } from '../../hoje/hojeMath'
import { bookNameFor } from '../../utils/progress'
import { t, currentLanguage } from '../../i18n'

const FONT = 'var(--font-bento)'

export default function CartaoBiblia({ progress, reads, currentBook, finishedIso, onOpen, wide = false }) {
  const marker = !progress.bibliaInteira && currentBook && bookInfo(currentBook) ? currentBook : null
  const lang = currentLanguage()
  const line = bibleBookLine(progress, currentBook, finishedIso, lang, b => bookNameFor(b, lang))
  return (
    <div
      style={wide ? s.cardWide : s.card} role="button" tabIndex={0} aria-label={bibleCardAria(progress, lang)} onClick={onOpen}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.() } }}
    >
      <span style={s.wheel} aria-hidden="true">
        <RodaDaBiblia
          reads={reads} mode="livros" size={wide ? 140 : 132} currentBook={marker}
          centerLine1={formatPct(progress.percent, lang)} centerSize={54} centerSpacing={-2}
          centerLine2={t('hojeTx.bibleCenter')} centerLine2Size={24} centerLine2Weight={700} centerLine2Y={184}
          animateKey="hoje"
        />
      </span>
      <div style={s.text}>
        <p style={wide ? s.labelWide : s.label}>{t('hojeTx.yourBible')}</p>
        <p style={wide ? s.chaptersWide : s.chapters}>{chaptersLine(progress, lang)}</p>
        {line && <p style={wide ? s.bookWide : s.book}>{line}</p>}
      </div>
      <AppIcon name="ChevronRight" size={14} strokeWidth={2.2} color="var(--bento-t5)" />
    </div>
  )
}

const s = {
  card: { borderRadius: 26, background: 'var(--bento-card)', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 16, cursor: 'pointer' },
  wheel: { display: 'block', flexShrink: 0 },
  text: { flex: 1, minWidth: 0 },
  label: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, lineHeight: 1, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: 0 },
  chapters: { fontFamily: FONT, fontSize: 17, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-.5px', color: 'var(--bento-ink)', margin: '9px 0 5px' },
  book: { fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t2)', margin: 0 },

  // ── Laptop (wide): na faixa "Sua caminhada" ──
  cardWide: { height: '100%', boxSizing: 'border-box', borderRadius: 26, background: 'var(--bento-card)', padding: '16px 18px 16px 20px', display: 'flex', alignItems: 'center', gap: 18, cursor: 'pointer' },
  labelWide: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, lineHeight: 1, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: 0 },
  chaptersWide: { fontFamily: FONT, fontSize: 20, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-.7px', color: 'var(--bento-ink)', margin: '10px 0 6px' },
  bookWide: { fontFamily: FONT, fontSize: 13, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t2)', margin: 0 },
}
