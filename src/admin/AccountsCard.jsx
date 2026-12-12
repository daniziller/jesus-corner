// "Contas e origem" (pedido de 2026-12-12) — no painel do computador
// (AdminScreen) e no do celular (AdminMobileShell): contas criadas, quem
// paga hoje e por qual loja, e de onde as contas vêm (site, app da Play,
// app do iPhone). Dados de /api/admin/metrics (accounts, paid, origin —
// api/_lib/accountMetrics.js).
//
// Downloads de verdade não passam pelo app: ficam no Play Console e no App
// Store Connect. A nota no pé do cartão diz isso.
import { t } from '../i18n'

const A = (key, vars, lang) => t(`admin.accounts.${key}`, vars, lang)

export default function AccountsCard({ lang, accounts, paid, origin, compact = false }) {
  const nf = n => Number(n ?? 0).toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR')
  const originRows = origin
    ? [
      ['google_play', origin.signup.google_play],
      ['app_store', origin.signup.app_store],
      ['web', origin.signup.web],
      ['unknown', origin.signup.unknown],
    ]
    : []
  const originMax = Math.max(1, ...originRows.map(([, n]) => n))

  return (
    <div style={{ ...s.card, ...(compact ? s.cardCompact : null) }}>
      <p style={s.kicker}>{A('title', undefined, lang)}</p>
      <div style={{ ...s.cols, ...(compact ? s.colsCompact : null) }}>
        {/* Contas criadas */}
        <div style={s.col}>
          <p style={s.colLabel}>{A('createdLabel', undefined, lang)}</p>
          <p style={s.bigValue}>{nf(accounts?.total)}</p>
          <Row label={A('today', undefined, lang)} value={`+${nf(accounts?.today)}`} />
          <Row label={A('last7d', undefined, lang)} value={`+${nf(accounts?.last7d)}`} />
          <Row label={A('last30d', undefined, lang)} value={`+${nf(accounts?.last30d)}`} />
        </div>

        {/* Pagando agora, por loja */}
        <div style={s.col}>
          <p style={s.colLabel}>{A('paidLabel', undefined, lang)}</p>
          <p style={{ ...s.bigValue, color: 'var(--bento-accent)' }}>{nf(paid?.total)}</p>
          <Row label={A('store.google_play', undefined, lang)} value={nf(paid?.byStore?.google_play)} />
          <Row label={A('store.apple', undefined, lang)} value={nf(paid?.byStore?.apple)} />
          <Row label={A('store.stripe', undefined, lang)} value={nf(paid?.byStore?.stripe)} />
          {paid?.lifetime > 0 && <p style={{ ...s.note, marginTop: 8 }}>{A('lifetimeNote', { n: nf(paid.lifetime) }, lang)}</p>}
        </div>

        {/* De onde vêm as contas */}
        <div style={s.col}>
          <p style={s.colLabel}>{A('originLabel', undefined, lang)}</p>
          {origin ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 4 }}>
              {originRows.map(([key, n]) => (
                <div key={key} style={s.barRow}>
                  <span style={s.barLabel}>{A(`origin.${key}`, undefined, lang)}</span>
                  <div style={s.barTrack}>
                    <div style={{ ...s.barFill, width: `${Math.round((n / originMax) * 100)}%`, background: key === 'unknown' ? 'var(--bento-t4)' : key === 'web' ? 'var(--bento-ink)' : 'var(--bento-accent)' }} />
                  </div>
                  <span style={s.barValue}>{nf(n)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p style={s.note}>{A('originMissing', undefined, lang)}</p>
          )}
        </div>
      </div>
      <p style={s.note}>{A('downloadsNote', undefined, lang)}</p>
    </div>
  )
}

function Row({ label, value }) {
  return (
    <div style={s.row}>
      <span style={s.rowLabel}>{label}</span>
      <span style={s.rowValue}>{value}</span>
    </div>
  )
}

const s = {
  card:        { borderRadius: 24, background: 'var(--bento-card)', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 },
  cardCompact: { borderRadius: 22, padding: '16px 18px' },
  kicker:      { font: '800 10.5px/1 var(--font-bento)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: 0 },
  cols:        { display: 'grid', gridTemplateColumns: '1fr 1fr 1.4fr', gap: 24 },
  colsCompact: { gridTemplateColumns: '1fr', gap: 18 },
  col:         { display: 'flex', flexDirection: 'column', minWidth: 0 },
  colLabel:    { font: '700 12px/1.2 var(--font-bento)', color: 'var(--bento-t2)', margin: '0 0 6px' },
  bigValue:    { font: '800 28px/1 var(--font-bento)', letterSpacing: '-1.2px', color: 'var(--bento-ink)', margin: '0 0 8px' },
  row:         { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  rowLabel:    { font: '600 12.5px/1.2 var(--font-bento)', color: 'var(--bento-t3)' },
  rowValue:    { font: '800 13.5px/1 var(--font-bento)', color: 'var(--bento-ink)' },
  barRow:      { display: 'flex', alignItems: 'center', gap: 10 },
  barLabel:    { font: '600 12.5px/1.2 var(--font-bento)', color: 'var(--bento-t2)', width: 112, flex: 'none' },
  barTrack:    { flex: 1, height: 8, borderRadius: 4, background: 'var(--bento-line)', overflow: 'hidden' },
  barFill:     { height: '100%', borderRadius: 4 },
  barValue:    { font: '800 13px/1 var(--font-bento)', color: 'var(--bento-ink)', width: 34, textAlign: 'right', flex: 'none' },
  note:        { font: '500 11.5px/1.5 var(--font-bento)', color: 'var(--bento-t4)', margin: 0 },
}
