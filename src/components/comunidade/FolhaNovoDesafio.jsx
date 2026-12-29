// FolhaNovoDesafio.jsx — criar (quem modera) ou sugerir (membro) um desafio
// do grupo: primeiro o tipo, depois o que fazer, quando e como marcar. Cada
// tipo já traz ideias prontas, duração e jeito de marcar.
import { useState } from 'react'
import { t } from '../../i18n'
import AppIcon from '../../icons/AppIcon'
import FolhaInferior from '../FolhaInferior'
import { e } from './estilos'
import { plural } from '../../comunidade/comunidadeMath'
import { BIBLE_BLOCKS } from '../../data/bibleBlocks'
import { ACTIVITY_KINDS, ACTIVITY_DAYS, ACTIVITY_IDEAS, TITLE_MAX, DETAILS_MAX, newActivityForm, activityFormError, activityFromForm, chapterCount, versesIn } from '../../groups/groupActivitiesMath'

const FONT = 'var(--font-bento)'
const upTo = n => Array.from({ length: n }, (_, i) => i + 1)

export default function FolhaNovoDesafio({ lang, isModerator, todayKey, onClose, onSend }) {
  const A = (k, vars) => t(`groupActivities.${k}`, vars, lang)
  const say = piece => t(piece.key, piece.vars, lang)
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = part => { setForm(f => ({ ...f, ...part })); setError('') }
  const title = A(isModerator ? 'create' : 'suggest')

  async function send(ev) {
    ev.preventDefault()
    const missing = activityFormError(form, todayKey)
    if (missing) { setError(t(missing, undefined, lang)); return }
    setBusy(true); setError('')
    try {
      await onSend(activityFromForm(form, lang))
    } catch (err) {
      console.error('[grupo] novo desafio', err)
      setError(A(/too_many_pending/.test(err.message) ? 'errPending' : /group_activities_full/.test(err.message) ? 'errFull' : 'actionFailed'))
      setBusy(false)
    }
  }

  if (!form) {
    return (
      <FolhaInferior onClose={onClose} labelledBy="novo-desafio" fixed form>
        <h2 style={e.sheetTitle} id="novo-desafio">{title}</h2>
        <p style={{ ...e.empty, marginBottom: 6 }}>{A('pickKind')}</p>
        {ACTIVITY_KINDS.map(k => (
          <button key={k.id} type="button" style={{ ...e.sheetRow, minHeight: 64 }} onClick={() => setForm(newActivityForm(k.id, todayKey))} data-tipo={k.id}>
            <span aria-hidden="true" style={s.icon}><AppIcon name={k.icon} size={18} strokeWidth={2.1} color="var(--bento-ink)" /></span>
            <span style={e.rowText}>
              <span style={e.rowTitle}>{A(`kind_${k.id}`)}</span>
              <span style={e.rowSub}>{A(`kindSub_${k.id}`)}</span>
            </span>
            <AppIcon name="ChevronRight" size={16} strokeWidth={2.4} color="var(--bento-t2)" />
          </button>
        ))}
      </FolhaInferior>
    )
  }

  const verse = form.kind === 'verse'
  const ideas = verse ? [] : upTo(ACTIVITY_IDEAS).map(n => A(`idea_${form.kind}_${n}`))
  const verses = upTo(versesIn(form.book, form.chapter))
  const chip = (on, label, onClick, data) => <button key={label} type="button" role="radio" aria-checked={on} style={{ ...s.chip, ...(on ? s.chipOn : null) }} onClick={onClick} {...data}>{label}</button>
  const pick = (label, value, options, onChange, field) => (
    <label style={{ ...s.field, flex: 1, minWidth: 0 }}>
      <span style={s.fieldLabel}>{label}</span>
      <select style={s.input} value={value} onChange={ev => onChange(ev.target.value)} data-campo={field}>
        <option value="">—</option>
        {options.map(n => <option key={n} value={n}>{n}</option>)}
      </select>
    </label>
  )

  return (
    <FolhaInferior onClose={busy ? () => {} : onClose} labelledBy="novo-desafio" fixed form>
      <form onSubmit={send} data-folha="novo-desafio">
        <h2 style={e.sheetTitle} id="novo-desafio">{A(`kind_${form.kind}`)}</h2>
        <p style={{ ...e.empty, marginBottom: 12 }}>{A(isModerator ? 'confirmModerator' : 'confirmMember')}</p>

        {verse && (
          <>
            <label style={s.field}>
              <span style={s.fieldLabel}>{A('bookLabel')}</span>
              <select style={s.input} value={form.book} onChange={ev => set({ book: ev.target.value, chapter: '', verseStart: '', verseEnd: '' })} data-campo="livro">
                <option value="">{A('bookPick')}</option>
                {BIBLE_BLOCKS.flatMap(b => b.books.map((name, i) => <option key={name} value={name}>{lang === 'en' ? b.booksEn[i] : name}</option>))}
              </select>
            </label>
            {form.book && (
              <div style={{ display: 'flex', gap: 8 }}>
                {pick(A('chapterLabel'), form.chapter, upTo(chapterCount(form.book)), v => set({ chapter: v, verseStart: '', verseEnd: '' }), 'capitulo')}
                {pick(A('verseFrom'), form.verseStart, verses, v => set({ verseStart: v, verseEnd: '' }), 'versiculo')}
                {pick(A('verseTo'), form.verseEnd || form.verseStart, verses.filter(n => n >= Number(form.verseStart || 1)), v => set({ verseEnd: v }), 'ate')}
              </div>
            )}
          </>
        )}

        {!verse && (
          <>
            <label style={s.field}>
              <span style={s.fieldLabel}>{A('titleLabel')}</span>
              <input style={s.input} type="text" maxLength={TITLE_MAX} value={form.title} onChange={ev => set({ title: ev.target.value })} placeholder={A('titlePlaceholder', { idea: ideas[0] })} data-campo="nome" />
            </label>
            <p style={{ ...s.fieldLabel, margin: '0 4px 8px' }}>{A('ideasLabel')}</p>
            <div style={{ ...s.chips, marginBottom: 12 }}>
              {ideas.map(idea => <button key={idea} type="button" style={{ ...s.chip, ...s.idea }} onClick={() => set({ title: idea })} data-ideia="">{idea}</button>)}
            </div>
          </>
        )}

        <label style={s.field}>
          <span style={s.fieldLabel}>{A('detailsLabel')}</span>
          <textarea style={s.textarea} rows={3} maxLength={DETAILS_MAX} value={form.details} onChange={ev => set({ details: ev.target.value })} placeholder={A(`detailsPlaceholder_${form.kind}`)} data-campo="detalhes" />
        </label>
        {form.kind === 'fasting' && <p style={s.care}>{A('fastingCare')}</p>}

        <label style={s.field}>
          <span style={s.fieldLabel}>{A('startLabel')}</span>
          <input type="date" style={s.input} value={form.startsOn} min={todayKey} onChange={ev => set({ startsOn: ev.target.value })} data-campo="inicio" />
        </label>
        <div style={s.field}>
          <p style={s.fieldLabel}>{A('daysLabel')}</p>
          <div style={{ ...s.chips, marginTop: 10 }} role="radiogroup" aria-label={A('daysLabel')}>
            {ACTIVITY_DAYS.map(n => chip(form.days === n, say(plural('groupActivities.days', n)), () => set({ days: n }), { 'data-duracao': n }))}
          </div>
        </div>
        {form.days > 1 && (
          <div style={s.field}>
            <p style={s.fieldLabel}>{A('modeLabel')}</p>
            <div style={{ ...s.chips, marginTop: 10 }} role="radiogroup" aria-label={A('modeLabel')}>
              {['daily', 'once'].map(m => chip(form.mode === m, A(`mode_${m}`), () => set({ mode: m }), { 'data-modo': m }))}
            </div>
          </div>
        )}

        {error && <p style={{ ...e.error, margin: '2px 2px 10px' }} role="alert">{error}</p>}
        <button type="submit" style={{ ...e.primary, ...(busy ? { opacity: .5 } : null) }} disabled={busy} data-acao="enviar-desafio">{busy ? t('community.joinWorking', undefined, lang) : A(isModerator ? 'publish' : 'send')}</button>
        <button type="button" style={{ ...e.textBtn, width: '100%', color: 'var(--bento-t2)' }} disabled={busy} onClick={() => { setForm(null); setError('') }}>{A('pickOther')}</button>
      </form>
    </FolhaInferior>
  )
}

