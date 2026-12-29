// TrilhaScreen.jsx — Sua trilha (Trilha na montanha): o anel com a
// montanha, a parada atual, quanto falta pra próxima, os números (pontos,
// desafios, pontos de hoje) e os 4 desafios da parada. Aberta pelo cartão
// do Hoje e por Perfil → Sua trilha. Esqueleto enquanto as fontes não
// chegam — nunca spinner.
import { useMemo, useState } from 'react'
import AppIcon from '../icons/AppIcon'
import MontanhaTrilha from '../components/gamificacao/MontanhaTrilha'
import { versiculosDoDia } from '../data/versiculosCaminhada'
import { useTrilha } from '../gamification/useTrilha'
import { trailPosition, challengesOfLevel, nextChallenge } from '../gamification/trilhaMath'
import { stopLabel, toNextText, challengesOfText } from '../gamification/trilhaText'
import { challengeTitle, TRILHA_CHALLENGES } from '../data/trilha'
import { formatInt } from '../gamification/format'
import { t } from '../i18n'

const FONT = 'var(--font-bento)'
const TOTAL_CHALLENGES = TRILHA_CHALLENGES.flat().length

export default function TrilhaScreen({ session, completedSet, gamification, onBack, onOpenMap }) {
  const { lang } = session
  const T = (k, vars) => t(`trilhaTx.${k}`, vars, lang)
  const { trilha } = useTrilha({ session, completedSet, gamification })
  const [howOpen, setHowOpen] = useState(false)

  const list = trilha ? challengesOfLevel(trilha, trilha.level) : []
  const closest = trilha ? nextChallenge(trilha) : null
  // O mais perto primeiro, depois os que faltam; os feitos vão pro fim.
  const ordered = [...(closest ? [closest] : []), ...list.filter(c => !c.done && c !== closest), ...list.filter(c => c.done)]
  const doneCount = list.filter(c => c.done).length
  const versiculos = useMemo(() => versiculosDoDia(), [])

  return (
    <div style={s.screen}>
      <div style={s.header}>
        <button style={s.iconBtn} onClick={onBack} aria-label={t('a11y.goBack', undefined, lang)} data-voltar="">
          <AppIcon name="ChevronLeft" size={16} strokeWidth={2} color="#fff" />
        </button>
        <p style={s.title}>{T('yourTrail')}</p>
        <button style={s.iconBtn} onClick={() => setHowOpen(v => !v)} aria-label={T('howTitle')} aria-expanded={howOpen}>
          <span style={s.q}>?</span>
        </button>
      </div>

      <div style={s.body}>
        {howOpen && (
          <div style={s.how}>
            <p style={s.howTitle}>{T('howTitle')}</p>
            <p style={s.howText}>{T('how')}</p>
          </div>
        )}

        <div style={s.hero}>
          <div style={s.glow} aria-hidden="true" />
          {trilha ? (
            <MontanhaTrilha
              size={300} theme="dark" ringProgress={trilha.progressInLevel}
              position={trailPosition(trilha.level, trilha.progressInLevel)}
              labels={{ current: stopLabel(trilha.level, lang), horizon: stopLabel(12, lang) }}
              ariaLabel={T('cardAria', { stop: stopLabel(trilha.level, lang), n: trilha.level, pts: formatInt(trilha.points, lang) })}
            />
          ) : <div className="rb-context-skeleton" style={s.ringSkeleton} />}
          <p style={s.stop}>{trilha ? stopLabel(trilha.level, lang) : ' '}</p>
          <p style={s.sub}>{trilha ? `${T('levelOfCap', { n: trilha.level })} · ${toNextText(trilha, lang)}` : ' '}</p>
          <div style={s.legend} aria-hidden="true">
            <span style={s.legendItem}><i style={s.legLine} />{T('legendDone')}</span>
            <span style={s.legendItem}><i style={s.legDot} />{T('legendStop')}</span>
            <span style={s.legendItem}><i style={s.legDash} />{T('legendAhead')}</span>
          </div>
        </div>

        <div style={s.tiles}>
          <div style={s.tile}><p style={s.tileBig}>{trilha ? formatInt(trilha.points, lang) : '—'}</p><p style={s.tileCap}>{T('points')}</p></div>
          <div style={s.tile}><p style={s.tileBig}>{trilha ? trilha.challengesDone : '—'}<span style={s.tileOf}>/{TOTAL_CHALLENGES}</span></p><p style={s.tileCap}>{T('challenges')}</p></div>
          <div style={s.tile}><p style={{ ...s.tileBig, color: 'var(--bento-accent)' }}>{trilha ? `+${formatInt(trilha.today.points, lang)}` : '—'}</p><p style={s.tileCap}>{T('today')}</p></div>
        </div>

        {trilha && (
          <>
            <div style={s.sectionHead}>
              <p style={s.sectionLabel}>{challengesOfText(trilha.level, lang)}</p>
              <button type="button" style={s.mapLink} onClick={onOpenMap}>{T('countOf4', { n: doneCount })} · {T('seeMap')} →</button>
            </div>
            <div style={s.carousel}>
              {ordered.map(ch => {
                const highlight = ch === closest
                return (
                  <div key={ch.id} style={{ ...s.ch, ...(highlight ? s.chHot : null), ...(ch.done ? s.chDone : null) }}>
                    <div style={s.chTop}>
                      <span style={{ ...s.chk, ...(ch.done ? s.chkOn : highlight ? s.chkHot : s.chkOff) }}>{ch.done ? '✓' : ''}</span>
                      {highlight && <span style={s.almost}>{T('almost')}</span>}
                    </div>
                    <p style={{ ...s.chTitle, color: highlight ? 'var(--bento-ink)' : ch.done ? '#fff' : '#cfc7be' }}>{challengeTitle(ch, lang)}</p>
                    <p style={{ ...s.chMeta, color: highlight ? 'rgba(26,23,20,.72)' : 'rgba(255,255,255,.5)' }}>
                      {ch.done ? T('done') : T('progressOf', { a: formatInt(ch.current, lang), b: formatInt(ch.target, lang) })} · +{ch.pts}
                    </p>
                  </div>
                )
              })}
            </div>
          </>
        )}

        {/* Para a caminhada: três versículos de jornada, trocam todo dia. */}
        <div style={s.sectionHead}>
          <p style={s.sectionLabel}>{T('versesTitle')}</p>
        </div>
        <div style={s.verses}>
          {versiculos.map(v => (
            <div key={`${v.book}${v.chapter}:${v.verse}`} style={s.verse}>
              <span style={s.verseMark} aria-hidden="true">“</span>
              <p style={s.verseText}>{lang === 'en' ? v.textEn : v.textPt}</p>
              <p style={s.verseRef}>{lang === 'en' ? v.bookEn : v.book} {v.chapter}:{v.verse}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

const s = {
  screen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-ink)' },
  header: { flex: 'none', display: 'flex', alignItems: 'center', gap: 12, padding: '22px 20px 8px' },
  iconBtn: { width: 44, height: 44, flexShrink: 0, borderRadius: 14, border: 'none', background: 'rgba(255,255,255,.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  q: { fontFamily: FONT, fontSize: 15, fontWeight: 800, color: '#fff' },
  title: { flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 17, fontWeight: 800, letterSpacing: '-.5px', color: '#fff', margin: 0, textAlign: 'center' },
  body: { flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '0 0 calc(var(--nav-height) + 24px)' },
  how: { margin: '4px 20px 6px', borderRadius: 18, background: 'rgba(255,255,255,.07)', padding: '14px 16px' },
  howTitle: { fontFamily: FONT, fontSize: 13, fontWeight: 800, color: '#fff', margin: '0 0 6px' },
  howText: { fontFamily: FONT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.5, color: 'rgba(255,255,255,.7)', margin: 0 },
  hero: { position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 6 },
  glow: { position: 'absolute', top: -20, width: 370, height: 370, borderRadius: '50%', background: 'radial-gradient(circle, rgba(240,102,43,.28), transparent 70%)', pointerEvents: 'none' },
  ringSkeleton: { width: 300, height: 300, borderRadius: '50%', background: 'rgba(255,255,255,.06)' },
  stop: { position: 'relative', fontFamily: FONT, fontSize: 34, fontWeight: 800, letterSpacing: '-1px', color: '#fff', margin: '8px 0 0' },
  sub: { position: 'relative', fontFamily: FONT, fontSize: 13, fontWeight: 700, color: '#9C948B', margin: '2px 20px 0', textAlign: 'center' },
  legend: { position: 'relative', display: 'flex', gap: 16, marginTop: 10, fontFamily: FONT, fontSize: 11, fontWeight: 700, color: '#9C948B', alignItems: 'center' },
  legendItem: { display: 'inline-flex', alignItems: 'center', gap: 6 },
  legLine: { display: 'inline-block', width: 16, height: 3, borderRadius: 2, background: 'var(--bento-accent)' },
  legDot: { display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#E6DACB' },
  legDash: { display: 'inline-block', width: 16, borderTop: '2px dotted rgba(233,227,220,.5)' },
  tiles: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, padding: '16px 20px 0' },
  tile: { borderRadius: 16, background: 'rgba(255,255,255,.06)', padding: 12 },
  tileBig: { fontFamily: FONT, fontSize: 20, fontWeight: 800, color: '#fff', margin: 0 },
  tileOf: { fontSize: 13, color: '#9C948B' },
  tileCap: { fontFamily: FONT, fontSize: 11, fontWeight: 700, color: '#9C948B', margin: '2px 0 0' },
  sectionHead: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, padding: '18px 20px 0' },
  sectionLabel: { fontFamily: FONT, fontSize: 10, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: '#9C948B', margin: 0 },
  mapLink: { border: 'none', background: 'none', padding: '14px 10px', margin: '-8px -10px', cursor: 'pointer', fontFamily: FONT, fontSize: 12, fontWeight: 700, color: '#cfc7be', whiteSpace: 'nowrap' },
  verses: { display: 'flex', flexDirection: 'column', gap: 10, padding: '10px 20px 4px' },
  verse: { position: 'relative', borderRadius: 20, background: 'rgba(255,255,255,.06)', padding: '16px 16px 14px 40px' },
  verseMark: { position: 'absolute', left: 14, top: 8, fontFamily: FONT, fontSize: 30, fontWeight: 800, lineHeight: 1, color: 'var(--bento-accent)' },
  verseText: { fontFamily: FONT, fontSize: 14.5, fontWeight: 600, lineHeight: 1.5, color: '#EDE7E0', margin: 0 },
  verseRef: { fontFamily: FONT, fontSize: 11.5, fontWeight: 700, color: '#9C948B', margin: '8px 0 0' },
  carousel: { display: 'flex', gap: 10, overflowX: 'auto', padding: '10px 20px 4px', scrollbarWidth: 'none' },
  ch: { minWidth: 140, maxWidth: 170, flexShrink: 0, borderRadius: 20, background: 'rgba(255,255,255,.06)', padding: 14, boxSizing: 'border-box' },
  chHot: { minWidth: 178, background: 'linear-gradient(160deg, #F0662B, #C94A16)' },
  chDone: { opacity: 0.6 },
  chTop: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  chk: { width: 26, height: 26, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, fontSize: 12, fontWeight: 800, boxSizing: 'border-box' },
  chkOn: { background: '#E6DACB', color: 'var(--bento-ink)' },
  chkHot: { border: '2.5px solid var(--bento-ink)' },
  chkOff: { border: '2px solid #4a433d' },
  almost: { fontFamily: FONT, fontSize: 10.5, fontWeight: 800, color: 'var(--bento-ink)', background: 'rgba(26,23,20,.14)', borderRadius: 99, padding: '3px 8px' },
  chTitle: { fontFamily: FONT, fontSize: 14, fontWeight: 800, lineHeight: 1.3, margin: '12px 0 0' },
  chMeta: { fontFamily: FONT, fontSize: 12, fontWeight: 700, margin: '4px 0 0' },
}
