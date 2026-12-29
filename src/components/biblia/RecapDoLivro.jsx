// RecapDoLivro.jsx — a página que fecha cada livro no plano (a sessão de
// reflexão, dentro de ReadingBlockView). Pedido dela, 2026-12-29: antes
// eram só as perguntas, sem onde responder. Agora, de cima para baixo:
// quanto a pessoa leu e em quanto tempo · o livro em resumo · o que ela
// anotou enquanto lia (notas, versículos, reflexões do dia, frases de
// aplicação) · as perguntas, com um campo para cada resposta.
//
// As contas e o formato do que se grava: biblia/bookRecapMath.js. As
// respostas se gravam sozinhas (pausa na digitação, sair da página ou do
// app) na anotação do fim do livro, que a Biblioteca já lista. Os campos só
// abrem depois de carregar o que já estava guardado: sem isso, escrever
// por cima de uma leitura que falhou apagaria respostas antigas.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getNotes, saveNote } from '../../notes/notesStore'
import { getHighlights } from '../../highlights/highlightsStore'
import { getAllChapterReadRows } from '../../bible/chapterReadLog'
import { getAllSessions } from '../../metrics/sessionDurationStore'
import { bookInfo, blockColorVar } from '../../data/gamificationBlocks'
import { bookNameFor } from '../../utils/progress'
import {
  bookFinished, bookReadingDays, bookRecapNotes, bookRecapStats, bookSummary,
  reflectionAnswersOf, reflectionEntry, splitQa,
} from '../../biblia/bookRecapMath'
import { dailyApplicationKeyFor, getPinnedApplicationPhrase, setPinnedApplicationPhrase } from '../../reflection/applicationPhraseStore'
import { noteTextOf } from '../../notes/noteKeys'
import CampoQueCresce from '../passos/CampoQueCresce'
import { t } from '../../i18n'

const FONT = 'var(--font-bento)'
const SAVE_MS = 900
const RETRY_MS = 5000
const SHOWN = 3

const defaultApi = { getPinned: getPinnedApplicationPhrase, setPinned: setPinnedApplicationPhrase, getNotes, saveNote, getHighlights, getChapterRows: getAllChapterReadRows, getSessions: getAllSessions }

