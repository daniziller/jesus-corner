// dayCompleteImage.js — a imagem exportável do dia concluído. A MESMA
// função desenha o cartão reduzido do editor (DayShareScreen.jsx, aberto
// por "Compartilhar meu dia") e o arquivo final 1080×1920: o "painel" É a
// imagem. Segue a identidade visual do Instagram do Jesus' Corner (feita
// pela Aurora), na versão clara dos posts: papel claro com grão, rótulo
// pequeno em caixa alta e espaçado, texto centrado, destaque em caixa
// laranja e, no pé, o símbolo com o @ do perfil. O cartão do versículo
// (home/verseShareImage.js) usa a versão laranja da mesma identidade.
import { saveBlobAsFile } from '../utils/saveFile'
import { computeSlices, fillPath, markerAngle, point, MARKER_RADIUS, CENTER } from '../gamification/wheelGeometry.js'
import { blockById } from '../data/gamificationBlocks.js'
import { drawBrandSymbol } from '../brand/brandCanvas.js'
import { INSTAGRAM_HANDLE } from '../home/verseShareImage.js'
import { shareImageBlob } from '../utils/shareImage'
import { stepBarWidths } from '../recap/stepBarMath.js'

const W = 1080
const H = 1920
const PAD = 84
const INK = '#1A1714'
const ACCENT = '#F0662B'
const PAPER = '#F2F0ED'
const CARD = '#FFFFFF'
const CARD_EDGE = 'rgba(26,23,20,.07)'
const SOFT = 'rgba(26,23,20,.55)'

const SLICES = computeSlices('livros')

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

function card(ctx, x, y, w, h, r) {
  roundRect(ctx, x, y, w, h, r); ctx.fillStyle = CARD; ctx.fill()
  ctx.lineWidth = 2; ctx.strokeStyle = CARD_EDGE; ctx.stroke()
}

// Papel claro com um grão fino, como o fundo dos posts.
function paintPaper(ctx) {
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H)
  try {
    const img = ctx.getImageData(0, 0, W, H)
    const d = img.data
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * 12
      d[i] += n; d[i + 1] += n; d[i + 2] += n
    }
    ctx.putImageData(img, 0, 0)
  } catch { /* sem grão, segue o papel liso */ }
}

// data: { dayNumber, dateLabel (já formatado), name, phrase (ou null),
//   minutes: {prayer,reading,study,reflection} (segundos), totalSeconds,
//   titleWithName/titleWithoutName (sem tempo: "Diego leu Gênesis 41
//   hoje."), percentRead ("4,2%"), reads ({ livro: capítulos lidos }),
//   currentBook (nome canônico do livro de hoje, ou null),
//   book: { label, lidos, total, blocoId } | null, week: { feitos, meta } | null,
//   labels: { day, minutes ("32 minutos"), withGod, phraseSub, ofBible,
//     bookCount ("41 de 50"), sealLeft, weekValue ("1 de 4"), daysThisWeek,
//     prayer, reading, reflection, min } }. `labels` já chega traduzida de
//   DayShareScreen.jsx — nenhum texto fica preso em português aqui.
// include: { phrase, times, whereInBible, name } — chips do editor. Cada
// parte desligada sai sem deixar buraco.

function cssColor(name, fallback) {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
    return v || fallback
  } catch { return fallback }
}

