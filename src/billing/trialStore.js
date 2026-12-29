// Teste grátis do Premium no app (pedido de 2026-12-09): ler a linha de
// premium_trials, começar o teste depois do cadastro e guardar, até lá, a
// escolha feita no fim do onboarding. Regras de tempo em trialMath.js.
import { supabase } from '../lib/supabaseClient'
import { apiUrl } from '../lib/apiUrl'
import { isIOSApp } from './subscriptionStore'
import { normEmail, pendingBelongsTo, PROVIDER_PENDING_MAX_AGE_MS } from '../auth/pendingForAccount.js'

const PENDING_TRIAL_KEY = 'jc_pending_trial'
const END_SEEN_PREFIX = 'jc_trial_end_seen_'

// No app de iPhone o teste fica desligado: as regras da Apple (3.1.1/3.1.2)
// querem teste de assinatura pela própria App Store, e um Premium liberado
// pelo servidor sem compra pode ser recusado na revisão. Lá o onboarding
// mostra a tela de planos de antes, sem o botão de teste.
export function trialOffered() {
  return !isIOSApp()
}

// O texto de quem está no teste (ou acabou de sair dele). No iPhone, quem
// começou o teste pelo site vê só até quando o Premium vale: o app não fala
// em teste grátis nem oferece um, porque lá ele não existe.
export function trialTextKey(key) {
  return isIOSApp() ? `trial.ios.${key}` : `trial.${key}`
}

// A linha do teste de quem está logado (RLS: só a própria) ou null. Sem a
// tabela no banco ainda (migração não aplicada), volta null sem quebrar.
export async function getMyTrial() {
  // Uma falha de rede não pode virar "sem teste": quem está no período de
  // teste perderia o Premium até reabrir o app. Tenta de novo antes.
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await supabase.from('premium_trials').select('started_at, ends_at').maybeSingle()
    if (!error) return data
    await new Promise(resolve => setTimeout(resolve, 400 * (attempt + 1)))
  }
  return null
}

// ── Escolha do onboarding, guardada até existir conta ─────────────────────
// O onboarding acontece antes do cadastro, então "Começar 3 dias grátis"
// não tem em quem gravar ainda. Fica neste aparelho sem dono até o cadastro
// por e-mail (SignupScreen prende ao e-mail, como as outras escolhas
// pendentes — ver src/auth/pendingForAccount.js). Sem dono, só vale por
// uma hora (o tempo de um cadastro com Google/Apple). E o servidor só dá o
// teste para conta nova que nunca assinou (trialBlockedBy).
export function savePendingTrial() {
  try { localStorage.setItem(PENDING_TRIAL_KEY, JSON.stringify({ savedAt: Date.now() })) } catch { /* sem armazenamento */ }
}

export function clearPendingTrial() {
  try { localStorage.removeItem(PENDING_TRIAL_KEY) } catch { /* ignora */ }
}

function readPendingTrial() {
  try { return JSON.parse(localStorage.getItem(PENDING_TRIAL_KEY) || 'null') } catch { return null }
}

export function hasPendingTrial() {
  return !!readPendingTrial()
}

export function bindPendingTrialToEmail(email) {
  const saved = readPendingTrial()
  if (!saved || !email) return
  try { localStorage.setItem(PENDING_TRIAL_KEY, JSON.stringify({ ...saved, email: normEmail(email), savedAt: Date.now() })) } catch { /* ignora */ }
}

function pendingTrialIsFor(saved, authUser, now = Date.now()) {
  if (!saved || typeof saved.savedAt !== 'number') return false
  if (saved.email) return pendingBelongsTo(saved, authUser, now)
  return now - saved.savedAt <= PROVIDER_PENDING_MAX_AGE_MS
}

async function postStartTrial() {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return null
  const res = await fetch(apiUrl('/api/start-trial'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: '{}',
  })
  if (!res.ok) return null
  return res.json()
}

// Chamado a cada login/bootstrap (App.jsx): começa o teste se a escolha
// guardada é desta conta, e devolve a linha atual do teste (ou null).
// Sempre limpa a escolha guardada, deu certo ou não, pra nunca cair em
// outra conta.
export async function applyPendingTrialAndLoad(authUser) {
  const saved = readPendingTrial()
  if (saved) {
    clearPendingTrial()
    if (trialOffered() && pendingTrialIsFor(saved, authUser)) {
      try { await postStartTrial() } catch (err) { console.error('Failed to start the free trial', err) }
    }
  }
  return getMyTrial()
}

// "Seus 3 dias terminaram" aparece uma vez por conta neste aparelho.
export function trialEndSeen(userId) {
  try { return !!localStorage.getItem(END_SEEN_PREFIX + userId) } catch { return true }
}

export function markTrialEndSeen(userId) {
  try { localStorage.setItem(END_SEEN_PREFIX + userId, '1') } catch { /* ignora */ }
}
