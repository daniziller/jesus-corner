// Logo unificado: o símbolo da marca tem sempre as três linhas nas páginas,
// em qualquer tamanho (ícone, favicon, cabeçalhos, imagens de compartilhar),
// e as imagens em canvas desenham o símbolo pela mesma geometria
// (src/brand/brandCanvas.js), não à mão.
import { readFileSync } from 'node:fs'
import { brandSymbolShapes, defaultLineCount } from '../src/brand/brandSymbol.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) falhas++
  console.log(`${ok ? 'OK' : 'FALHOU'} ${label}${ok ? '' : ` — veio ${JSON.stringify(actual)}, esperado ${JSON.stringify(expected)}`}`)
}
const linhas = n => brandSymbolShapes(n).filter(s => s.kind === 'line').length
const TAMANHOS = [16, 26, 28, 32, 34, 44, 52, 66, 90, 192, 512, 1024]
check('três linhas por página em todos os tamanhos', TAMANHOS.map(linhas), TAMANHOS.map(() => 6))
check('padrão de linhas é sempre 3', TAMANHOS.map(defaultLineCount), TAMANHOS.map(() => 3))
check('lines: 0 explícito ainda tira as linhas (ícone de notificação)', brandSymbolShapes(48, { lines: 0 }).filter(s => s.kind === 'line').length, 0)
check('tamanhos pequenos em pixels inteiros', brandSymbolShapes(32).filter(s => s.kind !== 'tile').every(s => [s.x, s.y, s.w, s.h].every(Number.isInteger)), true)

const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
for (const f of ['src/home/verseShareImage.js', 'src/bible/verseCardImage.js', 'src/recap/recapImage.js', 'src/routine/dayCompleteImage.js']) {
  const s = src(f)
  check(`${f}: usa drawBrandSymbol`, /drawBrandSymbol\(/.test(s), true)
  check(`${f}: sem páginas do logo desenhadas à mão`, /fillStyle = '#A29A91'/.test(s), false)
}
if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
