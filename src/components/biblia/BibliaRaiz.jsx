// BibliaRaiz.jsx — a raiz da aba Bíblia (handoff-biblia-52, B1): busca,
// progresso geral, o cartão preto "continuar", os dois testamentos e os
// livros do testamento selecionado, por bloco, com o nome por extenso.
// Substitui 39a e 39b (a lista de livros deixou de ser uma tela à parte).
//
// A pessoa navega pelo próprio progresso: cada livro é uma pastilha que
// enche na cor do seu bloco. Nada é contado aqui — o progresso vem de
// computeBibleProgress (o mesmo da roda e da estante), calculado UMA vez
// por mudança de capítulos lidos; trocar de testamento só troca a lista.
// As frases e os estados vêm de src/biblia/bibliaMath.js.
//
// Navegação (tudo por props, quem chama é o JourneyScreen): campo de
// busca → busca; cartão de progresso → Sua Bíblia; "Ler" → a sessão do
// plano (o único caminho desta aba que conta no plano); linha da leitura
// livre → a leitura naquele capítulo; pastilha → o livro.
//
// `sessionTitle`: undefined enquanto os dias do plano carregam (o cartão
// preto fica em esqueleto), null sem sessão hoje, ou o trecho.
//
// Ler | Ouvir (Bíblia em áudio, 2026-12-09): em português, a chave no topo
// troca a raiz pro modo Ouvir — no lugar da busca, do progresso e do
// cartão "continuar" entra o cartão do áudio (Continuar ouvindo / Ouvindo
// agora / Comece a ouvir; sem Premium, o cadeado) e cada pastilha abre a
// folha de capítulos para ouvir (EscutaCapitulosSheet). A escolha fica
// salva no aparelho. Em inglês a chave não aparece (sem gravação
// autorizada) e a raiz é sempre a de ler.
import { useMemo, useState } from 'react'
import { useIsWide } from '../../utils/useIsDesktop'
import { useBibleListen } from '../../audio/BibleListenProvider'
import { formatClock, listenProgress } from '../../audio/escutaMath'
import EscutaCapitulosSheet from '../escuta/EscutaCapitulosSheet'
import PremiumLockCard from '../PremiumLockCard'
import { bookNameFor } from '../../utils/progress'
import { t } from '../../i18n'
import AppIcon from '../../icons/AppIcon'
import BibleVersionChip from '../bible/BibleVersionChip'
import { blockColorVar, blockToneVar } from '../../data/gamificationBlocks'
import { computeBibleProgress } from '../../gamification/bibleProgressMath'
import { getTestamentChoice, setTestamentChoice } from '../../bible/testamentChoiceStore'
import {
  testaments, blockName, blocksOfTestament, initialTestament, testamentProgress, testamentTexts,
  progressCardTexts, blockBarSegments, blockBooksCount, bookTile, continueCard,
} from '../../biblia/bibliaMath'

const FONT = 'var(--font-bento)'

function activate(fn) {
  return e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn?.() } }
}

