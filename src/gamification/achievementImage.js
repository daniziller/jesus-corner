// achievementImage.js — a imagem de compartilhar uma conquista: a nova
// medalha (NovaConquistaScreen) ou o livro terminado (LivroCompletoScreen).
// Formato dos Stories (1080×1920) na identidade visual do Instagram do
// Jesus' Corner (feita pela Aurora), versão clara: papel com grão, rótulo
// espaçado, a medalha ou o selo do livro grande no centro, o nome em
// destaque, a frase do momento, os números em cartões brancos e, no pé, o
// símbolo com o @ do perfil.
//
// A medalha é o próprio SVG da tela (Medalha.jsx): a tela passa o
// elemento <svg>, as variáveis de cor (var(--…)) são trocadas pelos
// valores atuais e o desenho vira imagem — sem redesenhar a medalha aqui.
import { drawBrandSymbol } from '../brand/brandCanvas.js'
import { INSTAGRAM_HANDLE } from '../home/verseShareImage.js'
import { resolveCssVars } from './cssVars.js'
import { shareImageBlob } from '../utils/shareImage'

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

function cssValue(name, fallback) {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
    return v || fallback
  } catch { return fallback }
}


function svgToImage(svgEl, size) {
  return new Promise(resolve => {
    try {
      const clone = svgEl.cloneNode(true)
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
      clone.setAttribute('width', String(size)); clone.setAttribute('height', String(size))
      const markup = resolveCssVars(new XMLSerializer().serializeToString(clone), cssValue)
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => resolve(null)
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
    } catch { resolve(null) }
  })
}

// O selo do livro (o mesmo da tela Livro completo), girado −3°.
function drawSeal(ctx, cx, top, seal, font) {
  const w = 470, h = 520
  ctx.save()
  ctx.translate(cx, top + h / 2)
  ctx.rotate(-3 * Math.PI / 180)
  ctx.translate(-w / 2, -h / 2)
  ctx.shadowColor = 'rgba(26,23,20,.22)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24
  roundRect(ctx, 0, 0, w, h, 66); ctx.fillStyle = seal.color; ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.textBaseline = 'top'; ctx.textAlign = 'left'
  ctx.font = font(800, 22); ctx.letterSpacing = '4px'; ctx.fillStyle = 'rgba(255,255,255,.7)'
  // O nome do bloco ocupa o espaço até a posição ("66/66"): em inglês,
  // "GENERAL LETTERS AND REVELATION" passava por cima dela e saía do selo.
  // Diminui a letra e, se ainda não couber, corta com "…".
  const posW = ctx.measureText(seal.pos).width
  const kickerRoom = w - 92 - posW - 24
  let kicker = seal.kicker.toUpperCase(), ks = 22
  while (ks > 15 && ctx.measureText(kicker).width > kickerRoom) { ks -= 1; ctx.font = font(800, ks) }
  while (kicker.length > 1 && ctx.measureText(kicker).width > kickerRoom) kicker = `${kicker.slice(0, -2).trimEnd()}\u2026`
  ctx.fillText(kicker, 46, 50 + (22 - ks) / 2)
  ctx.font = font(800, 22)
  ctx.textAlign = 'right'; ctx.fillText(seal.pos, w - 46, 50); ctx.textAlign = 'left'
  ctx.letterSpacing = '-7px'; ctx.font = font(800, 150); ctx.fillStyle = '#FFFFFF'
  ctx.fillText(seal.sigla, 40, 130)
  ctx.letterSpacing = '0px'
  let ns = 44
  ctx.font = font(800, ns)
  while (ns > 26 && ctx.measureText(seal.name).width > w - 92) { ns -= 2; ctx.font = font(800, ns) }
  ctx.fillText(seal.name, 46, 300)
  ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(46, 384, w - 92, 2)
  if (seal.date) {
    let ds = 30
    ctx.font = font(600, ds)
    while (ds > 18 && ctx.measureText(seal.date).width > w - 92) { ds -= 2; ctx.font = font(600, ds) }
    ctx.fillStyle = 'rgba(255,255,255,.88)'; ctx.fillText(seal.date, 46, 414)
  }
  ctx.restore()
  return h + 40
}

