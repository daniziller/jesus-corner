// SignupScreen.jsx — Criar conta (quadro 13c).
//
// Aparece logo depois do onboarding (App.jsx, finishOnboarding) e também
// pelo "Criar conta" da tela de entrar (13b). O cartão areia mostra o que
// vai para a conta (o plano montado). Consentimento e idade mínima ficam aqui.
//
// Decisão de produto de 2026-09-07: ninguém usa o app sem criar conta —
// saiu o "Continuar sem conta" que existia aqui (e o convite a cadastrar
// depois de já ter lido algumas coisas como convidado, que dependia dele).
// O progresso feito no onboarding antes do cadastro (plano, ritmo, dias da
// semana) ainda é salvo localmente enquanto não existe sessão — migra pra
// dentro da conta na hora do cadastro (migrateGuestRow(), sempre "servidor
// vence", ver userDataStore.js), só não tem mais como "continuar sem".
import { useState, useEffect, useRef } from 'react'
import { signup, login, resendConfirmationEmail, isValidPassword } from '../auth/authStore'
import { authErrorMessage } from '../auth/authErrors'
import { markHasAuthenticated } from '../auth/hasAuthKey'
import { t } from '../i18n'
import { getAppLanguage } from '../i18n/appLanguageStore'
import { PLANS } from '../data/bibleBlocks'
import { setSelectedPlanId } from '../plan/planStore'
import { setReadingOrder } from '../reading/readingOrderStore'
import { setStepMinutes } from '../plan/stepMinutesStore'
import { savePendingOnboardingChoices, savePendingAccountSetup, pickOnboardingFields } from '../onboarding/pendingOnboardingChoices'
import { trackOnboardingEvent } from '../analytics/onboardingEvents'
import { hasPendingTrial, bindPendingTrialToEmail, clearPendingTrial } from '../billing/trialStore'
import { TRIAL_DAYS } from '../billing/trialMath'
import { recordConsents, PURPOSES, flushPendingConsents, needsConsentRefresh } from '../privacy/consent'
import ConsentChoices, { EMPTY_CHOICES, requiredChecked, consentRecords } from '../privacy/ConsentChoices'
import { pendingCampaignCode } from '../analytics/campaignCode'
import { recordCampaignSignupStart } from '../analytics/campaignTrack'
import { migrateGuestRow, hasGuestRow, peekGuestRow, updateRow } from '../backend/userDataStore'
import { clearGuestInviteState } from '../onboarding/guestInviteStore'
import { AccountShell, AccountField, AccountPasswordField, AccountPrimaryButton, AccountError, SentCard, formatCountdown, FONT, ui } from './accountUi'

const RESEND_COOLDOWN = 60

