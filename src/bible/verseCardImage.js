import { drawBrandSymbol } from '../brand/brandCanvas.js'
import { INSTAGRAM_HANDLE } from '../home/verseShareImage.js'
import { shareImageBlob } from '../utils/shareImage'
import { saveBlobAsFile } from '../utils/saveFile'
// verseCardImage.js — a imagem de compartilhar versículos da leitura
// (Compartilhar, na seleção de versículos). Segue a identidade visual do
// Instagram do Jesus' Corner (feita pela Aurora), como o post de João 1:14:
// a referência pequena em caixa alta e espaçada no alto, o versículo claro
// e direto, a nota da pessoa (se ela quiser) e, no pé, o símbolo com o @
// do perfil. Três estilos — laranja e claro (os dois dos posts) e escuro —
// em três proporções. O que se vê no editor é a própria imagem, reduzida.
const FORMATS = {
  portrait: { w: 1080, h: 1350 },
  square: { w: 1080, h: 1080 },
  story: { w: 1080, h: 1920 },
}

const INK = '#1A1714'
const ORANGE = '#F0662B'

// text = versículo; label = referência no alto; strong = a parte forte do
// rótulo; muted = nota; grain = força do grão do papel.
const STYLES = {
  orange: { text: '#FFFFFF', label: 'rgba(255,255,255,.82)', strong: '#FFFFFF', muted: 'rgba(255,255,255,.85)', handle: '#FFFFFF', grain: 14 },
  paper:  { text: INK, label: 'rgba(26,23,20,.6)', strong: INK, muted: 'rgba(26,23,20,.62)', handle: INK, grain: 12 },
  dark:   { text: '#FFFFFF', label: 'rgba(255,255,255,.6)', strong: ORANGE, muted: 'rgba(255,255,255,.62)', handle: 'rgba(255,255,255,.85)', grain: 8 },
}

export const VERSE_CARD_STYLES = ['orange', 'paper', 'dark']
export const VERSE_CARD_FORMATS = ['portrait', 'square', 'story']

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

function paintBackground(ctx, W, H, style) {
  if (style === 'orange') {
    const g = ctx.createLinearGradient(W, 0, 0, H)
    g.addColorStop(0, '#FF9360'); g.addColorStop(0.45, '#F7783D'); g.addColorStop(1, ORANGE)
    ctx.fillStyle = g
  } else ctx.fillStyle = style === 'paper' ? '#F2F0ED' : INK
  ctx.fillRect(0, 0, W, H)
  try {
    const amount = STYLES[style].grain
    const img = ctx.getImageData(0, 0, W, H)
    const d = img.data
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * amount
      d[i] += n; d[i + 1] += n; d[i + 2] += n
    }
    ctx.putImageData(img, 0, 0)
  } catch { /* sem grão */ }
}

