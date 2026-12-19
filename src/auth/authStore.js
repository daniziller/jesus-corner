// Autenticação real via Supabase Auth. Nome e idioma ficam no user_metadata
// do próprio usuário (definidos no signUp, editáveis via updateUser) — o
// progresso do app (leitura, oração, notas etc.) mora à parte, na tabela
// user_data (ver src/backend/userDataStore.js).
import { supabase } from '../lib/supabaseClient'
import { getSessionUserId } from '../lib/sessionUser'
import { getAppLanguage } from '../i18n/appLanguageStore'
import { isNativeApp } from '../lib/apiUrl'
export { isConnectionError } from './connectionError.js'

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}

// Senha forte: pelo menos 8 caracteres, com maiúscula, minúscula, número e
// caractere especial — no lugar do PIN de 6 dígitos antigo. Cada regra vira
// uma linha do checklist ao vivo no campo (ver PasswordField em
// AuthScreen.jsx), então fica exposta aqui como função separada em vez de só
// um regex opaco.
export function passwordRequirements(password) {
  const p = password ?? ''
  return {
    length: p.length >= 8,
    upper: /[A-Z]/.test(p),
    lower: /[a-z]/.test(p),
    number: /\d/.test(p),
    special: /[^A-Za-z0-9]/.test(p),
  }
}
export function isValidPassword(password) {
  return Object.values(passwordRequirements(password)).every(Boolean)
}

function normalizeEmail(email) {
  return email.trim().toLowerCase()
}

// O Supabase throttla envio de email de confirmação/recuperação por dois
// motivos: um cooldown curto por email ("For security purposes, you can
// only request this after N seconds") e uma cota do projeto inteiro
// ("email rate limit exceeded", 2/hora por padrão sem SMTP customizado —
// ver docs/lgpd.md ou o painel do Supabase, Authentication → Rate Limits).
// Sem esse tratamento, quem tentasse de novo rápido demais (ex: cadastro
// que não confirmou e tenta cadastrar com o mesmo email outra vez) via o
// texto cru em inglês do Supabase na tela — confuso, e não deixa claro que
// um email JÁ foi mandado na tentativa anterior.
function isRateLimitError(message) {
  return /security purposes|rate limit/i.test(message ?? '')
}

// O GoTrue recusa updateUser({password}) quando a nova senha é igual à
// atual, com mensagem só em inglês ("New password should be different from
// the old password.") — sem esse mapeamento, esse texto cru subia direto
// pra tela (mesmo padrão dos outros erros crus já corrigidos nesta área).
function isSamePasswordError(message) {
  return /different from the old password/i.test(message ?? '')
}

// Idioma escolhido neste aparelho antes do login (appLanguageStore) — sem
// localStorage (ex: modo privado restrito) só não tem preferência.
function deviceLanguage() {
  try { return getAppLanguage() } catch { return null }
}

// Conta criada sem passar pelo cadastro por e-mail (Google/Apple, ou pelo
// painel) nasce sem `language` no user_metadata — só signup() grava. Nesses
// casos vale o idioma do aparelho em vez de cair sempre em português. Conta
// de e-mail sem idioma é conta antiga, de antes da escolha existir: continua
// em português, pra não virar inglês só por ter sido aberta noutro aparelho.
function needsLanguageFallback(authUser) {
  return !authUser.user_metadata?.language && authUser.app_metadata?.provider !== 'email'
}

function mapUser(authUser) {
  if (!authUser) return null
  return {
    id: authUser.id,
    name: authUser.user_metadata?.name ?? '',
    email: authUser.email,
    language: authUser.user_metadata?.language ?? (needsLanguageFallback(authUser) ? deviceLanguage() : null) ?? 'pt',
    birthdate: authUser.user_metadata?.birthdate ?? null,
  }
}

// Cache síncrono do usuário logado, mantido em dia pelo próprio Supabase
// (evento disparado no login/logout/updateUser) — existe só pra permitir que
// currentLanguage() (i18n/index.js) leia o idioma da conta sem precisar virar
// assíncrona, já que t() é chamada em toda a UI sem poder esperar uma Promise.
let cachedUser = null

