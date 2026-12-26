import { drawBrandSymbol } from '../brand/brandCanvas.js'
// verseShareImage.js — cartão do "Versículo do dia" (Home) e dos versículos
// do estudo, desenhado num canvas no formato do Instagram Stories
// (1080×1920, 9:16). Segue a identidade visual do Instagram do Jesus' Corner
// (feita pela Aurora): fundo laranja com textura leve de papel, rótulo
// pequeno em caixa alta e espaçado, texto claro e direto, um destaque em
// caixa branca (aqui, a referência) e no pé o símbolo com o @ do perfil.
// O caminho até o Instagram é o share sheet do sistema com o arquivo
// (navigator.share), o mesmo de recap/recapImage.js.
const W = 1080
const H = 1920
const COL = 820 // largura da coluna de texto, centrada como nos posts
const INK = '#1A1714'
const ORANGE = '#F0662B'
export const INSTAGRAM_HANDLE = '@jesuscorner.app'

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

// Fundo: laranja mais claro no alto à direita, mais forte embaixo, e um
// grão fino por cima, como o papel dos posts.
function paintBackground(ctx) {
  const g = ctx.createLinearGradient(W, 0, 0, H)
  g.addColorStop(0, '#FF9360')
  g.addColorStop(0.45, '#F7783D')
  g.addColorStop(1, '#F0662B')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  try {
    const img = ctx.getImageData(0, 0, W, H)
    const d = img.data
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * 14
      d[i] += n; d[i + 1] += n; d[i + 2] += n
    }
    ctx.putImageData(img, 0, 0)
  } catch { /* sem textura, segue o degradê */ }
}

export async function renderVerseShareImage({ text, ref, version, label }) {
  if (typeof document === 'undefined') return null
  try { await Promise.all([document.fonts?.load?.('500 60px Manrope'), document.fonts?.load?.('800 60px Manrope')]) } catch { /* segue com fallback */ }
  const font = (weight, size) => `${weight} ${size}px Manrope, system-ui, sans-serif`

  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d')
  paintBackground(ctx)
  ctx.textBaseline = 'top'
  const left = (W - COL) / 2

  // Mede o bloco (rótulo + versículo + referência) para centrá-lo na
  // altura; a fonte do versículo diminui se ele for longo.
  const LABEL_SIZE = 28
  const labelGap = label ? 90 : 0
  const quoted = `\u201C${text}\u201D`
  const room = 1180
  let size = 66, lines = [], lh = 0
  while (size > 38) {
    ctx.font = font(500, size)
    lh = Math.round(size * 1.32)
    lines = wrap(ctx, quoted, COL)
    if (lines.length * lh <= room) break
    size -= 4
  }
  const refText = version ? `${ref} \u00B7 ${version}` : ref
  const REF_SIZE = 40
  const refBoxH = REF_SIZE + 30
  const block = (label ? LABEL_SIZE + labelGap : 0) + lines.length * lh + 70 + refBoxH
  let y = Math.max(220, Math.round((H - 260 - block) / 2) + 60)

  if (label) {
    ctx.font = font(600, LABEL_SIZE); ctx.fillStyle = 'rgba(255,255,255,.88)'
    ctx.letterSpacing = '9px'; ctx.textAlign = 'center'
    ctx.fillText(label.toUpperCase(), W / 2 + 4.5, y)
    ctx.letterSpacing = '0px'; ctx.textAlign = 'left'
    y += LABEL_SIZE + labelGap
  }

  ctx.font = font(500, size); ctx.fillStyle = '#FFFFFF'
  for (const line of lines) { ctx.fillText(line, left, y); y += lh }
  y += 70

  // Destaque em caixa branca, como "graça e verdade" no post de João 1:14.
  ctx.font = font(800, REF_SIZE)
  const refW = ctx.measureText(refText).width + 40
  roundRect(ctx, left, y, refW, refBoxH, 8); ctx.fillStyle = '#FFFFFF'; ctx.fill()
  ctx.fillStyle = ORANGE; ctx.fillText(refText, left + 20, y + 16)

  // Pé: símbolo num quadradinho escuro + @ do perfil, centrados.
  const mark = 60, footY = H - 210
  ctx.font = font(600, 26); ctx.letterSpacing = '4px'
  const handle = INSTAGRAM_HANDLE.toUpperCase()
  const hw = ctx.measureText(handle).width
  const total = mark + 22 + hw
  const fx = (W - total) / 2
  roundRect(ctx, fx, footY, mark, mark, 16); ctx.fillStyle = INK; ctx.fill()
  drawBrandSymbol(ctx, fx, footY, mark)
  ctx.fillStyle = '#FFFFFF'; ctx.textBaseline = 'middle'
  ctx.fillText(handle, fx + mark + 22, footY + mark / 2 + 1)
  ctx.letterSpacing = '0px'

  return new Promise(resolve => canvas.toBlob(blob => resolve(blob), 'image/png'))
}

// Mesmo mecanismo de shareRecapImage (recap/recapImage.js) — arquivo
// primeiro (Instagram/WhatsApp/etc. aparecem no seletor nativo só quando o
// compartilhamento é de um arquivo, não de texto solto); sem suporte,
// abre a imagem numa aba nova pra salvar manualmente.
export async function shareVerseImage(blob, { title, text }) {
  if (!blob) return false
  const file = new File([blob], 'versiculo-do-dia.png', { type: 'image/png' })
  if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title, text }); return true } catch { return false }
  }
  if (typeof navigator !== 'undefined' && navigator.share) {
    try { await navigator.share({ title, text }); return true } catch { /* cai no fallback */ }
  }
  const url = URL.createObjectURL(blob)
  window.open(url, '_blank', 'noopener')
  setTimeout(() => URL.revokeObjectURL(url), 60000)
  return true
}
