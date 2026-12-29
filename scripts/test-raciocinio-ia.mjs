// O raciocínio do modelo conta no teto de saída: sem limite, o estudo por
// tema saía cortado antes de começar (2026-12-28). Aqui um modelo de mentira
// responde no lugar do Gateway — nenhuma chamada de verdade.
// node scripts/test-raciocinio-ia.mjs
import { readFileSync } from 'node:fs'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : ` — veio ${JSON.stringify(actual)}, esperado ${JSON.stringify(expected)}`}`)
}

const pedidos = []
let respostas = []
const modelo = {
  specificationVersion: 'v4', provider: 'teste', modelId: 'teste', supportedUrls: {},
  async doGenerate(options) {
    pedidos.push({ reasoning: options.reasoning, max: options.maxOutputTokens })
    const r = respostas.shift()
    return {
      content: r.texto ? [{ type: 'text', text: r.texto }] : [],
      finishReason: { unified: r.motivo, raw: r.motivo },
      usage: { inputTokens: { total: 2183 }, outputTokens: { total: r.saida } },
      warnings: [],
    }
  },
}
globalThis.AI_SDK_DEFAULT_PROVIDER = { specificationVersion: 'v4', languageModel: () => modelo }

const { findThemePassages, composePrayerRequest, DEFAULT_REASONING } = await import('../api/_lib/ai.js')
const cortada = { motivo: 'length', saida: 8000 }
const plano = titulo => ({ motivo: 'stop', saida: 900, texto: JSON.stringify({ title: titulo, overview: 'x', passages: [1, 2, 3].map(n => ({ book: 'Salmos', chStart: n, chEnd: n, reason: 'x' })) }) })

const registros = []
const erroReal = console.error, avisoReal = console.warn
async function rodar(fila, fn) {
  pedidos.length = 0; registros.length = 0; respostas = fila
  console.error = (...a) => registros.push(a.join(' ')); console.warn = () => {}
  try { return await fn() } catch (err) { return { erro: err.message } } finally { console.error = erroReal; console.warn = avisoReal }
}
const estudo = () => findThemePassages('ansiedade', ['Salmos'], 'pt', 0, 3)

let r = await rodar([plano('Rascunho'), plano('Final')], estudo)
check('estudo: rascunho e revisão com raciocínio curto', [r.title, pedidos.map(p => p.reasoning)], ['Final', ['low', 'low']])
r = await rodar([cortada, plano('Segunda'), plano('Final')], estudo)
check('estudo: cortado, tenta de novo SEM raciocínio e termina', [r.title, pedidos.map(p => p.reasoning)], ['Final', ['low', 'none', 'low']])
check('o motivo do corte fica no registro', registros.some(l => l.includes('motivo length, 8000 tokens de saída, raciocínio low')), true)
r = await rodar([plano('Rascunho'), cortada], estudo)
check('estudo: revisão cortada, vale o rascunho', r.title, 'Rascunho')
r = await rodar([cortada, cortada], estudo)
check('estudo: cortado duas vezes, devolve erro (não fica rodando)', [!!r.erro, pedidos.length], [true, 2])

await rodar([cortada], () => composePrayerRequest({ text: 'x', answers: [], lang: 'pt' }))
check('as outras chamadas também usam o raciocínio curto', pedidos.map(p => p.reasoning), [DEFAULT_REASONING])
check('o teto de saída não mudou', pedidos[0]?.max, 2000)

const ai = readFileSync(new URL('../api/_lib/ai.js', import.meta.url), 'utf8')
check('só a função com medidor chama o SDK direto', (ai.match(/sdkGenerateText\(/g) ?? []).length, 1)

if (failures) { console.log(`\n${failures} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
