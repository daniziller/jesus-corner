// Camada de passagem: tocar numa referência (versículos ligados, "onde mais
// aparece", as ligações do estudo do capítulo) abre aquele capítulo POR CIMA
// do que a pessoa estava lendo, já com o trecho destacado. A leitura fica
// intacta por baixo. "Voltar" desfaz um passo (o caminho fica em `stack`,
// ver passageMath.js) e o X fecha tudo de uma vez, devolvendo a pessoa
// exatamente onde tocou. Embaixo do texto, as ligações do trecho aberto
// também são tocáveis — é assim que o caminho cresce.
// Quem abre guarda a pilha (OriginalWordsSheet, ChapterStudySheet); aqui só
// se desenha a passagem do topo. O texto vem do arquivo do livro já guardado
// no aparelho (fetchBookText), então abre na hora e funciona offline.
// Os cliques não sobem para a folha de baixo (o portal ainda é filho dela
// na árvore do React): tocar fora fecha só a camada.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../i18n'
import AppIcon from '../icons/AppIcon'
import { fetchBookText, groupIntoParagraphs } from '../bible-text/bibleTextStore'
import { bookNameAt, refLabel } from '../original/originalMath'
import { fetchCrossRefs } from '../original/originalStore'
import { highlightRange, inHighlight } from '../original/passageMath'