// "Redefina com um clique" do e-mail de recuperação: o link abre o app já
// com sessão — sem isto, a pessoa entrava e a senha esquecida continuava a
// mesma. A marca fica no aparelho até a senha ser trocada de fato (ou a
// pessoa sair), e needsPasswordChange() a usa pra abrir a troca obrigatória.
const RECOVERY_PENDING_KEY = 'jc_recovery_pending'
function markRecoveryPending(on) {
  try {
    if (on) localStorage.setItem(RECOVERY_PENDING_KEY, '1')
    else localStorage.removeItem(RECOVERY_PENDING_KEY)
  } catch { /* armazenamento indisponível */ }
}
export function isRecoveryPending() {
  try { return localStorage.getItem(RECOVERY_PENDING_KEY) === '1' } catch { return false }
}
// O link chega com type=recovery no endereço; lido já na carga, antes de o
// Supabase consumir e limpar a URL (o evento abaixo cobre os outros casos).
try {
  if (typeof window !== 'undefined' && /[#&?]type=recovery(&|$)/.test(`${window.location.hash}${window.location.search}`)) {
    markRecoveryPending(true)
  }
} catch { /* sem window (testes) */ }

supabase.auth.onAuthStateChange((event, session) => {
  cachedUser = mapUser(session?.user ?? null)
  if (event === 'PASSWORD_RECOVERY') markRecoveryPending(true)
  else if (event === 'SIGNED_OUT') markRecoveryPending(false)
})

export function getCachedUser() {
  return cachedUser
}

// Sessão atual (assíncrono — chame no bootstrap do app, não num useState
// initializer). Retorna null se ninguém estiver logado.
// Há uma sessão guardada neste aparelho (lida direto do armazenamento, sem
// ir à rede e sem renovar)? Serve pra distinguir "sem conexão" de "ninguém
// logado" quando o app abre e não consegue falar com o servidor.
export function hasStoredSession() {
  try {
    if (typeof localStorage === 'undefined') return false
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && /^sb-.+-auth-token$/.test(key) && localStorage.getItem(key)) return true
    }
  } catch { /* armazenamento bloqueado: trata como sem sessão */ }
  return false
}

export async function getCurrentUser() {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) return null
  return mapUser(data.session.user)
}

// Grava na conta o idioma que mapUser() deduziu do aparelho (conta criada
// pelo Google/Apple, ver needsLanguageFallback) — os e-mails do servidor
// (resumo semanal, lembretes, avisos) leem o idioma do user_metadata e, sem
// isso, sairiam sempre em português. Chamar sem esperar, no bootstrap e
// depois do login; nunca de dentro do onAuthStateChange (chamar o Auth do
// Supabase lá dentro pode travar).
export async function ensureAccountLanguage() {
  const { data } = await supabase.auth.getSession()
  const user = data.session?.user
  if (!user || !needsLanguageFallback(user)) return
  const { error } = await supabase.auth.updateUser({ data: { language: deviceLanguage() ?? 'pt' } })
  if (error) console.error('Falha ao gravar o idioma da conta', error)
}

// Erros desta área saem como códigos estáveis ('invalid_credentials',
// 'rate_limited'...), nunca como frase: a tela traduz pelo idioma dela
// (authErrorMessage em authErrors.js). Antes, frases em português subiam
// cruas pra quem usa o app em inglês — e o texto cru em inglês do Supabase
// pra quem usa em português. Falha inesperada vira 'auth_failed', com o
// texto original só no console.
function unexpected(where, error) {
  console.error(`Falha inesperada em ${where}`, error)
  return new Error('auth_failed')
}

// Se a confirmação de email estiver ativada no projeto Supabase (Authentication
// → Providers → Email → "Confirm email"), signUp() não retorna uma sessão —
// só o usuário é criado, e ele só consegue entrar depois de clicar no link
// enviado por email. Sinalizamos isso via needsEmailConfirmation pra que a
// UI (AuthScreen) mostre a mensagem certa em vez de fingir que já logou.
//
// Idade mínima (ver src/privacy/minAge.js): a tela de criar conta do redesign
// (13c, SignupScreen.jsx) não pede mais a idade em número — a pessoa declara
// "Tenho 18 anos ou mais" na mesma linha do consentimento, e o cadastro não
// recebe mais data de nascimento: sem essa declaração, recusa (rede de
// segurança pra quem chamar signup() por outro caminho). A data de
// nascimento pode ser preenchida depois em Perfil (o gate de idade da
// Comunidade tolera data ausente, ver isAtLeast em utils/age.js).
export async function signup({ name, email, password, language, isPublic, ageConfirmed }) {
  await waitForPendingLogout()
  const cleanEmail = normalizeEmail(email)
  if (!name.trim()) throw new Error('name_required')
  if (!isValidEmail(cleanEmail)) throw new Error('invalid_email')
  if (!isValidPassword(password)) throw new Error('weak_password')
  if (!ageConfirmed) throw new Error('under_min_age')

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      data: {
        name: name.trim(), language: language ?? 'pt', birthdate: null, is_public: !!isPublic,
        // Registro da declaração de idade (a tela não pede a data).
        age_confirmed_at: new Date().toISOString(),
      },
    },
  })
  if (error) {
    if (isRateLimitError(error.message)) throw new Error('rate_limited')
    if (/already/i.test(error.message)) throw new Error('email_in_use')
    throw unexpected('signup', error)
  }
  // Com a confirmação de e-mail ligada, o Supabase não dá erro pra um e-mail
  // que JÁ tem conta confirmada: devolve um usuário de mentira, sem
  // identidades, e não manda e-mail nenhum (de propósito, pra não revelar
  // quem tem conta). Marcamos isso pra tela não guardar nada no aparelho
  // (consentimento, plano, ordem) como se fosse um cadastro novo — essas
  // escolhas pendentes cairiam por cima da conta existente no próximo login.
  // Conta nova (ou ainda não confirmada) sempre tem uma identidade.
  const alreadyRegistered = !data.session && Array.isArray(data.user?.identities) && data.user.identities.length === 0
  return { ...mapUser(data.user), needsEmailConfirmation: !data.session, alreadyRegistered }
}

