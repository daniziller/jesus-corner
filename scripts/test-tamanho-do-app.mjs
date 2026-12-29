// O arquivo principal do app precisa caber no limite do precache do modo
// offline (4 MiB, vite.config.js). O gerador de PDF e o painel admin saem
// do arquivo principal e carregam sob demanda; o build falha se algum
// arquivo passar do limite (scripts/check-bundle-size.mjs).
// node scripts/test-tamanho-do-app.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { PRECACHE_LIMIT_BYTES, WARN_RATIO, checkSizes } from './check-bundle-size.mjs'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

function arquivos(dir) {
  return readdirSync(dir).flatMap(f => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? arquivos(p) : [p]
  })
}
const src = arquivos(new URL('../src/', import.meta.url).pathname).filter(f => /\.(js|jsx)$/.test(f))

// ── Fora do arquivo principal ───────────────────────────────────────────
const importaJspdf = src.filter(f => /^import .* from 'jspdf'/m.test(readFileSync(f, 'utf8')))
check('ninguém importa o jsPDF de forma fixa', importaJspdf, [])
check('o PDF carrega o jsPDF só ao exportar', /export async function exportMetricsPdf[\s\S]*await import\('jspdf'\)/.test(ler('src/metrics/exportMetricsPdf.js')), true)
check('a tela de métricas trata falha na exportação', /exportMetricsPdf\(\{[\s\S]*\}\)\.catch\(/.test(ler('src/screens/MetricsBlocksScreen.jsx')), true)

const importaAdmin = src.filter(f => /^import .* from '[./]*(screens\/)?AdminScreen'/m.test(readFileSync(f, 'utf8')) && !f.endsWith('src/screens/AdminScreen.jsx'))
check('o painel admin só é importado sob demanda', importaAdmin, [])
const app = ler('src/App.jsx')
check('App: AdminScreen com lazy e Suspense', [/const AdminScreen = lazy\(\(\) => import\('\.\/screens\/AdminScreen'\)\)/.test(app), /<Suspense fallback=\{null\}><AdminScreen session=\{session\} onExitAdmin=\{exitAdmin\} onSwitchPanel=\{setActiveTab\} \/><\/Suspense>/.test(app)], [true, true])

// ── A conferência do build ──────────────────────────────────────────────
check('limite de 4 MiB, igual ao vite.config.js', [PRECACHE_LIMIT_BYTES, /maximumFileSizeToCacheInBytes: 4 \* 1024 \* 1024/.test(ler('vite.config.js'))], [4 * 1024 * 1024, true])
check('npm run build confere o tamanho no fim', JSON.parse(ler('package.json')).scripts.build, 'vite build && node scripts/check-bundle-size.mjs')
{
  const L = PRECACHE_LIMIT_BYTES
  const r = checkSizes([
    { name: 'pequeno.js', bytes: 100_000 },
    { name: 'perto.js', bytes: Math.floor(L * WARN_RATIO) + 1 },
    { name: 'no-limite.js', bytes: L },
    { name: 'grande.js', bytes: L + 1 },
  ])
  check('acima do limite falha; perto do limite só avisa', [r.tooBig.map(f => f.name), r.close.map(f => f.name)], [['grande.js'], ['perto.js', 'no-limite.js']])
}

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes do tamanho do app passaram.')
