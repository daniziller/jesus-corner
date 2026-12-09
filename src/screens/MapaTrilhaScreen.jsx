// MapaTrilhaScreen.jsx — Mapa da trilha: as 12 paradas de cima (Horizonte)
// pra baixo (Partida), como quem olha a montanha. As já alcançadas mostram
// a data; a atual abre com a barra e os 4 desafios; as próximas ficam
// trancadas com os pontos que faltam. Rola sozinha até a parada atual.
import { useEffect, useRef } from 'react'
import AppIcon from '../icons/AppIcon'
import MontanhaTrilha from '../components/gamificacao/MontanhaTrilha'
import { useTrilha } from '../gamification/useTrilha'
import { trailPosition, challengesOfLevel } from '../gamification/trilhaMath'
import { stopLabel } from '../gamification/trilhaText'
import { TRILHA_STOPS, TRILHA_LEVELS, challengeTitle } from '../data/trilha'
import { formatInt, dayMonthShort } from '../gamification/format'
import { t } from '../i18n'

const FONT = 'var(--font-bento)'

export default function MapaTrilhaScreen({ session, completedSet, gamification, onBack }) {
  const { lang } = session
  const T = (k, vars) => t(`trilhaTx.${k}`, vars, lang)
  const { trilha } = useTrilha({ session, completedSet, gamification })
  const currentRef = useRef(null)

  useEffect(() => {
    if (trilha && currentRef.current) currentRef.current.scrollIntoView({ block: 'center' })
  }, [trilha?.level]) // eslint-disable-line react-hooks/exhaustive-deps

  const levels = Array.from({ length: TRILHA_LEVELS }, (_, i) => TRILHA_LEVELS - i)

  return (
    <div style={s.screen}>
      <div style={s.header}>
        <button style={s.iconBtn} onClick={onBack} aria-label={t('a11y.goBack', undefined, lang)} data-voltar="">
          <AppIcon name="ChevronLeft" size={16} strokeWidth={2} color="#fff" />
        </button>
        <p style={s.title}>{T('mapTitle')}</p>
        <span style={{ width: 44 }} />
      </div>

      <div style={s.body}>
        {trilha ? (
          <div style={s.summary}>
            <MontanhaTrilha variant="tile" theme="dark" size={64} position={trailPosition(trilha.level, trilha.progressInLevel)} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={s.sumLabel}>{T('untilHorizon')}</p>
              <p style={s.sumTitle}>{T('stopOf', { n: trilha.level })}</p>
              <p style={s.sumSub}>{T('pointsAhead', { pts: formatInt(Math.max(0, TRILHA_STOPS[TRILHA_LEVELS - 1].min - trilha.points), lang) })}</p>
            </div>
          </div>
        ) : <div className="rb-context-skeleton" style={s.sumSkeleton} />}

        {trilha && (
          <div style={s.list}>
            <div style={s.rail} aria-hidden="true" />
            {levels.map(lvl => {
              const done = lvl < trilha.level
              const cur = lvl === trilha.level
              const stop = stopLabel(lvl, lang)
              const chs = challengesOfLevel(trilha, lvl)
              const doneN = chs.filter(c => c.done).length
              const reached = trilha.reachedAt[lvl - 1]
              return (
                <div key={lvl} ref={cur ? currentRef : null} style={{ ...s.row, paddingBottom: cur ? 18 : 22 }}>
                  {done
                    ? <span style={{ ...s.node, ...s.nodeDone }}>✓</span>
                    : cur
                      ? <span style={{ ...s.node, ...s.nodeCur }}>{lvl}</span>
                      : <span style={{ ...s.node, ...s.nodeNext }}>{lvl}</span>}
                  {cur ? (
                    <div style={s.curCard}>
                      <div style={s.curHead}><span style={s.curName}>{stop}</span><span style={s.here}>{T('youAreHere')}</span></div>
                      <div style={s.bar}><div style={{ ...s.barFill, width: `${Math.round(trilha.progressInLevel * 100)}%` }} /></div>
                      <p style={s.small}>{trilha.nextMin == null ? T('complete') : T('ptsOf', { a: formatInt(trilha.points, lang), b: formatInt(trilha.nextMin, lang) })}</p>
                      {chs.map(ch => (
                        <div key={ch.id} style={s.chRow}>
                          <span style={{ ...s.chk, ...(ch.done ? s.chkOn : s.chkOff) }}>{ch.done ? '✓' : ''}</span>
                          <span style={{ ...s.chTitle, ...(ch.done ? s.chTitleDone : null) }}>
                            {challengeTitle(ch, lang)}
                            {!ch.done && ch.current > 0 && <span style={s.chProg}> · {formatInt(ch.current, lang)}/{formatInt(ch.target, lang)}</span>}
                          </span>
                          <span style={{ ...s.chPts, color: ch.done ? '#9C948B' : 'var(--bento-accent)' }}>+{ch.pts}</span>
                        </div>
                      ))}
                    </div>
                  ) : done ? (
                    <div style={s.flat}>
                      <div style={s.flatHead}><span style={s.flatName}>{stop}</span><span style={s.small}>{doneN}/4 ✓</span></div>
                      {reached && <p style={s.small}>{T(lvl === 1 ? 'startedOn' : 'arrivedOn', { date: dayMonthShort(new Date(reached), lang) })}</p>}
                    </div>
                  ) : (
                    <div style={s.flat}>
                      <div style={s.flatHead}><span style={{ ...s.flatName, color: '#bdb5ac' }}>{stop}</span><span style={s.small}>{formatInt(TRILHA_STOPS[lvl - 1].min, lang)} pts</span></div>
                      <p style={{ ...s.small, color: '#6d655d' }}>{T('lockedSub')}</p>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

const s = {
  screen: { height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bento-ink)' },
  header: { flex: 'none', display: 'flex', alignItems: 'center', gap: 12, padding: '22px 20px 12px' },
  iconBtn: { width: 44, height: 44, flexShrink: 0, borderRadius: 14, border: 'none', background: 'rgba(255,255,255,.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  title: { flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 17, fontWeight: 800, letterSpacing: '-.5px', color: '#fff', margin: 0, textAlign: 'center' },
  body: { flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '0 20px calc(var(--nav-height) + 24px)' },
  summary: { display: 'flex', gap: 12, alignItems: 'center', background: 'rgba(255,255,255,.05)', borderRadius: 20, padding: '10px 14px 10px 10px', marginBottom: 18 },
  sumSkeleton: { height: 84, borderRadius: 20, background: 'rgba(255,255,255,.05)', marginBottom: 18 },
  sumLabel: { fontFamily: FONT, fontSize: 10, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: '#9C948B', margin: 0 },
  sumTitle: { fontFamily: FONT, fontSize: 15, fontWeight: 800, color: '#fff', margin: '3px 0 0' },
  sumSub: { fontFamily: FONT, fontSize: 12, fontWeight: 700, color: '#9C948B', margin: '2px 0 0' },
  list: { position: 'relative' },
  rail: { position: 'absolute', left: 14, top: 10, bottom: 30, borderLeft: '2px dashed #3a332d' },
  row: { position: 'relative', display: 'flex', gap: 14, alignItems: 'flex-start' },
  node: { width: 30, height: 30, flexShrink: 0, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, fontSize: 12, fontWeight: 800, boxSizing: 'border-box', position: 'relative' },
  nodeDone: { background: '#E6DACB', color: 'var(--bento-ink)', fontSize: 13 },
  nodeCur: { background: 'var(--bento-accent)', color: 'var(--bento-ink)', boxShadow: '0 0 0 6px rgba(240,102,43,.22)' },
  nodeNext: { background: 'var(--bento-ink)', border: '2px solid #4a433d', color: '#6d655d' },
  curCard: { flex: 1, minWidth: 0, background: 'rgba(255,255,255,.07)', borderRadius: 20, padding: 14 },
  curHead: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  curName: { fontFamily: FONT, fontSize: 17, fontWeight: 800, color: '#fff' },
  here: { fontFamily: FONT, fontSize: 12, fontWeight: 700, color: 'var(--bento-accent)' },
  bar: { height: 6, borderRadius: 9, background: 'rgba(255,255,255,.1)', margin: '10px 0 4px', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 9, background: 'var(--bento-accent)' },
  small: { fontFamily: FONT, fontSize: 11.5, fontWeight: 700, color: '#9C948B', margin: '2px 0 0' },
  chRow: { display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 },
  chk: { width: 22, height: 22, flexShrink: 0, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, fontSize: 11, fontWeight: 800, boxSizing: 'border-box' },
  chkOn: { background: '#E6DACB', color: 'var(--bento-ink)' },
  chkOff: { border: '2px solid #4a433d' },
  chTitle: { flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 13, fontWeight: 700, color: '#fff' },
  chTitleDone: { color: '#9C948B', textDecoration: 'line-through' },
  chProg: { color: '#9C948B' },
  chPts: { fontFamily: FONT, fontSize: 12, fontWeight: 700, flexShrink: 0 },
  flat: { flex: 1, minWidth: 0, padding: '4px 0' },
  flatHead: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  flatName: { fontFamily: FONT, fontSize: 15, fontWeight: 800, color: '#fff' },
}
