// FolhaMetaDoGrupo.jsx — a folha em que o moderador define a meta de
// leitura do grupo: o que ler (a Bíblia inteira, o Antigo ou o Novo
// Testamento, ou livros escolhidos) e de quando a quando. As regras (o que
// falta preencher, capítulos por dia) são de groupGoalMath.js; o banco
// confere de novo (set_group_reading_goal, migration 0117).
//
// `initial`: o desafio que está sendo mudado. `endedStartKey`: o início do
// que já acabou, quando se define o próximo (formulário em branco).
import { useState } from 'react'
import FolhaInferior from '../FolhaInferior'
import { t } from '../../i18n'
import { GROUP_GOAL_SCOPES, validateGroupGoalForm, defaultGroupGoalForm, groupChaptersPerDay } from '../../groups/groupGoalMath'

const FONT = 'var(--font-bento)'

export default function FolhaMetaDoGrupo({ lang, blocks, chapterCounts, initial = null, endedStartKey = null, onClose, onSave }) {
  const G = (k, vars) => t(`groupGoal.${k}`, vars, lang)
  const [form, setForm] = useState(() => (initial ? { scope: initial.scope, books: [...(initial.books ?? [])], startKey: initial.startKey, endKey: initial.endKey } : defaultGroupGoalForm()))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const set = patch => { setForm(f => ({ ...f, ...patch })); setError(null) }
  const toggle = book => set({ books: form.books.includes(book) ? form.books.filter(b => b !== book) : [...form.books, book] })
  const keptStartKey = initial?.startKey ?? null
  const perDay = validateGroupGoalForm({ ...form, keptStartKey, endedStartKey }) ? null : groupChaptersPerDay(form, chapterCounts)

  async function submit(ev) {
    ev.preventDefault()
    const problem = validateGroupGoalForm({ ...form, keptStartKey, endedStartKey })
    if (problem) { setError(G(`err_${problem}`)); return }
    setBusy(true)
    try {
      await onSave(form)
    } catch (err) {
      console.error('[grupo] meta de leitura', err)
      setError(G('err_save'))
      setBusy(false)
    }
  }

  return (
    <FolhaInferior onClose={busy ? () => {} : onClose} labelledBy="meta-do-grupo" fixed form>
      <form onSubmit={submit} data-folha="meta-do-grupo">
        <h2 style={s.title} id="meta-do-grupo">{G('title')}</h2>
        <p style={s.sub}>{G('noneModerator')}</p>

        <div style={s.field}>
          <p style={s.fieldLabel}>{G('formWhat')}</p>
          <div style={{ ...s.chips, marginTop: 10 }} role="radiogroup" aria-label={G('formWhat')}>
            {GROUP_GOAL_SCOPES.map(id => (
              <button key={id} type="button" role="radio" aria-checked={form.scope === id} style={{ ...s.chip, ...(form.scope === id ? s.chipOn : null) }} onClick={() => set({ scope: id })} data-escopo={id}>
                {G(`scope_${id}`)}
              </button>
            ))}
          </div>
          {form.scope === 'books' && (
            <>
              <p style={{ ...s.fieldLabel, marginTop: 14 }}>
                {form.books.length === 0 ? G('formBooks') : G(form.books.length === 1 ? 'formBooksCountOne' : 'formBooksCountMany', { n: form.books.length })}
              </p>
              <div style={s.books}>
                {blocks.map(block => (
                  <div key={block.id}>
                    <p style={s.blockName}>{lang === 'en' ? block.nameEn : block.name}</p>
                    <div style={s.chips}>
                      {block.books.map((book, i) => {
                        const on = form.books.includes(book)
                        return <button key={book} type="button" aria-pressed={on} style={{ ...s.chip, ...(on ? s.chipOn : null) }} onClick={() => toggle(book)} data-livro={book}>{lang === 'en' ? block.booksEn[i] : book}</button>
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <label style={{ ...s.field, flex: 1, minWidth: 0 }}>
            <span style={s.fieldLabel}>{G('formStart')}</span>
            <input type="date" style={s.input} value={form.startKey} onChange={ev => set({ startKey: ev.target.value })} data-campo="inicio" />
          </label>
          <label style={{ ...s.field, flex: 1, minWidth: 0 }}>
            <span style={s.fieldLabel}>{G('formEnd')}</span>
            <input type="date" style={s.input} value={form.endKey} min={form.startKey} onChange={ev => set({ endKey: ev.target.value })} data-campo="fim" />
          </label>
        </div>
        {perDay !== null && <p style={s.hint} aria-live="polite">{G('formPerDay', { n: perDay.toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR') })}</p>}
        {/* Data de início nova = rodada nova (migration 0124): o progresso
            de todos no desafio recomeça do zero. Avisa antes de salvar. */}
        {initial?.startKey && form.startKey && form.startKey !== initial.startKey && (
          <p style={{ ...s.hint, color: 'var(--bento-ink)', fontWeight: 700 }} role="status" data-aviso="rodada-nova">{G('formNewRound')}</p>
        )}
        {endedStartKey && <p style={s.hint} data-aviso="desafio-novo">{G('formAfterEnded')}</p>}

        {error && <p style={s.error} role="alert">{error}</p>}
        <button type="submit" style={{ ...s.primary, ...(busy ? { opacity: 0.5 } : null) }} disabled={busy}>{busy ? G('formSaving') : G('formSave')}</button>
        <button type="button" style={s.cancel} onClick={onClose} disabled={busy}>{t('community.cancel', undefined, lang)}</button>
      </form>
    </FolhaInferior>
  )
}

const s = {
  title: { fontFamily: FONT, fontSize: 22, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.8px', color: 'var(--bento-ink)', margin: '0 0 5px' },
  sub: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t2)', margin: '0 0 14px' },
  field: { display: 'block', borderRadius: 20, background: 'var(--bento-card)', padding: '14px 16px 15px', marginBottom: 10, boxSizing: 'border-box' },
  fieldLabel: { display: 'block', fontFamily: FONT, fontSize: 9.5, fontWeight: 800, lineHeight: 1.3, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t2)', margin: 0 },
  input: { display: 'block', width: '100%', boxSizing: 'border-box', height: 40, border: 'none', outline: 'none', background: 'none', padding: 0, margin: '6px 0 0', fontFamily: FONT, fontSize: 15, fontWeight: 600, color: 'var(--bento-ink)' },
  books: { maxHeight: 250, overflowY: 'auto', WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain', marginTop: 4, display: 'flex', flexDirection: 'column', gap: 4 },
  blockName: { fontFamily: FONT, fontSize: 11.5, fontWeight: 700, color: 'var(--bento-t2)', margin: '10px 0 6px' },
  chips: { display: 'flex', flexWrap: 'wrap', gap: 6 },
  chip: { minHeight: 44, minWidth: 44, border: 'none', borderRadius: 14, background: 'var(--bento-line)', padding: '0 13px', fontFamily: FONT, fontSize: 12.5, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },
  chipOn: { background: 'var(--bento-ink)', color: '#fff', fontWeight: 800 },
  hint: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-t2)', margin: '0 4px 10px' },
  error: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-now-text)', margin: '2px 2px 10px' },
  primary: { width: '100%', height: 54, marginTop: 4, border: 'none', borderRadius: 18, background: 'var(--bento-accent)', fontFamily: FONT, fontSize: 15, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' },
  cancel: { width: '100%', height: 48, marginTop: 4, border: 'none', background: 'none', fontFamily: FONT, fontSize: 14, fontWeight: 700, color: 'var(--bento-t2)', cursor: 'pointer' },
}