// A roda da Bíblia (mesma geometria de RodaDaBiblia.jsx, em canvas): o
// trilho de cada livro no tom do bloco, o lido na cor do bloco e o ponto
// laranja no livro de hoje.
function drawWheel(ctx, x, y, size, { reads, currentBook, center1, center2 }) {
  const k = size / 300
  ctx.save()
  ctx.translate(x, y); ctx.scale(k, k)
  for (const s of SLICES) {
    const block = blockById(s.blocoId)
    ctx.fillStyle = cssColor(`--bloco-${s.blocoId}-tom`, block?.tom ?? '#E8E3DC')
    ctx.fill(new Path2D(s.trail))
    const fill = fillPath(s, reads?.[s.nome] ?? 0, 'livros')
    if (fill) { ctx.fillStyle = cssColor(`--bloco-${s.blocoId}`, block?.cor ?? '#888'); ctx.fill(new Path2D(fill)) }
  }
  const current = currentBook ? SLICES.find(s => s.nome === currentBook) : null
  if (current) {
    const [mx, my] = point(MARKER_RADIUS, markerAngle(current, reads?.[current.nome] ?? 0, 'livros'))
    ctx.beginPath(); ctx.arc(mx, my, 5.5, 0, Math.PI * 2)
    ctx.fillStyle = ACCENT; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke()
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'
  if (center1) { ctx.font = `800 46px Manrope, system-ui, sans-serif`; ctx.fillStyle = INK; ctx.fillText(center1, CENTER, CENTER + 8) }
  if (center2) { ctx.font = `600 15px Manrope, system-ui, sans-serif`; ctx.fillStyle = SOFT; ctx.fillText(center2, CENTER, CENTER + 32) }
  ctx.restore()
}

export async function renderDayCompleteImage(data, include) {
  if (typeof document === 'undefined') return null
  try { await Promise.all([document.fonts?.load?.('500 60px Manrope'), document.fonts?.load?.('800 60px Manrope')]) } catch { /* segue com fallback */ }
  const font = (weight, size) => `${weight} ${size}px Manrope, system-ui, sans-serif`
  const L = data.labels

  // O conteúdo é desenhado numa camada à parte e depois centrado na
  // altura, entre o topo seguro e o pé — com poucas partes ligadas, o
  // cartão não fica com um buraco embaixo.
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const layer = document.createElement('canvas')
  layer.width = W; layer.height = H
  const ctx = layer.getContext('2d')

  // 12% de cima / 9% de baixo ficam sem informação (safe area do story).
  const topY = H * 0.12
  const bottomY = H * (1 - 0.09)
  const inner = W - PAD * 2
  let y = topY
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'

  // A data, como o rótulo dos posts: "DIA 12" forte, o resto leve.
  ctx.letterSpacing = '7px'
  const partA = `${L.day.toUpperCase()} ${data.dayNumber}`
  const partB = `  ·  ${data.dateLabel.toUpperCase()}`
  ctx.font = font(800, 27); const wA = ctx.measureText(partA).width
  ctx.font = font(500, 27); const wB = ctx.measureText(partB).width
  let lx = (W - wA - wB) / 2
  ctx.font = font(800, 27); ctx.fillStyle = INK; ctx.fillText(partA, lx, y)
  ctx.font = font(500, 27); ctx.fillStyle = SOFT; ctx.fillText(partB, lx + wA, y)
  ctx.letterSpacing = '0px'
  y += 84

  // O título: o tempo em destaque na caixa laranja, a frase withGod do idioma embaixo;
  // sem "Tempos", a frase de antes ("Diego leu Gênesis 41 hoje.").
  ctx.textAlign = 'center'
  if (include.times) {
    ctx.font = font(800, 96); ctx.letterSpacing = '-3px'
    const tw = ctx.measureText(L.minutes).width
    roundRect(ctx, (W - tw) / 2 - 26, y - 4, tw + 52, 116, 14); ctx.fillStyle = ACCENT; ctx.fill()
    ctx.fillStyle = '#FFFFFF'; ctx.fillText(L.minutes, W / 2, y + 8)
    y += 128
    ctx.fillStyle = INK; ctx.fillText(L.withGod, W / 2, y)
    ctx.letterSpacing = '0px'
    y += 118
  } else {
    ctx.font = font(800, 76); ctx.letterSpacing = '-2px'; ctx.fillStyle = INK
    for (const line of wrap(ctx, include.name && data.name ? data.titleWithName : data.titleWithoutName, inner - 40)) { ctx.fillText(line, W / 2, y); y += 86 }
    ctx.letterSpacing = '0px'
    y += 30
  }

  // A frase do dia: texto limpo e centrado, entre aspas, com o rótulo
  // pequeno embaixo.
  if (include.phrase && data.phrase) {
    ctx.font = font(500, 50)
    const lines = wrap(ctx, `\u201C${data.phrase}\u201D`, inner - 80)
    ctx.fillStyle = INK
    for (const line of lines) { ctx.fillText(line, W / 2, y); y += 66 }
    y += 22
    const sub = include.name && data.name ? `${L.phraseSub} · ${data.name}` : L.phraseSub
    ctx.font = font(600, 24); ctx.letterSpacing = '5px'; ctx.fillStyle = SOFT
    ctx.fillText(sub.toUpperCase(), W / 2 + 2.5, y)
    ctx.letterSpacing = '0px'
    y += 76
  } else if (include.name && data.name && include.times) {
    // Sem a frase, o nome fica embaixo do título.
    ctx.font = font(600, 34); ctx.fillStyle = SOFT; ctx.fillText(data.name, W / 2, y - 20); y += 50
  }
  ctx.textAlign = 'left'

  // A roda e, ao lado, o livro em andamento e os dias da semana.
  if (include.whereInBible) {
    const gap = 22
    const wheelBox = 382
    const rowH = data.book && data.week ? 428 : 382
    card(ctx, PAD, y, wheelBox, rowH, 40)
    drawWheel(ctx, PAD + 26, y + (rowH - 330) / 2, 330, { reads: data.reads, currentBook: data.currentBook, center1: data.percentRead, center2: L.ofBible })
    const rx = PAD + wheelBox + gap
    const rw = inner - wheelBox - gap
    let ry = y
    if (data.book) {
      const bh = data.week ? 248 : rowH
      card(ctx, rx, ry, rw, bh, 34)
      const block = blockById(data.book.blocoId)
      const cor = cssColor(`--bloco-${data.book.blocoId}`, block?.cor ?? ACCENT)
      ctx.font = font(800, 30); ctx.fillStyle = INK; ctx.fillText(data.book.label, rx + 32, ry + 30)
      ctx.font = font(800, 50); ctx.letterSpacing = '-1.5px'; ctx.fillText(L.bookCount, rx + 32, ry + 78); ctx.letterSpacing = '0px'
      const barY = ry + 150
      roundRect(ctx, rx + 32, barY, rw - 64, 12, 6); ctx.fillStyle = 'rgba(26,23,20,.08)'; ctx.fill()
      const ratio = Math.max(0, Math.min(1, data.book.lidos / data.book.total))
      if (ratio > 0) { roundRect(ctx, rx + 32, barY, Math.max(12, (rw - 64) * ratio), 12, 6); ctx.fillStyle = cor; ctx.fill() }
      if (L.sealLeft) { ctx.font = font(600, 25); ctx.fillStyle = SOFT; ctx.fillText(L.sealLeft, rx + 32, barY + 32) }
      ry += bh + gap
    }
    if (data.week) {
      const wh = data.book ? rowH - 248 - gap : rowH
      card(ctx, rx, ry, rw, wh, 34)
      ctx.font = font(800, 48); ctx.letterSpacing = '-1.5px'; ctx.fillStyle = INK; ctx.fillText(L.weekValue, rx + 32, ry + 28); ctx.letterSpacing = '0px'
      ctx.font = font(600, 25); ctx.fillStyle = SOFT; ctx.fillText(L.daysThisWeek, rx + 32, ry + 92)
    }
    y += rowH + 22
  }

  // A barra dos passos, com o nome e os minutos de cada um.
  if (include.times) {
    const steps = [['prayer', L.prayer], ['reading', L.reading], ['study', L.study], ['reflection', L.reflection]]
      .map(([key, label]) => ({ key, label, secs: data.minutes?.[key] ?? 0 }))
      .filter(st => st.secs > 0)
    if (steps.length) {
      const pad = 38
      const h = 164
      card(ctx, PAD, y, inner, h, 36)
      const barW = inner - pad * 2
      const gap = 8
      const weights = steps.map(st => Math.max(1, Math.round(st.secs / 60)))
      let bx = PAD + pad
      // Largura mínima de cada segmento: o nome ou os minutos, o maior.
      const minWidths = steps.map((st, i) => {
        ctx.font = font(800, 27); const a = ctx.measureText(st.label).width
        ctx.font = font(600, 25); const b = ctx.measureText(`${weights[i]} ${L.min}`).width
        return Math.ceil(Math.max(a, b)) + 18
      })
      const widths = stepBarWidths(weights, minWidths, barW, gap)
      steps.forEach((st, i) => {
        const w = widths[i]
        roundRect(ctx, bx, y + 30, w, 12, 6); ctx.fillStyle = ACCENT; ctx.fill()
        ctx.font = font(800, 27); ctx.fillStyle = INK; ctx.fillText(st.label, bx, y + 64)
        ctx.font = font(600, 25); ctx.fillStyle = SOFT; ctx.fillText(`${weights[i]} ${L.min}`, bx, y + 102)
        bx += w + gap
      })
      y += h + 22
    }
  }

  const mark = 64
  const footY = bottomY - mark
  const used = y - 22 - topY
  const offset = Math.max(0, Math.round((footY - 80 - topY - used) / 2))
  const main = canvas.getContext('2d')
  paintPaper(main)
  main.drawImage(layer, 0, offset)

  // Pé: símbolo num quadradinho escuro + @ do perfil, centrados.
  {
  const ctx = main
  ctx.font = font(600, 27); ctx.letterSpacing = '4px'
  const handle = INSTAGRAM_HANDLE.toUpperCase()
  const hw = ctx.measureText(handle).width
  const fx = (W - (mark + 22 + hw)) / 2
  roundRect(ctx, fx, footY, mark, mark, 18); ctx.fillStyle = INK; ctx.fill()
  drawBrandSymbol(ctx, fx, footY, mark)
  ctx.fillStyle = INK; ctx.textBaseline = 'middle'
  ctx.fillText(handle, fx + mark + 22, footY + mark / 2 + 1)
  ctx.letterSpacing = '0px'
  }

  return new Promise(resolve => canvas.toBlob(blob => resolve(blob), 'image/png'))
}

// Mesmo mecanismo de home/verseShareImage.js (shareVerseImage) — arquivo
// primeiro (Instagram/WhatsApp etc. só aparecem no seletor nativo com um
// arquivo, não com texto solto).
export async function shareDayCompleteImage(blob, { title, text }) {
  // Ver src/utils/shareImage.js: só o cancelamento conta como desistência;
  // outro erro salva o arquivo. Devolve false só se a pessoa cancelou.
  const status = await shareImageBlob(blob, 'meu-dia.png', { title, text })
  return status !== 'cancelled'
}

// "Salvar imagem" (37c) — download direto; no iPhone/iPad, pela folha de
// compartilhar do sistema, que tem "Salvar imagem" (T-x3: lá o link com
// download era ignorado e nada era salvo). Ver src/utils/saveFile.js.
export function downloadDayCompleteImage(blob, { title } = {}) {
  return saveBlobAsFile(blob, 'meu-dia.png', { title })
}
