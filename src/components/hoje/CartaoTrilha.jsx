// CartaoTrilha.jsx — o cartão "Sua trilha" do Hoje (versão B, compacta,
// escolhida pela autora): miniatura da montanha, a parada, o nível e a
// barra até a próxima. Fica logo depois do plano — as métricas continuam
// no topo. Toque → Sua trilha.
import MontanhaTrilha from '../gamificacao/MontanhaTrilha'
import { trailPosition } from '../../gamification/trilhaMath'
import { stopLabel, toNextText } from '../../gamification/trilhaText'
import { formatInt } from '../../gamification/format'
import { t } from '../../i18n'

const FONT = 'var(--font-bento)'

export default function CartaoTrilha({ trilha, lang, onOpen }) {
  const T = (k, vars) => t(`trilhaTx.${k}`, vars, lang)
  const stop = stopLabel(trilha.level, lang)
  return (
    <div
      style={s.card} role="button" tabIndex={0}
      aria-label={T('cardAria', { stop, n: trilha.level, pts: formatInt(trilha.points, lang) })}
      onClick={() => onOpen?.()}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.() } }}
    >
      <MontanhaTrilha variant="tile" theme="light" size={56} radius={16} position={trailPosition(trilha.level, trilha.progressInLevel)} />
      <div style={s.right} aria-hidden="true">
        <div style={s.top}>
          <p style={s.label}>{T('yourTrail')}</p>
          <p style={s.level}>{T('levelOf', { n: trilha.level })}</p>
        </div>
        <p style={s.name}>{stop} <span style={s.sub}>· {toNextText(trilha, lang)}</span></p>
        <div style={s.track}><div style={{ ...s.fill, width: `${Math.round(trilha.progressInLevel * 100)}%` }} /></div>
      </div>
    </div>
  )
}

const s = {
  card: { borderRadius: 24, background: 'var(--bento-card)', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 14, cursor: 'pointer' },
  right: { flex: 1, minWidth: 0 },
  top: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  label: { fontFamily: FONT, fontSize: 9.5, fontWeight: 800, lineHeight: 1, letterSpacing: '.13em', textTransform: 'uppercase', color: 'var(--bento-t4)', margin: 0 },
  level: { fontFamily: FONT, fontSize: 11, fontWeight: 700, lineHeight: 1, color: 'var(--bento-t3)', margin: 0, whiteSpace: 'nowrap' },
  name: { fontFamily: FONT, fontSize: 15, fontWeight: 800, lineHeight: 1.25, letterSpacing: '-.3px', color: 'var(--bento-ink)', margin: '7px 0 8px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  sub: { fontSize: 12, fontWeight: 600, letterSpacing: 0, color: 'var(--bento-t3)' },
  track: { height: 6, borderRadius: 99, background: 'var(--bento-line)', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 99, background: 'var(--bento-accent)' },
}
