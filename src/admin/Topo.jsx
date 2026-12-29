// Topo.jsx — o alto de cada área do painel (título, uma frase e o botão
// principal) e a barra de voltar das telas de detalhe. Os mesmos no
// computador e no celular.
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { usePainel } from './Painel'
import { e } from './painelEstilo'

export const A = lang => (key, vars) => t(`admin.areas.${key}`, vars, lang)

export function Topo({ title, sub, right }) {
  return (
    <div style={a.top}>
      <div style={{ minWidth: 0 }}>
        <h1 style={a.h1}>{title}</h1>
        {sub && <p style={a.sub}>{sub}</p>}
      </div>
      {right}
    </div>
  )
}

export function BarraVoltar({ label, title, sub, onBack }) {
  return (
    <div style={a.back}>
      <button type="button" style={a.backBtn} onClick={onBack} data-voltar=""><AppIcon name="ChevronLeft" size={18} color="var(--bento-ink)" />{label}</button>
      {title && <h1 style={{ ...a.h1, fontSize: 26 }}>{title}</h1>}
      {sub && <p style={{ ...a.sub, marginTop: 0 }}>{sub}</p>}
    </div>
  )
}

// Filtros em pílulas; no celular a fileira rola para o lado.
export function Filtros({ items, value, onChange, label, wrap }) {
  return (
    <div style={{ ...a.chips, ...(wrap ? { flexWrap: 'wrap' } : { overflowX: 'auto' }) }} role="group" aria-label={label}>
      {items.map(([id, text, n]) => (
        <button key={id} type="button" aria-pressed={value === id} style={{ ...a.chip, ...(value === id ? a.chipOn : null) }} onClick={() => onChange(id)}>
          {text}{n != null && <span style={a.chipN}> {n}</span>}
        </button>
      ))}
    </div>
  )
}

export function Campo({ value, onChange, placeholder }) {
  return (
    <div style={a.search}>
      <AppIcon name="Search" size={18} color="var(--bento-t2)" />
      <input type="search" style={a.searchInput} value={value} onChange={ev => onChange(ev.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </div>
  )
}

// Uma linha que leva a outra tela: título, uma frase e a seta.
export function LinhaLink({ title, text, value, first, onClick }) {
  return (
    <li>
      <button type="button" className="painel-linha" style={{ ...e.row, cursor: 'pointer', ...(first ? { borderTop: 'none' } : null) }} onClick={onClick}>
        <span style={e.rowMain}>
          <span className="painel-linha-nome" style={e.rowName}>{title}</span>
          {text && <span style={e.rowText}>{text}</span>}
        </span>
        {value != null && <span style={e.rightTop}>{value}</span>}
        <AppIcon name="ChevronRight" size={18} color="var(--bento-t2)" />
      </button>
    </li>
  )
}

export function Falha({ lang, onRetry, stale }) {
  const T = (key) => t(`admin.today.${key}`, undefined, lang)
  return (
    <div style={{ ...e.card, padding: 18 }} role="alert">
      <p style={{ ...e.empty, marginTop: 0 }}>{stale ? A(lang)('staleList') : T('loadFailed')}</p>
      <button type="button" style={e.btn} onClick={onRetry}>{T('retry')}</button>
    </div>
  )
}

// O botão principal de uma área, que abre a gaveta com as opções.
export function BotaoGaveta({ panel, children, soft }) {
  const { open } = usePainel()
  return <button type="button" style={{ ...e.btn, ...(soft ? e.btnSoft : null) }} onClick={() => open(panel)}>{children}</button>
}

export const a = {
  wrap: { display: 'flex', flexDirection: 'column', gap: 16, padding: '32px 32px 48px', fontFamily: 'var(--font-bento)', color: 'var(--bento-ink)', maxWidth: 1100 },
  wrapCompact: { padding: '22px 16px 28px' },
  top: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 14 },
  h1: { font: '800 34px/1.05 var(--font-bento)', letterSpacing: '-.035em', margin: 0, color: 'var(--bento-ink)' },
  sub: { font: '500 15px/1.4 var(--font-bento)', color: 'var(--bento-t2)', margin: '6px 0 0' },
  back: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8, padding: '16px 16px 0', fontFamily: 'var(--font-bento)' },
  backBtn: { display: 'inline-flex', alignItems: 'center', gap: 4, minHeight: 44, padding: '0 16px 0 10px', border: 'none', borderRadius: 12, background: 'var(--bento-card)', cursor: 'pointer', font: '700 14px/1 var(--font-bento)', color: 'var(--bento-ink)' },
  chips: { display: 'flex', gap: 8, scrollbarWidth: 'none', margin: '0 -16px', padding: '2px 16px' },
  chip: { flexShrink: 0, minHeight: 44, border: 'none', borderRadius: 99, background: 'var(--bento-card)', padding: '0 16px', cursor: 'pointer', font: '700 14px/1 var(--font-bento)', color: 'var(--bento-t2)' },
  chipOn: { background: 'var(--bento-ink)', color: '#fff' },
  chipN: { fontWeight: 600, opacity: .75 },
  search: { display: 'flex', alignItems: 'center', gap: 10, minHeight: 50, borderRadius: 16, background: 'var(--bento-card)', padding: '0 16px' },
  searchInput: { flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'none', padding: '12px 0', font: '500 16px/1.3 var(--font-bento)', color: 'var(--bento-ink)' },
}
