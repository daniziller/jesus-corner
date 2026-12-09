// Cache de IA compartilhado (S1 da varredura; migração 0096): resumo da
// leitura, sugestões de pergunta e pergunta da semana são gerados uma vez
// por trecho + idioma e servidos às próximas pessoas sem custo.
// node scripts/test-cache-ia-compartilhado.mjs
import { readFileSync } from 'node:fs'
import { SHARED_CACHE_KINDS, PRIVATE_CACHE_CONTROL, readSharedCache, writeSharedCache } from '../api/_lib/sharedCache.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// Banco de mentira: uma tabela com chave (kind, key, lang).
function fakeDb({ broken = false } = {}) {
  const rows = new Map()
  const db = { rows, upserts: [] }
  db.from = table => {
    if (table !== 'ai_shared_cache') throw new Error('tabela errada')
    const filtro = {}
    const q = {
      select: () => q,
      eq: (c, v) => { filtro[c] = v; return q },
      maybeSingle: async () => broken
        ? { data: null, error: { message: 'relation "ai_shared_cache" does not exist' } }
        : { data: rows.has(`${filtro.kind}|${filtro.key}|${filtro.lang}`) ? { payload: rows.get(`${filtro.kind}|${filtro.key}|${filtro.lang}`) } : null, error: null },
      upsert: async (row, opts) => {
        db.upserts.push(opts)
        if (broken) return { error: { message: 'relation "ai_shared_cache" does not exist' } }
        const k = `${row.kind}|${row.key}|${row.lang}`
        if (!(opts?.ignoreDuplicates && rows.has(k))) rows.set(k, row.payload)
        return { error: null }
      },
    }
    return q
  }
  return db
}

{
  const db = fakeDb()
  check('vazio: não acha', await readSharedCache('weekly-question', 'Gênesis:1-1', 'pt', { db }), null)
  check('grava', await writeSharedCache('weekly-question', 'Gênesis:1-1', 'pt', { question: 'A?' }, { db }), true)
  check('acha o que gravou', await readSharedCache('weekly-question', 'Gênesis:1-1', 'pt', { db }), { question: 'A?' })
  check('outro idioma é outra linha', await readSharedCache('weekly-question', 'Gênesis:1-1', 'en', { db }), null)
  check('outro tipo é outra linha', await readSharedCache('reading-summary', 'Gênesis:1-1', 'pt', { db }), null)
  await writeSharedCache('weekly-question', 'Gênesis:1-1', 'pt', { question: 'B?' }, { db })
  check('dois pedidos ao mesmo tempo: fica o primeiro que gravou', [await readSharedCache('weekly-question', 'Gênesis:1-1', 'pt', { db }), db.upserts.every(o => o.onConflict === 'kind,key,lang' && o.ignoreDuplicates === true)], [{ question: 'A?' }, true])
}
{
  const db = fakeDb({ broken: true })
  check('banco fora (ou migração não aplicada): não acha, gera como antes', await readSharedCache('weekly-question', 'x', 'pt', { db }), null)
  check('banco fora: gravar falha sem derrubar o pedido', await writeSharedCache('weekly-question', 'x', 'pt', { question: 'A?' }, { db }), false)
}
{
  let erro = null
  try { await readSharedCache('outra-coisa', 'x', 'pt', { db: fakeDb() }) } catch (err) { erro = err.message }
  check('tipo desconhecido é erro de programação', !!erro, true)
}

// ── Os três endpoints: procura antes, cobra só para gerar, grava depois ──
const ENDPOINTS = [
  ['api/generate-reading-summary.js', 'reading-summary'],
  ['api/suggest-passage-questions.js', 'passage-questions'],
  ['api/suggest-weekly-question.js', 'weekly-question'],
]
for (const [file, kind] of ENDPOINTS) {
  const s = ler(file)
  const pos = re => s.search(re)
  const ordem = [
    pos(/requireCaller\(req, res, \{ needsAI: true \}\)/),
    pos(new RegExp(`readSharedCache\\('${kind}', cacheKey, cleanLang\\)`)),
    pos(/if \(!\(await ensureAiBudget\(res, who\.caller\.id\)\)\) return/),
    pos(/await meterAi\(/),
    pos(new RegExp(`await writeSharedCache\\('${kind}', cacheKey, cleanLang, `)),
  ]
  check(`${file}: Premium → cache → saldo → gera → grava, nessa ordem`, ordem.every(p => p >= 0) && ordem.every((p, i) => i === 0 || p > ordem[i - 1]), true)
  check(`${file}: sem saldo conferido antes do cache`, /budget: true/.test(s), false)
  check(`${file}: resposta 'private', nada na borda da Vercel`, [/s-maxage|'public/.test(s), (s.match(/res\.setHeader\('Cache-Control', PRIVATE_CACHE_CONTROL\)/g) ?? []).length], [false, 2])
}
check('resumo da leitura: só o resumo conferido entra no cache', /if \(!result\) return res\.status\(502\)[\s\S]*await writeSharedCache\('reading-summary', cacheKey, cleanLang, result\)/.test(ler('api/generate-reading-summary.js')), true)
check('contexto do capítulo também sai como private', (s => [/s-maxage|'public/.test(s), (s.match(/PRIVATE_CACHE_CONTROL\)/g) ?? []).length])(ler('api/generate-chapter-context.js')), [false, 2])
check("cabeçalho é 'private'", PRIVATE_CACHE_CONTROL, 'private')

// ── A migração ──────────────────────────────────────────────────────────
{
  const m = ler('supabase/migrations/0096_cache_ia_compartilhado.sql')
  check('migração: chave (kind, key, lang) e só os três tipos', [/primary key \(kind, key, lang\)/.test(m), SHARED_CACHE_KINDS.every(k => m.includes(`'${k}'`))], [true, true])
  check('migração: RLS ligado, sem policy, fechado para o app', [/enable row level security/.test(m), /create policy/.test(m), /revoke all on table public\.ai_shared_cache from anon, authenticated;/.test(m)], [true, false, true])
}

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes do cache de IA compartilhado passaram.')
