// Campanhas: códigos, links e o relatório por código (src/admin/campaignMath.js).
import fs from 'node:fs'
import { normalizeCode, isValidCode, cleanName, validateLink, suggestCode, campaignLink, campaignLinkWithUtm, codeFromSearch, codeSourceFromSearch, sinceDay, brazilDay, daysBetween, planPing, TRACK_DAYS, buildReport, revenuePlans, reportCsvRows, dailyCsvRows, buildContacts, contactsCsvRows, cleanPhone } from '../src/admin/campaignMath.js'

let falhas = 0
function check(nome, obtido, esperado) {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado)
  if (!ok) falhas++
  console.log(`${ok ? 'OK  ' : 'FALHOU'} ${nome}${ok ? '' : `\n       obtido:   ${JSON.stringify(obtido)}\n       esperado: ${JSON.stringify(esperado)}`}`)
}
const ler = p => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// ── Código ──────────────────────────────────────────────────────────────
check('código: maiúsculas, sem acento, só letras e números', ['vd 01', 'Vd-01', 'vídeo1', '  bio  '].map(normalizeCode), ['VD01', 'VD01', 'VIDEO1', 'BIO'])
check('código: no máximo 12 caracteres', normalizeCode('ABCDEFGHIJKLMNOP'), 'ABCDEFGHIJKL')
check('código válido tem de 2 a 12 letras ou números', ['VD01', 'A', '', 'vd01', 'VD_01', 'ABCDEFGHIJKL', 'ABCDEFGHIJKLM'].map(isValidCode), [true, false, false, false, false, true, false])
check('nome: espaços a mais saem e o tamanho é limitado', [cleanName('  Vídeo   de  demonstração '), cleanName('x'.repeat(200)).length], ['Vídeo de demonstração', 80])
check('criar link: precisa de nome', validateLink({ name: '  ', code: 'VD01' }), 'name')
check('criar link: código fora do formato', validateLink({ name: 'Vídeo', code: 'vd-01' }), 'code')
check('criar link: código já usado não pode repetir', validateLink({ name: 'Vídeo', code: 'VD01' }, ['VD01']), 'taken')
check('criar link: tudo certo', validateLink({ name: 'Vídeo', code: 'VD02' }, ['VD01']), 'ok')

// ── Sugestão de código ──────────────────────────────────────────────────
check('sugestão: iniciais do nome + 01', suggestCode('Vídeo de demonstração'), 'VD01')
check('sugestão: pula os códigos que já existem', suggestCode('Vídeo de demonstração', ['VD01', 'VD02']), 'VD03')
check('sugestão: nome de uma palavra só', suggestCode('Bio'), 'BX01')
check('sugestão: sem nome ainda', suggestCode(''), 'AD01')
check('a sugestão é sempre um código válido', ['Vídeo de demonstração', 'Bio', '', '123 teste', 'Ação de Natal · Reels'].map(n => isValidCode(suggestCode(n))), [true, true, true, true, true])

// ── Link ────────────────────────────────────────────────────────────────
check('link da página inicial', campaignLink('VD01'), 'https://jesuscorner.app/?c=VD01')
check('link de outra página do site', campaignLink('VD01', '/instalar'), 'https://jesuscorner.app/instalar?c=VD01')
check('ler o código do endereço', [codeFromSearch('?c=VD01'), codeFromSearch('?utm_source=meta&c=vd01'), codeFromSearch('?c='), codeFromSearch(''), codeFromSearch('?c=VD-01'), codeFromSearch('?c=<script>')], ['VD01', 'VD01', '', '', '', ''])

// ── Período ─────────────────────────────────────────────────────────────
check('7 dias contam o dia de hoje', sinceDay(7, '2026-12-15'), '2026-12-09')
check('desde o começo: sem corte', sinceDay(0, '2026-12-15'), null)

// ── Relatório ───────────────────────────────────────────────────────────
const links = [
  { code: 'VD01', name: 'Vídeo de demonstração', created_at: '2026-12-10T10:00:00Z', archived_at: null },
  { code: 'BIO', name: 'Link da bio', created_at: '2026-12-01T10:00:00Z', archived_at: null },
  { code: 'OLD1', name: 'Campanha antiga', created_at: '2026-11-01T10:00:00Z', archived_at: '2026-12-01T00:00:00Z' },
]
const daily = [
  { code: 'VD01', visits: 100, signups: 12 },
  { code: 'VD01', visits: 50, signups: 8 },
  { code: 'BIO', visits: 40, signups: 3 },
  { code: 'XX99', visits: 999, signups: 999 }, // código que não existe: ignorado
]
const accounts = [
  { code: 'VD01', trial: true, paid: true },
  { code: 'VD01', trial: true, paid: false },
  { code: 'VD01', trial: false, paid: false },
  { code: 'BIO', trial: true, paid: false },
]
const rel = buildReport({ links, daily, accounts })
check('uma linha por código cadastrado, arquivados no fim', rel.rows.map(r => r.code), ['VD01', 'BIO', 'OLD1'])
const vd = rel.rows[0]
check('VD01: visitas, cadastros, autorizados, testes e pagantes', [vd.visits, vd.signups, vd.linked, vd.trials, vd.paid], [150, 20, 3, 2, 1])
check('VD01: taxa de cadastro sobre as visitas', vd.signupRate, 13.3)
check('VD01: taxa de assinatura sobre quem autorizou', vd.paidRate, 33.3)
check('o link vem junto de cada linha', vd.link, 'https://jesuscorner.app/?c=VD01')
check('código sem movimento aparece zerado, sem taxa', [rel.rows[2].visits, rel.rows[2].signups, rel.rows[2].signupRate, rel.rows[2].paidRate], [0, 0, null, null])
const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k]]))
check('totais somam todas as linhas', pick(rel.totals, ['visits', 'signups', 'linked', 'trials', 'paid', 'signupRate', 'paidRate']), { visits: 190, signups: 23, linked: 4, trials: 3, paid: 1, signupRate: 12.1, paidRate: 25 })
check('cadastros nunca ficam abaixo das contas autorizadas', buildReport({ links, daily: [], accounts }).rows.find(r => r.code === 'VD01').signups, 3)
const vazio = buildReport({})
check('sem links: relatório vazio', [vazio.rows, vazio.days, vazio.currencies, pick(vazio.totals, ['visits', 'signups', 'linked', 'trials', 'paid', 'signupRate', 'paidRate'])], [[], [], [], { visits: 0, signups: 0, linked: 0, trials: 0, paid: 0, signupRate: null, paidRate: null }])
const semPessoas = JSON.stringify(rel)
check('o relatório não leva id de conta, e-mail nem nome de pessoa', /user_id|email|@/.test(semPessoas), false)

