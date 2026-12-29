// "O que você anotou" no resumo da semana: de onde são as anotações, com o
// nome do livro no idioma do app (src/recap/noteSourceMath.js).
// node scripts/test-resumo-anotacoes.mjs
import { readFileSync } from 'node:fs'
import { noteSourceLine } from '../src/recap/noteSourceMath.js'
let failures = 0
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${label}`)
  if (!ok) console.log(`    esperado: ${JSON.stringify(want)}\n    recebido: ${JSON.stringify(got)}`)
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const notas = [{ ref: 'Gênesis 40' }, { ref: 'Gênesis 41–42' }, { ref: '1 João 2' }, { ref: null }]
check('em português', noteSourceLine(notas, 'pt'), 'Gênesis 40, 41 e 42, 1 João 2')
check('em inglês, o nome do livro em inglês', noteSourceLine(notas, 'en'), 'Genesis 40, 41 and 42, 1 John 2')
check('só reflexões do dia (sem referência): sem linha', [noteSourceLine([{ ref: null }], 'en'), noteSourceLine([], 'pt')], [null, null])
check('a tela usa esta regra', /noteSourceLine\(/.test(src('src/screens/WeeklySummaryTextScreen.jsx')), true)

console.log(failures === 0 ? '\nTudo certo.' : `\n${failures} falha(s).`)
if (failures) process.exit(1)
