// A nota do dia soma: refletir duas vezes no mesmo dia, ou trocar de
// passagem, nunca apaga o que já estava guardado (src/passos/reflexaoMath.js).
// node scripts/test-reflexao-do-dia.mjs
import { readFileSync } from 'node:fs'
import { combineQaText, mergeDayNote } from '../src/passos/reflexaoMath.js'
import { juntarTexto } from '../src/notes/notasPendentesMath.js'
import { reflectionBlocks } from '../src/biblioteca/tiposMath.js'
let failures = 0
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${label}`)
  if (!ok) console.log(`    esperado: ${JSON.stringify(want)}\n    recebido: ${JSON.stringify(got)}`)
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const manha = combineQaText(['O que Deus mostrou?', 'O que muda hoje?'], ['Que ele cuida.', 'Vou ligar para minha mãe.'])
const tarde = mergeDayNote(manha, {}, [{ question: 'Quem é Jesus aqui?', answer: 'O bom pastor.' }, { question: 'E você?', answer: '' }])
check('a segunda reflexão do dia vai embaixo da primeira', tarde.text, `${manha}\n\nQuem é Jesus aqui?\nO bom pastor.`)
check('a página de leitura mostra as três respostas', reflectionBlocks(tarde.text).map(b => b.answer), ['Que ele cuida.', 'Vou ligar para minha mãe.', 'O bom pastor.'])
const continua = mergeDayNote(tarde.text, tarde.written, [{ question: 'Quem é Jesus aqui?', answer: 'O bom pastor que me conhece.' }])
check('continuar escrevendo troca só o próprio bloco', continua.text, `${manha}\n\nQuem é Jesus aqui?\nO bom pastor que me conhece.`)
check('apagar a própria resposta tira só ela', mergeDayNote(continua.text, continua.written, [{ question: 'Quem é Jesus aqui?', answer: '  ' }]), { text: manha, written: {} })
check('perguntas que não chegaram (nulas) não mexem na nota', [mergeDayNote(manha, {}, [{ question: null, answer: 'oi' }]).text, mergeDayNote(manha, {}, null).text, mergeDayNote(manha, {}, []).text], [manha, manha, manha])
check('campos vazios não apagam a nota guardada', mergeDayNote(manha, {}, [{ question: 'O que Deus mostrou?', answer: '' }]).text, manha)
check('a mesma pergunta com outra resposta mais tarde: ficam as duas', reflectionBlocks(mergeDayNote(manha, {}, [{ question: 'O que muda hoje?', answer: 'Vou descansar.' }]).text).length, 3)
check('gravar de novo a mesma coisa não duplica', mergeDayNote(tarde.text, {}, [{ question: 'Quem é Jesus aqui?', answer: 'O bom pastor.' }]).text, tarde.text)
check('nota livre antiga, já guardada, fica no começo', mergeDayNote('Escrevi solto hoje.', {}, [{ question: 'E agora?', answer: 'Sigo.' }]).text, 'Escrevi solto hoje.\n\nE agora?\nSigo.')
check('primeira resposta do dia', mergeDayNote('', {}, [{ question: 'E agora?', answer: ' Sigo. ' }]), { text: 'E agora?\nSigo.', written: { 'E agora?': 'Sigo.' } })
check('um pedaço no meio de outra resposta não é confundido com o bloco', mergeDayNote('P?\nVejo Q?\nsim e não', { 'Q?': 'sim' }, [{ question: 'Q?', answer: 'talvez' }]).text, 'P?\nVejo Q?\nsim e não\n\nQ?\ntalvez')

check('folha livre: a nota que a pessoa está editando é trocada', juntarTexto('Oi', ['Oi'], 'Oi, Deus'), 'Oi, Deus')
check('folha livre: nota que chegou depois não se perde', [juntarTexto('De manhã', [], 'De tarde'), juntarTexto('De manhã', [''], 'De tarde')], ['De manhã\n\nDe tarde', 'De manhã\n\nDe tarde'])
check('folha livre: sem escrever nada, fica o que está guardado', [juntarTexto('De manhã', [''], ''), juntarTexto('De manhã', [], '')], ['De manhã', 'De manhã'])

const tela = src('src/screens/ReflectionScreen.jsx')
// A gravação passou para a cópia pendente (notes/notasPendentesStore.js), que
// soma na vez da fila; a tela só escreve por ela, nunca por cima da nota.
check('a tela grava pela soma, na mesma vez da fila', [/useGravaNota\(\)/.test(tela), /kind: 'day'/.test(tela), /saveNote\(/.test(tela), /withRowLock\([\s\S]*?applyChanges\(/.test(src('src/notes/notasPendentesStore.js'))], [true, true, false, true])

console.log(failures === 0 ? '\nTudo certo.' : `\n${failures} falha(s).`)
if (failures) process.exit(1)
