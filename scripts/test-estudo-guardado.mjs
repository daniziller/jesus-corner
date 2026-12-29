// O estudo não se perde quando o celular bloqueia ou a internet cai, e sair
// da proposta não joga fora o estudo pronto (varredura de 2026-12-29).
// node scripts/test-estudo-guardado.mjs
import { readFileSync } from 'node:fs'
import { draftState, waitingStudy, proposalFromDraft, planForDraft, waitForDraft, BUILD_LIMIT_MS } from '../src/studies/studyDraftsMath.js'
process.env.VITE_SUPABASE_URL ||= 'https://teste.invalid'
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'teste'
const { openStudyDraft, watchStudyDraftCancel, finishStudyDraft, failStudyDraft } = await import('../api/_lib/studyDrafts.js')

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')

const agora = Date.UTC(2026, 11, 29, 12)
const ha = ms => new Date(agora - ms).toISOString()
const plan = { title: 'Perdão', passages: [{ id: 1 }] }
const linha = x => ({ id: 'a', status: 'building', scope: 'perdão', format: 'thematic', days: 7, public_to_bank: false, plan: null, created_at: ha(60_000), ...x })

// ── Em que pé está ──────────────────────────────────────────────────────
check('montando, pronto, falhou, cancelado, sumiu', [linha(), linha({ status: 'ready', plan }), linha({ status: 'failed' }), linha({ status: 'cancelled' }), null].map(r => draftState(r, agora)), ['building', 'ready', 'failed', 'gone', 'gone'])
check('montando há mais tempo do que o servidor tem: parou no caminho', draftState(linha({ created_at: ha(BUILD_LIMIT_MS + 1) }), agora), 'failed')
check('pronto sem passagens não abre uma proposta vazia', draftState(linha({ status: 'ready', plan: { passages: [] } }), agora), 'failed')

// ── O aviso ─────────────────────────────────────────────────────────────
const pronto = linha({ id: 'p', status: 'ready', plan, created_at: ha(3_600_000) })
check('nada esperando: sem aviso', waitingStudy([], agora), null)
check('o que está sendo montado vem primeiro', waitingStudy([pronto, linha()], agora).id, 'a')
check('proposta de dias atrás continua esperando', waitingStudy([linha({ id: 'v', status: 'ready', plan, created_at: ha(20 * 86400000) })], agora).state, 'ready')
check('a proposta aberta na tela não vira aviso', waitingStudy([pronto], agora, 'p'), null)
check('falha só aparece no primeiro dia', [3_600_000, 2 * 86400000].map(ms => waitingStudy([linha({ status: 'failed', created_at: ha(ms) })], agora)?.state ?? null), ['failed', null])
check('sem título ainda, usa o que a pessoa escreveu', waitingStudy([linha()], agora).title, 'perdão')
check('a proposta volta como era', proposalFromDraft({ ...pronto, format: 'crossref', public_to_bank: true }), { ...plan, format: 'crossref', publicToBank: true, mode: 'generate', draftId: 'p' })
check('e é guardada sem os campos da tela', planForDraft(proposalFromDraft(pronto)), plan)

// ── A espera depois que a conexão caiu ──────────────────────────────────
const seguir = async (respostas, { relogio = () => agora, signal } = {}) => {
  let i = 0
  const read = async () => { const r = respostas[Math.min(i++, respostas.length - 1)]; if (r instanceof Error) throw r; return r }
  try { return await waitForDraft(read, agora, { now: relogio, everyMs: 0, signal }) } catch (e) { return e.message }
}
const caiu = new Error('Failed to fetch')
check('sem internet, insiste e traz o estudo', await seguir([caiu, caiu, linha(), linha({ status: 'ready', plan })]), plan)
check('acordou meia hora depois: ainda busca o que ficou pronto', await seguir([caiu, linha({ status: 'ready', plan })], { relogio: () => agora + 1_800_000 }), plan)
check('falhou no servidor: diz o motivo certo', await seguir([linha({ status: 'failed', error: 'ai_budget_reached' })]), 'ai_budget_reached')
check('o pedido nem chegou lá: sem internet', await seguir([null]), 'network_error')
check('continua sem internet depois do prazo: para de esperar e explica', await seguir([caiu], { relogio: () => agora + BUILD_LIMIT_MS + 1 }), 'study_still_building')