// ── Relatório por dia, origem não identificada e receita ────────────────
const dia1 = '2026-12-14', dia2 = '2026-12-15'
const relDia = buildReport({
  links,
  daily: [
    { code: 'VD01', day: dia1, visits: 100, signup_starts: 20, signups: 10, first_opens: 9, day3: 4, day7: 2, trials: 3, subs_monthly: 1, subs_annual: 0 },
    { code: 'VD01', day: dia2, visits: 50, signup_starts: 8, signups: 6, first_opens: 5, day3: 0, day7: 0, trials: 0, subs_monthly: 0, subs_annual: 0 },
    { code: 'BIO', day: dia2, visits: 40, signup_starts: 5, signups: 3, first_opens: 3, day3: 0, day7: 0, trials: 1, subs_monthly: 0, subs_annual: 0 },
  ],
  accounts: [
    { code: 'VD01', day: dia1, trialDay: dia1, trial: true, paid: true, converted: true },
    { code: 'VD01', day: dia2, trialDay: null, trial: false, paid: false, converted: false },
    { code: 'VD01', day: null, trialDay: dia2, trial: true, trialLate: true, paid: false, converted: false }, // conta antiga, teste no período
    { code: 'BIO', day: null, trialDay: null, trial: true, paid: true, converted: true },     // conta e teste fora do período
  ],
  events: [
    { code: 'VD01', day: dia2, kind: 'new', plan: 'annual', amountCents: 14990, currency: 'brl' },
    { code: 'VD01', day: dia2, kind: 'renewal', plan: 'monthly', amountCents: 1990, currency: 'brl' },
    { code: 'VD01', day: dia2, kind: 'refund', plan: 'annual', amountCents: 14990, currency: 'brl' },
    { code: 'VD01', day: dia2, kind: 'cancel', plan: 'annual', amountCents: 0, currency: 'brl' },
    { code: '', day: dia2, kind: 'renewal', plan: 'monthly', amountCents: 499, currency: 'usd' },
    { code: 'ZZ99', day: dia1, kind: 'new', plan: 'monthly', amountCents: 1990, currency: 'brl' }, // código apagado: sem origem
    { code: '', day: dia1, kind: 'new', plan: 'monthly', amountCents: 1990, currency: 'brl' },     // quem veio do VD01 sem autorizar: o aparelho já somou no anúncio
  ],
  totalsByDay: { signups: { [dia1]: 15, [dia2]: 9 }, trials: { [dia1]: 5, [dia2]: 2 } },
})
const vdDia = relDia.rows.find(r => r.code === 'VD01')
check('por anúncio: todos os passos somados no período', pick(vdDia, ['visits', 'signupStarts', 'signups', 'firstOpens', 'day3', 'day7', 'trials', 'subsMonthly', 'subsAnnual', 'subs', 'renewals', 'cancels', 'refunds']),
  { visits: 150, signupStarts: 28, signups: 16, firstOpens: 14, day3: 4, day7: 2, trials: 4, subsMonthly: 1, subsAnnual: 1, subs: 2, renewals: 1, cancels: 1, refunds: 1 })
check('teste no período de conta antiga entra nos testes, não nos cadastros', [vdDia.linked, vdDia.trialToPaid, vdDia.trialToPaidRate], [2, 1, 50])
check('conta e teste fora do período não entram', pick(relDia.rows.find(r => r.code === 'BIO'), ['linked', 'paid', 'trialToPaid', 'trialToPaidRate']), { linked: 0, paid: 0, trialToPaid: 0, trialToPaidRate: null })
check('receita separada por plano e moeda: recebido e reembolsado', vdDia.revenue, { brl: { monthly: { received: 1990, refunded: 0 }, annual: { received: 14990, refunded: 14990 }, other: { received: 0, refunded: 0 } } })
check('assinatura nova que só o livro de pagamentos viu também conta', relDia.days.find(d => d.code === 'VD01' && d.day === dia2).subsAnnual, 1)
check('uma linha por dia e por anúncio, do mais recente para o mais antigo', relDia.days.map(d => `${d.day} ${d.code || '?'}`), [`${dia2} BIO`, `${dia2} VD01`, `${dia2} ?`, `${dia1} VD01`, `${dia1} ?`])
check('origem não identificada: o total do dia menos o que veio de anúncio', pick(relDia.unknown, ['signups', 'trials', 'renewals', 'subsMonthly']), { signups: 5, trials: 2, renewals: 1, subsMonthly: 1 })
check('origem não identificada não tem visitas nem passos do aparelho', pick(relDia.unknown, ['visits', 'signupStarts', 'firstOpens', 'day3', 'day7']), { visits: null, signupStarts: null, firstOpens: null, day3: null, day7: null })
check('pagamento de quem não tem código (ou de código apagado) fica sem origem', relDia.unknown.revenue, { usd: { monthly: { received: 499, refunded: 0 }, annual: { received: 0, refunded: 0 }, other: { received: 0, refunded: 0 } }, brl: { monthly: { received: 3980, refunded: 0 }, annual: { received: 0, refunded: 0 }, other: { received: 0, refunded: 0 } } })
check('moedas do relatório, real primeiro', relDia.currencies, ['brl', 'usd'])
check('o total dos anúncios não inclui a origem não identificada', [relDia.totals.signups, relDia.totals.renewals, relDia.totals.revenue.usd], [19, 1, undefined])
check('o relatório por dia também não leva pessoa nenhuma', /user_id|email|@/.test(JSON.stringify(relDia)), false)
check('assinatura de quem veio do anúncio sem autorizar não conta duas vezes (anúncio + sem origem)', [vdDia.subsMonthly, relDia.unknown.subsMonthly, relDia.unknown.subsAnnual], [1, 1, 0])
// O aparelho avisa num dia e a conta mostra o fato em outro: é a mesma pessoa.
const desencontro = buildReport({
  links,
  daily: [{ code: 'VD01', day: dia2, visits: 0, signups: 1, trials: 1, subs_monthly: 1 }],
  accounts: [{ code: 'VD01', day: dia1, trialDay: dia1, trial: true, paid: true, converted: true }],
  events: [{ code: 'VD01', day: dia1, kind: 'new', plan: 'monthly', amountCents: 1990, currency: 'brl' }],
  totalsByDay: { signups: { [dia1]: 1 }, trials: { [dia1]: 1 } },
})
const vdDes = desencontro.rows.find(r => r.code === 'VD01')
check('a mesma pessoa em dias diferentes nas duas fontes conta uma vez só', [vdDes.signups, vdDes.trials, vdDes.subsMonthly, desencontro.unknown.signups, desencontro.unknown.trials, desencontro.unknown.subsMonthly], [1, 1, 1, 0, 0, 0])
const soConta = buildReport({
  links, daily: [{ code: 'VD01', day: dia1, visits: 5, signups: 1, trials: 0, subs_monthly: 0 }],
  accounts: [{ code: 'VD01', day: dia1, trialDay: dia2, trial: true, paid: true, converted: true }, { code: 'VD01', day: dia1, trialDay: null, trial: false, paid: false, converted: false }],
  events: [{ code: 'VD01', day: dia2, kind: 'new', plan: 'annual', amountCents: 14990, currency: 'brl' }, { code: 'VD01', day: dia2, kind: 'new', plan: 'annual', amountCents: 14990, currency: 'brl', late: true }],
}).rows.find(r => r.code === 'VD01')
check('o que só a conta mostra completa o total; o que veio depois da janela do aparelho soma direto', [soConta.signups, soConta.trials, soConta.subsAnnual], [2, 1, 2])
check('troca de plano fica fora do relatório', [/filter\(e => e\.kind !== 'switch'\)/.test(ler('api/admin/campaigns.js')), buildReport({ links, events: [{ code: 'VD01', day: dia1, kind: 'switch', plan: null }] }).rows.find(r => r.code === 'VD01').cancels], [true, 0])
const semPlano = buildReport({ links, events: [{ code: 'VD01', day: dia1, kind: 'renewal', plan: null, amountCents: 700, currency: 'brl' }] })
check('cobrança sem plano identificado ganha coluna própria (tabela e planilha fecham com o total)', [revenuePlans(relDia), revenuePlans(semPlano)], [['monthly', 'annual'], ['monthly', 'annual', 'other']])

