import { drawBrandSymbol } from '../brand/brandCanvas.js'
import { INSTAGRAM_HANDLE } from '../home/verseShareImage.js'
import { shareImageBlob } from '../utils/shareImage'
import { stepBarWidths } from './stepBarMath.js'
// recapImage.js — a imagem do resumo do mês, para compartilhar. Formato
// dos Stories (1080×1920) na identidade visual do Instagram do Jesus'
// Corner (feita pela Aurora), versão clara: papel com grão, o mês como
// rótulo espaçado, o título centrado, os números em cartões brancos (o das
// semanas em destaque laranja), o versículo mais marcado com a referência
// em caixa laranja e, no pé, o símbolo com o @ do perfil. O conteúdo é
// centrado na altura e, se passar do espaço, é reduzido inteiro.
const W = 1080
const H = 1920
const PAD = 84
const INK = '#1A1714'
const ACCENT = '#F0662B'
const SOFT = 'rgba(26,23,20,.55)'

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function wrap(ctx, text, maxWidth) {
  const words = text.split(' ')
  const lines = []
  let line = ''
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w } else line = test
  }
  if (line) lines.push(line)
  return lines
}

function paintPaper(ctx) {
  ctx.fillStyle = '#F2F0ED'; ctx.fillRect(0, 0, W, H)
  try {
    const img = ctx.getImageData(0, 0, W, H)
    const d = img.data
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * 12
      d[i] += n; d[i + 1] += n; d[i + 2] += n
    }
    ctx.putImageData(img, 0, 0)
  } catch { /* sem grão */ }
}

