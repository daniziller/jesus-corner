// Nenhum arquivo chama um nome que não existe. O build não acusa isso: o
// erro só aparece quando a linha roda. Foi assim que a limpeza ao sair da
// conta parou no meio por nove dias (setGeneratedGroupPlan, removido em
// 2026-12-20 e ainda chamado) e a próxima conta no aparelho herdava parte
// do estado da anterior.
// node scripts/test-nomes-que-nao-existem.mjs
import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
// O Babel vem com o plugin de React do Vite.
const require = createRequire(import.meta.url)
const { parseSync, traverse } = require('@babel/core')

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}

// Do navegador, do service worker e do build, além dos que o Node já tem.
const DO_NAVEGADOR = new Set(['window', 'document', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'screen', 'Image', 'Audio', 'Notification', 'FileReader', 'HTMLElement', 'Element', 'Node', 'NodeFilter', 'XMLHttpRequest', 'DOMParser', 'IntersectionObserver', 'ResizeObserver', 'MutationObserver', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle', 'getSelection', 'matchMedia', 'innerWidth', 'innerHeight', 'speechSynthesis', 'SpeechSynthesisUtterance', 'caches', 'clients', 'self', 'CSS', 'alert', 'scrollTo', 'addEventListener', 'removeEventListener', 'MediaMetadata', 'OffscreenCanvas', 'createImageBitmap', 'PaymentRequest', 'XMLSerializer', 'FontFace', 'Path2D', 'arguments', 'undefined', 'require', 'module', '__dirname'])

// Os nomes que o arquivo usa sem ninguém ter declarado.
function soltos(code) {
  const ast = parseSync(code, { babelrc: false, configFile: false, sourceType: 'module', parserOpts: { plugins: ['jsx'] } })
  let globals = {}
  traverse(ast, { Program(path) { globals = path.scope.globals; path.stop() } })
  // `typeof x` serve justamente para o que pode não existir.
  return Object.keys(globals).filter(n => !(n in globalThis) && !DO_NAVEGADOR.has(n) && !new RegExp(`typeof ${n}\\b`).test(code))
}
check('o próprio teste pega o erro', soltos('function sair() { setA(1) }\nexport default sair'), ['setA'])

const raiz = new URL('../', import.meta.url)
const arquivos = ['src', 'api'].flatMap(d => readdirSync(new URL(d, raiz), { recursive: true }).filter(f => /\.jsx?$/.test(f)).map(f => `${d}/${f}`))
check('achou os arquivos', arquivos.length > 300, true)
check('nenhum nome que não existe', arquivos.flatMap(f => soltos(readFileSync(new URL(f, raiz), 'utf8')).map(n => `${f}: ${n}`)), [])

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nNenhum nome solto.')