export default function BibliaRaiz({
  lang, completedSet, versionId, compareId = null, onChangeVersion, onChangeCompare, sessionTitle, free, currentBook,
  onOpenSearch, onOpenSuaBiblia, onRead, onOpenFree, onOpenBook, onNavigate,
}) {
  // No laptop: a busca, o progresso, o "continuar" e os testamentos numa
  // coluna que acompanha a rolagem; os livros na outra, três por linha.
  const wide = useIsWide()
  const listen = useBibleListen()
  const [modeChoice, setModeChoice] = useState(() => readMode())
  const listening = listen.available && modeChoice === 'listen'
  const [sheetBook, setSheetBook] = useState(null)
  function chooseMode(m) {
    setModeChoice(m)
    try { localStorage.setItem(MODE_KEY, m) } catch { /* sem storage */ }
  }
  function openBook(nome) {
    if (!listening) return onOpenBook?.(nome)
    if (!listen.allowed) return onNavigate?.('upgrade')
    setSheetBook(nome)
  }
  const E = (k, vars) => t(`escuta.${k}`, vars, lang)
  const progress = useMemo(() => computeBibleProgress(completedSet), [completedSet])
  const [testament, setTestament] = useState(() => initialTestament(getTestamentChoice(), currentBook))
  function selectTestament(id) {
    setTestament(id)
    setTestamentChoice(id)
  }

  const B = (k, vars) => t(`bibliaTx.${k}`, vars, lang)
  const TESTAMENTS = testaments(lang)
  const card = useMemo(() => progressCardTexts(progress, lang), [progress, lang])
  const segments = useMemo(() => blockBarSegments(progress), [progress])
  // As 66 pastilhas, montadas uma vez por mudança de progresso — a troca
  // de testamento só escolhe qual metade mostrar.
  const blocksByTestament = useMemo(() => Object.fromEntries(TESTAMENTS.map(t => [t.id, blocksOfTestament(t.id).map(block => ({
    block,
    bp: progress.porBloco.find(b => b.id === block.id),
    books: block.livros.map(l => ({ nome: l.nome, label: bookNameFor(l.nome, lang), ...bookTile(l.nome, progress.porLivro[l.nome], lang, bookNameFor(l.nome, lang)) })),
  }))])), [progress, lang]) // eslint-disable-line react-hooks/exhaustive-deps

  const loadingContinue = sessionTitle === undefined
  const cont = loadingContinue ? null : continueCard({ sessionTitle, free, lang, bookLabel: b => bookNameFor(b, lang) })

  const chaveModo = (
    listen.available && (
      <div style={wide ? s.modesWide : s.modes} role="tablist" aria-label={E('modeAria')}>
        {[['read', 'BookOpen', E('modeRead')], ['listen', 'Headphones', E('modeListen')]].map(([id, icon, text]) => {
          const on = (id === 'listen') === listening
          return (
            <button key={id} type="button" role="tab" aria-selected={on} style={{ ...s.mode, ...(wide ? s.modeWide : null), ...(on ? s.modeOn : null) }} onClick={() => chooseMode(id)}>
              <AppIcon name={icon} size={15} strokeWidth={2.2} color={on ? '#fff' : 'var(--bento-t3)'} />
              {text}
            </button>
          )
        })}
      </div>
    )
  )
  const busca = (
    <button type="button" style={s.search} onClick={onOpenSearch}>
      <AppIcon name="Search" size={17} strokeWidth={2} color="var(--bento-ink)" style={{ flexShrink: 0 }} />
      <span style={s.searchText}>{B('searchHint')}</span>
    </button>
  )
  const cartaoProgresso = (
    <div style={s.progressCard} role="button" tabIndex={0} aria-label={card.aria} onClick={onOpenSuaBiblia} onKeyDown={activate(onOpenSuaBiblia)}>
      <div style={s.progressTop} aria-hidden="true">
        <span style={s.progressPct}>{card.percent}</span>
        <div style={{ flex: 1, minWidth: 0, paddingBottom: 1 }}>
          <p style={s.progressChapters}>{card.chapters}</p>
          <p style={s.progressLine}>{card.line}</p>
        </div>
      </div>
      <div style={s.blockBar} aria-hidden="true">
        {segments.map(seg => (
          <div key={seg.id} style={{ ...s.blockBarSeg, flex: seg.flex, background: blockToneVar(seg.id) }}>
            {seg.started && <div style={{ ...s.blockBarFill, width: `${seg.ratio * 100}%`, background: blockColorVar(seg.id) }} />}
          </div>
        ))}
      </div>
    </div>
  )
  const continuar = (
    <>
    {loadingContinue && <div className="rb-context-skeleton" style={s.continueSkeleton} />}
    {cont && (
      <div style={s.continue}>
        {cont.sessionTitle ? (
          <div style={s.sessionRow}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={s.continueLabel}>{cont.label}</p>
              <p style={s.sessionTitle}>{cont.sessionTitle}</p>
            </div>
            <button type="button" style={s.readBtn} onClick={onRead}>
              {B('read')}
              <AppIcon name="ArrowRight" size={16} strokeWidth={2.2} color="var(--bento-ink)" />
            </button>
          </div>
        ) : (
          <button type="button" style={s.freeAlone} onClick={onOpenFree}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ ...s.continueLabel, display: 'block' }}>{cont.label}</span>
              <span style={{ ...s.sessionTitle, display: 'block' }}>{cont.free.passage}</span>
              {cont.free.verse && <span style={s.freeAloneVerse}>{B('verseN', { n: cont.free.verse })}</span>}
            </span>
            <AppIcon name="ChevronRight" size={14} strokeWidth={2.2} color="rgba(255,255,255,.5)" />
          </button>
        )}
        {cont.sessionTitle && cont.free && (
          <button type="button" style={s.freeRow} onClick={onOpenFree}>
            <span style={s.freeText}>
              {B('freeReadingLabel')} · <strong style={s.freeStrong}>{cont.free.passage}</strong>{cont.free.verse ? `, ${B('verseN', { n: cont.free.verse })}` : ''}
            </span>
            <AppIcon name="ChevronRight" size={14} strokeWidth={2.2} color="rgba(255,255,255,.5)" />
          </button>
        )}
      </div>
    )}
    </>
  )
  const testamentos = (
    <div style={wide ? s.testamentsWide : s.testaments} role="tablist" aria-label={B('testament')}>
      {TESTAMENTS.map(t => {
        const on = t.id === testament
        const tx = testamentTexts(testamentProgress(progress, t.id), lang)
        const tp = testamentProgress(progress, t.id)
        return (
          <button
            key={t.id} type="button" role="tab" aria-selected={on} aria-controls="biblia-livros"
            aria-label={B('testamentAria', { name: t.nome, pct: tx.percent, chapters: tx.chapters, remaining: tx.remaining })}
            style={{ ...s.testament, background: on ? 'var(--bento-ink)' : 'var(--bento-card)' }}
            onClick={() => selectTestament(t.id)}
          >
            <span style={{ ...s.testamentName, color: on ? '#fff' : 'var(--bento-ink)' }}>{t.linhas[0]}<br />{t.linhas[1]}</span>
            <span style={{ ...s.testamentPct, color: on ? 'var(--bento-accent)' : 'var(--bento-ink)' }}>
              {tx.percent} <span style={s.testamentPctWord}>{B('readWord')}</span>
            </span>
            <span style={{ ...s.testamentTrack, background: on ? 'rgba(255,255,255,.14)' : 'var(--bento-line)' }}>
              {tp.lidos > 0 && <span style={{ ...s.testamentFill, width: `${tp.percent}%` }} />}
            </span>
            <span style={{ ...s.testamentChapters, color: on ? 'rgba(255,255,255,.85)' : 'var(--bento-quote-ink)' }}>{tx.chapters}</span>
            <span style={{ ...s.testamentRemaining, color: on ? 'rgba(255,255,255,.55)' : 'var(--bento-t3)' }}>{tx.remaining}</span>
          </button>
        )
      })}
    </div>
  )
  const livros = (
    <div id="biblia-livros" role="tabpanel" style={s.blocks}>
      {blocksByTestament[testament].map(({ block, bp, books }) => (
        <div key={block.id} style={s.block}>
          <div style={s.blockHead}>
            <span style={{ ...s.blockSwatch, background: blockColorVar(block.id) }} />
            <span style={s.blockName}>{blockName(block.id, lang)}</span>
            <span style={{ ...s.blockCount, color: bp.livrosCompletos > 0 ? 'var(--bento-ink)' : 'var(--bento-t5)' }}>{blockBooksCount(bp, lang)}</span>
          </div>
          <div style={{ ...s.blockTrack, background: blockToneVar(block.id) }}>
            {bp.lidos > 0 && <div style={{ ...s.blockFill, width: `${(bp.lidos / bp.total) * 100}%`, background: blockColorVar(block.id) }} />}
          </div>
          <div style={wide ? s.booksWide : s.books}>
            {books.map(b => <Pastilha key={b.nome} book={b} blockId={block.id} onOpen={openBook} listening={listening} playing={listening && listen.current?.book === b.nome} />)}
          </div>
        </div>
      ))}
    </div>
  )
  const lado = listening
    ? <ListenCard lang={lang} listen={listen} onNavigate={onNavigate} />
    : <>{busca}{cartaoProgresso}{continuar}</>

  return (
    <div style={s.screen}>
      <div style={wide ? s.headerWide : s.header}>
        <p style={wide ? s.titleWide : s.title}>{B('title')}</p>
        {wide && chaveModo}
        <BibleVersionChip lang={lang} versionId={versionId} compareId={compareId} onChange={onChangeVersion} onChangeCompare={onChangeCompare} />
      </div>

      {wide ? (
        <div style={s.bodyWide}>
          <div className="biblia-lado" style={s.side}>{lado}{testamentos}</div>
          <div style={s.main}>{livros}</div>
        </div>
      ) : (
        <div style={s.body}>{chaveModo}{lado}{testamentos}{livros}</div>
      )}
      {sheetBook && <EscutaCapitulosSheet lang={lang} book={sheetBook} onClose={() => setSheetBook(null)} />}
    </div>
  )
}

