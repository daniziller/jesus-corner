import { setSelectedPlanId } from '../plan/planStore'
import { setReadingOrder } from '../reading/readingOrderStore'
import { setStepMinutes } from '../plan/stepMinutesStore'
import { updateRow } from '../backend/userDataStore'
import { normEmail, pendingBelongsTo } from '../auth/pendingForAccount.js'

// Guarda plano de leitura, ordem (AT/NT primeiro) e minutos de cada passo
// escolhidos no cadastro (SignupScreen.jsx) pra sobreviverem ao desvio de
// confirmação de email — mesmo motivo e mesmo padrão de
// savePendingInviteCode/redeemPendingInviteCode em src/invites/inviteStore.js:
// as três gravações de baixo exigem uma sessão de verdade (escrevem em
// user_data via RLS), que só existe DEPOIS do redirect de página inteira da
// confirmação — e esse redirect apaga todo o estado do React, incluindo o
// que a pessoa tinha acabado de escolher no formulário de cadastro. Sem
// isso, quem precisa confirmar email (o padrão do projeto) sempre caía nos
// defaults do backend ('standard'/'ot_first'/sem minutos), silenciosamente.
//
// Minutos de cada passo entraram aqui no Bloco 8 (antes iam pras stores
// antigas prayerDurationStore/reflectionDurationStore, só localStorage —
// não precisavam desse mecanismo, mas também não eram a fonte real que
// Meu Plano/Oração/Reflexão leem desde o Bloco 4, ver stepMinutesStore.js).
//
// Presas ao e-mail do cadastro (src/auth/pendingForAccount.js): só valem
// para essa conta. As três chaves soltas antigas (sem e-mail) são apagadas
// sem aplicar.
const PENDING_CHOICES_KEY = 'jc_pending_signup_choices'
const LEGACY_KEYS = ['jc_pending_plan_id', 'jc_pending_reading_order', 'jc_pending_step_minutes']
const PENDING_SETUP_KEY = 'jc_pending_account_setup'

// Escolhas do onboarding (feito sem conta, gravado na linha de convidado)
// que a conta nova precisa herdar. A fusão do convidado é "servidor vence"
// (guestMergeMath.js) e a conta já nasce com valores padrão nesses campos
// (plano 'standard', seg–sex, os três passos…) — então o que a pessoa
// escolheu se perdia em silêncio. Decisão de 2026-12-09: as escolhas do
// cadastro inicial passam para a conta. Guardadas presas ao e-mail do
// cadastro que acabou de ser feito: só valem para ESSA conta, nunca para
// outra que entre depois no mesmo aparelho.
export const ONBOARDING_FIELDS = [
  'plan_id', 'reading_order', 'routine_modules', 'weekly_days', 'weekly_goal_days', 'weekly_goal_history',
  'step_days', 'prayer_minutes', 'reading_minutes', 'study_minutes', 'reflection_minutes',
  'active_alt_plan', 'reading_plan_position',
]

export function pickOnboardingFields(row) {
  const fields = {}
  for (const key of ONBOARDING_FIELDS) {
    if (row && row[key] != null) fields[key] = row[key]
  }
  return fields
}


export function savePendingAccountSetup(email, fields) {
  if (!email || !fields || Object.keys(fields).length === 0) return
  try { localStorage.setItem(PENDING_SETUP_KEY, JSON.stringify({ email: normEmail(email), fields, savedAt: Date.now() })) } catch { /* sem armazenamento */ }
}

// Grava na conta as escolhas guardadas, se forem desta conta. Sempre limpa
// a chave (sucesso, falha ou outra conta), pra nunca cair em conta errada.
async function applyPendingAccountSetup(email) {
  let saved = null
  try { saved = JSON.parse(localStorage.getItem(PENDING_SETUP_KEY) || 'null') } catch { /* corrompido */ }
  if (!saved) return
  try { localStorage.removeItem(PENDING_SETUP_KEY) } catch { /* ignora */ }
  if (!pendingBelongsTo(saved, { email })) return
  const fields = pickOnboardingFields(saved.fields)
  if (Object.keys(fields).length) await updateRow(fields)
}

export function savePendingOnboardingChoices(email, { planId, readingOrder, stepMinutes }) {
  if (!email || (!planId && !readingOrder && !stepMinutes)) return
  const saved = { email: normEmail(email), savedAt: Date.now(), planId, readingOrder, stepMinutes }
  try { localStorage.setItem(PENDING_CHOICES_KEY, JSON.stringify(saved)) } catch { /* sem armazenamento */ }
}

// Chamado no bootstrap (ver src/App.jsx), ANTES de ler plano/ordem/minutos
// de leitura — pra evitar corrida entre essa escrita e a leitura que
// acontece logo em seguida no mesmo carregamento. Sempre limpa as chaves
// depois, sucesso ou não, pra não tentar de novo a cada login.
export async function applyPendingOnboardingChoices(email) {
  await applyPendingAccountSetup(email).catch(err => console.error('[pendingOnboardingChoices] escolhas do onboarding', err))
  let saved = null
  try {
    saved = JSON.parse(localStorage.getItem(PENDING_CHOICES_KEY) || 'null')
    localStorage.removeItem(PENDING_CHOICES_KEY)
    for (const key of LEGACY_KEYS) localStorage.removeItem(key)
  } catch { /* sem armazenamento */ }
  if (!pendingBelongsTo(saved, { email })) return
  const { planId, readingOrder, stepMinutes } = saved
  try {
    if (planId) await setSelectedPlanId(null, planId)
    if (readingOrder) await setReadingOrder(null, readingOrder)
    if (stepMinutes) await setStepMinutes(stepMinutes)
  } catch (err) {
    console.error('[pendingOnboardingChoices] failed to apply', err)
  }
}