// data: { kicker, title, phrase?, highlight?, stats: [{ label, value }],
//   medalSvg? (elemento <svg> da Medalha) | seal? ({ color, kicker, pos,
//   sigla, name, date }) }. Tudo já traduzido por quem chama.
export async function renderAchievementImage(data) {
  if (typeof document === 'undefined') return null
  try { await Promise.all([document.fonts?.load?.('500 60px Manrope'), document.fonts?.load?.('800 60px Manrope')]) } catch { /* segue com fallback */ }
  const font = (weight, size) => `${weight} ${size}px Manrope, system-ui, sans-serif`
  const medal = data.medalSvg ? await svgToImage(data.medalSvg, 420) : null

  // Conteúdo numa camada, depois centrado (e reduzido, se precisar).
  const layer = document.createElement('canvas')
  layer.width = W; layer.height = 2600
  const ctx = layer.getContext('2d')
  ctx.textBaseline = 'top'
  const inner = W - PAD * 2
  let y = 0

  ctx.textAlign = 'center'
  ctx.font = font(700, 28); ctx.letterSpacing = '8px'; ctx.fillStyle = ACCENT
  ctx.fillText(data.kicker.toUpperCase(), W / 2 + 4, y)
  ctx.letterSpacing = '0px'
  y += 28 + 130

  if (medal) {
    // Dois anéis suaves atrás, como na tela.
    const c = y + 210
    ctx.beginPath(); ctx.arc(W / 2, c, 300, 0, Math.PI * 2); ctx.fillStyle = 'rgba(240,102,43,.06)'; ctx.fill()
    ctx.beginPath(); ctx.arc(W / 2, c, 258, 0, Math.PI * 2); ctx.fillStyle = 'rgba(240,102,43,.08)'; ctx.fill()
    ctx.drawImage(medal, (W - 420) / 2, y, 420, 420)
    y += 420 + 140
  } else if (data.seal) {
    y += drawSeal(ctx, W / 2, y, data.seal, font) + 40
  }

  ctx.textAlign = 'center'
  ctx.font = font(800, 80); ctx.letterSpacing = '-2.5px'; ctx.fillStyle = INK
  for (const line of wrap(ctx, data.title, inner - 20)) { ctx.fillText(line, W / 2, y); y += 90 }
  ctx.letterSpacing = '0px'
  y += 20

  if (data.phrase) {
    ctx.font = font(500, 40); ctx.fillStyle = SOFT
    for (const line of wrap(ctx, data.phrase, inner - 80)) { ctx.fillText(line, W / 2, y); y += 56 }
    y += 30
  }

  // Destaque na caixa laranja (ex.: "3 de 6 degraus").
  if (data.highlight) {
    ctx.font = font(800, 34)
    const hw = ctx.measureText(data.highlight).width + 44
    roundRect(ctx, (W - hw) / 2, y, hw, 62, 10); ctx.fillStyle = ACCENT; ctx.fill()
    ctx.fillStyle = '#FFFFFF'; ctx.fillText(data.highlight, W / 2, y + 14)
    y += 62 + 40
  }

  ctx.textAlign = 'left'
  const stats = (data.stats ?? []).filter(s => s && s.value)
  if (stats.length) {
    const gap = 20, sh = 170
    const sw = (inner - gap * (stats.length - 1)) / stats.length
    stats.forEach((st, i) => {
      const x = PAD + i * (sw + gap)
      roundRect(ctx, x, y, sw, sh, 32); ctx.fillStyle = '#FFFFFF'; ctx.fill()
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(26,23,20,.07)'; ctx.stroke()
      ctx.font = font(800, 22); ctx.letterSpacing = '4px'; ctx.fillStyle = SOFT
      ctx.fillText(st.label.toUpperCase(), x + 32, y + 36)
      ctx.letterSpacing = '0px'
      ctx.font = font(800, 48); ctx.fillStyle = INK
      ctx.fillText(st.value, x + 32, y + 80)
    })
    y += sh + 20
  }
  const used = y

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

// Arquivo primeiro (Instagram/WhatsApp só aparecem no seletor com um
// arquivo); sem suporte, salva a imagem.
export async function shareAchievementImage(blob, { title, text }) {
  // Ver src/utils/shareImage.js: só o cancelamento conta como desistência;
  // outro erro salva o arquivo. Devolve false só se a pessoa cancelou.
  const status = await shareImageBlob(blob, 'conquista.png', { title, text })
  return status !== 'cancelled'
}
