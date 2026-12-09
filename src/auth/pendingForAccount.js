// Dados guardados no aparelho para gravar depois que a conta tiver sessão
// (consentimentos do cadastro, escolhas do onboarding). Cada um é guardado
// preso a quem o criou: o e-mail do cadastro, ou o provedor (Google/Apple)
// escolhido no login. Sem isso, alguém que começa um cadastro, não confirma
// o e-mail e depois entra com outra conta no mesmo aparelho teria o plano e
// os consentimentos (inclusive IA e e-mails de novidades) gravados nessa
// outra conta — risco de LGPD apontado na varredura de dezembro de 2026.

export const normEmail = e => (typeof e === 'string' ? e.trim().toLowerCase() : '')

// Confirmação de e-mail pode demorar dias; o login social volta em minutos.
export const EMAIL_PENDING_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000
export const PROVIDER_PENDING_MAX_AGE_MS = 60 * 60 * 1000

// Provedores de login da conta, a partir do usuário do Supabase (sessão).
export function accountProviders(authUser) {
  const meta = authUser?.app_metadata ?? {}
  const list = Array.isArray(meta.providers) ? [...meta.providers] : []
  if (meta.provider) list.push(meta.provider)
  for (const identity of authUser?.identities ?? []) {
    if (identity?.provider) list.push(identity.provider)
  }
  return list
}

// True só quando o dado guardado é desta conta. Guardado sem dono (formato
// antigo) nunca vale. `authUser` precisa ter `email`; para dado preso a um
// provedor, também app_metadata/identities (o usuário da sessão do Supabase).
export function pendingBelongsTo(saved, authUser, now = Date.now()) {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved) || !authUser) return false
  const age = typeof saved.savedAt === 'number' ? now - saved.savedAt : null
  if (saved.email) {
    if (age != null && age > EMAIL_PENDING_MAX_AGE_MS) return false
    const mine = normEmail(authUser.email)
    return !!mine && normEmail(saved.email) === mine
  }
  if (saved.provider) {
    if (age == null || age > PROVIDER_PENDING_MAX_AGE_MS) return false
    return accountProviders(authUser).includes(saved.provider)
  }
  return false
}
