// DicaDeTela.jsx — a dica curta da primeira visita a uma tela: um cartão
// escuro flutuando embaixo, que não bloqueia nada e some em "Entendi".
import { t } from '../../i18n'

const FONT = 'var(--font-bento)'

export default function DicaDeTela({ tipId, lang, aboveNav, onClose }) {
  const L = (k, vars) => t(`tutorialTx.${k}`, vars, lang)
  return (
    <aside style={{ ...s.wrap, bottom: `calc(${aboveNav ? 88 : 16}px + var(--safe-bottom))` }} role="status">
      <div style={s.card}>
        <p style={s.label}>{L('tipLabel')}</p>
        <p style={s.title}>{L(`tip_${tipId}_title`)}</p>
        <p style={s.body}>{L(`tip_${tipId}_body`)}</p>
        <button type="button" style={s.btn} onClick={onClose}>{L('tipOk')}</button>
      </div>
    </aside>
  )
}

const s = {
  wrap: { position: 'fixed', left: 0, right: 0, zIndex: 900, display: 'flex', justifyContent: 'center', padding: '0 14px', pointerEvents: 'none', fontFamily: FONT },
  card: { pointerEvents: 'auto', width: '100%', maxWidth: 420, boxSizing: 'border-box', borderRadius: 22, background: 'var(--bento-ink)', padding: '16px 18px 14px', boxShadow: '0 14px 40px rgba(0,0,0,.3)' },
  label: { fontSize: 10, fontWeight: 800, lineHeight: 1, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: '0 0 8px' },
  title: { fontSize: 15.5, fontWeight: 800, lineHeight: 1.25, color: '#fff', margin: '0 0 4px' },
  body: { fontSize: 13, fontWeight: 500, lineHeight: 1.5, color: 'rgba(255,255,255,.66)', margin: '0 0 12px', textWrap: 'pretty' },
  btn: { border: 'none', background: 'var(--bento-accent)', borderRadius: 13, padding: '0 18px', minHeight: 44, cursor: 'pointer', fontFamily: FONT, fontSize: 14, fontWeight: 800, color: 'var(--bento-ink)' },
}
