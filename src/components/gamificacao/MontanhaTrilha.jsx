// MontanhaTrilha.jsx — o desenho da Trilha na montanha: uma montanha só em
// linhas e a trilha subindo até o pico (Horizonte). O trecho feito é uma
// linha laranja contínua; o que falta, pontilhada clara; as 12 paradas são
// bolinhas (cheias = alcançadas). Sem verde e sem pontinhos coloridos —
// decisão da autora (parecia árvore de Natal).
//
// `position`: 0 (Partida) a 11 (Horizonte), contínua (trailPosition em
// trilhaMath.js). `variant`: 'ring' (cena dentro de um anel de progresso
// da parada) ou 'tile' (só a cena, recortada num quadrado). `theme`:
// 'dark' (sobre o preto) ou 'light' (sobre o branco).
import { useId } from 'react'

const STOPS = [[30, 170], [48, 162], [66, 166], [84, 159], [102, 163], [120, 152], [106, 134], [92, 120], [102, 104], [116, 86], [136, 68], [126, 48]].map(([x, y]) => ({ x, y }))
const ORANGE = '#F0662B'

function crPoint(i, t) {
  const P = STOPS
  const p0 = P[Math.max(i - 1, 0)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(i + 2, P.length - 1)]
  const t2 = t * t, t3 = t2 * t
  const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
  return { x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) }
}
export function trailPoint(u) {
  const i = Math.min(Math.floor(u), 10)
  return crPoint(i, u - i)
}
function polyline(a, b) {
  if (b <= a) return ''
  const n = Math.max(2, Math.ceil((b - a) * 16))
  let d = ''
  for (let k = 0; k <= n; k++) {
    const q = trailPoint(a + ((b - a) * k) / n)
    d += `${k ? ' L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`
  }
  return d
}

const THEMES = {
  dark: { line: 'rgba(233,227,220,.42)', faint: 'rgba(233,227,220,.18)', stopDone: '#E6DACB', hole: '#1d1814', label: '#fff', labelSoft: 'rgba(255,255,255,.55)' },
  light: { line: '#B9AFA5', faint: '#E2DBD3', stopDone: '#1A1714', hole: '#fff', label: '#1A1714', labelSoft: '#8B8279' },
}

// A cena em coordenadas 0–200 (centro ~100,104).
function Scene({ position, theme, labels, arrive, freshFrom }) {
  const c = THEMES[theme]
  const pos = Math.max(0, Math.min(11, position))
  const st = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' }
  const top = trailPoint(11)
  const me = trailPoint(pos)
  const currentStop = Math.floor(pos + 1e-6)
  const stopPt = trailPoint(currentStop)
  return (
    <g transform="translate(6 2) scale(.94)">
      <circle cx="160" cy="46" r="11" fill={ORANGE} opacity={theme === 'dark' ? 0.18 : 0.14} />
      <path d="M8 128 L40 94 L56 108 L72 96 L90 112" stroke={c.faint} strokeWidth="1.1" {...st} />
      <path d="M40 152 L88 96 L98 104 L126 44 L146 76 L156 70 L190 124" stroke={c.line} strokeWidth="1.5" {...st} />
      <path d="M6 172 C 26 156, 48 154, 66 162 S 104 170, 124 158 S 168 150, 196 162" stroke={c.faint} strokeWidth="1.1" {...st} />
      <path d="M22 184 L178 184" stroke={c.faint} strokeWidth="1" {...st} />
      <path d={polyline(pos, 11)} stroke={c.line} strokeWidth="1.3" strokeDasharray="1.2 3.4" {...st} />
      <path d={polyline(0, pos)} stroke={ORANGE} strokeWidth="2.6" {...st} />
      {freshFrom != null && freshFrom < pos && <path d={polyline(Math.max(0, freshFrom), pos)} stroke="#FFC9A6" strokeWidth="2.6" {...st} />}
      {STOPS.map((_, i) => {
        const q = trailPoint(i)
        return i <= pos
          ? <circle key={i} cx={q.x} cy={q.y} r="2.9" fill={c.stopDone} stroke={c.hole} strokeWidth="1.2" />
          : <circle key={i} cx={q.x} cy={q.y} r="2.6" fill={c.hole} stroke={c.line} strokeWidth="1.1" />
      })}
      <path d={`M${top.x} ${top.y - 3} L${top.x} ${top.y - 17}`} stroke={c.stopDone} strokeWidth="1.2" {...st} />
      <path d={`M${top.x} ${top.y - 17} L${top.x + 9} ${top.y - 14} L${top.x} ${top.y - 11}Z`} fill={ORANGE} />
      <circle cx={me.x} cy={me.y} r={arrive ? 12 : 9} fill={ORANGE} opacity=".2" />
      <circle cx={me.x} cy={me.y} r="4.8" fill={ORANGE} stroke={c.hole} strokeWidth="1.5" />
      {labels && (
        <>
          {/* Nas primeiras paradas (canto de baixo à esquerda) o nome embaixo
              e centrado sai do círculo: vai pra cima, à direita do ponto. */}
          {stopPt.x < 60
            ? <text x={stopPt.x + 6} y={stopPt.y - 8} fontSize="7" fontWeight="800" fontFamily="var(--font-bento)" fill={c.label} textAnchor="start">{labels.current}</text>
            : <text x={stopPt.x} y={stopPt.y + 13} fontSize="7" fontWeight="800" fontFamily="var(--font-bento)" fill={c.label} textAnchor="middle">{labels.current}</text>}
          {currentStop < 11 && <text x={top.x - 8} y={top.y - 8} fontSize="7" fontWeight="800" fontFamily="var(--font-bento)" fill={c.labelSoft} textAnchor="end">{labels.horizon}</text>}
        </>
      )}
    </g>
  )
}

