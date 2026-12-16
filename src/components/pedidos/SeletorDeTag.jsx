// SeletorDeTag.jsx — a linha das TAGS de um pedido (pedido dela,
// 2026-12-16): os blocos com as tags que a pessoa criou, "+ Nova tag" (que
// vira um campo ali mesmo) e, bem à vista, "Editar tags" — o lápis leva à
// folha onde ela renomeia e apaga (FolhaDeTags). Uma tag por pedido; tocar
// de novo na escolhida tira a tag.
//
// Usado em "Fazer um pedido" e no pedido aberto. As tags são só da pessoa
// (pedidos/tagsMath.js).
import { useState } from 'react'
import AppIcon from '../../icons/AppIcon'
import { tagNameError, MAX_TAGS, MAX_TAG_NAME } from '../../pedidos/tagsMath.js'
import { t } from '../../i18n'

const FONT = 'var(--font-bento)'

export default function SeletorDeTag({ tags, value, label, onChange, onCreate, onEdit }) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState(null)

  function create() {
    const problem = tagNameError(tags, name)
    if (problem === 'empty') { setAdding(false); setError(null); return }
    if (problem) { setError(problem); return }
    const id = onCreate(name)
    if (id) onChange(id)
    setName('')
    setAdding(false)
    setError(null)
  }

  return (
    <div>
      <div style={s.head}>
        <p style={s.label} id="tag-do-pedido">{label}</p>
        <button type="button" style={s.edit} onClick={onEdit}>
          <AppIcon name="Pencil" size={12} strokeWidth={2.4} color="var(--bento-sand-icon)" />
          <span>{t('pedidosTx.editTags')}</span>
        </button>
      </div>
      <div style={s.chips} role="group" aria-labelledby="tag-do-pedido">
        {tags.tags.map(tag => {
          const on = tag.id === value
          return (
            <button key={tag.id} type="button" aria-pressed={on} style={{ ...s.chip, ...(on ? s.chipOn : null) }} onClick={() => onChange(on ? null : tag.id)}>
              {tag.name}
            </button>
          )
        })}
        {adding ? (
          <span style={s.adding}>
            <input
              autoFocus className="passo-campo" style={s.input} value={name} maxLength={MAX_TAG_NAME}
              placeholder={t('pedidosTx.newTagPh')} aria-label={t('pedidosTx.newTagPh')}
              onChange={e => { setName(e.target.value); setError(null) }}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); create() } }}
            />
            <button type="button" style={s.add} onClick={create}>{t('pedidosTx.addTag')}</button>
          </span>
        ) : (
          <button type="button" style={{ ...s.chip, ...s.chipNew }} onClick={() => setAdding(true)}>
            <AppIcon name="Plus" size={12} strokeWidth={2.6} absoluteStrokeWidth color="var(--bento-accent)" />
            <span>{t('pedidosTx.newTag')}</span>
          </button>
        )}
      </div>
      {error && <p style={s.error} role="status">{t(`pedidosTx.tagErr_${error}`, { n: MAX_TAGS })}</p>}
    </div>
  )
}

const s = {
  head: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, margin: '14px 2px 9px' },
  label: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, lineHeight: 1, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: 0 },
  // "Editar tags": uma pílula com lápis, sempre à vista.
  edit: { height: 28, border: 'none', borderRadius: 99, background: 'var(--bento-sand)', padding: '0 11px', display: 'flex', alignItems: 'center', gap: 6, fontFamily: FONT, fontSize: 11.5, fontWeight: 800, lineHeight: 1, color: 'var(--bento-sand-icon)', cursor: 'pointer', whiteSpace: 'nowrap' },
  chips: { display: 'flex', flexWrap: 'wrap', gap: 6 },
  chip: { height: 38, maxWidth: '100%', border: 'none', borderRadius: 13, background: 'var(--bento-card)', padding: '0 13px', display: 'flex', alignItems: 'center', gap: 6, fontFamily: FONT, fontSize: 12.5, fontWeight: 700, lineHeight: 1, color: 'var(--bento-ink)', cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  chipOn: { background: 'var(--bento-ink)', color: '#fff', fontWeight: 800 },
  chipNew: { background: 'none', boxShadow: 'inset 0 0 0 1.5px var(--bento-t6)' },
  adding: { height: 38, flex: '1 1 180px', minWidth: 0, borderRadius: 13, background: 'var(--bento-card)', boxShadow: 'inset 0 0 0 2px var(--bento-ink)', padding: '0 5px 0 13px', display: 'flex', alignItems: 'center', gap: 6, boxSizing: 'border-box' },
  input: { flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'none', padding: 0, fontFamily: FONT, fontSize: 16, fontWeight: 600, lineHeight: 1.2, color: 'var(--bento-ink)' },
  add: { height: 28, flexShrink: 0, border: 'none', borderRadius: 9, background: 'var(--bento-accent)', padding: '0 10px', fontFamily: FONT, fontSize: 11.5, fontWeight: 800, lineHeight: 1, color: 'var(--bento-ink)', cursor: 'pointer' },
  error: { fontFamily: FONT, fontSize: 11.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-sand-icon)', margin: '8px 2px 0' },
}