// ── O servidor ──────────────────────────────────────────────────────────
function banco(row) {
  const calls = []
  const db = { calls, row, from: () => {
    const filtros = {}
    let op = null
    const q = {
      insert: async v => { calls.push(['insert', v]); return { error: row === 'fora' ? { message: 'fora do ar' } : null } },
      update: v => { op = v; return q },
      select: () => q,
      eq: (k, v) => { filtros[k] = v; return q },
      maybeSingle: async () => ({ data: db.row }),
      then: (ok, no) => {
        const bate = !filtros.status || db.row?.status === filtros.status
        if (op && bate) db.row = { ...db.row, ...op }
        return Promise.resolve({ data: bate ? [{ id: filtros.id }] : [], error: null }).then(ok, no)
      },
    }
    return q
  } }
  return db
}
const id = '10000000-0000-4000-8000-000000000001'
const silencio = console.error; console.error = () => {}
const db1 = banco(null)
check('abre a linha com o que a pessoa pediu', [await openStudyDraft({ id, userId: 'u', scope: 's', format: 'inventado', days: 7, publicToBank: 'sim' }, { db: db1 }), db1.calls[0][1]], [id, { id, user_id: 'u', scope: 's', days: 7, format: 'thematic', public_to_bank: false }])
check('sem id (app antigo) ou com o banco fora: segue sem guardar', [await openStudyDraft({ userId: 'u' }, { db: db1 }), await openStudyDraft({ id: 'x', userId: 'u' }, { db: db1 }), await openStudyDraft({ id, userId: 'u' }, { db: banco('fora') })], [null, null, null])
console.error = silencio
const db2 = banco({ status: 'building' })
check('guarda o estudo pronto', [await finishStudyDraft(id, plan, { db: db2 }), db2.row.status], ['stored', 'ready'])
const db3 = banco({ status: 'cancelled' })
check('cancelado no último segundo: não vira pronto', [await finishStudyDraft(id, plan, { db: db3 }), db3.row.status], ['cancelled', 'cancelled'])
await failStudyDraft(id, 'x', { db: db3 })
check('nem vira falha', db3.row.status, 'cancelled')
const db4 = banco({ status: 'building' })
const cancelou = await new Promise(resolve => {
  const parar = watchStudyDraftCancel(id, () => resolve(true), { db: db4, everyMs: 5 })
  setTimeout(() => { db4.row = { status: 'cancelled' } }, 20)
  setTimeout(() => { parar(); resolve(false) }, 500)
})
check('o servidor percebe o Cancelar', cancelou, true)

const api = ler('api/generate-theme-plan.js')
check('com a linha aberta, a conexão cair não interrompe', /const onClientGone = \(\) => \{\s+if \(draftId\) return/.test(api), true)
check('a função fica viva até o fim', /waitUntil\(work\.catch/.test(api), true)
const guarda = api.indexOf("finishStudyDraft(draftId, plan) === 'cancelled'")
check('cancelado não gasta a vaga; pronto guarda antes de contar', guarda > 0 && guarda < api.indexOf('await recordStudyGeneration('), true)

// ── Banco, prazo e exportação ───────────────────────────────────────────
const sql = ler('supabase/migrations/0132_estudo_guardado_enquanto_monta.sql')
check('RLS ligada, só as próprias linhas', [/enable row level security/.test(sql), (sql.match(/\(select auth\.uid\(\)\) = user_id/g) ?? []).length], [true, 4])
check('a pessoa não cria linha e só muda status e plano; visitante não acessa', [/revoke all on public\.study_drafts from public, anon, authenticated/.test(sql), /grant update \(status, plan\) on public\.study_drafts to authenticated/.test(sql), /grant[^;]*insert[^;]*to authenticated/.test(sql), /to anon/.test(sql)], [true, true, false, false])
check('os 30 dias que a tela promete', [/table: 'study_drafts',\s+days: 30/.test(ler('api/retention.js')), /30 dias em Meu Plano/.test(ler('src/i18n/translations.js'))], [true, true])

// ── As telas ────────────────────────────────────────────────────────────
const app = ler('src/App.jsx')
const proposta = ler('src/screens/StudyProposalNewScreen.jsx')
check('a tela de espera não deixa o celular apagar', /useTelaAcesa\(\)/.test(ler('src/components/estudos/MontandoEstudo.jsx')), true)
check('o aviso está no Hoje, em Meu Plano e nas telas de estudo', ['HomeScreen', 'MeuPlanoScreen', 'AddStudyScreen', 'CreateAiStudyScreen'].map(n => /<EstudoEsperando /.test(ler(`src/screens/${n}.jsx`)) && new RegExp(`<${n}[\\s\\S]{0,900}?waitingStudy=\\{waitingStudy\\}`).test(app)), [true, true, true, true])
check('Refazer pergunta antes e diz que gasta um estudo', [/refazerAskText/.test(proposta), proposta.indexOf('await perguntar(') < proposta.indexOf('await onRefazer')], [true, true])
check('sem vaga, Refazer explica em vez de tentar', /if \(quota\?\.exhausted\)/.test(proposta), true)
check('salvar, começar e refazer tiram a proposta guardada', (app.match(/dropStudyDraft\((aiStudyDraft\.draftId|oldDraftId)\)/g) ?? []).length, 3)
check('as três telas dizem o motivo certo', ['CreateAiStudyScreen', 'ThemeAsStudyScreen', 'StudyProposalNewScreen'].map(n => /studyErrorText\(err, lang\)/.test(ler(`src/screens/${n}.jsx`))), [true, true, true])
check('"Deixar público" tem nome para leitor de tela', /role="switch" aria-checked=\{publicToBank\} aria-label=/.test(ler('src/screens/CreateAiStudyScreen.jsx')), true)

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes do estudo guardado passaram.')
