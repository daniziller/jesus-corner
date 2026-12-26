// Estudo do capítulo: o contexto (quem escreveu, para quem, onde o capítulo
// se encaixa), o que observar no texto, ligações com outras partes da
// Bíblia e — quando cristãos sérios divergem sobre o trecho — as leituras
// diferentes, cada uma com seu melhor argumento. Abre pelo botão "Estudo do
// capítulo" da leitura (ReadingBlockView.jsx).
// Conteúdo fixo (public/bible-context/, ver scripts/build-chapter-study.mjs),
// escrito a partir de comentários de domínio público: não gasta IA ao abrir.
// Toda referência é tocável e abre na camada de passagem (PassageLayer), por
// cima desta folha; "Voltar" devolve a pessoa exatamente aqui.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { bookIndexFor, bookNameAt, refLabel } from '../original/originalMath'
import { fetchChapterStudy } from '../original/originalStore'
import { studyFor, observeRef, chaptersWithStudy } from '../original/chapterStudyMath'
import { pushPassage, popPassage } from '../original/passageMath'
import { VERSES_PER_CHAPTER } from '../data/versiculosPorCapitulo'
import PassageLayer from './PassageLayer'
import { markChapterStudied } from '../original/chapterStudyToday'

export default function ChapterStudySheet({ lang, book, chStart, chEnd, versionId, onClose, onReadChapter, countsAsStudied = false }) {
  const L = (k, vars) => t(`reading.${k}`, vars, lang)
  const bookIndex = bookIndexFor(book)
  const [state, setState] = useState({ loading: true })
  const [chapter, setChapter] = useState(chStart)
  const [passages, setPassages] = useState([])
  const openPassage = ref => ref && setPassages(stack => pushPassage(stack, ref))

  useEffect(() => {
    let alive = true
    fetchChapterStudy(bookIndex)
      .then(data => { if (alive) setState({ loading: false, data }) })
      .catch(() => { if (alive) setState({ loading: false, error: true }) })
    return () => { alive = false }
  }, [bookIndex])

  const chapters = state.data ? chaptersWithStudy(state.data, chStart, chEnd) : []
  const study = state.data ? studyFor(state.data, chapter, lang) : null
  const verseCount = VERSES_PER_CHAPTER[bookNameAt(bookIndex, 'pt')]?.[chapter - 1]
  const readings = study?.leituras
  // Abrir o estudo de um capítulo fica guardado por hoje: a Reflexão do
  // dia traz a pergunta dele (ver chapterStudyToday.js).
  const hasStudy = !!study
  useEffect(() => {
    // Só conta como "estudou hoje" (a 2ª pergunta da Reflexão vira a do
    // estudo) quando aberta na leitura ou no dia do estudo — não quando a
    // pessoa só espia na proposta ou no resumo final.
    if (hasStudy && countsAsStudied) markChapterStudied(bookNameAt(bookIndex, 'pt'), chapter)
  }, [hasStudy, countsAsStudied, bookIndex, chapter])

  return createPortal(
    <div className="folha-veu" style={styles.backdrop} onClick={onClose}>
      <div className="folha-painel" style={styles.sheet} onClick={e => e.stopPropagation()} role="dialog" aria-label={L('studyTitle')}>
        <div style={styles.handleWrap}><div className="folha-alca" style={styles.handle} /></div>
        <div style={styles.headRow}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={styles.kicker}>{L('studyTitle')}</p>
            <p style={styles.title}>{bookNameAt(bookIndex, lang)} {chapter}</p>
          </div>
          <button type="button" style={styles.close} onClick={onClose} aria-label={L('originalClose')}>
            <AppIcon name="X" size={16} strokeWidth={2} color="var(--bento-ink)" />
          </button>
        </div>

        {chapters.length > 1 && (
          <div style={styles.chips}>
            {chapters.map(c => (
              <button key={c} type="button" onClick={() => setChapter(c)} aria-pressed={c === chapter}
                style={{ ...styles.chip, ...(c === chapter ? styles.chipOn : null) }}>
                {L('studyChapter', { n: c })}
              </button>
            ))}
          </div>
        )}

        {state.loading && <p style={styles.muted}>{L('originalLoading')}</p>}
        {!state.loading && !study && <p style={styles.muted}>{L('studyEmpty')}</p>}

        {study && (
          <>
            <div style={styles.card}>
              <p style={styles.cardLabel}>{L('studyContext')}</p>
              <p style={styles.body}>{study.contexto}</p>
            </div>

            {study.observe?.length > 0 && (
              <>
                <p style={styles.sectionLabel}>{L('studyObserve')}</p>
                <div style={styles.list}>
                  {study.observe.map((o, i) => {
                    const ref = observeRef(o.versos, bookIndex, chapter, verseCount)
                    return (
                      <div key={i} style={styles.card}>
                        <button type="button" style={styles.verseTag} disabled={!ref} onClick={() => openPassage(ref)}>
                          {L('studyVerses', { v: o.versos })}
                        </button>
                        <p style={styles.body}>{o.texto}</p>
                      </div>
                    )
                  })}
                </div>
              </>
            )}

            {study.ligacoes?.length > 0 && (
              <>
                <p style={styles.sectionLabel}>{L('studyLinks')}</p>
                <div style={styles.list}>
                  {study.ligacoes.map((l, i) => (
                    <button key={i} type="button" style={styles.linkCard} onClick={() => openPassage(l.ref)}>
                      <span style={styles.linkHead}>
                        <span style={styles.linkLabel}>{L('studyVerses', { v: l.de })} → {refLabel(l.ref, lang)}</span>
                        <AppIcon name="ChevronRight" size={15} strokeWidth={2} color="var(--bento-t3)" />
                      </span>
                      <span style={styles.linkWhy}>{l.porque}</span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {readings && (
              <>
                <p style={styles.sectionLabel}>{L('studyReadings')}</p>
                <div style={styles.sandCard}>
                  <p style={styles.question}>{readings.pergunta}</p>
                  <p style={styles.sandLabel}>{L('studyCommon')}</p>
                  <p style={styles.sandBody}>{readings.comum}</p>
                </div>
                <div style={styles.list}>
                  {readings.visoes.map((v, i) => (
                    <div key={i} style={styles.card}>
                      <p style={styles.viewName}>{v.nome}</p>
                      <p style={styles.body}>{v.resumo}</p>
                      <p style={styles.who}>{v.quem}</p>
                      {v.apoio?.length > 0 && (
                        <div style={styles.supportRow}>
                          {v.apoio.map(r => (
                            <button key={r.join('.')} type="button" style={styles.supportChip} onClick={() => openPassage(r)}>
                              {refLabel(r, lang)}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}

            <p style={styles.credit}>
              {study.sources.length > 0 && <>{L('studySources', { list: study.sources.join(', ') })}{' '}</>}
              {L('studyLinksCredit')}{' '}
              <a href="https://www.openbible.info/labs/cross-references/" target="_blank" rel="noreferrer" style={styles.creditLink}>OpenBible.info</a>, CC BY.{' '}
              {L('studyNote')}
            </p>
          </>
        )}
      </div>
      {passages.length > 0 && (
        <PassageLayer lang={lang} versionId={versionId} stack={passages}
          onBack={() => setPassages(popPassage)} onClose={() => setPassages([])} onOpen={openPassage} onReadChapter={onReadChapter} />
      )}
    </div>,
    document.body,
  )
}

const font = 'var(--font-bento)'
const styles = {
  backdrop: { position: 'fixed', inset: 0, zIndex: 201, background: 'rgba(26,23,20,.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' },
  sheet: { width: '100%', maxWidth: 'var(--max-width)', background: 'var(--bento-bg)', borderRadius: '32px 32px 0 0', padding: '0 20px calc(20px + var(--safe-bottom))', maxHeight: '90vh', overflowY: 'auto', fontFamily: font },
  handleWrap: { display: 'flex', justifyContent: 'center', padding: '14px 0 6px' },
  handle: { width: 44, height: 5, borderRadius: 99, background: '#D6CFC7' },
  headRow: { display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 12 },
  kicker: { fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--bento-accent)', margin: '4px 0 2px' },
  title: { fontSize: 19, fontWeight: 800, color: 'var(--bento-ink)', margin: 0 },
  close: { width: 36, height: 36, borderRadius: 12, border: 'none', background: 'var(--bento-card)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 },
  chips: { display: 'flex', gap: 6, overflowX: 'auto', marginBottom: 12, paddingBottom: 2 },
  chip: { flexShrink: 0, border: 'none', borderRadius: 99, padding: '6px 12px', background: 'var(--bento-card)', color: 'var(--bento-t2)', fontFamily: font, fontSize: 12.5, fontWeight: 700, cursor: 'pointer' },
  chipOn: { background: 'var(--bento-ink)', color: '#fff' },
  muted: { fontSize: 13.5, color: 'var(--bento-t3)', margin: '18px 0', textAlign: 'center' },
  card: { background: 'var(--bento-card)', borderRadius: 18, padding: '14px 16px' },
  cardLabel: { fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '0 0 6px' },
  body: { fontSize: 14.5, lineHeight: 1.55, color: 'var(--bento-t2)', margin: 0 },
  sectionLabel: { fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '20px 0 8px' },
  list: { display: 'flex', flexDirection: 'column', gap: 8 },
  verseTag: { display: 'inline-block', border: 'none', background: 'transparent', padding: 0, margin: '0 0 4px', fontFamily: font, fontSize: 12, fontWeight: 800, color: 'var(--bento-now-text)', cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3 },
  linkCard: { display: 'block', width: '100%', border: 'none', borderRadius: 18, padding: '14px 16px', background: 'var(--bento-card)', textAlign: 'left', fontFamily: font, cursor: 'pointer' },
  linkHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 },
  linkLabel: { fontSize: 12.5, fontWeight: 800, color: 'var(--bento-now-text)' },
  linkWhy: { display: 'block', fontSize: 14.5, lineHeight: 1.55, color: 'var(--bento-t2)' },
  sandCard: { background: 'var(--bento-sand)', borderRadius: 18, padding: '14px 16px', marginBottom: 8 },
  question: { fontSize: 16, fontWeight: 800, lineHeight: 1.35, color: 'var(--bento-sand-ink-strong)', margin: '0 0 10px' },
  sandLabel: { fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--bento-sand-label)', margin: '0 0 4px' },
  sandBody: { fontSize: 14, lineHeight: 1.55, color: 'var(--bento-sand-ink-strong)', margin: 0 },
  viewName: { fontSize: 15.5, fontWeight: 800, color: 'var(--bento-ink)', margin: '0 0 4px' },
  who: { fontSize: 12.5, lineHeight: 1.5, color: 'var(--bento-t3)', margin: '8px 0 0' },
  supportRow: { display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  supportChip: { border: 'none', borderRadius: 99, padding: '5px 10px', background: 'var(--bento-mark)', color: 'var(--bento-now-text)', fontFamily: font, fontSize: 12, fontWeight: 800, cursor: 'pointer' },
  creditLink: { color: 'var(--bento-t3)', textDecoration: 'underline' },
  credit: { fontSize: 11, lineHeight: 1.55, color: 'var(--bento-t4)', margin: '18px 0 0' },
}
