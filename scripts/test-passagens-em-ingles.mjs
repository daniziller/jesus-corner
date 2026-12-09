// Passagens famosas da busca em inglês (N10 da varredura): quem usa o app
// em inglês vê "The Prodigal Son" e acha a passagem digitando em inglês.
// node scripts/test-passagens-em-ingles.mjs
import { readFileSync } from 'node:fs'
import { NAMED_PASSAGES } from '../src/data/passagensComNome.js'
import { passageName, passageSearchTerms, featuredPassages } from '../src/busca/buscaMath.js'
import { buildMatcher, searchPassages } from '../src/busca/palavra.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')
const titles = (q, lang) => searchPassages(buildMatcher(q), NAMED_PASSAGES, lang).map(r => r.title)

check('toda passagem tem nome e palavras em inglês', NAMED_PASSAGES.filter(p => !p.nomeEn || !p.palavrasEn?.length).map(p => p.nome), [])
check('nenhum nome em inglês repetido', new Set(NAMED_PASSAGES.map(p => p.nomeEn)).size, NAMED_PASSAGES.length)
check('destaques em inglês', featuredPassages(NAMED_PASSAGES).map(p => passageName(p, 'en')), ['The Lord Is My Shepherd', 'The Sermon on the Mount', 'The Prodigal Son', 'Love'])
check('destaques em português continuam iguais', featuredPassages(NAMED_PASSAGES).map(p => passageName(p, 'pt')), ['O Senhor é o meu pastor', 'O sermão do monte', 'O filho pródigo', 'O amor'])
check('em inglês, acha digitando em inglês', [titles('prodigal son', 'en'), titles('lions den', 'en'), titles("lord's prayer", 'en')], [['The Prodigal Son'], ["Daniel in the Lions' Den"], ["The Lord's Prayer"]])
check('em inglês, ainda acha pelo nome em português', titles('filho pródigo', 'en'), ['The Prodigal Son'])
check('em português, acha em português e não pelo inglês', [titles('filho pródigo', 'pt'), titles('prodigal', 'pt')], [['O filho pródigo'], []])
check('palavras de busca: inglês primeiro, depois português', passageSearchTerms(NAMED_PASSAGES.find(p => p.nome === 'O amor'), 'en').slice(0, 2), ['Love', 'love chapter'])
check('a lista de destaque da tela usa o nome no idioma', /<ListaLinha key=\{p\.nome\} title=\{passageName\(p, lang\)\}/.test(ler('src/screens/BuscaScreen.jsx')), true)

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes das passagens em inglês passaram.')
