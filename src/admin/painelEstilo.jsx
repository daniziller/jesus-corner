// Peças visuais que as áreas e a gaveta do painel dividem: a linha que se
// toca, a etiqueta da situação da conta, a lista de fatos de uma ficha e o
// formulário que uma ação abre.
import { t } from '../i18n'
import { formatAmount } from '../billing/formatAmount'
import { initials } from './hojeMath'

export const T = lang => (key, vars) => t(`admin.today.${key}`, vars, lang)
export const R = lang => (key, vars) => t(`admin.recent.${key}`, vars, lang)
export const ctx = lang => ({ now: new Date(), lang, T: T(lang), R: R(lang), money: formatAmount })

export function Tag({ tone, children }) {
  return <span style={{ ...e.tag, ...(tone === 'good' ? e.tagGood : tone === 'warn' ? e.tagWarn : null) }}>{children}</span>
}

// Uma linha de pessoa. Sem userId (conta apagada) ela não abre nada.
export function PersonRow({ lang, row, tags = [], text, right = [], accent, first, onOpen }) {
  const name = row.name || row.email || R(lang)('deletedAccount')
  const body = (
    <>
      <span style={{ ...e.avatar, ...(accent ? { background: accent, color: accent === 'var(--bento-ink)' ? '#fff' : 'var(--bento-ink)' } : null) }} aria-hidden="true">{initials(name)}</span>
      <span style={e.rowMain}>
        <span className="painel-linha-nome" style={e.rowName}>{name}</span>
        {text && <span style={e.rowText}>{text}</span>}
        {tags.length > 0 && <span style={e.tags}>{tags.map(([label, tone]) => <Tag key={label} tone={tone}>{label}</Tag>)}</span>}
      </span>
      {right.some(Boolean) && (
        <span style={e.rowRight}>
          {right[0] && <span style={e.rightTop}>{right[0]}</span>}
          {right[1] && <span style={e.rightBottom}>{right[1]}</span>}
        </span>
      )}
    </>
  )
  const style = { ...e.row, ...(first ? { borderTop: 'none' } : null) }
  return row.userId && onOpen
    ? <li><button type="button" className="painel-linha" style={{ ...style, cursor: 'pointer' }} onClick={() => onOpen(row.userId)}>{body}</button></li>
    : <li><div style={style}>{body}</div></li>
}

export function statusTag(row, lang) {
  return row.status ? [R(lang)(`status_${row.status}`), row.status === 'paid' ? 'good' : null] : null
}

// Os fatos de uma ficha: [rótulo, valor, onClick?]. Com onClick, o valor é um
// botão (o nome de quem lidera, o grupo da denúncia…).
export function Fatos({ items }) {
  return (
    <div style={e.card}><dl style={{ margin: 0 }}>
      {items.filter(Boolean).map(([label, value, onClick], i) => (
        <div key={`${label}-${i}`} style={{ ...e.fact, ...(i === 0 ? { borderTop: 'none' } : null) }}>
          <dt style={e.dt}>{label}</dt>
          <dd style={e.dd}>{onClick ? <button type="button" style={e.ddLink} onClick={onClick}>{value}</button> : value}</dd>
        </div>
      ))}
    </dl></div>
  )
}

// O pé do formulário de uma ação: o erro, o botão que confirma e "Cancelar".
export function Confirmar({ lang, label, onClick, disabled, busy, danger, error, onCancel }) {
  const off = disabled || busy
  return (
    <>
      {error && <p role="alert" style={e.error}>{error}</p>}
      <div style={e.btnRow}>
        <button type="button" style={{ ...e.btn, ...(danger ? e.btnDanger : null), opacity: off ? .5 : 1 }} disabled={off} onClick={onClick}>{label}</button>
        <button type="button" style={{ ...e.btn, ...e.btnSoft }} disabled={busy} onClick={onCancel}>{T(lang)('cancel')}</button>
      </div>
    </>
  )
}

