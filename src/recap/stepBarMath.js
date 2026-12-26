// Larguras dos segmentos da barra dos passos (cartões "meu dia" e "minha
// semana"): proporcionais aos minutos, mas nenhum menor que o espaço do
// seu nome e dos minutos (`minWidths`). Antes, oração de 1 min e leitura
// de 20 davam um segmento de ~31 px e "Oração" cobria "Leitura".
// Se nem os mínimos cabem, divide o espaço na proporção dos mínimos.
export function stepBarWidths(weights, minWidths, barW, gap) {
  const n = weights.length
  if (!n) return []
  const avail = Math.max(0, barW - gap * (n - 1))
  const minSum = minWidths.reduce((a, b) => a + b, 0)
  if (minSum >= avail) return minWidths.map(m => (minSum ? avail * (m / minSum) : avail / n))
  const fixed = new Array(n).fill(false)
  let widths = new Array(n).fill(0)
  for (let round = 0; round < n; round++) {
    const freeWeight = weights.reduce((a, w, i) => a + (fixed[i] ? 0 : Math.max(w, 0)), 0)
    const left = avail - widths.reduce((a, w, i) => a + (fixed[i] ? w : 0), 0)
    let changed = false
    widths = widths.map((w, i) => {
      if (fixed[i]) return w
      const share = freeWeight > 0 ? left * (Math.max(weights[i], 0) / freeWeight) : left / weights.filter((_, j) => !fixed[j]).length
      if (share < minWidths[i]) { fixed[i] = true; changed = true; return minWidths[i] }
      return share
    })
    if (!changed) break
  }
  return widths
}
