// Teste de ponta a ponta do teste grátis de 3 dias (item 5 da lista "antes
// da loja", 2026-12-10). Roda o app DE VERDADE (vite dev) num Chromium, com
// a rede trocada: um Supabase de mentira em memória (fakeSupabase.mjs) e o
// endpoint real api/start-trial.js chamado aqui mesmo, apontado para ele.
// O relógio do navegador é controlado para andar do dia 1 ao dia 4.
//
// Cobre: onboarding → "Começar 3 dias grátis" → cadastro com confirmação
// de e-mail → login → teste começa → faixa e Premium liberado → dias 2, 3
// e 4 → tela de fim uma vez → volta ao grátis; "Seguir no grátis"; outra
// conta no mesmo aparelho; regras do servidor; iPhone sem o teste.
//
// Não entra no `npm test` (precisa de navegador). Uso:
//   node scripts/e2e/teste-gratis.mjs [pasta-dos-prints]
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import os from 'node:os'
import fs from 'node:fs'
import { startFakeSupabase, ANON, SERVICE } from './fakeSupabase.mjs'

const require = createRequire(import.meta.url)
let pw
try { pw = require('playwright') } catch { pw = require('/opt/node-tools/node_modules/playwright') }
const { chromium } = pw
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'teste-gratis-e2e'))
fs.mkdirSync(OUT, { recursive: true })
const PORT = 54399, VITE_PORT = 5181, APP = `http://localhost:${VITE_PORT}/`
const D = 86400000, H = 3600000

// O app com o Supabase apontado para o falso.
const vite = spawn('npx', ['vite', '--port', String(VITE_PORT), '--strictPort'], {
  cwd: ROOT, env: { ...process.env, VITE_SUPABASE_URL: `http://127.0.0.1:${PORT}`, VITE_SUPABASE_ANON_KEY: ANON }, stdio: ['ignore', 'pipe', 'ignore'], detached: true,
})
// Para o vite inteiro (npx + filho) no fim, até se o teste quebrar no meio.
const stopVite = () => { try { process.kill(-vite.pid) } catch { /* já parou */ } }
process.on('exit', stopVite)
await new Promise((resolve, reject) => {
  vite.stdout.on('data', d => { if (/ready in/.test(String(d))) resolve() })
  vite.on('exit', code => reject(new Error(`vite saiu (${code})`)))
})
const fake = await startFakeSupabase(PORT)
const db = fake.state

// O endpoint DE VERDADE (api/start-trial.js), apontado para o Supabase falso.
process.env.VITE_SUPABASE_URL = `http://127.0.0.1:${PORT}`
process.env.VITE_SUPABASE_ANON_KEY = ANON
process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE
const { default: startTrial } = await import(path.join(ROOT, 'api/start-trial.js'))
async function callStartTrial({ method = 'POST', token } = {}) {
  let status = 0, json = null
  const res = { status(s) { status = s; return this }, json(j) { json = j; return this } }
  await startTrial({ method, headers: token ? { authorization: `Bearer ${token}` } : {}, body: {} }, res)
  return { status, json }
}

let fails = 0
const ok = (name, cond, extra = '') => { console.log(`${cond ? '✓' : '✗'} ${name}${extra ? '  — ' + extra : ''}`); if (!cond) fails++ }
const startTrialCalls = []

