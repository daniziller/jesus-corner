// test-lista-em-paginas.mjs — a lista de membros de um grupo é buscada em
// páginas (o banco corta cada consulta em 1.000 linhas).
import { readFileSync } from 'node:fs'
import { fetchAllPages, PAGE_SIZE } from '../src/lib/fetchAllPages.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) { falhas++; console.log('  esperado:', JSON.stringify(expected), '\n  recebido:', JSON.stringify(actual)) }
}
// Um "banco" de n linhas que responde a intervalos, anotando os pedidos.
function banco(n) {
  const pedidos = []
  return { pedidos, page: async (from, to) => { pedidos.push([from, to]); return Array.from({ length: Math.max(0, Math.min(n - 1, to) - from + 1) }, (_, i) => from + i) } }
}
async function caso(n, opts) { const b = banco(n); const linhas = await fetchAllPages(b.page, opts); return [linhas.length, new Set(linhas).size, b.pedidos] }

check('a página é de 1.000', PAGE_SIZE, 1000)
check('grupo pequeno: um pedido só', await caso(7), [7, 7, [[0, 999]]])
check('vazio: um pedido, nada', await caso(0), [0, 0, [[0, 999]]])
check('2.500 pessoas: três pedidos, ninguém repetido', await caso(2500), [2500, 2500, [[0, 999], [1000, 1999], [2000, 2999]]])
check('exatamente 1.000: confere se há mais', await caso(1000), [1000, 1000, [[0, 999], [1000, 1999]]])
check('teto de páginas evita laço sem fim', (await caso(100, { pageSize: 10, maxPages: 3 })).slice(0, 2), [30, 30])
check('página nula conta como vazia', await fetchAllPages(async () => null), [])
let erro = null
try { await fetchAllPages(async from => { if (from > 0) throw new Error('rede'); return Array(1000).fill(0) }) } catch (e) { erro = e.message }
check('erro no meio sobe para quem chamou', erro, 'rede')

const store = readFileSync(new URL('../src/groups/groupsStore.js', import.meta.url), 'utf8')
check('getGroupDetail busca os membros em páginas, com ordem estável', /fetchAllPages\(async \(from, to\) =>[\s\S]{0,500}\.order\('joined_at', \{ ascending: true \}\)\s+\.order\('user_id', \{ ascending: true \}\)\s+\.range\(from, to\)/.test(store), true)

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
