// TrilhaEmLinhas.jsx — a montanha da Trilha em linhas finas, para o cartão
// da caminhada no Hoje: dois contornos de serra, o caminho andado em laranja
// e o que falta pontilhado até a bandeira. A pessoa aparece no lugar de
// verdade dela: as 12 paradas da trilha estão no caminho, na ordem, e
// `position` (0 a 11, trailPosition em trilhaMath.js) cai entre duas.
// Decorativo: quem diz a parada e quanto falta é o texto ao lado.
const W = 318
const H = 146
const STOPS = [[14, 118], [44, 108], [76, 113], [108, 99], [142, 95], [168, 86], [161, 73], [180, 62], [199, 58], [213, 46], [226, 38], [238, 26]]

// Curva suave (Catmull-Rom) por uma lista de pontos, entre `from` e `to`
// (em paradas): os pontos de uma linha quebrada bem fina.
function pointAt(points, u) {
  const i = Math.min(points.length - 2, Math.max(0, Math.floor(u)))
  const f = Math.min(1, Math.max(0, u - i))
  const at = k => points[Math.min(points.length - 1, Math.max(0, k))]
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
  return [0, 1].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3))
}
function curve(points, from = 0, to = points.length - 1) {
  const n = Math.max(1, Math.ceil((to - from) * 12))
  return Array.from({ length: n + 1 }, (_, i) => pointAt(points, from + ((to - from) * i) / n).map(v => v.toFixed(1)).join(' ')).map((p, i) => `${i ? 'L' : 'M'}${p}`).join('')
}

const FAR = curve([[0, 92], [52, 54], [80, 74], [112, 46], [150, 80]])
const MAIN = curve([[96, 104], [176, 42], [192, 52], [238, 26], [266, 58], [284, 50], [318, 88]])

export default function TrilhaEmLinhas({ position = 0, style }) {
  const pos = Math.min(STOPS.length - 1, Math.max(0, position))
  const [x, y] = pointAt(STOPS, pos)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', ...style }} aria-hidden="true" data-trilha-em-linhas="">
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={FAR} stroke="#E2DBD3" strokeWidth="1.6" />
        <path d={MAIN} stroke="#B9AFA5" strokeWidth="1.8" />
        {pos < STOPS.length - 1 && <path d={curve(STOPS, pos)} stroke="var(--bento-t4)" strokeWidth="1.8" strokeDasharray="1 5" />}
        {pos > 0 && <path d={curve(STOPS, 0, pos)} stroke="var(--bento-accent)" strokeWidth="3" />}
      </g>
      {STOPS.slice(0, -1).map(([cx, cy], i) => (i <= pos
        ? <circle key={i} cx={cx} cy={cy} r="3.6" fill="var(--bento-ink)" />
        : <circle key={i} cx={cx} cy={cy} r="3.2" fill="#fff" stroke="var(--bento-t4)" strokeWidth="1.5" />))}
      <path d="M238 26v-18l11 4.5-11 4.5" fill="var(--bento-ink)" stroke="var(--bento-ink)" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx={x} cy={y} r="11" fill="var(--bento-accent)" opacity=".2" />
      <circle cx={x} cy={y} r="6" fill="var(--bento-accent)" stroke="#fff" strokeWidth="2" />
    </svg>
  )
}
