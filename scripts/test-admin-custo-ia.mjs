// "Custo de IA" do painel do admin (api/_lib/aiCostView.js): custo e
// estudos gerados por pessoa, por mês.
// node scripts/test-admin-custo-ia.mjs
import { readFileSync } from 'node:fs'
import { readdirSync } from 'node:fs'
import { buildAiCost, lastMonths, monthRange, monthKey, FEATURE_GROUPS, GROUP_ORDER, groupOfFeature } from '../api/_lib/aiCostView.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

const now = new Date('2026-12-20T15:00:00Z')
check('mês de Brasília: 01h UTC do dia 1 ainda é o mês anterior', monthKey(new Date('2026-12-01T01:00:00Z').getTime()), '2026-11')
check('últimos 6 meses, do mais antigo ao atual', lastMonths(now.getTime()), ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'])
check('a virada do ano entra na lista', lastMonths(new Date('2027-02-10T15:00:00Z').getTime()).slice(3), ['2026-12', '2027-01', '2027-02'])
check('o mês começa às 03h UTC do dia 1', monthRange('2026-12').map(ms => new Date(ms).toISOString()), ['2026-12-01T03:00:00.000Z', '2027-01-01T03:00:00.000Z'])

const user = (id, name) => ({ id, email: `${id}@x.com`, user_metadata: { name } })
const base = {
  users: [user('a', 'Ana'), user('b', 'Bia'), user('c', 'Caio'), user('d', 'Davi')],
  subscriptions: [{ user_id: 'a', status: 'active', access_type: 'recurring' }],
  trials: [],
  usage: [
    { user_id: 'a', month: '2026-12', cost_micros: 1_500_000, calls: 40, input_tokens: 1000, output_tokens: 500 },
    { user_id: 'b', month: '2026-12', cost_micros: '1250000', calls: 20, input_tokens: 10, output_tokens: 5 },
    { user_id: 'c', month: '2026-12', cost_micros: 100_000, calls: 3, input_tokens: 1, output_tokens: 1 },
    { user_id: 'a', month: '2026-11', cost_micros: 400_000, calls: 9, input_tokens: 1, output_tokens: 1 },
    { user_id: 'x', month: '2026-12', cost_micros: 50_000, calls: 1, input_tokens: 1, output_tokens: 1 }, // conta excluída
    { user_id: 'a', month: '2026-01', cost_micros: 999_000, calls: 9, input_tokens: 1, output_tokens: 1 }, // fora dos 6 meses
  ],
  featureUsage: [
    { user_id: 'a', month: '2026-12', feature: 'estudo', cost_micros: 600_000, calls: 3 },
    { user_id: 'a', month: '2026-12', feature: 'plano-por-tema', cost_micros: 300_000, calls: 2 },
    { user_id: 'a', month: '2026-12', feature: 'pergunta-texto', cost_micros: 100_000, calls: 9 },
    { user_id: 'b', month: '2026-12', feature: 'pergunta-trecho', cost_micros: '250000', calls: 5 },
    { user_id: 'b', month: '2026-12', feature: 'recurso-novo', cost_micros: 1_000_000, calls: 1 },
    { user_id: 'a', month: '2026-11', feature: 'estudo', cost_micros: 400_000, calls: 9 },
  ],
  studyGenerations: [{ user_id: 'a', month: '2026-12', generated: 4 }, { user_id: 'b', month: '2026-11', generated: 2 }],
  userData: [
    // Admin: fora da tabela de gerações, conta pelos salvos criados no mês.
    { user_id: 'd', theme_plans: [{ createdAt: '2026-12-05T12:00:00Z' }, { createdAt: '2026-12-06T12:00:00Z', origin: 'received' }], ai_studies: [{ createdAt: '2026-12-07T12:00:00Z' }, { createdAt: '2026-11-07T12:00:00Z' }] },
    { user_id: 'a', theme_plans: [{ createdAt: '2026-12-02T12:00:00Z' }], ai_studies: [] },
  ],
  chats: [
    { user_id: 'c', created_at: '2026-12-10T12:00:00Z' }, { user_id: 'c', created_at: '2026-12-11T12:00:00Z' },
    { user_id: 'c', created_at: '2026-11-30T12:00:00Z' },
  ],
  voice: [{ user_id: 'b', day: '2026-12-03', generated: 2 }, { user_id: 'b', day: '2026-12-04', generated: 1 }, { user_id: 'b', day: '2026-11-04', generated: 9 }],
  now,
}
const v = buildAiCost(base)
const pessoa = id => v.people.find(p => p.userId === id)

check('sem mês escolhido, vale o atual', [v.month, v.currentMonth], ['2026-12', '2026-12'])
check('do maior gasto para o menor', v.people.map(p => p.userId), ['a', 'b', 'c', 'x', 'd'])
check('custo e % do limite por pessoa', v.people.map(p => [p.costMicros, p.budgetPct]), [[1500000, 100], [1250000, 83], [100000, 7], [50000, 3], [0, 0]])
check('totais do mês', [v.totals.costMicros, v.totals.people, v.totals.avgMicros, v.totals.calls], [2900000, 4, 725000, 64])
check('limite: quem bateu e quem passou de 80%', [v.totals.atLimit, v.totals.nearLimit], [1, 1])
check('estudos: tabela de gerações e, para o admin, os salvos do mês', [pessoa('a').studies, pessoa('a').studiesAtLimit, pessoa('d').studies, pessoa('d').studiesSaved, v.totals.studies, v.totals.studyPeople], [4, true, 2, 3, 6, 2])
check('perguntas e voz só do mês', [pessoa('c').questions, pessoa('b').voice, v.totals.questions, v.totals.voice], [2, 3, 2, 3])
check('conta excluída aparece sem nome e sem situação', [pessoa('x').deleted, pessoa('x').name, pessoa('x').status], [true, null, null])
check('situação da conta', [pessoa('a').status, pessoa('b').status], ['paid', 'free'])
check('histórico de 6 meses', v.history.slice(4).map(h => [h.month, h.costMicros, h.people, h.studies]), [['2026-11', 400000, 1, 3], ['2026-12', 2900000, 4, 6]])
check('por recurso, no mês: custo, chamadas e pessoas de cada grupo', v.byGroup, [
  { group: 'studies', costMicros: 900000, calls: 5, people: 1 },
  { group: 'questions', costMicros: 350000, calls: 14, people: 2 },
  { group: 'other', costMicros: 1000000, calls: 1, people: 1 },
])
check('por recurso, por pessoa, e o que ficou sem detalhe', [pessoa('a').byGroup, pessoa('a').undetailedMicros, pessoa('c').byGroup, pessoa('c').undetailedMicros, v.undetailedMicros], [[{ group: 'studies', costMicros: 900000 }, { group: 'questions', costMicros: 100000 }], 500000, [], 100000, 650000])
check('recurso desconhecido cai em "other"', [groupOfFeature('estudo'), groupOfFeature('qualquer-coisa')], ['studies', 'other'])
// Todo recurso que o servidor mede precisa de um grupo no painel.
const medidos = new Set()
const varrer = dir => { for (const f of readdirSync(new URL(`../${dir}/`, import.meta.url), { withFileTypes: true })) { if (f.isDirectory()) varrer(`${dir}/${f.name}`); else if (f.name.endsWith('.js')) for (const m of ler(`${dir}/${f.name}`).matchAll(/meterAi\([^,]+, '([^']+)'/g)) medidos.add(m[1]) } }
varrer('api')
check('todo recurso medido no servidor tem grupo', [...medidos].filter(f => groupOfFeature(f) === 'other'), [])
check('nenhum grupo aponta para recurso que não existe', Object.values(FEATURE_GROUPS).flat().filter(f => !medidos.has(f)), [])
const nov = buildAiCost({ ...base, month: '2026-11' })
check('mês anterior escolhido', [nov.month, nov.people.map(p => p.userId), nov.totals.studies, nov.totals.questions], ['2026-11', ['a', 'b', 'd', 'c'], 3, 1])
check('mês fora da janela cai no atual', buildAiCost({ ...base, month: '2026-01' }).month, '2026-12')
const vazio = buildAiCost({ now })
check('sem dados não quebra', [vazio.people.length, vazio.totals.costMicros, vazio.totals.avgMicros, vazio.history.length], [0, 0, 0, 6])

// Ligações: servidor protegido, sem conteúdo dos estudos, tela ligada e textos.
const api = ler('api/admin/ai-cost.js')
check('endpoint exige admin', api.includes('await requireAdmin(req, res'), true)
check('o conteúdo dos estudos não vai para o painel', /\.map\(p => \(\{ origin: p\?\.origin, createdAt: p\?\.createdAt \}\)\)/.test(api), true)
check('limites vêm das mesmas constantes do app', [api.includes('MONTHLY_BUDGET_MICROS'), api.includes('MAX_STUDIES_PER_MONTH')], [true, true])
check('tela ligada no computador e no celular, dentro de Relatórios', [ler('src/admin/AreaDetalhe.jsx').includes('aiCost: AiCostSection'), ...['AdminScreen', 'AdminMobileShell'].map(f => ler(`src/screens/${f}.jsx`).includes('<AreaDetalhe section={section}'))], [true, true, true])
const medidor = ler('api/_lib/aiBudget.js')
check('o medidor grava o gasto por recurso, sem depender dele para o limite', [/rpcSafe\(db, 'add_ai_feature_usage', \{[^}]*p_feature: feature/.test(medidor), medidor.indexOf("'add_ai_feature_usage'") > medidor.indexOf("'settle_ai_usage'")], [true, true])
const mig = ler('supabase/migrations/0114_custo_ia_por_recurso.sql')
check('migração: tabela com RLS, leitura só das próprias linhas e função só do servidor', [/create table if not exists public\.ai_usage_by_feature/.test(mig), /enable row level security/.test(mig), /for select to authenticated using \(\(select auth\.uid\(\)\) = user_id\)/.test(mig), /revoke all on function public\.add_ai_feature_usage[^;]*from public, anon, authenticated/.test(mig), /grant execute on function public\.add_ai_feature_usage[^;]*to service_role/.test(mig)], [true, true, true, true, true])
check('o detalhe entra na exportação dos dados e na limpeza por prazo', [ler('api/export-my-data.js').includes("'ai_usage_by_feature'"), ler('api/retention.js').includes("table: 'ai_usage_by_feature'")], [true, true])
for (const lang of ['pt', 'en']) {
  check(`${lang}: nome e explicação de cada grupo`, GROUP_ORDER.every(g => STRINGS[lang].admin.aiCost[`group_${g}`] && STRINGS[lang].admin.aiCost[`groupHint_${g}`]), true)
  const admin = STRINGS[lang].admin
  check(`${lang}: nome no menu do computador e do celular`, [!!admin.areas.title_aiCost, !!admin.areas.sub_aiCost, !!admin.aiCost.title], [true, true, true])
}

console.log(failures ? `\n${failures} falha(s).` : '\nTudo certo.')
process.exit(failures ? 1 : 0)
