// Teste grátis de 3 dias do Premium (pedido de 2026-12-09).
// node scripts/test-teste-gratis.mjs
import { readFileSync } from 'node:fs'
import {
  TRIAL_DAYS, TRIAL_MAX_ACCOUNT_AGE_DAYS, trialEndsAt, isTrialActive, isTrialOver, trialDaysLeft, trialBlockedBy,
} from '../src/billing/trialMath.js'

let failures = 0
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${name}${ok ? '' : ` — esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

const H = 60 * 60 * 1000
const D = 24 * H
const start = Date.parse('2026-12-09T12:00:00Z')
const trial = { started_at: new Date(start).toISOString(), ends_at: trialEndsAt(start) }

// ── Duração e relógio ────────────────────────────────────────────────────
check('são 3 dias', TRIAL_DAYS, 3)
check('termina 72h depois de começar', Date.parse(trial.ends_at) - start, 3 * D)
check('vale logo depois de começar', isTrialActive(trial, start + 1000), true)
check('vale até o último minuto', isTrialActive(trial, start + 3 * D - 60 * 1000), true)
check('no 4º dia não vale mais', isTrialActive(trial, start + 3 * D), false)
check('acabou = existiu e passou', [isTrialOver(trial, start + D), isTrialOver(trial, start + 3 * D + 1)], [false, true])
check('sem teste: nem vale, nem acabou', [isTrialActive(null), isTrialOver(null), trialDaysLeft(null)], [false, false, 0])
check('data inválida não libera nada', isTrialActive({ ends_at: 'ontem' }), false)
check('dias que faltam: 3, 2, 1', [trialDaysLeft(trial, start + H), trialDaysLeft(trial, start + D + H), trialDaysLeft(trial, start + 2 * D + H)], [3, 2, 1])
check('com 2h restantes ainda é "1 dia" (nunca 0 enquanto vale)', trialDaysLeft(trial, start + 3 * D - 2 * H), 1)
check('depois de acabar: 0 dias', trialDaysLeft(trial, start + 4 * D), 0)

// ── Quem pode começar ────────────────────────────────────────────────────
const now = start
const novo = new Date(now - D).toISOString()
check('conta nova sem assinatura: pode', trialBlockedBy({ sub: null, accountCreatedAt: novo, nowMs: now }), null)
check('conta nova com linha "none" (nunca pagou): pode', trialBlockedBy({ sub: { status: 'none', access_type: 'free' }, accountCreatedAt: novo, nowMs: now }), null)
check('já assinou (mesmo cancelada): não', trialBlockedBy({ sub: { status: 'canceled', access_type: 'recurring' }, accountCreatedAt: novo, nowMs: now }), 'already_subscribed')
check('vitalício: não', trialBlockedBy({ sub: { status: 'active', access_type: 'lifetime' }, accountCreatedAt: novo, nowMs: now }), 'already_subscribed')
check('cortesia ativa: não precisa', trialBlockedBy({ sub: { status: 'active', access_type: 'free' }, accountCreatedAt: novo, nowMs: now }), 'already_premium')
check(`conta com mais de ${TRIAL_MAX_ACCOUNT_AGE_DAYS} dias: não`, trialBlockedBy({ sub: null, accountCreatedAt: new Date(now - 31 * D).toISOString(), nowMs: now }), 'account_too_old')
check('sem data da conta: não', trialBlockedBy({ sub: null, accountCreatedAt: null, nowMs: now }), 'account_too_old')

// ── Servidor: o teste libera o Premium nos endpoints pagos ──────────────
process.env.VITE_SUPABASE_URL ||= 'https://teste.invalid'
const { fetchEntitlement } = await import('../api/_lib/entitlement.js')
const fakeDb = rows => ({ from: table => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: rows[table] ?? null }) }) }) }) })
const ent = async rows => (({ hasPremium, hasAI }) => [hasPremium, hasAI])(await fetchEntitlement(fakeDb(rows), 'u'))
const vigente = { ends_at: new Date(Date.now() + D).toISOString() }
const vencido = { ends_at: new Date(Date.now() - H).toISOString() }
check('servidor: teste vigente = Premium e IA', await ent({ premium_trials: vigente }), [true, true])
check('servidor: teste vencido = grátis', await ent({ premium_trials: vencido }), [false, false])
check('servidor: assinatura ativa continua valendo sem teste', await ent({ subscriptions: { status: 'active', access_type: 'recurring' } }), [true, true])
check('servidor: tabela ainda ausente (erro, sem dados) = grátis', await ent({}), [false, false])

// ── Fios no app ──────────────────────────────────────────────────────────
const app = ler('src/App.jsx')
check('App soma o teste no acesso', /resolveEntitlement\(subscription, trial\)/.test(app), true)
check('App começa o teste pendente nos dois carregamentos (login e bootstrap)', (app.match(/applyPendingTrialAndLoad\(user\)/g) || []).length, 2)
// Os dois carregamentos precisam GUARDAR o teste na tela, não só começá-lo:
// sem isso, quem entra depois de confirmar o e-mail via o grátis até
// reabrir o app (bug achado no teste de ponta a ponta de 2026-12-10).
check('App guarda o teste depois de cada carregamento (setTrial logo após setSubscription, nos dois)', (app.match(/setSubscription\(finalSubscription\)\n\s*setTrial\(myTrial\)/g) || []).length, 2)
check('App esquece o teste ao sair', /setSubscription\(null\)\n\s*setTrial\(null\)/.test(app), true)
check('App guarda ou limpa a escolha do onboarding', /if \(answers\.trial\) savePendingTrial\(\)\n\s*else clearPendingTrial\(\)/.test(app), true)
check('App mostra o fim do teste uma vez', /entitlement\.trialOver && !trialEndDismissed && !trialEndSeen\(authUser\.id\)/.test(app), true)
const signup = ler('src/screens/SignupScreen.jsx')
check('cadastro prende o teste ao e-mail', /bindPendingTrialToEmail\(user\.email\)/.test(signup), true)
check('e-mail que já tem conta não leva o teste', /alreadyRegistered\) \{\n\s*clearPendingTrial\(\)/.test(signup), true)
const store = ler('src/billing/trialStore.js')
check('iPhone fica sem o teste (regras da App Store)', /return !isIOSApp\(\)/.test(store), true)
check('a escolha guardada sempre é apagada ao aplicar', /if \(saved\) \{\n\s*clearPendingTrial\(\)/.test(store), true)
const mig = ler('supabase/migrations/0098_teste_gratis_premium.sql')
check('migração: um teste por conta (chave primária)', /user_id uuid primary key references auth\.users/.test(mig), true)
check('migração: o dono só lê', /for select\s+to authenticated/.test(mig) && !/for (insert|update|delete|all)/.test(mig), true)
const endpoint = ler('api/start-trial.js')
check('endpoint: a duração vem do servidor, não do pedido', /trialEndsAt\(now\)/.test(endpoint) && !/req\.body/.test(endpoint), true)

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes do teste grátis passaram.')