const MODE_KEY = 'jc_biblia_mode'
function readMode() {
  try { return localStorage.getItem(MODE_KEY) === 'listen' ? 'listen' : 'read' } catch { return 'read' }
}

// O cartão preto do modo Ouvir: tocando/pausado agora → "Ouvindo agora" e
// abrir o player; parado com um ponto salvo → "Continuar ouvindo" de onde
// parou; nunca ouviu → "Comece a ouvir" em Gênesis 1. Sem Premium, o
// cadeado (leva à assinatura).
function ListenCard({ lang, listen, onNavigate }) {
  const E = (k, vars) => t(`escuta.${k}`, vars, lang)
  if (!listen.allowed) {
    return <PremiumLockCard lang={lang} onNavigate={onNavigate} title={E('lockTitle')} sub={E('lockSub')} />
  }
  const cur = listen.current
  const last = listen.last
  let label, title, line = null, ratio = null, btn, onPress
  if (cur) {
    label = E('nowLabel')
    title = `${bookNameFor(cur.book, lang)} ${cur.chapter}`
    line = listen.status === 'error' ? E('error') : listen.status === 'loading' ? E('loading') : E('version')
    ratio = listenProgress(listen.time, listen.duration)
    btn = E('openPlayer'); onPress = listen.openPlayer
  } else if (last) {
    label = E('continueLabel')
    title = `${bookNameFor(last.book, lang)} ${last.chapter}`
    line = last.time > 0 ? (last.duration ? E('stoppedAtOf', { time: formatClock(last.time), total: formatClock(last.duration) }) : E('stoppedAt', { time: formatClock(last.time) })) : E('version')
    ratio = last.duration ? listenProgress(last.time, last.duration) : null
    btn = E('continueBtn'); onPress = () => listen.resumeLast({ open: true })
  } else {
    label = E('startLabel')
    title = E('startTitle')
    line = E('version')
    btn = E('startBtn'); onPress = () => listen.play('Gênesis', 1, { open: true })
  }
  return (
    <>
      <div style={s.listenCard}>
        <p style={s.continueLabel}>{label}</p>
        <p style={s.sessionTitle}>{title}</p>
        {line && <p style={s.listenLine}>{line}</p>}
        {ratio != null && <div style={s.listenTrack} aria-hidden="true"><div style={{ ...s.listenFill, width: `${ratio * 100}%` }} /></div>}
        <button type="button" style={s.listenBtn} onClick={onPress}>
          <AppIcon name={cur ? 'AudioLines' : 'Play'} size={16} strokeWidth={2.2} color="var(--bento-ink)" fill={cur ? 'none' : 'var(--bento-ink)'} />
          {btn}
        </button>
      </div>
      <p style={s.listenHint}>{E('listenHint')}</p>
    </>
  )
}

