// Testes do bloqueio de conta e da cobrança (decisão dela, 2026-12-09):
// bloquear cancela a assinatura do Stripe na hora, sem reembolso; de loja
// (Apple/Google), o painel avisa que a pessoa cancela por lá. O bloqueio
// vale mesmo se o Stripe falhar. E o painel sem os restos de 'trial'.
// node scripts/test-bloqueio-cobranca.mjs
import { readFileSync } from 'node:fs'
import { stopBillingOnBlock } from '../api/_lib/blockBilling.js'
import { blockBillingNote, blockBillingIsWarning } from '../src/admin/blockBillingNote.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// Banco e Stripe de mentira.
function fakes(sub, { cancelError = null, readError = null } = {}) {
  const calls = { cancel: [], writes: 0 }
  const db = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => (readError ? { data: null, error: readError } : { data: sub, error: null }) }) }),
      update: () => { calls.writes++ }, upsert: () => { calls.writes++ },
    }),
  }
  const stripe = { subscriptions: { cancel: async id => { calls.cancel.push(id); if (cancelError) throw cancelError; return { id, status: 'canceled' } } } }
  return { db, stripe, calls }
}

// ── O que acontece com a cobrança ───────────────────────────────────────
let f = fakes({ stripe_subscription_id: 'sub_1', billing_provider: 'stripe', status: 'active', cancel_at_period_end: false })
check('Stripe ativo: cancela na hora', [await stopBillingOnBlock('u', f), f.calls.cancel], [{ billing: 'stripe_canceled' }, ['sub_1']])
check('não escreve em subscriptions (quem atualiza é o webhook)', f.calls.writes, 0)
f = fakes({ stripe_subscription_id: 'sub_2', billing_provider: 'stripe', status: 'active', cancel_at_period_end: true })
check('Stripe já cancelado para o fim do período: cancela na hora também', [await stopBillingOnBlock('u', f), f.calls.cancel], [{ billing: 'stripe_canceled' }, ['sub_2']])
f = fakes({ stripe_subscription_id: 'sub_3', billing_provider: 'stripe', status: 'active' }, { cancelError: Object.assign(new Error('Stripe fora do ar'), { code: 'api_error' }) })
check('Stripe falhou: devolve a falha (o bloqueio já valeu)', await stopBillingOnBlock('u', f), { billing: 'stripe_cancel_failed' })
f = fakes({ stripe_subscription_id: 'sub_4', billing_provider: 'stripe', status: 'active' }, { cancelError: Object.assign(new Error('No such subscription'), { code: 'resource_missing' }) })
check('Stripe já não tem a assinatura: nada a cobrar', await stopBillingOnBlock('u', f), { billing: 'none' })
f = fakes({ stripe_subscription_id: 'sub_5', billing_provider: 'stripe', status: 'canceled' })
check('assinatura já cancelada: não chama o Stripe', [await stopBillingOnBlock('u', f), f.calls.cancel], [{ billing: 'none' }, []])
f = fakes({ stripe_subscription_id: null, billing_provider: 'apple', status: 'active', cancel_at_period_end: false })
check('Apple ativa: avisa que a pessoa cancela pela loja, sem chamar o Stripe', [await stopBillingOnBlock('u', f), f.calls.cancel], [{ billing: 'store', provider: 'apple' }, []])
f = fakes({ stripe_subscription_id: null, billing_provider: 'google_play', status: 'active', cancel_at_period_end: false })
check('Google ativa: idem', await stopBillingOnBlock('u', f), { billing: 'store', provider: 'google_play' })
f = fakes({ stripe_subscription_id: null, billing_provider: 'google_play', status: 'active', cancel_at_period_end: true })
check('loja com a renovação já desligada: nada a avisar', await stopBillingOnBlock('u', f), { billing: 'none' })
f = fakes({ stripe_subscription_id: null, billing_provider: 'stripe', status: 'active' })
check('vitalício (sem assinatura recorrente): nada a cancelar', await stopBillingOnBlock('u', f), { billing: 'none' })
f = fakes(null)
check('sem assinatura: nada', await stopBillingOnBlock('u', f), { billing: 'none' })
f = fakes(null, { readError: { message: 'fora do ar' } })
check('sem conseguir ler a assinatura: avisa como falha', await stopBillingOnBlock('u', f), { billing: 'stripe_cancel_failed' })

