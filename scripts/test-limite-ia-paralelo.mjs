// Limite de IA com pedidos em paralelo (S2 da varredura): a reserva antes
// de gerar (reserve_ai_usage) e a pergunta do chat gravada junto com a
// contagem do dia (claim_chat_question), ambas da migração 0095.
// node scripts/test-limite-ia-paralelo.mjs
import { readFileSync, readdirSync } from 'node:fs'
import {
  MONTHLY_BUDGET_MICROS, DEFAULT_RESERVE_MICROS, budgetResetsAt, meterAi, recordModelUsage,
  AiBudgetReachedError, isAiBudgetReached, aiFailureResponse,
} from '../api/_lib/aiBudget.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')
const MODEL = ler('api/_lib/ai.js').match(/const MODEL = '([^']+)'/)[1]
const agora = Date.UTC(2026, 10, 20, 15)

// Banco de mentira com a mesma regra das RPCs: a reserva só passa se o
// gasto ainda está abaixo do teto, e cada chamada espera a anterior (como a
// trava de linha do UPDATE).
function fakeDb(start = 0, { missing = false } = {}) {
  const db = { total: start, calls: [] }
  let fila = Promise.resolve()
  db.rpc = (name, a) => {
    db.calls.push(name)
    const run = async () => {
      await new Promise(r => setTimeout(r, 1))
      if (missing && name !== 'add_ai_usage') return { data: null, error: { message: 'function not found' } }
      if (name === 'reserve_ai_usage') {
        if (db.total >= a.p_limit_micros) return { data: false, error: null }
        db.total += a.p_est_micros
        return { data: true, error: null }
      }
      if (name === 'settle_ai_usage') db.total = Math.max(db.total + a.p_cost_micros - a.p_reserved_micros, 0)
      if (name === 'add_ai_usage') db.total += a.p_cost_micros
      return { data: db.total, error: null }
    }
    fila = fila.then(run)
    return fila
  }
  return db
}

check('reserva padrão de US$0,10, o pior caso de uma chamada', DEFAULT_RESERVE_MICROS, 100_000)

// ── Dez pedidos ao mesmo tempo, com US$0,01 sobrando no mês ─────────────
{
  const db = fakeDb(MONTHLY_BUDGET_MICROS - 10_000)
  let geradas = 0
  const resultados = await Promise.allSettled(Array.from({ length: 10 }, () =>
    meterAi('u1', 'teste', async () => {
      geradas++
      await new Promise(r => setTimeout(r, 5))
      recordModelUsage(MODEL, { inputTokens: 3000, outputTokens: 600 }) // ~US$0,012
      return 'ok'
    }, { db, nowMs: agora })))
  const recusas = resultados.filter(r => r.status === 'rejected')
  check('só um dos dez passa; os outros nove nem chamam o modelo', [geradas, recusas.length], [1, 9])
  check('as recusas são do teto, com quando volta', recusas.every(r => isAiBudgetReached(r.reason) && r.reason.resetsAt === budgetResetsAt(agora)), true)
  check('o mês fecha com o custo real de uma geração só', db.total, MONTHLY_BUDGET_MICROS - 10_000 + 12_000)
}

// ── Sem reservar, o modelo não é chamado ────────────────────────────────
{
  const db = fakeDb(MONTHLY_BUDGET_MICROS)
  let chamou = false
  let erro = null
  try { await meterAi('u1', 'teste', async () => { chamou = true }, { db, nowMs: agora }) } catch (err) { erro = err }
  check('teto já batido: recusa antes de gerar', [chamou, erro instanceof AiBudgetReachedError, erro?.code], [false, true, 'ai_budget_reached'])
  check('teto já batido: nada é acertado', db.calls, ['reserve_ai_usage'])
}

// ── Banco sem as funções da 0095 (ou fora do ar): segue como antes ──────
{
  const db = fakeDb(0, { missing: true })
  const r = await meterAi('u1', 'teste', async () => { recordModelUsage(MODEL, { outputTokens: 1000 }); return 'ok' }, { db, nowMs: agora })
  check('sem reserva possível: gera e grava só o custo real', [r, db.calls, db.total], ['ok', ['reserve_ai_usage', 'add_ai_usage', 'add_ai_feature_usage'], 10_000])
}

