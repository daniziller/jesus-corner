// Testes do limite de 4 estudos por mês contado por geração (decisão dela,
// 2026-12-09): toda geração que deu certo gasta uma vaga, inclusive
// "Refazer" e propostas não salvas; apagar um estudo não devolve a vaga.
// node scripts/test-limite-mensal-estudos.mjs
import { readFileSync } from 'node:fs'
import { MAX_STUDIES_PER_MONTH, studyMonth, studyMonthStartMs, countCreatedThisMonth, usedThisMonth, quotaState } from '../src/studies/studyGenerationQuota.js'
import { budgetMonth } from '../api/_lib/aiBudget.js'
import { readStudyQuota, recordStudyGeneration } from '../api/_lib/studyQuota.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// ── O mês (Brasília, igual ao limite de IA) ─────────────────────────────
check('continua 4 por mês', MAX_STUDIES_PER_MONTH, 4)
check('1º de dezembro às 01h UTC ainda é novembro em Brasília', studyMonth(Date.UTC(2026, 11, 1, 1)), '2026-11')
check('1º de dezembro às 04h UTC já é dezembro', studyMonth(Date.UTC(2026, 11, 1, 4)), '2026-12')
check('mesmo mês do limite de IA', [studyMonth(Date.UTC(2026, 11, 1, 2, 59)), studyMonth(Date.UTC(2026, 11, 1, 3))], [budgetMonth(Date.UTC(2026, 11, 1, 2, 59)), budgetMonth(Date.UTC(2026, 11, 1, 3))])
check('o mês começa à meia-noite de Brasília (03h UTC)', new Date(studyMonthStartMs(Date.UTC(2026, 11, 20))).toISOString(), '2026-12-01T03:00:00.000Z')

// ── Piso pelos salvos (virada) ──────────────────────────────────────────
const agora = Date.UTC(2026, 11, 9, 15)
const salvos = [
  { origin: 'created', createdAt: '2026-12-02T10:00:00Z' },
  { createdAt: '2026-12-05T10:00:00Z' }, // antigo, sem origin: conta como criado
  { origin: 'bank', createdAt: '2026-12-05T10:00:00Z' }, // adotado: não conta
  { origin: 'created', createdAt: '2026-11-30T23:00:00Z' }, // 20h de 30/11 em Brasília: mês passado
  { origin: 'created', createdAt: '2026-12-01T02:00:00Z' }, // 23h de 30/11 em Brasília: mês passado
]
check('criados salvos neste mês (Brasília), sem os adotados', countCreatedThisMonth(salvos, agora), 2)
check('usadas = gerações da tabela quando passam dos salvos', usedThisMonth(4, salvos, agora), 4)
check('apagar estudo não devolve a vaga: a tabela manda', usedThisMonth(3, [], agora), 3)
check('sem linha na tabela (virada), vale o piso dos salvos', usedThisMonth(0, salvos, agora), 2)
check('estado da cota', [quotaState(3), quotaState(4)].map(q => [q.remaining, q.exhausted]), [[1, false], [0, true]])

// ── O servidor lê e soma na tabela ──────────────────────────────────────
function fakeDb(start = 0, { readError = null } = {}) {
  const db = { total: start, rpcCalls: [], reads: [] }
  db.from = table => ({ select: () => ({ eq: (c1, v1) => ({ eq: (c2, v2) => ({ maybeSingle: async () => { db.reads.push([table, c1, v1, c2, v2]); return readError ? { data: null, error: readError } : { data: db.total ? { generated: db.total } : null, error: null } } }) }) }) })
  db.rpc = async (name, args) => { db.rpcCalls.push([name, args]); db.total += 1; return { data: db.total, error: null } }
  return db
}
const db = fakeDb(3)
const q1 = await readStudyQuota('u1', [], { db, nowMs: agora })
check('lê a linha da pessoa no mês de Brasília', db.reads[0], ['study_generations_monthly', 'user_id', 'u1', 'month', '2026-12'])
check('3 gerações: ainda libera', q1.exhausted, false)
await recordStudyGeneration('u1', 'estudo', { db, nowMs: agora })
check('soma pela RPC atômica, no mês certo', db.rpcCalls, [['add_study_generation', { p_user_id: 'u1', p_month: '2026-12' }]])
check('4 gerações: bloqueia', (await readStudyQuota('u1', [], { db, nowMs: agora })).exhausted, true)
const quebrado = fakeDb(0, { readError: { message: 'fora do ar' } })
check('sem ler a tabela, vale ao menos a contagem pelos salvos', (await readStudyQuota('u2', [...salvos, ...salvos], { db: quebrado, nowMs: agora })).used, 4)