// Reenvia o email de confirmação de cadastro — pra quando a pessoa não
// recebeu (caiu no spam, digitou certo mas demorou, etc.) e ainda está na
// tela "confirme seu email" logo após o cadastro. type: 'signup' é o que
// distingue esse reenvio do de recuperação de senha (que usa outro fluxo,
// resetPasswordForEmail, acima).
export async function resendConfirmationEmail(email) {
  const cleanEmail = normalizeEmail(email)
  const { error } = await supabase.auth.resend({ type: 'signup', email: cleanEmail })
  if (error) throw isRateLimitError(error.message) ? new Error('rate_limited') : unexpected('resendConfirmationEmail', error)
}

export async function login({ email, password }) {
  await waitForPendingLogout()
  const cleanEmail = normalizeEmail(email)
  const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password })
  if (error) {
    if (error.code === 'email_not_confirmed' || /not confirmed/i.test(error.message)) {
      throw new Error('email_not_confirmed')
    }
    // Bug real (varredura geral, 2026-09-19): TODO erro (rede instável,
    // servidor fora do ar, qualquer falha que não seja credencial errada)
    // virava "Email ou senha incorretos" — alguém com a senha CERTA, numa
    // falha passageira, era levado a desconfiar da própria senha (ou
    // digitar errado tentando de novo) em vez de só tentar de novo. Só
    // credenciais de fato inválidas (a mensagem padrão do GoTrue pra
    // isso) mostram essa frase; qualquer outra falha mostra um aviso
    // honesto, sem culpar a senha.
    if (/invalid login credentials/i.test(error.message)) {
      throw new Error('invalid_credentials')
    }
    console.error('Falha ao entrar', error)
    throw new Error('login_unavailable')
  }
  return mapUser(data.user)
}

// Confirmação da senha da conta antes de uma ação que não tem volta
// ("Reiniciar a leitura do zero"). `accountHasPassword`: quem entra só com
// Google ou Apple não tem senha pra conferir. `checkAccountPassword`
// devolve true/false (senha certa ou errada) e lança 'unavailable' em
// qualquer outra falha (rede, servidor, limite de tentativas) — o mesmo
// cuidado de login() acima: nunca culpar a senha por uma falha passageira.
export async function accountHasPassword() {
  const { data } = await supabase.auth.getSession()
  const user = data.session?.user
  return !!user && (user.identities ?? []).some(identity => identity.provider === 'email')
}

export async function checkAccountPassword(password) {
  const { data } = await supabase.auth.getSession()
  const email = data.session?.user?.email
  if (!email) throw new Error('unavailable')
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (!error) return true
  if (/invalid login credentials/i.test(error.message)) return false
  throw new Error('unavailable')
}

// Troca o idioma do app pra esse usuário (chamado a partir da aba Perfil).
// Atua sempre sobre a sessão autenticada atual (é assim que o Supabase Auth
// funciona no client) — o parâmetro email existe só pra manter a mesma
// assinatura de antes.
export async function updateLanguage(_email, language) {
  const { error } = await supabase.auth.updateUser({ data: { language } })
  if (error) throw new Error(error.message)
}

