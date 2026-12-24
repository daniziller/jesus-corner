// brandCanvas.js — desenha o símbolo da marca num <canvas> (imagens de
// compartilhar: versículo, dia completo, resumo do mês). Mesma geometria do
// BrandMark.jsx e dos ícones (brandSymbol.js), com as três linhas.
import { brandSymbolShapes, BRAND_COLORS } from './brandSymbol.js'

// Desenha páginas, linhas e lombada num quadrado de `size` px em (x, y).
// O fundo (tile) fica com quem chama, que escolhe cor, borda e raio.
// colors: { page, line, spine } — padrão: as cores da marca sobre o tile preto.
export function drawBrandSymbol(ctx, x, y, size, colors = {}) {
  const c = { page: BRAND_COLORS.page, line: BRAND_COLORS.ink, spine: BRAND_COLORS.spine, ...colors }
  for (const sh of brandSymbolShapes(size)) {
    if (sh.kind === 'tile') continue
    ctx.fillStyle = sh.kind === 'page' ? c.page : sh.kind === 'line' ? c.line : c.spine
    const r = Math.min(sh.r, sh.w / 2, sh.h / 2)
    ctx.beginPath()
    if (ctx.roundRect) ctx.roundRect(x + sh.x, y + sh.y, sh.w, sh.h, r)
    else ctx.rect(x + sh.x, y + sh.y, sh.w, sh.h)
    ctx.fill()
  }
}
