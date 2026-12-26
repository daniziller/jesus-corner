// Folha "No original" da leitura: as palavras do versículo em hebraico
// (AT) ou grego (NT), com o sentido de cada uma, quantas vezes aparece na
// Bíblia e onde mais aparece; e os versículos ligados (referências
// cruzadas). Abre pela folha do versículo (VerseActionsSheet, em
// ReadingBlockView.jsx). É conteúdo fixo, sem IA: vale para todo mundo.
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { fetchBookText } from '../bible-text/bibleTextStore'
import { bookIndexFor, bookNameAt, languagePrefix, refLabel, refText, wordEntries, formatCount, glossLabel, keyWords, visibleWords, hiddenWordCount } from '../original/originalMath'
import { fetchOriginalWords, fetchLexicon, fetchCrossRefs } from '../original/originalStore'
import { pushPassage, popPassage } from '../original/passageMath'
import PassageLayer from './PassageLayer'

export default function OriginalWordsSheet({ lang, book, chapter, verses, versionId, onClose, onReadChapter }) {
  const L = (k, vars) => t(`reading.${k}`, vars, lang)
  const bookIndex = bookIndexFor(book)
  const [verse, setVerse] = useState(verses[0])
  const [tab, setTab] = useState('words')
  const [state, setState] = useState({ loading: true })
  const [open, setOpen] = useState(null)
  const [showAll, setShowAll] = useState(false)
  // Caminho da camada de passagem (PassageLayer): vazio = fechada.
  const [passages, setPassages] = useState([])
  const openPassage = ref => setPassages(stack => pushPassage(stack, ref))

  useEffect(() => {
    let alive = true
    setState({ loading: true })
    setOpen(null)
    setShowAll(false)
    Promise.all([
      fetchOriginalWords(bookIndex, chapter, verse),
      fetchLexicon(bookIndex, lang),
      fetchCrossRefs(bookIndex, chapter, verse),
    ]).then(([words, lexicon, xrefs]) => {
      if (alive) setState({ loading: false, entries: wordEntries(words, lexicon, [bookIndex, chapter, verse]), xrefs })
    }).catch(() => { if (alive) setState({ loading: false, error: true }) })
    return () => { alive = false }
  }, [bookIndex, chapter, verse, lang])

  const rtl = languagePrefix(bookIndex) === 'H'
  const title = `${bookNameAt(bookIndex, lang)} ${chapter}:${verse}`

  return createPortal(
    <div className="folha-veu" style={styles.backdrop} onClick={onClose}>
      <div className="folha-painel" style={styles.sheet} onClick={e => e.stopPropagation()} role="dialog" aria-label={L('originalTitle')}>
        <div style={styles.handleWrap}><div className="folha-alca" style={styles.handle} /></div>
        <div style={styles.headRow}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={styles.kicker}>{L(rtl ? 'originalHebrew' : 'originalGreek')}</p>
            <p style={styles.title}>{title}</p>
          </div>
          <button type="button" style={styles.close} onClick={onClose} aria-label={L('originalClose')}>
            <AppIcon name="X" size={18} color="var(--bento-t2)" />
          </button>
        </div>

        {verses.length > 1 && (
          <div style={styles.chips}>
            {verses.slice(0, 12).map(v => (
              <button key={v} type="button" onClick={() => setVerse(v)} aria-pressed={v === verse}
                style={{ ...styles.chip, ...(v === verse ? styles.chipOn : {}) }}>
                {chapter}:{v}
              </button>
            ))}
          </div>
        )}

        <div style={styles.tabs} role="tablist">
          {['words', 'links'].map(k => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              style={{ ...styles.tab, ...(tab === k ? styles.tabOn : {}) }}>
              {L(k === 'words' ? 'originalTabWords' : 'originalTabLinks')}
            </button>
          ))}
        </div>

        {state.loading && <p style={styles.muted}>{L('originalLoading')}</p>}
        {state.error && <p style={styles.muted}>{L('originalError')}</p>}

        {!state.loading && !state.error && tab === 'words' && (
          state.entries.length === 0
            ? <p style={styles.muted}>{L('originalEmpty')}</p>
            : <WordsTab entries={state.entries} lang={lang} rtl={rtl} versionId={versionId}
                open={open} setOpen={setOpen} showAll={showAll} setShowAll={setShowAll} L={L} onOpen={openPassage} />
        )}

        {!state.loading && !state.error && tab === 'links' && (
          state.xrefs.length === 0
            ? <p style={styles.muted}>{L('originalNoLinks')}</p>
            : <RefList refs={state.xrefs} lang={lang} versionId={versionId} onOpen={openPassage} />
        )}

        {/* Crédito exigido pelas licenças CC BY (STEPBible pede o link para o repositório dos dados). */}
        <p style={styles.credit}>
          {L('originalCreditText')}{' '}
          <a href="https://STEPBible.github.io/STEPBible-Data" target="_blank" rel="noreferrer" style={styles.creditLink}>STEPBible.org</a>
          {' '}(Tyndale House), CC BY. {L('originalCreditLinks')}{' '}
          <a href="https://www.openbible.info/labs/cross-references/" target="_blank" rel="noreferrer" style={styles.creditLink}>OpenBible.info</a>, CC BY.
        </p>
      </div>
      {passages.length > 0 && (
        <PassageLayer lang={lang} versionId={versionId} stack={passages}
          onBack={() => setPassages(popPassage)} onClose={() => setPassages([])}
          onOpen={openPassage} onReadChapter={onReadChapter} />
      )}
    </div>,
    document.body,
  )
}