// ── CSV ─────────────────────────────────────────────────────────────────
const rotulos = {
  code: 'Código', name: 'Anúncio', link: 'Link', day: 'Dia', unknown: 'Origem não identificada',
  visits: 'Visitas', signupStarts: 'Cadastros iniciados', signups: 'Cadastros concluídos', firstOpens: 'Primeira abertura', day3: '3º dia', day7: '7º dia',
  trials: 'Testes', subsMonthly: 'Novas mensais', subsAnnual: 'Novas anuais', renewals: 'Renovações', cancels: 'Cancelamentos', refunds: 'Reembolsos',
  linked: 'Autorizaram', trialToPaid: 'Testes que viraram assinatura', paid: 'Assinam hoje',
  received: (plan, cur) => `Recebido ${plan} (${cur})`, refunded: (plan, cur) => `Reembolsado ${plan} (${cur})`,
}
const csv = reportCsvRows(relDia, rotulos)
check('CSV por anúncio: cabeçalho, uma linha por código e a origem não identificada', [csv.length, csv[0].slice(-8), csv.at(-1)[1]], [5, ['Recebido monthly (BRL)', 'Reembolsado monthly (BRL)', 'Recebido annual (BRL)', 'Reembolsado annual (BRL)', 'Recebido monthly (USD)', 'Reembolsado monthly (USD)', 'Recebido annual (USD)', 'Reembolsado annual (USD)'], 'Origem não identificada'])
check('CSV por anúncio: a linha do VD01', csv.find(l => l[0] === 'VD01'), ['VD01', 'Vídeo de demonstração', '', 'https://jesuscorner.app/?c=VD01', 150, 28, 16, 14, 4, 2, 4, 1, 1, 1, 1, 1, 2, 1, 1, 19.9, 0, 149.9, 149.9, 0, 0, 0, 0])
const csvDia = dailyCsvRows(relDia, rotulos)
check('CSV por dia: uma linha por dia e por anúncio, valores em reais', [csvDia.length, csvDia[0].slice(0, 4), csvDia.find(l => l[0] === dia2 && l[1] === 'VD01').slice(0, 6), csvDia.find(l => l[0] === dia2 && l[1] === '').slice(2, 6)],
  [6, ['Dia', 'Código', 'Anúncio', 'Visitas'], [dia2, 'VD01', 'Vídeo de demonstração', 50, 8, 6], ['Origem não identificada', '', '', 0]])

// ── UTM ─────────────────────────────────────────────────────────────────
check('sem ?c=, o código pode vir na UTM (utm_content, utm_campaign, utm_id)', [
  codeSourceFromSearch('?utm_source=meta&utm_content=vd-01'), codeSourceFromSearch('?utm_campaign=bio'), codeSourceFromSearch('?utm_id=CR02'),
], [{ code: 'VD01', source: 'utm' }, { code: 'BIO', source: 'utm' }, { code: 'CR02', source: 'utm' }])
check('o ?c= manda; UTM longa demais não vira código cortado', [codeFromSearch('?c=XX&utm_content=VD01'), codeFromSearch('?utm_campaign=Video_Demo_Natal_2026'), codeFromSearch('?utm_source=meta')], ['XX', '', ''])
check('o link com UTM leva o código em utm_content', campaignLinkWithUtm('VD01'), 'https://jesuscorner.app/?c=VD01&utm_source=meta&utm_medium=paid&utm_content=VD01')
const codigoNoApp = ler('src/analytics/campaignCode.js')
check('código vindo de UTM só é guardado se existir no painel', [/source === 'utm'/.test(codigoNoApp), /rpc\('campaign_code_active', \{ p_code: code \}\)/.test(codigoNoApp), /if \(data === true\) localStorage\.setItem/.test(codigoNoApp)], [true, true, true])

