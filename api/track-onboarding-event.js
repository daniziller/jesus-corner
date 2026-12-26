// Grava um evento do funil de onboarding (ver supabase/migrations/0022 e
// src/analytics/onboardingEvents.js). Sem autenticação de propósito — a
// maior parte do wizard roda antes de a conta existir. Validação restrita
// a uma lista fixa de passos pra não virar uma tabela de texto livre aberta
// ao público.
import { supabaseAdmin } from './_lib/invites.js'
import { isAutomatedUserAgent, normalizePlatform } from './_lib/onboardingTracking.js'

// Um passo por tela real do fluxo atual (ver src/screens/WelcomeScreen.jsx,
// OnboardingFlow.jsx — usa STEPS de lá direto — e SignupScreen.jsx/
// UpgradeScreen.jsx). Trocado em 2026-09-08: a lista antiga (name/
// valueIntro/features/prayerTime/firstTimeReading/readingPlan/
// reflectionTime/preview) descrevia o wizard de 6 perguntas que
// OnboardingFlow.jsx substituiu — nada gravava esses eventos havia tempo,
// o funil do admin (23a) ficava mostrando quase só zero. Sem 'subscribed':
// nenhum cliente manda, e "Assinaram" vem de subscriptions.created_at.
const ALLOWED_STEPS = new Set([
  // 'time' (2026-12-20): tempo e dias numa tela só; 'history', 'minutes',
  // 'days' e 'reminder' são de versões antigas do onboarding.
  // 'login' (2026-12-20): tocou em "Já tenho conta" na boas-vindas — separa
  // quem já tinha conta de quem desistiu ali.
  // 'start' (2026-12-26): tocou em "Começar grátis" na boas-vindas.
  'welcome', 'start', 'login', 'history', 'pains', 'demo', 'time', 'minutes', 'days', 'reminder', 'chooseStart', 'plans', 'result',
  'signup', 'signup_completed', 'checkout_started',
])

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })

  const { sessionId, step, userId, language, platform } = req.body || {}
  if (typeof sessionId !== 'string' || !sessionId || sessionId.length > 100) {
    return res.status(400).json({ error: 'invalid_session_id' })
  }
  if (!ALLOWED_STEPS.has(step)) return res.status(400).json({ error: 'invalid_step' })
  // Robôs (buscadores, prévias de link, testes automáticos) não entram no
  // funil — o cliente já não manda, isto pega quem chama direto.
  if (isAutomatedUserAgent(req.headers['user-agent'])) return res.status(204).end()

  // A conta só entra no evento se o token de quem chama for dela (revisão
  // de LGPD, 2026-11-18): sem isso, qualquer um gravava eventos com o id de
  // outra pessoa. Sem token válido, o evento fica anônimo (só a sessão).
  let verifiedUserId = null
  const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')
  if (typeof userId === 'string' && userId && token) {
    const { data } = await supabaseAdmin.auth.getUser(token).catch(() => ({ data: null }))
    if (data?.user?.id === userId) verifiedUserId = userId
  }

  const row = {
    session_id: sessionId,
    step,
    user_id: verifiedUserId,
    language: language === 'en' ? 'en' : 'pt',
  }
  const platformValue = normalizePlatform(platform)
  let { error } = await supabaseAdmin.from('onboarding_events').insert(platformValue ? { ...row, platform: platformValue } : row)
  // Banco ainda sem a coluna (migration 0127 não aplicada): grava sem ela
  // em vez de perder o evento.
  if (error && platformValue && /platform/i.test(error.message ?? '')) {
    ({ error } = await supabaseAdmin.from('onboarding_events').insert(row))
  }

  // Analytics nunca deve travar a experiência — loga e responde 204 mesmo
  // em erro, o cliente já ignora a resposta.
  if (error) console.error('Failed to insert onboarding event:', error.message)
  return res.status(204).end()
}
