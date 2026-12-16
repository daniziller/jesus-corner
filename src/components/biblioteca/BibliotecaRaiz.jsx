// BibliotecaRaiz.jsx — a raiz da aba Biblioteca (L1, handoff-
// biblioteca-55 §2). Um índice, não uma lista: a busca, o total, um
// quadrado por tipo de anotação, o cartão preto de Estudos e só os três
// itens mais recentes. Cada quadrado abre a tela do seu tipo; "Nova" abre
// a folha do que guardar. Aqui nada é criado nem editado.
//
// As contas (contagens, total, recentes, o cartão de Estudos) moram em
// src/biblioteca/bibliotecaMath.js; os dados chegam prontos de
// BibliotecaScreen.jsx, que os lê uma vez para a aba inteira.
import { useMemo } from 'react'
import { useIsWide } from '../../utils/useIsDesktop'
import { useTrechos } from '../../biblioteca/useTrechos'
import { totalCard, typeTiles, recentItems, recentRows, studiesCard, isEmptyLibrary, emptyLibraryText, bibliotecaText } from '../../biblioteca/bibliotecaMath'
import AppIcon from '../../icons/AppIcon'
import RotuloDeGrupo from './RotuloDeGrupo'
import QuadradoDoTipo from './QuadradoDoTipo'
import CartaoEstudos from './CartaoEstudos'
import CartaoRecentes from './CartaoRecentes'

const FONT = 'var(--font-bento)'

export default function BibliotecaRaiz({
  lang, api, status, items, readByDay, studies,
  onOpenSearch, onNova, onOpenType, onOpenStudies, onCreateStudy, onSeeAll, onOpenItem,
}) {
  // O trecho das marcações sem nota que estão entre os recentes — a
  // marcação não guarda o texto do versículo.
  const semNota = useMemo(() => recentItems(items).filter(item => item.type === 'marcacao' && !item.note), [items])
  const verseTexts = useTrechos(semNota, api, lang)

  // No laptop: a busca, o total e os estudos numa coluna; os tipos (três por
  // linha) e os recentes na outra.
  const wide = useIsWide()
  const L = (key, vars) => bibliotecaText(lang, key, vars)
  const total = totalCard(items, new Date(), lang)
  const tiles = typeTiles(items, new Date(), lang)
  const rows = recentRows(items, { readByDay, verseTexts, lang })
  const estudos = studiesCard(studies, lang)

  const busca = (
    <button type="button" style={s.search} onClick={onOpenSearch}>
      <AppIcon name="Search" size={16} strokeWidth={2.5} color="var(--bento-ink)" style={{ flexShrink: 0 }} />
      <span style={s.searchText}>{L('searchAll')}</span>
    </button>
  )
  const cartaoTotal = (
    <div style={s.totalCard}>
      <span style={s.totalNumber}>{total.total}</span>
      <div style={s.totalText}>
        <p style={s.totalLabel}>{total.label}</p>
        {total.sub && <p style={s.totalSub}>{total.sub}</p>}
      </div>
    </div>
  )
  const tipos = (
    <>
      <RotuloDeGrupo>{L('byType')}</RotuloDeGrupo>
      <div style={wide ? s.gridWide : s.grid}>
        {tiles.map(tile => <QuadradoDoTipo key={tile.type} tile={tile} onClick={() => onOpenType(tile.type)} />)}
      </div>
    </>
  )
  const cartaoEstudos = <CartaoEstudos card={estudos} onClick={estudos.action === 'create' ? onCreateStudy : onOpenStudies} />
  const recentes = isEmptyLibrary(items) ? (
    <div style={s.emptyCard}><p style={s.emptyText}>{emptyLibraryText(lang)}</p></div>
  ) : (
    <>
      <RotuloDeGrupo right={L('seeAll')} onRight={onSeeAll}>{L('recent')}</RotuloDeGrupo>
      <CartaoRecentes rows={rows} onOpen={onOpenItem} />
    </>
  )
  const ready = status !== 'loading' && status !== 'error'
  const pending = status === 'loading' ? <Esqueleto label={L('loading')} wide={wide} /> : <p style={s.note}>{L('loadError')}</p>

  return (
    <div style={s.screen}>
      <div style={wide ? s.headerWide : s.header}>
        <h1 style={wide ? s.titleWide : s.title}>{L('title')}</h1>
        <button type="button" className="biblioteca-alvo" style={s.nova} onClick={onNova}>
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="var(--bento-accent)" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 1v10M1 6h10" /></svg>
          {L('nova')}
        </button>
      </div>

      {wide ? (
        <div style={s.bodyWide}>
          <div style={s.col}>{busca}{ready && <>{cartaoTotal}{cartaoEstudos}</>}</div>
          <div style={s.col}>{ready ? <>{tipos}{recentes}</> : pending}</div>
        </div>
      ) : (
        <div style={s.body}>
          {busca}
          {ready ? <>{cartaoTotal}{tipos}{cartaoEstudos}{recentes}</> : pending}
        </div>
      )}
    </div>
  )
}

