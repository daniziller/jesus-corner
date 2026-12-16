// FolhaDeTags.jsx — "Suas tags" (pedido dela, 2026-12-16): onde a pessoa
// cria, RENOMEIA e apaga as tags que separam os pedidos de oração. Cada
// tag é um campo editável (o lápis ao lado diz isso): escreveu, saiu do
// campo ou deu Enter, está renomeada. A lixeira pede confirmação — apagar
// uma tag não apaga pedido nenhum, eles voltam para "Sem tag". Embaixo, o
// campo "Nova tag".
//
// As tags são só da pessoa (pedidos/tagsMath.js); ninguém mais vê.
// `over`: abre por cima de outra folha.
import { useState } from 'react'
import AppIcon from '../../icons/AppIcon'
import FolhaInferior from '../FolhaInferior'
import { tagNameError, cleanTagName, MAX_TAGS, MAX_TAG_NAME } from '../../pedidos/tagsMath.js'
import { t } from '../../i18n'

const FONT = 'var(--font-bento)'

export default function FolhaDeTags({ tags, saveError = false, over = false, onCreate, onRename, onDelete, onClose }) {
  // O que está sendo digitado em cada tag ({ [id]: texto }) e na nova.
  const [drafts, setDrafts] = useState({})
  const [newName, setNewName] = useState('')
  const [error, setError] = useState(null)
  const [confirmId, setConfirmId] = useState(null)

  const fail = problem => setError(problem && problem !== 'empty' ? problem : null)
  const dropDraft = id => setDrafts(d => { const { [id]: _gone, ...rest } = d; return rest })

  function commit(tag) {
    const draft = drafts[tag.id]
    if (draft == null) return
    if (cleanTagName(draft) === tag.name) { dropDraft(tag.id); return }
    const problem = tagNameError(tags, draft, tag.id)
    // Nome vazio ou repetido: o campo volta ao nome de antes.
    if (problem) { fail(problem); dropDraft(tag.id); return }
    setError(null)
    onRename(tag.id, draft)
    dropDraft(tag.id)
  }

  function create() {
    const problem = tagNameError(tags, newName)
    if (problem) { fail(problem); return }
    setError(null)
    onCreate(newName)
    setNewName('')
  }

  return (
    <FolhaInferior onClose={onClose} labelledBy="suas-tags-titulo" fixed form over={over}>
      <h2 style={s.title} id="suas-tags-titulo">{t('pedidosTx.tagsTitle')}</h2>
      <p style={s.sub}>{t('pedidosTx.tagsSub')}</p>

      <div style={s.card}>
        {tags.tags.length === 0 && <p style={s.empty}>{t('pedidosTx.tagsEmpty')}</p>}
        {tags.tags.map((tag, i) => (
          <div key={tag.id} style={{ ...s.row, ...(i === 0 ? s.rowFirst : null) }}>
            <AppIcon name="Pencil" size={14} strokeWidth={2.2} color="var(--bento-t4)" style={{ flexShrink: 0 }} />
            <input
              className="passo-campo" style={s.input} value={drafts[tag.id] ?? tag.name} maxLength={MAX_TAG_NAME}
              aria-label={t('pedidosTx.tagNameAria', { name: tag.name })}
              onChange={e => { const value = e.target.value; setDrafts(d => ({ ...d, [tag.id]: value })); setError(null) }}
              onBlur={() => commit(tag)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }}
            />
            {confirmId === tag.id ? (
              <>
                <button type="button" style={s.confirm} onClick={() => { setConfirmId(null); onDelete(tag.id) }}>{t('pedidosTx.tagDeleteConfirm')}</button>
                <button type="button" style={s.icon} onClick={() => setConfirmId(null)} aria-label={t('pedidosTx.deleteNo')}>
                  <AppIcon name="X" size={15} strokeWidth={2.4} color="var(--bento-t3)" />
                </button>
              </>
            ) : (
              <button type="button" style={s.icon} onClick={() => setConfirmId(tag.id)} aria-label={t('pedidosTx.tagDeleteAria', { name: tag.name })}>
                <AppIcon name="Trash2" size={15} strokeWidth={2.2} color="var(--bento-t3)" />
              </button>
            )}
          </div>
        ))}
        <div style={{ ...s.row, ...(tags.tags.length === 0 ? s.rowFirst : null) }}>
          <AppIcon name="Plus" size={14} strokeWidth={2.6} absoluteStrokeWidth color="var(--bento-accent)" style={{ flexShrink: 0 }} />
          <input
            className="passo-campo" style={s.input} value={newName} maxLength={MAX_TAG_NAME}
            placeholder={t('pedidosTx.newTag')} aria-label={t('pedidosTx.newTag')}
            onChange={e => { setNewName(e.target.value); setError(null) }}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); create() } }}
          />
          <button type="button" style={{ ...s.add, ...(newName.trim() ? null : s.addOff) }} onClick={create} disabled={!newName.trim()}>{t('pedidosTx.addTag')}</button>
        </div>
      </div>

      {error && <p style={s.error} role="status">{t(`pedidosTx.tagErr_${error}`, { n: MAX_TAGS })}</p>}
      {saveError && <p style={s.error} role="status">{t('pedidosTx.tagsSaveError')}</p>}
      <p style={s.note}>{t('pedidosTx.tagDeleteNote')}</p>

      <button type="button" style={s.done} onClick={onClose}>{t('pedidosTx.done')}</button>
    </FolhaInferior>
  )
}

const s = {
  title: { fontFamily: FONT, fontSize: 22, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.8px', color: 'var(--bento-ink)', margin: '0 0 5px' },
  sub: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t3)', margin: '0 0 14px' },
  card: { borderRadius: 22, background: 'var(--bento-card)', padding: '2px 8px 2px 16px', margin: '0 0 10px' },
  empty: { fontFamily: FONT, fontSize: 13, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t3)', margin: 0, padding: '14px 8px 12px 0' },
  row: { minHeight: 54, display: 'flex', alignItems: 'center', gap: 10, borderTop: '1px solid var(--bento-line)' },
  rowFirst: { borderTop: 'none' },
  input: { flex: 1, minWidth: 0, height: 44, border: 'none', outline: 'none', background: 'none', padding: 0, fontFamily: FONT, fontSize: 16, fontWeight: 700, lineHeight: 1.2, color: 'var(--bento-ink)' },
  icon: { width: 44, height: 44, flexShrink: 0, border: 'none', background: 'none', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  confirm: { height: 32, flexShrink: 0, border: 'none', borderRadius: 10, background: 'var(--bento-ink)', padding: '0 12px', fontFamily: FONT, fontSize: 12, fontWeight: 800, lineHeight: 1, color: '#fff', cursor: 'pointer' },
  add: { height: 32, flexShrink: 0, border: 'none', borderRadius: 10, background: 'var(--bento-accent)', padding: '0 12px', margin: '0 8px 0 0', fontFamily: FONT, fontSize: 12, fontWeight: 800, lineHeight: 1, color: 'var(--bento-ink)', cursor: 'pointer' },
  addOff: { opacity: 0.45, cursor: 'default' },
  error: { fontFamily: FONT, fontSize: 11.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-sand-icon)', margin: '0 2px 8px' },
  note: { fontFamily: FONT, fontSize: 11.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)', margin: '0 2px 14px' },
  done: { width: '100%', height: 54, border: 'none', borderRadius: 18, background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, fontSize: 14.5, fontWeight: 800, lineHeight: 1, color: 'var(--bento-ink)', cursor: 'pointer' },
}
