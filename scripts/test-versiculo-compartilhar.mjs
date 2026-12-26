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

// Cartão de compartilhar da leitura: os três estilos da identidade.
const leitura = src('src/bible/verseCardImage.js')
const tela = src('src/screens/ReadingBlockView.jsx')
const tr = src('src/i18n/translations.js')
check('leitura: estilos laranja, claro e escuro', /VERSE_CARD_STYLES = \['orange', 'paper', 'dark'\]/.test(leitura), true)
check('leitura: começa no laranja', tela.includes("useState('orange')"), true)
check('leitura: @ do perfil certo no pé', [leitura.includes('INSTAGRAM_HANDLE.toUpperCase()'), leitura.includes("'@jesuscorner'")], [true, false])
check('leitura: nome dos estilos para leitor de tela nos dois idiomas', ['orange', 'paper', 'dark'].map(id => (tr.match(new RegExp(`shareStyle_${id}:`, 'g')) || []).length), [2, 2, 2])

// Resumo do mês: formato dos Stories, na mesma identidade.
const resumo = src('src/recap/recapImage.js')
check('resumo do mês: 1080×1920', [/const W = 1080/.test(resumo), /const H = 1920/.test(resumo)], [true, true])
check('resumo do mês: @ do perfil no pé', resumo.includes('INSTAGRAM_HANDLE.toUpperCase()'), true)
check('resumo do mês: o App não manda mais o logotipo em texto', src('src/App.jsx').includes("renderRecapImage({ month, title, tiles, verse, next: nextBookLabel ? L('next', { book: nextBookLabel }) : null })"), true)

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
