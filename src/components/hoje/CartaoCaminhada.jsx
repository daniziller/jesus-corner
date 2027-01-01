// CartaoCaminhada.jsx — as métricas do Hoje num cartão só: a roda da Bíblia
// com os capítulos lidos, três números (semanas na meta, tempo com Deus e
// livros completos) e, no Premium, a trilha: onde a pessoa está e a montanha
// em linhas finas, no pé do cartão. Cada parte abre a sua tela: a roda, Sua
// Bíblia; semanas e tempo, Minhas métricas; livros, Minha estante; a
// montanha, Sua trilha. Os textos vêm prontos de hojeMath.js.
import RodaDaBiblia from '../gamificacao/RodaDaBiblia'
import TrilhaEmLinhas from '../gamificacao/TrilhaEmLinhas'
import AppIcon from '../../icons/AppIcon'
import { trailPosition } from '../../gamification/trilhaMath'
import { t } from '../../i18n'

const FONT = 'var(--font-bento)'

// `bible`: { title, lines, pct, aria, reads, marker }; `numbers`:
// walkNumbers; `trail`: undefined = sem trilha (grátis), null = carregando,
// { title, line, level, progressInLevel }.
export default function CartaoCaminhada({ bible, numbers, trail, onOpenBible, onOpenMetrics, onOpenShelf, onOpenTrail, wide = false }) {
  const open = { weeks: onOpenMetrics, time: onOpenMetrics, books: onOpenShelf }
  const wheel = (
    <button type="button" style={s.bible} onClick={onOpenBible} aria-label={bible.aria}>
      <span style={{ display: 'block', flexShrink: 0 }} aria-hidden="true">
        <RodaDaBiblia reads={bible.reads} mode="livros" size={wide ? 112 : 124} currentBook={bible.marker} centerLine1={bible.pct} centerSize={54} centerSpacing={-2} animateKey="hoje" />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={s.heading}>{bible.title}</span>
        {bible.lines.map(l => <span key={l} style={s.sub}>{l}</span>)}
      </span>
    </button>
  )
  const figures = (stacked = false) => (
    <div key={stacked ? 'pilha' : 'linha'} style={stacked ? s.stack : s.numbers}>
      {numbers.map((n, i) => (
        <button key={n.key} type="button" onClick={open[n.key]} data-numero={n.key}
          style={{ ...s.number, ...(stacked ? s.numberStacked : { paddingLeft: i ? 14 : 0, borderLeft: i ? '1px solid var(--bento-line)' : 'none' }) }}>
          {n.value == null ? <span className="rb-context-skeleton" style={s.skeleton} /> : <span style={s.value}>{n.value}</span>}
          <span style={s.caption}>{n.label}</span>
        </button>
      ))}
    </div>
  )

  if (trail === undefined) {
    return wide
      ? <section style={{ ...s.card, ...s.freeWide }} data-caminhada="">{wheel}{figures(true)}</section>
      : <section style={{ ...s.card, padding: 20 }} data-caminhada="">{wheel}{figures()}</section>
  }
  const mountain = (
    <button type="button" style={{ ...s.trail, ...(wide ? s.trailWide : null) }} onClick={trail ? onOpenTrail : undefined} disabled={!trail} aria-label={trail ? t('hojeTx.trailAria', { title: trail.title, line: trail.line }) : undefined}>
      <span style={{ ...s.trailText, ...(wide ? { padding: '20px 18px 0' } : null) }}>
        <span style={{ flex: 1, minWidth: 0 }}>
          {trail ? <span style={{ ...s.heading, ...(wide ? { fontSize: 17 } : null) }}>{trail.title}</span> : <span className="rb-context-skeleton" style={{ ...s.skeleton, width: '60%' }} />}
          {trail && <span style={s.sub}>{trail.line}</span>}
        </span>
        <AppIcon name="ChevronRight" size={18} strokeWidth={2} color="var(--bento-t2)" style={{ flexShrink: 0, marginTop: 3 }} />
      </span>
      {trail ? <TrilhaEmLinhas position={trailPosition(trail.level, trail.progressInLevel)} style={{ maxWidth: 480, margin: '0 auto' }} /> : <span style={{ display: 'block', height: 120 }} />}
    </button>
  )
  return wide
    ? <section style={{ ...s.card, ...s.cardWide }} data-caminhada=""><div style={{ padding: 20, minWidth: 0 }}>{wheel}{figures()}</div>{mountain}</section>
    : <section style={{ ...s.card, padding: '20px 20px 0' }} data-caminhada="">{wheel}{figures()}{mountain}</section>
}

const plain = { border: 'none', background: 'none', padding: 0, textAlign: 'left', cursor: 'pointer', fontFamily: FONT }
const s = {
  card: { flexShrink: 0, borderRadius: 26, background: 'var(--bento-card)', overflow: 'hidden', boxSizing: 'border-box' },
  cardWide: { display: 'grid', gridTemplateColumns: 'minmax(0, 326px) minmax(0, 1fr)' },
  freeWide: { padding: '20px 24px', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 190px', gap: 24, alignItems: 'center' },
  bible: { ...plain, width: '100%', display: 'flex', alignItems: 'center', gap: 18 },
  heading: { display: 'block', fontFamily: FONT, fontSize: 19, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-.5px', color: 'var(--bento-ink)', marginBottom: 4 },
  sub: { display: 'block', fontFamily: FONT, fontSize: 13, fontWeight: 600, lineHeight: 1.45, color: 'var(--bento-t2)' },
  numbers: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--bento-line)' },
  number: { ...plain, minWidth: 0, minHeight: 44, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 3 },
  value: { fontFamily: FONT, fontSize: 21, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.6px', color: 'var(--bento-ink)', whiteSpace: 'nowrap' },
  caption: { fontFamily: FONT, fontSize: 12, fontWeight: 600, lineHeight: 1.3, color: 'var(--bento-t2)', paddingRight: 6 },
  stack: { borderLeft: '1px solid var(--bento-line)', paddingLeft: 24, display: 'flex', flexDirection: 'column' },
  numberStacked: { flexDirection: 'row', alignItems: 'baseline', gap: 8, minHeight: 44, paddingTop: 10 },
  skeleton: { display: 'block', width: 44, height: 21, borderRadius: 8, background: 'var(--bento-line)' },
  trail: { ...plain, display: 'block', width: 'calc(100% + 40px)', margin: '18px -20px 0' },
  trailWide: { width: '100%', margin: 0, borderLeft: '1px solid var(--bento-line)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' },
  trailText: { display: 'flex', alignItems: 'flex-start', gap: 10, margin: 0, padding: '16px 20px 0', position: 'relative' },
}