// ── O aviso do painel ───────────────────────────────────────────────────
const tr = (lang, key) => key.split('.').reduce((o, k) => o?.[k], STRINGS[lang])
const notes = ['stripe_canceled', 'stripe_cancel_failed'].map(b => blockBillingNote({ billing: b })?.key)
  .concat([blockBillingNote({ billing: 'store', provider: 'apple' })?.key, blockBillingNote({ billing: 'store', provider: 'google_play' })?.key])
check('cada resultado tem texto em pt e en', notes.map(k => [!!tr('pt', k), !!tr('en', k)]), [[true, true], [true, true], [true, true], [true, true]])
check('sem cobrança, sem aviso', [blockBillingNote({ billing: 'none' }), blockBillingNote({ ok: true })], [null, null])
check('falha e loja pedem ação; cancelada não', [blockBillingIsWarning({ billing: 'stripe_cancel_failed' }), blockBillingIsWarning({ billing: 'store' }), blockBillingIsWarning({ billing: 'stripe_canceled' })], [true, true, false])
check('os textos dizem "sem reembolso" e "pela loja"', [tr('pt', notes[0]).includes('sem reembolso'), tr('pt', notes[2]).includes('App Store'), tr('pt', notes[3]).includes('Play Store')], [true, true, true])

// ── Os dois caminhos de bloqueio ────────────────────────────────────────
const person = ler('api/admin/person.js')
const block = person.slice(person.indexOf('async function blockAccount'), person.indexOf('async function enterAs'))
check('person.js: bloqueia primeiro, cancela a cobrança depois, devolve o resultado', [
  block.indexOf("ban_duration: '876000h'") < block.indexOf('stopBillingOnBlock('),
  /return res\.status\(500\)\.json\(\{ error: 'block_failed' \}\)/.test(block),
  /return res\.status\(200\)\.json\(\{ ok: true, \.\.\.billing \}\)/.test(block),
], [true, true, true])
const mod = ler('api/admin/moderation.js')
const decide = mod.slice(mod.indexOf('async function decideCase'), mod.indexOf('async function exportLog'))
check('moderation.js: decisão de bloquear também cancela, depois de bloquear', [
  /import \{ stopBillingOnBlock \} from '\.\.\/_lib\/blockBilling\.js'/.test(mod),
  decide.indexOf("ban_duration: '876000h'") < decide.indexOf('stopBillingOnBlock('),
  /if \(decision === 'blocked_account'\) \{\s+const billing = await stopBillingOnBlock\(targetUserId/.test(decide),
], [true, true, true])
check('painel mostra o resultado (celular e computador)', [
  /blockBillingNote\(result\)/.test(ler('src/screens/AdminMobileShell.jsx')),
  /blockBillingNote\(result\)/.test(ler('src/screens/AdminScreen.jsx')),
], [true, true])

// ── Sem os restos de 'trial' no painel (D12) ────────────────────────────
check('sem "estender trial" no servidor e no app', [/extendTrial|extend_trial/.test(person), /extendPersonTrial|extendTrial/.test(ler('src/screens/AdminMobileShell.jsx')), /extendPersonTrial/.test(ler('src/admin/masterModerationStore.js'))], [false, false, false])
check('sem o atalho "Trial vence em 48 h"', [/trialExpiring48h/.test(ler('src/screens/AdminScreen.jsx')), /trialExpiring48h/.test(ler('api/admin/broadcast.js'))], [false, false])
check('sem o contador "Trials estendidos"', [/trialsExtendedCount/.test(ler('api/admin/access.js')), /trialsExtendedCount/.test(ler('src/screens/AdminScreen.jsx'))], [false, false])
check("sem a pílula 'tecnico' nos alertas", /const ALERT_PILLS = \['open', 'denuncia', 'resolved'\]/.test(ler('src/screens/AdminMobileShell.jsx')), true)
check('chaves de tradução sem uso removidas', ['pt', 'en'].map(l => [tr(l, 'admin.messages.preset.trialExpiring48h'), tr(l, 'admin.access.trialsLabel'), tr(l, 'admin.mobile.extendTrialBtn'), tr(l, 'admin.mobile.alertPill.tecnico'), tr(l, 'admin.mobile.actionGroup.tecnico')].every(v => v === undefined)), [true, true])

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes do bloqueio e da cobrança passaram.')