// `hasPremium`: só ele abre a Biblioteca, então só ele lê que as respostas
// também estão lá. `nome`: o livro (nome dos dados, português). `info`: bookInfo no idioma.
// `merged`: a reflexão do dia e a do livro são uma só hoje — o aviso abre a
// página. `withPhrase`: a reflexão do dia da pessoa tem a frase de
// aplicação; juntas, ela vem para cá. `finishRef.current()` grava o que
// falta e fixa a frase no Início — quem conclui é o rodapé da leitura.
// `api` só existe para a pré-visualização de desenvolvimento.
export default function RecapDoLivro({ nome, info, lang, email, completedSet, hasPremium = false, merged = false, withPhrase = false, finishRef = null, onApplicationChanged, api = defaultApi }) {
  const L = (k, vars) => t(`bookRecap.${k}`, vars, lang)
  const name = bookNameFor(nome, lang)
  const noteKey = `${nome}:reflection`
  // O dia em que a página abriu: passar da meia-noite não muda a chave.
  const [phraseKey] = useState(() => dailyApplicationKeyFor())
  const phraseOn = merged && withPhrase
  const questions = useMemo(() => info?.reflectionQuestions ?? [], [info])

  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [form, setForm] = useState(null)
  const [saveState, setSaveState] = useState('idle') // 'idle' | 'saving' | 'saved' | 'error'

  useEffect(() => {
    let alive = true
    setLoadError(false)
    // Só as notas são indispensáveis (é nelas que as respostas se gravam);
    // o resto que falhar só some da página.
    const optional = p => p.catch(err => { console.error('[RecapDoLivro] carregar', err); return [] })
    Promise.all([api.getNotes(email), optional(api.getHighlights(email)), optional(api.getChapterRows()), optional(api.getSessions())])
      .then(([notes, highlights, chapterRows, sessionRows]) => {
        if (!alive) return
        setData({ notes, highlights, chapterRows, sessionRows })
        setForm({ ...reflectionAnswersOf(notes[noteKey], questions.length), phrase: noteTextOf(notes[phraseKey]), pin: true })
      })
      .catch(err => { console.error('[RecapDoLivro] carregar notas', err); if (alive) setLoadError(true) })
    return () => { alive = false }
  }, [api, email, noteKey, phraseKey, questions.length, attempt])

  // ── Gravar sozinho ──
  const pendingRef = useRef(null)
  const timerRef = useRef(null)
  const phraseTouchedRef = useRef(false)
  const mountedRef = useRef(true)
  const flush = useCallback(() => {
    clearTimeout(timerRef.current)
    const pending = pendingRef.current
    if (!pending) return Promise.resolve()
    pendingRef.current = null
    if (mountedRef.current) setSaveState('saving')
    const { text, extra } = reflectionEntry(questions, pending.answers, pending.free)
    // A frase só se grava se foi mexida aqui: um campo intocado não apaga
    // a de hoje.
    return api.saveNote(email, noteKey, text, extra)
      .then(() => (phraseTouchedRef.current ? api.saveNote(email, phraseKey, pending.phrase) : null))
      .then(() => { if (mountedRef.current && !pendingRef.current) setSaveState('saved') })
      .catch(err => {
        console.error('[RecapDoLivro] gravar', err)
        // O que se escreveu continua na fila, a não ser que já haja algo
        // mais novo nela.
        pendingRef.current = pendingRef.current ?? pending
        if (!mountedRef.current) return
        setSaveState('error')
        clearTimeout(timerRef.current)
        timerRef.current = setTimeout(flush, RETRY_MS)
      })
  }, [api, email, noteKey, phraseKey, questions])
  const flushRef = useRef(flush)
  flushRef.current = flush
  useEffect(() => {
    mountedRef.current = true
    const onHide = () => { if (document.visibilityState === 'hidden') flushRef.current() }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      mountedRef.current = false
      flushRef.current()
    }
  }, [])

  function change(next) {
    setForm(next)
    pendingRef.current = next
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(flush, SAVE_MS)
  }
  if (finishRef) {
    finishRef.current = async () => {
      await flush()
      const phrase = form?.phrase.trim()
      if (!phraseOn || !phraseTouchedRef.current || !phrase) return
      // A mesma regra da Reflexão: a primeira frase de todas fixa sozinha;
      // havendo outra, só com a escolha da pessoa ligada.
      if (!form.pin && (await api.getPinned(email))) return
      await api.setPinned(email, form.phrase)
      onApplicationChanged?.()
    }
  }
  const setAnswer = (i, text) => change({ ...form, answers: form.answers.map((a, j) => (j === i ? text : a)) })

  if (!info) return null

  const color = blockColorVar(bookInfo(nome)?.blocoId)
  const stats = bookRecapStats({ nome, chapterRows: data?.chapterRows, sessionRows: data?.sessionRows, lang })
  const summary = bookSummary(info, nome, lang)
  const notes = data ? bookRecapNotes({ nome, notes: phraseOn ? { ...data.notes, [phraseKey]: '' } : data.notes, highlights: data.highlights, days: bookReadingDays(nome, data.chapterRows, data.sessionRows), lang }) : null
  const tiles = [
    { value: stats.chapters, caption: stats.chapterWord },
    stats.spanLabel && { value: stats.spanLabel, caption: L('spanCaption') },
    stats.timeLabel && { value: stats.timeLabel, caption: L('timeCaption') },
  ].filter(Boolean)
  const saveLabel = { saving: L('saving'), saved: L('saved'), error: L('saveError') }[saveState] ?? ''

  return (
    <div style={s.wrap}>
      {merged && (
        <div style={s.notice} role="note">
          <p style={s.noticeTitle}>{L('mergedTitle')}</p>
          <p style={s.noticeText}>{L('mergedText', { book: name })}</p>
        </div>
      )}
      <section style={s.hero}>
        <div style={{ ...s.bar, background: color }} aria-hidden="true" />
        <p style={s.kicker}>{L('kicker')}</p>
        <h1 style={s.title}>{L(bookFinished(nome, completedSet) ? 'title' : 'titleOpen', { book: name })}</h1>
        {stats.period && <p style={s.period}>{stats.period}</p>}
        <div style={s.tiles}>
          {tiles.map(tile => (
            <div key={tile.caption} style={s.tile}>
              <p style={s.tileValue}>{tile.value}</p>
              <p style={s.tileCaption}>{tile.caption}</p>
            </div>
          ))}
        </div>
      </section>

      <section style={s.card}>
        <h2 style={s.label}>{L('summaryLabel')}</h2>
        <p style={s.text}>{summary.overview}</p>
        {summary.parts.length > 0 && <h3 style={s.sub}>{L('partsLabel')}</h3>}
        {summary.parts.map(part => (
          <div key={part.ref} style={s.part}>
            <p style={s.ref}>{part.chapters}</p>
            <p style={s.partTitle}>{part.title}</p>
            <p style={s.small}>{part.text}</p>
          </div>
        ))}
      </section>

      <section style={s.card}>
        <h2 style={s.label}>{L('notesLabel')}</h2>
        {loadError ? (
          <>
            <p style={s.small}>{L('loadError')}</p>
            <button type="button" style={s.more} onClick={() => setAttempt(n => n + 1)}>{L('retry')}</button>
          </>
        ) : !notes ? <p style={s.small}>{L('loading')}</p>
          : notes.total === 0 ? <p style={s.small}>{L('notesEmpty', { book: name })}</p>
            : (
              <>
                <p style={s.small}>{L(notes.total === 1 ? 'notesSubOne' : 'notesSubMany', { n: notes.total, book: name })}</p>
                <Grupo title={L('groupReading')} items={notes.reading} L={L} />
                <Versiculos title={L('groupVerses')} items={notes.verses} L={L} />
                <Grupo title={L('groupReflections')} items={notes.reflections} L={L} />
                <Grupo title={L('groupPhrases')} items={notes.phrases} L={L} />
              </>
            )}
      </section>

      <section style={s.card}>
        <h2 style={s.label}>{L('questionsLabel')}</h2>
        <p style={s.small}>{L(hasPremium ? 'questionsSub' : 'questionsSubFree')}</p>
        {questions.map((q, i) => (
          <div key={q} style={s.question}>
            <p style={s.questionText}>{i + 1}. {q}</p>
            {form && (
              <CampoQueCresce
                className="passo-campo" style={s.field} minHeight={76}
                placeholder={L('answerPlaceholder')} aria-label={L('questionAria', { n: i + 1, total: questions.length, q })}
                value={form.answers[i]} onChange={text => setAnswer(i, text)}
              />
            )}
          </div>
        ))}
        {form && (
          <div style={s.question}>
            <p style={s.questionText}>{L('freeLabel', { book: name })}</p>
            <CampoQueCresce
              className="passo-campo" style={s.field} minHeight={76}
              placeholder={L('freePlaceholder')} aria-label={L('freeLabel', { book: name })}
              value={form.free} onChange={free => change({ ...form, free })}
            />
          </div>
        )}
        {form && phraseOn && (
          <div style={s.question}>
            <p style={s.questionText}>{L('phraseLabel')}</p>
            <CampoQueCresce
              className="passo-campo" style={s.field} minHeight={76}
              placeholder={L('phraseHint')} aria-label={L('phraseHint')}
              value={form.phrase} onChange={phrase => { phraseTouchedRef.current = true; change({ ...form, phrase }) }}
            />
            {form.phrase.trim() && (
              <label style={s.pin}>
                <input type="checkbox" checked={form.pin} style={s.check} onChange={e => { phraseTouchedRef.current = true; setForm({ ...form, pin: e.target.checked }) }} />
                {L('phrasePin')}
              </label>
            )}
          </div>
        )}
        <p style={s.save} role="status" aria-live="polite">{saveLabel}</p>
      </section>
    </div>
  )
}