// ── Os passos depois do cadastro ────────────────────────────────────────
check('dia em Brasília e diferença em dias', [brazilDay('2026-12-15T02:30:00Z'), brazilDay('2026-12-15T03:00:00Z'), daysBetween('2026-12-12', '2026-12-15'), daysBetween('2026-12-15', '2026-12-15')], ['2026-12-14', '2026-12-15', 3, 0])
check('primeira abertura conta uma vez', [planPing({ ageDays: 0 }), planPing({ ageDays: 1, counted: ['first'] })], [{ events: ['first_open'], counted: ['first'], done: false }, { events: [], counted: ['first'], done: false }])
check('3º e 7º dia: só no dia exato, uma vez', [
  planPing({ ageDays: 3, counted: ['first'] }).events, planPing({ ageDays: 3, counted: ['first', 'd3'] }).events,
  planPing({ ageDays: 4, counted: ['first'] }).events, planPing({ ageDays: 7, counted: ['first', 'd3'] }).events,
], [['day3'], [], [], ['day7']])
check('teste e assinatura contam quando a conta mostra que aconteceram', [
  planPing({ ageDays: 1, counted: ['first'], hasTrial: true }).events,
  planPing({ ageDays: 5, counted: ['first', 'trial'], hasTrial: true, subPlan: 'annual' }).events,
  planPing({ ageDays: 6, counted: ['first', 'trial', 'sub'], hasTrial: true, subPlan: 'monthly' }).events,
], [['trial'], ['sub_annual'], []])
check(`depois de ${TRACK_DAYS} dias o aparelho para de avisar`, [planPing({ ageDays: TRACK_DAYS }).done, planPing({ ageDays: TRACK_DAYS + 1 }), planPing({ ageDays: -1 }).done, planPing({ ageDays: NaN }).done], [false, { events: [], counted: [], done: true }, true, true])
const { newTrack, parseTrack, trackBelongsTo, shouldPing } = await import('../src/analytics/campaignTrackRules.js')
const agoraT = Date.UTC(2026, 11, 15)
const rastro = newTrack('VD01', { email: ' Ana@Exemplo.com ' }, agoraT)
check('o aparelho guarda o código preso a quem se cadastrou', [rastro, newTrack('vd-01', { userId: 'u1' }), newTrack('VD01', {})], [{ code: 'VD01', savedAt: agoraT, counted: [], lastPing: '', email: 'ana@exemplo.com' }, null, null])
check('só a conta dona avisa', [
  trackBelongsTo(rastro, { id: 'u1', email: 'ana@exemplo.com' }, agoraT), trackBelongsTo(rastro, { id: 'u2', email: 'outra@exemplo.com' }, agoraT),
  trackBelongsTo({ ...rastro, userId: 'u1' }, { id: 'u2', email: 'ana@exemplo.com' }, agoraT), trackBelongsTo(null, { id: 'u1' }),
], [true, false, false, false])
check('o código some do aparelho depois da janela', [parseTrack(JSON.stringify(rastro), agoraT + 30 * 864e5)?.code, parseTrack(JSON.stringify(rastro), agoraT + 32 * 864e5), parseTrack('{', agoraT), parseTrack(JSON.stringify({ ...rastro, code: 'x' }), agoraT)], ['VD01', null, null, null])
check('um aviso por dia, ou na hora quando algo muda', [shouldPing(rastro, { today: dia2 }), shouldPing({ ...rastro, lastPing: dia2 }, { today: dia2 }), shouldPing({ ...rastro, lastPing: dia2 }, { today: dia2, changed: true }), shouldPing(null, { today: dia2 })], [true, false, true, false])
const ping = ler('api/campaign-ping.js').split('\n').filter(l => !l.trim().startsWith('//')).join('\n')
check('o servidor confere na conta de quem chamou e não grava nada nela', [
  /supabase\.auth\.getUser\(\)/.test(ping), /planPing\(\{ ageDays/.test(ping), /rpc\('record_campaign_events'/.test(ping),
  /account_origin|\.insert\(|\.update\(|\.upsert\(/.test(ping),
], [true, true, true, false])
const consentJs = ler('src/privacy/consent.js')
check('o código passa do cadastro para o acompanhamento, e some se o servidor não contou', [/startCampaignTrack\(campaignCode, pendingFor\)/.test(consentJs), /if \(body\.campaign === false\) clearCampaignTrack\(\)/.test(consentJs), /startCampaignTrack\(campaignCode, \{ userId: session\.user\.id \}\)/.test(consentJs)], [true, true, true])
check('a tela de cadastro soma "cadastro iniciado" uma vez por aparelho', [/recordCampaignSignupStart\(\)/.test(ler('src/screens/SignupScreen.jsx')), /localStorage\.getItem\(STARTED_KEY\) === code\) return/.test(ler('src/analytics/campaignTrack.js'))], [true, true])

// ── Livro de pagamentos ─────────────────────────────────────────────────
const L = await import('../api/_lib/billingLedger.js')
const fatura = (extra = {}) => ({ id: 'in_1', status: 'paid', billing_reason: 'subscription_create', amount_paid: 1990, currency: 'brl', created: 1765800000, status_transitions: { paid_at: 1765800100 }, lines: { data: [{ period: { start: 1765800000, end: 1765800000 + 31 * 86400 } }] }, parent: { subscription_details: { metadata: { supabase_user_id: 'u1' } } }, ...extra })
check('Stripe: fatura paga vira assinatura nova, com valor e plano', L.stripeInvoiceEvent(fatura(), 'u1'), { event_key: 'stripe:invoice:in_1', user_id: 'u1', provider: 'stripe', kind: 'new', plan: 'monthly', amount_cents: 1990, currency: 'brl', occurred_at: new Date(1765800100000).toISOString() })
check('Stripe: fatura de ciclo é renovação; período de um ano é plano anual', pick(L.stripeInvoiceEvent(fatura({ id: 'in_2', billing_reason: 'subscription_cycle', lines: { data: [{ period: { start: 0, end: 365 * 86400 } }] } }), 'u1'), ['kind', 'plan']), { kind: 'renewal', plan: 'annual' })
check('Stripe: fatura não paga, avulsa ou sem dono não entra', [L.stripeInvoiceEvent(fatura({ status: 'open' }), 'u1'), L.stripeInvoiceEvent(fatura({ billing_reason: 'manual' }), 'u1'), L.stripeInvoiceEvent(fatura(), null)], [null, null, null])
check('Stripe: a conta vem do metadata da assinatura', [L.userIdFromStripeInvoice(fatura()), L.userIdFromStripeInvoice({ lines: { data: [] } })], ['u1', null])
check('Stripe: reembolso que deu certo', [pick(L.stripeRefundEvent({ id: 're_1', status: 'succeeded', amount: 1990, currency: 'brl', created: 1765800000 }, { userId: 'u1', plan: 'monthly' }), ['event_key', 'kind', 'plan', 'amount_cents']), L.stripeRefundEvent({ id: 're_2', status: 'pending', amount: 1, currency: 'brl', created: 1 }, { userId: 'u1' })], [{ event_key: 'stripe:refund:re_1', kind: 'refund', plan: 'monthly', amount_cents: 1990 }, null])
check('Stripe: desligar a renovação e o fim da assinatura são o mesmo cancelamento', [
  L.stripeCancelEvent({ id: 'sub_1', status: 'active', cancel_at_period_end: true }, { userId: 'u1', plan: 'monthly', eventCreatedSeconds: 1765800000 }).event_key,
  L.stripeCancelEvent({ id: 'sub_1', status: 'canceled', canceled_at: 1765900000 }, { userId: 'u1', plan: 'monthly' }).event_key,
  L.stripeCancelEvent({ id: 'sub_1', status: 'active' }, { userId: 'u1', plan: 'monthly' }),
], ['stripe:cancel:sub_1', 'stripe:cancel:sub_1', null])
const assinatura = { user_id: 'u1', plan: 'annual', amount_cents: 14990, currency: 'brl' }
check('Google Play: o primeiro pedido é assinatura nova, os "..N" são renovações', [
  L.googlePlayEvents({ notificationType: 4, orderId: 'GPA.1', paid: true, sub: assinatura, eventTimeMs: 1 }).map(e => [e.event_key, e.kind, e.amount_cents]),
  L.googlePlayEvents({ notificationType: 2, orderId: 'GPA.1..0', paid: true, sub: assinatura, eventTimeMs: 1 }).map(e => [e.event_key, e.kind]),
  L.googlePlayEvents({ notificationType: 4, orderId: 'GPA.1', paid: false, sub: assinatura, eventTimeMs: 1 }),
], [[['google:order:GPA.1', 'new', 14990]], [['google:order:GPA.1..0', 'renewal']], []])
check('Google Play: cancelamento e reembolso; o aviso de compra anulada não conta duas vezes', [
  L.googlePlayEvents({ notificationType: 3, orderId: 'GPA.1', paid: true, sub: assinatura, eventTimeMs: 1 }).map(e => [e.event_key, e.kind, e.amount_cents]),
  L.googlePlayEvents({ notificationType: 12, orderId: 'GPA.1', paid: false, sub: assinatura, eventTimeMs: 1 })[0].event_key,
  L.googlePlayVoidedEvent({ orderId: 'GPA.1', sub: assinatura, eventTimeMs: 1 }).event_key,
  L.googlePlayEvents({ notificationType: 4, orderId: 'GPA.1', paid: true, sub: null, eventTimeMs: 1 }),
], [[['google:cancel:GPA.1', 'cancel', 0]], 'google:refund:GPA.1', 'google:refund:GPA.1', []])
const tx = { transactionId: '200', originalTransactionId: '100', price: 19990, currency: 'BRL', purchaseDate: 1765800000000 }
check('Apple: assinatura nova, renovação, cancelamento e reembolso', [
  L.appleEvents({ notificationType: 'SUBSCRIBED', transaction: { ...tx, transactionId: '100' }, sub: assinatura }).map(e => [e.event_key, e.kind, e.amount_cents, e.currency]),
  L.appleEvents({ notificationType: 'DID_RENEW', transaction: tx, sub: assinatura }).map(e => [e.event_key, e.kind]),
  L.appleEvents({ notificationType: 'DID_CHANGE_RENEWAL_STATUS', subtype: 'AUTO_RENEW_DISABLED', transaction: tx, sub: assinatura, signedDateMs: 1 }).map(e => [e.event_key, e.kind]),
  L.appleEvents({ notificationType: 'DID_CHANGE_RENEWAL_STATUS', subtype: 'AUTO_RENEW_ENABLED', transaction: tx, sub: assinatura }),
  L.appleEvents({ notificationType: 'REFUND', transaction: tx, sub: assinatura }).map(e => [e.event_key, e.kind, e.amount_cents]),
], [[['apple:tx:100', 'new', 1999, 'brl']], [['apple:tx:200', 'renewal']], [['apple:cancel:200', 'cancel']], [], [['apple:refund:200', 'refund', 1999]]])
check('Apple: restaurar uma renovação antiga não vira assinatura nova', [L.applePurchaseEvent({ transaction: tx, sub: assinatura }), L.applePurchaseEvent({ transaction: { ...tx, transactionId: '100' }, sub: assinatura }).kind], [null, 'new'])
let gravadas = []
const livro = fail => ({ from: () => ({ upsert: async (row, opts) => { if (fail) throw new Error('fora do ar'); gravadas.push([row.event_key, opts]); return { error: null } } }) })
check('gravar no livro ignora repetidas pela chave', [await L.recordBillingEvents(livro(), [L.stripeInvoiceEvent(fatura(), 'u1'), null]), gravadas], [1, [['stripe:invoice:in_1', { onConflict: 'event_key', ignoreDuplicates: true }]]])
check('uma falha no livro nunca derruba o pagamento', await L.recordBillingEvents(livro(true), [L.stripeInvoiceEvent(fatura(), 'u1')]), 0)
check('compra de teste das lojas não entra na receita', [/if \(purchase\?\.testPurchase\) return/.test(ler('api/google-play-rtdn.js')), /if \(!purchase\.testPurchase\) await recordBillingEvents/.test(ler('api/verify-google-play-purchase.js')), /environment !== Environment\.SANDBOX\) await recordBillingEvents/.test(ler('api/apple-server-notifications.js')), /status === 'active' && environment !== Environment\.SANDBOX/.test(ler('api/verify-apple-purchase.js'))], [true, true, true, true])
const webhook = ler('api/stripe-webhook.js')
check('Stripe: o livro só é escrito depois de o acesso estar gravado', webhook.indexOf('recordBillingEvents(') > webhook.indexOf("rpc('upsert_subscription_from_stripe_event'"), true)
const conferencia = ler('api/billing-reconcile.js')
check('a conferência com o Stripe só roda pelo agendador e está agendada', [/req\.headers\.authorization !== `Bearer \$\{secret\}`/.test(conferencia), /"path": "\/api\/billing-reconcile"/.test(ler('vercel.json'))], [true, true])

// ── Contato publicitário ────────────────────────────────────────────────
check('telefone: só dígitos, com + opcional; curto demais não vale', ['(11) 98888-7777', '+55 11 98888-7777', '123', 'abc', ''].map(cleanPhone), ['11988887777', '+5511988887777', '', '', ''])
const contatos = buildContacts({
  consents: [
    { user_id: 'a', purpose: 'ad_contact_email', granted: true, created_at: '2026-12-01T10:00:00Z' },
    { user_id: 'a', purpose: 'ad_contact_phone', granted: true, created_at: '2026-12-02T10:00:00Z' },
    { user_id: 'b', purpose: 'ad_contact_email', granted: true, created_at: '2026-12-03T10:00:00Z' },
    { user_id: 'b', purpose: 'ad_contact_email', granted: false, created_at: '2026-12-04T10:00:00Z' }, // retirou depois
    { user_id: 'c', purpose: 'ad_contact_phone', granted: true, created_at: '2026-12-05T10:00:00Z' },   // sem número guardado
    { user_id: 'd', purpose: 'marketing_email', granted: true, created_at: '2026-12-05T10:00:00Z' },    // outra finalidade
    { user_id: 'e', purpose: 'ad_contact_phone', granted: true, created_at: '2026-12-06T10:00:00Z' },   // só telefone
    { user_id: 'f', purpose: 'ad_contact_email', granted: true, created_at: '2026-12-07T10:00:00Z' },   // conta em exclusão
  ],
  phones: [{ user_id: 'a', phone: '+5511988887777' }, { user_id: 'e', phone: '11977776666' }],
  profiles: [{ user_id: 'a', name: 'Ana' }, { user_id: 'e', name: 'Edu' }, { user_id: 'f', name: 'Fábio', deleted_at: '2026-12-08' }],
  users: ['a', 'b', 'c', 'd', 'e', 'f'].map(id => ({ id, email: `${id}@exemplo.com` })),
})
check('lista de contato: só quem autorizou, e só o canal escolhido', contatos, [
  { name: 'Edu', email: '', phone: '11977776666', byEmail: false, byPhone: true, since: '2026-12-06' },
  { name: 'Ana', email: 'a@exemplo.com', phone: '+5511988887777', byEmail: true, byPhone: true, since: '2026-12-01' },
])
check('planilha de contato', contactsCsvRows(contatos, { name: 'Nome', email: 'E-mail', phone: 'Telefone', channels: 'Canal', since: 'Desde', channelEmail: 'E-mail', channelPhone: 'WhatsApp' })[1], ['Edu', '', '11977776666', 'WhatsApp', '2026-12-06'])
const auth = ler('api/_lib/adminAuth.js')
check('a lista de contato tem permissão própria, além da de Campanhas', [/CAMPAIGN_CONTACT_VIEWER_EMAILS/.test(auth), /isAdminEmail\(mine\) \|\| \(isCampaignViewerEmail\(mine\) && campaignContactViewerEmails\(\)\.includes\(mine\)\)/.test(auth)], [true, true])
const apiCampanhas = ler('api/admin/campaigns.js')
check('o servidor recusa a lista para quem não pode ver', /if \(op === 'contacts'\) \{\n\s*if \(!canSeeAdContacts\(caller\.email\)\) return res\.status\(403\)/.test(apiCampanhas), true)
const caixasContato = ler('src/privacy/ConsentChoices.jsx')
check('a caixa de contato e os canais nascem desmarcados; só o canal marcado é gravado', [/EMPTY_CHOICES = \{[^}]*adContact: false, adEmail: false, adPhone: false/.test(caixasContato), /\.\.\.\(c\.adContact && c\.adEmail \? \[/.test(caixasContato), /\.\.\.\(c\.adContact && c\.adPhone && cleanPhone\(c\.adPhoneNumber\) \? \[/.test(caixasContato)], [true, true, true])
const registroContato = ler('api/record-consent.js')
check('telefone: sem número válido não grava; desligar apaga o número', [/let dropPhone = Boolean\(phoneRecord\?\.granted && !phone\)/.test(registroContato), /from\('ad_contact_phones'\)\.delete\(\)\.eq\('user_id', userData\.user\.id\)/.test(registroContato)], [true, true])
check('telefone: o número é guardado antes de registrar a autorização (sem número guardado, o canal não fica ligado)', [
  registroContato.indexOf("from('ad_contact_phones').upsert(") > 0 && registroContato.indexOf("from('ad_contact_phones').upsert(") < registroContato.indexOf("from('consents').insert(rows)"),
  /if \(phoneErr\) \{\n[^}]*dropPhone = true/.test(registroContato),
  /new Set\(consents\.map\(c => c\.purpose\)\)\.size !== consents\.length/.test(registroContato),
  /body\.phone === false && consents\.length === 1\) throw new Error\('ad_phone_not_saved'\)/.test(ler('src/privacy/consent.js')),
], [true, true, true, true])
check('contagem dos passos: tudo num comando só (um erro no meio não soma pela metade)', [/create or replace function public\.record_campaign_events\(p_code text, p_events text\[\]\)/.test(ler('supabase/migrations/0104_campanhas_relatorio.sql')), /array_agg\(distinct e\)/.test(ler('supabase/migrations/0104_campanhas_relatorio.sql'))], [true, true])
const webhookStripe = ler('api/stripe-webhook.js')
check('troca de plano: marcada no livro antes de cancelar a assinatura antiga', [
  webhookStripe.indexOf('stripeSwitchEvent(previousId') > 0 && webhookStripe.indexOf('stripeSwitchEvent(previousId') < webhookStripe.indexOf('stripe.subscriptions.cancel(previousId)'),
  /kind in \('new', 'renewal', 'cancel', 'refund', 'switch'\)/.test(ler('supabase/migrations/0104_campanhas_relatorio.sql')),
], [true, true])
const conferenciaJanelas = ler('api/billing-reconcile.js')
check('conferência com o Stripe: anda em janelas e o marcador avança a cada janela lida', [/created: \{ gte: from, lt: to \}/.test(conferenciaJanelas), /synced_until: new Date\(to \* 1000\)/.test(conferenciaJanelas), /if \(data\) customerCache\.set/.test(conferenciaJanelas)], [true, true, true])
check('o telefone nunca é gravado na tabela de consentimentos', /phone/.test(registroContato.slice(registroContato.indexOf('const rows = toRecord.map'), registroContato.indexOf("from('consents').insert(rows)"))), false)
const sql5 = ler('supabase/migrations/0105_contato_publicitario.sql')
check('banco: finalidades novas, telefone some com a conta, cada um só vê o seu', [
  /'campaign_measurement', 'ad_contact_email', 'ad_contact_phone'/.test(sql5),
  /user_id uuid primary key references auth\.users \(id\) on delete cascade/.test(sql5),
  /for select to authenticated using \(auth\.uid\(\) = user_id\)/.test(sql5),
  /for (insert|update|delete|all)/.test(sql5),
], [true, true, true, false])
check('exportação de dados traz o telefone de contato', /'ad_contact_phones', 'phone, updated_at'/.test(ler('api/export-my-data.js')), true)
check('a caixa de contato diz para quem vai e onde desligar, nos dois idiomas', (ler('src/i18n/translations.js').match(/agreeToAdContact: '[^\n]*(agência|agency)[^\n]*(Privacidade|Privacy)\./g) ?? []).length, 2)

// ── Banco: relatório completo ───────────────────────────────────────────
const sql4 = ler('supabase/migrations/0104_campanhas_relatorio.sql')
check('os contadores novos são somas por anúncio e por dia, sem pessoa', [/add column if not exists signup_starts integer not null default 0/.test(sql4), /add column if not exists day7 /.test(sql4), /add column if not exists subs_annual /.test(sql4)], [true, true, true])
check('cadastro iniciado: qualquer um soma; os outros passos, só o servidor', [
  /grant execute on function public\.record_campaign_signup_start\(text\) to anon, authenticated/.test(sql4),
  /revoke execute on function public\.record_campaign_events\(text, text\[\]\) from public, anon, authenticated/.test(sql4),
  /grant execute on function public\.record_campaign_events\(text, text\[\]\) to service_role/.test(sql4),
], [true, true, true])
check('as somas novas só valem para código cadastrado e ativo', (sql4.match(/where l\.code = p_code and l\.archived_at is null/g) ?? []).length, 3)
check('livro de pagamentos fechado, sem repetição, e sobrevive à exclusão da conta sem dono', [
  /event_key text not null unique/.test(sql4), /user_id uuid references auth\.users \(id\) on delete set null/.test(sql4),
  (sql4.match(/enable row level security/g) ?? []).length, /create policy/.test(sql4),
], [true, true, 2, false])
check('totais por dia para a origem não identificada: só o servidor', [/grant execute on function public\.admin_trials_by_day\(date\) to service_role/.test(sql4), /grant execute on function public\.admin_signups_by_day\(date\) to service_role/.test(sql4)], [true, true])

// ── Banco e servidor ────────────────────────────────────────────────────
const sql = ler('supabase/migrations/0103_campanhas.sql')
check('a migration cria as tabelas fechadas (RLS sem policy)', [/create table if not exists public\.campaign_links/.test(sql), /create table if not exists public\.campaign_daily/.test(sql), (sql.match(/enable row level security/g) ?? []).length, /create policy/.test(sql)], [true, true, 2, false])
check('o formato do código é o mesmo no banco e no app', /check \(code ~ '\^\[A-Z0-9\]\{2,12\}\$'\)/.test(sql), true)
const api = ler('api/admin/campaigns.js')
check('o servidor exige acesso ao painel e usa as mesmas contas', [/requireCampaignAccess\(req, res\)/.test(api), /buildReport\(/.test(api), /validateLink\(/.test(api)], [true, true, true])
check('o servidor nunca devolve conta, e-mail ou nome de pessoa', /user_id\s*:|email\s*:/.test(api.split('return res.status(200)').slice(1).join('')), false)

// ── Passo 2: o código chega ao cadastro ─────────────────────────────────
const { storedCampaign, parseStoredCampaign, searchWithoutCampaign, CAMPAIGN_TTL_DAYS } = await import('../src/analytics/campaignCode.js')
const DIA = 24 * 60 * 60 * 1000
const agora = Date.UTC(2026, 11, 15)
check('código guardado no aparelho vale por 30 dias', [
  CAMPAIGN_TTL_DAYS,
  parseStoredCampaign(storedCampaign('VD01', agora), agora + 29 * DIA),
  parseStoredCampaign(storedCampaign('VD01', agora), agora + 31 * DIA),
], [30, 'VD01', ''])
check('aparelho: lixo, formato errado ou data no futuro não viram código', [
  parseStoredCampaign('', agora), parseStoredCampaign('{', agora), parseStoredCampaign('"VD01"', agora),
  parseStoredCampaign(JSON.stringify({ code: 'vd-01', at: agora }), agora),
  parseStoredCampaign(storedCampaign('VD01', agora + DIA), agora),
], ['', '', '', '', ''])
check('o ?c= sai do endereço e o resto fica', [searchWithoutCampaign('?c=VD01'), searchWithoutCampaign('?c=VD01&lang=en'), searchWithoutCampaign('?checkout=success')], ['', '?lang=en', '?checkout=success'])
const main = ler('src/main.jsx')
check('o app guarda o código ao abrir, antes de montar a tela', main.indexOf('captureCampaignFromUrl()\n') > 0 && main.indexOf('captureCampaignFromUrl()\n') < main.indexOf('createRoot('), true)

// A caixa do cadastro
const caixas = ler('src/privacy/ConsentChoices.jsx')
check('a caixa de campanhas nasce desmarcada e só aparece para quem veio de anúncio', [
  /EMPTY_CHOICES = \{[^}]*campaign: false/.test(caixas),
  /\{campaign && <Row checked=\{!!value\.campaign\}/.test(caixas),
  /campaign = false \}\)/.test(caixas),
], [true, true, true])
check('a caixa de campanhas não é obrigatória', /return c\.adult && c\.terms && c\.sensitive\n/.test(caixas), true)
check('o código só segue no registro quando existe', /\.\.\.\(campaignCode \? \[\{ purpose: PURPOSES\.CAMPAIGN_MEASUREMENT, granted: !!c\.campaign, campaignCode \}\] : \[\]\)/.test(caixas), true)
check('cadastro e entrada por Google/Apple mostram a caixa; a tela de política nova, não', [
  /campaign=\{!!campaignCode\}/.test(ler('src/screens/SignupScreen.jsx')),
  /campaign=\{!!campaignCode\}/.test(ler('src/screens/LoginScreen.jsx')),
  /campaign/.test(ler('src/screens/ConsentRefreshScreen.jsx')),
], [true, true, false])
const consent = ler('src/privacy/consent.js')
check('depois de enviado (ou guardado para a primeira entrada), o código sai do aparelho', (consent.match(/if \(carriesCampaign\) clearCampaignCode\(\)/g) ?? []).length, 2)
check('Privacidade: só quem autorizou vê a opção, e desligar não tem volta', [
  /if \(latest\[PURPOSES\.CAMPAIGN_MEASUREMENT\]\?\.granted\) state\[PURPOSES\.CAMPAIGN_MEASUREMENT\] = true/.test(consent),
  /disabled=\{!campaign \|\| busy === PURPOSES\.CAMPAIGN_MEASUREMENT\}/.test(ler('src/screens/ProfileScreen.jsx')),
], [true, true])

// O servidor
const { planCampaignConsent, applyCampaignPlan, hasCampaignAnswer, isActiveCampaign, SIGNUP_WINDOW_DAYS } = await import('../api/_lib/campaignConsent.js')
const criada = new Date(agora - 2 * DIA).toISOString()
const plano = (record, extra = {}) => planCampaignConsent({ record, userCreatedAt: criada, alreadyAnswered: false, now: agora, ...extra })
check('sem caixa de campanha no envio, nada acontece', plano(undefined), { kind: 'none' })
check('conta nova que autorizou: soma o cadastro e guarda o código', plano({ granted: true, campaignCode: 'VD01' }), { kind: 'signup', code: 'VD01', link: true })
check('conta nova que NÃO autorizou: soma o cadastro, sem guardar na conta', plano({ granted: false, campaignCode: 'VD01' }), { kind: 'signup', code: 'VD01', link: false })
check('código fora do formato é descartado', [plano({ granted: true, campaignCode: 'vd01' }), plano({ granted: true, campaignCode: 'VD 01' }), plano({ granted: true, campaignCode: 123 })].map(p => p.kind), ['drop', 'drop', 'drop'])
check(`conta com mais de ${SIGNUP_WINDOW_DAYS} dias não conta como cadastro do anúncio`, plano({ granted: true, campaignCode: 'VD01' }, { userCreatedAt: new Date(agora - 8 * DIA).toISOString() }).kind, 'drop')
check('cada conta conta uma vez só', plano({ granted: true, campaignCode: 'VD01' }, { alreadyAnswered: true }).kind, 'drop')
check('desligar em Privacidade (sem código, desmarcada) retira', plano({ granted: false }), { kind: 'revoke' })
check('religar sem código não grava nada', plano({ granted: true }).kind, 'drop')

// Banco de mentira: registra o que foi pedido.
function fakeDb({ origin = null, link = null, answers = [], insertFails = false } = {}) {
  const log = []
  const state = { origin: origin ? { ...origin } : null }
  return {
    log, state,
    rpc: async (fn, args) => { log.push(['rpc', fn, args]); return { error: null } },
    from: table => {
      const q = { op: 'select' }
      q.select = () => q
      q.limit = () => Promise.resolve({ data: answers, error: null })
      q.maybeSingle = async () => ({ data: link, error: null })
      q.update = values => { q.op = 'update'; q.values = values; return q }
      q.insert = async values => {
        log.push(['insert', table, values])
        if (insertFails) { state.origin = { user_id: values.user_id, signup_platform: 'web' }; return { error: { message: 'duplicate key' } } }
        state.origin = { ...values }
        return { error: null }
      }
      q.eq = () => q
      q.then = (resolve, reject) => {
        if (q.op !== 'update') return Promise.resolve({ data: [], error: null }).then(resolve, reject)
        log.push(['update', table, q.values])
        if (!state.origin) return Promise.resolve({ data: [], error: null }).then(resolve, reject)
        Object.assign(state.origin, q.values)
        return Promise.resolve({ data: [{ user_id: 'u1' }], error: null }).then(resolve, reject)
      }
      return q
    },
  }
}
let db = fakeDb({ origin: { user_id: 'u1', signup_platform: 'google_play' } })
await applyCampaignPlan(db, 'u1', { kind: 'signup', code: 'VD01', link: true }, 'web')
check('autorizou: soma o cadastro e grava o código na linha de origem que já existia', [db.log[0], db.state.origin], [['rpc', 'record_campaign_signup', { p_code: 'VD01' }], { user_id: 'u1', signup_platform: 'google_play', campaign_code: 'VD01' }])
db = fakeDb()
await applyCampaignPlan(db, 'u1', { kind: 'signup', code: 'VD01', link: true }, 'google_play')
check('autorizou e a linha de origem ainda não existia: cria com a plataforma do app', db.state.origin, { user_id: 'u1', signup_platform: 'google_play', last_platform: 'google_play', campaign_code: 'VD01' })
db = fakeDb()
await applyCampaignPlan(db, 'u1', { kind: 'signup', code: 'VD01', link: true }, 'qualquer-coisa')
check('plataforma desconhecida vira "unknown"', [db.state.origin.signup_platform, db.state.origin.last_platform], ['unknown', null])
db = fakeDb({ insertFails: true })
await applyCampaignPlan(db, 'u1', { kind: 'signup', code: 'VD01', link: true }, 'web')
check('o app criou a linha no meio do caminho: atualiza de novo, sem trocar a origem', db.state.origin, { user_id: 'u1', signup_platform: 'web', campaign_code: 'VD01' })
db = fakeDb({ origin: { user_id: 'u1', signup_platform: 'web' } })
await applyCampaignPlan(db, 'u1', { kind: 'signup', code: 'VD01', link: false }, 'web')
check('não autorizou: só a soma, nada na conta', [db.log.length, db.state.origin], [1, { user_id: 'u1', signup_platform: 'web' }])
db = fakeDb({ origin: { user_id: 'u1', signup_platform: 'web', campaign_code: 'VD01' } })
await applyCampaignPlan(db, 'u1', { kind: 'revoke' }, 'web')
check('retirada: o código sai da conta e nada é somado', [db.state.origin.campaign_code, db.log.some(l => l[0] === 'rpc')], [null, false])
db = fakeDb(); await applyCampaignPlan(db, 'u1', { kind: 'drop' }, 'web'); await applyCampaignPlan(db, 'u1', { kind: 'none' }, 'web')
check('descartado ou sem campanha: o banco não é tocado', db.log, [])
check('conferências antes de gravar', [
  await hasCampaignAnswer(fakeDb({ answers: [{ id: 'x' }] }), 'u1'), await hasCampaignAnswer(fakeDb(), 'u1'),
  await isActiveCampaign(fakeDb({ link: { code: 'VD01', archived_at: null } }), 'VD01'),
  await isActiveCampaign(fakeDb({ link: { code: 'VD01', archived_at: '2026-12-01' } }), 'VD01'),
  await isActiveCampaign(fakeDb(), 'VD99'),
], [true, false, true, false, false])

const registro = ler('api/record-consent.js')
check('o registro de consentimento aceita a finalidade nova e decide antes de gravar', [
  /'weekly_email', CAMPAIGN_PURPOSE, 'ad_contact_email', AD_PHONE_PURPOSE\]/.test(registro),
  registro.indexOf('planCampaignConsent(') < registro.indexOf("from('consents').insert(rows)"),
  registro.indexOf('applyCampaignPlan(') > registro.indexOf("from('consents').insert(rows)"),
], [true, true, true])
check('caixa descartada não entra no histórico de consentimento', /consents\.filter\(c => !\(campaignPlan\.kind === 'drop' && c\.purpose === CAMPAIGN_PURPOSE\)/.test(registro), true)
check('o código nunca é gravado na tabela de consentimentos', /campaignCode|campaign_code/.test(registro.slice(registro.indexOf('const rows = toRecord.map'), registro.indexOf("from('consents').insert(rows)"))), false)

// O banco
check('visita: qualquer um soma (o site não tem login); cadastro: só o servidor', [
  /grant execute on function public\.record_campaign_visit\(text\) to anon, authenticated/.test(sql),
  /revoke execute on function public\.record_campaign_signup\(text\) from public, anon, authenticated/.test(sql),
  /grant execute on function public\.record_campaign_signup\(text\) to service_role/.test(sql),
], [true, true, true])
check('as duas somas só valem para código cadastrado e ativo', (sql.match(/where l\.code = p_code and l\.archived_at is null/g) ?? []).length, 2)
check('as somas não devolvem nada (não dá para descobrir códigos por elas)', (sql.match(/returns void/g) ?? []).length, 2)
check('a finalidade nova entra na lista do banco, com as antigas', /'ai_processing', 'weekly_email',\n\s*'campaign_measurement'/.test(sql), true)

// ── Passo 4: direitos de quem autorizou ─────────────────────────────────
check('exportação de dados traz o código do anúncio guardado na conta', /'account_origin', '[^']*campaign_code'/.test(ler('api/export-my-data.js')), true)
check('excluir a conta leva o código junto (a linha de origem cai em cascata)', /user_id uuid primary key references auth\.users \(id\) on delete cascade/.test(ler('supabase/migrations/0100_origem_da_conta.sql')), true)
check('apagar um link do painel não apaga conta nenhuma (o código só sai dela)', /campaign_code text references public\.campaign_links \(code\) on delete set null/.test(sql), true)
const colunasDaSoma = sql.slice(sql.indexOf('create table if not exists public.campaign_daily'), sql.indexOf('alter table public.campaign_daily'))
check('as somas por anúncio não têm coluna de pessoa', /user_id|email|uuid/.test(colunasDaSoma), false)
check('a caixa do cadastro diz o que a agência vê e onde retirar, nos dois idiomas', (ler('src/i18n/translations.js').match(/agreeToCampaign: '[^\n]*(apenas totais|only sees totals)[^\n]*(Privacidade|Privacy)\./g) ?? []).length, 2)

console.log(falhas ? `\n${falhas} teste(s) falharam.` : '\nTodos os testes de campanhas passaram.')
process.exit(falhas ? 1 : 0)
