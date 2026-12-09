// Voltar do sistema no Android (SH3): src/navigation/systemBack.js.
// O comportamento real precisa de um aparelho Android; aqui fica a ordem
// das decisões e a armadilha do histórico, com uma janela de mentira.
import { readFileSync } from 'node:fs'
import { pushBackHandler, handleSystemBack, installSystemBack, shouldTrapSystemBack, rearmSystemBack } from '../src/navigation/systemBack.js'

let failures = 0
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${name}${ok ? '' : ` — esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}`}`)
}

// Ordem: a última folha registrada primeiro; depois o fallback.
const log = []
const offA = pushBackHandler(() => { log.push('folha A') })
const offB = pushBackHandler(() => { log.push('folha B') })
check('fecha a folha de cima primeiro', [handleSystemBack(), log.at(-1)], [true, 'folha B'])
offB()
check('depois a de baixo', [handleSystemBack(), log.at(-1)], [true, 'folha A'])
offA()
const offSkip = pushBackHandler(() => false)
check('handler que devolve false deixa seguir para o fallback', handleSystemBack({ fallback: () => { log.push('hoje'); return true } }), true)
check('fallback chamado', log.at(-1), 'hoje')
offSkip()
check('nada aberto e fallback recusa: não trata', handleSystemBack({ fallback: () => false }), false)

// Armadilha do histórico com janela de mentira.
function fakeWindow() {
  const listeners = {}
  const w = {
    pushes: 0, backs: 0,
    history: { pushState() { w.pushes++ }, back() { w.backs++ } },
    addEventListener(type, fn) { listeners[type] = fn },
    removeEventListener(type) { delete listeners[type] },
    pop() { listeners.popstate?.() },
  }
  return w
}
let onHome = false
const w = fakeWindow()
const uninstall = installSystemBack({ win: w, fallback: () => (onHome ? false : (onHome = true)) })
check('ao instalar, deixa uma entrada no histórico', w.pushes, 1)
w.pop()
check('Voltar fora de Hoje: vai pra Hoje e repõe a entrada', [onHome, w.pushes, w.backs], [true, 2, 0])
w.pop()
check('Voltar em Hoje: sai do app (segue o histórico para trás)', [w.pushes, w.backs], [2, 1])
rearmSystemBack()
check('trocar de tela depois disso repõe a entrada', w.pushes, 3)
rearmSystemBack()
check('sem repor duas vezes', w.pushes, 3)
const offC = pushBackHandler(() => {})
offC()
check('abrir folha com a entrada já posta não empilha outra', w.pushes, 3)
uninstall()

// Só no Android instalado.
const win = (ua, standalone, referrer = '') => ({ navigator: { userAgent: ua }, matchMedia: q => ({ matches: standalone && q.includes('standalone') }), document: { referrer } })
check('Android instalado', shouldTrapSystemBack(win('Mozilla/5.0 (Linux; Android 14)', true)), true)
check('app da Play Store', shouldTrapSystemBack(win('Mozilla/5.0 (Linux; Android 14)', false, 'android-app://com.jesuscorner.app/')), true)
check('Android no navegador comum: não', shouldTrapSystemBack(win('Mozilla/5.0 (Linux; Android 14)', false)), false)
check('iPhone instalado: não', shouldTrapSystemBack(win('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)', true)), false)

// As telas marcam a seta/fechar com data-voltar; folhas se registram.
const ler = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
check('Reflexão: a seta (que salva a nota) está marcada', /onClick=\{handleBack\}[^>]*data-voltar|data-voltar[^>]*onClick=\{handleBack\}/.test(ler('src/screens/ReflectionScreen.jsx')) || /aria-label=\{t\('a11y.goBack', undefined, lang\)\} data-voltar=""/.test(ler('src/screens/ReflectionScreen.jsx')), true)
check('folha inferior registra o Voltar', /useBackHandler\(\(\) => onCloseRef\.current\?\.\(\)\)/.test(ler('src/components/FolhaInferior.jsx')), true)
check('Perfil registra o Voltar só aberto', /useBackHandler\(onClose, !!open\)/.test(ler('src/screens/ProfileSheet.jsx')), true)
check('App instala só quando deve', /if \(!shouldTrapSystemBack\(\)\) return undefined[\s\S]*installSystemBack\(/.test(ler('src/App.jsx')), true)

if (failures) { console.log(`\n${failures} falha(s)`); process.exit(1) }