const s = {
  icon: { width: 40, height: 40, flexShrink: 0, borderRadius: 14, background: 'var(--bento-card)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  field: { display: 'block', borderRadius: 20, background: 'var(--bento-card)', padding: '14px 16px', marginBottom: 10, boxSizing: 'border-box' },
  fieldLabel: { display: 'block', fontFamily: FONT, fontSize: 9.5, fontWeight: 800, lineHeight: 1.3, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t2)', margin: 0 },
  input: { display: 'block', width: '100%', boxSizing: 'border-box', height: 40, border: 'none', outline: 'none', background: 'none', padding: 0, margin: '6px 0 0', fontFamily: FONT, fontSize: 16, fontWeight: 600, color: 'var(--bento-ink)' },
  textarea: { display: 'block', width: '100%', boxSizing: 'border-box', border: 'none', outline: 'none', resize: 'none', background: 'none', padding: 0, margin: '8px 0 0', fontFamily: FONT, fontSize: 16, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-ink)' },
  chips: { display: 'flex', flexWrap: 'wrap', gap: 6 },
  chip: { minHeight: 44, minWidth: 44, border: 'none', borderRadius: 14, background: 'var(--bento-line)', padding: '0 13px', fontFamily: FONT, fontSize: 12.5, fontWeight: 700, color: 'var(--bento-ink)', cursor: 'pointer' },
  chipOn: { background: 'var(--bento-ink)', color: '#fff', fontWeight: 800 },
  idea: { background: 'var(--bento-card)', textAlign: 'left', padding: '8px 13px', lineHeight: 1.3 },
  care: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.45, color: 'var(--bento-sand-ink-strong)', background: 'var(--bento-sand)', borderRadius: 16, padding: '12px 14px', margin: '0 0 10px' },
}