// ── A resposta de erro dos endpoints ────────────────────────────────────
function fakeRes() {
  const res = { statusCode: 0, body: null }
  res.status = c => { res.statusCode = c; return res }
  res.json = b => { res.body = b; return res }
  return res
}
{
  const a = aiFailureResponse(fakeRes(), new AiBudgetReachedError('2026-12-01T03:00:00.000Z'))
  const b = aiFailureResponse(fakeRes(), new Error('timeout'))
  check('teto: 429 com quando volta; outra falha: 502', [a.statusCode, a.body, b.statusCode, b.body], [429, { error: 'ai_budget_reached', resetsAt: '2026-12-01T03:00:00.000Z' }, 502, { error: 'ai_generation_failed' }])
}
const endpoints = readdirSync(new URL('../api/', import.meta.url)).filter(f => f.endsWith('.js')).filter(f => /meterAi\(/.test(ler(`api/${f}`)))
const semResposta = endpoints.filter(f => f !== 'send-weekly-digest.js').filter(f => !/aiFailureResponse\(res, err\)/.test(ler(`api/${f}`)))
check('todo endpoint com meterAi responde 429 quando a reserva é recusada', semResposta, [])
check('resumo da leitura não tenta de novo quando o teto foi batido', /if \(isAiBudgetReached\(err\)\) return aiFailureResponse\(res, err\)/.test(ler('api/generate-reading-summary.js')), true)

// ── O chat conta e grava a pergunta numa só operação ────────────────────
{
  const chat = ler('api/chat-about-text.js')
  const post = chat.slice(chat.indexOf("if (req.method !== 'POST')"))
  check('chat: a pergunta entra por claim_chat_question, com o limite do servidor', [/rpc\('claim_chat_question', \{[^}]*p_max: MAX_MESSAGES_PER_DAY/.test(post), /countTodayMessages/.test(post)], [true, false])
  check('chat: sem vaga, 429 com o total', /if \(!claim\.id\) \{\s*return res\.status\(429\)\.json\(\{ error: 'daily_limit_reached', used: claim\.used/.test(post), true)
  check('chat: se a IA ou a gravação da resposta falhar, a pergunta é desfeita', (post.match(/await undoQuestion\(\)/g) ?? []).length, 2)
  check('chat: o histórico é lido antes de gravar a pergunta', post.indexOf("from('text_ai_chats')") < post.indexOf("rpc('claim_chat_question'"), true)
  check('chat: grava só a resposta no fim', /\.insert\(\{ user_id: caller\.id, passage_key: passageKey, role: 'assistant', content: replyText \}\)/.test(post), true)
}

// ── A migração ──────────────────────────────────────────────────────────
{
  const m = ler('supabase/migrations/0095_reserva_atomica_ia.sql')
  check('migração: a reserva é um UPDATE condicional ao teto', /update public\.ai_usage_monthly[\s\S]*?and cost_micros < p_limit_micros;\s*return found;/.test(m), true)
  check('migração: o acerto troca a reserva pelo custo real', /cost_micros \+ greatest\(p_cost_micros, 0\) - greatest\(p_reserved_micros, 0\)/.test(m), true)
  check('migração: o chat conta e grava sob uma trava por pessoa', [/pg_advisory_xact_lock\(hashtextextended\('claim_chat_question:' \|\| p_user_id::text, 0\)\)/.test(m), /if v_used >= p_max then/.test(m)], [true, true])
  const fns = ['reserve_ai_usage', 'settle_ai_usage', 'claim_chat_question']
  check('migração: as três só para o service role', fns.map(f => [new RegExp(`revoke all on function public\\.${f}\\([^)]*\\) from public, anon, authenticated;`).test(m), new RegExp(`grant execute on function public\\.${f}\\([^)]*\\) to service_role;`).test(m)]), fns.map(() => [true, true]))
}

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes do limite de IA em paralelo passaram.')