// Carregando: as mesmas caixas, vazias — nunca um spinner de tela cheia.
function Esqueleto({ label, wide = false }) {
  return (
    <div aria-busy="true" aria-label={label} style={{ display: 'contents' }}>
      {!wide && <div className="rb-context-skeleton" style={{ ...s.bone, height: 66, borderRadius: 24 }} />}
      <div style={wide ? s.gridWide : s.grid}>
        {[0, 1, 2, 3, 4, 5].map(i => <div key={i} className="rb-context-skeleton" style={{ ...s.bone, height: 104, borderRadius: 22 }} />)}
      </div>
      <div className="rb-context-skeleton" style={{ ...s.bone, height: 84, borderRadius: 22 }} />
    </div>
  )
}

const s = {
  screen: { height: '100%', overflowY: 'auto', WebkitOverflowScrolling: 'touch', background: 'var(--bento-bg)' },
  header: { display: 'flex', alignItems: 'center', gap: 8, padding: '22px 20px 0' },
  title: { flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 21, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.7px', color: 'var(--bento-ink)', margin: 0 },
  nova: { flexShrink: 0, height: 38, border: 'none', borderRadius: 13, background: 'var(--bento-ink)', padding: '0 13px', display: 'flex', alignItems: 'center', gap: 7, fontFamily: FONT, fontSize: 12.5, fontWeight: 800, lineHeight: 1, color: '#fff', cursor: 'pointer' },
  body: { padding: '14px 20px calc(var(--nav-height) + 18px)', display: 'flex', flexDirection: 'column', gap: 10 },

  search: { width: '100%', height: 50, flexShrink: 0, border: 'none', borderRadius: 17, background: 'var(--bento-card)', padding: '0 15px', display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', cursor: 'pointer' },
  searchText: { fontFamily: FONT, fontSize: 14, fontWeight: 600, lineHeight: 1, color: 'var(--bento-t3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },

  totalCard: { borderRadius: 24, background: 'var(--bento-card)', padding: '16px 18px', display: 'flex', alignItems: 'flex-end', gap: 12 },
  totalNumber: { fontFamily: FONT, fontSize: 40, fontWeight: 800, lineHeight: 0.85, letterSpacing: '-2px', color: 'var(--bento-ink)' },
  totalText: { flex: 1, minWidth: 0, padding: '0 0 1px' },
  totalLabel: { fontFamily: FONT, fontSize: 12.5, fontWeight: 700, lineHeight: 1.3, color: 'var(--bento-ink)', margin: 0 },
  totalSub: { fontFamily: FONT, fontSize: 11.5, fontWeight: 500, lineHeight: 1.3, color: 'var(--bento-t3)', margin: 0 },

  grid: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 },
  gridWide: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 },
  headerWide: { display: 'flex', alignItems: 'center', gap: 12, padding: '36px 36px 0' },
  titleWide: { flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 30, fontWeight: 800, lineHeight: 1.05, letterSpacing: '-1.1px', color: 'var(--bento-ink)', margin: 0 },
  bodyWide: { display: 'grid', gridTemplateColumns: 'minmax(300px, 1fr) minmax(0, 1.9fr)', gap: 28, alignItems: 'start', padding: '26px 36px 32px' },
  col: { minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 },

  emptyCard: { borderRadius: 24, background: 'var(--bento-sand)', padding: '16px 18px' },
  emptyText: { fontFamily: FONT, fontSize: 13, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-sand-ink-strong)', margin: 0, textWrap: 'pretty' },

  note: { fontFamily: FONT, fontSize: 13, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-t3)', margin: '10px 2px 0' },
  bone: { background: 'var(--bento-line)' },
}