// A pastilha de um livro: não começado (neutra), em andamento (borda na
// cor do bloco e uma faixa no tom, da esquerda, na proporção lida) ou
// completo (a cor do bloco). Nome sempre por extenso; se precisar, quebra.
function Pastilha({ book, blockId, onOpen, listening = false, playing = false }) {
  const cor = blockColorVar(blockId)
  const done = book.state === 'completo'
  const going = book.state === 'andamento'
  const style = done
    ? { ...s.tile, background: cor }
    : going ? { ...s.tile, background: 'var(--bento-card)', border: `2px solid ${cor}` } : { ...s.tile, background: 'var(--bento-line)' }
  return (
    <button type="button" style={style} aria-label={book.aria} onClick={() => onOpen?.(book.nome)}>
      {going && <span aria-hidden="true" style={{ ...s.tileStrip, width: `${book.ratio * 100}%`, background: blockToneVar(blockId) }} />}
      <span style={s.tileNameRow}>
        <span style={{ ...s.tileName, color: done ? '#fff' : 'var(--bento-ink)' }}>{book.label}</span>
        {done && <AppIcon name="Check" size={12} strokeWidth={1.7} absoluteStrokeWidth color="#fff" style={{ flexShrink: 0 }} />}
        {listening && <AppIcon name={playing ? 'AudioLines' : 'Headphones'} size={13} strokeWidth={2.2} color={done ? '#fff' : playing ? 'var(--bento-accent)' : 'var(--bento-t3)'} style={{ flexShrink: 0, marginLeft: 'auto' }} />}
      </span>
      <span style={{ ...s.tileSupport, fontWeight: going ? 700 : 600, color: done ? 'rgba(255,255,255,.75)' : going ? cor : 'var(--bento-t3)' }}>{book.support}</span>
    </button>
  )
}