const browser = await chromium.launch()
async function newPage({ ios = false, clockAt } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })
  const page = await ctx.newPage()
  page.on('pageerror', e => console.log('   [pageerror]', e.message.slice(0, 160)))
  if (ios) await ctx.addInitScript(() => { window.webkit = { messageHandlers: { bridge: { postMessage() {} } } } })
  if (clockAt) await page.clock.install({ time: clockAt })
  await page.route('**/api/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
  // record-consent: grava como o servidor real (o login confere essas linhas).
  await page.route('**/api/record-consent', async r => {
    const token = (r.request().headers()['authorization'] || '').replace(/^Bearer /, '')
    const uid = db.tokens.get(token)
    const { consents, policyVersion } = JSON.parse(r.request().postData() || '{}')
    if (uid) for (const c of consents || []) db.tables.consents.push({ user_id: uid, purpose: c.purpose, granted: c.granted, policy_version: String(policyVersion), created_at: new Date().toISOString() })
    await r.fulfill({ status: uid ? 200 : 401, contentType: 'application/json', body: '{"ok":true}' })
  })
  await page.route('**/api/start-trial', async r => {
    const token = (r.request().headers()['authorization'] || '').replace(/^Bearer /, '')
    const out = await callStartTrial({ method: r.request().method(), token })
    startTrialCalls.push(out.json)
    await r.fulfill({ status: out.status, contentType: 'application/json', body: JSON.stringify(out.json) })
  })
  return { ctx, page }
}
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`) })
const click = (page, text) => page.locator('button:visible', { hasText: text }).last().click()
const visible = async (page, text) => (await page.getByText(text, { exact: false }).filter({ visible: true }).count()) > 0

async function onboardingTo(page, choice) {
  await page.goto(APP)
  await click(page, 'Português')
  await click(page, 'Começar a ler')
  for (let i = 0; i < 6; i++) { await page.waitForTimeout(250); await click(page, 'Pular') }
  await click(page, 'Continuar') // escolhe o começo (Gênesis 1)
  await page.getByText('Experimente o Premium').waitFor()
  return choice === 'trial' ? click(page, 'Começar 3 dias grátis') : click(page, 'Seguir no grátis')
}
async function signup(page, { name, email, password }) {
  await page.getByText(/Criar conta e ler/).last().click()
  await page.getByLabel(/Nome/i).first().fill(name)
  await page.getByLabel(/e-?mail/i).first().fill(email)
  await page.locator('input[type=password]').first().fill(password)
  // Só as caixas obrigatórias (18+, termos, dados sobre a fé), clicando na caixa e não no link.
  for (const cb of await page.locator('[role=checkbox]').filter({ hasText: /Obrigatório|Aceito os termos/ }).all()) {
    if ((await cb.getAttribute('aria-checked')) !== 'true') await cb.click({ position: { x: 24, y: 24 } })
  }
}
async function checkRequired(page) {
  for (const cb of await page.locator('[role=checkbox]').filter({ hasText: /Obrigatório|Aceito os termos/ }).all()) {
    if ((await cb.getAttribute('aria-checked')) !== 'true') await cb.click({ position: { x: 24, y: 24 } })
  }
}
async function login(page, email, password) {
  await page.locator('input[type=email]').first().fill(email)
  await page.locator('input[type=password]').first().fill(password)
  await page.locator('button:visible', { hasText: /^Entrar$/ }).last().click()
}
async function toLogin(page) {
  const link = page.locator('button:visible', { hasText: /Já tenho conta|Entrar/ })
  if (await link.count()) await link.last().click(); else await page.goto(APP)
  await page.locator('input[type=email]').first().waitFor({ timeout: 8000 }).catch(async () => { await page.goto(APP); await page.locator('input[type=email]').first().waitFor() })
}
const pending = page => page.evaluate(() => localStorage.getItem('jc_pending_trial'))

// ═══ 1. Jornada principal: escolhe o teste, cadastra, confirma o e-mail, entra ═══
console.log('\n1. Jornada principal (web/Android)')
const t0 = Date.now()
const { page } = await newPage({ clockAt: t0 })
const ana = { name: 'Ana Teste', email: 'ana@teste.dev', password: 'Senha-forte-123' }
await onboardingTo(page, 'trial')
await signup(page, ana)
ok('escolha do teste fica guardada no aparelho até existir conta', !!(await pending(page)))
await shot(page, '1a-cadastro')
ok('cadastro mostra que o teste vai para a conta', await visible(page, '3 dias de Premium grátis'))
await page.locator('button:visible', { hasText: /Criar conta/ }).last().click()
await page.getByText(/Link enviado|Confirme seu e/i).first().waitFor({ timeout: 8000 })
await shot(page, '1b-confirme-email')
ok('com confirmação de e-mail, o teste ainda NÃO começa', startTrialCalls.length === 0 && db.tables.premium_trials.length === 0)
ok('a escolha fica presa ao e-mail do cadastro', JSON.parse(await pending(page) || '{}').email === ana.email)

db.confirm(ana.email)
await toLogin(page)
await login(page, ana.email, ana.password)
await page.getByText('Faltam 3 dias').first().waitFor({ timeout: 15000 })
await page.waitForTimeout(800)
await shot(page, '1c-hoje-dia1')
const row = db.tables.premium_trials[0]
ok('login chama /api/start-trial uma vez e o servidor começa o teste', startTrialCalls.length === 1 && startTrialCalls[0]?.started === true, JSON.stringify(startTrialCalls[0]?.reason || ''))
ok('linha gravada: 72h exatas, origem onboarding', row && Date.parse(row.ends_at) - Date.parse(row.started_at) === 3 * D && row.source === 'onboarding')
ok('escolha guardada é apagada depois de aplicar', (await pending(page)) === null)
ok('Hoje mostra a faixa "Faltam 3 dias"', await visible(page, 'Faltam 3 dias'))

// Recurso Premium de verdade: Modo mãos-livres abre (sem "Conhecer o Premium").
await click(page, 'Modo mãos-livres')
await page.waitForTimeout(1200)
await shot(page, '1c2-maos-livres-no-teste')
ok('no teste, Modo mãos-livres (Premium) abre', !(await visible(page, 'Conhecer o Premium')))
await page.goto(APP); await page.getByText('Faltam 3 dias').first().waitFor({ timeout: 15000 })
await click(page, 'Comunidade')
await page.waitForTimeout(1200)
await shot(page, '1c3-comunidade-no-teste')
ok('no teste, Comunidade (Premium) abre', !(await visible(page, 'Conhecer o Premium')))
await click(page, 'Hoje'); await page.waitForTimeout(600)
if (!(await visible(page, 'Faltam 3 dias'))) { await page.goto(APP); await page.getByText('Faltam 3 dias').first().waitFor({ timeout: 15000 }) }
await click(page, 'Assinar')
await page.getByText('Você está no Premium grátis').first().waitFor({ timeout: 8000 })
await shot(page, '1d-assinatura-no-teste')
ok('tela de assinatura reconhece o teste ("Você está no Premium grátis")', true)

// ═══ 2. O relógio anda: dia 2, dia 3, dia 4 ═══
console.log('\n2. Dias seguintes (relógio controlado)')
const start = Date.parse(row.started_at)
for (const [label, at, expect] of [['dia 2', start + D + H, 'Faltam 2 dias'], ['dia 3', start + 2 * D + H, 'Hoje é o último dia']]) {
  await page.clock.setSystemTime(at)
  await page.goto(APP)
  await page.getByText(expect).first().waitFor({ timeout: 15000 }).catch(() => {})
  await page.waitForTimeout(600)
  ok(`${label}: faixa "${expect}"`, await visible(page, expect))
  await shot(page, `2-${label.replace(' ', '')}`)
}
await page.clock.setSystemTime(start + 3 * D + 60000)
await page.goto(APP)
await page.getByText('Seus 3 dias de Premium terminaram').first().waitFor({ timeout: 15000 }).catch(() => {})
await page.waitForTimeout(600)
await shot(page, '2-dia4-fim')
ok('dia 4: tela "Seus 3 dias de Premium terminaram"', await visible(page, 'Seus 3 dias de Premium terminaram'))
await click(page, 'Continuar no grátis')
await page.waitForTimeout(800)
ok('"Continuar no grátis" fecha e some a faixa', !(await visible(page, 'Seus 3 dias de Premium terminaram')) && !(await visible(page, 'Faltam')) && !(await visible(page, 'último dia')))
await shot(page, '2-dia4-gratis')
await click(page, 'Comunidade')
await page.waitForTimeout(1200)
await shot(page, '2-dia4-comunidade')
ok('dia 4: Comunidade (Premium) leva para a Assinatura, sem o selo do teste', (await visible(page, 'Conhecer o Premium') || await visible(page, 'R$ 29,90')) && !(await visible(page, 'Você está no Premium grátis')))
await click(page, 'Hoje')
await page.goto(APP)
await page.waitForTimeout(2500)
ok('a tela de fim aparece só uma vez (recarregando, não volta)', !(await visible(page, 'Seus 3 dias de Premium terminaram')))
await click(page, 'Perfil').catch(() => {})
await page.goto(APP + '#'); await page.waitForTimeout(300)

// Servidor: segunda tentativa com a mesma conta
const anaToken = [...db.tokens].find(([, id]) => id === row.user_id)[0]
const again = await callStartTrial({ token: anaToken })
ok('segunda tentativa da mesma conta: already_used, nada novo gravado', again.json.reason === 'already_used' && db.tables.premium_trials.length === 1)

// ═══ 3. Quem escolhe "Seguir no grátis" ═══
console.log('\n3. Seguir no grátis')
const before = startTrialCalls.length
const p3 = (await newPage()).page
const bia = { name: 'Bia Teste', email: 'bia@teste.dev', password: 'Senha-forte-123' }
await onboardingTo(p3, 'free')
ok('nada fica guardado', (await pending(p3)) === null)
await signup(p3, bia)
ok('cadastro não promete o teste', !(await visible(p3, '3 dias de Premium grátis')))
await p3.locator('button:visible', { hasText: /Criar conta/ }).last().click()
await p3.getByText(/Link enviado|Confirme seu e/i).first().waitFor({ timeout: 8000 })
db.confirm(bia.email)
await shot(p3, '3-confirme'); await toLogin(p3)
await login(p3, bia.email, bia.password)
await p3.waitForTimeout(4000)
ok('entra sem chamar o servidor e sem faixa de teste', startTrialCalls.length === before && !(await visible(p3, 'Faltam')))
await shot(p3, '3-gratis')

// ═══ 4. A escolha não passa para outra conta no mesmo aparelho ═══
console.log('\n4. Outra conta no mesmo aparelho')
const caio = db.addUser({ email: 'caio@teste.dev', password: 'Senha-forte-123' })
const p4 = (await newPage()).page
await onboardingTo(p4, 'trial')
await signup(p4, { name: 'Dani Teste', email: 'dani@teste.dev', password: 'Senha-forte-123' })
await p4.locator('button:visible', { hasText: /Criar conta/ }).last().click()
await p4.getByText(/Link enviado|Confirme seu e/i).first().waitFor({ timeout: 8000 })
await toLogin(p4)
await login(p4, caio.email, 'Senha-forte-123')
await p4.getByText('Atualizamos nossos termos').waitFor({ timeout: 8000 })
ok('o aceite da Dani não vale para o Caio (app pede o dele)', true)
await checkRequired(p4); await click(p4, 'Continuar')
await p4.waitForTimeout(4000)
ok('Caio entra no aparelho onde Dani escolheu o teste: sem teste para Caio', !db.tables.premium_trials.some(r => r.user_id === caio.id) && !(await visible(p4, 'Faltam')))
await shot(p4, '4-caio')
ok('Caio entrou de fato (Hoje com o nome dele)', await visible(p4, 'caio'))
ok('e a escolha da Dani é descartada', (await pending(p4)) === null, String(await pending(p4)))

// ═══ 5. Regras do servidor (endpoint real) ═══
console.log('\n5. Regras do servidor')
const sess = u => { const t = 'at-x-' + u.id; db.tokens.set(t, u.id); return t }
const velho = db.addUser({ email: 'velho@teste.dev', password: 'x', createdAt: new Date(Date.now() - 31 * D).toISOString() })
ok('conta com mais de 30 dias: account_too_old', (await callStartTrial({ token: sess(velho) })).json.reason === 'account_too_old')
const assinou = db.addUser({ email: 'assinou@teste.dev', password: 'x' })
db.tables.subscriptions.push({ user_id: assinou.id, status: 'canceled', access_type: 'recurring' })
ok('já assinou antes (mesmo cancelado): already_subscribed', (await callStartTrial({ token: sess(assinou) })).json.reason === 'already_subscribed')
const cortesia = db.addUser({ email: 'cortesia@teste.dev', password: 'x' })
db.tables.subscriptions.push({ user_id: cortesia.id, status: 'active', access_type: 'free' })
ok('acesso grátis do admin ativo: already_premium', (await callStartTrial({ token: sess(cortesia) })).json.reason === 'already_premium')
ok('sem login: 401', (await callStartTrial({})).status === 401)
ok('GET: 405', (await callStartTrial({ method: 'GET', token: sess(velho) })).status === 405)
const novo = db.addUser({ email: 'novo@teste.dev', password: 'x' })
const tk = sess(novo)
const [r1, r2] = await Promise.all([callStartTrial({ token: tk }), callStartTrial({ token: tk })])
ok('duas chamadas ao mesmo tempo: só um teste gravado', db.tables.premium_trials.filter(r => r.user_id === novo.id).length === 1 && [r1.json.started, r2.json.started].filter(Boolean).length === 1)

// ═══ 6. iPhone ═══
console.log('\n6. iPhone (app nativo)')
const p6 = (await newPage({ ios: true })).page
await p6.goto(APP)
await click(p6, 'Português'); await click(p6, 'Começar a ler')
for (let i = 0; i < 6; i++) { await p6.waitForTimeout(250); await click(p6, 'Pular') }
await click(p6, 'Continuar')
await p6.waitForTimeout(1200)
await shot(p6, '6-iphone-planos')
ok('no iPhone não aparece "Começar 3 dias grátis"', !(await visible(p6, 'Começar 3 dias grátis')) && !(await visible(p6, 'Experimente o Premium')))

console.log(`\n${fails ? fails + ' falha(s)' : 'Tudo certo'} · chamadas ao start-trial: ${startTrialCalls.length}`)
console.log(`prints em ${OUT}`)
await browser.close(); fake.close(); stopVite()
process.exit(fails ? 1 : 0)
