// Desafio de grupo conta a releitura (C7 da varredura): quem entra num
// desafio e relê um capítulo que já tinha marcado antes vê esse capítulo
// contar. Antes só entravam os capítulos que viravam "lidos" pela primeira
// vez, e a tela de leitura não registrava nada ao concluir um trecho já
// marcado.
// node scripts/test-desafio-releitura.mjs
import { readFileSync } from 'node:fs'
import { mergeChallengeKeys, keysForChallenge } from '../src/groups/challengeKeys.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// ── A soma no desafio ───────────────────────────────────────────────────
check('relido e ainda fora do desafio: entra', mergeChallengeKeys(['Rute:1'], ['Rute:2', 'Rute:3']), ['Rute:1', 'Rute:2', 'Rute:3'])
check('relido e já no desafio: nada a gravar', mergeChallengeKeys(['Rute:1', 'Rute:2'], ['Rute:2']), null)
check('desafio ainda sem nada', mergeChallengeKeys(null, ['Rute:1', 'Rute:1']), ['Rute:1'])
check('nada lido: nada a gravar', mergeChallengeKeys(['Rute:1'], []), null)
check('só os livros do escopo do desafio', keysForChallenge(['Rute:1', 'Ester:2', 'Rute:4'], ['Rute']), ['Rute:1', 'Rute:4'])
check('livro com espaço no nome', keysForChallenge(['1 Samuel:3', 'Samuel:3'], ['1 Samuel']), ['1 Samuel:3'])

// ── O app passa todos os capítulos lidos, não só os novos ───────────────
const app = ler('src/App.jsx')
check('não sobrou o filtro de "só os novos" para o desafio', /recordChallengeProgressForNewlyDoneKeys/.test(app), false)
check('marcar trecho, capítulo e "Marcar lidos": todos os capítulos lidos contam', [
  /persist\.catch\(err => console\.error\('Failed to persist session progress', err\)\)\n\s*\/\/[^\n]*\n\s*if \(done\) recordChallengeProgressForKeys\(plan \? keys\.filter\(k => !readToday\.includes\(k\)\) : keys\)/.test(app),
  /persist\.catch\(err => console\.error\('Failed to persist chapter progress', err\)\)\n\s*if \(done\) recordChallengeProgressForKeys\(\[key\]\)/.test(app),
  /persist\.catch\(err => console\.error\('Failed to persist manual chapter marks', err\)\)\n\s*if \(done\) recordChallengeProgressForKeys\(keys, \{ readNow: false \}\)/.test(app),
], [true, true, true])
check('releitura não mexe na marcação, na rotina nem no fluxo guiado', /if \(rereadOnly && !keys\.some\(k => planRereadRef\.current\.includes\(k\)\)\) \{\n\s*if \(done\) recordChallengeProgressForKeys\(keys\)\n\s*return\n\s*\}/.test(app), true)
check('releitura vem antes de qualquer marcação', app.indexOf('if (rereadOnly) {') < app.indexOf('const newlyDoneKeys = done ? keys.filter(k => !base.has(k)) : []'), true)

// ── A tela de leitura registra a releitura ──────────────────────────────
const rbv = ler('src/screens/ReadingBlockView.jsx')
check('concluir ou "Continuar lendo" num trecho já lido conta a releitura', [
  /if \(opened\.reread\) onToggleSession\(passage, true, \{ rereadOnly: true \}\)\n\s*else onToggleSession\(passage, true, \{ plan: true, stop, openedOn: opened\.day \}\)/.test(rbv),
  /if \(opened\.reread\) onToggleSession\(passage, true, \{ rereadOnly: true \}\)\n\s*else onToggleSession\(passage, true, \{ plan: true, keepReading: true, openedOn: opened\.day \}\)/.test(rbv),
], [true, true])
check('as telas de leitura repassam a função como veio (a opção chega ao App)', ['BookChapterScreen', 'ChronologicalPlanScreen', 'GroupPlanReaderScreen', 'JourneyScreen', 'ThemePlanScreen'].filter(f => !/onToggleSession=\{onToggleSession\}/.test(ler(`src/screens/${f}.jsx`))), [])
check('o desafio não grava quando nada muda', /const merged = mergeChallengeKeys\(row\.completed_keys, newKeys\)\n\s*if \(!merged\) return/.test(ler('src/groups/challengesStore.js')), true)

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes da releitura no desafio passaram.')