export default function MontanhaTrilha({ position = 0, variant = 'ring', theme = 'dark', size = 120, ringProgress = 0, ringFrom = null, labels = null, arrive = false, freshFrom = null, stroke = 8, radius = 14, ariaLabel }) {
  const uid = useId().replace(/[:]/g, '')
  const a11y = ariaLabel ? { role: 'img', 'aria-label': ariaLabel } : { 'aria-hidden': true }
  if (variant === 'tile') {
    return (
      <svg width={size} height={size} viewBox="20 30 160 160" style={{ display: 'block', borderRadius: radius, background: theme === 'dark' ? '#1A1714' : '#F7F3EF', flexShrink: 0 }} {...a11y}>
        <Scene position={position} theme={theme} />
      </svg>
    )
  }
  const r = 100 - stroke - 3
  const circ = 2 * Math.PI * r
  const inner = r - stroke / 2 - 1
  // Cena um pouco menor que o círculo: a partida (canto de baixo à
  // esquerda), com o halo do ponto, fica inteira dentro dele.
  const sc = (r - stroke / 2 - 2) / 102
  const p = Math.max(0, Math.min(1, ringProgress))
  const solid = ringFrom != null ? Math.max(0, Math.min(p, ringFrom)) : p
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" style={{ display: 'block', flexShrink: 0 }} {...a11y}>
      <defs>
        <clipPath id={`${uid}c`}><circle cx="100" cy="100" r={inner} /></clipPath>
        <linearGradient id={`${uid}g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F7A26A" /><stop offset="1" stopColor={ORANGE} /></linearGradient>
      </defs>
      <circle cx="100" cy="100" r={r} fill={theme === 'dark' ? 'rgba(255,255,255,.035)' : '#FAF7F4'} stroke={theme === 'dark' ? 'rgba(255,255,255,.09)' : '#F2EEE9'} strokeWidth={stroke} />
      <g clipPath={`url(#${uid}c)`}>
        <g transform={`translate(${100 - 100 * sc} ${100 - 104 * sc}) scale(${sc})`}>
          <Scene position={position} theme={theme} labels={labels} arrive={arrive} freshFrom={freshFrom} />
        </g>
      </g>
      {ringFrom != null && p > solid && (
        <circle cx="100" cy="100" r={r} fill="none" stroke={ORANGE} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${circ * p} ${circ}`} transform="rotate(-90 100 100)" opacity=".35" />
      )}
      {solid > 0 && (
        <circle cx="100" cy="100" r={r} fill="none" stroke={`url(#${uid}g)`} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${circ * solid} ${circ}`} transform="rotate(-90 100 100)" />
      )}
    </svg>
  )
}
