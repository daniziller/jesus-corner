// Resumo semanal com novas tentativas no domingo (S4 da varredura): se a
// primeira rodada parar perto do limite de tempo, quem ficou pra trás
// recebe nas próximas, e quem já recebeu é pulado.
// node scripts/test-resumo-semanal-rodadas.mjs
import { readFileSync } from 'node:fs'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

const vercel = JSON.parse(ler('vercel.json'))
const rodadas = vercel.crons.filter(c => c.path === '/api/send-weekly-digest').map(c => c.schedule)
check('quatro rodadas no domingo, de 10 em 10 minutos', rodadas, ['0 23 * * 0', '10 23 * * 0', '20 23 * * 0', '30 23 * * 0'])
const maxSeg = vercel.functions['api/send-weekly-digest.js'].maxDuration
check('uma rodada termina antes da próxima começar (limite ≤ 10 min)', maxSeg <= 600, true)
const digest = ler('api/send-weekly-digest.js')
const budget = Number(digest.match(/const TIME_BUDGET_MS = (\d+) \* 1000/)?.[1])
check('para sozinho antes do limite da função', budget > 0 && budget < maxSeg, true)
check('quem já recebeu nesta semana é pulado', /if \(summaries\.some\(s => s\.weekKey === weekKey\)\) \{ skippedAlreadyDone\+\+; continue \}/.test(digest), true)
check('a ordem de leitura é estável entre rodadas', /fetchAllPaged\('user_data', '[^']*', \['user_id'\]\)/.test(digest), true)

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes das rodadas do resumo semanal passaram.')