// Um grupo de anotações: três à vista, o resto em "Ver mais".
function Grupo({ title, items, L, children = null }) {
  const [open, setOpen] = useState(false)
  if (items.length === 0 && !children) return null
  const shown = open ? items : items.slice(0, SHOWN)
  return (
    <div>
      <h3 style={s.sub}>{title}</h3>
      {shown.map(item => (
        <div key={item.key} style={s.note}>
          <p style={s.ref}>{item.ref}</p>
          {splitQa(item.text).map((b, i) => (
            <div key={i}>
              {b.q && <p style={s.noteQuestion}>{b.q}</p>}
              <p style={s.noteText}>{b.a}</p>
            </div>
          ))}
        </div>
      ))}
      {items.length > SHOWN && (
        <button type="button" style={s.more} aria-expanded={open} onClick={() => setOpen(o => !o)}>
          {open ? L('showLess') : L('showMore', { n: items.length - SHOWN })}
        </button>
      )}
      {children}
    </div>
  )
}

// Os versículos com nota viram anotações; os só marcados, uma linha.
function Versiculos({ title, items, L }) {
  const marked = items.filter(i => !i.text)
  const noted = items.filter(i => i.text)
  const refs = [...new Set(marked.map(i => i.ref))].join(' · ')
  return (
    <Grupo title={title} items={noted} L={L}>
      {refs ? <p style={s.small}>{noted.length > 0 ? `${L('alsoMarked')}: ` : ''}{refs}</p> : null}
    </Grupo>
  )
}