// ── Os dois endpoints ───────────────────────────────────────────────────
for (const f of ['api/generate-theme-plan.js', 'api/generate-study.js']) {
  const src = ler(f)
  const generated = src.indexOf('meterAi(')
  const recorded = src.indexOf('await recordStudyGeneration(')
  const ok200 = src.lastIndexOf('return res.status(200)')
  check(`${f}: confere a cota pela tabela antes de gerar`, [/readStudyQuota\(caller\.id/.test(src), src.indexOf('readStudyQuota(caller.id') < generated], [true, true])
  check(`${f}: soma uma vaga só depois de gerar, logo antes do 200`, [recorded > generated, recorded < ok200, (src.match(/recordStudyGeneration\(/g) ?? []).length], [true, true, 1])
  check(`${f}: admin continua fora do limite (não confere nem soma)`, [/const countsTowardQuota = !isAdminEmail\(caller\.email\)/.test(src), /if \(countsTowardQuota\) await recordStudyGeneration/.test(src)], [true, true])
  check(`${f}: sem a contagem antiga pela lista salva`, /monthStart|countCreated\b|MAX_(PLANS|STUDIES)_PER_MONTH/.test(src), false)
}
check('mesmos códigos de erro de antes (o app já trata)', [/error: 'plan_limit_reached'/.test(ler('api/generate-theme-plan.js')), /error: 'study_limit_reached'/.test(ler('api/generate-study.js'))], [true, true])

// ── Migração ────────────────────────────────────────────────────────────
const mig = ler('supabase/migrations/0091_limite_mensal_de_estudos.sql')
check('migração: tabela por pessoa e mês, com RLS e leitura só da própria linha', [
  /create table if not exists public\.study_generations_monthly/.test(mig),
  /primary key \(user_id, month\)/.test(mig),
  /enable row level security/.test(mig),
  /for select to authenticated using \(auth\.uid\(\) = user_id\)/.test(mig),
], [true, true, true, true])
check('migração: soma atômica (on conflict) e RPC só do service role', [
  /on conflict \(user_id, month\) do update set\s+generated = public\.study_generations_monthly\.generated \+ 1/.test(mig),
  /security definer/.test(mig),
  /revoke all on function public\.add_study_generation\(uuid, text\) from public, anon, authenticated/.test(mig),
  /grant execute on function public\.add_study_generation\(uuid, text\) to service_role/.test(mig),
], [true, true, true, true])

// ── App ─────────────────────────────────────────────────────────────────
const store = ler('src/studies/estudosStore.js')
check('app: a cota lê as gerações do mês (study_generations_monthly)', [/from\('study_generations_monthly'\)/.test(store), /studyQuota\(plans, generated = 0\)/.test(store)], [true, true])
check('app: telas da cota passam as gerações', [(ler('src/App.jsx').match(/studyQuota\(\[\.\.\.aiStudies, \.\.\.themePlans\], studyGenerations\)/g) ?? []).length, /usedThisMonth\(generated, \[\.\.\.ai, \.\.\.themePlans\]\)/.test(ler('src/screens/AddStudyScreen.jsx'))], [2, true])

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes do limite mensal de estudos passaram.')