export default function PassageLayer({ lang, versionId, stack, onBack, onClose, onOpen, onReadChapter }) {
  const L = (k, vars) => t(`reading.${k}`, vars, lang)
  const ref = stack[stack.length - 1]
  const [state, setState] = useState({ loading: true })
  const [links, setLinks] = useState([])
  const bodyRef = useRef(null)
  const key = ref ? ref.join('.') : ''

  useEffect(() => {
    if (!ref) return undefined
    let alive = true
    setState({ loading: true })
    setLinks([])
    fetchBookText(versionId, bookNameAt(ref[0], lang))
      .then(chapters => { if (alive) setState({ loading: false, chapter: chapters?.[String(ref[1])] ?? null }) })
      .catch(() => { if (alive) setState({ loading: false, error: true }) })
    fetchCrossRefs(ref[0], ref[1], ref[2])
      .then(list => { if (alive) setLinks(list) })
      .catch(() => {})
    return () => { alive = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, versionId, lang])

  // Rola até o trecho destacado assim que o capítulo aparece (e a cada passo).
  useLayoutEffect(() => {
    if (state.loading || !bodyRef.current) return
    const first = bodyRef.current.querySelector('[data-destaque="1"]')
    if (first) bodyRef.current.scrollTop = Math.max(0, first.offsetTop - 90)
    else bodyRef.current.scrollTop = 0
  }, [state, key])

  if (!ref) return null
  const range = highlightRange(ref)
  const title = refLabel(ref, lang)
  const canGoBack = stack.length > 1

  return createPortal(
    <div className="folha-veu" style={styles.backdrop} onClick={e => { e.stopPropagation(); onClose() }}>
      <div className="folha-painel" style={styles.panel} onClick={e => e.stopPropagation()} role="dialog" aria-label={title}>
        <div style={styles.header}>
          <button type="button" style={styles.iconBtn} onClick={onBack} aria-label={canGoBack ? L('passageBack') : L('passageClose')} data-voltar="">
            <AppIcon name="ChevronLeft" size={18} strokeWidth={2} color="var(--bento-ink)" />
          </button>
          <div style={styles.headText}>
            {canGoBack && <p style={styles.kicker}>{L('passageSteps', { n: stack.length })}</p>}
            <p style={styles.title}>{title}</p>
          </div>
          <button type="button" style={styles.iconBtn} onClick={onClose} aria-label={L('passageClose')}>
            <AppIcon name="X" size={16} strokeWidth={2} color="var(--bento-ink)" />
          </button>
        </div>

        <div ref={bodyRef} style={styles.body}>
          {state.loading && <p style={styles.muted}>{L('originalLoading')}</p>}
          {state.error && <p style={styles.muted}>{L('originalError')}</p>}
          {!state.loading && !state.error && state.chapter && (
            <div style={styles.textCard}>
              <p style={styles.chapterLabel}>{bookNameAt(ref[0], lang)} {ref[1]}</p>
              {groupIntoParagraphs(state.chapter).map(par => (
                <p key={par[0]} style={styles.paragraph}>
                  {par.map(v => {
                    const spanEnd = state.chapter.spans?.[String(v)] ?? v
                    const on = inHighlight(range, v, spanEnd)
                    return (
                      <span key={v} data-destaque={on ? '1' : undefined} style={on ? styles.verseOn : undefined}>
                        <sup style={styles.verseNum}>{spanEnd > v ? `${v}-${spanEnd}` : v}</sup>
                        {state.chapter.verses[String(v)]}{' '}
                      </span>
                    )
                  })}
                </p>
              ))}
            </div>
          )}

          {links.length > 0 && (
            <>
              <p style={styles.sectionLabel}>{L('passageLinks', { ref: `${bookNameAt(ref[0], lang)} ${ref[1]}:${ref[2]}` })}</p>
              <div style={styles.links}>
                {links.map(r => (
                  <button key={r.join('.')} type="button" style={styles.linkBtn} onClick={() => onOpen(r)}>
                    <span>{refLabel(r, lang)}</span>
                    <AppIcon name="ChevronRight" size={15} strokeWidth={2} color="var(--bento-t3)" />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {onReadChapter && (
          <div style={styles.footer}>
            <button type="button" style={styles.readBtn} onClick={() => onReadChapter(ref)}>
              <AppIcon name="BookOpen" size={16} strokeWidth={2} color="#fff" />
              <span>{L('passageRead')}</span>
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}

const font = 'var(--font-bento)'
const styles = {
  backdrop: { position: 'fixed', inset: 0, zIndex: 230, background: 'rgba(26,23,20,.35)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' },
  panel: { width: '100%', maxWidth: 'var(--max-width)', height: '92vh', background: 'var(--bento-bg)', borderRadius: '28px 28px 0 0', display: 'flex', flexDirection: 'column', fontFamily: font, overflow: 'hidden' },
  header: { display: 'flex', alignItems: 'center', gap: 10, padding: '16px 16px 10px' },
  headText: { flex: 1, minWidth: 0 },
  kicker: { fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '0 0 1px' },
  title: { fontSize: 16.5, fontWeight: 800, color: 'var(--bento-ink)', margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  iconBtn: { width: 38, height: 38, borderRadius: 12, border: 'none', background: 'var(--bento-card)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 },
  body: { flex: 1, overflowY: 'auto', padding: '4px 16px 20px', position: 'relative' },
  muted: { fontSize: 13.5, color: 'var(--bento-t3)', margin: '24px 0', textAlign: 'center' },
  textCard: { background: 'var(--bento-card)', borderRadius: 20, padding: '16px 16px 6px' },
  chapterLabel: { fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '0 0 8px' },
  paragraph: { fontSize: 16, lineHeight: 1.7, color: 'var(--bento-ink)', margin: '0 0 12px' },
  verseNum: { fontSize: 10.5, fontWeight: 800, color: 'var(--bento-t3)', marginRight: 3 },
  verseOn: { background: 'var(--bento-mark)', borderRadius: 4, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone', padding: '1px 2px' },
  sectionLabel: { fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: '18px 0 8px' },
  links: { display: 'flex', flexDirection: 'column', gap: 6 },
  linkBtn: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', padding: '12px 14px', border: 'none', borderRadius: 14, background: 'var(--bento-card)', color: 'var(--bento-ink)', fontFamily: font, fontSize: 14, fontWeight: 700, cursor: 'pointer', textAlign: 'left' },
  footer: { padding: '10px 16px calc(12px + var(--safe-bottom))', borderTop: '1px solid var(--bento-divider)', background: 'var(--bento-bg)' },
  readBtn: { width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, border: 'none', borderRadius: 16, padding: '13px 0', background: 'var(--bento-ink)', color: '#fff', fontFamily: font, fontSize: 14.5, fontWeight: 800, cursor: 'pointer' },
}
