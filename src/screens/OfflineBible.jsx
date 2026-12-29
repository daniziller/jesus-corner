// OfflineBible.jsx — a Bíblia para quem abriu o app sem internet (botão de
// OfflineScreen.jsx). Só leitura: escolher o livro, o capítulo e ler. Nada
// aqui marca progresso, porque sem conexão o app não carregou a conta.
//
// No app de iPhone os textos vêm dentro do app. No navegador e no Android
// só há os livros já abertos com conexão (guardados pelo service worker,
// src/sw.js): os outros dizem que ainda não estão no aparelho.
import { useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { useBackHandler } from '../navigation/systemBack'
import { fetchBookText, groupIntoParagraphs } from '../bible-text/bibleTextStore'
import { verseLabel } from '../bible-text/versionChoice'
import { getSelectedVersionId } from '../bible-text/bibleVersionSelection'
import { findBibleVersion } from '../data/bibleVersions'
import { VERSES_PER_CHAPTER } from '../data/versiculosPorCapitulo'
import { orderedBibleBlocks, bookNameFor } from '../utils/progress'
import { FONT, ui } from './accountUi'

const BLOCKS = orderedBibleBlocks('ot_first')
const TESTAMENTS = [
  { key: 'oldTestament', books: BLOCKS.filter(b => b.id <= 4).flatMap(b => b.books) },
  { key: 'newTestament', books: BLOCKS.filter(b => b.id > 4).flatMap(b => b.books) },
]

export default function OfflineBible({ lang, onBack }) {
  const L = k => t(`offline.${k}`, undefined, lang)
  const [book, setBook] = useState(null) // nome em português, o id do livro
  const [chapter, setChapter] = useState(null)
  const [text, setText] = useState({ status: 'loading', chapters: null })
  const bodyRef = useRef(null)
  const version = findBibleVersion(getSelectedVersionId(lang))
  const total = book ? VERSES_PER_CHAPTER[book].length : 0

  function back() {
    if (chapter && total > 1) setChapter(null)
    else if (book) { setChapter(null); setBook(null) }
    else onBack()
  }
  useBackHandler(back)

  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = 0 }, [book, chapter])
  useEffect(() => {
    if (!book) return undefined
    let alive = true
    setText({ status: 'loading', chapters: null })
    fetchBookText(version.id, book)
      .then(chapters => { if (alive) setText({ status: 'ready', chapters }) })
      .catch(() => { if (alive) setText({ status: 'error', chapters: null }) })
    return () => { alive = false }
  }, [version.id, book])

  function openBook(name) {
    setBook(name)
    setChapter(VERSES_PER_CHAPTER[name].length === 1 ? 1 : null)
  }

  const bookName = book ? bookNameFor(book, lang) : ''
  const title = !book ? L('bibleTitle') : chapter ? `${bookName} ${chapter}` : bookName
  const current = text.chapters?.[String(chapter)]

  return (
    <div style={ui.screen}>
      <div style={s.header}>
        <button type="button" style={ui.backBtn} onClick={back} aria-label={t('a11y.goBack', undefined, lang)} data-voltar="">
          <AppIcon name="ChevronLeft" size={17} strokeWidth={2} color="var(--bento-ink)" />
        </button>
        <div style={{ minWidth: 0 }}>
          <h1 style={s.title}>{title}</h1>
          <p style={s.sub}>{chapter ? version.short : L(book ? 'pickChapter' : 'pickBook')}</p>
        </div>
      </div>

      <div ref={bodyRef} style={s.body}>
        <div style={s.col}>
          {!book && TESTAMENTS.map(group => (
            <section key={group.key} style={s.card}>
              <h2 style={s.groupTitle}>{L(group.key)}</h2>
              <div style={s.books}>
                {group.books.map(name => (
                  <button key={name} type="button" style={s.book} onClick={() => openBook(name)}>{bookNameFor(name, lang)}</button>
                ))}
              </div>
            </section>
          ))}

          {book && text.status === 'loading' && <p style={s.note} role="status">{L('loadingText')}</p>}
          {book && text.status === 'error' && (
            <div style={s.card} role="alert">
              <p style={s.missing}>{L('bookUnavailable')}</p>
              <button type="button" style={s.otherBook} onClick={() => { setChapter(null); setBook(null) }}>{L('otherBook')}</button>
            </div>
          )}

          {book && !chapter && text.status === 'ready' && (
            <div style={{ ...s.card, ...s.chapters }}>
              {Array.from({ length: total }, (_, i) => i + 1).map(n => (
                <button key={n} type="button" style={s.chapter} onClick={() => setChapter(n)}>{n}</button>
              ))}
            </div>
          )}

          {chapter && text.status === 'ready' && (
            <>
              <div style={s.card}>
                {groupIntoParagraphs(current).map((verses, i) => (
                  <p key={i} style={s.text}>
                    {verses.map((v, j) => (
                      <span key={v}>
                        {j > 0 && current.breaks?.[String(v)] === 'L' && <br />}
                        <sup style={s.verse}>{verseLabel(v, current)}</sup>
                        {current.verses[String(v)]}{' '}
                      </span>
                    ))}
                  </p>
                ))}
                <p style={s.attribution}>{version.attribution}</p>
              </div>
              <div style={s.nav}>
                <button type="button" style={{ ...s.navBtn, ...(chapter > 1 ? null : s.navOff) }} disabled={chapter <= 1} onClick={() => setChapter(chapter - 1)}>{L('previousChapter')}</button>
                <button type="button" style={{ ...s.navBtn, ...(chapter < total ? null : s.navOff) }} disabled={chapter >= total} onClick={() => setChapter(chapter + 1)}>{L('nextChapter')}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

const s = {
  header: { flex: 'none', display: 'flex', alignItems: 'center', gap: 12, padding: '22px 20px 12px', width: '100%', maxWidth: 680, margin: '0 auto', boxSizing: 'border-box' },
  title: { fontFamily: FONT, fontSize: 20, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-.6px', color: 'var(--bento-ink)', margin: 0 },
  sub: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.4, color: 'var(--bento-t3)', margin: '2px 0 0' },
  body: { flex: 1, minHeight: 0, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '0 20px calc(28px + var(--safe-bottom))' },
  col: { width: '100%', maxWidth: 640, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 10 },
  card: { borderRadius: 24, background: 'var(--bento-card)', padding: '18px 20px' },
  groupTitle: { fontFamily: FONT, fontSize: 15, fontWeight: 800, lineHeight: 1.2, color: 'var(--bento-ink)', margin: '0 0 10px' },
  books: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 },
  book: { minHeight: 44, border: 'none', borderRadius: 14, background: 'var(--bento-line)', padding: '8px 12px', textAlign: 'left', cursor: 'pointer', fontFamily: FONT, fontSize: 13.5, fontWeight: 700, lineHeight: 1.2, color: 'var(--bento-ink)' },
  chapters: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(48px, 1fr))', gap: 8 },
  chapter: { height: 48, border: 'none', borderRadius: 14, background: 'var(--bento-line)', cursor: 'pointer', fontFamily: FONT, fontSize: 15, fontWeight: 700, color: 'var(--bento-ink)' },
  text: { fontFamily: FONT, fontSize: 17, fontWeight: 500, lineHeight: 1.7, color: 'var(--bento-ink)', margin: '0 0 14px', whiteSpace: 'pre-line' },
  verse: { fontSize: 10.5, fontWeight: 800, color: 'var(--bento-t3)', marginRight: 4 },
  attribution: { fontFamily: FONT, fontSize: 11, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t4)', margin: '6px 0 0' },
  nav: { display: 'flex', gap: 10 },
  navBtn: { flex: 1, minHeight: 50, border: 'none', borderRadius: 16, background: 'var(--bento-ink)', cursor: 'pointer', fontFamily: FONT, fontSize: 13.5, fontWeight: 800, color: '#fff' },
  navOff: { opacity: 0.3, cursor: 'default' },
  note: { fontFamily: FONT, fontSize: 13.5, fontWeight: 500, color: 'var(--bento-t3)', margin: '12px 2px' },
  missing: { fontFamily: FONT, fontSize: 14, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-t2)', margin: '0 0 14px' },
  otherBook: { minHeight: 46, border: 'none', borderRadius: 14, background: 'var(--bento-ink)', padding: '0 18px', cursor: 'pointer', fontFamily: FONT, fontSize: 13.5, fontWeight: 800, color: '#fff' },
}