export default function SignupScreen({ planId, readingMinutes = 0, days = 0, onAuthenticated, onBack, onGoLogin }) {
  const lang = getAppLanguage() ?? 'pt'
  const L = (k, vars) => t(`account.${k}`, vars, lang)
  const plan = PLANS.find(p => p.id === planId) ?? PLANS.find(p => p.id === 'standard')

  // "Chegou no cadastro" (funil do admin, 23a) — separado de
  // 'signup_completed' logo abaixo, pra medir quem abre esta tela mas
  // desiste antes de terminar.
  useEffect(() => { trackOnboardingEvent('signup') }, [])
  // Campanhas: "cadastro iniciado" de quem chegou por um link de anúncio.
  useEffect(() => { recordCampaignSignupStart() }, [])

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  // Consentimento por finalidade — ver src/privacy/ConsentChoices.jsx:
  // idade, termos e dados sobre a fé (obrigatórios) e escrita assistida e
  // e-mails (opcionais), cada um na sua caixa, todos desmarcados.
  const [consent, setConsent] = useState(EMPTY_CHOICES)
  // Chegou por um link de anúncio (analytics/campaignCode.js): a caixa de
  // campanhas aparece e o código segue no registro de consentimento.
  const [campaignCode] = useState(() => pendingCampaignCode())
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [confirmationEmail, setConfirmationEmail] = useState(null)
  // Escolheu "Começar 3 dias grátis" no fim do onboarding (trialStore.js).
  const [withTrial] = useState(() => hasPendingTrial())

  async function submit(e) {
    e?.preventDefault?.()
    if (loading) return
    if (!isValidPassword(password)) { setError(L('passwordRule')); return }
    if (!requiredChecked(consent)) { setError(t('auth.mustAgreeToTerms', undefined, lang)); return }
    setLoading(true)
    let createdUser
    try {
      // O quadro não tem o toggle de perfil público: a conta nasce privada
      // (dá pra abrir depois em Perfil). A idade (18+) vem da caixa própria
      // e o servidor recusa os termos sem ela (api/record-consent.js).
      const hadGuestRow = hasGuestRow()
      const user = await signup({ name: name.trim(), email, password, language: lang, isPublic: false, ageConfirmed: true })
      setError('')

      // E-mail que já tem conta confirmada (ver alreadyRegistered em
      // authStore.signup): mostra a mesma tela de "confirme seu e-mail" de um
      // cadastro novo — dizer "essa conta já existe" revelaria quem tem conta
      // — mas não guarda nada neste aparelho. Consentimento e plano/ordem/
      // minutos pendentes seriam aplicados por cima da conta existente no
      // próximo login aqui.
      if (user.alreadyRegistered) {
        clearPendingTrial()
        setConfirmationEmail(user.email)
        setLoading(false)
        return
      }

      // Migra o progresso feito sem conta neste aparelho (leitura/plano já
      // guardados em localStorage). Sem linha de convidado não faz nada.
      // Falha aqui não pode travar o cadastro — o pior caso é reler.
      // migrateGuestRow() sempre faz "servidor vence" (só preenche campo
      // vazio, nunca troca um valor que a conta já tinha) — numa conta que
      // acabou de nascer isso já migra tudo, porque a conta ainda não tem
      // nada de verdade pra "vencer" (ver userDataStore.js).
      // As escolhas do onboarding (plano, passos, dias, ordem) — tiradas da
      // linha de convidado ANTES da fusão, que é "servidor vence" e perderia
      // essas escolhas para os padrões com que a conta nasce. Com sessão já
      // aberta, grava agora; com confirmação de e-mail pendente, guarda
      // presa a este e-mail até o primeiro login (pendingOnboardingChoices.js).
      const onboardingSetup = pickOnboardingFields(peekGuestRow())
      await migrateGuestRow().catch(err => console.error('Failed to migrate guest progress', err))
      if (user.needsEmailConfirmation) savePendingAccountSetup(user.email, onboardingSetup)
      else if (Object.keys(onboardingSetup).length) await updateRow(onboardingSetup).catch(err => console.error('Falha ao gravar as escolhas do onboarding', err))
      clearGuestInviteState()
      markHasAuthenticated()
      // O teste grátis escolhido no onboarding passa a ser só desta conta
      // (começa no primeiro carregamento com sessão, ver applyPendingTrialAndLoad).
      bindPendingTrialToEmail(user.email)

      // Registra o consentimento assim que existe sessão, e espera terminar:
      // sem isso, o handleAuthenticated do AuthScreen chamaria
      // needsConsentRefresh() antes da linha existir no banco.
      await recordConsents([
        ...consentRecords(consent, { campaignCode }),
        { purpose: PURPOSES.PUBLIC_PROFILE, granted: false },
      ], { pendingFor: { email: user.email } })

      // Minutos de cada passo (Bloco 8) — mesma condição de plano/ordem
      // logo abaixo: exige sessão de verdade (stepMinutesStore.js), por
      // isso o "pendente" quando o e-mail ainda precisa de confirmação.
      const stepMinutes = { prayer: plan.prayerMinutes, reading: plan.readingMinutes, reflection: plan.reflectionMinutes }

      if (user.needsEmailConfirmation) {
        if (!hadGuestRow) savePendingOnboardingChoices(user.email, { planId: plan.id, readingOrder: 'ot_first', stepMinutes })
        // Funil do admin: com a confirmação de e-mail ligada (o padrão), este
        // é o único ponto em que a conta nasce — o trackOnboardingEvent lá de
        // baixo nunca rodava. Sem userId: ainda não há sessão, o servidor
        // guardaria como anônimo de qualquer jeito.
        trackOnboardingEvent('signup_completed')
        setConfirmationEmail(user.email)
        setLoading(false)
        return
      }

      // Quem já tinha linha de convidado acabou de migrá-la com plano,
      // ordem e minutos dentro — só quem chegou sem nada precisa dos
      // padrões aqui.
      if (!hadGuestRow) {
        setSelectedPlanId(user.email, plan.id).catch(() => {})
        setReadingOrder(user.email, 'ot_first').catch(() => {})
        setStepMinutes(stepMinutes).catch(() => {})
      }
      trackOnboardingEvent('signup_completed', { userId: user.id })
      createdUser = user
    } catch (err) {
      setError(authErrorMessage(err, lang))
      setLoading(false)
      return
    }
    // A conta já existe neste ponto: se o carregamento falhar, o aviso não
    // pode sugerir que o cadastro deu errado (tentar de novo daria "e-mail já
    // cadastrado"). O botão volta a ficar disponível em vez de travar.
    try {
      await onAuthenticated(createdUser)
    } catch (err) {
      console.error('Falha ao carregar a conta depois do cadastro', err)
      setError(L('errLoadAfterSignup'))
      setLoading(false)
    }
  }

  if (confirmationEmail) {
    return <ConfirmEmailScreen email={confirmationEmail} password={password} onAuthenticated={onAuthenticated} onBack={() => setConfirmationEmail(null)} onGoLogin={onGoLogin} lang={lang} />
  }

  const body = (
    <>
      <div>
        <p style={styles.title}>{L('signupTitle')}</p>
        <p style={styles.subtitle}>{L('signupSubtitle')}</p>
      </div>

      <div style={styles.sandCard}>
        <p style={styles.sandLabel}>{L('goesToAccount')}</p>
        <div style={styles.sandRow}>
          <span style={styles.sandDot} />
          <p style={styles.sandText}>{readingMinutes > 0
            ? L(days === 1 ? 'planChosenOne' : 'planChosen', { min: readingMinutes, days })
            : plan.minutesPerDay ? L('planBuilt', { min: plan.minutesPerDay }) : L('planBuiltFree')}</p>
        </div>
        {withTrial && (
          <div style={styles.sandRow}>
            <span style={styles.sandDot} />
            <p style={styles.sandText}>{L('trialGoesToAccount', { n: TRIAL_DAYS })}</p>
          </div>
        )}
      </div>

      <form onSubmit={submit} style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={styles.card}>
          <AccountField label={L('nameLabel')} value={name} onChange={setName} height={50} marginBottom={14} autoComplete="name" />
          <AccountField label={L('emailLabel')} type="email" value={email} onChange={setEmail} height={50} marginBottom={14} autoComplete="email" inputMode="email" />
          <AccountPasswordField label={L('passwordLabel')} value={password} onChange={setPassword} height={50} autoComplete="new-password" hint={L('passwordHint')} />
        </div>

        <ConsentChoices value={consent} onChange={setConsent} lang={lang} campaign={!!campaignCode} />

        <AccountError text={error} style={{ margin: 0 }} />
        {/* Enter no formulário envia; o botão visível fica no rodapé. */}
        <button type="submit" style={{ display: 'none' }} aria-hidden="true" tabIndex={-1} />
      </form>
    </>
  )

  const footer = (
    <>
      <AccountPrimaryButton label={loading ? t('auth.loading', undefined, lang) : L('signupBtn')} onClick={submit} disabled={loading} style={{ margin: '0 0 14px' }} />
      {/* "Continuar sem conta" saiu em 2026-09-07 (cadastro é obrigatório) —
          no lugar, "Já tenho conta" pra quem caiu aqui por engano já tendo
          uma (mesmo link que o botão "Cadastrar" da tela de entrar usa pro
          caminho inverso). */}
      {onGoLogin && <button type="button" style={{ ...ui.footLink, fontWeight: 700 }} onClick={onGoLogin}>{t('auth.alreadyHaveAccount', undefined, lang)}</button>}
    </>
  )

  return (
    <AccountShell
      onBack={onBack}
      body={body}
      bodyStyle={{ padding: '22px 20px 0', gap: 10 }}
      footer={footer}
      footerStyle={{ padding: '12px 20px calc(26px + var(--safe-bottom))' }}
    />
  )
}

