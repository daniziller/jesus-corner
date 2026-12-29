// adminEstilo.jsx — estilos e cabeçalho que as telas de detalhe do painel
// dividem (avisos, convites, cortesias).
export function SectionHeader({ title, subtitle, right }) {
  return (
    <div style={styles.sectionHeader}>
      <div style={{ minWidth: 0 }}>
        <p style={styles.sectionTitle}>{title}</p>
        {subtitle && <p style={styles.sectionSubtitle}>{subtitle}</p>}
      </div>
      {right && <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>{right}</div>}
    </div>
  )
}

export const styles = {
  sectionBody:        { padding: '24px 28px 32px', display: 'flex', flexDirection: 'column', gap: 18 },
  sectionHeader:      { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sectionTitle:       { font: '800 24px/1.1 var(--font-bento)', letterSpacing: '-.9px', color: 'var(--bento-ink)', margin: 0 },
  sectionSubtitle:    { font: '500 12.5px/1.3 var(--font-bento)', color: 'var(--bento-t3)', margin: '5px 0 0' },
  whiteCard:          { borderRadius: 24, background: 'var(--bento-card)', padding: '18px 20px' },
  cardKicker:         { font: '800 10.5px/1 var(--font-bento)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: 0 },
  sectionBodyCompact: { padding: '14px 16px 32px' },
  twoPaneCompact:     { flexDirection: 'column', alignItems: 'stretch', gap: 14 },
  twoPane:            { display: 'flex', gap: 10, alignItems: 'flex-start' },
  userRowName:        { font: '700 13.5px/1.2 var(--font-bento)', color: 'var(--bento-ink)', margin: 0 },
  userRowEmail:       { font: '500 11px/1.2 var(--font-bento)', color: 'var(--bento-t4)', margin: '2px 0 0' },
  userDetailStatBox:  { background: 'var(--bento-line)', borderRadius: 12, padding: '9px 11px' },
  hint:               { font: '500 12.5px/1 var(--font-bento)', color: 'var(--bento-t4)', padding: '10px 2px' },
  errorMsg:           { font: '600 12.5px/1.4 var(--font-bento)', color: 'var(--bento-accent)', background: 'rgba(240,102,43,.1)', borderRadius: 8, padding: '8px 10px' },
  resultMsg:          { font: '600 12.5px/1.4 var(--font-bento)', color: '#2E8B57', background: 'rgba(46,139,87,.1)', borderRadius: 8, padding: '8px 10px' },
  filterRow:          { display: 'flex', gap: 6, flexWrap: 'wrap' },
  chipBtn:            { border: 'none', background: 'var(--bento-line)', borderRadius: 10, padding: '7px 14px', font: '700 12px/1 var(--font-bento)', color: 'var(--bento-t3)', cursor: 'pointer' },
  chipBtnActive:      { background: 'var(--bento-ink)', color: '#fff' },
  pill:               { display: 'inline-flex', alignItems: 'center', height: 26, borderRadius: 99, background: 'var(--bento-line)', padding: '0 12px', font: '700 11.5px/1 var(--font-bento)', color: 'var(--bento-t3)', border: 'none', cursor: 'pointer' },
  pillActive:         { background: 'var(--bento-ink)', color: '#fff' },
  presetHint:         { font: '500 11.5px/1.4 var(--font-bento)', color: 'var(--bento-t4)', margin: 0 },
  deleteBtn:          { border: 'none', background: 'none', borderRadius: 8, padding: '8px 10px', font: '700 11.5px/1 var(--font-bento)', color: 'var(--bento-accent)', cursor: 'pointer' },
  replyPreview:       { background: 'var(--bento-line)', borderRadius: 10, padding: 10, marginTop: 8 },
  replyPreviewLabel:  { font: '700 9.5px/1 var(--font-bento)', color: 'var(--bento-t4)', textTransform: 'uppercase', letterSpacing: '.3px', margin: '0 0 4px' },
  replyPreviewBody:   { font: '500 12px/1.5 var(--font-bento)', color: 'var(--bento-t2)', margin: 0, whiteSpace: 'pre-wrap' },
  answeredBadge:      { font: '700 10px/1 var(--font-bento)', color: '#2E8B57', background: 'rgba(46,139,87,.1)', borderRadius: 999, padding: '3px 9px', flexShrink: 0 },
  pendingBadge:       { font: '700 10px/1 var(--font-bento)', color: 'var(--bento-accent)', background: 'rgba(240,102,43,.14)', borderRadius: 999, padding: '3px 9px', flexShrink: 0 },
  fieldLabel:         { font: '700 10px/1 var(--font-bento)', color: 'var(--bento-t3)', letterSpacing: '.3px', textTransform: 'uppercase', margin: '0 0 6px' },
  input:              { width: '100%', border: '1px solid var(--bento-divider)', borderRadius: 10, padding: '10px 12px', font: '600 12.5px/1 var(--font-bento)', color: 'var(--bento-ink)', outline: 'none', background: 'var(--bento-line)', boxSizing: 'border-box' },
  textarea:           { width: '100%', border: '1px solid var(--bento-divider)', borderRadius: 10, padding: '10px 12px', font: '500 12.5px/1.4 var(--font-bento)', color: 'var(--bento-ink)', outline: 'none', background: 'var(--bento-line)', resize: 'vertical', boxSizing: 'border-box' },
  select:             { width: '100%', border: '1px solid var(--bento-divider)', borderRadius: 10, padding: '9px 10px', font: '600 12.5px/1 var(--font-bento)', color: 'var(--bento-ink)', outline: 'none', background: 'var(--bento-line)', boxSizing: 'border-box' },
  segmentGrid:        { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 },
  checkboxRow:        { display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' },
  checkboxLabel:      { font: '600 12.5px/1 var(--font-bento)', color: 'var(--bento-t2)' },
  linkBtn:            { alignSelf: 'flex-start', border: 'none', background: 'none', font: '700 11.5px/1 var(--font-bento)', color: 'var(--bento-t3)', cursor: 'pointer', padding: '2px 0' },
  userResultsBox:     { display: 'flex', flexDirection: 'column', gap: 2, background: 'var(--bento-card)', border: '1px solid var(--bento-divider)', borderRadius: 10, overflow: 'hidden' },
  userResultItem:     { textAlign: 'left', border: 'none', background: 'none', padding: '9px 12px', font: '500 12.5px/1 var(--font-bento)', color: 'var(--bento-ink)', cursor: 'pointer' },
  logRow:             { display: 'flex', alignItems: 'center', gap: 10, minHeight: 50, borderBottom: '1px solid var(--bento-line)', padding: '8px 0' },
  logDate:            { font: '600 11px/1 var(--font-bento)', color: 'var(--bento-t5)', flexShrink: 0 },
}
