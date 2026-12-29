// O primeiro "voltar" de um texto da Bíblia devolve a pessoa ao lugar de
// onde ela veio (src/biblia/origemMath.js) — e a ligação disso no App.
// node scripts/test-voltar-a-origem.mjs
import { readFileSync } from 'node:fs'
import { OUTSIDE, originAfterJump, readerBackGoesTo } from '../src/biblia/origemMath.js'
let failures = 0
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${label}`)
  if (!ok) console.log(`    esperado: ${JSON.stringify(want)}\n    recebido: ${JSON.stringify(got)}`)
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const busca = { kind: 'busca', view: { query: 'pastor', filter: 'all', testament: 'all' }, themeId: null }
const plano = { blockId: 'b1', passage: { book: 'Gênesis', chapter: 2 } }
check('veio de outra tela: a origem é a que o pulo traz', originAfterJump(null, { book: 'João', origin: OUTSIDE }), { kind: 'fora' })
check('um pulo que diz "sem origem" apaga a que havia', originAfterJump(busca, { book: 'João', origin: null }), null)
check('pulo de dentro da leitura do plano: volta para ela', originAfterJump(busca, { book: 'João' }, plano), { kind: 'plano', ...plano })
check('pulo de dentro de um texto que já tinha origem: continua a mesma', [originAfterJump(busca, { book: 'João' }), originAfterJump(null, { book: 'João' })], [busca, null])
check('aberto direto no texto: volta à origem', [readerBackGoesTo(OUTSIDE, true), readerBackGoesTo(busca, true)], ['origem', 'origem'])
check('aberto pela grade do livro, ou sem origem: volta à grade', [readerBackGoesTo(OUTSIDE, false), readerBackGoesTo(null, true)], ['grade', 'grade'])

const app = src('src/App.jsx')
check('App: a aba Bíblia sabe voltar para a tela de origem', /<JourneyScreen[^\n]*onLeaveToOrigin=\{goBack\} originRef=\{bibleOriginRef\}/.test(app), true)
const busca2 = src('src/screens/BuscaScreen.jsx')
check('voltar para a busca não sobe o teclado sobre os resultados', [/autoFocus=\{!initialView\}/.test(busca2), /autoFocus = true/.test(src('src/components/biblia/BuscaPartes.jsx')), /autoFocus=\{!isSearching\(search\)\}/.test(src('src/screens/BuscaDaBibliotecaScreen.jsx'))], [true, true, true])
const bib = src('src/screens/BibliotecaScreen.jsx')
check('selo: abre as notas daquele livro e a reflexão certa, e o voltar devolve ao selo', [/openLibraryAt\(\{ type: 'nota', book \}\)/.test(app), /openLibraryAt\(\{ itemKey: `reflexao:\$\{noteKey\}` \}\)/.test(app), /goBackFrom\(view\.back\)/.test(bib), /onLeaveToOrigin\(\)/.test(bib)], [true, true, true, true])

console.log(failures === 0 ? '\nTudo certo.' : `\n${failures} falha(s).`)
if (failures) process.exit(1)
