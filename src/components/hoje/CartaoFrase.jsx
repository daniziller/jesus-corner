// CartaoFrase.jsx — a frase da pessoa em evidência, no alto do Hoje (pedido
// dela, 2026-12-29): a frase que ela escreveu na Reflexão, em letra grande,
// para ler assim que abre o app. Não há nada a marcar: tocar abre as frases
// que ela já escreveu. O texto vem de homePhrase (hojeMath.js).
import AppIcon from '../../icons/AppIcon'

const FONT = 'var(--font-bento)'

export default function CartaoFrase({ phrase, onOpen, wide = false }) {
  return (
    <button type="button" style={{ ...s.card, ...(wide ? s.cardWide : null) }} onClick={onOpen} data-frase-do-dia="">
      <span style={s.head}>
        <span style={s.label}><AppIcon name="Feather" size={13} strokeWidth={2.4} color="var(--bento-accent)" />{phrase.label}</span>
        <span style={s.when}>{phrase.meta}<AppIcon name="ChevronRight" size={13} strokeWidth={2.2} color="rgba(255,255,255,.55)" /></span>
      </span>
      <span style={{ ...s.quote, fontSize: phrase.size + (wide ? 2 : 0) }}>{phrase.quote}</span>
    </button>
  )
}

const s = {
  card: { flexShrink: 0, display: 'block', width: '100%', boxSizing: 'border-box', border: 'none', borderRadius: 26, background: 'var(--bento-ink)', padding: '18px 20px 19px', textAlign: 'left', cursor: 'pointer', fontFamily: FONT },
  cardWide: { padding: '24px 28px 22px' },
  label: { display: 'flex', alignItems: 'center', gap: 7, fontFamily: FONT, fontSize: 9.5, fontWeight: 800, lineHeight: 1.2, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-accent)' },
  // Frase muito comprida: seis linhas aqui, inteira ao tocar.
  quote: { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 6, overflow: 'hidden', fontFamily: FONT, fontWeight: 700, letterSpacing: '-.01em', lineHeight: 1.34, color: '#fff', margin: '12px 0 0', overflowWrap: 'anywhere' },
  head: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  when: { flexShrink: 0, display: 'flex', alignItems: 'center', gap: 4, fontFamily: FONT, fontSize: 11.5, fontWeight: 600, lineHeight: 1.2, color: 'rgba(255,255,255,.62)' },
}
