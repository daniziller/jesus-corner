// PeriodPicker.jsx — o seletor de período das abas Campanhas e Marketing
// do painel: os atalhos (7, 30, 90 dias…), "Este mês" e "Escolher datas"
// (de… até…). A regra (o que vale, o que chega ao servidor) está em
// periodMath.js; aqui é só a tela.
//
// value: { days } | { month: true } | { from, to } — onChange recebe o novo.
// presets: os atalhos; presetLabel(p) dá o texto de cada um.
// resolved: o período que o servidor usou ({ kind, since, until }), para
// mostrar as datas por extenso em "Este mês" e nas datas escolhidas.
import { useState } from 'react'
import { t } from '../i18n'
import { rangeError, MAX_RANGE_DAYS } from './periodMath'

const FONT = 'var(--font-bento)'

// Hoje no aparelho, 'AAAA-MM-DD' (o servidor confere no horário de Brasília).
function localToday() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function PeriodPicker({ lang, presets, presetLabel, value, onChange, resolved }) {
  const P = (key, vars) => t(`admin.period.${key}`, vars, lang)
  const df = day => { const [y, m, d] = String(day).split('-'); return lang === 'en' ? `${m}/${d}/${y}` : `${d}/${m}/${y}` }
  const isRange = Boolean(value?.from || value?.to)
  const [editing, setEditing] = useState(false)
  const [from, setFrom] = useState(value?.from ?? '')
  const [to, setTo] = useState(value?.to ?? '')
  const [tried, setTried] = useState(false)
  const today = localToday()
  const err = rangeError(from, to, today)

  const pick = sel => { setEditing(false); setTried(false); onChange(sel) }
  const apply = e => {
    e.preventDefault()
    setTried(true)
    if (err) return
    setEditing(false)
    onChange({ from, to })
  }
  const chip = on => ({ ...s.chip, ...(on ? s.chipOn : null) })
  const showDates = resolved?.since && resolved?.until && (value?.month || isRange)

  return (
    <div style={s.wrap}>
      <div style={s.chips} role="group" aria-label={P('label')}>
        {presets.map(p => (
          <button key={p} type="button" aria-pressed={!value?.month && !isRange && value?.days === p} style={chip(!value?.month && !isRange && value?.days === p && !editing)} onClick={() => pick({ days: p })}>{presetLabel(p)}</button>
        ))}
        <button type="button" aria-pressed={Boolean(value?.month)} style={chip(Boolean(value?.month) && !editing)} onClick={() => pick({ month: true })}>{P('month')}</button>
        <button type="button" aria-pressed={isRange} aria-expanded={editing} style={chip(isRange || editing)} onClick={() => setEditing(v => !v)}>
          {isRange && !editing ? P('rangeShort', { from: df(value.from), to: df(value.to) }) : P('custom')}
        </button>
      </div>
      {showDates && !editing && <p style={s.hint}>{P('showing', { from: df(resolved.since), to: df(resolved.until) })}</p>}
      {editing && (
        <form style={s.form} onSubmit={apply} data-periodo="datas">
          <label style={s.field}>
            <span style={s.fieldLabel}>{P('from')}</span>
            <input type="date" value={from} min="2024-01-01" max={today} onChange={e => setFrom(e.target.value)} style={s.input} />
          </label>
          <label style={s.field}>
            <span style={s.fieldLabel}>{P('to')}</span>
            <input type="date" value={to} min={from || '2024-01-01'} max={today} onChange={e => setTo(e.target.value)} style={s.input} />
          </label>
          <button type="submit" style={s.apply}>{P('apply')}</button>
          <button type="button" style={s.cancel} onClick={() => { setEditing(false); setTried(false) }}>{P('cancel')}</button>
          {tried && err && <p style={s.error} role="alert">{P(`error.${err}`, { max: MAX_RANGE_DAYS })}</p>}
        </form>
      )}
    </div>
  )
}

const s = {
  wrap:       { display: 'flex', flexDirection: 'column', gap: 8 },
  chips:      { display: 'flex', gap: 6, flexWrap: 'wrap' },
  chip:       { border: 'none', background: 'var(--bento-card)', borderRadius: 10, padding: '8px 14px', font: `700 12px/1 ${FONT}`, color: 'var(--bento-t3)', cursor: 'pointer' },
  chipOn:     { background: 'var(--bento-ink)', color: '#fff' },
  hint:       { margin: 0, font: `600 12px/1.4 ${FONT}`, color: 'var(--bento-t3)' },
  form:       { display: 'flex', alignItems: 'flex-end', gap: 10, flexWrap: 'wrap', background: 'var(--bento-card)', borderRadius: 14, padding: 12 },
  field:      { display: 'flex', flexDirection: 'column', gap: 5 },
  fieldLabel: { font: `800 10px/1 ${FONT}`, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--bento-t3)' },
  input:      { border: '1px solid var(--bento-divider)', borderRadius: 10, padding: '8px 10px', font: `600 13px/1.2 ${FONT}`, color: 'var(--bento-ink)', background: 'var(--bento-line)' },
  apply:      { border: 'none', borderRadius: 10, background: 'var(--bento-accent)', color: 'var(--bento-ink)', padding: '10px 16px', font: `800 12.5px/1 ${FONT}`, cursor: 'pointer' },
  cancel:     { border: 'none', background: 'none', color: 'var(--bento-t3)', padding: '10px 6px', font: `700 12.5px/1 ${FONT}`, cursor: 'pointer' },
  error:      { flexBasis: '100%', margin: 0, font: `700 12px/1.4 ${FONT}`, color: '#B23A1E' },
}
