// test-aviso-volta-ao-plano.mjs — quando o app tira a pessoa da leitura em
// grupo sozinho (meta tirada, saiu ou foi removida do grupo), ele avisa.
import { readFileSync } from 'node:fs'
import { STRINGS } from '../src/i18n/translations.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) { falhas++; console.log('  esperado:', JSON.stringify(expected), '\n  recebido:', JSON.stringify(actual)) }
}
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
check('só avisa depois de a volta ter sido gravada', /else if \(confirmed\) chooseGroupReading\(null\)\.then\(\(\) => setGroupReadingEndedNotice\(true\)\)\.catch/.test(app), true)
check('sair por escolha própria (Ajustar meu plano) não passa pelo aviso', (app.match(/setGroupReadingEndedNotice\(true\)/g) ?? []).length, 1)
check('o aviso é desenhado e fecha', /groupReadingEndedNotice && \(\s+<FolhaDeAviso[\s\S]{0,300}onClose=\{\(\) => setGroupReadingEndedNotice\(false\)\}/.test(app), true)
check('a folha de aviso tem um botão só', (readFileSync(new URL('../src/components/FolhaDeAviso.jsx', import.meta.url), 'utf8').match(/<button/g) ?? []).length, 1)
for (const lang of ['pt', 'en']) check(`textos em ${lang}`, [!!STRINGS[lang].groupGoal.endedTitle, !!STRINGS[lang].groupGoal.endedText, !!STRINGS[lang].noticeSheet.ok], [true, true, true])
check('o aviso diz que nada foi perdido', [/nada do que você já leu foi perdido/.test(STRINGS.pt.groupGoal.endedText), /nothing you've read was lost/.test(STRINGS.en.groupGoal.endedText)], [true, true])

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