const s = {
  wrap: { display: 'flex', flexDirection: 'column', gap: 10, padding: '4px 20px 16px' },
  notice: { borderRadius: 22, background: 'var(--bento-sand)', padding: '14px 16px' },
  noticeTitle: { fontFamily: FONT, fontSize: 14.5, fontWeight: 800, color: 'var(--bento-sand-ink)', margin: 0 },
  noticeText: { fontFamily: FONT, fontSize: 13, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-sand-ink)', margin: '4px 0 0' },
  hero: { borderRadius: 26, background: 'var(--bento-ink)', padding: '20px 18px 18px' },
  bar: { width: 34, height: 5, borderRadius: 99, marginBottom: 14 },
  kicker: { fontFamily: FONT, fontSize: 10, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(255,255,255,.8)', margin: 0 },
  title: { fontFamily: FONT, fontSize: 25, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-.6px', color: '#fff', margin: '8px 0 0' },
  period: { fontFamily: FONT, fontSize: 13, fontWeight: 500, color: 'rgba(255,255,255,.85)', margin: '6px 0 0' },
  tiles: { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  tile: { flex: '1 1 84px', minWidth: 0, borderRadius: 16, background: 'rgba(255,255,255,.09)', padding: '11px 12px' },
  tileValue: { fontFamily: FONT, fontSize: 17, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-.3px', color: '#fff', margin: 0 },
  tileCaption: { fontFamily: FONT, fontSize: 11, fontWeight: 600, lineHeight: 1.3, color: 'rgba(255,255,255,.85)', margin: '3px 0 0' },

  card: { borderRadius: 26, background: 'var(--bento-card)', padding: '18px 18px 16px' },
  label: { fontFamily: FONT, fontSize: 18, fontWeight: 800, letterSpacing: '-.3px', color: 'var(--bento-ink)', margin: '0 0 8px' },
  sub: { fontFamily: FONT, fontSize: 13, fontWeight: 800, color: 'var(--bento-ink)', margin: '18px 0 0' },
  text: { fontFamily: FONT, fontSize: 14.5, fontWeight: 500, lineHeight: 1.55, color: 'var(--bento-ink)', margin: 0 },
  small: { fontFamily: FONT, fontSize: 13, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-t2)', margin: '4px 0 0' },
  part: { marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--bento-line)' },
  partTitle: { fontFamily: FONT, fontSize: 14, fontWeight: 700, color: 'var(--bento-ink)', margin: '3px 0 0' },
  ref: { fontFamily: FONT, fontSize: 11.5, fontWeight: 800, color: 'var(--bento-t2)', margin: 0 },

  note: { marginTop: 8, borderRadius: 16, background: 'var(--bento-line)', padding: '11px 13px' },
  noteQuestion: { fontFamily: FONT, fontSize: 12, fontWeight: 600, lineHeight: 1.4, color: 'var(--bento-t2)', margin: '5px 0 0' },
  noteText: { fontFamily: FONT, fontSize: 13.5, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-ink)', margin: '4px 0 0', whiteSpace: 'pre-line', overflowWrap: 'anywhere' },
  more: { border: 'none', background: 'none', padding: '12px 0 6px', cursor: 'pointer', fontFamily: FONT, fontSize: 13, fontWeight: 800, color: 'var(--bento-accent)' },

  question: { marginTop: 18 },
  questionText: { fontFamily: FONT, fontSize: 14.5, fontWeight: 700, lineHeight: 1.45, color: 'var(--bento-ink)', margin: '0 0 8px' },
  field: { width: '100%', boxSizing: 'border-box', border: 'none', borderRadius: 16, background: 'var(--bento-line)', padding: '13px 14px', fontFamily: FONT, fontSize: 16, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-ink)' },
  pin: { minHeight: 44, display: 'flex', alignItems: 'center', gap: 10, fontFamily: FONT, fontSize: 13, fontWeight: 600, color: 'var(--bento-ink)', cursor: 'pointer' },
  check: { width: 20, height: 20, margin: 0, flexShrink: 0, accentColor: 'var(--bento-accent)' },
  save: { minHeight: 18, fontFamily: FONT, fontSize: 12, fontWeight: 600, color: 'var(--bento-t3)', margin: '10px 2px 0' },
}
