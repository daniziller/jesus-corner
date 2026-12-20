// CartaoMinhaLeitura.jsx — "Minha leitura" no Meu Plano (grátis e Premium):
// a meta, o ritmo e a leitura de hoje em três linhas, cada uma com a sua
// ação. As linhas vêm prontas de src/plan/minhaLeituraMath.js; `children`
// (a barra de progresso do grátis) entra entre o rótulo e as linhas.
const FONT = 'var(--font-bento)'

export default function CartaoMinhaLeitura({ label, rows, onAction, children = null }) {
  if (!rows?.length) return null
  return (
    <div style={s.card}>
      <p style={s.label}>{label}</p>
      {children}
      {rows.map((row, i) => (
        <div key={row.key} style={{ ...s.row, borderTop: i === 0 && !children ? 'none' : '1px solid var(--bento-line)' }}>
          <div style={s.text}>
            <p style={s.rowLabel}>{row.label}</p>
            <p style={s.value}>{row.value}</p>
            {row.sub && <p style={s.sub}>{row.sub}</p>}
          </div>
          {row.action && (
            <button type="button" style={s.action} onClick={() => onAction?.(row.action.id)}>{row.action.label}</button>
          )}
        </div>
      ))}
    </div>
  )
}

const s = {
  card: { borderRadius: 24, background: 'var(--bento-card)', padding: '18px 16px 8px' },
  label: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '0 2px 10px' },
  row: { display: 'flex', alignItems: 'center', gap: 10, padding: '12px 2px' },
  text: { flex: 1, minWidth: 0 },
  rowLabel: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t3)', margin: '0 0 3px' },
  value: { fontFamily: FONT, fontSize: 14.5, fontWeight: 800, lineHeight: 1.3, letterSpacing: '-.3px', color: 'var(--bento-ink)', margin: 0 },
  sub: { fontFamily: FONT, fontSize: 12, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t2)', margin: '2px 0 0' },
  action: { flexShrink: 0, minHeight: 36, padding: '0 13px', borderRadius: 99, border: 'none', background: 'var(--bento-line)', fontFamily: FONT, fontSize: 12, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer', whiteSpace: 'nowrap' },
}