// Primeiro as palavras-chave explicadas; depois palavra por palavra, sem
// as palavras de função (que aparecem se a pessoa pedir).
function WordsTab({ entries, lang, rtl, versionId, open, setOpen, showAll, setShowAll, L, onOpen }) {
  const keys = keyWords(entries)
  const words = visibleWords(entries, showAll)
  const hidden = hiddenWordCount(entries)
  const toggle = id => setOpen(open === id ? null : id)
  return (
    <>
      {keys.length > 0 && (
        <>
          <p style={styles.sectionLabel}>{L('originalKeyWords')}</p>
          <div style={{ ...styles.list, marginBottom: 18 }}>
            {keys.map(e => (
              <WordRow key={`k${e.strong}`} entry={e} lang={lang} rtl={rtl} versionId={versionId} onOpen={onOpen} highlight
                open={open === `k${e.strong}`} onToggle={() => toggle(`k${e.strong}`)} L={L} />
            ))}
          </div>
        </>
      )}
      <p style={styles.sectionLabel}>{L('originalWordByWord')}</p>
      <div style={styles.list}>
        {words.map(e => {
          const i = entries.indexOf(e)
          return (
            <WordRow key={`w${i}`} entry={e} lang={lang} rtl={rtl} versionId={versionId} onOpen={onOpen}
              open={open === `w${i}`} onToggle={() => toggle(`w${i}`)} L={L} />
          )
        })}
      </div>
      {hidden > 0 && (
        <button type="button" style={styles.showAll} onClick={() => setShowAll(!showAll)}>
          {showAll ? L('originalHideSmall') : L('originalShowSmall', { n: hidden })}
        </button>
      )}
    </>
  )
}

function WordRow({ entry, lang, rtl, versionId, open, onToggle, L, onOpen, highlight = false }) {
  return (
    <div style={styles.word}>
      <button type="button" style={styles.wordBtn} onClick={onToggle} aria-expanded={open}>
        <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
          <span style={styles.gloss}>{glossLabel(entry.gloss) ?? '—'}</span>
          <span style={styles.translit}>{entry.translit}</span>
        </span>
        <span dir={rtl ? 'rtl' : 'ltr'} lang={rtl ? 'he' : 'grc'} style={styles.orig}>{entry.word}</span>
        <AppIcon name={open ? 'ChevronUp' : 'ChevronDown'} size={16} color="var(--bento-t3)" />
      </button>
      {highlight && entry.explanation && <p style={styles.explanation}>{entry.explanation}</p>}
      {open && (
        <div style={styles.wordMore}>
          {entry.lemma && (
            <p style={styles.lemma}>
              {L('originalLemma')} <span dir={rtl ? 'rtl' : 'ltr'} style={styles.lemmaOrig}>{entry.lemma}</span>
              {entry.lemmaTranslit ? ` (${entry.lemmaTranslit})` : ''}
              {entry.strong ? <span style={styles.strong}> · Strong {entry.strong.replace(/^([HG])0*/, '$1')}</span> : null}
            </p>
          )}
          {entry.count > 0 && (
            <p style={styles.count}>
              {entry.count === 1 ? L('originalCountOne') : L('originalCountMany', { n: formatCount(entry.count, lang) })}
            </p>
          )}
          {entry.refs.length > 0 && (
            <>
              <p style={styles.subLabel}>{L('originalAlsoIn')}</p>
              <RefList refs={entry.refs} lang={lang} versionId={versionId} onOpen={onOpen} compact />
            </>
          )}
        </div>
      )}
    </div>
  )
}

