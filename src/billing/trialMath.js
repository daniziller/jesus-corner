// Teste grátis do Premium — regras puras, sem imports (rodam no app, no
// servidor e nos testes em Node). Pedido de 2026-12-09: 3 dias de Premium,
// sem cartão, escolhidos no fim do onboarding; no 4º dia volta sozinho
// para o grátis e a pessoa decide se assina. A linha vem de
// premium_trials (supabase/migrations/0098_teste_gratis_premium.sql).

export const TRIAL_DAYS = 3
const DAY_MS = 24 * 60 * 60 * 1000

// Só conta nova ganha o teste: quem já tem conta antiga não passa pelo
// onboarding e não deveria ganhar Premium por acaso entrando num aparelho
// onde alguém começou um cadastro. 30 dias cobre quem demora a confirmar o
// e-mail (a conta nasce no cadastro, não na confirmação).
export const TRIAL_MAX_ACCOUNT_AGE_DAYS = 30

export function trialEndsAt(startMs) {
  return new Date(startMs + TRIAL_DAYS * DAY_MS).toISOString()
}

export function isTrialActive(trial, nowMs = Date.now()) {
  if (!trial?.ends_at) return false
  const end = Date.parse(trial.ends_at)
  return Number.isFinite(end) && end > nowMs
}

// O teste existiu e já acabou (para a tela de "seus 3 dias terminaram").
export function isTrialOver(trial, nowMs = Date.now()) {
  if (!trial?.ends_at) return false
  const end = Date.parse(trial.ends_at)
  return Number.isFinite(end) && end <= nowMs
}

// Dias que faltam, arredondado para cima: com 2h restantes ainda é "1 dia"
// (o último), nunca "0 dias" enquanto o Premium continua liberado.
export function trialDaysLeft(trial, nowMs = Date.now()) {
  if (!isTrialActive(trial, nowMs)) return 0
  return Math.max(1, Math.ceil((Date.parse(trial.ends_at) - nowMs) / DAY_MS))
}

// Por que o servidor recusa começar um teste (null = pode). `sub` é a linha
// de subscriptions (ou null), `accountCreatedAt` o created_at do usuário.
// Quem já assinou alguma vez (recorrente, vitalício) ou tem cortesia ativa
// não precisa de teste; quem já teve um teste não ganha outro — isso a
// chave primária de premium_trials já garante, aqui fica só a idade da conta.
export function trialBlockedBy({ sub, accountCreatedAt, nowMs = Date.now() }) {
  if (sub && (sub.access_type === 'recurring' || sub.access_type === 'lifetime')) return 'already_subscribed'
  if (sub && sub.access_type === 'free' && sub.status === 'active') return 'already_premium'
  const created = Date.parse(accountCreatedAt ?? '')
  if (!Number.isFinite(created)) return 'account_too_old'
  if (nowMs - created > TRIAL_MAX_ACCOUNT_AGE_DAYS * DAY_MS) return 'account_too_old'
  return null
}
