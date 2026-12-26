// test-versiculo-compartilhar.mjs — o cartão de compartilhar o versículo
// segue a identidade do Instagram (fundo laranja, rótulo espaçado,
// referência em caixa branca, símbolo + @ no pé) e o rótulo só aparece
// quando quem chama manda (a Home manda "Versículo do dia"; o estudo não).
import { readFileSync } from 'node:fs'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) falhas++
  console.log(`${ok ? 'OK' : 'FALHOU'}  ${label}${ok ? '' : ` — veio ${JSON.stringify(actual)}, esperado ${JSON.stringify(expected)}`}`)
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const img = src('src/home/verseShareImage.js')
const home = src('src/screens/HomeScreen.jsx')
const estudo = src('src/screens/StudyDayScreen.jsx')

check('fundo laranja da marca', img.includes("'#F0662B'"), true)
check('referência em caixa branca', /roundRect\(ctx, left, y, refW/.test(img), true)
check('@ do Instagram em caixa alta no pé', img.includes('INSTAGRAM_HANDLE.toUpperCase()'), true)
check('rótulo fixo em português saiu do desenho', img.includes("'VERSÍCULO DO DIA'"), false)
check('rótulo só quando vem por parâmetro', /if \(label\)/.test(img), true)
check('a Home manda o rótulo traduzido', home.includes("label: L('verseOfDay')"), true)
check('o estudo não manda rótulo', /renderVerseShareImage\([^)]*label/.test(estudo), false)

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
