// ParaVoce.jsx — "Para você" no Hoje: no máximo três linhas, só com o que é
// verdade para a pessoa hoje (quais linhas e com que texto vem de
// paraVoceRows, hojeMath.js). Tocar na linha chama onOpen(key). Numa linha
// com botão ("Já li"), ele é um alvo à parte e chama onAction(key) sem
// navegar; depois de marcado vira texto. O convite para ler com outras
// pessoas tem um X, que também chama onAction.
import AppIcon from '../../icons/AppIcon'
import { t } from '../../i18n'

const FONT = 'var(--font-bento)'

export default function ParaVoce({ rows, onOpen, onAction }) {
  return (
    <section style={s.card} data-para-voce="">
      <h2 style={s.heading}>{t('hojeTx.forYou')}</h2>
      {rows.map((row, i) => (
        <div key={row.key} style={{ ...s.row, borderBottom: i < rows.length - 1 ? '1px solid var(--bento-line)' : 'none' }} data-linha={row.key}>
          <button type="button" style={s.main} onClick={() => onOpen?.(row.key)}>
            <span style={{ ...s.tile, background: row.bg }} aria-hidden="true"><AppIcon name={row.icon} size={19} strokeWidth={2} color={row.ink} /></span>
            <span style={s.text}>
              <span style={s.title}>{row.title}</span>
              {row.subtitle && <span style={s.sub}>{row.subtitle}</span>}
            </span>
            {row.right.kind === 'chevron' && <AppIcon name="ChevronRight" size={16} strokeWidth={2} color="var(--bento-t2)" style={{ flexShrink: 0 }} />}
          </button>
          {row.right.kind === 'button' && <button type="button" style={s.target} onClick={() => onAction?.(row.key)}><span style={s.action}>{row.right.label}</span></button>}
          {row.right.kind === 'done' && <span style={s.done}>{row.right.label}</span>}
          {row.right.kind === 'dismiss' && (
            <button type="button" style={{ ...s.target, width: 44, justifyContent: 'center', marginRight: -12 }} onClick={() => onAction?.(row.key)} aria-label={t('hojeTx.dismiss', { title: row.title })}>
              <AppIcon name="X" size={16} strokeWidth={2.2} color="var(--bento-t2)" />
            </button>
          )}
        </div>
      ))}
    </section>
  )
}

const s = {
  card: { flexShrink: 0, borderRadius: 26, background: 'var(--bento-card)', padding: '0 18px 6px' },
  heading: { fontFamily: FONT, fontSize: 17, fontWeight: 800, lineHeight: 1.25, letterSpacing: '-.4px', color: 'var(--bento-ink)', margin: 0, padding: '16px 0 4px' },
  row: { display: 'flex', alignItems: 'center', gap: 12 },
  main: { flex: 1, minWidth: 0, minHeight: 64, display: 'flex', alignItems: 'center', gap: 13, border: 'none', background: 'none', padding: 0, textAlign: 'left', cursor: 'pointer', fontFamily: FONT },
  tile: { width: 40, height: 40, flexShrink: 0, borderRadius: 13, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0, padding: '12px 0' },
  title: { display: 'block', fontFamily: FONT, fontSize: 14.5, fontWeight: 800, lineHeight: 1.25, color: 'var(--bento-ink)' },
  sub: { display: 'block', fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.35, color: 'var(--bento-t2)', marginTop: 2 },
  target: { flexShrink: 0, height: 44, display: 'flex', alignItems: 'center', border: 'none', background: 'none', padding: 0, cursor: 'pointer' },
  action: { height: 36, padding: '0 14px', borderRadius: 12, background: 'var(--bento-ink)', display: 'flex', alignItems: 'center', fontFamily: FONT, fontSize: 12.5, fontWeight: 800, color: '#fff' },
  done: { flexShrink: 0, fontFamily: FONT, fontSize: 12.5, fontWeight: 800, color: 'var(--bento-now-text)' },
}