// Sair. `beforeSignOut` roda antes do signOut, ainda com a sessão (o App
// apaga a inscrição de push deste aparelho ali, que precisa do JWT). A saída
// fica guardada em `pendingLogout` até terminar: entrar de novo (login,
// cadastro, Google/Apple, recuperação de senha) espera por ela antes. Sem
// isso, quem saía e entrava com OUTRA conta nesses segundos tinha a sessão
// nova derrubada pelo signOut atrasado da conta anterior (o signOut padrão
// revoga a sessão guardada, que a essa altura já era a da conta nova).
let pendingLogout = null

// Saída pedida pela própria pessoa (Sair, excluir a conta, recusar os
// termos): o App não mostra o aviso de "sessão encerrada" nesses casos —
// só quando a sessão cai sozinha. Quem chama supabase.auth.signOut() fora
// de logout() marca antes com noteIntentionalSignOut().
let intentionalSignOut = false
export function noteIntentionalSignOut() { intentionalSignOut = true }
export function takeIntentionalSignOut() {
  const was = intentionalSignOut
  intentionalSignOut = false
  return was
}

export function logout(beforeSignOut) {
  const run = (async () => {
    try { await beforeSignOut?.() } catch { /* segue pro signOut mesmo assim */ }
    noteIntentionalSignOut()
    // scope 'local': sair vale só para este aparelho. O padrão ('global')
    // encerrava a sessão em todos os aparelhos da conta, sem aviso nenhum.
    await supabase.auth.signOut({ scope: 'local' })
  })()
  const tracked = run.catch(() => {}).finally(() => {
    if (pendingLogout === tracked) pendingLogout = null
  })
  pendingLogout = tracked
  return run
}

// Espera uma saída em andamento terminar (nunca lança).
export async function waitForPendingLogout() {
  if (pendingLogout) await pendingLogout
}

// Avisa o App de eventos de sessão (ex: SIGNED_OUT quando a sessão cai
// sozinha — saiu em outra aba/aparelho, token revogado). Devolve a função
// que cancela a inscrição.
export function onAuthEvent(callback) {
  const { data } = supabase.auth.onAuthStateChange((event, session) => callback(event, session))
  return () => data?.subscription?.unsubscribe()
}

// Entrar com Google/Apple (botões da tela 13b, LoginScreen.jsx). Usa o fluxo
// OAuth do próprio Supabase: redireciona pro provedor e volta pra esta
// mesma origem já com sessão (onAuthStateChange acima cuida do resto). Só
// funciona depois de o provedor estar ativado no projeto (Authentication →
// Providers) — enquanto não estiver, o Supabase responde com erro de
// provedor não suportado/ativado, que a tela mostra como "ainda não
// disponível" em vez de quebrar.
// Quais provedores OAuth estão ativados no projeto Supabase — lista separada
// por vírgula em VITE_OAUTH_PROVIDERS (ex: "google,apple"). Vazio (padrão)
// esconde os botões da tela de entrar, em vez de mostrar botões que falham.
//
// No app nativo de iPhone os botões ficam escondidos sempre (pendência
// SH4): a volta do provedor viria para window.location.origin, que lá é
// capacitor://localhost — o login abre no Safari, e o Safari não consegue
// devolver a sessão para o app. Fazer funcionar exige um deep link próprio
// (ver docs/ios-passos-no-xcode.md). Esconder os dois juntos também
// respeita a regra da Apple de oferecer "Entrar com a Apple" sempre que
// houver Google. E-mail e senha seguem funcionando normalmente no app.
export function enabledOAuthProviders() {
  if (isNativeApp()) return []
  return String(import.meta.env.VITE_OAUTH_PROVIDERS ?? '')
    .split(',')
    .map(p => p.trim().toLowerCase())
    .filter(p => p === 'google' || p === 'apple')
}

export async function loginWithProvider(provider) {
  await waitForPendingLogout()
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined },
  })
  if (error) {
    if (/not enabled|unsupported|not supported|disabled/i.test(error.message)) throw new Error('provider_unavailable')
    throw unexpected('loginWithProvider', error)
  }
}

// Envia o email de redefinição de senha — usa especificamente o template
// "Reset Password" do Supabase (Authentication → Email Templates), que
// customizamos pra mostrar {{ .Token }} (código numérico) em vez do link
// mágico padrão. Importante: signInWithOtp() dispararia o template "Magic
// Link" em vez desse — por isso o método certo aqui é resetPasswordForEmail().
export async function requestPasswordReset(email) {
  const cleanEmail = normalizeEmail(email)
  const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail)
  // O Supabase NUNCA devolve erro aqui só por email não existir (de
  // propósito, pra não deixar dar pra descobrir quais emails têm conta só
  // tentando recuperar senha) — então "Não encontramos uma conta com esse
  // email" (o que este catch dizia antes) na prática só disparava quando o
  // erro de verdade era limite de envio (pedir de novo rápido demais),
  // mostrando uma mensagem enganosa dizendo que a conta não existe quando
  // ela existe e o código já tinha sido mandado segundos antes.
  if (error) throw isRateLimitError(error.message) ? new Error('rate_limited') : unexpected('requestPasswordReset', error)
  return { email: cleanEmail }
}