const label = { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, lineHeight: 1, letterSpacing: '.13em', textTransform: 'uppercase' }
const s = {
  screen: { background: 'var(--bento-bg)', height: '100%', overflowY: 'auto', WebkitOverflowScrolling: 'touch' },
  header: { display: 'flex', alignItems: 'center', gap: 8, padding: '22px 20px 0' },
  title: { flex: 1, fontFamily: FONT, fontSize: 21, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.7px', color: 'var(--bento-ink)', margin: 0 },
  body: { padding: '16px 20px calc(var(--nav-height) + 24px + var(--escuta-mini-h, 0px))', display: 'flex', flexDirection: 'column', gap: 10 },
  headerWide: { display: 'flex', alignItems: 'center', gap: 12, padding: '36px 36px 0' },
  titleWide: { flex: 1, fontFamily: FONT, fontSize: 30, fontWeight: 800, lineHeight: 1.05, letterSpacing: '-1.1px', color: 'var(--bento-ink)', margin: 0 },
  bodyWide: { display: 'grid', gridTemplateColumns: 'minmax(300px, 1fr) minmax(0, 1.9fr)', gap: 28, alignItems: 'start', padding: '26px 36px calc(32px + var(--escuta-mini-h, 0px))' },
  side: { minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 },
  main: { minWidth: 0 },
  modesWide: { display: 'flex', gap: 4, background: 'var(--bento-card)', borderRadius: 16, padding: 4, flexShrink: 0 },
  modeWide: { flex: 'none', padding: '0 20px' },
  testamentsWide: { display: 'flex', gap: 8 },
  booksWide: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 },
  search: { height: 50, borderRadius: 17, border: 'none', background: 'var(--bento-card)', display: 'flex', alignItems: 'center', gap: 10, padding: '0 15px', cursor: 'pointer', textAlign: 'left', flexShrink: 0 },
  searchText: { flex: 1, fontFamily: FONT, fontSize: 14, fontWeight: 600, lineHeight: 1, color: 'var(--bento-t3)' },
  progressCard: { borderRadius: 24, background: 'var(--bento-card)', padding: '16px 18px 17px', cursor: 'pointer' },
  progressTop: { display: 'flex', alignItems: 'flex-end', gap: 12, marginBottom: 14 },
  progressPct: { fontFamily: FONT, fontSize: 40, fontWeight: 800, lineHeight: 0.85, letterSpacing: '-2px', color: 'var(--bento-ink)' },
  progressChapters: { fontFamily: FONT, fontSize: 12.5, fontWeight: 700, lineHeight: 1.3, color: 'var(--bento-ink)', margin: 0 },
  progressLine: { fontFamily: FONT, fontSize: 11.5, fontWeight: 500, lineHeight: 1.3, color: 'var(--bento-t3)', margin: 0 },
  blockBar: { display: 'flex', gap: 3 },
  blockBarSeg: { height: 8, borderRadius: 99, overflow: 'hidden', minWidth: 0 },
  blockBarFill: { height: '100%', minWidth: 5, borderRadius: 99 },
  continueSkeleton: { height: 126, borderRadius: 24, background: 'var(--bento-line)', flexShrink: 0 },
  continue: { borderRadius: 24, background: 'var(--bento-ink)', padding: '16px 18px 6px' },
  sessionRow: { display: 'flex', alignItems: 'center', gap: 12, paddingBottom: 14 },
  continueLabel: { ...label, color: 'var(--bento-accent)', margin: 0 },
  sessionTitle: { fontFamily: FONT, fontSize: 20, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.6px', color: '#fff', margin: '8px 0 0' },
  readBtn: { height: 44, padding: '0 16px', borderRadius: 15, border: 'none', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', gap: 7, fontFamily: FONT, fontSize: 13.5, fontWeight: 800, lineHeight: 1, color: 'var(--bento-ink)', cursor: 'pointer', flexShrink: 0 },
  freeRow: { width: '100%', boxSizing: 'content-box', display: 'flex', alignItems: 'center', gap: 12, height: 50, border: 'none', borderTop: '1px solid rgba(255,255,255,.1)', background: 'none', padding: 0, textAlign: 'left', cursor: 'pointer' },
  freeText: { flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.3, color: 'rgba(255,255,255,.7)' },
  freeStrong: { fontWeight: 800, color: '#fff' },
  freeAlone: { width: '100%', display: 'flex', alignItems: 'center', gap: 12, border: 'none', background: 'none', padding: '0 0 10px', textAlign: 'left', cursor: 'pointer', minHeight: 44 },
  freeAloneVerse: { display: 'block', fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.3, color: 'rgba(255,255,255,.7)', marginTop: 4 },
  testaments: { display: 'flex', gap: 8, marginTop: 6 },
  modes: { display: 'flex', gap: 4, background: 'var(--bento-card)', borderRadius: 16, padding: 4, flexShrink: 0 },
  mode: { flex: 1, height: 40, borderRadius: 12, border: 'none', background: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, fontFamily: FONT, fontSize: 13.5, fontWeight: 800, color: 'var(--bento-t3)', cursor: 'pointer' },
  modeOn: { background: 'var(--bento-ink)', color: '#fff' },
  listenCard: { borderRadius: 24, background: 'var(--bento-ink)', padding: '16px 18px 18px' },
  listenLine: { fontFamily: FONT, fontSize: 12.5, fontWeight: 600, lineHeight: 1.3, color: 'rgba(255,255,255,.6)', margin: '6px 0 0' },
  listenTrack: { height: 4, borderRadius: 99, background: 'rgba(255,255,255,.14)', overflow: 'hidden', marginTop: 12 },
  listenFill: { height: '100%', borderRadius: 99, background: 'var(--bento-accent)' },
  listenBtn: { width: '100%', height: 50, marginTop: 14, borderRadius: 17, border: 'none', background: 'var(--bento-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontFamily: FONT, fontSize: 14.5, fontWeight: 800, color: 'var(--bento-ink)', cursor: 'pointer' },
  listenHint: { fontFamily: FONT, fontSize: 11.5, fontWeight: 500, lineHeight: 1.45, color: 'var(--bento-t3)', margin: '0 4px' },
  testament: { flex: 1, minWidth: 0, borderRadius: 22, border: 'none', padding: '14px 14px 13px', textAlign: 'left', cursor: 'pointer', display: 'block' },
  testamentName: { display: 'block', fontFamily: FONT, fontSize: 19, fontWeight: 800, lineHeight: 1.08, letterSpacing: '-.6px', marginBottom: 12 },
  testamentPct: { display: 'block', fontFamily: FONT, fontSize: 15, fontWeight: 800, lineHeight: 1, letterSpacing: '-.3px', marginBottom: 8 },
  testamentPctWord: { fontWeight: 600, fontSize: 11, letterSpacing: 0, opacity: 0.7 },
  testamentTrack: { display: 'block', height: 5, borderRadius: 99, overflow: 'hidden', marginBottom: 9 },
  testamentFill: { display: 'block', height: '100%', minWidth: 6, borderRadius: 99, background: 'var(--bento-accent)' },
  testamentChapters: { display: 'block', fontFamily: FONT, fontSize: 11, fontWeight: 700, lineHeight: 1.35 },
  testamentRemaining: { display: 'block', fontFamily: FONT, fontSize: 11, fontWeight: 500, lineHeight: 1.35 },
  blocks: { display: 'flex', flexDirection: 'column', gap: 10 },
  block: { borderRadius: 24, background: 'var(--bento-card)', padding: '15px 14px 14px' },
  blockHead: { display: 'flex', alignItems: 'center', gap: 8, margin: '0 2px 6px' },
  blockSwatch: { width: 9, height: 9, borderRadius: 3, flexShrink: 0 },
  blockName: { flex: 1, fontFamily: FONT, fontSize: 13.5, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-.2px', color: 'var(--bento-ink)' },
  blockCount: { fontFamily: FONT, fontSize: 11, fontWeight: 700, lineHeight: 1 },
  blockTrack: { height: 5, borderRadius: 99, overflow: 'hidden', margin: '0 2px 12px' },
  blockFill: { height: '100%', minWidth: 6, borderRadius: 99 },
  books: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 7 },
  tile: { position: 'relative', overflow: 'hidden', boxSizing: 'border-box', minHeight: 52, borderRadius: 15, border: 'none', padding: '9px 11px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 4, textAlign: 'left', cursor: 'pointer' },
  tileStrip: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  tileNameRow: { position: 'relative', display: 'flex', alignItems: 'center', gap: 6 },
  tileName: { fontFamily: FONT, fontSize: 13, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-.2px' },
  tileSupport: { position: 'relative', fontFamily: FONT, fontSize: 10.5, lineHeight: 1 },
}