export async function renderVerseCardImage({ text, ref, versionShort, note, style = 'orange', format = 'portrait' }) {
  if (typeof document === 'undefined') return null
  try { await Promise.all([document.fonts?.load?.('500 60px Manrope'), document.fonts?.load?.('800 60px Manrope')]) } catch { /* segue com fallback */ }
  const font = (weight, size) => `${weight} ${size}px Manrope, system-ui, sans-serif`

  const { w: W, h: H } = FORMATS[format] ?? FORMATS.portrait
  const st = STYLES[style] ?? STYLES.orange
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d')
  paintBackground(ctx, W, H, STYLES[style] ? style : 'orange')
  ctx.textBaseline = 'top'

  const COL = format === 'square' ? 840 : 820
  const left = (W - COL) / 2
  const mark = format === 'square' ? 52 : 60
  const footY = format === 'story' ? H - 210 : H - 64 - mark
  const top = format === 'story' ? 230 : 96
  const room = footY - 70 - top

  // Medidas do bloco: rótulo + versículo + nota. A letra do versículo
  // diminui até caber; o bloco fica centrado na altura.
  const LABEL = format === 'square' ? 24 : 26
  const labelGap = format === 'square' ? 50 : 70
  ctx.font = font(500, 32)
  const noteLines = note && note.trim() ? wrap(ctx, `\u201C${note.trim()}\u201D`, COL).slice(0, 3) : []
  const noteH = noteLines.length ? 44 + noteLines.length * 44 : 0
  // Trecho muito longo (ex.: 1 Coríntios 13 inteiro): a letra desce até
  // MIN_SIZE; se ainda não couber, as últimas linhas saem com "…" — antes o
  // texto passava por cima do @ e saía pela borda de baixo. As linhas são
  // sempre quebradas no mesmo tamanho em que são desenhadas.
  const MIN_SIZE = 26
  const fits = (n, h) => LABEL + labelGap + n * h + noteH <= room
  let size = format === 'square' ? 56 : 64, lines = [], lh = 0
  for (;;) {
    ctx.font = font(500, size)
    lh = Math.round(size * 1.32)
    lines = wrap(ctx, `\u201C${text}\u201D`, COL)
    if (fits(lines.length, lh) || size <= MIN_SIZE) break
    size = Math.max(MIN_SIZE, size - 2)
  }
  if (!fits(lines.length, lh)) {
    const maxLines = Math.max(1, Math.floor((room - LABEL - labelGap - noteH) / lh))
    lines = lines.slice(0, maxLines)
    let last = lines[maxLines - 1].replace(/[\s\u201D]+$/, '')
    while (last.includes(' ') && ctx.measureText(`${last}\u2026\u201D`).width > COL) last = last.slice(0, last.lastIndexOf(' '))
    lines[maxLines - 1] = `${last}\u2026\u201D`
  }
  const block = LABEL + labelGap + lines.length * lh + noteH
  let y = top + Math.max(0, Math.round((room - block) / 2))

  // Rótulo: a referência forte e a versão leve, como "JOÃO 1:14 (NVT)".
  ctx.letterSpacing = '8px'
  const refPart = ref.toUpperCase()
  const verPart = versionShort ? `  (${versionShort.toUpperCase()})` : ''
  ctx.font = font(800, LABEL); const wR = ctx.measureText(refPart).width
  ctx.font = font(500, LABEL); const wV = ctx.measureText(verPart).width
  const lx = (W - wR - wV) / 2
  ctx.font = font(800, LABEL); ctx.fillStyle = st.strong; ctx.fillText(refPart, lx, y)
  ctx.font = font(500, LABEL); ctx.fillStyle = st.label; ctx.fillText(verPart, lx + wR, y)
  ctx.letterSpacing = '0px'
  y += LABEL + labelGap

  ctx.font = font(500, size); ctx.fillStyle = st.text
  for (const line of lines) { ctx.fillText(line, left, y); y += lh }

  // Nota (opcional, "Incluir minha nota"), com um traço laranja ao lado.
  if (noteLines.length) {
    y += 44
    ctx.fillStyle = style === 'orange' ? 'rgba(255,255,255,.7)' : ORANGE
    roundRect(ctx, left, y + 2, 5, noteLines.length * 44 - 8, 3); ctx.fill()
    ctx.font = font(500, 32); ctx.fillStyle = st.muted
    for (const line of noteLines) { ctx.fillText(line, left + 24, y); y += 44 }
  }

  // Pé: símbolo num quadradinho escuro + @ do perfil, centrados.
  ctx.font = font(600, format === 'square' ? 23 : 26); ctx.letterSpacing = '4px'
  const handle = INSTAGRAM_HANDLE.toUpperCase()
  const hw = ctx.measureText(handle).width
  const fx = (W - (mark + 20 + hw)) / 2
  roundRect(ctx, fx, footY, mark, mark, 16); ctx.fillStyle = INK; ctx.fill()
  if (style === 'dark') { ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.stroke() }
  drawBrandSymbol(ctx, fx, footY, mark)
  ctx.fillStyle = st.handle; ctx.textBaseline = 'middle'
  ctx.fillText(handle, fx + mark + 20, footY + mark / 2 + 1)
  ctx.letterSpacing = '0px'

  return new Promise(resolve => canvas.toBlob(blob => resolve(blob), 'image/png'))
}

export async function shareVerseCardImage(blob, { title, text }) {
  // Ver src/utils/shareImage.js: só o cancelamento conta como desistência;
  // outro erro salva o arquivo. Devolve false só se a pessoa cancelou.
  const status = await shareImageBlob(blob, 'versiculo.png', { title, text })
  return status !== 'cancelled'
}

// "Salvar imagem": no iPhone/iPad o link com download é ignorado (T-x3) —
// saveBlobAsFile usa a folha do sistema, que tem "Salvar imagem".
export function downloadVerseCardImage(blob) {
  if (!blob) return Promise.resolve('cancelled')
  return saveBlobAsFile(blob, 'versiculo.png')
}