// O código de recuperação só vale uma vez: verifyOtp() o consome e abre a
// sessão. Se a troca de senha logo depois falhar (senha igual à atual, rede),
// a pessoa corrige e envia de novo — e verificar o mesmo código outra vez
// dava "código inválido". Guardamos a verificação que deu certo (por e-mail)
// até a senha ser trocada, e a segunda tentativa vai direto pro updateUser.
let verifiedRecovery = null // { email, user }

export async function resetPassword({ email, code, newPassword }) {
  await waitForPendingLogout()
  const cleanEmail = normalizeEmail(email)
  if (!isValidPassword(newPassword)) throw new Error('weak_password')

  let recoveredUser = verifiedRecovery?.email === cleanEmail ? verifiedRecovery.user : null
  if (!recoveredUser) {
    // type: 'recovery' — o token foi gerado por resetPasswordForEmail(), não
    // pelo fluxo de confirmação de signup (que usaria type: 'email').
    const { data, error } = await supabase.auth.verifyOtp({ email: cleanEmail, token: code, type: 'recovery' })
    if (error) throw new Error('invalid_code')
    recoveredUser = data.user
    verifiedRecovery = { email: cleanEmail, user: recoveredUser }
  }

  const { error: updateError } = await supabase.auth.updateUser({ password: newPassword })
  if (updateError) {
    if (isSamePasswordError(updateError.message)) throw new Error('same_as_old_password')
    // Sessão de recuperação caiu (expirou, saiu): a próxima tentativa
    // precisa verificar um código de novo.
    if (/session/i.test(updateError.message)) verifiedRecovery = null
    throw unexpected('resetPassword', updateError)
  }
  verifiedRecovery = null
  markRecoveryPending(false)

  // A senha nova já nasce no padrão forte, então não faz sentido pedir troca
  // de novo no próximo login — mesmo raciocínio de changePassword() abaixo.
  await clearPasswordNeedsUpdate(recoveredUser?.id)

  return mapUser(recoveredUser)
}

// true quando esta conta precisa trocar a senha antes de continuar — quem
// já tinha conta quando a política de senha endureceu de PIN de 6 dígitos
// pra senha forte (ver migration 0026 e ForceChangePasswordStep em
// AuthScreen.jsx). Lido do próprio perfil.
export async function needsPasswordChange() {
  const userId = await getSessionUserId()
  if (!userId) return false
  if (isRecoveryPending()) return true
  // A policy de SELECT em profiles também libera amigos aceitos e colegas
  // de grupo, não só o dono (ver 0002_friends_groups_challenges.sql) — sem
  // o .eq() abaixo, quem tem qualquer amigo faz essa query bater em mais de
  // uma linha, .single() falha, e o erro fazia essa função sempre devolver
  // false (era esse o bug: a troca forçada nunca disparava pra ninguém com
  // amigos).
  const { data, error } = await supabase
    .from('profiles')
    .select('password_needs_update')
    .eq('user_id', userId)
    .single()
  if (error) { console.error('Falha ao checar password_needs_update', error); return false }
  return !!data?.password_needs_update
}

async function clearPasswordNeedsUpdate(userId) {
  if (!userId) return
  const { error } = await supabase
    .from('profiles')
    .update({ password_needs_update: false })
    .eq('user_id', userId)
  if (error) console.error('Falha ao limpar password_needs_update', error)
}

// Troca de senha por quem já está autenticado — usado tanto no fluxo forçado
// (ForceChangePasswordStep) quanto, no futuro, por uma opção voluntária em
// Perfil. Sempre exige a senha atual pro Supabase reautenticar antes de
// trocar (ele já faz isso por baixo dos panos ao chamar updateUser com uma
// sessão válida — não é preciso reautenticar manualmente aqui).
export async function changePassword(newPassword) {
  if (!isValidPassword(newPassword)) {
    throw new Error('weak_password')
  }
  const userId = await getSessionUserId()
  const { error } = await supabase.auth.updateUser({ password: newPassword })
  if (error) throw isSamePasswordError(error.message) ? new Error('same_as_old_password') : unexpected('changePassword', error)
  markRecoveryPending(false)
  await clearPasswordNeedsUpdate(userId)
}
