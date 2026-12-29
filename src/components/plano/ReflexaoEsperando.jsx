// ReflexaoEsperando.jsx — a reflexão do último livro terminado que ficou por
// fazer, numa linha discreta do Meu Plano (decisão dela, 2026-12-29: não
// ocupa um dia de leitura nem segura a fila; é opcional). `pending`:
// session.pendingBookReflection (pendingBookReflection, bookRecapMath.js).
import AppIcon from '../../icons/AppIcon'
import { t } from '../../i18n'
import { bookNameFor } from '../../utils/progress'

const FONT = 'var(--font-bento)'

export default function ReflexaoEsperando({ pending, lang, onOpen }) {
  if (!pending) return null
  return (
    <button type="button" style={s.row} onClick={() => onOpen?.(pending)} data-reflexao-esperando={pending.book}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={s.title}>{t('bookRecap.pendingTitle', { book: bookNameFor(pending.book, lang) }, lang)}</span>
        <span style={s.sub}>{t('bookRecap.pendingSub', undefined, lang)}</span>
      </span>
      <AppIcon name="ChevronRight" size={14} strokeWidth={2} color="var(--bento-t5)" />
    </button>
  )
}

const s = {
  row: { width: '100%', minHeight: 56, display: 'flex', alignItems: 'center', gap: 10, border: 'none', borderRadius: 20, background: 'var(--bento-card)', padding: '11px 16px', textAlign: 'left', cursor: 'pointer' },
  title: { display: 'block', fontFamily: FONT, fontSize: 13, fontWeight: 700, lineHeight: 1.35, color: 'var(--bento-ink)' },
  sub: { display: 'block', fontFamily: FONT, fontSize: 11.5, fontWeight: 500, lineHeight: 1.35, color: 'var(--bento-t3)', marginTop: 2 },
}
