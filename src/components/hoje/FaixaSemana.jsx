// FaixaSemana.jsx — os sete dias da semana no alto do Hoje, sem cartão em
// volta. O que cada dia é vem de weekStrip (hojeMath.js): só o número (nada
// marcado), círculo branco (tem plano), preto com o visto (feito) e, hoje,
// o contorno laranja — que vira um círculo laranja cheio quando a pessoa faz
// o que tinha no dia.
import AppIcon from '../../icons/AppIcon'
import { t } from '../../i18n'

const FONT = 'var(--font-bento)'

export default function FaixaSemana({ days }) {
  return (
    <ul style={s.row} aria-label={t('hojeTx.weekAria')} data-semana="">
      {days.map(d => {
        const done = d.kind === 'done' || d.kind === 'todayDone'
        return (
          <li key={d.key} style={s.day} data-dia={d.kind}>
            <span className="sr-only">{d.aria}</span>
            <span style={{ ...s.letter, ...(d.isToday ? s.letterToday : null) }} aria-hidden="true">{d.letter}</span>
            <span style={{ ...s.ring, border: `2.5px solid ${d.kind === 'today' || d.kind === 'todayRest' ? 'var(--bento-accent)' : 'transparent'}` }} aria-hidden="true">
              <span style={{ ...s.circle, ...s[d.kind] }}>
                {done ? <AppIcon name="Check" size={d.isToday ? 17 : 15} strokeWidth={3} color={d.isToday ? 'var(--bento-ink)' : '#fff'} /> : d.num}
              </span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

const s = {
  row: { listStyle: 'none', margin: 0, flexShrink: 0, display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4, padding: '4px 0 6px' },
  day: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, minWidth: 0 },
  letter: { fontFamily: FONT, fontSize: 12, fontWeight: 600, lineHeight: 1.25, color: 'var(--bento-t2)', whiteSpace: 'nowrap' },
  letterToday: { fontWeight: 800, color: 'var(--bento-ink)' },
  ring: { width: 42, height: 42, borderRadius: '50%', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  circle: { width: 33, height: 33, flex: 'none', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, fontSize: 13, fontWeight: 800, lineHeight: 1, color: 'var(--bento-t2)' },
  none: {},
  todayRest: { color: 'var(--bento-ink)' },
  scheduled: { background: 'var(--bento-card)', color: 'var(--bento-ink)' },
  today: { background: 'var(--bento-card)', color: 'var(--bento-ink)' },
  done: { background: 'var(--bento-ink)' },
  todayDone: { width: 38, height: 38, background: 'var(--bento-accent)' },
}