export const e = {
  title: { font: '800 27px/1.12 var(--font-bento)', letterSpacing: '-.03em', margin: 0, overflowWrap: 'anywhere' },
  why: { font: '500 14.5px/1.5 var(--font-bento)', color: 'var(--bento-t2)', margin: '6px 0 14px' },
  h3: { font: '800 15px/1.3 var(--font-bento)', margin: '22px 0 8px' },
  card: { background: 'var(--bento-card)', borderRadius: 22, padding: '6px 16px' },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  row: { display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 60, padding: '10px 0', border: 'none', borderTop: '1px solid var(--bento-line)', background: 'none', textAlign: 'left', color: 'var(--bento-ink)', fontFamily: 'var(--font-bento)' },
  avatar: { width: 40, height: 40, borderRadius: 13, flexShrink: 0, display: 'grid', placeItems: 'center', background: 'var(--bento-sand)', color: 'var(--bento-sand-ink)', font: '800 14px/1 var(--font-bento)' },
  rowMain: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 },
  rowName: { font: '700 15px/1.3 var(--font-bento)', overflowWrap: 'anywhere' },
  rowText: { font: '500 13.5px/1.4 var(--font-bento)', color: 'var(--bento-t2)', overflowWrap: 'anywhere' },
  rowRight: { flexShrink: 0, maxWidth: '46%', textAlign: 'right', display: 'flex', flexDirection: 'column', gap: 2 },
  rightTop: { font: '800 13.5px/1.3 var(--font-bento)' },
  rightBottom: { font: '500 12.5px/1.35 var(--font-bento)', color: 'var(--bento-t2)' },
  tags: { display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 3 },
  tag: { borderRadius: 99, padding: '3px 9px', background: 'var(--bento-line)', color: 'var(--bento-t2)', font: '700 12px/1.3 var(--font-bento)' },
  tagGood: { background: 'rgba(46,125,50,.14)', color: '#23602A' },
  tagWarn: { background: 'rgba(240,102,43,.18)', color: '#94360C' },
  empty: { font: '500 14.5px/1.5 var(--font-bento)', color: 'var(--bento-t2)', margin: '10px 0' },
  note: { font: '500 13px/1.45 var(--font-bento)', color: 'var(--bento-t2)', margin: '10px 0 0' },
  error: { font: '600 13.5px/1.45 var(--font-bento)', color: 'var(--bento-destructive)', margin: '10px 0 0' },
  btnRow: { display: 'flex', flexWrap: 'wrap', gap: 8, margin: '14px 0' },
  btn: { minHeight: 48, padding: '0 18px', border: 'none', borderRadius: 14, background: 'var(--bento-accent)', color: 'var(--bento-ink)', cursor: 'pointer', font: '800 14.5px/1.2 var(--font-bento)' },
  btnSoft: { background: 'var(--bento-card)' },
  btnDanger: { background: 'var(--bento-destructive)', color: '#fff' },
  link: { minHeight: 44, border: 'none', background: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', font: '700 14px/1.3 var(--font-bento)', color: 'var(--bento-ink)', textDecoration: 'underline', textDecorationColor: 'var(--bento-accent)', textUnderlineOffset: 3 },
  label: { display: 'block', font: '700 13.5px/1.3 var(--font-bento)', margin: '12px 0 6px' },
  field: { width: '100%', boxSizing: 'border-box', border: '1px solid var(--bento-toggle-off)', borderRadius: 14, background: 'var(--bento-card)', padding: '12px 14px', font: '500 16px/1.4 var(--font-bento)', color: 'var(--bento-ink)' },
  quote: { background: 'var(--bento-sand)', color: 'var(--bento-sand-ink-strong)', borderRadius: 16, padding: 16, font: '500 15px/1.5 var(--font-bento)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: '12px 0' },
  form: { background: 'var(--bento-card)', borderRadius: 22, padding: '16px 16px 2px', margin: '0 0 14px' },
  notice: { font: '600 14px/1.45 var(--font-bento)', color: '#23602A', margin: '0 0 12px' },
  fact: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, padding: '11px 0', borderTop: '1px solid var(--bento-line)' },
  dt: { font: '500 14.5px/1.4 var(--font-bento)', color: 'var(--bento-t2)', minWidth: 0, overflowWrap: 'anywhere' },
  dd: { font: '700 14.5px/1.4 var(--font-bento)', margin: 0, textAlign: 'right', flexShrink: 0, maxWidth: '60%', overflowWrap: 'anywhere' },
  ddLink: { display: 'block', marginLeft: 'auto', minWidth: 44, minHeight: 32, border: 'none', background: 'none', padding: '4px 0', cursor: 'pointer', textAlign: 'right', font: '700 14.5px/1.4 var(--font-bento)', color: 'var(--bento-ink)', textDecoration: 'underline', textDecorationColor: 'var(--bento-accent)', textUnderlineOffset: 3 },
}
