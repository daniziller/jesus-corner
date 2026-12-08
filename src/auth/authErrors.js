// Tradução dos códigos de erro de authStore.js pro texto da tela, no idioma
// que a tela está usando (as telas de conta rodam no idioma do aparelho
// antes do login). Código desconhecido — inclusive uma falha que não passou
// por authStore — vira o aviso genérico de "tente de novo": texto cru do
// Supabase (em inglês) ou de outra camada nunca chega na tela.
import { tr } from '../i18n/tr.js'

const KEYS = {
  name_required: 'account.errNameRequired',
  invalid_email: 'account.errInvalidEmail',
  weak_password: 'account.passwordRule',
  invalid_birthdate: 'account.errInvalidBirthdate',
  under_min_age: 'profile.ageUnderMinError',
  email_in_use: 'account.errEmailInUse',
  email_not_confirmed: 'account.errEmailNotConfirmed',
  invalid_credentials: 'account.errInvalidCredentials',
  login_unavailable: 'account.errLoginUnavailable',
  invalid_code: 'account.errInvalidCode',
  rate_limited: 'auth.signupRateLimited',
  same_as_old_password: 'auth.samePasswordError',
  provider_unavailable: 'account.providerUnavailable',
}

export function authErrorMessage(err, lang, vars) {
  const key = KEYS[err?.message]
  // 'auth_failed' já foi registrado no console por authStore.
  if (!key && err?.message !== 'auth_failed') console.error('Erro de conta sem texto próprio', err)
  return tr(lang, key ?? 'account.errGeneric', vars)
}