// tiles: [{ num, unit?, label, accent? }]; verse: { label, text, ref } | null;
// next: frase (ou lista de frases) do pé do conteúdo | null; days: { labels,
// state: 'done'|'missed'|'off' } e steps: [{ label, minutes }] só no cartão
// da semana. Tudo já traduzido por quem chama.
export async function renderRecapImage({ month, title, tiles, verse, next, days = null, steps = [] }) {
  if (typeof document === 'undefined') return null
  try { await Promise.all([document.fonts?.load?.('500 60px Manrope'), document.fonts?.load?.('800 60px Manrope')]) } catch { /* segue com fallback */ }
  const font = (weight, size) => `${weight} ${size}px Manrope, system-ui, sans-serif`

  // Camada do conteúdo, alta o bastante para qualquer mês; depois é
  // centrada (e reduzida, se precisar) no cartão final.
  const layer = document.createElement('canvas')
  layer.width = W; layer.height = 2600
  const ctx = layer.getContext('2d')
  ctx.textBaseline = 'top'
  const inner = W - PAD * 2
  let y = 0

  // O mês, como o rótulo dos posts.
  ctx.font = font(700, 28); ctx.letterSpacing = '8px'; ctx.fillStyle = SOFT; ctx.textAlign = 'center'
  ctx.fillText(month.toUpperCase(), W / 2 + 4, y)
  ctx.letterSpacing = '0px'
  y += 28 + 50

  ctx.font = font(800, 80); ctx.letterSpacing = '-2.5px'; ctx.fillStyle = INK
  for (const line of wrap(ctx, title, inner - 20)) { ctx.fillText(line, W / 2, y); y += 90 }
  ctx.letterSpacing = '0px'
  ctx.textAlign = 'left'
  y += 50

  // Os 7 dias da semana (só no cartão da semana): cumprido em laranja,
  // marcado e não cumprido com o contorno, fora da meta em cinza claro.
  if (days) {
    const h = 176
    roundRect(ctx, PAD, y, inner, h, 36); ctx.fillStyle = '#FFFFFF'; ctx.fill()
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(26,23,20,.07)'; ctx.stroke()
    const cell = inner / 7, r = 30
    days.labels.forEach((lab, i) => {
      const cx = PAD + cell * i + cell / 2, cy = y + 34 + r
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2)
      const stt = days.state[i]
      if (stt === 'done') { ctx.fillStyle = ACCENT; ctx.fill() }
      else if (stt === 'missed') { ctx.lineWidth = 4; ctx.strokeStyle = ACCENT; ctx.stroke() }
      else { ctx.fillStyle = 'rgba(26,23,20,.07)'; ctx.fill() }
      if (stt === 'done') {
        ctx.lineWidth = 6; ctx.strokeStyle = '#FFFFFF'; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
        ctx.beginPath(); ctx.moveTo(cx - 12, cy + 1); ctx.lineTo(cx - 3, cy + 10); ctx.lineTo(cx + 13, cy - 9); ctx.stroke()
      }
      ctx.textAlign = 'center'; ctx.font = font(700, 24); ctx.fillStyle = stt === 'off' ? 'rgba(26,23,20,.35)' : INK
      ctx.fillText(lab, cx, cy + r + 18)
      ctx.textAlign = 'left'
    })
    y += h + 22
  }

  // Os números, dois por linha; o último sozinho ocupa a linha inteira.
  if (tiles.length) {
    const gap = 22, th = 210
    const tw = (inner - gap) / 2
    tiles.forEach((tile, i) => {
      const alone = i === tiles.length - 1 && tiles.length % 2 === 1
      const x = PAD + (i % 2) * (tw + gap)
      const ty = y + Math.floor(i / 2) * (th + gap)
      const w = alone ? inner : tw
      roundRect(ctx, x, ty, w, th, 36)
      ctx.fillStyle = tile.accent ? ACCENT : '#FFFFFF'; ctx.fill()
      if (!tile.accent) { ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(26,23,20,.07)'; ctx.stroke() }
      const ink = tile.accent ? '#FFFFFF' : INK
      ctx.font = font(800, 88); ctx.letterSpacing = '-3px'; ctx.fillStyle = ink
      ctx.fillText(tile.num, x + 42, ty + 36)
      const numW = ctx.measureText(tile.num).width
      if (tile.unit) { ctx.font = font(800, 46); ctx.fillStyle = tile.accent ? 'rgba(255,255,255,.75)' : SOFT; ctx.fillText(tile.unit, x + 42 + numW + 4, ty + 36 + 34) }
      ctx.letterSpacing = '0px'
      ctx.font = font(600, 30); ctx.fillStyle = tile.accent ? 'rgba(255,255,255,.9)' : SOFT
      ctx.fillText(tile.label, x + 42, ty + 36 + 88 + 20)
    })
    y += Math.ceil(tiles.length / 2) * (th + gap) + (steps.length ? 0 : 40)
  }

  // A barra dos passos (só no cartão da semana), como no "meu dia".
  if (steps.length) {
    const pad = 38, h = 164
    roundRect(ctx, PAD, y, inner, h, 36); ctx.fillStyle = '#FFFFFF'; ctx.fill()
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(26,23,20,.07)'; ctx.stroke()
    const barW = inner - pad * 2, gap = 8
    let bx = PAD + pad
    // Largura mínima de cada segmento: o nome ou os minutos (ver stepBarMath.js).
    const minWidths = steps.map(stp => {
      ctx.font = font(800, 27); const a = ctx.measureText(stp.label).width
      ctx.font = font(600, 25); const b = ctx.measureText(`${stp.minutes} min`).width
      return Math.ceil(Math.max(a, b)) + 18
    })
    const widths = stepBarWidths(steps.map(stp => stp.minutes), minWidths, barW, gap)
    steps.forEach((stp, i) => {
      const w = widths[i]
      roundRect(ctx, bx, y + 30, w, 12, 6); ctx.fillStyle = ACCENT; ctx.fill()
      ctx.font = font(800, 27); ctx.fillStyle = INK; ctx.fillText(stp.label, bx, y + 64)
      ctx.font = font(600, 25); ctx.fillStyle = SOFT; ctx.fillText(`${stp.minutes} min`, bx, y + 102)
      bx += w + gap
    })
    y += h + 40
  }

  // O versículo mais marcado: rótulo, texto centrado entre aspas e a
  // referência na caixa laranja.
  if (verse?.text) {
    ctx.textAlign = 'center'
    ctx.font = font(700, 24); ctx.letterSpacing = '6px'; ctx.fillStyle = SOFT
    ctx.fillText(verse.label.toUpperCase(), W / 2 + 3, y)
    ctx.letterSpacing = '0px'
    y += 24 + 34
    ctx.font = font(500, 44); ctx.fillStyle = INK
    for (const line of wrap(ctx, `\u201C${verse.text}\u201D`, inner - 60)) { ctx.fillText(line, W / 2, y); y += 60 }
    y += 26
    ctx.font = font(800, 36)
    const rw = ctx.measureText(verse.ref).width + 40
    roundRect(ctx, (W - rw) / 2, y, rw, 62, 8); ctx.fillStyle = ACCENT; ctx.fill()
    ctx.fillStyle = '#FFFFFF'; ctx.fillText(verse.ref, W / 2, y + 13)
    y += 62 + 40
    ctx.textAlign = 'left'
  }

  const nextLines = (Array.isArray(next) ? next : [next]).filter(Boolean)
  if (nextLines.length) {
    ctx.textAlign = 'center'; ctx.font = font(500, 32); ctx.fillStyle = SOFT
    for (const text of nextLines) for (const line of wrap(ctx, text, inner)) { ctx.fillText(line, W / 2, y); y += 44 }
    ctx.textAlign = 'left'
  }
  const used = y

  // Cartão final: papel, conteúdo centrado (e reduzido se não couber) e o pé.
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const main = canvas.getContext('2d')
  paintPaper(main)
  const mark = 64
  const footY = H * (1 - 0.09) - mark
  const top = H * 0.1
  const room = footY - 70 - top
  const k = Math.min(1, room / used)
  const dw = W * k, dh = used * k
  main.drawImage(layer, 0, 0, W, used, (W - dw) / 2, top + (room - dh) / 2, dw, dh)

  main.textBaseline = 'middle'
  main.font = font(600, 27); main.letterSpacing = '4px'
  const handle = INSTAGRAM_HANDLE.toUpperCase()
  const hw = main.measureText(handle).width
  const fx = (W - (mark + 22 + hw)) / 2
  roundRect(main, fx, footY, mark, mark, 18); main.fillStyle = INK; main.fill()
  drawBrandSymbol(main, fx, footY, mark)
  main.fillStyle = INK
  main.fillText(handle, fx + mark + 22, footY + mark / 2 + 1)
  main.letterSpacing = '0px'

  return new Promise(resolve => canvas.toBlob(blob => resolve(blob), 'image/png'))
}

export async function shareRecapImage(blob, { title, text, fileName = 'seu-mes.png' }) {
  // Ver src/utils/shareImage.js: só o cancelamento conta como desistência;
  // outro erro salva o arquivo. Devolve false só se a pessoa cancelou.
  const status = await shareImageBlob(blob, fileName, { title, text })
  return status !== 'cancelled'
}