// Confirmação de e-mail (quando o projeto Supabase exige confirmar antes de
// entrar). Não tem quadro próprio: usa o bloco escuro "Depois de enviar" do
// 13d, com o mesmo contador de reenvio.
//
// Entra sozinha (2026-12-14): o link do e-mail abre no navegador, que
// mostra "E-mail confirmado" com um botão de volta pro app
// (EmailConfirmedPage.jsx). Quando o app volta pra frente nesta tela, tenta
// entrar com o e-mail e a senha que a pessoa acabou de digitar (só na
// memória, nunca guardados). Ainda sem confirmar, o login é recusado e nada
// muda na tela. Cada volta tenta uma vez só.
function ConfirmEmailScreen({ email, password, onAuthenticated, onBack, onGoLogin, lang }) {
  const L = (k, vars) => t(`account.${k}`, vars, lang)
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN)
  const [status, setStatus] = useState('idle')
  const [entering, setEntering] = useState(false)
  const intervalRef = useRef(null)
  const tryingRef = useRef(false)
  const lastTryRef = useRef(0)

  useEffect(() => {
    if (!password || !onAuthenticated) return undefined
    let cancelled = false
    async function tryEnter() {
      if (document.hidden || tryingRef.current) return
      const now = Date.now()
      if (now - lastTryRef.current < 3000) return
      lastTryRef.current = now
      tryingRef.current = true
      let user
      try {
        user = await login({ email, password })
      } catch {
        // Ainda não confirmou (ou falha passageira): fica como está.
        tryingRef.current = false
        return
      }
      if (cancelled) return
      setEntering(true)
      try {
        // Mesmas pendências que o AuthScreen resolve num login comum: o
        // consentimento dado no cadastro ficou guardado no aparelho, sem
        // sessão. Se ainda faltar, manda pro login, que tem a tela certa.
        await flushPendingConsents().catch(() => false)
        if (await needsConsentRefresh(user.id)) { onGoLogin?.(); return }
        await onAuthenticated(user)
      } catch (err) {
        console.error('Falha ao entrar depois de confirmar o e-mail', err)
        if (!cancelled) setEntering(false)
        tryingRef.current = false
      }
    }
    const onVisible = () => { if (!document.hidden) tryEnter() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [email, password, onAuthenticated, onGoLogin])

  useEffect(() => {
    intervalRef.current = setInterval(() => setCooldown(c => (c <= 1 ? 0 : c - 1)), 1000)
    return () => clearInterval(intervalRef.current)
  }, [])

  async function resend() {
    if (cooldown > 0 || status === 'sending') return
    setStatus('sending')
    try {
      await resendConfirmationEmail(email)
      setStatus('idle')
    } catch (err) {
      setStatus(err.message === 'rate_limited' ? 'idle' : 'error')
    }
    setCooldown(RESEND_COOLDOWN)
  }

  const body = (
    <>
      <div>
        <p style={styles.title}>{L('signupTitle')}</p>
        <p style={styles.subtitle}>{L('signupSubtitle')}</p>
      </div>
      <SentCard
        label={L('confirmEmailLabel')}
        title={L('confirmEmailTitle', { email })}
        body={L('confirmEmailBody')}
        buttonLabel={status === 'sending' ? t('auth.loading', undefined, lang) : cooldown > 0 ? L('resendIn', { time: formatCountdown(cooldown) }) : L('resend')}
        onButton={resend}
        buttonDisabled={cooldown > 0 || status === 'sending'}
        style={{ marginTop: 4 }}
      />
      {status === 'error' && <AccountError text={t('auth.resendEmailError', undefined, lang)} style={{ margin: 0 }} />}
      {entering && <p style={styles.entering} role="status">{L('confirmEmailEntering')}</p>}
    </>
  )

  const footer = (
    <button type="button" style={{ ...ui.footLink, fontWeight: 700 }} onClick={onGoLogin}>
      {L('backToLoginPrefix')}<span style={ui.footAccent}>{L('backToLoginLink')}</span>
    </button>
  )

  return (
    <AccountShell
      onBack={onBack}
      body={body}
      bodyStyle={{ padding: '22px 20px 0', gap: 10 }}
      footer={footer}
      footerStyle={{ padding: '12px 20px calc(26px + var(--safe-bottom))', textAlign: 'center' }}
    />
  )
}

// Medidas do quadro 13c.
const styles = {
  title: { fontFamily: FONT, fontSize: 28, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-1.2px', color: 'var(--bento-ink)', margin: '0 0 8px' },
  subtitle: { fontFamily: FONT, fontSize: 13.5, fontWeight: 500, lineHeight: 1.5, color: 'var(--bento-t3)', margin: 0 },
  sandCard: { borderRadius: 24, background: 'var(--bento-sand)', padding: '18px 20px' },
  sandLabel: { fontFamily: FONT, fontSize: 10, fontWeight: 800, lineHeight: 1, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--bento-sand-label)', margin: '0 0 12px' },
  sandRow: { display: 'flex', alignItems: 'center', gap: 11 },
  sandDot: { width: 7, height: 7, borderRadius: 99, background: 'var(--bento-sand-icon)', flex: 'none' },
  sandText: { fontFamily: FONT, fontSize: 13, fontWeight: 600, lineHeight: 1.3, color: 'var(--bento-sand-ink)', margin: 0 },
  card: { borderRadius: 24, background: 'var(--bento-card)', padding: 20 },
  entering: { fontFamily: FONT, fontSize: 13.5, fontWeight: 700, lineHeight: 1.4, color: 'var(--bento-ink)', margin: '4px 0 0', textAlign: 'center' },
}