// Referências com o texto da versão que a pessoa está lendo.
function RefList({ refs, lang, versionId, onOpen, compact = false }) {
  const [texts, setTexts] = useState({})
  const key = useMemo(() => refs.map(r => r.join('.')).join('|'), [refs])
  useEffect(() => {
    let alive = true
    refs.forEach(r => {
      const name = bookNameAt(r[0], lang)
      fetchBookText(versionId, name)
        .then(chapters => { if (alive) setTexts(prev => ({ ...prev, [r.join('.')]: refText(chapters, r) })) })
        .catch(() => {})
    })
    return () => { alive = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, versionId, lang])
  return (
    <div style={compact ? styles.refsCompact : styles.list}>
      {refs.map(r => (
        <button key={r.join('.')} type="button" style={compact ? styles.refCompact : styles.ref} onClick={() => onOpen(r)}>
          <span style={styles.refHead}>
            <span style={styles.refLabel}>{refLabel(r, lang)}</span>
            <AppIcon name="ChevronRight" size={14} strokeWidth={2} color="var(--bento-t3)" />
          </span>
          {texts[r.join('.')] && <span style={styles.refText}>{texts[r.join('.')]}</span>}
        </button>
      ))}
    </div>
  )
}

const font = 'var(--font-bento)'
const styles = {
  backdrop: { position: 'fixed', inset: 0, zIndex: 201, background: 'rgba(26,23,20,.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' },
  sheet: { width: '100%', maxWidth: 'var(--max-width)', background: 'var(--bento-bg)', borderRadius: '32px 32px 0 0', padding: '0 20px calc(20px + var(--safe-bottom))', maxHeight: '86vh', overflowY: 'auto', fontFamily: font },
  handleWrap: { display: 'flex', justifyContent: 'center', padding: '14px 0 6px' },
  handle: { width: 44, height: 5, borderRadius: 99, background: '#D6CFC7' },
  headRow: { display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 12 },
  kicker: { fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: '4px 0 2px' },
  title: { fontSize: 17, fontWeight: 800, color: 'var(--bento-ink)', margin: 0 },
  close: { width: 36, height: 36, borderRadius: 12, border: 'none', background: 'var(--bento-card)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 },
  chips: { display: 'flex', gap: 6, overflowX: 'auto', marginBottom: 12, paddingBottom: 2 },
  chip: { flexShrink: 0, border: 'none', borderRadius: 99, padding: '6px 12px', background: 'var(--bento-card)', color: 'var(--bento-t2)', fontFamily: font, fontSize: 12.5, fontWeight: 700, cursor: 'pointer' },
  chipOn: { background: 'var(--bento-ink)', color: '#fff' },
  tabs: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, padding: 4, borderRadius: 14, background: 'var(--bento-card)', marginBottom: 14 },
  tab: { border: 'none', borderRadius: 10, padding: '9px 0', background: 'transparent', color: 'var(--bento-t2)', fontFamily: font, fontSize: 13, fontWeight: 700, cursor: 'pointer' },
  tabOn: { background: 'var(--bento-ink)', color: '#fff' },
  muted: { fontSize: 13.5, color: 'var(--bento-t3)', margin: '18px 0', textAlign: 'center' },
  list: { display: 'flex', flexDirection: 'column', gap: 8 },
  word: { background: 'var(--bento-card)', borderRadius: 16, overflow: 'hidden' },
  sectionLabel: { fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '0 0 8px' },
  explanation: { fontSize: 13.5, lineHeight: 1.55, color: 'var(--bento-t2)', margin: '-4px 14px 0', paddingBottom: 14 },
  showAll: { display: 'block', margin: '12px auto 0', border: 'none', background: 'transparent', color: 'var(--bento-accent)', fontFamily: font, fontSize: 13, fontWeight: 700, cursor: 'pointer', padding: 8 },
  wordBtn: { display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: '12px 14px', border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: font },
  gloss: { display: 'block', fontSize: 14.5, fontWeight: 700, color: 'var(--bento-ink)' },
  translit: { display: 'block', fontSize: 12, fontWeight: 500, fontStyle: 'italic', color: 'var(--bento-t3)', marginTop: 2 },
  orig: { fontFamily: '"SBL Hebrew", "Noto Serif Hebrew", "Noto Serif", "Times New Roman", serif', fontSize: 21, color: 'var(--bento-ink)', flexShrink: 0 },
  wordMore: { padding: '0 14px 14px', borderTop: '1px solid var(--bento-bg)' },
  lemma: { fontSize: 13, color: 'var(--bento-t2)', margin: '10px 0 4px' },
  lemmaOrig: { fontFamily: '"SBL Hebrew", "Noto Serif Hebrew", "Noto Serif", serif', fontSize: 16, color: 'var(--bento-ink)' },
  strong: { color: 'var(--bento-t3)' },
  count: { fontSize: 13, fontWeight: 700, color: 'var(--bento-accent)', margin: '0 0 10px' },
  subLabel: { fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '6px 0 8px' },
  refsCompact: { display: 'flex', flexDirection: 'column', gap: 10 },
  ref: { display: 'block', width: '100%', border: 'none', background: 'var(--bento-card)', borderRadius: 16, padding: '12px 14px', textAlign: 'left', fontFamily: font, cursor: 'pointer' },
  refCompact: { display: 'block', width: '100%', padding: 0, border: 'none', background: 'transparent', textAlign: 'left', fontFamily: font, cursor: 'pointer' },
  refHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  refLabel: { fontSize: 12.5, fontWeight: 800, color: 'var(--bento-ink)' },
  refText: { display: 'block', fontSize: 13.5, lineHeight: 1.5, color: 'var(--bento-t2)', marginTop: 3 },
  creditLink: { color: 'var(--bento-t3)', textDecoration: 'underline' },
  credit: { fontSize: 11, lineHeight: 1.5, color: 'var(--bento-t4)', margin: '18px 0 0', textAlign: 'center' },
}
